# Phát triển HCMUT Planner trên máy

Code dùng React/Vite/Tailwind, Express/TypeScript và Supabase Auth/PostgreSQL. CI chỉ kiểm thử; production dự kiến chạy một Cloudflare Worker, chưa triển khai cloud.

## Yêu cầu

- Node.js 22.12+ trong nhánh 22 LTS (`nvm use` nếu có nvm), hoặc Node 24 LTS; npm.
- Docker Desktop khi chạy Supabase local. CLI Supabase đã pin trong `package.json`.
- Lần đầu Supabase tải nhiều image và cần vài GB dung lượng; kiểm tra ổ đĩa trước khi chạy.

## Chỉ xem UI mẫu

```sh
npm ci
npm run dev:ui
```

Mở <http://127.0.0.1:5173/?demo=1>. Đăng nhập mẫu: <http://127.0.0.1:5173/?demo=1&screen=login>. Hướng dẫn: <http://127.0.0.1:5173/huong-dan?demo=1>.

Dữ liệu trong `src/demo` hoàn toàn giả, chỉ nằm trong bộ nhớ của tab, không phải dữ liệu tài khoản cũ và không được seed vào PostgreSQL. Tải lại trang sẽ khôi phục dữ liệu minh họa. Query demo không hoạt động trong production build.

## Chạy đầy đủ local từ đầu

Mở Docker Desktop rồi chạy tại root repo:

```sh
npm ci
npm run db:start
npm run setup:local
npm run dev
```

`db:start` tạo stack Supabase Docker mới tên `hcmut-planner-local` và áp migration. Không tạo sẵn tài khoản, học kỳ, môn hoặc lịch.

`setup:local` đọc public key từ Supabase local, tạo `.env` (Node), `.dev.vars` (Wrangler) và `apps/web/.env.local` (Vite). Lệnh không in key hoặc ghi đè file đã có. Nếu file cũ trỏ nhầm project, đối chiếu với cấu hình Supabase local; không dùng secret/service_role key.

`npm run dev` chạy Vite và `tsx watch` cho Express song song, không cần build trước. Vite proxy `/api` về cổng 4000; không cần `VITE_API_URL`. Dùng cùng origin trong suốt phiên để tránh lẫn browser storage/PKCE.

| Thành phần | Địa chỉ local |
| --- | --- |
| Frontend | <http://127.0.0.1:5173> |
| Express API health | <http://127.0.0.1:4000/api/health> |
| Worker preview | <http://127.0.0.1:8787> |
| Supabase API | <http://127.0.0.1:54321> |
| PostgreSQL | `127.0.0.1:54322`, user/password/database local: `postgres` |
| Supabase Studio | <http://127.0.0.1:54323> |
| Hộp thư xác nhận email local | <http://127.0.0.1:54324> |

Đăng ký tài khoản mới, mở hộp thư local để xác nhận, rồi đăng nhập. Tài khoản chưa có dữ liệu: tạo học kỳ đầu tiên trước khi thêm môn. Không tự gán học kỳ mặc định và không khôi phục dữ liệu từ database cũ.

`npm run db:stop` dừng Supabase và giữ dữ liệu mới. Không dùng `db reset`, `--no-backup` hoặc xóa volume nếu không có chủ đích xóa dữ liệu.

## Cấu trúc và luồng

```text
apps/web/           React UI, Supabase session, parser, browser Web Worker
apps/api/           Express API, xác thực token và gọi Supabase Data API
packages/shared/    Domain types, Zod validation, thuật toán xếp lịch
supabase/           Config Docker local và migration PostgreSQL
tests/              Unit/API tests và integration tests riêng
scripts/setup-local.mjs  Tạo cấu hình local từ CLI
```

Frontend đăng nhập với Supabase Auth rồi gửi Bearer access token đến Express. API kiểm tra token bằng Supabase Auth, chuyển token của người dùng đến Data API, và PostgreSQL áp RLS theo `auth.uid()`. Không có JWT secret hoặc password hash tự quản lý.

Thuật toán chạy trong browser Web Worker, chọn một lớp/môn, loại trùng giờ, chỉ ưu tiên ít ngày lên trường, tối đa ba phương án. Khi cùng số ngày học, dùng mã định danh lớp để giữ thứ tự ổn định, không xét giờ trống. Khóa lớp từ UI áp dụng bình thường cho mọi tài khoản; không có ngoại lệ email cá nhân.

Lưu lịch gọi SQL RPC: database tự lấy lớp thuộc đúng tài khoản/học kỳ, kiểm tra trùng giờ, tính metrics rồi lưu snapshot. Sửa/xóa môn không làm mất snapshot lịch đã lưu.

`npm run preview:worker` build React rồi chạy `wrangler dev --local` ở 8787: React và `/api` ở cùng origin như production. `npm run preview` vẫn hỗ trợ Vite preview 4173 + Node API 4000. Wrangler bundle riêng từ `apps/api/src/worker.ts`, không dùng Node bundle làm artifact deploy.

## Google OAuth

Code đã có PKCE và `/auth/callback`, nhưng cần cấu hình provider thật mới đăng nhập được. Mặc định Google tắt; email/password vẫn dùng được với Supabase local.

Xem [Google OAuth từ đầu](google-oauth.md): tạo client local riêng, cấu hình hai callback đúng nơi, cung cấp credentials qua `.supabase.env`/environment của CLI và bật frontend flag. Restart Supabase/Vite; không đưa Client Secret vào frontend/repo. `/auth/callback` xử lý exchange code một lần, báo lỗi an toàn và xóa query/hash khỏi history. Khi chưa bật flag, UI ẩn nút Google.

Session do Supabase SDK lưu/refresh trong browser storage. Vite build sinh `_headers` cho Cloudflare, Helmet bảo vệ Express, và callback lấy SPA shell với `Cache-Control: no-store`. Dùng Worker preview để kiểm tra headers, vì Vite không áp dụng `_headers`.

## Kiểm thử

```sh
npm test
npm run typecheck
npm run build
npm run check
npm run test:worker     # workerd + HTTP fixture, không cần Docker
npm run build:worker    # bundle dry-run, không upload
npm run test:supabase   # cần Supabase local thật đang chạy
npm run preview         # Vite preview 4173 + Node API 4000
```

`npm run check` không gọi deploy hoặc truy cập tài khoản cloud. API unit tests dùng test doubles. `test:postgres` chỉ nhận PostgreSQL rỗng, disposable tên `planner_test` trên localhost qua `PLANNER_TEST_DATABASE_URL`; fixture `auth.uid()` không phải Supabase Auth thật. `test:supabase` dùng Auth/PostgREST local thật, tạo rồi xóa đúng test users có UUID ngẫu nhiên.

Thêm migration mới rồi chạy `npm run db:migrate` để cập nhật database local. Không sửa migration đã áp dụng trên một database cần giữ dữ liệu.

Quota beta ở database: 30 học kỳ/tài khoản, 30 môn/học kỳ, 100 lớp lựa chọn/môn, 6 buổi/lớp và 100 lịch/học kỳ. Khi lưu lịch vẫn chỉ chọn một lớp cho mỗi môn. Có khóa transaction theo owner để các request đồng thời không vượt quota. Migration không xóa dữ liệu cũ; tài khoản đã vượt hạn mức vẫn đọc/xóa được, nhưng không thêm mới vào phần đã đầy.
