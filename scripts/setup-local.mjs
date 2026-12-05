import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
// Read LOCAL keys without logging or overwriting existing configuration.
const status = JSON.parse(execFileSync('npx', ['--no-install', 'supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }));
const key = status.PUBLISHABLE_KEY || status.ANON_KEY;
if (!status.API_URL || !key) throw new Error('Supabase local chưa chạy. Chạy npm run db:start trước.');
if (!['127.0.0.1', 'localhost'].includes(new URL(status.API_URL).hostname)) throw new Error('Chỉ cho phép Supabase local.');
for (const [file, text] of [
  ['.env', `NODE_ENV=development\nSUPABASE_URL=${status.API_URL}\nSUPABASE_PUBLISHABLE_KEY=${key}\n`],
  ['.dev.vars', `SUPABASE_URL=${status.API_URL}\nSUPABASE_PUBLISHABLE_KEY=${key}\n`],
  ['apps/web/.env.local', `VITE_SUPABASE_URL=${status.API_URL}\nVITE_SUPABASE_PUBLISHABLE_KEY=${key}\nVITE_GOOGLE_AUTH_ENABLED=false\n`],
]) {
  if (existsSync(file)) { console.log(`Giữ nguyên ${file} đã có.`); continue; }
  writeFileSync(file, text, { flag: 'wx', mode: 0o600 });
  console.log(`Đã tạo ${file} (không ghi key vào log).`);
}
