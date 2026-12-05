-- Only increase candidate sections per course; preserve other quotas, ownership and capacity.
-- Replacing functions preserves trigger bindings and execute grants.
create or replace function public.planner_enforce_quota() returns trigger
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
      if v_count >= 100 then raise exception 'Giới hạn 100 lớp/môn.' using errcode = 'P0001'; end if;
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

create or replace function public.planner_write_course(p_input jsonb, p_id integer default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_sem integer; v_course integer; v_section integer;
  v_s jsonb; v_m jsonb; v_result jsonb;
begin
  if v_uid is null then raise exception 'Bạn cần đăng nhập.' using errcode = '42501'; end if;
  if coalesce(p_input->>'semester', '') !~ '^HK[0-9]{3}$'
    or coalesce(length(btrim(p_input->>'code')), 0) not between 2 and 30
    or coalesce(length(btrim(p_input->>'name')), 0) not between 2 and 150
    or jsonb_typeof(p_input->'sections') is distinct from 'array' then
    raise exception 'Dữ liệu môn học không hợp lệ.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_input->'sections') not between 1 and 100 then raise exception 'Mỗi môn cần 1–100 lớp.' using errcode = '22023'; end if;
  insert into public.semesters(user_id, name) values (v_uid, p_input->>'semester') on conflict (user_id, name) do nothing;
  select id into v_sem from public.semesters where user_id = v_uid and name = p_input->>'semester' for update;
  if p_id is null then
    insert into public.courses(user_id, semester_id, code, name) values (v_uid, v_sem, upper(btrim(p_input->>'code')), btrim(p_input->>'name')) returning id into v_course;
  else
    update public.courses set code = upper(btrim(p_input->>'code')), name = btrim(p_input->>'name') where id = p_id and user_id = v_uid and semester_id = v_sem returning id into v_course;
    if v_course is null then raise exception 'Không tìm thấy môn trong học kỳ này.' using errcode = 'P0002'; end if;
    delete from public.sections where course_id = v_course and user_id = v_uid;
  end if;
  for v_s in select value from jsonb_array_elements(p_input->'sections') loop
    if jsonb_typeof(v_s->'meetings') is distinct from 'array' then raise exception 'Thiếu buổi học.' using errcode = '22023'; end if;
    if jsonb_array_length(v_s->'meetings') not between 1 and 6 then raise exception 'Mỗi lớp cần 1–6 buổi học.' using errcode = '22023'; end if;
    insert into public.sections(user_id, course_id, code, instructor, registered_count, capacity, already_registered)
      values (v_uid, v_course, upper(btrim(v_s->>'code')), coalesce(btrim(v_s->>'instructor'), ''),
        (v_s->>'registeredCount')::integer, (v_s->>'capacity')::integer, coalesce((v_s->>'alreadyRegistered')::boolean, false))
      returning id into v_section;
    for v_m in select value from jsonb_array_elements(v_s->'meetings') loop
      if coalesce(v_m->>'startTime', '') !~ '^(0[7-9]|1[0-7]):00$' or coalesce(v_m->>'endTime', '') !~ '^(0[7-9]|1[0-7]):50$' then raise exception 'Giờ học phải tương ứng tiết 2–12.' using errcode = '22023'; end if;
      if exists(select 1 from public.section_meetings where section_id = v_section and day_of_week = (v_m->>'dayOfWeek')::smallint and start_time < (v_m->>'endTime')::time and end_time > (v_m->>'startTime')::time) then raise exception 'Các buổi trong cùng một lớp bị trùng giờ.' using errcode = '22023'; end if;
      insert into public.section_meetings(user_id, section_id, day_of_week, start_time, end_time) values (v_uid, v_section, (v_m->>'dayOfWeek')::smallint, (v_m->>'startTime')::time, (v_m->>'endTime')::time);
    end loop;
  end loop;
  select value into v_result from jsonb_array_elements(public.planner_courses(p_input->>'semester')) where (value->>'id')::integer = v_course;
  return v_result;
end;
$$;
