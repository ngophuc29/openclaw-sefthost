# Smoke test OpenClaw cục bộ — 20/12/2026

Môi trường Windows Docker Desktop, Linux container. Gateway OpenClaw **2026.12.16 (012a457)** chạy trên `http://127.0.0.1:18792`. Cổng `18789` đã được một stack khác sử dụng.

| Hạng mục | Kết quả quan sát |
| --- | --- |
| Docker và Gateway | Container healthy. `GET /healthz` trả `{"ok":true,"status":"live"}`. Control UI trả HTTP 200. |
| Cấu hình bootstrap | Config của Gateway được validate thành công. Một lần tạo config mới trong thư mục tạm cũng qua validation. |
| Agent và skill | CLI liệt kê Content Agent, Review Agent và Video Agent. Skill `campaign-content` được nhận ở trạng thái ready. |
| Chat và Local LLM | Content Agent trả đúng `POC_OK` qua Gateway, model `ollama/qwen3:0.6b` (ID `7df6b6e09427`). Lần chạy cold mất khoảng 55 giây, run ID `9034d006-3f7a-4bf4-85e4-f9342c81838d`. |
| Nội dung đa kênh | Lượt thử JSON kết thúc với phản hồi rỗng (run `20d780d2-f964-49af-bcc6-81e245498cfe`). Lượt thử lại ở dạng văn bản trả đủ tên năm kênh trong khoảng 14 giây (run `458aad2c-25b8-4628-b8cc-7b911ee47ff7`), nhưng thêm nhận định ngoài brief và chưa theo schema. Kết quả **Partial**. |
| Xác thực và policy | `POST /tools/invoke` thiếu token trả HTTP 401. Gọi `session_status` với token trả HTTP 200. Audit cơ bản sau khi giới hạn tool trả 0 critical, 0 warning. Audit sâu còn cảnh báo probe thiếu scope `operator.read`. |
| Backup/restore | Tạo archive SQLite được verify và copy ra `backups/day1-gateway.tar.gz`. Restore thử sang staging directory thành công với 38 mục. |

Những kết quả này xác nhận từng bước smoke test. Ma trận nghiệm thu PoC vẫn yêu cầu thêm bằng chứng thực thi công cụ qua UI, chạy skill đúng schema, media và tích hợp. Backup chứa state và chỉ lưu trong phạm vi máy PoC.
