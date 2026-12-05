import { httpServerHandler } from 'cloudflare:node';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { supabaseConfig } from './config.js';

interface Env {
  ASSETS: Fetcher;
  API_RATE_LIMITER: RateLimit;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  PLANNER_LOCAL?: string;
}

const adapter = httpServerHandler({ port: 3000 });
let listening = false;
function json(body: object, status: number, headers: HeadersInit = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname === '/auth/callback' || pathname === '/auth/callback/') {
      if (request.method !== 'GET' && request.method !== 'HEAD') return json({ message: 'Phương thức không được hỗ trợ.' }, 405, { Allow: 'GET, HEAD' });
      // Serve SPA shell without forwarding OAuth query parameters to the asset binding.
      const asset = await env.ASSETS.fetch(new Request(new URL('/', url), { method: request.method }));
      const headers = new Headers(asset.headers);
      headers.set('Cache-Control', 'no-store');
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      headers.set('Referrer-Policy', 'no-referrer');
      return new Response(asset.body, { status: asset.status, headers });
    }
    if (pathname !== '/api' && !pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    const origin = request.headers.get('Origin');
    if (origin !== null && origin !== url.origin) return json({ message: 'Nguồn truy cập chưa được cho phép.' }, 403);
    if (pathname === '/api/health' && (request.method === 'GET' || request.method === 'HEAD')) {
      return json({ status: 'ok', runtime: 'worker' }, 200);
    }
    try {
      // Use the Cloudflare edge-provided address, never a client-supplied X-Forwarded-For chain.
      const key = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!(await env.API_RATE_LIMITER.limit({ key })).success) {
        return json({ message: 'Bạn đang thao tác quá nhanh. Vui lòng thử lại sau.' }, 429, { 'Retry-After': '60' });
      }
      if (!listening) {
        createServer(createApp({
          ...supabaseConfig(env, env.PLANNER_LOCAL !== '1'), runtime: 'worker', logRequests: true,
        })).listen(3000); // Workers virtual port, not a network listener.
        listening = true;
      }
      if (!adapter.fetch) throw new Error('Missing Workers HTTP adapter');
      return await adapter.fetch(request, env, ctx);
    } catch {
      return json({ message: 'Máy chủ chưa sẵn sàng. Vui lòng thử lại sau.' }, 503);
    }
  },
} satisfies ExportedHandler<Env>;
