# Quy chuẩn nghiệm thu OpenClaw self-host local

Áp dụng cho PoC DigiAIPlatform v1.1.50 trên máy local. Tiêu chí này dùng để nghiệm thu phiên bản sau khi khép kín các luồng, bên cạnh [kết quả đã ghi nhận](acceptance-local.md) và [ma trận TC-01 đến TC-14](../research-openclaw-ai-video-v1.1.50.md). Một mục chỉ được tính đạt khi có kết quả kiểm thử trên phiên bản bàn giao.

## 1. Điều kiện công bố hoàn thành

1. **Khởi động lại được từ bộ bàn giao.** Một người có Docker và bộ runtime/model local theo tài liệu có thể dựng Gateway, Ollama, NestJS, n8n và WordPress test. Cấu hình mẫu, version/digest, lệnh kiểm tra và vị trí bằng chứng đều được ghi. Credential lưu trong môi trường local, còn cấu hình mẫu dùng placeholder.
2. **Hai luồng nghiệp vụ chạy xuyên suốt.** Một lần gửi brief tạo được job nội dung hoặc job video, theo dõi được tiến độ, rồi có bản nháp trên CMS thử nghiệm. Reviewer thực hiện bước duyệt bằng quyền riêng. Có bằng chứng trả cùng `jobId` khi gửi lại đúng yêu cầu với cùng khóa idempotency.
3. **Đủ 14 test case.** TC-01 đến TC-14 đều đạt điều kiện local bên dưới. Có hai brief sản phẩm khác nhau và một brief thiếu dữ liệu dùng cho các ca dương tính và âm tính. Hai lượt video dùng dữ liệu thật trong phạm vi test và render clip mới.
4. **Có bằng chứng phục hồi.** Kiểm tra lỗi render, restart Gateway/worker, mất tạm thời kết nối CMS và phục hồi backup vào môi trường riêng. Ghi trạng thái cuối của job và cách xử lý lại.
5. **Đủ hồ sơ bàn giao.** Compose, hướng dẫn vận hành, mô tả model, agent/skill mẫu, log test, artifact ảnh/video, workflow n8n, mã bản nháp, giới hạn đã quan sát và hướng tích hợp tiếp theo.

**Pass** yêu cầu chạy thành công và có bằng chứng. **Partial** ghi rõ phần đạt và ca còn thiếu. **Fail** dùng khi ca đã chạy nhưng sai kết quả. **Blocked** ghi nguyên nhân và điều kiện cần có để chạy. Tính hoàn thành local khi toàn bộ điều kiện trên đạt và ma trận là **14/14 Pass**. Công bố riêng những yêu cầu cần hạ tầng công ty, Cloud API/Runway hoặc hệ thống DigiAIPlatform/Omni thật.

## 2. Luồng nội dung cần đạt

**Brief → NestJS → Content Agent → Review Agent → bản nháp → n8n → reviewer duyệt.**

- Nhận brief có mã sản phẩm, dữ kiện nguồn, đối tượng, CTA, thông tin thương hiệu và kênh cần tạo. Dùng hai sản phẩm khác nhau. Có ca thiếu thông tin cần thiết để kiểm tra `missingInfo` và yêu cầu bổ sung.
- Content Agent áp dụng Custom Skill. Facebook có nội dung, CTA và hashtag. Website có title, meta description, outline và nội dung SEO. Zalo có thông báo ngắn và CTA. TikTok có caption, hook và kịch bản ngắn. YouTube có tiêu đề, mô tả và kịch bản. Mỗi bản nháp đáp ứng schema và bám brief.
- Review Agent nhận brief gốc và bản nháp, trả kết quả có cấu trúc. Ca có thông tin sai hoặc claim thiếu căn cứ đi tới `NEEDS_REVISION`. Backend kiểm tra schema và ghi ID hai lượt agent trước khi lưu.
- n8n xác thực webhook và trả đúng `jobId`. Token tạo nháp gọi duyệt bị từ chối. Reviewer được cấp quyền có thể duyệt bản nháp đã qua review.
- Nếu chạy chế độ `caption`, ghi vai trò của agent và template trong evidence. Ca kiểm chứng Custom Skill và nội dung theo brief thứ hai vẫn cần đạt đủ schema trên luồng được dùng để nghiệm thu.

## 3. Luồng video cần đạt

**Brief + ảnh tham chiếu → video job → storyboard OpenClaw → render cảnh → giọng đọc → phụ đề → ghép và xuất → WordPress test → duyệt.**

| Điểm kiểm tra | Điều kiện đạt |
| --- | --- |
| Tạo job | Backend trả mã job ngay sau khi nhận request. Input lưu cùng job. CLI hoặc UI có thể đọc trạng thái, lỗi và đầu ra. |
| Storyboard | Video Agent trả danh sách cảnh có prompt, loại đầu vào, lời đọc và thời lượng. Worker nhận trực tiếp đầu ra có cấu trúc của agent. |
| Ảnh và render | Có ảnh model tạo từ text, một cảnh text-to-video và một cảnh image-to-video từ ảnh đã xác định. Log gắn model, prompt và asset cho từng cảnh. File mới thuộc chính job đang kiểm thử. |
| Giọng đọc và phụ đề | Piper hoặc provider local tạo lời đọc tiếng Việt. Phụ đề lấy timestamp từ audio và dùng script làm nguồn kiểm tra. Người nghiệm thu xem clip và kiểm tra tên, số liệu, lời đọc và thời điểm hiện chữ. |
| Hậu kỳ và xuất bản nháp | Có MP4 9:16, 16:9 và 1:1. `ffprobe` xác nhận kích thước và stream hình/tiếng. Preview mở được. Logo và phụ đề nằm trong khung. WordPress trả draft ID và media ID liên kết với job. |
| Chất lượng hình | Cảnh dùng ảnh tham chiếu giữ được hình dáng nhận diện của sản phẩm. Kiểm tra lỗi lóe khung, nhảy hình, sai tỷ lệ và biến dạng. Chỉ đưa artifact qua mục duyệt khi đáp ứng tiêu chí hình của brief. |
| Một lượt thao tác | Một request/chat tạo job và thực hiện các bước đến bản nháp. Người vận hành xem tiến độ và xử lý lỗi từ job. Các lệnh render, ghép và upload chạy qua worker. |

