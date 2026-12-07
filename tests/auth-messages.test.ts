import test from 'node:test';
import assert from 'node:assert/strict';
import { authErrorMessage } from '../apps/web/src/lib/authMessages.js';
import { translate } from '../apps/web/src/lib/i18n.js';
import { credentialsSchema, parseOrThrow } from '../packages/shared/src/validation.js';

test('unconfirmed email has a clear next step in Vietnamese', () => {
  assert.match(authErrorMessage({ code: 'email_not_confirmed' }, 'login'), /chưa xác nhận email.*Mở thư xác nhận/);
});
test('rate limits explain waiting without inventing a cooldown duration', () => {
  const message = authErrorMessage({ code: 'over_email_send_rate_limit' }, 'signup');
  assert.match(message, /Đợi một lúc/);
  assert.doesNotMatch(message, /\d+ (giây|phút)/);
});
test('email signup rate limits suggest Google only when it is available', () => {
  const error = { code: 'over_email_send_rate_limit', status: 429 };
  const googleAvailable = { googleAvailable: true };
  const message = authErrorMessage(error, 'signup', googleAvailable);
  assert.equal(message, 'Hãy chọn Tiếp tục với Google');
  assert.equal(translate('en', message), 'Choose “Continue with Google”');
  assert.match(authErrorMessage(error, 'signup', { googleAvailable: false }), /Đợi một lúc/);
  assert.match(authErrorMessage(error, 'login', googleAvailable), /Đợi một lúc/);
  assert.match(authErrorMessage({ code: 'over_request_rate_limit', status: 429 }, 'signup', googleAvailable), /thử quá nhiều lần/);
});
test('unknown provider errors never expose raw English or internal details', () => {
  assert.equal(authErrorMessage({ code: 'unknown', message: 'SQL connection secret' }, 'signup'), 'Chưa thể tạo tài khoản. Vui lòng thử lại sau.');
  assert.match(authErrorMessage({ code: 'provider_disabled' }, 'google'), /email và mật khẩu/);
});
test('network and credential errors are actionable', () => {
  assert.match(authErrorMessage(new TypeError('Failed to fetch'), 'login'), /Kiểm tra mạng/);
  assert.match(authErrorMessage({ code: 'invalid_credentials' }, 'login'), /Email hoặc mật khẩu/);
});
test('credential validation uses Vietnamese while preserving its constraints', () => {
  assert.throws(() => parseOrThrow(credentialsSchema, { email: 'not-email', password: 'password123' }), /email hợp lệ/);
  assert.throws(() => parseOrThrow(credentialsSchema, { email: 'student@example.com', password: 'short' }), /ít nhất 8 ký tự/);
});
