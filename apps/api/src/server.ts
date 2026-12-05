import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { serverConfig } from './config.js';

try {
  const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const { host, port, settings } = serverConfig(process.env);
  const server = createApp(settings).listen(port, host, () => {
    console.log(JSON.stringify({ event: 'server_started', port, runtime: 'node' }));
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 5_000;
  server.on('error', () => { console.error('Server could not start. Check bind address and port.'); process.exitCode = 1; });
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    console.log(JSON.stringify({ event: 'server_stopping' }));
    const deadline = setTimeout(() => process.exit(1), 10_000).unref();
    server.close(() => { clearTimeout(deadline); process.exit(0); });
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
} catch {
  // Never dump environment values or URLs that might contain credentials.
  console.error('Invalid server configuration. Check .env against .env.example and docs/deployment.md.');
  process.exitCode = 1;
}
