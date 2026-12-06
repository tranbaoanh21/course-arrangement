# Ảnh thật cho hướng dẫn sử dụng

Thêm ảnh chụp vào chính thư mục này. Trang `/huong-dan` tự nhận ảnh theo tên dưới đây, không cần sửa component:

| Tên file (chọn một đuôi PNG/JPG/JPEG/WebP/AVIF viết thường) | Nội dung |
| --- | --- |
| `01-dang-nhap.png` | Đăng nhập Google/email |
| `mybk-dang-ky-mon.png` | Mục “1. Đăng ký Môn học” trên MyBK |
| `mybk-dot-dang-ky.png` | Chọn đợt của học kỳ (ví dụ HK262_D2); header có tên và MSSV đã cắt khỏi PNG |
| `mybk-dang-ky-hieu-chinh.png` | Nút “ĐĂNG KÝ/ HIỆU CHỈNH” ở cuối trang |
| `03-them-mon.png` | Web đăng kí môn chính thức sau khi tra cứu môn, mở danh sách lớp và chọn toàn bộ trang để sao chép |
| `03-dan-vao-planner.png` | Dán nội dung đã sao chép vào hộp thoại “Nhập môn” trong HCMUT Planner |
| `04-xep-lich.png` | Các phương án tự động và thời khóa biểu |
| `05-tu-chon.png` | Tự chọn lớp, cảnh báo trùng giờ |
| `06-luu-lich.png` | Lịch đã lưu theo kỳ |

Nếu chưa có ảnh, trang hiển thị vị trí chờ, không tạo request ảnh hỏng. Vite đưa ảnh vào build và sinh URL tự động. Mỗi mục chỉ nên có một ảnh cùng tên gốc.

Ảnh được hiển thị đúng tỷ lệ. Có thể dùng ảnh rộng khoảng 1400–1800px, che email/thông tin cá nhân trước khi đưa vào hướng dẫn công khai.

Sửa nội dung hướng dẫn và mô tả ảnh tại `apps/web/src/content/userGuide.ts`.

## Bộ ảnh hiện tại

- Hai ảnh `03-*.png`: chủ dự án cung cấp. Ảnh bước 1 đã được cắt sẵn, hiển thị trọn file. Ảnh bước 2 đã được che MSSV trực tiếp trong file; khung hiển thị bỏ thanh trình duyệt và giữ nguyên phần HCMUT Planner. Nhãn bước xuất hiện dưới mỗi ảnh.
- `01-dang-nhap.png`: chụp form đăng nhập local trong phiên trình duyệt mới, chưa đăng nhập và không điền thông tin cá nhân.
- `02-hoc-ky.png`, `04-xep-lich.png`, `05-tu-chon.png`, `06-luu-lich.png`: chụp giao diện local với `?demo=1`, dùng dữ liệu mẫu trong bộ nhớ, không thao tác trên database thật.
- Ảnh chụp ngày 23/10/2026, viewport 1280 × 1050, tắt chuyển động để ảnh rõ nét. Ảnh xếp tự động có khóa một lớp; ảnh tự chọn minh họa một thao tác bị từ chối do trùng giờ.

Trang hướng dẫn cho phép nhấn vào ảnh để xem lớn ở tab mới. Hai ảnh sao chép/dán và ba ảnh xếp/lưu lịch dùng cùng vùng cắt trong bài và ở tab ảnh lớn; ba ảnh xếp/lưu lịch bỏ dải thông báo bản xem thử. Khi thay ảnh, kiểm tra thông tin cá nhân trực tiếp trong file trước khi phát hành, không chỉ ở khung hiển thị.
