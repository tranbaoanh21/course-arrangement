# HCMUT Planner

Ứng dụng xếp lịch học cho sinh viên: tạo học kỳ, nhập/import các lớp, nhận tối đa ba phương án cô đọng, tự chọn lớp và lưu thời khóa biểu theo từng kỳ.

Cách gọi trên UI và tài liệu: **HCMUT Planner** là ứng dụng này; **Web đăng kí môn chính thức** là [trang đăng ký môn của trường](https://mybk.hcmut.edu.vn/dkmh/dangKyMonHocForm.action). Trong bản EN, tên thứ hai là **Official course registration website**. Không viết tắt tên ứng dụng thành “Planner” khi chỉ website.

## Stack

- React 19 + Vite + Tailwind CSS + TypeScript strict.
- Express 5 + TypeScript: Node.js khi phát triển, Cloudflare Workers ở production.
- Supabase Auth (email/password, Google OAuth) + PostgreSQL 17 với RLS.
- Thuật toán chạy trong browser Web Worker; lịch đã lưu là snapshot.
- Supabase CLI quản lý Docker cho database/Auth local.

## Chạy local từ đầu

Yêu cầu Node.js 22.12+ (nhánh 22 LTS) hoặc 24 LTS và Docker Desktop đang mở:

```sh
npm ci
npm run db:start
npm run setup:local
npm run dev
```

Mở **http://127.0.0.1:5173**. Đăng ký tài khoản mới, xác nhận email trong hộp thư local ở **http://127.0.0.1:54324**, rồi tự tạo học kỳ đầu tiên.

Kiểm thử đúng runtime Workers trên máy: chạy `npm run preview:worker`, mở **http://127.0.0.1:8787**. Lệnh này không upload.

Chỉ xem UI, chưa cần database:

```sh
npm run dev:ui
```

Mở **http://127.0.0.1:5173/?demo=1**. Đây chỉ là dữ liệu minh họa trong bộ nhớ, không phải dữ liệu thật.

## Giao diện và ngôn ngữ

Mặc định là **Sáng · 🇻🇳 VI**, không phụ thuộc giao diện hệ điều hành. Có thể đổi sang Tối hoặc 🇺🇸 EN ở trang đăng nhập, navbar (menu trên điện thoại) và hướng dẫn. Lựa chọn được lưu trên trình duyệt, đồng bộ giữa các tab; không ghi vào tài khoản. Tên môn, mã lớp và nội dung từ HCMUT giữ nguyên. Ảnh minh họa trong hướng dẫn không bị đổi màu theo theme.

Trong dialog “Nhập môn”, link hướng dẫn mở tab mới tại bước thêm môn để giữ nội dung đang dán. Chế độ demo vẫn chỉ dùng dữ liệu trong bộ nhớ dù không còn banner thông báo.

## Cấu trúc

```text
apps/web/        Frontend TypeScript, giữ UI trắng–xanh HCMUT Planner
apps/api/        Express API
packages/shared/ Types, validation và thuật toán
supabase/        Config local và migration PostgreSQL
tests/           Kiểm thử
scripts/         Công cụ cấu hình local
wrangler.jsonc   Worker entrypoint, static assets, routing và edge rate limit
docs/            Hướng dẫn
```

`npm run check` chạy tests, typecheck và build. GitHub Actions đã có CI cho stack mới (code checks + Supabase local/RLS), **chưa có CD/deploy tự động** và chưa chạy trên remote cho bản refactor. Database mới không có tài khoản, môn hoặc lịch được seed sẵn. Google OAuth có callback PKCE riêng nhưng cần credentials/provider; chưa bật mặc định.

Kiến trúc triển khai: **một Cloudflare Worker phục vụ React tĩnh và API Express trên cùng origin; Supabase phục vụ Auth/PostgreSQL**. Không cần VPS, Vercel, Caddy hoặc registry. Docker vẫn dùng cho Supabase local/CI.

Chuẩn bị release: [deployment từ đầu](docs/deployment.md), [production readiness](docs/production-readiness.md), [Google OAuth từ đầu](docs/google-oauth.md), [security](SECURITY.md). Chưa phát hành license cho bản refactor. Bản release giữ ảnh hướng dẫn gốc cần bật opt-in rõ ràng; file nguồn không được che bởi CSS.

Xem [hướng dẫn phát triển local](docs/local-development.md) để biết ports, cấu hình environment, OAuth và integration tests. Ảnh cho trang `/huong-dan` đặt tại [apps/web/src/assets/guide](apps/web/src/assets/guide/README.md).
