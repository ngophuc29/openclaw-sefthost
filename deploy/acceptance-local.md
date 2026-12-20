# Kết quả nghiệm thu PoC cục bộ — 20/12/2026

Môi trường Docker Desktop Linux trên Windows, OpenClaw 2026.12.16, Ollama Qwen3 0.6B cho demo cuối. Các bước media chạy trên RTX 3060 Laptop GPU 6 GB và các công cụ hậu kỳ trên máy host. Kết quả dưới đây dùng dữ liệu sản phẩm giả lập.

## Content và tích hợp

- NestJS chạy Content Agent rồi Review Agent qua Gateway, validate bản nháp năm kênh và lưu theo job ID. Lần chạy thành công `d40ca8dc07dc6699fa2cc58b`, Content Agent `resp_5c6bc71a-4686-478e-9a82-875af4b61028`, Review Agent `resp_b6866ef3-7421-4330-91fe-80ff5cd9e6bc`. Chế độ local dùng agent để trả một câu đã xác nhận, backend tạo cấu trúc theo kênh. Model nhỏ chưa đủ ổn định để tự tạo JSON dài.
- n8n nhận cùng job ID và trả xác nhận. Token tạo job nhận HTTP 401 khi gọi duyệt còn token reviewer chuyển job tới `APPROVED`. Bằng chứng ở `artifacts/local-integrations/draft-approval.json`.
- OpenClaw gọi thành công tool MCP `digitech__read_product` và nhận đúng catalog mẫu. Gateway nhận webhook có token, từ chối request thiếu token và giới hạn agent nhận. Sau khi chuyển model local, run `915d3d25-9efd-479d-baf1-febe29e440d7` hoàn tất với `status=ok`.
- WordPress REST tạo draft ID 4. Bài bàn giao video tạo draft ID 6 và media ID 7, MIME `video/mp4`, HTTP 201. Đây là CMS test cục bộ. Tài liệu và video vẫn chờ phê duyệt theo luồng nghiệp vụ.

## Media

- Video Agent sinh storyboard hai cảnh, run `cb4e6c8b-9345-40bf-bfd3-d312354fe36d`. Có ảnh SD-Turbo 512×512, clip text-to-video và image-to-video tham chiếu ảnh chạy bằng Wan2.1-VACE-1.3B. Hai clip gốc 256×256, 17 frame, dài 2.125 giây. Một số lần chạy lại gặp lỗi Vulkan hoặc thiếu bộ nhớ, nên giữ bản render đã được kiểm tra.
- Piper tạo hai track giọng đọc tiếng Việt. Whisper Tiny trích timestamp nhưng nhận sai một số âm và tên sản phẩm. Bản xuất sử dụng timestamp đã đối chiếu và văn bản từ script gốc.
- FFmpeg ghép hai cảnh, âm thanh, phụ đề và nhãn DigiTech. Ba bản H.264/AAC dài khoảng 4,75 giây. Xem hình minh họa và metadata ở `artifacts/media/`.
- Ảnh mẫu cho thấy ly kim loại rõ nét. Ở clip text-to-video, hình dáng và chất liệu biến đổi giữa các cảnh. Clip phù hợp để minh họa pipeline và cần khâu duyệt hình ảnh trước khi dùng truyền thông. [Ảnh ghép kiểm tra khung hình](../artifacts/media/preview-contact-sheet.png)

| Thành phẩm | File tương đối |
| --- | --- |
| Key visual AI | `artifacts/media/product-ai.png` |
| Clip nguồn từ văn bản | `artifacts/media/text-scene.mp4` |
| Clip nguồn từ ảnh | `artifacts/media/image-scene.mp4` |
| Bản dọc 720×1280 | `artifacts/media/product-9x16.mp4` |
| Bản ngang 1280×720 | `artifacts/media/product-16x9.mp4` |
| Bản vuông 720×720 | `artifacts/media/product-1x1.mp4` |

## Runtime và giới hạn

- OpenClaw đọc trang health của NestJS qua profile Chrome cách ly và lưu `artifacts/local-integrations/browser-openclaw.png`. Bài test session xác nhận cùng session nhớ đúng mã test, session mới không có mã, và agent trả lại đúng mã sau khi restart Gateway. Run kiểm tra sau restart `ade1bb29-b8f1-4904-acf3-251cef131be5`. Lượt chat qua CLI đạt. Bài tự động xác nhận phản hồi chính xác trên Control UI vượt thời gian chờ.
- Khi chạy nhiều công đoạn chung GPU và Docker, WSL từng treo và được khởi động lại với xác nhận. Kiểm tra lại các container đang chạy trước đó, gồm Omni/Inoxsonfa và DigiEdu staging. Chạy render video và load LLM theo lượt để giữ VRAM. Model 1.7B từng không khởi tạo được GPU cache. Demo cuối dùng 0.6B.
- Phần triển khai trên Server công ty, Cloud API/Runway, và kết nối đúng hệ thống DigiAIPlatform/Omni đang chờ hạ tầng và quyền truy cập. Đối chứng media chạy local chứng minh pipeline tạo và lưu video. Việc mở tính năng cho người dùng thực cần thêm kiểm thử provider, role và môi trường lưu trữ.
