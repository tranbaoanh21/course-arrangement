// Opt-in test: genuine local Supabase Auth + PostgREST + RLS + Express.
// Run after `npm run db:start`; never points to a hosted Supabase project.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createApp } from '../apps/api/src/app.js';
import type { Server } from 'node:http';
const local = JSON.parse(execFileSync('npx', ['--no-install', 'supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }));
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(local.API_URL).hostname), 'Never test against a hosted project');
const key = local.PUBLISHABLE_KEY || local.ANON_KEY;
const admin = createClient(local.API_URL, local.SECRET_KEY || local.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
test('real Supabase auth, API isolation, SQL validation, snapshots and sign-out', async () => {
  const suffix = crypto.randomUUID();
  const emails = [`planner-a-${suffix}@example.com`, `planner-b-${suffix}@example.com`];
  const password = `Test-${crypto.randomUUID()}!`;
  const ids: string[] = []; const tokens: string[] = [];
  const clients: SupabaseClient[] = [];
  let server: Server | undefined;
  try {
    for (const email of emails) {
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: 'Test Student' } });
      assert.ifError(created.error); ids.push(created.data.user!.id);
      const client = createClient(local.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
      const login = await client.auth.signInWithPassword({ email, password });
      assert.ifError(login.error); tokens.push(login.data.session!.access_token);
      clients.push(client);
    }
    const app = createApp({ SUPABASE_URL: local.API_URL, SUPABASE_PUBLISHABLE_KEY: key });
    server = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const address = server.address(); assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}/api`;
    const headers = (token = tokens[0]) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });
    let response = await fetch(`${base}/courses`, { method: 'POST', headers: headers(), body: JSON.stringify({ semester: 'HK262', code: 'CO2013', name: 'Hệ cơ sở dữ liệu', sections: [{ code: 'L01', meetings: [{ dayOfWeek: 2, startTime: '07:00', endTime: '08:50' }] }] }) });
    assert.equal(response.status, 201, await response.clone().text());
    const { course } = await response.json();
    // Call the public Data API directly: bypass Express and its rate limiter.
    // RLS, not API route filters, must protect every table and RPC.
    for (const table of ['semesters', 'courses', 'sections', 'section_meetings', 'schedules']) {
      const foreignRead = await clients[1].from(table).select('*').eq('user_id', ids[0]);
      assert.ifError(foreignRead.error);
      assert.deepEqual(foreignRead.data, [], `Cross-account read exposed ${table}`);
    }
    const forgedOwner = await clients[1].from('semesters').insert({ user_id: ids[0], name: 'HK999' });
    assert.equal(forgedOwner.error?.code, '42501');
    const foreignUpdate = await clients[1].from('courses').update({ name: 'Tampered' }).eq('id', course.id).select('id');
    assert.ifError(foreignUpdate.error); assert.deepEqual(foreignUpdate.data, []);
    const foreignDelete = await clients[1].from('courses').delete().eq('id', course.id).select('id');
    assert.ifError(foreignDelete.error); assert.deepEqual(foreignDelete.data, []);
    const ownSemester = await clients[1].from('semesters').insert({ user_id: ids[1], name: 'HK262' }).select('id').single();
    assert.ifError(ownSemester.error);
    const reassignment = await clients[1].from('semesters').update({ user_id: ids[0] }).eq('id', ownSemester.data!.id);
    assert.equal(reassignment.error?.code, '42501');
    const foreignSnapshot = await clients[1].rpc('planner_save_schedule', { p_input: { semester: 'HK262', name: 'Attack', mode: 'MANUAL', sectionIds: [course.sections[0].id] } });
    assert.equal(foreignSnapshot.error?.code, '22023');
    const anonymous = createClient(local.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const anonymousRpc = await anonymous.rpc('planner_courses', { p_semester: 'HK262' });
    assert.equal(anonymousRpc.error?.code, '42501');
    response = await fetch(`${base}/courses?semester=HK262`, { headers: headers(tokens[1]) });
    assert.deepEqual(await response.json(), { courses: [] });
    response = await fetch(`${base}/courses/${course.id}`, { method: 'DELETE', headers: headers(tokens[1]) });
    assert.equal(response.status, 404);
    response = await fetch(`${base}/schedules`, { method: 'POST', headers: headers(), body: JSON.stringify({ semester: 'HK262', name: 'Lịch A', mode: 'AUTO', sectionIds: [course.sections[0].id], gapMinutes: -10 }) });
    assert.equal(response.status, 201, await response.clone().text());
    const { schedule } = await response.json(); assert.equal(schedule.gapMinutes, 0);
    const foreignRename = await clients[1].from('schedules').update({ name: 'Tampered' }).eq('id', schedule.id).select('id');
    assert.ifError(foreignRename.error); assert.deepEqual(foreignRename.data, []);
    const renameBody = JSON.stringify({ name: ' Lịch đã đổi tên ' });
    response = await fetch(`${base}/schedules/${schedule.id}`, { method: 'PATCH', headers: headers(tokens[1]), body: renameBody });
    assert.equal(response.status, 404);
    response = await fetch(`${base}/schedules/${schedule.id}`, { method: 'PATCH', headers: headers(), body: renameBody });
    assert.equal(response.status, 200, await response.clone().text());
    assert.deepEqual(await response.json(), { schedule: { id: schedule.id, name: 'Lịch đã đổi tên' } });
    const directSnapshotWrite = await clients[0].from('schedules').update({ sections: [] }).eq('id', schedule.id);
    assert.equal(directSnapshotWrite.error?.code, '42501');
    const directSnapshotInsert = await clients[0].from('schedules').insert({ user_id: ids[0], semester_id: ownSemester.data!.id, name: 'Fake', mode: 'AUTO', study_days: 0, gap_minutes: 0, sections: [] });
    assert.equal(directSnapshotInsert.error?.code, '42501');
    response = await fetch(`${base}/courses/${course.id}`, { method: 'DELETE', headers: headers() }); assert.equal(response.status, 204);
    response = await fetch(`${base}/schedules?semester=HK262`, { headers: headers() });
    const renamed = (await response.json()).schedules[0];
    assert.deepEqual(renamed, { ...schedule, name: 'Lịch đã đổi tên', createdAt: renamed.createdAt });
    response = await fetch(`${base}/schedules/${schedule.id}`, { method: 'DELETE', headers: headers() }); assert.equal(response.status, 204);
    response = await fetch(`${base}/semesters`, { headers: headers('invalid-jwt') }); assert.equal(response.status, 401);
    // Limits are enforced even when requests bypass Express entirely.
    const fill = await clients[1].from('semesters').insert(Array.from({ length: 28 }, (_, n) => ({ user_id: ids[1], name: `HK${String(n).padStart(3, '0')}` })));
    assert.ifError(fill.error); // 29 existing semesters, one remaining slot.
    const race = await Promise.all(['HK997', 'HK998'].map(name => clients[1].from('semesters').insert({ user_id: ids[1], name })));
    assert.equal(race.filter(result => !result.error).length, 1);
    assert.equal(race.find(result => result.error)?.error?.code, 'P0001');
    const total = await clients[1].from('semesters').select('id', { count: 'exact', head: true });
    assert.ifError(total.error); assert.equal(total.count, 30);
    const signedOut = await clients[0].auth.signOut(); assert.ifError(signedOut.error);
    assert.equal((await clients[0].auth.getSession()).data.session, null);
    const afterLogout = await clients[0].rpc('planner_courses', { p_semester: 'HK262' });
    assert.equal(afterLogout.error?.code, '42501');
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    for (const id of ids) { const { error } = await admin.auth.admin.deleteUser(id); assert.ifError(error); }
  }
});
