# Đăng nhập Google — từ project mới đến kiểm thử

Phần ứng dụng đã có nút Google, PKCE và trang `/auth/callback`. Chưa có credentials/provider cloud; vì vậy **chưa thể đăng nhập Google thật chỉ bằng cách chạy code**.

## 1. Tạo Supabase project

1. Vào [Supabase Dashboard](https://supabase.com/dashboard), tạo organization/project mới. Đặt tên `hcmut-planner`, chọn region gần người dùng và lưu database password trong password manager.
2. Trong Project Settings/Connect, lấy **Project URL** và **Publishable key**. Không lấy Secret key/service_role cho ứng dụng web hoặc Express.
3. Áp các migration trong `supabase/migrations/` vào project mới bằng quy trình migration đã kiểm tra trên staging. Không import database cũ, không dùng `db reset` với dữ liệu cần giữ.
4. Trong Authentication → URL Configuration, đặt **Site URL** là `https://planner.brainstorm-challenge.id.vn` và thêm chính xác `https://planner.brainstorm-challenge.id.vn/auth/callback` vào Redirect URLs. Dùng URL staging riêng cho staging; không dùng wildcard rộng trong production.

Chưa có tên miền/URL deploy thì có thể chuẩn bị project, nhưng cần chốt URL trước khi kiểm thử bản production. Supabase local và Supabase cloud là hai hệ thống riêng, không tự đồng bộ tài khoản hay Google credentials.

## 2. Tạo Google Cloud project và OAuth client

1. Mở [Google Cloud Console](https://console.cloud.google.com/), tạo project `HCMUT Planner`.
2. Vào **Google Auth Platform**. Cấu hình Branding: tên ứng dụng, email hỗ trợ và email liên hệ của chủ dự án. Chỉ điền các URL homepage/privacy/terms đã công khai và thực sự đúng nội dung.
3. Chọn Audience **External** để sinh viên dùng Gmail cá nhân cũng đăng nhập được. Khi còn Testing, thêm những email sẽ kiểm thử vào Test users. Khi mở cho người dùng thật, kiểm tra publishing status và các yêu cầu verification đang được console hiển thị.
4. Trong Data Access, chỉ dùng `openid`, email và profile cho đăng nhập. Không yêu cầu Drive/Gmail/Calendar hoặc offline access vì ứng dụng không cần chúng.
5. Trong Clients → Create client → **Web application**. Nên tách client local và client production để không lẫn callback.
6. Điền URL theo bảng dưới, tạo client và lưu **Client ID + Client Secret**. Không gửi Client Secret trong chat, không commit lên Git, không đặt trong `VITE_*`.

| Nơi cấu hình | Local | Production |
| --- | --- | --- |
| Google: Authorized JavaScript origins | `http://127.0.0.1:5173` | `https://planner.brainstorm-challenge.id.vn` |
| Google: Authorized redirect URIs | `http://127.0.0.1:54321/auth/v1/callback` | `https://uudmypcdrgmayqhnikig.supabase.co/auth/v1/callback`; đối chiếu với Callback URL trong Google provider của đúng project Supabase |
| Supabase: Redirect URLs | `http://127.0.0.1:5173/auth/callback` | `https://planner.brainstorm-challenge.id.vn/auth/callback` |

**Hai callback khác nhau:** Google trả về Supabase `/auth/v1/callback`; sau đó Supabase trả về HCMUT Planner `/auth/callback`. Không tráo hai URL này.

## 3. Bật Google trong Supabase cloud

1. Authentication → Sign In / Providers → Google: bật provider.
2. Dán Client ID và Client Secret của **client production**, giữ nonce validation bật.
3. Kiểm tra lại URL Configuration ở bước 1.
4. Cấu hình frontend khi build:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
VITE_GOOGLE_AUTH_ENABLED=true
```

`npm run deploy:worker` dùng chính URL và publishable key này làm bindings cho Express trên Cloudflare. Google Client Secret chỉ lưu tại Supabase provider. URL callback ứng dụng dùng hostname frontend, ví dụ `https://planner.<tên-miền>/auth/callback`. Xem [deployment](deployment.md).

Đây là build-time configuration: đổi biến `VITE_*` phải **build lại frontend**. Nút Google được ẩn khi flag chưa bật để không đưa người dùng vào luồng chưa hoạt động.

## 4. Bật Google với Supabase Docker local (tùy chọn)

Không cần bước này nếu chỉ muốn tiếp tục dùng email/password local. Không cần cloud Supabase để thử OAuth với local Supabase.

1. Tạo file `.supabase.env` ở root theo `.supabase.env.example`, điền credentials của **client local**.
2. Bỏ comment khối `[auth.external.google]` trong `supabase/config.toml`, giữ `skip_nonce_check = false`.
3. Đặt `VITE_GOOGLE_AUTH_ENABLED=true` trong `apps/web/.env.local`.
4. Khi Docker đã Resume, dùng terminal ở root repo:

```sh
set -a
source .supabase.env
set +a
npm run db:stop
npm run db:start
npm run dev
```

Nếu dev server đang chạy, dừng đúng terminal đó bằng Ctrl+C trước khi chạy lại. `db:stop` giữ dữ liệu; không thêm `--no-backup`, không reset volume.

Dùng **cùng origin và cùng trình duyệt** trong suốt luồng, ví dụ `http://127.0.0.1:5173`; không bắt đầu từ `localhost` rồi quay về `127.0.0.1`. PKCE verifier nằm trong browser storage tại origin khởi tạo.

Với `npm run preview:worker`, origin ứng dụng là `http://127.0.0.1:8787` và URL quay về app là `http://127.0.0.1:8787/auth/callback`. Callback Google → Supabase local vẫn ở cổng 54321.

## 5. Kiểm thử bắt buộc

- Bấm Google → chọn tài khoản test → consent → quay về `/auth/callback` → vào ứng dụng. Tài khoản mới chưa có học kỳ tự động.
- Refresh vẫn đăng nhập; logout rồi đăng nhập lại hoạt động.
- Hủy Google consent: có thông báo, quay lại đăng nhập được.
- Mở callback không có code, code sai/hết hạn/đã dùng: không có màn hình trắng, không lộ lỗi upstream và không tự chuyển tới URL `next` tùy ý.
- Kiểm tra email/password + email confirmation vẫn hoạt động sau khi đổi callback. Mở thư xác nhận trong cùng browser/origin đã đăng ký.
- Đăng nhập hai tài khoản khác nhau: không thấy học kỳ/môn/lịch của nhau. Đọc UI không thay thế được test trực tiếp Data API/RLS.
- Nếu đã có tài khoản email và dùng Google cùng email, kiểm tra identity linking trên staging. Không tự tạo user mới ở Express hoặc dùng email làm khóa sở hữu dữ liệu; owner vẫn là Supabase user UUID.

Automated tests kiểm tra callback/state/error handling. Chúng **không thay thế** kiểm thử Google consent thật sau khi cấu hình credentials.

## 6. Lỗi thường gặp

- `redirect_uri_mismatch`: Google redirect URI phải là callback **Supabase**, đúng scheme/host/port/path.
- `provider_disabled`: chưa bật Google provider, hoặc frontend và Auth đang trỏ khác project.
- `access_denied`: người dùng hủy, chưa được thêm làm test user, hoặc bị policy của tổ chức chặn; đối chiếu Google console.
- Thiếu code verifier: mở ở browser/origin khác, storage bị chặn hoặc liên kết đã cũ; bắt đầu lại ở cùng browser.
- Bật flag nhưng vẫn không có nút: restart Vite khi local hoặc build lại khi deploy.

Nguồn chính thức: [Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow), [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
