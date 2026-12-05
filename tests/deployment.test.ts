import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { createApp } from '../apps/api/src/app.js';
import { serverConfig } from '../apps/api/src/config.js';
import { timeoutFetch } from '../apps/api/src/upstream.js';
import { staticHeaders } from '../apps/web/staticHeaders.js';
import { productionEnvIssues, workerBindings } from '../scripts/check-production-env.js';
import { releaseAssetIssues } from '../scripts/check-release-assets.js';

async function listen(server: Server) {
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const address = server.address(); assert.ok(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}`;
}
async function close(server: Server) {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

test('Node config fails closed on missing keys, unsafe origins and proxy settings', () => {
  const env = { NODE_ENV: 'production', SUPABASE_URL: 'https://projectref.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', CORS_ORIGINS: 'https://planner.test' };
  assert.equal(serverConfig(env).settings.trustProxy, false);
  assert.deepEqual(serverConfig(env).settings.corsOrigins, ['https://planner.test']);
  for (const extra of [{ SUPABASE_URL: 'http://127.0.0.1:54321' }, { SUPABASE_PUBLISHABLE_KEY: 'sb_secret_bad' }, { CORS_ORIGINS: '*' }, { CORS_ORIGINS: '' }, { TRUST_PROXY: 'true' }, { PORT: 'bad' }, { UPSTREAM_TIMEOUT_MS: '999999' }]) assert.throws(() => serverConfig({ ...env, ...extra }));
});

test('same-origin deployment derives its Worker bindings from the frontend project', () => {
  const valid = { VITE_SUPABASE_URL: 'https://projectref.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_testing', VITE_GOOGLE_AUTH_ENABLED: 'false' };
  assert.deepEqual(productionEnvIssues(valid), []);
  assert.ok(productionEnvIssues({ ...valid, VITE_API_URL: 'https://api.planner.test' }).length);
  assert.deepEqual(workerBindings(valid), { SUPABASE_URL: valid.VITE_SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: valid.VITE_SUPABASE_PUBLISHABLE_KEY });
});

test('static headers allow same-origin API and the configured Supabase project only', () => {
  const headers = staticHeaders('https://projectref.supabase.co');
  assert.match(headers, /connect-src 'self' https:\/\/projectref.supabase.co;/);
  assert.match(headers, /frame-ancestors 'none'/);
  assert.match(headers, /\/assets\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
});

test('release guard rejects the known original screenshot by default and supports explicit opt-in', () => {
  const png = readFileSync(new URL('../apps/web/src/assets/guide/03-dan-vao-planner.png', import.meta.url));
  // If the owner has replaced the file, the guard may pass; do not force their edit back.
  const original = createHash('sha256').update(png).digest('hex') === 'b56c94d9b8b425dc0fa7fab1389d922b21f750ee60bf0b0844b22030ac773563';
  assert.equal(releaseAssetIssues(png).length, original ? 1 : 0);
  assert.deepEqual(releaseAssetIssues(png, true), []);
  assert.deepEqual(releaseAssetIssues(new Uint8Array([1, 2, 3])), []);
});

test('CORS preflight needs no token, reflects only exact allowed origins', async () => {
  const server = createServer(createApp({ corsOrigins: ['https://planner.test'] }));
  const base = await listen(server);
  try {
    const allowed = await fetch(`${base}/api/semesters`, { method: 'OPTIONS', headers: { Origin: 'https://planner.test', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } });
    assert.equal(allowed.status, 204);
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://planner.test');
    assert.equal(allowed.headers.get('access-control-allow-credentials'), null);
    assert.match(allowed.headers.get('access-control-allow-headers')!, /Authorization/);
    assert.match(allowed.headers.get('vary')!, /Origin/);
    const denied = await fetch(`${base}/api/health`, { headers: { Origin: 'https://planner.test.evil.test' } });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
    assert.equal((await fetch(`${base}/api/health`)).status, 200);
  } finally { await close(server); }
});

test('rate limiting works without Worker and returns Retry-After; health remains live', async () => {
  const server = createServer(createApp({ rateLimit: 2 }));
  const base = await listen(server);
  try {
    assert.equal((await fetch(`${base}/api/semesters`)).status, 401);
    assert.equal((await fetch(`${base}/api/semesters`)).status, 401);
    const limited = await fetch(`${base}/api/semesters`);
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('retry-after')) > 0);
    assert.equal(limited.headers.get('cache-control'), 'no-store');
    assert.equal((await fetch(`${base}/api/health`)).status, 200);
  } finally { await close(server); }
});

test('temporary upstream Auth failure is 503 rather than an invalid-session 401', async () => {
  let upstreamStatus = 503;
  const upstream = createServer((_req, res) => { res.writeHead(upstreamStatus, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ code: 'unexpected_failure', msg: 'private upstream data' })); });
  const SUPABASE_URL = await listen(upstream);
  const server = createServer(createApp({ SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' }));
  const base = await listen(server);
  try {
    let result = await fetch(`${base}/api/semesters`, { headers: { Authorization: 'Bearer test' } });
    assert.equal(result.status, 503); assert.doesNotMatch(await result.text(), /private upstream/);
    upstreamStatus = 401;
    result = await fetch(`${base}/api/semesters`, { headers: { Authorization: 'Bearer test' } });
    assert.equal(result.status, 401);
  } finally { await close(server); await close(upstream); }
});

test('upstream timeout aborts stalled responses including bodies, without retrying', async () => {
  let calls = 0;
  const upstream = createServer((_req, res) => { calls++; res.writeHead(200, { 'Content-Type': 'application/json' }); res.flushHeaders(); });
  const base = await listen(upstream);
  try {
    const response = await timeoutFetch(100)(base);
    await assert.rejects(response.text(), /abort|timeout/i);
    assert.equal(calls, 1);
  } finally { await close(upstream); }
});
