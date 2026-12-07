// Real PostgreSQL/RLS tests. auth.uid is a fixture here, NOT proof of Supabase Auth.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';
const url = process.env.PLANNER_TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== '/planner_test' || !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('Use a disposable LOCAL database named planner_test via PLANNER_TEST_DATABASE_URL. Never use production.');
const db = new pg.Client({ connectionString: url });
const a = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const b = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const input = (code = 'CO2013', day = 2) => ({ semester: 'HK262', code, name: 'Hệ cơ sở dữ liệu', sections: [{ code: 'L01', instructor: '', meetings: [{ dayOfWeek: day, startTime: '07:00', endTime: '08:50' }] }] });
before(async () => {
  await db.connect();
  const existing = await db.query("select count(*)::integer n from pg_tables where schemaname in ('public', 'auth')");
  assert.equal(existing.rows[0].n, 0, 'Refuse to mutate a non-empty database');
  await db.query(`do $$ begin
    if not exists(select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists(select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    end $$;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    insert into auth.users(id) values ('${a}'), ('${b}');`);
  const migrations = new URL('../supabase/migrations/', import.meta.url);
  for (const file of readdirSync(migrations).filter(file => file.endsWith('.sql')).sort()) {
    await db.query(readFileSync(new URL(file, migrations), 'utf8'));
  }
});
after(async () => { await db.end(); });
async function asUser(uid = a) {
  await db.query('begin');
  await db.query('set local role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
}
async function write(body = input(), id: number | null = null) {
  return (await db.query('select public.planner_write_course($1::jsonb, $2::integer) result', [JSON.stringify(body), id])).rows[0].result;
}
async function fails(sql: string, values: unknown[], pattern: RegExp) {
  await db.query('savepoint expected_failure');
  await assert.rejects(db.query(sql, values), pattern);
  await db.query('rollback to savepoint expected_failure');
}
test('course write/read builds all nested meetings correctly', async () => {
  await asUser();
  try {
    const course = await write();
    assert.equal(course.code, 'CO2013'); assert.equal(course.sections[0].meetings[0].startTime, '07:00');
    const result = (await db.query("select public.planner_courses('HK262') result")).rows[0].result;
    assert.equal(result.length, 1); assert.deepEqual(result[0], course);
  } finally { await db.query('rollback'); }
});
test('imported capacity remains a snapshot, legacy input still works, and partial counts are rejected', async () => {
  await asUser();
  try {
    const body = input();
    const imported = { ...body, sections: [{ ...body.sections[0], registeredCount: 41, capacity: 40, alreadyRegistered: true }, { ...body.sections[0], code: 'L02' }] };
    const { rows } = await db.query('select public.planner_import($1::jsonb) r', [{ semester: body.semester, queriedCourse: imported, registeredCourses: [] }]);
    const course = rows[0].r.courses[0];
    const [first, legacy] = course.sections;
    assert.deepEqual([first.registeredCount, first.capacity, first.alreadyRegistered], [41, 40, true]);
    assert.deepEqual([legacy.registeredCount, legacy.capacity, legacy.alreadyRegistered], [null, null, false]);
    const saved = (await db.query('select public.planner_save_schedule($1) r', [{ semester: body.semester, name: 'Dự phòng', mode: 'AUTO', sectionIds: [first.id] }])).rows[0].r;
    await fails('update public.sections set capacity=null where id=$1', [first.id], /sections_capacity_pair/);
    await db.query('update public.sections set registered_count=39 where id=$1', [first.id]);
    assert.equal((await db.query('select sections from public.schedules where id=$1', [saved.id])).rows[0].sections[0].registeredCount, 41);
  } finally { await db.query('rollback'); }
});
test('RLS and composite FKs reject cross-user reads and forged parent ownership', async () => {
  await asUser();
  try {
    const course = await write();
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [b]);
    assert.equal((await db.query("select public.planner_courses('HK262') r")).rows[0].r.length, 0);
    await fails('insert into public.sections(user_id, course_id, code) values($1,$2,$3)', [b, course.id, 'L99'], /foreign key/);
    await fails('select public.planner_write_course($1::jsonb,$2)', [JSON.stringify(input()), course.id], /Không tìm thấy/);
  } finally { await db.query('rollback'); }
});
test('invalid replacement rolls back completely, not a half-written course', async () => {
  await asUser();
  try {
    const original = await write();
    const invalid = input(); invalid.sections[0].meetings[0].endTime = '06:50';
    await fails('select public.planner_write_course($1::jsonb,$2)', [JSON.stringify(invalid), original.id], /tiết 2–12/);
    assert.deepEqual((await db.query("select public.planner_courses('HK262') r")).rows[0].r[0], original);
  } finally { await db.query('rollback'); }
});
test('save computes metrics and keeps snapshot after source deletion', async () => {
  await asUser();
  try {
    const course = await write();
    const body = { name: 'Lịch A', semester: 'HK262', mode: 'AUTO', sectionIds: [course.sections[0].id], studyDays: 0, gapMinutes: -99, sections: [] };
    const saved = (await db.query('select public.planner_save_schedule($1) r', [body])).rows[0].r;
    assert.equal(saved.studyDays, 1); assert.equal(saved.gapMinutes, 0); assert.equal(saved.sections[0].courseCode, 'CO2013');
    await db.query('delete from public.courses where id=$1', [course.id]);
    assert.deepEqual((await db.query('select sections from public.schedules where id=$1', [saved.id])).rows[0].sections, saved.sections);
    await fails('update public.schedules set sections=$1 where id=$2', ['[]', saved.id], /permission denied/);
  } finally { await db.query('rollback'); }
});
test('save rejects overlaps, repeated IDs and another semester', async () => {
  await asUser();
  try {
    const c1 = await write(); const c2 = await write(input('CO3093'));
    const body = { name: 'Lịch A', semester: 'HK262', mode: 'AUTO', sectionIds: [c1.sections[0].id, c2.sections[0].id] };
    await fails('select public.planner_save_schedule($1)', [body], /trùng giờ/);
    body.sectionIds = [c1.sections[0].id, c1.sections[0].id];
    await fails('select public.planner_save_schedule($1)', [body], /Chỉ chọn một lớp/);
    body.semester = 'HK261';
    await fails('select public.planner_save_schedule($1)', [body], /Không tìm thấy học kỳ/);
  } finally { await db.query('rollback'); }
});
test('rename is restricted to the owner and cannot change the snapshot or move the schedule', async () => {
  await asUser();
  try {
    const course = await write();
    const saved = (await db.query('select public.planner_save_schedule($1) r', [{ semester: 'HK262', name: 'Lịch A', mode: 'AUTO', sectionIds: [course.sections[0].id] }])).rows[0].r;
    const { rows: [before] } = await db.query('select * from public.schedules where id=$1', [saved.id]);
    await fails("update public.schedules set name='  ' where id=$1", [saved.id], /check constraint/);
    await fails('update public.schedules set name=$1 where id=$2', ['x'.repeat(101), saved.id], /check constraint/);
    await fails('update public.schedules set user_id=$1 where id=$2', [b, saved.id], /permission denied/);
    await fails('update public.schedules set semester_id=semester_id where id=$1', [saved.id], /permission denied/);
    await fails("update public.schedules set name='Lịch B', study_days=6 where id=$1", [saved.id], /permission denied/);
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [b]);
    assert.equal((await db.query("update public.schedules set name='Lịch khác' where id=$1", [saved.id])).rowCount, 0);
    assert.equal((await db.query('delete from public.schedules where id=$1', [saved.id])).rowCount, 0);
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [a]);
    const updated = await db.query("update public.schedules set name='Lịch B' where id=$1 returning *", [saved.id]);
    assert.deepEqual(updated.rows, [{ ...before, name: 'Lịch B' }]);
    assert.equal((await db.query('delete from public.schedules where id=$1', [saved.id])).rowCount, 1);
  } finally { await db.query('rollback'); }
});
test('definer save cannot read or save another user sections', async () => {
  await asUser();
  try {
    const course = await write();
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [b]); await write();
    await fails('select public.planner_save_schedule($1)', [{ name: 'Attack', semester: 'HK262', mode: 'MANUAL', sectionIds: [course.sections[0].id] }], /đúng học kỳ và tài khoản/);
  } finally { await db.query('rollback'); }
});
test('import updates candidate, skips existing registered course, adds others atomically', async () => {
  await asUser();
  try {
    await write(input('CO2003'));
    const result = (await db.query('select public.planner_import($1) r', [{ semester: 'HK262', queriedCourse: input(), registeredCourses: [input('CO2003'), input('CO3093', 4)] }])).rows[0].r;
    assert.equal(result.courses.length, 3); assert.deepEqual(result.summary.registeredSkipped, ['CO2003']); assert.deepEqual(result.summary.registeredAdded, ['CO3093']);
  } finally { await db.query('rollback'); }
});
test('import accepts up to 100 section choices and refuses 101 without changing the existing course', async () => {
  await asUser();
  try {
    const payload = (count: number) => {
      const course = input();
      const meetings = Array.from({ length: 6 }, (_, i) => ({ dayOfWeek: i + 2, startTime: '07:00', endTime: '08:50' }));
      return { semester: course.semester, registeredCourses: [], queriedCourse: { ...course, sections: Array.from({ length: count }, (_, i) => ({ ...course.sections[0], code: `L${i + 1}`, registeredCount: 39, capacity: 40, meetings })) } };
    };
    for (const count of [51, 100]) {
      const { rows } = await db.query('select public.planner_import($1) r', [payload(count)]);
      assert.equal(rows[0].r.summary.importedSections, count);
      assert.equal(rows[0].r.courses[0].sections.length, count);
      assert.ok(rows[0].r.courses[0].sections.every((section: { meetings: unknown[]; registeredCount: number; capacity: number }) => section.meetings.length === 6 && section.registeredCount === 39 && section.capacity === 40));
    }
    await fails('select public.planner_import($1)', [payload(101)], /1–100 lớp/);
    const { rows } = await db.query("select public.planner_courses('HK262') r");
    assert.equal(rows[0].r[0].sections.length, 100);
  } finally { await db.query('rollback'); }
});
test('anonymous role cannot execute RPCs or read tables', async () => {
  await db.query('begin');
  try {
    await db.query('set local role anon');
    await fails("select public.planner_courses('HK262')", [], /permission denied/);
    await fails('select * from public.semesters', [], /permission denied/);
  } finally { await db.query('rollback'); }
});

