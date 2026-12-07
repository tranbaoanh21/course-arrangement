type AuthAction = 'login' | 'signup' | 'google' | 'logout';
const messages: Record<string, string> = {
  email_not_confirmed: 'Bạn chưa xác nhận email. Mở thư xác nhận rồi quay lại đăng nhập.',
  invalid_credentials: 'Email hoặc mật khẩu chưa đúng. Kiểm tra lại rồi thử lại.',
  email_address_invalid: 'Email chưa đúng định dạng. Hãy kiểm tra lại địa chỉ bạn vừa nhập.',
  email_address_not_authorized: 'Email này chưa được phép đăng ký. Hãy thử một địa chỉ khác.',
  email_exists: 'Email này đã có tài khoản. Bạn có thể chuyển sang đăng nhập.',
  user_already_exists: 'Email này đã có tài khoản. Bạn có thể chuyển sang đăng nhập.',
  weak_password: 'Mật khẩu chưa đủ mạnh. Hãy dùng ít nhất 8 ký tự, kết hợp chữ và số.',
  over_email_send_rate_limit: 'Bạn vừa yêu cầu gửi nhiều email. Đợi một lúc rồi thử lại và kiểm tra cả thư rác.',
  over_request_rate_limit: 'Bạn vừa thử quá nhiều lần. Đợi một lúc rồi thử lại.',
  signup_disabled: 'Hiện chưa thể tạo tài khoản mới. Vui lòng thử lại sau.',
  session_expired: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.',
  session_not_found: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.',
  request_timeout: 'Kết nối đang chậm. Kiểm tra mạng rồi thử lại.',
  flow_state_expired: 'Liên kết đăng nhập đã hết hạn. Hãy bắt đầu đăng nhập lại.',
  flow_state_not_found: 'Không thể hoàn tất đăng nhập. Hãy bắt đầu lại trên cùng trình duyệt.',
  bad_code_verifier: 'Không thể hoàn tất đăng nhập. Hãy mở liên kết trên trình duyệt đã dùng để đăng ký.',
  pkce_verifier_not_found: 'Không thể hoàn tất đăng nhập. Hãy mở liên kết trên trình duyệt đã dùng để đăng ký.',
  bad_code_verifier_expired: 'Liên kết đăng nhập đã hết hạn. Hãy bắt đầu đăng nhập lại.',
  bad_oauth_callback: 'Chưa thể đăng nhập bằng Google. Thử lại hoặc dùng email và mật khẩu.',
  bad_oauth_state: 'Chưa thể đăng nhập bằng Google. Hãy bắt đầu đăng nhập lại.',
};
export function authErrorMessage(error: unknown, action: AuthAction, options: { googleAvailable?: boolean } = {}): string {
  const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' ? error.code : '';
  if (action === 'signup' && code === 'over_email_send_rate_limit' && options.googleAvailable) return 'Hãy chọn Tiếp tục với Google';
  if (messages[code]) return messages[code];
  if (['provider_disabled', 'oauth_provider_not_supported'].includes(code) && action === 'google') return 'Đăng nhập Google hiện chưa bật. Bạn có thể dùng email và mật khẩu.';
  if (error instanceof TypeError || (error instanceof Error && error.name === 'AuthRetryableFetchError')) return 'Chưa kết nối được với dịch vụ đăng nhập. Kiểm tra mạng rồi thử lại.';
  return {
    login: 'Chưa thể đăng nhập. Vui lòng thử lại sau.',
    signup: 'Chưa thể tạo tài khoản. Vui lòng thử lại sau.',
    google: 'Chưa thể đăng nhập bằng Google. Thử lại hoặc dùng email và mật khẩu.',
    logout: 'Chưa thể đăng xuất. Vui lòng thử lại.',
  }[action];
}
