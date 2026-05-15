# 📘 Hướng Dẫn Sử Dụng CDE-OpenBIM

Chào mừng bạn đến với **CDE-OpenBIM** - Nền tảng Môi trường Dữ liệu Chung (Common Data Environment) tuân thủ tiêu chuẩn ISO 19650, tối ưu cho việc cộng tác và quản lý mô hình BIM 3D.

Dưới đây là hướng dẫn chi tiết các tính năng cốt lõi của hệ thống:

---

## 1. Quản Lý Dự Án (Projects)
*Mỗi người dùng có thể tham gia nhiều dự án. Bạn cần chọn một dự án làm "Active Project" (Dự án đang hoạt động) để xem dữ liệu tương ứng.*

- **Tạo dự án mới:** Vào tab **Dự án** ở Sidebar bên trái -> Bấm nút `+ Tạo dự án`. Điền Tên, Mã dự án (VD: `PRJ01`) và Mô tả.
- **Chuyển đổi dự án:** Bấm vào thẻ (card) của bất kỳ dự án nào trong danh sách. Hệ thống sẽ tự động tải lại Dashboard và dữ liệu của dự án đó.

---

## 2. Quản Lý Tài Liệu & Tiêu Chuẩn ISO 19650
*Hệ thống ép buộc quy tắc đặt tên file nghiêm ngặt theo ISO 19650 (VD: `PRJ-ARC-M3-0001.ifc`).*

- **Tải lên tài liệu:**
  1. Vào tab **Tài liệu** -> Bấm `+ Tải lên`.
  2. Bạn có thể kéo thả file, hệ thống sẽ tự động nhận diện và bóc tách các trường: *Dự án, Tổ chức, Phân môn, Vùng, Cấp độ, Loại file, Số thứ tự*.
  3. Nếu tên file không đúng chuẩn, bạn có thể tự chọn các trường trong Form để hệ thống tạo tên file chuẩn.
- **Quy trình phê duyệt (Workflow):**
  - Trạng thái mặc định khi tải lên là **Đang làm (WIP)**.
  - Bạn có thể **Gửi duyệt (Submit for Review)** để đổi sang trạng thái **Chờ duyệt (PENDING)**.
  - Cấp quản lý (BIM Manager/Admin) sẽ bấm **Phê duyệt (Approve)** hoặc **Từ chối (Reject)** kèm lý do. Hệ thống sẽ gửi thông báo đến người tải lên.
- **Xem nhanh 3D:** Nếu file là mô hình `.ifc`, bạn có thể bấm nút con mắt 👁️ để mở thẳng sang tab BIM 3D Viewer.

---

## 3. Trình Chiếu Mô Hình BIM 3D (Viewer)
*Viewer 3D hiệu năng cao nhờ công nghệ chuyển đổi IFC sang Fragment/GLB.*

- **Điều hướng cơ bản:**
  - Chuột trái: Xoay mô hình.
  - Chuột phải (hoặc cuộn chuột): Phóng to / Thu nhỏ.
  - Click đúp chuột phải vào 1 cấu kiện: Tự động Zoom sát vào cấu kiện đó.
- **Click chọn đối tượng:** Bấm chuột trái vào bất kỳ cấu kiện nào (cột, dầm, tường,...) để xem bảng **Thuộc tính (Properties)** hiện ra bên trái (thông tin tọa độ VN-2000, vật liệu, kích thước, ExpressID).

### ⚡ Các tính năng nâng cao trên Viewer
1. **🔍 Tìm kiếm (Search):** Bấm biểu tượng Kính lúp trên thanh công cụ. Có thể tìm nhanh các cấu kiện theo Tên, Loại (IfcWall, IfcColumn...) hoặc Vật liệu.
2. **⚡ Kiểm tra va chạm (Clash Detection):** Bấm biểu tượng Tia sét. Chọn 2 mô hình (VD: Kiến trúc và Kết cấu) -> Bấm "Chạy kiểm tra". Hệ thống sẽ bôi đỏ các điểm giao cắt. Bạn có thể xuất kết quả ra file BCF.
3. **📊 So sánh mô hình (Model Compare):** Bấm biểu tượng 2 mũi tên đối đầu. Chọn phiên bản Cũ và Mới. Hệ thống sẽ highlight: Màu xanh (Thêm mới), Màu đỏ (Bị xóa), Màu vàng (Bị sửa đổi).

---

## 4. Quản Lý Lỗi & Va Chạm (Issues)
*Nền tảng giao tiếp và xử lý xung đột trong dự án.*

- **Tạo Issue trực tiếp trên 3D (3D Pinning):**
  - Mở mô hình trong Viewer -> Bấm nút **Tạo Issue** (hình cảnh báo) trên thanh công cụ.
  - Giao diện 3D sẽ mờ đi. Bạn click vào vị trí bị lỗi trên mô hình.
  - Điền tiêu đề, mô tả, mức độ ưu tiên. Hệ thống sẽ *tự động chụp ảnh màn hình* và lưu lại vị trí Camera.
- **Xem Issue trong 3D:** Trong danh sách Issues, mở chi tiết 1 issue -> bấm **Xem trong 3D**. Camera sẽ tự động bay đúng về vị trí người tạo issue đã đánh dấu.
- **Bình luận (Thread):** Trong chi tiết Issue, bạn có thể chat/thảo luận trực tiếp với team.
- **Nhập/Xuất BCF (BIM Collaboration Format):**
  - **Xuất:** Tải issue xuống dưới dạng `.bcfzip` để mở trên các phần mềm như Revit, Tekla, Navisworks.
  - **Nhập:** Bấm `Import BCF` trong danh sách Issue để đọc file từ Navisworks trả về và tự động tạo hàng loạt issue trên web.

---

## 5. Trợ Lý AI & Thông Báo
- **🤖 Trợ lý AI (BIM Assistant):** Bấm icon con Bot góc trên bên phải. Bạn có thể hỏi AI bằng ngôn ngữ tự nhiên (VD: *"Tìm cho tôi tất cả cột bê tông ở tầng 2"*). AI sẽ tự động hiểu lệnh và bôi sáng mô hình cho bạn.
- **🔔 Thông báo (Notification):** Icon cái chuông góc phải. Sẽ báo đỏ khi có tài liệu được duyệt, bị từ chối, hoặc khi bạn được giao một issue mới.

---

## 6. Theo Dõi Dấu Vết (Audit Logs)
*Tuân thủ tiêu chuẩn minh bạch của ISO 19650.*

- Vào **Cài đặt -> tab Nhật ký (Audit Log)**.
- Mọi thao tác quan trọng (Upload file, Xóa file, Duyệt tài liệu, Đăng nhập...) đều được lưu vết không thể xóa, ghi rõ Ai làm, Làm lúc nào, và Chi tiết ra sao. (Lưu ý: Chỉ tài khoản Admin/BIM Manager mới xem được bảng này).

---
*Chúc bạn có những trải nghiệm tuyệt vời và nâng cao hiệu suất dự án cùng CDE-OpenBIM!*