Ghi trạng thái tối thiểu `QUEUED → STORYBOARD → RENDERING → ASSEMBLING → SAVING → DRAFT`. Kết thúc lỗi bằng `FAILED` hoặc `INTERRUPTED`, có mã lỗi và bước dừng. Retry phải dùng artifact đã xác minh khi có thể và tránh sinh trùng bản nháp. Chạy hai lượt render theo thứ tự trên máy GPU 6 GB. So sánh thời gian, số lần retry và chất lượng của từng lượt. File fixture hoặc video đã tạo ở một lượt khác chỉ được dùng cho bài thử hậu kỳ.

## 4. Ma trận chốt Pass

| ID | Bằng chứng cần có |
| --- | --- |
| TC-01 | Control UI gửi brief, nhận phản hồi và hiển thị hoặc cung cấp trace của một tool đã gọi thành công. |
| TC-02 | Custom Skill chạy trên brief mới, trả schema hợp lệ và xử lý ca thiếu dữ liệu qua `missingInfo`. |
| TC-03 | Hai lượt Content/Review có ID riêng, có trace bàn giao và kết quả review. Ghi vị trí điều phối thực tế. |
| TC-04 | API, webhook và MCP hoạt động với quyền hợp lệ. Request thiếu/sai token bị từ chối. Webhook có run ID và kết quả terminal thành công. |
| TC-05 | OpenClaw dùng profile Chromium cách ly, đọc dữ liệu trên trang test và lưu screenshot. |
| TC-06 | Agent nhớ đúng dữ liệu cùng session, phiên mới giữ phạm vi ngữ cảnh đúng, cùng session vẫn nhớ sau khi restart Gateway. |
| TC-07 | Job sinh ảnh từ prompt. File mở được, metadata khớp yêu cầu và người duyệt kiểm tra hình mẫu. |
| TC-08 | Một video job đi từ storyboard qua text-to-video và image-to-video, có đủ ba tỷ lệ, preview và bản nháp CMS. |
| TC-09 | Có track giọng đọc tiếng Việt, phụ đề theo timestamp, và xác nhận nội dung/timing trên clip cuối. |
| TC-10 | Hai brief hợp lệ sinh đủ năm bản nháp đúng schema. Brief sai hoặc thiếu dữ kiện đi qua nhánh đòi bổ sung hoặc sửa. |
| TC-11 | n8n chạy workflow có xác thực, ghi execution hoặc log receipt với cùng job ID và từ chối request không hợp lệ. |
| TC-12 | NestJS gọi Gateway, validate output, lưu draft bền và chống trùng. Thử cùng khóa/cùng input, cùng khóa/khác input và trạng thái sau restart. |
| TC-13 | WordPress/CMS local nhận draft và attachment từ job, đọc lại được trạng thái và file mở được. |
| TC-14 | Kiểm tra quyền tạo, đọc và duyệt bằng các credential local tách riêng. Request sai quyền bị từ chối. Chụp kết quả audit và kiểm tra Gateway/CDP chỉ mở trong phạm vi PoC. |

## 5. Trình tự triển khai khi tiếp tục

1. **Nối job video trước.** Thêm API tạo/xem job, lưu trạng thái và worker điều phối các bước đã có. Nối lưu media và draft WordPress. Giữ chế độ render fixture để thử lỗi và hậu kỳ, có trường provenance để phân biệt.
2. **Khép luồng content và Control UI.** Thay catalog một sản phẩm bằng fixture hai sản phẩm, chạy Custom Skill trên brief đầy đủ và thiếu dữ kiện, đo schema và truy vết tool trực tiếp trong chat.
3. **Kiểm tra đường lỗi.** Gửi trùng request, khởi động lại worker và mô phỏng CMS không sẵn sàng. Xác minh có thể tiếp tục hoặc retry với trạng thái rõ ràng. Kiểm tra người tạo thiếu quyền duyệt và reviewer chỉ duyệt draft hợp lệ.
4. **Nghiệm thu.** Chạy lại 14 TC theo thứ tự, lưu live artifact, rà các điểm Partial, cập nhật kết quả. Nghiệm thu local trước khi lên lịch kiểm tra môi trường công ty.

## 6. Cách lưu bằng chứng

Mỗi lượt có `runId` hoặc thời điểm để tạo thư mục `artifacts/acceptance/<run-id>/`. Với từng TC, ghi phiên bản Compose/OpenClaw, model, input đã bỏ thông tin nhạy cảm, expected/actual, trạng thái và link log hoặc artifact. Đối chiếu `jobId` với Gateway run ID, n8n execution/receipt và WordPress draft/media ID ở cả luồng content lẫn video.

Khi bàn giao, giữ một bộ bằng chứng cho **lượt chạy mới**. Ghi bản render 9:16/16:9/1:1, file âm thanh, SRT, metadata `ffprobe`, ảnh màn hình, kết quả audit và kết quả restore. Không ghi token, mật khẩu hoặc khóa provider vào log, screenshot, workflow export và tài liệu chia sẻ.
