-- Initial PostgreSQL schema. No application users, semesters or courses are seeded.
create table public.semesters (
  id integer generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (name ~ '^HK[0-9]{3}$'),
  created_at timestamptz not null default now(),
  unique (user_id, name), unique (id, user_id)
);
create table public.courses (
  id integer generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  semester_id integer not null,
  code text not null check (length(code) between 2 and 30 and code = upper(btrim(code))),
  name text not null check (length(btrim(name)) between 2 and 150),
  created_at timestamptz not null default now(),
  foreign key (semester_id, user_id) references public.semesters(id, user_id) on delete cascade,
  unique (semester_id, code), unique (id, user_id)
);
create table public.sections (
  id integer generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id integer not null,
  code text not null check (length(code) between 1 and 30 and code = upper(btrim(code))),
  instructor text not null default '' check (length(instructor) <= 120),
  foreign key (course_id, user_id) references public.courses(id, user_id) on delete cascade,
  unique (course_id, code), unique (id, user_id)
);
create table public.section_meetings (
  id integer generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  section_id integer not null,
  day_of_week smallint not null check (day_of_week between 2 and 7),
  start_time time not null,
  end_time time not null,
  foreign key (section_id, user_id) references public.sections(id, user_id) on delete cascade,
  check (start_time < end_time and start_time >= '07:00'::time and end_time <= '17:50'::time),
  check (extract(minute from start_time) = 0 and extract(second from start_time) = 0),
  check (extract(minute from end_time) = 50 and extract(second from end_time) = 0)
);
create table public.schedules (
  id integer generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  semester_id integer not null,
  name text not null check (length(btrim(name)) between 2 and 100),
  mode text not null check (mode in ('AUTO', 'MANUAL')),
  study_days integer not null check (study_days between 1 and 6),
  gap_minutes integer not null check (gap_minutes >= 0),
  -- Immutable snapshot: source courses may change without corrupting past timetables.
  sections jsonb not null check (jsonb_typeof(sections) = 'array' and jsonb_array_length(sections) between 1 and 30),
  created_at timestamptz not null default now(),
  foreign key (semester_id, user_id) references public.semesters(id, user_id) on delete cascade
);
create index courses_owner on public.courses(user_id, semester_id);
create index sections_owner on public.sections(user_id, course_id);
create index meetings_owner on public.section_meetings(user_id, section_id);
create index schedules_owner on public.schedules(user_id, semester_id, created_at desc);

alter table public.semesters enable row level security;
alter table public.courses enable row level security;
alter table public.sections enable row level security;
alter table public.section_meetings enable row level security;
alter table public.schedules enable row level security;
create policy own_semesters on public.semesters for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_courses on public.courses for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_sections on public.sections for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_meetings on public.section_meetings for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy read_own_schedules on public.schedules for select to authenticated using ((select auth.uid()) = user_id);
create policy delete_own_schedules on public.schedules for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.semesters, public.courses, public.sections, public.section_meetings, public.schedules from anon, authenticated;
grant select, insert, update, delete on public.semesters, public.courses, public.sections, public.section_meetings to authenticated;
grant select, delete on public.schedules to authenticated;
grant usage, select on all sequences in schema public to authenticated;

create function public.planner_courses(p_semester text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'name', c.name, 'sections', (
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'courseId', c.id, 'courseCode', c.code, 'courseName', c.name, 'code', s.code, 'instructor', s.instructor, 'meetings', (
      select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'dayOfWeek', m.day_of_week, 'startTime', to_char(m.start_time, 'HH24:MI'), 'endTime', to_char(m.end_time, 'HH24:MI')) order by m.day_of_week, m.start_time), '[]'::jsonb)
      from public.section_meetings m where m.section_id = s.id and m.user_id = auth.uid()
    )) order by s.id), '[]'::jsonb) from public.sections s where s.course_id = c.id and s.user_id = auth.uid()
  )) order by c.created_at, c.id), '[]'::jsonb)
  from public.courses c join public.semesters sem on sem.id = c.semester_id
  where c.user_id = auth.uid() and sem.user_id = auth.uid() and sem.name = p_semester;
$$;

create function public.planner_write_course(p_input jsonb, p_id integer default null) returns jsonb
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
  if jsonb_array_length(p_input->'sections') not between 1 and 30 then raise exception 'Mỗi môn cần 1–30 lớp.' using errcode = '22023'; end if;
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
    insert into public.sections(user_id, course_id, code, instructor) values (v_uid, v_course, upper(btrim(v_s->>'code')), coalesce(btrim(v_s->>'instructor'), '')) returning id into v_section;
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

