# Security

HCMUT Planner chưa được kiểm toán bảo mật độc lập. Passing tests không bảo đảm ứng dụng không có lỗ hổng.

## Báo cáo lỗ hổng

Không đăng token, credentials, dữ liệu sinh viên hay PoC khai thác đang hoạt động trong public issue. Dùng GitHub Private Vulnerability Reporting nếu repository đã bật chức năng này; nếu chưa có, yêu cầu maintainer cung cấp kênh riêng trước khi gửi chi tiết. Maintainer cần bật kênh báo cáo riêng trước public release; chưa cam kết SLA xử lý.

## Quy tắc vận hành

- Không commit `.env*`, `.dev.vars*`, `.supabase.env`, access token hoặc database dump. File `.example` chỉ chứa placeholder. Nếu đã lộ credential, thu hồi/rotate trước; xóa khỏi commit mới không xóa khỏi lịch sử Git.
- Chỉ publishable/anon key được dùng ở frontend/Express; không dùng secret/service_role key cho luồng người dùng.
- API xác minh token qua Supabase Auth. PostgreSQL RLS và RPC ownership checks là lớp phân quyền bắt buộc, kể cả khi gọi thẳng Data API.
- `user_metadata` chỉ dùng hiển thị tên, không cấp quyền. Owner là UUID từ Auth, không phải email hoặc dữ liệu client gửi lên.
- Không log Authorization header, cookie, callback URL có code, refresh token hoặc văn bản đăng ký môn gốc.
- Session hiện nằm trong browser storage do Supabase SDK quản lý, không phải HttpOnly cookie. Giữ CSP, tránh HTML không tin cậy và rà XSS khi thêm tính năng.
- Worker giới hạn mặc định 120 request/IP/phút bằng Rate Limiting binding. Giới hạn gần đúng theo từng vị trí edge, không phải chống DDoS, không bao phủ Supabase Auth/Data API gọi trực tiếp. Bật Auth abuse controls trước khi mở rộng.
- Quota được enforce tại PostgreSQL cho cả RPC và Data API: 30 học kỳ/tài khoản, 30 môn/học kỳ, 30 lớp/môn, 6 buổi/lớp và 100 lịch/học kỳ. Giới hạn mỗi tài khoản không ngăn việc tạo hàng loạt tài khoản.
- Production cùng origin; Worker từ chối `Origin` không khớp và không tin `X-Forwarded-For` để rate limit. Kiểm tra origin không thay cho Bearer token hoặc RLS. Không có cổng Node/database public.
- Backend timeout upstream, trả 503 khi Auth tạm lỗi thay vì đăng xuất nhầm. Request logs chỉ có request ID, method, route template, status và duration; không ghi URL/query/body/IP/token. Không bật access log tùy tiện ở proxy/provider.
- Chỉ test tải trên staging được sở hữu/cho phép; không gọi dồn vào Web đăng kí môn chính thức.

Trước mỗi release, chạy `npm run check`, `npm audit`, integration RLS trên local/staging và checklist trong `docs/production-readiness.md`.
