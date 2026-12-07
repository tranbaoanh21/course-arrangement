import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createApp } from '../apps/api/src/app.js';
import { AppError } from '../packages/shared/src/types.js';
let server: Server; let base: string;
let calls: { table: string; operation: string; args: unknown[] }[] = [];
let result: { data: unknown; error: unknown } = { data: [], error: null };
const db = {
  from(table: string) {
    const query = {
      select(...args: unknown[]) { calls.push({ table, operation: 'select', args }); return query; },
      insert(...args: unknown[]) { calls.push({ table, operation: 'insert', args }); return query; },
      update(...args: unknown[]) { calls.push({ table, operation: 'update', args }); return query; },
      delete() { calls.push({ table, operation: 'delete', args: [] }); return query; },
      eq(...args: unknown[]) { calls.push({ table, operation: 'eq', args }); return query; },
      order(...args: unknown[]) { calls.push({ table, operation: 'order', args }); return query; },
      limit(...args: unknown[]) { calls.push({ table, operation: 'limit', args }); return query; },
      single() { return Promise.resolve(result); },
      maybeSingle() { return Promise.resolve(result); },
      then(resolve: (value: typeof result) => unknown) { return Promise.resolve(result).then(resolve); },
    };
    return query;
  },
  rpc(name: string, args: unknown) { calls.push({ table: name, operation: 'rpc', args: [args] }); return Promise.resolve(result); },
} as unknown as SupabaseClient;
before(async () => {
  const app = createApp({}, async token => {
    if (token !== 'valid-user-token') throw new AppError('Phiên không hợp lệ.', 401);
    return { userId: 'user-a', db };
  });
  server = await new Promise<Server>((resolve, reject) => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); listener.on('error', reject); });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  base = `http://127.0.0.1:${address.port}/api`;
});
after(async () => { if (server) await new Promise<void>(resolve => server.close(() => resolve())); });
const headers = { Authorization: 'Bearer valid-user-token', 'Content-Type': 'application/json' };
test('health needs no credentials or database', async () => { const res = await fetch(`${base}/health`); assert.equal(res.status, 200); assert.match(res.headers.get('cache-control')!, /no-store/); });
test('rejects missing and invalid bearer tokens', async () => {
  calls = [];
  for (const token of ['', 'Bearer bad-token', 'Basic dXNlcg==']) {
    const res = await fetch(`${base}/semesters`, { headers: { Authorization: token } });
    assert.equal(res.status, 401);
  }
  assert.equal(calls.length, 0);
});
test('semester list scopes to verified identity, ignores client user_id', async () => {
  calls = []; result = { data: [{ id: 1, name: 'HK262' }], error: null };
  const res = await fetch(`${base}/semesters?user_id=other`, { headers });
  assert.equal(res.status, 200);
  assert.ok(calls.some(call => call.operation === 'eq' && call.args[0] === 'user_id' && call.args[1] === 'user-a'));
});
test('semester creation normalizes and uses verified identity', async () => {
  calls = []; result = { data: { id: 1, name: 'HK262' }, error: null };
  const res = await fetch(`${base}/semesters`, { method: 'POST', headers, body: JSON.stringify({ name: ' hk262 ', user_id: 'other' }) });
  assert.equal(res.status, 201);
  assert.deepEqual(calls.find(c => c.operation === 'insert')?.args, [{ name: 'HK262', user_id: 'user-a' }]);
});
test('invalid semester never reaches storage', async () => {
  calls = [];
  const res = await fetch(`${base}/semesters`, { method: 'POST', headers, body: JSON.stringify({ name: 'anything' }) });
  assert.equal(res.status, 400); assert.equal(calls.length, 0);
});
test('a new account has no automatically created semester', async () => {
  calls = []; result = { data: [], error: null };
  const res = await fetch(`${base}/semesters`, { headers });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { semesters: [] });
  assert.equal(calls.some(call => call.operation === 'insert'), false);
});
test('course reads require an explicit semester instead of defaulting to HK261', async () => {
  calls = [];
  const res = await fetch(`${base}/courses`, { headers });
  assert.equal(res.status, 400);
  assert.equal(calls.length, 0);
});
test('duplicate maps to conflict and unknown storage error does not leak detail', async () => {
  result = { data: null, error: { code: '23505', message: 'private detail' } };
  let res = await fetch(`${base}/semesters`, { method: 'POST', headers, body: JSON.stringify({ name: 'HK262' }) });
  assert.equal(res.status, 409);
  result = { data: null, error: { code: 'UNEXPECTED', message: 'secret connection string' } };
  res = await fetch(`${base}/semesters`, { headers });
  assert.equal(res.status, 503); assert.doesNotMatch(await res.text(), /secret/);
});
test('save forwards IDs only, not user-supplied snapshot or metrics', async () => {
  calls = []; result = { data: { id: 3 }, error: null };
  const res = await fetch(`${base}/schedules`, { method: 'POST', headers, body: JSON.stringify({ semester: 'HK262', name: 'Lịch A', mode: 'AUTO', sectionIds: [1], sections: [{ evil: true }], studyDays: 0, gapMinutes: -9 }) });
  assert.equal(res.status, 201);
  assert.deepEqual(calls[0].args, [{ p_input: { semester: 'HK262', name: 'Lịch A', mode: 'AUTO', sectionIds: [1] } }]);
});
test('rename changes only the name and is scoped to the verified account', async () => {
  calls = []; result = { data: { id: 3, name: 'Lịch B' }, error: null };
  const res = await fetch(`${base}/schedules/3`, { method: 'PATCH', headers, body: JSON.stringify({ name: ' Lịch B ', user_id: 'other', sections: [], study_days: 6 }) });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { schedule: { id: 3, name: 'Lịch B' } });
  assert.deepEqual(calls, [
    { table: 'schedules', operation: 'update', args: [{ name: 'Lịch B' }] },
    { table: 'schedules', operation: 'eq', args: ['id', 3] },
    { table: 'schedules', operation: 'eq', args: ['user_id', 'user-a'] },
    { table: 'schedules', operation: 'select', args: ['id,name'] },
  ]);
});
test('rename rejects invalid names and treats inaccessible schedules as not found', async () => {
  calls = [];
  for (const name of ['  ', 'x', 'x'.repeat(101)]) {
    const res = await fetch(`${base}/schedules/3`, { method: 'PATCH', headers, body: JSON.stringify({ name }) });
    assert.equal(res.status, 400);
  }
  assert.equal(calls.length, 0);
  result = { data: null, error: null };
  const res = await fetch(`${base}/schedules/3`, { method: 'PATCH', headers, body: JSON.stringify({ name: 'Lịch B' }) });
  assert.equal(res.status, 404);
});
test('rejects invalid resource IDs before accessing storage', async () => {
  calls = [];
  const res = await fetch(`${base}/courses/not-a-number`, { method: 'DELETE', headers });
  assert.equal(res.status, 400); assert.equal(calls.length, 0);
});
test('invalid JSON and oversized bodies return safe errors without calling storage', async () => {
  calls = [];
  let res = await fetch(`${base}/semesters`, { method: 'POST', headers, body: '{"private":"do-not-reflect"' });
  assert.equal(res.status, 400);
  assert.doesNotMatch(await res.text(), /do-not-reflect|SyntaxError|JSON/);
  res = await fetch(`${base}/semesters`, { method: 'POST', headers, body: JSON.stringify({ name: 'x'.repeat(520_000) }) });
  assert.equal(res.status, 413);
  assert.equal(calls.length, 0);
});
test('compressed bodies are rejected and unauthenticated bodies are not parsed', async () => {
  calls = [];
  let res = await fetch(`${base}/semesters`, { method: 'POST', headers: { ...headers, 'Content-Encoding': 'gzip' }, body: 'not-gzip' });
  assert.equal(res.status, 415);
  res = await fetch(`${base}/semesters`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad json' });
  assert.equal(res.status, 401);
  assert.equal(calls.length, 0);
});
test('database constraint and RLS errors never leak table names or SQL details', async () => {
  for (const code of ['23514', '23503', '22P02', '42501']) {
    result = { data: null, error: { code, message: 'private_table_name secret-row-detail' } };
    const res = await fetch(`${base}/semesters`, { headers });
    assert.ok([400, 403].includes(res.status));
    assert.doesNotMatch(await res.text(), /private_table_name|secret-row-detail/);
  }
});
test('quota failure returns a safe conflict, not an upstream SQL message', async () => {
  result = { data: null, error: { code: 'P0001', message: 'secret internal detail' } };
  const res = await fetch(`${base}/semesters`, { headers });
  assert.equal(res.status, 409);
  assert.match(await res.text(), /giới hạn lưu dữ liệu/);
});
test('authenticated readiness checks data while liveness remains independent', async () => {
  result = { data: [], error: null };
  assert.equal((await fetch(`${base}/ready`)).status, 401);
  assert.equal((await fetch(`${base}/ready`, { headers })).status, 200);
  result = { data: null, error: { code: 'unavailable' } };
  assert.equal((await fetch(`${base}/ready`, { headers })).status, 503);
  assert.equal((await fetch(`${base}/health`)).status, 200);
});
