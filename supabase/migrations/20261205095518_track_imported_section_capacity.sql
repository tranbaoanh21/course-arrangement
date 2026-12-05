-- Availability is the last user-supplied snapshot, not a system-side reservation.
-- Nullable counts preserve legacy data and respect the existing ownership policies.
alter table public.sections
  add column registered_count integer,
  add column capacity integer,
  add column already_registered boolean not null default false,
  add constraint sections_capacity_pair check (
    (registered_count is null and capacity is null)
    or (registered_count is not null and capacity is not null and registered_count >= 0 and capacity > 0)
  );

create or replace function public.planner_courses(p_semester text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'name', c.name, 'sections', (
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'courseId', c.id, 'courseCode', c.code, 'courseName', c.name, 'code', s.code, 'instructor', s.instructor,
      'registeredCount', s.registered_count, 'capacity', s.capacity, 'alreadyRegistered', s.already_registered, 'meetings', (
      select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'dayOfWeek', m.day_of_week, 'startTime', to_char(m.start_time, 'HH24:MI'), 'endTime', to_char(m.end_time, 'HH24:MI')) order by m.day_of_week, m.start_time), '[]'::jsonb)
      from public.section_meetings m where m.section_id = s.id and m.user_id = auth.uid()
    )) order by s.id), '[]'::jsonb) from public.sections s where s.course_id = c.id and s.user_id = auth.uid()
  )) order by c.created_at, c.id), '[]'::jsonb)
  from public.courses c join public.semesters sem on sem.id = c.semester_id
  where c.user_id = auth.uid() and sem.user_id = auth.uid() and sem.name = p_semester;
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
  if jsonb_array_length(p_input->'sections') not between 1 and 50 then raise exception 'Mỗi môn cần 1–50 lớp.' using errcode = '22023'; end if;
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
