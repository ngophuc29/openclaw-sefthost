# Workspace mẫu cho PoC OpenClaw

Tạo ba agent trên bản OpenClaw đã ghim và trỏ từng agent đến workspace riêng. Sao chép các thư mục `content-agent`, `review-agent` và `video-agent` vào máy thử. Mỗi thư mục chứa `AGENTS.md` dành cho agent tương ứng. Giữ thư mục `skills` trong workspace Content Agent. [Agent workspace](https://docs.openclaw.ai/concepts/agent-workspace) · [Skills](https://docs.openclaw.ai/tools/skills)

Trong policy của Gateway, cho Content Agent sử dụng Review Agent theo phạm vi thử nghiệm đã cấu hình. Cấp model và tool video cho Video Agent, xác nhận từng tool trước khi dùng. Các file chỉ dẫn mô tả hành vi. Gateway và backend thực thi quyền truy cập. [Cross-agent policy](https://docs.openclaw.ai/gateway/config-tools/sessions-and-subagents)

Kiểm tra skill bằng `openclaw skills check`. Chạy thử một brief đầy đủ và một brief thiếu dữ liệu. Lưu lại bản nháp JSON và kết quả review. Dùng Video Agent lập storyboard, sau đó xác nhận một cảnh có ảnh test để thử `video_generate`.

## Brief giả lập

- Mã brief `POC-BINH-01`
- Sản phẩm mẫu là bình giữ nhiệt S-01 dung tích 500 ml, màu bạc
- Đối tượng thử nghiệm là nhân viên văn phòng
- Giọng văn gọn, trung tính, tiếng Việt
- CTA là “Xem thông tin sản phẩm”
- Từ khóa SEO là “bình giữ nhiệt 500 ml”
- Đầu vào video tùy chọn là một ảnh sản phẩm mẫu đã được phép dùng

Mẫu này chưa có giá, đường dẫn, khả năng giữ nhiệt theo giờ hay chương trình khuyến mãi. Ghi các trường còn thiếu vào `missingInfo` và dùng dữ liệu đã có để viết nội dung có thể kiểm chứng.
