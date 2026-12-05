import { isPrivilegedKey } from '@planner/shared/keys';

export interface Settings {
  runtime?: 'node' | 'worker';
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  corsOrigins?: string[];
  trustProxy?: false | 'loopback' | 1;
  rateLimit?: number;
  rateWindowMs?: number;
  upstreamTimeoutMs?: number;
  logRequests?: boolean;
}

export function parseOrigin(value: string, production = false): string {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Use an HTTP(S) origin without path or credentials.');
  if (production && (url.protocol !== 'https:' || /(^|\.)(localhost|example\.com|example\.supabase\.co)$/.test(url.hostname) || /^(127\.|0\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname) || url.hostname.startsWith('['))) throw new Error('Production requires a public HTTPS origin.');
  return url.origin;
}

function integer(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new Error('Invalid numeric server setting.');
  return parsed;
}

export function supabaseConfig(env: { SUPABASE_URL?: string; SUPABASE_PUBLISHABLE_KEY?: string }, production: boolean) {
  const SUPABASE_URL = parseOrigin(env.SUPABASE_URL || '', production);
  const SUPABASE_PUBLISHABLE_KEY = env.SUPABASE_PUBLISHABLE_KEY || '';
  if (!SUPABASE_PUBLISHABLE_KEY || isPrivilegedKey(SUPABASE_PUBLISHABLE_KEY) || /replace|placeholder|example/i.test(SUPABASE_PUBLISHABLE_KEY) || !/^(sb_publishable_|eyJ)/.test(SUPABASE_PUBLISHABLE_KEY)) throw new Error('Use a Supabase publishable/anon key, never a secret key.');
  return { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY };
}

export function serverConfig(env: NodeJS.ProcessEnv) {
  const production = env.NODE_ENV === 'production';
  const supabase = supabaseConfig(env, production);
  const corsOrigins = [...new Set((env.CORS_ORIGINS || (production ? '' : 'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:4173')).split(',').map(value => value.trim()).filter(Boolean).map(value => parseOrigin(value, production)))];
  if (!corsOrigins.length) throw new Error('Configure CORS_ORIGINS explicitly.');
  const trust = env.TRUST_PROXY || 'false';
  if (!['false', 'loopback', '1'].includes(trust)) throw new Error('TRUST_PROXY must be false, loopback or 1.');
  return {
    host: env.HOST || '127.0.0.1',
    port: integer(env.PORT, 4000, 1, 65535),
    settings: {
      ...supabase, corsOrigins,
      trustProxy: trust === '1' ? 1 : trust === 'loopback' ? 'loopback' : false,
      rateLimit: integer(env.API_RATE_LIMIT, 120, 1, 10000),
      rateWindowMs: 60_000,
      upstreamTimeoutMs: integer(env.UPSTREAM_TIMEOUT_MS, 8000, 100, 30000),
      logRequests: production,
    } satisfies Settings,
  };
}
