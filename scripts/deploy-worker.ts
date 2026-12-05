import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { frontendProductionEnv, productionEnvIssues, workerBindings } from './check-production-env.js';

const frontend = frontendProductionEnv();
const issues = productionEnvIssues(frontend);
if (issues.length) {
  for (const issue of issues) console.error(`- ${issue}`);
  process.exit(1);
}

const root = fileURLToPath(new URL('../', import.meta.url));
// One environment snapshot determines the bundle/CSP and Worker project bindings.
// Only the URL and publishable/anon key are passed; never an admin key or Google secret.
const build = spawnSync('npm', ['run', 'build:web:production'], { cwd: root, env: { ...process.env, ...frontend }, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);
const args = Object.entries(workerBindings(frontend)).flatMap(([name, value]) => ['--var', `${name}:${value}`]);
const upload = spawnSync('npx', ['--no-install', 'wrangler', 'deploy', '--autoconfig=false', ...args], { cwd: root, stdio: 'inherit' });
process.exitCode = upload.status ?? 1;
