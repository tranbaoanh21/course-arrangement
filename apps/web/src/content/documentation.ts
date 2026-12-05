export const overviewSections = [
  { id: 'muc-dich', title: 'Mục đích sử dụng' },
  { id: 'tinh-nang', title: 'Bạn có thể làm gì?' },
  { id: 'pham-vi', title: 'Những điều cần biết' },
];

export const plannerFeatures = [
  {
    title: 'Xếp lịch cho từng học kỳ',
    description: 'Tạo học kỳ bạn đang chuẩn bị, chẳng hạn HK262, rồi thêm các môn dự định học. Môn và lịch của những kỳ trước vẫn ở đó để bạn xem lại.',
  },
  {
    title: 'Lấy danh sách lớp từ Web đăng kí môn chính thức',
    description: 'Sao chép nội dung từ Web đăng kí môn chính thức rồi dán vào HCMUT Planner, thay vì gõ lại từng lớp. Kiểm tra kết quả, lọc theo cơ sở và ngôn ngữ, rồi chọn những lớp bạn muốn thêm. Bạn cũng có thể nhập tay.',
  },
  {
    title: 'Gom lịch vào ít ngày hơn',
    description: 'Nhận tối đa ba phương án, mỗi môn một lớp và không trùng giờ. Các phương án được ưu tiên theo số ngày lên trường ít nhất.',
  },
  {
    title: 'Giữ lớp bạn đã chốt',
    description: 'Nếu đã chọn được lớp ưng ý, hãy khóa lớp đó. Khi gợi ý lịch, ứng dụng sẽ giữ nguyên lớp này và chọn lớp cho những môn còn lại.',
  },
  {
    title: 'Tự chọn từng lớp',
    description: 'Chọn lớp để xem ngay trên lịch tuần, đổi lớp nếu thấy chưa hợp. Nếu hai lớp trùng giờ, bạn sẽ được báo trước khi thêm vào lịch.',
  },
  {
    title: 'Lưu lịch để xem lại',
    description: 'Giữ những phương án bạn đang cân nhắc trong từng học kỳ. Lịch đã lưu không thay đổi khi bạn chỉnh sửa hay xóa môn sau đó.',
  },
];

export const plannerLimits = [
  'HCMUT Planner không phải Web đăng kí môn chính thức và không đăng ký môn hay giữ chỗ giúp bạn. Sau khi chọn được lịch, bạn vẫn cần đăng ký trên Web đăng kí môn chính thức.',
  'Sĩ số không cập nhật theo thời gian thực. Planner mặc định bỏ lớp đầy khi xếp lịch. Bạn có thể chọn nhập lớp đầy để xếp dự phòng; lớp đã đăng ký vẫn được giữ lại.',
  'Lịch hiển thị theo tuần, từ thứ 2 đến thứ 7, tiết 2–12 (07:00–17:50), chưa xét tuần học riêng. Hãy đối chiếu lại tuần học và điều kiện đăng ký trên Web đăng kí môn chính thức.',
  'Với danh sách quá nhiều lớp, ứng dụng có thể dừng trước khi thử hết các cách chọn. Bạn sẽ thấy thông báo khi điều này xảy ra; những phương án lúc đó chỉ là kết quả tốt nhất trong phần đã kiểm tra.',
];
