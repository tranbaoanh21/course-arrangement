# Phát triển và đóng góp

1. Dùng Node.js theo `.nvmrc`, chạy `npm ci`; xem `docs/local-development.md` để chạy Supabase Docker.
2. Tạo branch riêng; giữ thay đổi có phạm vi rõ ràng. Không thêm credentials, dữ liệu sinh viên hoặc screenshot chưa che thông tin vào PR.
3. Giữ tên **HCMUT Planner** và **Web đăng kí môn chính thức**, cập nhật cả VI/EN khi đổi copy.
4. Thuật toán chỉ ưu tiên ít ngày lên trường; không tự thêm tiêu chí giờ trống hoặc ngoại lệ theo email.
5. Chạy `npm run check` và `npm audit`. Đổi Auth/RLS/RPC phải chạy thêm `npm run test:supabase` trên local/staging và kiểm tra truy cập chéo tài khoản.
6. Migrations đã áp dụng phải giữ nguyên; tạo migration tiếp theo và kiểm thử bằng database disposable. Không reset database cá nhân/production để chạy tests.
7. Không sửa UI hàng loạt hoặc xóa nguồn cũ ngoài phạm vi PR. Mô tả hành vi, test đã chạy và phần chưa kiểm chứng trong PR.

CI chỉ kiểm thử, chưa triển khai cloud. Không thêm bước deploy tự động hoặc cấp quyền ghi cloud mà chưa thống nhất quy trình release và rollback.

Repository chưa chốt license cho bản refactor; chưa được hiểu mặc định là MIT. Quyền của logo, font, icon và ảnh bên thứ ba cần được xem riêng.