test('database quotas cover direct writes, parent moves and editing at capacity', async () => {
  await asUser();
  try {
    const course = await write();
    const sem = (await db.query('select id from public.semesters')).rows[0].id;
    await db.query("insert into public.semesters(user_id,name) select $1, 'HK' || lpad(n::text,3,'0') from generate_series(1,29) n", [a]);
    await fails("insert into public.semesters(user_id,name) values($1,'HK999')", [a], /30 học kỳ/);
    await write(input(), course.id); // ON CONFLICT semester is valid even at capacity.
    await db.query("insert into public.courses(user_id,semester_id,code,name) select $1,$2,'C'||n,'Course' from generate_series(1,29) n", [a, sem]);
    await fails('select public.planner_write_course($1)', [JSON.stringify(input('EXTRA'))], /30 môn/);
    await db.query("update public.courses set name='Renamed' where id=$1", [course.id]);
    const source = (await db.query('select id from public.semesters where id<>$1 limit 1', [sem])).rows[0].id;
    const other = (await db.query("insert into public.courses(user_id,semester_id,code,name) values($1,$2,'OTHER','Other') returning id", [a, source])).rows[0].id;
    await fails('update public.courses set semester_id=$1 where id=$2', [sem, other], /30 môn/);
    await db.query("insert into public.sections(user_id,course_id,code) select $1,$2,'S'||n from generate_series(1,99) n", [a, course.id]);
    await fails("insert into public.sections(user_id,course_id,code) values($1,$2,'EXTRA')", [a, course.id], /100 lớp/);
    const section = (await db.query('select id from public.sections where course_id=$1 order by id limit 1', [course.id])).rows[0].id;
    await db.query("insert into public.section_meetings(user_id,section_id,day_of_week,start_time,end_time) select $1,$2,n,'09:00','09:50' from generate_series(3,7) n", [a, section]);
    await fails("insert into public.section_meetings(user_id,section_id,day_of_week,start_time,end_time) values($1,$2,2,'10:00','10:50')", [a, section], /6 buổi/);
    await db.query("update public.section_meetings set end_time='09:50' where section_id=$1 and day_of_week=3", [section]);
    const body = { semester: 'HK262', name: 'Saved timetable', mode: 'AUTO', sectionIds: [section] };
    for (let n = 0; n < 100; n++) await db.query('select public.planner_save_schedule($1)', [body]);
    await fails('select public.planner_save_schedule($1)', [body], /100 lịch/);
  } finally { await db.query('rollback'); }
});
