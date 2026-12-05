// Drop a matching image into src/assets/guide/; Vite supplies its built URL.
const images = import.meta.glob<string>('../assets/guide/*.{png,jpg,jpeg,webp,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
});

export function findGuideImage(key: string) {
  return Object.entries(images).find(([path]) => path.split('/').pop()?.replace(/\.[^.]+$/, '') === key)?.[1] || null;
}

export const guideSections = [
  {
    id: 'tai-khoan', title: 'Đăng nhập', imageKey: '01-dang-nhap',
    description: 'Đăng nhập để lưu môn và lịch học, rồi xem lại trên thiết bị khác.',
    steps: [
      'Chọn “Đăng ký”, nhập tên, email và mật khẩu nếu bạn chưa có tài khoản.',
      'Mở email xác nhận và nhấn vào liên kết trong thư. Sau đó quay lại đăng nhập.',
      'Nếu đăng nhập Google đã được bật, bạn có thể chọn “Tiếp tục với Google” thay cho email và mật khẩu.',
    ],
    imageAlt: 'Màn hình đăng nhập HCMUT Planner với lựa chọn Google và email',
  },
  {
    id: 'hoc-ky', title: 'Tạo và chọn học kỳ', imageKey: '02-hoc-ky',
    description: 'Chọn kỳ bạn muốn xếp lịch. Môn và lịch của các kỳ không bị lẫn với nhau.',
    steps: [
      'Chọn “Tạo học kỳ” ở phía trên trang.',
      'Nhập mã học kỳ, ví dụ 262 hoặc HK262, rồi chọn “Tạo học kỳ”.',
      'Khi cần xem kỳ khác, chọn lại trong danh sách học kỳ.',
    ],
    imageAlt: 'Ô chọn học kỳ và hộp thoại tạo học kỳ mới',
  },
  {
    id: 'them-mon', title: 'Thêm môn và các lớp', imageKey: '03-them-mon',
    description: 'Mở sẵn HCMUT Planner và Web đăng kí môn chính thức ở hai tab.',
    steps: [
      'Trong HCMUT Planner: chọn học kỳ → “Môn học” → “Nhập môn”.',
      'Sang Web đăng kí môn chính thức: nhập mã môn → Enter → mở danh sách lớp.',
      'Nhấn ra ngoài ô tìm kiếm, rồi Ctrl + A → Ctrl + C để sao chép cả trang.',
      'Quay lại HCMUT Planner: dán vào ô nội dung bằng Ctrl + V → “Xem danh sách lớp” để nhận diện môn và lịch học.',
      'Kiểm tra kết quả, lọc cơ sở/ngôn ngữ nếu cần → “Thêm … lớp”. Lặp lại cho môn tiếp theo.',
    ],
    note: 'Trên Mac, dùng ⌘ thay cho Ctrl. Sao chép cả phần “Phiếu đăng ký”, không cần xóa các môn đã đăng ký.',
    alternative: 'Muốn nhập tay? Chọn “Thêm thủ công”, rồi điền môn, lớp, thứ và tiết học.',
    imageAlt: 'Web đăng kí môn chính thức sau khi tra cứu SP1007 và chọn toàn bộ nội dung, gồm danh sách lớp và Phiếu đăng ký',
  },
  {
    id: 'xep-lich', title: 'Nhận gợi ý lịch', imageKey: '04-xep-lich',
    description: 'Khi đã thêm đủ môn, bạn có thể thử các phương án mà không phải dò từng lớp.',
    steps: [
      'Mở mục “Xếp lịch” và chọn “Xếp tự động”.',
      'Nếu muốn giữ một lớp, nhấn vào lớp đó để khóa. Mỗi môn chỉ khóa một lớp; nhấn lại để bỏ khóa.',
      'Chọn “Gợi ý lịch”. Ứng dụng sẽ chọn một lớp cho mỗi môn và đưa ra tối đa ba phương án không trùng giờ.',
      'Mở từng phương án để so sánh số ngày lên trường và các buổi học. Nếu thay đổi lớp đã khóa, chọn “Gợi ý lại” để cập nhật lịch.',
    ],
    note: 'Không tìm được lịch? Thử bỏ bớt lớp đã khóa hoặc thêm lớp khác cho một vài môn. Những lớp đã khóa cũng cần không trùng giờ với nhau.',
    imageAlt: 'Ba phương án tự động cùng thời khóa biểu và số ngày học',
  },
  {
    id: 'tu-chon', title: 'Tự chọn lớp', imageKey: '05-tu-chon',
    description: 'Muốn tự quyết định từng lớp? Dùng chế độ này để ghép lịch và xem kết quả ngay.',
    steps: [
      'Trong mục “Xếp lịch”, chuyển sang “Tự chọn lớp”.',
      'Chọn một lớp trong danh sách để đưa các buổi học lên lịch.',
      'Chọn lớp khác của cùng môn để thay thế, hoặc nhấn lại lớp đang chọn để bỏ.',
      'Nếu có cảnh báo trùng giờ, chọn lớp khác hoặc bỏ lớp đang trùng.',
    ],
    imageAlt: 'Chế độ tự chọn lớp và cảnh báo hai lớp trùng giờ',
  },
  {
    id: 'luu-lich', title: 'Lưu và xem lại', imageKey: '06-luu-lich',
    description: 'Lưu những lịch bạn đang cân nhắc để không phải xếp lại từ đầu.',
    steps: [
      'Chọn “Lưu lịch” ở phương án bạn muốn giữ.',
      'Mở mục “Lịch đã lưu”, rồi nhấn vào tên một lịch để xem chi tiết.',
      'Đổi học kỳ ở phía trên để xem lịch của kỳ khác.',
    ],
    note: 'Lưu lịch ở đây chưa phải là đăng ký môn thành công. Bạn vẫn cần đăng ký trên Web đăng kí môn chính thức và kiểm tra lại kết quả.',
    imageAlt: 'Danh sách lịch đã lưu theo học kỳ',
  },
];
