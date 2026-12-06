// Drop a matching image into src/assets/guide/; Vite supplies its built URL.
const images = import.meta.glob<string>('../assets/guide/*.{png,jpg,jpeg,webp,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
});

export function findGuideImage(key: string) {
  return Object.entries(images).find(([path]) => path.split('/').pop()?.replace(/\.[^.]+$/, '') === key)?.[1] || null;
}

interface GuideSection {
  id: string;
  title: string;
  imageKey: string;
  imageAlt: string;
  description: string;
  link?: { label: string; href: string };
  steps?: string[];
  note?: string;
  alternative?: string;
}

export const guideSections: readonly GuideSection[] = [
  {
    id: 'tai-khoan', title: 'Đăng nhập', imageKey: '01-dang-nhap',
    description: 'Trên HCMUT Planner, chọn “Tiếp tục với Google” (khuyến khích).',
    imageAlt: 'Màn hình đăng nhập HCMUT Planner với lựa chọn Google và email',
  },
  {
    id: 'mo-mybk', title: 'Vào mục đăng ký môn học', imageKey: 'mybk-dang-ky-mon',
    link: { label: 'Mở MyBK', href: 'https://mybk.hcmut.edu.vn/my/index.action' },
    description: 'rồi chọn “1. Đăng ký Môn học” trong “Ứng dụng cho sinh viên”.',
    imageAlt: 'MyBK: mục 1. Đăng ký Môn học trong Ứng dụng cho sinh viên',
  },
  {
    id: 'chon-dot-dang-ky', title: 'Chọn đợt đăng ký', imageKey: 'mybk-dot-dang-ky',
    description: 'Chọn mã đợt có đuôi _D2 của học kỳ cần xếp, ví dụ HK262_D2.',
    imageAlt: 'Danh sách đợt đăng ký môn học và mục HK262_D2',
  },
  {
    id: 'mo-dang-ky-hieu-chinh', title: 'Mở trang đăng ký/hiệu chỉnh', imageKey: 'mybk-dang-ky-hieu-chinh',
    description: 'Lướt xuống cuối trang, rồi bấm “ĐĂNG KÝ/ HIỆU CHỈNH”.',
    imageAlt: 'Nút ĐĂNG KÝ/ HIỆU CHỈNH ở cuối trang đăng ký môn học',
  },
  {
    id: 'them-mon', title: 'Thêm môn và các lớp', imageKey: '03-them-mon',
    description: 'Mở sẵn HCMUT Planner và Web đăng kí môn chính thức ở hai tab.',
    steps: [
      'Trên Web đăng kí môn chính thức, nhập mã môn → Enter → mở danh sách lớp.',
      'Nhấn ra ngoài ô tìm kiếm, rồi Ctrl + A → Ctrl + C để sao chép cả trang.',
      'Quay lại HCMUT Planner, tạo hoặc chọn học kỳ (ví dụ HK262) → “Môn học” → “Nhập môn”.',
      'Dán bằng Ctrl + V → “Xem danh sách lớp”. Kiểm tra kết quả, rồi bấm “Thêm … lớp”.',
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