create function public.planner_import(p_input jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id integer; v_course jsonb; v_added jsonb := '[]'; v_skipped jsonb := '[]'; v_action text;
begin
  if v_uid is null then raise exception 'Bạn cần đăng nhập.' using errcode = '42501'; end if;
  if coalesce(p_input->>'semester', '') !~ '^HK[0-9]{3}$' or jsonb_typeof(p_input->'registeredCourses') is distinct from 'array' then raise exception 'Dữ liệu import không hợp lệ.' using errcode = '22023'; end if;
  if jsonb_array_length(p_input->'registeredCourses') > 30 then raise exception 'Quá nhiều môn import.' using errcode = '22023'; end if;
  -- Serialize all writes to this semester, including the existence check below.
  insert into public.semesters(user_id, name) values (v_uid, p_input->>'semester') on conflict (user_id, name) do nothing;
  perform id from public.semesters where user_id = v_uid and name = p_input->>'semester' for update;
  select c.id into v_id from public.courses c join public.semesters sem on sem.id = c.semester_id where c.user_id = v_uid and sem.name = p_input->>'semester' and c.code = p_input->'queriedCourse'->>'code';
  v_action := case when v_id is null then 'created' else 'updated' end;
  perform public.planner_write_course((p_input->'queriedCourse') || jsonb_build_object('semester', p_input->>'semester'), v_id);
  for v_course in select value from jsonb_array_elements(p_input->'registeredCourses') loop
    if exists(select 1 from public.courses c join public.semesters sem on sem.id = c.semester_id where c.user_id = v_uid and sem.name = p_input->>'semester' and c.code = v_course->>'code') then
      v_skipped := v_skipped || jsonb_build_array(v_course->>'code');
    else
      perform public.planner_write_course(v_course || jsonb_build_object('semester', p_input->>'semester'));
      v_added := v_added || jsonb_build_array(v_course->>'code');
    end if;
  end loop;
  return jsonb_build_object('courses', public.planner_courses(p_input->>'semester'), 'summary', jsonb_build_object('queriedCourse', p_input->'queriedCourse'->>'code', 'queriedCourseAction', v_action, 'importedSections', jsonb_array_length(p_input->'queriedCourse'->'sections'), 'registeredAdded', v_added, 'registeredSkipped', v_skipped));
end;
$$;

-- Definer is needed ONLY here: callers cannot INSERT/UPDATE snapshots directly.
-- Every lookup explicitly scopes to auth.uid(); pinned search_path; no dynamic SQL.
create function public.planner_save_schedule(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_sem integer; v_ids integer[]; v_count integer; v_courses integer;
  v_sections jsonb; v_days integer; v_gaps integer; v_id integer;
begin
  if v_uid is null then raise exception 'Bạn cần đăng nhập.' using errcode = '42501'; end if;
  if jsonb_typeof(p_input->'sectionIds') is distinct from 'array' or coalesce(p_input->>'semester', '') !~ '^HK[0-9]{3}$' then raise exception 'Dữ liệu lịch không hợp lệ.' using errcode = '22023'; end if;
  if jsonb_array_length(p_input->'sectionIds') not between 1 and 30 then raise exception 'Chọn 1–30 lớp.' using errcode = '22023'; end if;
  select array_agg(value::integer) into v_ids from jsonb_array_elements_text(p_input->'sectionIds');
  select id into v_sem from public.semesters where user_id = v_uid and name = p_input->>'semester' for update;
  if v_sem is null then raise exception 'Không tìm thấy học kỳ.' using errcode = 'P0002'; end if;
  select count(*), count(distinct s.course_id) into v_count, v_courses from public.sections s join public.courses c on c.id = s.course_id where s.id = any(v_ids) and s.user_id = v_uid and c.user_id = v_uid and c.semester_id = v_sem;
  if v_count <> cardinality(v_ids) or v_count <> v_courses then raise exception 'Chỉ chọn một lớp mỗi môn, thuộc đúng học kỳ và tài khoản.' using errcode = '22023'; end if;
  if exists(select 1 from public.sections s where s.id = any(v_ids) and not exists(select 1 from public.section_meetings m where m.section_id = s.id and m.user_id = v_uid)) then raise exception 'Lớp chưa có lịch học.' using errcode = '22023'; end if;
  if exists(select 1 from public.section_meetings a join public.section_meetings b on a.id < b.id and a.day_of_week = b.day_of_week and a.start_time < b.end_time and b.start_time < a.end_time where a.user_id = v_uid and b.user_id = v_uid and a.section_id = any(v_ids) and b.section_id = any(v_ids)) then raise exception 'Các lớp đã chọn bị trùng giờ.' using errcode = '22023'; end if;
  -- Read snapshot with the caller's RLS context (auth.uid() is unchanged in a definer).
  select jsonb_agg(s order by s->>'courseCode') into v_sections from jsonb_array_elements(public.planner_courses(p_input->>'semester')) c cross join lateral jsonb_array_elements(c->'sections') s where (s->>'id')::integer = any(v_ids);
  select count(distinct day_of_week), coalesce(sum(greatest(0, extract(epoch from (start_time - previous_end)) / 60)), 0)::integer into v_days, v_gaps from (
    select day_of_week, start_time, lag(end_time) over(partition by day_of_week order by start_time) previous_end from public.section_meetings where user_id = v_uid and section_id = any(v_ids)
  ) meetings;
  insert into public.schedules(user_id, semester_id, name, mode, study_days, gap_minutes, sections) values (v_uid, v_sem, btrim(p_input->>'name'), p_input->>'mode', v_days, v_gaps, v_sections) returning id into v_id;
  return jsonb_build_object('id', v_id, 'name', btrim(p_input->>'name'), 'mode', p_input->>'mode', 'studyDays', v_days, 'gapMinutes', v_gaps, 'sections', v_sections);
end;
$$;

revoke all on function public.planner_courses(text), public.planner_write_course(jsonb, integer), public.planner_import(jsonb), public.planner_save_schedule(jsonb) from public, anon;
grant execute on function public.planner_courses(text), public.planner_write_course(jsonb, integer), public.planner_import(jsonb), public.planner_save_schedule(jsonb) to authenticated;
