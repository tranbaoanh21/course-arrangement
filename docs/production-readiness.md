# Production readiness — HCMUT Planner

Rà soát ngày 05/12/2026 cho phương án **một Cloudflare Worker + Supabase Free**. Đã áp schema lên Supabase cloud và kiểm tra production build tại máy; chưa push GitHub, upload Worker, gắn domain hoặc đổi nameserver. Không phải pentest và không cam kết tải/uptime.

## Đã chuẩn bị

- Express dùng chung với Node dev; production chạy qua HTTP adapter của Workers. React tĩnh và API cùng hostname, không còn cấu hình VPS/Caddy hoặc Vercel. Docker vẫn dùng với Supabase local/CI.
- Route `/api` không rơi vào SPA fallback. Worker từ chối Origin khác hostname, rate-limit trước Auth, trả JSON. `/_headers` trong build cấu hình CSP theo Supabase origin; Worker phục vụ callback với `no-store` và `noindex`.
- Giữ Supabase Auth PKCE, Bearer JWT và RLS theo UUID. Giữ schema, validation, quota database và snapshot. Khung ảnh hướng dẫn bước 1 khớp với PNG đã cắt sẵn, không thay PNG.
- `deploy:worker` build frontend và thiết lập Workers bindings bằng cùng một bộ URL/publishable key. Guard kiểm tra biến production và hash ảnh nhạy cảm đã biết. Không có CD tự động.
- CI kiểm tra Node/API, TypeScript, Vite, dry-run bundling, workerd local và Supabase local. Rate limit trên edge không phải global, không áp vào Supabase trực tiếp.

## Bằng chứng cần phân biệt

- `npm run check`: 59 tests, TypeScript và build qua. `npm audit --audit-level=high`: không báo lỗ hổng dependency tại thời điểm kiểm tra.
- Wrangler dry-run bundle thành công, không upload. Workerd local chạy qua kiểm thử với upstream HTTP mô phỏng: SPA, callback headers, API JSON, origin guard, chuyển JWT và tạo học kỳ.
- Browser mở login và `/huong-dan`; callback Google lỗi giả lập xóa query khỏi URL, không phản chiếu lỗi thô. Không có page error trong các ca đó.
- `test:supabase` đã qua ở lần chuẩn bị trước; chưa chạy lại suite local trong lần này.
- Supabase cloud `uudmypcdrgmayqhnikig`: migration history có đúng `20261022000100` và `20261104104422`; RLS bật trên cả 5 bảng, 5 quota triggers, `anon` không có quyền SELECT. Data API trả 401 với publishable key nhưng không có JWT người dùng. Không seed tài khoản hay dữ liệu.
- Cloud security advisor: một cảnh báo về `planner_save_schedule` là `SECURITY DEFINER` có quyền gọi cho `authenticated`. Đây là RPC snapshot có chủ đích, dùng `auth.uid()` và kiểm tra lớp/học kỳ cùng owner, giới hạn quyền gọi cho user đã xác thực; vẫn cần kiểm thử cách ly hai tài khoản trên domain thật.
- Supabase Auth xác nhận Google provider bật và chuyển đến Google với đúng redirect URI của project. Publishable key nằm trong `.env.production.local` được Git ignore; production build qua. Chưa thử luồng người dùng hoàn tất Google OAuth trên domain, TLS hoặc giới hạn CPU/throughput production.

## Việc còn lại trước công khai

1. Chủ dự án đã chọn giữ ảnh bước 2. Dùng `ALLOW_ORIGINAL_GUIDE_IMAGE=1` khi chủ đích release ảnh gốc; flag không sửa PNG và file vẫn có thể tải trực tiếp. Nếu thay ảnh về sau, kiểm tra trực tiếp PNG mới và cập nhật frame/test nếu kích thước thay đổi.
2. Trên domain thật, kiểm tra RLS với hai tài khoản, xác nhận Google consent và callback hoàn tất, đăng xuất và tải lại. Nếu giữ email signup, kiểm tra SMTP/email confirmation. Chưa hoàn thiện luồng quên mật khẩu cho email/password.
3. Zone Free hiện Pending; chưa đổi DNS tại P.A Việt Nam. Đối chiếu records và có xác nhận của chủ domain trước khi đổi nameservers. Sau khi qua test, upload đúng Worker, gắn subdomain bằng Custom Domain và xác minh TLS, callback/cache headers và health/readiness thực tế. Không tạo A record VPS.
4. Bổ sung privacy/terms, kênh báo lỗi, quy trình xóa tài khoản, quyền logo/ảnh và license do chủ dự án chọn. Rà secrets/hook CI/CD cũ trước push.
5. Chuẩn bị backup/restore staging, theo dõi lỗi và hạn mức Workers/Supabase. Cloudflare không loại bỏ Supabase Free inactivity pause; có health xanh không đồng nghĩa DB/Auth khỏe.

Xem [deployment.md](deployment.md) và [Google OAuth](google-oauth.md).
