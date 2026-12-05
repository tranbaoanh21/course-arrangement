import { defineConfig, loadEnv } from 'vite';
import { isPrivilegedKey } from '../../packages/shared/src/keys';
import { staticHeaders } from './staticHeaders';
import { parseOrigin } from '../api/src/config';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (isPrivilegedKey(env.VITE_SUPABASE_PUBLISHABLE_KEY || '')) throw new Error('Refusing to bundle a Supabase secret/service_role key. Use a publishable key.');
  const supabaseOrigin = env.VITE_SUPABASE_URL ? parseOrigin(env.VITE_SUPABASE_URL) : undefined;
  return {
  plugins: [{ name: 'planner-static-headers', apply: 'build', generateBundle() {
    this.emitFile({ type: 'asset', fileName: '_headers', source: staticHeaders(supabaseOrigin) });
  } }],
  esbuild: { jsx: 'automatic' },
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:4000' } },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:4000' } },
  build: { rollupOptions: { output: { manualChunks: { react: ['react', 'react-dom'], supabase: ['@supabase/supabase-js'] } } } },
  };
});
