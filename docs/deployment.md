# Triển khai HCMUT Planner trên Cloudflare

Một **Cloudflare Worker** phục vụ React tĩnh và Express ở cùng origin, mục tiêu là `https://planner.brainstorm-challenge.id.vn`. Browser gọi API qua `/api` và đăng nhập trực tiếp với Supabase Auth. Express xác thực JWT rồi chuyển token người dùng vào Supabase Data API để giữ RLS. Không cần VPS, Vercel, Caddy hoặc registry.

## 1. Kiểm tra local

```sh
npm ci
npm run check
npm run test:worker
npm run build:worker
```

`build:worker` chỉ đóng gói dry-run. `test:worker` chạy workerd thật với HTTP fixture; `npm run test:supabase` kiểm tra Auth/PostgREST/RLS thật và cần Docker local. Xem [hướng dẫn local](local-development.md) để chạy Worker preview ở 8787.

Trước khi push hoặc publish: rà file nguồn/build để không vô tình gửi dữ liệu cá nhân. Ảnh bước 2 đang dùng bản đã che MSSV trực tiếp trong file, không dựa vào CSS. Hash guard chặn bản ảnh cũ đã biết nhưng không thay thế việc mở và kiểm tra ảnh mới. Rà secrets trong lịch sử Git và các integration tự deploy cũ trước khi push.

## 2. Supabase và hostname

- Tạo Supabase cloud hoặc dùng đúng project đã chọn. Apply migrations theo thứ tự sau khi thử staging và backup; không chạy reset DB thật. Lấy Project URL và publishable key.
- Đặt Supabase Site URL là `https://planner.brainstorm-challenge.id.vn` và thêm `https://planner.brainstorm-challenge.id.vn/auth/callback` vào Redirect URLs.
- Theo [Google OAuth](google-oauth.md), cấu hình đúng hai callback: Google → Supabase; Supabase → ứng dụng. Nếu giữ email signup, cấu hình SMTP và thử thư xác nhận.
- Đặt các biến sau trong `apps/web/.env.production.local` (Git ignore) hoặc environment của terminal:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
VITE_GOOGLE_AUTH_ENABLED=false
```

Các biến này public. Không đặt DB password, Google Client Secret, secret key/service_role hoặc access token vào Vite. Không đặt `VITE_API_URL`. Chỉ bật flag Google sau khi provider đã cấu hình.

## 3. Upload, sau đó gắn Custom Domain

Chỉ chạy khi đã xác nhận đúng account/project, ảnh đã sạch và kiểm tra qua:

```sh
npx --no-install wrangler login
npx --no-install wrangler whoami
npm run deploy:worker
```

Script kiểm tra biến production và ảnh trước khi upload. Vite sinh `_headers` cho static assets; runtime bindings được lấy từ đúng URL/key của frontend. Không dùng `wrangler deploy` trực tiếp để bỏ qua guard. Nếu account đã có Worker tên `hcmut-planner`, xác nhận đúng dự án trước khi upload. `workers.dev` và preview URLs tắt theo mặc định.

Khi domain đã **Active trong Cloudflare của đúng account**, vào **Workers & Pages → hcmut-planner → Settings → Domains & Routes → Add → Custom Domain**, nhập `planner.<tên-miền>`. Cloudflare tạo bản ghi DNS và chứng chỉ HTTPS. **Không tự tạo A record** cho Worker. Nếu hostname đã được dùng, xem nó phục vụ dịch vụ nào trước khi thay bất kỳ bản ghi nào. Nếu DNS chưa ở Cloudflare, onboard zone và đối chiếu các record (kể cả MX/TXT) trước khi đổi nameserver; không cần chuyển registrar.

Ngày 05/12/2026: zone Free `brainstorm-challenge.id.vn` đã **Active** với `jimmy.ns.cloudflare.com` và `peaches.ns.cloudflare.com`. Đã đối chiếu 7 bản ghi chuyển từ P.A: 2 A (`@`, `api`), 3 CNAME (`www`, `mail`, `mx`) và 2 MX. Các bản ghi này vẫn ở chế độ DNS-only. Panel P.A hiển thị ưu tiên MX là 10 cho cả hai, nhưng cả ba nameserver P.A trước khi chuyển đều trả về 0 cho cả hai; giữ 0 trên Cloudflare theo DNS đã đối chiếu. Tên miền vẫn đăng ký tại P.A; nay quản lý bản ghi DNS có hiệu lực trên Cloudflare.

Đã gắn `planner.brainstorm-challenge.id.vn` vào Worker `hcmut-planner` mà không sửa các bản ghi cũ. Đã xác minh HTTPS và `/api/health` trả `runtime: worker`. Đăng nhập Google bằng tài khoản thật và kiểm tra tạo/lưu lịch vẫn cần được chạy sau khi mở site.

## 4. Xác minh và vận hành

- Kiểm tra HTTPS, `/`, `/huong-dan` và `/auth/callback`. Callback phải `no-store`. `/api/health` trả `runtime: worker`; `/api/ready` cần Bearer token thật để kiểm tra Auth/PostgREST. Health xanh không chứng minh DB khỏe.
- Thử đăng nhập email/Google, tạo học kỳ/môn, xếp/lưu lịch, reload và đăng xuất. Kiểm tra hai tài khoản không đọc/ghi chéo. Không log token, callback query chứa code hoặc văn bản nhập từ trường.
- Worker tránh thời gian đánh thức container kiểu Render Free, nhưng giới hạn CPU/request và độ trễ upstream vẫn tồn tại. Supabase Free có thể pause khi ít hoạt động; theo dõi DB/Auth riêng.
- Rate limit `120/IP/60s` gần đúng theo từng edge, không bao phủ truy cập Supabase trực tiếp. Trước release xác minh namespace ID `26150` không trùng limiter khác trong account.
- GitHub Actions chỉ **CI**. Nếu bật Workers Builds/CD sau này, chạy guard trước publish và không dùng project production cho nhánh preview. Rollback Worker/asset không rollback DB, DNS hay OAuth; giữ migration tương thích ngược, backup ngoài hệ thống và thử restore trên staging.

Nguồn: [Express trên Workers](https://developers.cloudflare.com/workers/tutorials/deploy-an-express-app/), [Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Supabase project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).
