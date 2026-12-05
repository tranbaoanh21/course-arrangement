import test from 'node:test';
import assert from 'node:assert/strict';
import { productionEnvIssues } from '../scripts/check-production-env.js';
const valid = { VITE_SUPABASE_URL: 'https://projectref.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_not-a-real-key', VITE_GOOGLE_AUTH_ENABLED: 'true' };
test('production config guard accepts public configuration, not secrets, localhost or placeholders', () => {
  assert.deepEqual(productionEnvIssues(valid), []);
  for (const value of ['http://127.0.0.1:54321', 'https://localhost', 'https://example.supabase.co', 'https://projectref.supabase.co/other', 'https://user:pass@projectref.supabase.co']) assert.ok(productionEnvIssues({ ...valid, VITE_SUPABASE_URL: value }).length);
  assert.ok(productionEnvIssues({ ...valid, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_do-not-publish' }).length);
  assert.ok(productionEnvIssues({ ...valid, VITE_GOOGLE_CLIENT_SECRET: 'do-not-publish' }).length);
  assert.ok(productionEnvIssues({ ...valid, VITE_GOOGLE_AUTH_ENABLED: '' }).length);
});
