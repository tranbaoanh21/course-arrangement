// Runs the real Worker with Wrangler/workerd and a local HTTP fixture for Supabase.
// Does not use Docker, any real credentials, or a deployed Cloudflare Worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { setTimeout } from 'node:timers/promises';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}
const root = fileURLToPath(new URL('../', import.meta.url));
const user = '11111111-1111-4111-8111-111111111111';
const token = 'integration-fixture-token';

test('Workers runtime serves the SPA, isolates /api, and forwards authenticated requests', { timeout: 60_000 }, async () => {
  const seen = [];
  const upstream = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    seen.push({ path: url.pathname, auth: req.headers.authorization, owner: url.searchParams.get('user_id') });
    res.setHeader('Content-Type', 'application/json');
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(401).end(JSON.stringify({ code: 'bad_jwt', message: 'invalid' })); return;
    }
    if (url.pathname === '/auth/v1/user') res.end(JSON.stringify({ id: user }));
    else if (url.pathname === '/rest/v1/semesters' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      const data = JSON.parse(body);
      if (data.user_id !== user) { res.writeHead(403).end('{}'); return; }
      res.writeHead(201).end(JSON.stringify({ id: 1, name: data.name }));
    } else if (url.pathname === '/rest/v1/semesters') res.end(JSON.stringify([{ id: 1, name: 'HK262' }]));
    else res.writeHead(404).end('{}');
  });
  const upstreamPort = await listen(upstream);
  const portProbe = createServer();
  const port = await listen(portProbe);
  await new Promise(resolve => portProbe.close(resolve));
  const worker = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--local', '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', '0', '--var', 'PLANNER_LOCAL:1', '--var', `SUPABASE_URL:http://127.0.0.1:${upstreamPort}`, '--var', 'SUPABASE_PUBLISHABLE_KEY:sb_publishable_fixture'], {
    cwd: root, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exit = once(worker, 'exit');
  let output = '';
  worker.stdout.on('data', chunk => { output = (output + chunk).slice(-6000); });
  worker.stderr.on('data', chunk => { output = (output + chunk).slice(-6000); });
  const base = `http://127.0.0.1:${port}`;
  const call = (path, options) => fetch(base + path, { signal: AbortSignal.timeout(4000), redirect: 'manual', ...options });
  try {
    let health;
    for (let attempt = 0; attempt < 120 && worker.exitCode === null; attempt++) {
      try { const response = await call('/api/health'); if (response.ok) { health = await response.json(); break; } } catch { /* starting */ }
      await setTimeout(200);
    }
    assert.deepEqual(health, { status: 'ok', runtime: 'worker' }, output);
    for (const path of ['/', '/huong-dan', '/auth/callback?code=fixture']) {
      const page = await call(path, { headers: { 'Sec-Fetch-Mode': 'navigate' } });
      assert.equal(page.status, 200, path);
      assert.match(page.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/, path);
      assert.match(await page.text(), /id="root"/, path);
      if (path.startsWith('/auth/callback')) {
        assert.equal(page.headers.get('cache-control'), 'no-store');
        assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow');
      }
    }
    const api = await call('/api/semesters', { headers: { 'Sec-Fetch-Mode': 'navigate' } });
    assert.equal(api.status, 401, await api.clone().text());
    assert.match(api.headers.get('content-type') ?? '', /application\/json/);
    assert.equal(api.headers.get('cache-control'), 'no-store');
    assert.equal((await call('/api/semesters', { headers: { Origin: 'https://other.test' } })).status, 403);
    const headers = { Authorization: `Bearer ${token}`, Origin: base };
    const list = await call('/api/semesters', { headers });
    assert.equal(list.status, 200, await list.clone().text());
    assert.deepEqual(await list.json(), { semesters: [{ id: 1, name: 'HK262' }] });
    const created = await call('/api/semesters', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'HK262' }) });
    assert.equal(created.status, 201, await created.clone().text());
    assert.deepEqual(await created.json(), { semester: { id: 1, name: 'HK262' } });
    assert.equal((await call('/api/no-such-route', { headers })).status, 404);
    assert.ok(seen.some(call => call.path === '/rest/v1/semesters' && call.auth === `Bearer ${token}` && call.owner === `eq.${user}`));
  } finally {
    worker.kill('SIGTERM');
    await exit;
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
  }
});
