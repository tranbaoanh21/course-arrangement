-- Bounded storage for a small Free-tier beta. Existing rows are never deleted.
-- Shared by RPC and direct Data API writes; API-only limits are insufficient.
create function public.planner_enforce_quota() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare v_count integer; v_new jsonb := to_jsonb(new); v_old jsonb;
begin
  if auth.uid() is not null and new.user_id <> auth.uid() then
    raise exception 'Không có quyền ghi dữ liệu này.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    if new.user_id <> old.user_id then raise exception 'Không thể đổi chủ sở hữu.' using errcode = '42501'; end if;
    -- Same-container edits consume no new quota; do not acquire an owner lock
    -- after PostgreSQL has locked this row. JSON avoids nonexistent NEW fields.
    if (v_new->>'semester_id') is not distinct from (v_old->>'semester_id')
      and (v_new->>'course_id') is not distinct from (v_old->>'course_id')
      and (v_new->>'section_id') is not distinct from (v_old->>'section_id') then return new; end if;
  end if;
  -- Transaction-level owner lock serializes concurrent inserts, including direct REST.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));
  case tg_table_name
    when 'semesters' then
      -- BEFORE INSERT also runs for ON CONFLICT DO NOTHING in existing RPCs.
      if exists(select 1 from public.semesters where user_id = new.user_id and name = new.name and id <> new.id) then return new; end if;
      select count(*) into v_count from public.semesters where user_id = new.user_id and id <> new.id;
      if v_count >= 30 then raise exception 'Giới hạn 30 học kỳ/tài khoản.' using errcode = 'P0001'; end if;
    when 'courses' then
      select count(*) into v_count from public.courses where user_id = new.user_id and semester_id = new.semester_id and id <> new.id;
      if v_count >= 30 then raise exception 'Giới hạn 30 môn/học kỳ.' using errcode = 'P0001'; end if;
    when 'sections' then
      select count(*) into v_count from public.sections where user_id = new.user_id and course_id = new.course_id and id <> new.id;
      if v_count >= 30 then raise exception 'Giới hạn 30 lớp/môn.' using errcode = 'P0001'; end if;
    when 'section_meetings' then
      select count(*) into v_count from public.section_meetings where user_id = new.user_id and section_id = new.section_id and id <> new.id;
      if v_count >= 6 then raise exception 'Giới hạn 6 buổi/lớp.' using errcode = 'P0001'; end if;
    when 'schedules' then
      select count(*) into v_count from public.schedules where user_id = new.user_id and semester_id = new.semester_id and id <> new.id;
      if v_count >= 100 then raise exception 'Giới hạn 100 lịch/học kỳ.' using errcode = 'P0001'; end if;
    else raise exception 'Unsupported quota table';
  end case;
  return new;
end;
$$;
revoke all on function public.planner_enforce_quota() from public, anon, authenticated;

create trigger planner_quota before insert or update on public.semesters for each row execute function public.planner_enforce_quota();
create trigger planner_quota before insert or update on public.courses for each row execute function public.planner_enforce_quota();
create trigger planner_quota before insert or update on public.sections for each row execute function public.planner_enforce_quota();
create trigger planner_quota before insert or update on public.section_meetings for each row execute function public.planner_enforce_quota();
create trigger planner_quota before insert or update on public.schedules for each row execute function public.planner_enforce_quota();

-- Match the owner->semester lock order used by the write/import RPCs via triggers.
create or replace function public.planner_save_schedule(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_sem integer; v_ids integer[]; v_count integer; v_courses integer;
  v_sections jsonb; v_days integer; v_gaps integer; v_id integer;
begin
  if v_uid is null then raise exception 'Bạn cần đăng nhập.' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text, 0));
  if jsonb_typeof(p_input->'sectionIds') is distinct from 'array' or coalesce(p_input->>'semester', '') !~ '^HK[0-9]{3}$' then raise exception 'Dữ liệu lịch không hợp lệ.' using errcode = '22023'; end if;
  if jsonb_array_length(p_input->'sectionIds') not between 1 and 30 then raise exception 'Chọn 1–30 lớp.' using errcode = '22023'; end if;
  select array_agg(value::integer) into v_ids from jsonb_array_elements_text(p_input->'sectionIds');
  select id into v_sem from public.semesters where user_id = v_uid and name = p_input->>'semester' for update;
  if v_sem is null then raise exception 'Không tìm thấy học kỳ.' using errcode = 'P0002'; end if;
  select count(*), count(distinct s.course_id) into v_count, v_courses from public.sections s join public.courses c on c.id = s.course_id where s.id = any(v_ids) and s.user_id = v_uid and c.user_id = v_uid and c.semester_id = v_sem;
  if v_count <> cardinality(v_ids) or v_count <> v_courses then raise exception 'Chỉ chọn một lớp mỗi môn, thuộc đúng học kỳ và tài khoản.' using errcode = '22023'; end if;
  if exists(select 1 from public.sections s where s.id = any(v_ids) and not exists(select 1 from public.section_meetings m where m.section_id = s.id and m.user_id = v_uid)) then raise exception 'Lớp chưa có lịch học.' using errcode = '22023'; end if;
  if exists(select 1 from public.section_meetings a join public.section_meetings b on a.id < b.id and a.day_of_week = b.day_of_week and a.start_time < b.end_time and b.start_time < a.end_time where a.user_id = v_uid and b.user_id = v_uid and a.section_id = any(v_ids) and b.section_id = any(v_ids)) then raise exception 'Các lớp đã chọn bị trùng giờ.' using errcode = '22023'; end if;
  select jsonb_agg(s order by s->>'courseCode') into v_sections from jsonb_array_elements(public.planner_courses(p_input->>'semester')) c cross join lateral jsonb_array_elements(c->'sections') s where (s->>'id')::integer = any(v_ids);
  select count(distinct day_of_week), coalesce(sum(greatest(0, extract(epoch from (start_time - previous_end)) / 60)), 0)::integer into v_days, v_gaps from (
    select day_of_week, start_time, lag(end_time) over(partition by day_of_week order by start_time) previous_end from public.section_meetings where user_id = v_uid and section_id = any(v_ids)
  ) meetings;
  insert into public.schedules(user_id, semester_id, name, mode, study_days, gap_minutes, sections) values (v_uid, v_sem, btrim(p_input->>'name'), p_input->>'mode', v_days, v_gaps, v_sections) returning id into v_id;
  return jsonb_build_object('id', v_id, 'name', btrim(p_input->>'name'), 'mode', p_input->>'mode', 'studyDays', v_days, 'gapMinutes', v_gaps, 'sections', v_sections);
end;
$$;
revoke all on function public.planner_save_schedule(jsonb) from public, anon;
grant execute on function public.planner_save_schedule(jsonb) to authenticated;
