import { loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import { parseOrigin, supabaseConfig } from '../apps/api/src/config.js';

export function frontendProductionEnv() {
  return loadEnv('production', fileURLToPath(new URL('../apps/web', import.meta.url)), 'VITE_');
}

export function workerBindings(env: Record<string, string | undefined>) {
  return supabaseConfig({ SUPABASE_URL: env.VITE_SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY }, true);
}

export function productionEnvIssues(env: Record<string, string | undefined>): string[] {
  const issues: string[] = [];
  if (env.VITE_API_URL) issues.push('Bỏ VITE_API_URL: frontend và API dùng chung origin trên Cloudflare.');
  try {
    parseOrigin(env.VITE_SUPABASE_URL || '', true);
    workerBindings(env);
  } catch { issues.push('Cần VITE_SUPABASE_URL HTTPS của project thật và publishable/anon key; không dùng localhost hoặc secret/service_role.'); }
  if (!['true', 'false'].includes(env.VITE_GOOGLE_AUTH_ENABLED || '')) issues.push('Đặt VITE_GOOGLE_AUTH_ENABLED rõ ràng thành true hoặc false.');
  if (Object.keys(env).some(name => name.startsWith('VITE_') && /SECRET|PASSWORD|PRIVATE|SERVICE_ROLE|ACCESS_TOKEN/.test(name))) issues.push('Có biến VITE_* mang tên secret/private/password; hãy gỡ khỏi cấu hình frontend.');
  return issues;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = frontendProductionEnv();
  const issues = productionEnvIssues(env);
  if (issues.length) {
    for (const issue of issues) console.error(`- ${issue}`);
    process.exitCode = 1;
  } else console.log('Cấu hình frontend production hợp lệ về hình thức. Vẫn cần kiểm chứng provider/redirect/RLS trên staging.');
}
