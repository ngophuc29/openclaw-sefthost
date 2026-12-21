# Kết quả nghiệm thu PoC cục bộ — 20–21/12/2026

Môi trường Docker Desktop Linux trên Windows, OpenClaw 2026.12.16, Ollama Qwen3 0.6B cho demo cuối. Các bước media chạy trên RTX 3060 Laptop GPU 6 GB và các công cụ hậu kỳ trên máy host. Kết quả dưới đây dùng dữ liệu sản phẩm giả lập.

## Đối chiếu 12 đầu ra bàn giao

| # | Đầu ra | Tình trạng và tài liệu |
| --- | --- | --- |
| 1 | OpenClaw self-hosted | Đã chạy trên Docker Desktop local. Server công ty đang chờ môi trường được cấp để nghiệm thu Docker Engine, truy cập Control UI và Domain/TLS nếu cần. |
| 2 | Docker Compose và cấu hình | Có [Compose Gateway](../compose.yaml), [Compose tích hợp](../compose.integrations.yaml) và hướng dẫn cấu hình cho local. Phần media đang dùng runtime trên host Windows. |
| 3 | Hướng dẫn cài đặt và vận hành | Có [runbook triển khai](README.md), [hướng dẫn tự chạy](../Huong-dan-chay-va-kiem-thu-OpenClaw.md) tách Setup và Test, kèm câu chat và CLI tương ứng ở các bước có thể chạy qua chat. |
| 4 | Cấu hình AI Model Provider | Đã chạy Ollama, SD-Turbo, Wan, Piper và Whisper local. [Cấu hình hybrid](../research-openclaw-ai-video-v1.1.50.md#mô-hình-hybrid--local-llm-và-cloud-api) mô tả đường Cloud. Cần credential và môi trường được cấp để chạy Cloud API. |
| 5 | Danh sách tính năng đã khảo sát | [Báo cáo tính năng](../research-openclaw-ai-video-v1.1.50.md#2-nghiên-cứu-các-tính-năng-của-openclaw) có định nghĩa, cơ chế và từng nhóm khả năng. |
| 6 | Kết quả từng test case | [Ma trận TC-01 đến TC-14](../research-openclaw-ai-video-v1.1.50.md#ma-trận-kiểm-thử-và-bằng-chứng) ghi 14/14 Pass trong phạm vi chức năng local qua các lượt thử đã lưu. Chất lượng hình ảnh và giọng đọc của từng video có bằng chứng riêng. |
| 7 | Agent và Custom Skill mẫu | Có [Content, Review và Video Agent](../openclaw-poc/README.md) và Custom Skill `campaign-content` chạy qua MCP local. |
| 8 | Demo AI Content | Hai sản phẩm cho năm kênh, brief thiếu trả dữ kiện cần bổ sung. Website đi qua WordPress draft và có bước duyệt riêng. |
| 9 | Demo AI Video | Có MP4 synth từ text và ảnh qua Wan VACE. Bản demo giới thiệu đèn giữ ảnh tham chiếu và có ba tỷ lệ, lời đọc, phụ đề và preview WordPress. |
| 10 | Demo API và webhook | Có NestJS, Gateway API, webhook n8n và WordPress REST local, kèm kiểm thử token, lặp request và lưu nháp. |
| 11 | Đánh giá DigiAIPlatform | [Báo cáo tích hợp](../research-openclaw-ai-video-v1.1.50.md#5-ai-content-production-và-tích-hợp-digiaiplatform) đối chiếu luồng hiện có và mô hình kết nối. Đã thử với NestJS/n8n/CMS local. Kết nối DigiAIPlatform/Omni thật chờ endpoint, danh tính và tenant test. |
| 12 | Đề xuất kiến trúc và bước tiếp theo | [Thiết kế Omni](../research-openclaw-ai-video-v1.1.50.md#62-hướng-tích-hợp-nếu-pilot-cần-dùng-thường-xuyên) giao Omni quản lý job, asset và quyền duyệt. Báo cáo có phạm vi pilot và đề xuất Content Studio, Video Studio, Marketing Planner và Automation. |

## Bản demo đèn bàn L-02 giữ nguyên hình sản phẩm

- Job `ec5d068bf894ead0c95a5e5b` chạy từ Video Agent qua worker Windows đến `DRAFT`, xuất MP4 9:16 `720×1280`, 16:9 `1280×720` và 1:1 `720×720`. Cả ba bản dài 5,792 giây, dùng H.264/AAC và có phụ đề viết `L-02`, `5 W`. Kiểm tra khung hình lấy mẫu mỗi giây cho cả ba tỷ lệ xác nhận chao, thân và chân đèn luôn nằm trong khung, chữ nằm ngoài vùng sản phẩm.
- Ảnh minh họa [L-02](../poc-app/samples/l02-reference.png) được tạo bằng SD-Turbo. `reference.png` của job có cùng SHA-256 với ảnh mẫu, `export-evidence.json` ghi nguồn `reference-pan-and-zoom`, API trả `reference-image-and-ffmpeg`. Endpoint ảnh yêu cầu token và trả `401` khi thiếu token. Bản demo dùng ảnh giả lập. Để làm video catalog thật, thay ảnh bằng ảnh đúng SKU đã được phép sử dụng.
- WordPress draft `58` liên kết media `59`. Preview trả HTTP `200` với `video/mp4` và có cùng SHA-256 với file dọc tại máy. Chạy lệnh ở [TC-08, ca E](../Huong-dan-chay-va-kiem-thu-OpenClaw.md#tc-08--tạo-video-và-xuất-ba-tỷ-lệ) để tạo lại. Video, phụ đề, log, ảnh ghép kiểm tra khung hình và bằng chứng nguồn nằm ở `artifacts/jobs/video/ec5d068bf894ead0c95a5e5b/`.
- Whisper Large V3 Turbo đọc lại audio từ MP4 cuối và nhận đủ tên đèn bàn, mã `L02`, `5W`, màu trắng và CTA. Sai lệch lớn nhất giữa mốc lời đọc và phụ đề là 165 ms, dưới ngưỡng 450 ms. Ba tỷ lệ dùng cùng track AAC. Bằng chứng trong `voice-acceptance.json`. Lần chạy song song với một job khác gặp thiếu RAM, lần chạy riêng đã đạt.
- Bản demo giữ ảnh và tạo chuyển động bằng zoom. Bằng chứng text-to-video và image-to-video bằng Wan vẫn ở các lượt render model riêng, trong đó bản đèn `dbce20986280671a4d611706` có lỗi biến dạng sản phẩm.
- Chế độ reference thiếu ảnh trả `400`. Lệnh `--fixture --draft-only` chạy lại thành công với job `05f187471440b84d269295f4`, WordPress draft `61`, media `62` và đủ ba tỷ lệ. Job ghi rõ nguồn `ffmpeg-fixture`.

## Kiểm tra lại nội dung, SEO và quyền truy cập ngày 21/12

- Bình S-01 `69ff22fe40c51b8d1c951fb8` và đèn L-02 `e288e52f5383938e270f85db` có hai run ID agent, đủ năm kênh, receipt n8n khớp job và bản Website trong WordPress draft `53` và `57`. Đọc lại WordPress REST xác nhận ba thẻ H2, đoạn trích chứa đúng `metaDescription` và cả hai bài ở trạng thái `draft`. Brief `293307d7d95598c2f9dc8cba` trả `NEEDS_INPUT` và yêu cầu đủ năm trường còn thiếu.
- Kiểm thử quyền trên job chuẩn `6a7d1f941f94e6a8d6b64ac8` đạt cả 10 phép thử. Gateway deep audit trả `0 critical`, `0 warning`. CDP truy cập được từ loopback Gateway và bị cô lập khỏi API container.

## Chạy lại các ca lỗi từ hướng dẫn tự kiểm thử

- Parser đọc lại đúng hai cảnh từ phản hồi đã lưu của job fixture `63820da8cd3b1d747de4e6ea` và job model `dbce20986280671a4d611706`. Cả hai phản hồi ban đầu lặp tiêu đề dưới dạng `[[Scene 1:]]` và `Scene 1:`. Năm test hồi quy xác nhận bỏ đúng nhãn trình bày, từ chối storyboard thiếu hoặc thừa cảnh và chỉ gọi lại agent một lần khi định dạng sai. Lỗi kết nối Gateway vẫn được trả về để người vận hành chẩn đoán.
- Fixture `63820da8cd3b1d747de4e6ea` chạy lại cùng ID, xuất ba MP4 và qua kiểm tra quyền duyệt. Bản nháp WordPress `40`, media `41`. Ollama chuyển sang CPU sau lỗi cấp phát CUDA khi khởi động model. Job fixture dùng nguồn FFmpeg như ghi trong bằng chứng local.
- Job đèn bàn `dbce20986280671a4d611706` chạy lại cùng ID đến `DRAFT` ở lần 6. Worker giữ storyboard đã xác thực và ảnh SD-Turbo đã kiểm tra, rồi render mới cả hai cảnh bằng Wan. Cấu hình chạy thành công dùng CPU cho SD-Turbo, UMT5 trên CPU với trọng số từ đĩa, Ollama chạy CPU và dành GPU cho Wan. Trong lúc render, các container PoC phụ trợ được dừng tạm thời và mở lại sau khi hoàn tất. Ba MP4 dài 5,625 giây. WordPress draft `43`, media `44`, preview trả HTTP `200` với MIME `video/mp4`.
- Kiểm tra giọng nói trên đúng MP4 cuối của job đèn bằng Whisper Small xác nhận mã `L02`, `5 W`, màu trắng và CTA. Sai lệch lớn nhất giữa chữ và lời đọc là 141 ms. Whisper Large V3 Turbo gặp lỗi cấp phát RAM trên lần chạy kiểm tra này. Một số từ phụ vẫn bị Whisper Small nhận sai. `final-contact-sheet.png` cho thấy cảnh tham chiếu không giữ trọn dáng đèn, nên job giữ `DRAFT` để kiểm tra chất lượng hình. Log và kết quả nằm trong `artifacts/jobs/video/dbce20986280671a4d611706/`.
- Câu hỏi tra thông số đèn bằng tiếng Việt được Qwen3 1.7B xử lý qua đúng MCP tool và đúng mã `POC-DEN-02`, trả Đèn bàn L-02, 5 W, màu trắng. Lượt thử với 0.6B đọc sai mã. Lượt 1.7B ban đầu tự thêm một URL ngoài kết quả tool, nên hướng dẫn Content Agent đã ghi rõ chỉ dùng URL mà tool trả về. [Runbook thử bằng prompt và CLI](../Huong-dan-chay-va-kiem-thu-OpenClaw.md)
- Kiểm tra lại quyền video với job `6a7d1f941f94e6a8d6b64ac8` cho kết quả audit `0 critical`, `0 warning`. Gateway liệt kê plugin `ollama` và `browser` ở trạng thái `loaded`. Bằng chứng nằm trong `artifacts/local-integrations/security-acceptance.json`, `openclaw-plugins.json` và `natural-catalog-acceptance-17.json`.
- Kiểm tra lại luồng nội dung sau khi khôi phục các dịch vụ PoC. Job `9a4b6f5b907745ce13754269` có đủ năm kênh, hai run ID agent, receipt n8n và WordPress draft `46`. Token tạo nháp nhận `401` khi duyệt, reviewer chuyển job sang `APPROVED`. Brief thiếu `9bcec67d9882d2d0dd01eefe` trả `NEEDS_INPUT` và năm trường cần bổ sung.

## Kiểm thử bổ sung cho TC-02, TC-09 và TC-14

- **TC-02.** Hai phiên OpenClaw dùng `$campaign_content` với Qwen3 1.7B. Brief kệ gỗ `POC-KE-03` gọi MCP và trả năm bản nháp qua kiểm tra schema. `POC-INCOMPLETE` trả `missingInfo` và mảng nháp rỗng. Trace lần lượt là `UI-96F2B9C8DB99` và `UI-6AB2C0834452`. Skill dùng quy tắc tạo nội dung của tool. Luồng Responses buộc model tự gọi function để sinh JSON từng trả `502`. Bằng chứng ở `artifacts/local-integrations/campaign-skill-acceptance.json`.
- **TC-09.** Hai video được ghép lại với giọng Piper và timestamp tiếng Việt từ Whisper large-v3-turbo. ASR độc lập đọc từ track của MP4 cuối và nhận đúng các cụm bắt buộc, gồm tên sản phẩm, S-01/L-02, 500 ml/5 W, màu và CTA. Sai lệch lớn nhất giữa lời đọc và phụ đề là 209 ms cho bình và 162 ms cho đèn, dưới ngưỡng thử 450 ms. Ba tỷ lệ của từng video dùng cùng track AAC. Kết quả này xác nhận các cụm bắt buộc và timing bằng ASR. Transcript bình còn nhận từ “Phiên” thành “Viên”. Các file `voice-acceptance.json` nằm trong `artifacts/acceptance/voice-<jobId>/`. Bản dọc đã sửa lưu trên WordPress draft `29` và `32`, có preview MP4 mở được. Xem `artifacts/local-integrations/voice-cms-evidence.json`.
- **TC-14.** Audit sâu sau khi operator local kết nối Gateway trả `0 critical`, `0 warning` và probe thành công. Đã tắt relay auth cũ và đưa CDP về loopback của Gateway. Chromium đọc được trang health NestJS qua profile `poc`; container API không truy cập được cổng CDP. Ba token tạo, đọc và duyệt được kiểm tra riêng. Bằng chứng ở `artifacts/local-integrations/security-acceptance.json` và `browser-openclaw-loopback.png`.

## Kiểm thử xuyên suốt sau cập nhật worker

| Bài thử | Kết quả | Bằng chứng local |
| --- | --- | --- |
| Bình giữ nhiệt S-01 | Năm bản nháp qua Content Agent và Review Agent. n8n trả cùng ID, Website lưu WordPress draft `17`, reviewer duyệt trong API. | `b938dc12e8d9eb9659a880cf`, `artifacts/local-integrations/nestjs-draft.json`, `draft-approval.json` |
| Đèn bàn L-02 | Năm bản nháp qua Content Agent và Review Agent. n8n trả cùng ID, Website lưu WordPress draft `18`, reviewer duyệt trong API. | `c5151989345eb0da47677be0`, `artifacts/local-integrations/nestjs-draft-second.json`, `draft-approval-second.json` |
| Brief thiếu | Trả `NEEDS_INPUT` với `fact`, `audience`, `cta`, `brandVoice`, `keyword`. | `2511a3318c62d6c0824f12fd`, `artifacts/local-integrations/nestjs-draft-missing.json` |
| Video bình giữ nhiệt | SD-Turbo và Wan VACE sinh ảnh và hai cảnh mới. Ba MP4 dài 4,71 giây. WordPress draft `11`, media `12`. | `becd26baee2603a3b2031771` |
| Video đèn bàn | Hai cảnh mới, ba MP4 dài 5,63 giây. Lần đầu thiếu VRAM ở UMT5. Retry cùng ID, dùng CPU cho UMT5 và VAE, tạo WordPress draft `14`, media `15`. | `406905ee4097a43ede950cfb` |
| WordPress gián đoạn | Bài thử fixture dừng tại `SAVING`, giữ đủ ba bản xuất. Khi WordPress chạy lại, cùng job lưu được draft `19`, media `20` và giữ metadata của ba file. | `dd4abdf29cbb211558e24016`, `video-dd4abdf29cbb211558e24016-cms-failure.json` |
| Worker khởi động lại | Worker test ở cổng riêng bị dừng tại `STORYBOARD`. Sau khi khởi động lại, job chuyển `INTERRUPTED`, retry cùng ID hoàn tất đến draft `22`. | `1c0054426f448af1f972b482`, `artifacts/acceptance/worker-restart-649261e3-50d3-4299-b3fe-0d2dfc0d57c3/restart-evidence.json` |

Hai job video thật nhận cùng ID khi gửi lại cùng brief và khóa idempotency. Đổi brief với cùng khóa trả `409`. Sau khi restart API, cả hai job và ba bản xuất của mỗi job truy xuất được. Preview dọc trên WordPress trả HTTP `200`, MIME `video/mp4`. Token đọc nhận `200` khi xem và `401` khi duyệt. Request đọc thiếu token nhận `401`. Gateway gọi MCP đọc catalog đèn bàn và trạng thái video qua host API thành công. Kiểm tra cổng 18792, 18821 và 18822 cho thấy listener trên `127.0.0.1`.

Control UI gửi brief và hiển thị kết quả đèn bàn L-02. Backend xác nhận chính lượt chat đã gọi `read_product` bằng mã `UI-D18275F893E4`. Xem `artifacts/local-integrations/control-ui-chat.png` và `artifacts/jobs/mcp-traces/UI-D18275F893E4.json`.

Đầu ra từng job nằm ở `artifacts/jobs/video/<jobId>/`. `storyboard-agent.json` ghi prompt và lời đọc, `attempt-<n>.log` ghi renderer, `export-evidence.json` ghi kích thước và stream, `subtitles.srt` ghi timing, `preview-contact-sheet.png` hỗ trợ đối chiếu khung hình. Hai job giữ lời đọc từ brief xác thực và lấy mốc thời gian từ Whisper. Whisper Tiny vẫn nhận sai một số cụm tiếng Việt. Cảnh tham chiếu của đèn bàn làm mất hình dáng sản phẩm. Hai lượt bấm duyệt kiểm tra quyền và chuyển trạng thái API. Video WordPress giữ trạng thái draft.

Đợt kiểm thử nội dung ban đầu dùng Qwen3 0.6B để trả câu chứa dữ kiện đã xác minh và nhận xét, backend áp dụng template theo kênh. Gateway nhận diện skill. Ca cấu trúc `7732a7df360171521b240de4` trả HTTP `502` khi buộc agent gọi function. Probe tối giản qua Gateway cũng trả `502` với Qwen3 1.7B. Luồng caption vẫn tạo được nháp. Lượt kiểm thử bổ sung dùng MCP có đăng ký sẵn để thực thi skill.

Vai trò WordPress `openclaw_draft_writer` có `read`, `edit_posts` và `upload_files`. Tài khoản dùng vai trò này tạo bản Website `25`, video draft `26` và media `27`, gọi lại nhận cùng ID. Xem `artifacts/local-integrations/wordpress-draft-writer.json`. Trước khi siết cấu hình trong lượt kiểm thử bổ sung, audit sâu ghi `0 critical`, `3 warning`. Xem `artifacts/local-integrations/security-audit.json`.

## Content và tích hợp từ lượt thử ban đầu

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

- OpenClaw đọc trang health của NestJS qua profile Chrome cách ly và lưu `artifacts/local-integrations/browser-openclaw.png`. Bài test session xác nhận cùng session nhớ đúng mã test, session mới không có mã, và agent trả lại đúng mã sau khi restart Gateway. Run kiểm tra sau restart `ade1bb29-b8f1-4904-acf3-251cef131be5`. Lượt chat qua CLI đạt và kiểm tra Control UI được xác nhận ở lượt cập nhật worker.
- Khi chạy nhiều công đoạn chung GPU và Docker, WSL từng treo và được khởi động lại với xác nhận. Kiểm tra lại các container đang chạy trước đó, gồm Omni/Inoxsonfa và DigiEdu staging. Chạy render video và load LLM theo lượt để giữ VRAM. Model 1.7B từng không khởi tạo được GPU cache. Demo cuối dùng 0.6B.
- Phần triển khai trên Server công ty, Cloud API/Runway, và kết nối đúng hệ thống DigiAIPlatform/Omni đang chờ hạ tầng và quyền truy cập. Đối chứng media chạy local chứng minh pipeline tạo và lưu video. Việc mở tính năng cho người dùng thực cần thêm kiểm thử provider, role và môi trường lưu trữ.
