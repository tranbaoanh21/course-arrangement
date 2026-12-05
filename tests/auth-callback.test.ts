import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createCallbackCompleter } from '../apps/web/src/lib/authCallback.js';

type Auth = Pick<SupabaseClient['auth'], 'exchangeCodeForSession'>;
function fakeAuth(exchange: (code: string, options?: { flowId?: string }) => unknown): Auth {
  return { exchangeCodeForSession: exchange } as Auth;
}
test('exchanges a callback once even when two effects run and the URL has been scrubbed', async () => {
  const complete = createCallbackCompleter();
  let calls = 0;
  const auth = fakeAuth(async (code, options) => {
    calls++;
    assert.equal(code, 'single-use-code');
    assert.deepEqual(options, { flowId: 'flow-id' });
    return { data: { session: { access_token: 'test-only' } }, error: null };
  });
  const first = complete('https://planner.example/auth/callback?code=single-use-code&sb_flow_id=flow-id&next=https://evil.example', () => auth);
  const replay = complete('https://planner.example/auth/callback', () => auth);
  assert.equal(first, replay);
  await first;
  assert.equal(calls, 1);
});
test('denied, missing-code and implicit callbacks never call the auth service', async () => {
  for (const [suffix, expected] of [
    ['?error=access_denied&error_description=secret', /hủy đăng nhập/],
    ['#error=server_error&error_description=secret', /Chưa thể đăng nhập/],
    ['', /không hợp lệ/],
    ['#access_token=untrusted&refresh_token=untrusted', /không hợp lệ/],
  ] as const) {
    await assert.rejects(createCallbackCompleter()(`https://planner.example/auth/callback${suffix}`, () => { throw new Error('must not call'); }), expected);
  }
});
test('expired code is actionable without leaking upstream error descriptions', async () => {
  await assert.rejects(createCallbackCompleter()('https://planner.example/auth/callback?code=old', () => fakeAuth(async () => ({ data: { session: null }, error: { code: 'flow_state_expired', message: 'secret' } }))), /hết hạn/);
});
test('successful exchange without a session is not treated as a successful login', async () => {
  await assert.rejects(createCallbackCompleter()('https://planner.example/auth/callback?code=code', () => fakeAuth(async () => ({ data: { session: null }, error: null }))), /cùng trình duyệt/);
});
