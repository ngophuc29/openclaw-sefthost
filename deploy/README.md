# Vận hành OpenClaw PoC

Xem [quy chuẩn hoàn thành local](local-definition-of-done.md) trước khi chốt nghiệm thu.

Bundle dùng [OpenClaw v2026.12.16](https://github.com/openclaw/openclaw/releases/tag/v2026.12.16) và ghim digest của image official trong [Compose](../compose.yaml). Gateway chỉ publish trên loopback của host. Máy quản trị dùng SSH tunnel để vào Control UI. Ba agent được khởi tạo từ [workspace mẫu](../openclaw-poc/README.md).

## Khởi động trên Linux Server

Chạy trong thư mục chứa `compose.yaml` bằng tài khoản triển khai đã được cấp quyền Docker. Nếu chưa có `.env`, tạo từ mẫu, giới hạn quyền file và sinh Gateway token.

```bash
if [ ! -e .env ]; then
  umask 077
  token="$(openssl rand -hex 32)" || exit 1
  sed "s/^OPENCLAW_GATEWAY_TOKEN=$/OPENCLAW_GATEWAY_TOKEN=$token/" .env.example > .env
  unset token
fi
docker compose config --quiet
docker compose up -d --wait --wait-timeout 180
docker compose ps -a
curl -fsS http://127.0.0.1:18789/healthz
```

Đặt `OPENCLAW_CHAT_MODEL` theo provider/model được cấp và thêm khóa tương ứng trong `.env` trước lần khởi động đầu tiên. `OPENCLAW_CHAT_MODEL` chỉ được đọc khi tạo config mới. Nếu Gateway đã được khởi tạo, đổi model qua Control UI hoặc CLI rồi tạo lại container để nạp các biến provider mới. Chỉ khởi động Gateway và xác minh health cũng có thể làm được khi chưa cấp model.

## Chạy PoC bằng model local

Để thử chat qua Ollama, đặt `OPENCLAW_CHAT_MODEL=ollama/qwen3:0.6b` và `OLLAMA_BASE_URL=http://ollama:11434` trước khi khởi tạo. Profile `local-model` lưu model trong volume riêng và chỉ cho Gateway kết nối qua mạng Compose. Model nhỏ kiểm chứng kết nối và chat cơ bản. Đánh giá chất lượng nội dung, đa agent và tool calling theo bài thử riêng.

```bash
docker compose --profile local-model up -d --wait ollama
docker compose exec -T ollama ollama pull qwen3:0.6b
docker compose up -d --wait --wait-timeout 180 openclaw-gateway
```

## Mở Control UI

Trên máy chạy Docker, truy cập trực tiếp bằng localhost. Khi Gateway nằm trên Linux Server từ xa, mở tunnel từ máy quản trị.

```bash
ssh -N -L 18789:127.0.0.1:18789 <operator>@<server>
```

Mở `http://127.0.0.1:18789/`, dùng Gateway token từ secret của môi trường và hoàn tất pairing thiết bị. Nếu chọn cổng host khác, đặt trước lần khởi tạo hoặc cập nhật `gateway.controlUi.allowedOrigins` trong cấu hình đã lưu, sau đó chỉnh tunnel theo cổng đó. [Dashboard và pairing](https://docs.openclaw.ai/dashboard)

## Kiểm tra và lưu bằng chứng

```bash
docker compose logs --tail=100 openclaw-gateway
docker compose exec -T openclaw-gateway node dist/index.js --version
docker compose exec -T openclaw-gateway node dist/index.js config validate
docker compose exec -T openclaw-gateway node dist/index.js agents list
docker compose exec -T openclaw-gateway node dist/index.js skills check
docker compose exec -T openclaw-gateway node dist/index.js security audit --deep
```

Sau khi cấp model, thử một lượt chat qua Control UI với brief mẫu. Lưu ảnh chụp và kết quả trả về trong hồ sơ TC-01. Biến `RUNWAYML_API_SECRET` dùng cho media, tách với model chat. Chỉ bắt đầu phép thử tính phí khi xác nhận credential và ngân sách PoC. Local LLM/Ollama là nhánh cấu hình riêng theo địa chỉ trên mạng nội bộ. [Ollama configuration](https://docs.openclaw.ai/providers/ollama/configuration)

## State và backup

Compose lưu dữ liệu trong hai named volume `state` và `auth`. Bootstrap chỉ tạo config lần đầu và bổ sung file mẫu còn thiếu, nên cập nhật source mẫu không tự ghi đè workspace đã dùng. Dừng khi cần bằng `docker compose stop`. Giữ version/digest và backup đã verify trước khi nâng cấp.

```bash
mkdir -p backups
chmod 700 backups
docker compose exec -T openclaw-gateway mkdir -p /tmp/openclaw-poc-backups
docker compose exec -T openclaw-gateway node dist/index.js backup create --output /tmp/openclaw-poc-backups --verify
docker compose cp openclaw-gateway:/tmp/openclaw-poc-backups/. ./backups/
```

Chuyển bản backup sang kho nội bộ được bảo vệ. Archive có thể chứa cấu hình, auth profile và nội dung workspace. Nếu dùng khóa recovery cũ trong volume `auth`, lưu khóa riêng theo chính sách quản lý secret. Phục hồi thử trên instance tách riêng trước khi ghi nhận thành công. [Backups](https://docs.openclaw.ai/install/backups)

## Chạy tích hợp PoC cục bộ

Đặt giá trị ngẫu nhiên riêng cho các biến `POC_API_TOKEN`, `POC_REVIEW_TOKEN`, `POC_HOOK_TOKEN`, `POC_N8N_ENCRYPTION_KEY` và `POC_WP_DB_PASSWORD` trong `.env`. Các cổng của NestJS, n8n và WordPress được bind vào loopback. Bản thử dùng tên miền nội bộ của Docker khi các container gọi nhau.

```bash
docker compose -f compose.yaml -f compose.integrations.yaml up -d --build openclaw-gateway poc-api n8n wordpress
docker compose -f compose.yaml -f compose.integrations.yaml exec -T openclaw-gateway node /opt/poc/configure-gateway.mjs --local-models
node poc-app/provision-local.mjs n8n
node poc-app/smoke-local.mjs
node --env-file=.env poc-app/close-draft.mjs
node poc-app/provision-local.mjs wordpress
```

Nếu dùng Ollama, tải hai model Qwen3 0.6B và 1.7B trước khi chọn `--local-models`. Trên máy giới hạn GPU, dùng 0.6B và chế độ `POC_AGENT_MODE=caption`. Chế độ này minh bạch dùng template kiểm tra trước cho năm kênh, bên cạnh câu nội dung và bước review chạy qua hai agent OpenClaw. Phiên bản local của NestJS cũng có thể chạy bằng `npm ci` và `npm run start` trong `poc-app`, sau đó kiểm tra bằng `node poc-app/smoke-local.mjs host` từ gốc project.

Browser PoC chạy dưới profile `browser-poc`. Chromium chia sẻ namespace mạng của Gateway và CDP nghe ở `127.0.0.1:9222` bên trong namespace. Cổng CDP không publish ra host. Sau khi Chromium sẵn sàng, thêm cờ `--browser` vào lệnh cấu hình và áp dụng restart nếu CLI yêu cầu. Với tab mẫu đang mở, dùng `browser --browser-profile poc navigate http://poc-api:18820/healthz`, rồi dùng `snapshot` hoặc `screenshot`. Nếu Gateway được tạo lại, tạo lại container `poc-browser` để kết nối vào namespace mới. [Cấu hình browser OpenClaw](https://docs.openclaw.ai/tools/browser/configuration)

## Media cục bộ trên Windows

Runtime media và model được đặt trong thư mục `artifacts/runtime`, gồm stable-diffusion.cpp Vulkan, SD-Turbo, Wan VACE + encoder + VAE, FFmpeg/ffprobe, Python với Piper và Faster Whisper. Chọn thiết bị bằng `sd-cli --list-devices`. Tách lượt chạy LLM và render nếu máy có ít VRAM.

1. Chạy Video Agent với brief rồi lưu hai dòng storyboard thành `artifacts/media/storyboard-agent.json`.
2. Chạy `poc-app/render-ai.ps1 -Mode Image` để tạo key visual và `poc-app/render-ai.ps1 -Mode Video` để render hai cảnh. Hai cảnh được thay vào tên chuẩn sau khi cả hai bước cùng thành công.
3. Đặt `POC_FFMPEG`, `POC_FFPROBE`, `POC_PIPER` và `POC_PIPER_VOICE` tới các file thực thi và voice. Chạy `node poc-app/render-media.mjs`. Cờ `POC_MEDIA_FIXTURE=1` cho phép kiểm tra phần hậu kỳ khi chưa có clip AI và xuất bằng chứng nguồn rõ ràng.
4. Chạy `poc-app/transcribe.py` với Python trong media venv để lấy timestamp Whisper, rồi xuất video lần nữa. Final subtitle dùng lại script gốc để sửa sai tên sản phẩm và số liệu.
5. Chạy `node poc-app/provision-local.mjs wordpress-media` để đính kèm clip 9:16 vào bản nháp WordPress test. [Kết quả nghiệm thu](acceptance-local.md)

### Một yêu cầu video đến bản nháp

Gateway, Ollama và WordPress tiếp tục chạy trong Docker. API Windows ở cổng 18822 điều phối renderer Windows. `node poc-app/provision-local.mjs wordpress-video-worker` tạo application password và vai trò WordPress chỉ có quyền đọc, sửa nháp của tài khoản và upload media. Trong `.env` đặt `POC_VIDEO_WORKER=1`, tạo `POC_READ_TOKEN` riêng cho người theo dõi và khởi động API bằng `npm --prefix poc-app run start` từ thư mục project. Worker dùng CPU cho UMT5 và VAE, GPU cho diffusion. Chạy model chat và media theo lượt trên máy có 6 GB VRAM.

```powershell
node --env-file=.env poc-app/video-smoke.mjs --draft-only
node --env-file=.env poc-app/video-smoke.mjs --second --draft-only
```

Script gọi API tạo video, kiểm tra idempotency, theo dõi trạng thái và tải thử đủ ba phiên bản. `--draft-only` giữ job ở `DRAFT` để người vận hành xem clip trước khi duyệt. Bỏ cờ này trong bài kiểm tra quyền duyệt tự động. Bằng chứng ở `artifacts/local-integrations/video-<jobId>.json`. Log renderer, ảnh, cảnh nguồn, phụ đề và phát âm ở `artifacts/jobs/video/<jobId>/` với thư mục dữ liệu mặc định. Có thể gửi ảnh PNG bằng `--reference <file.png>`. Nếu job báo lỗi hoặc bị gián đoạn, xem bước dừng ở `GET /video-jobs/<jobId>` và chạy `node --env-file=.env poc-app/video-smoke.mjs --retry <jobId> --draft-only`. Worker giữ storyboard và thành phẩm đã xác minh khi thử lại. Ảnh đã sinh trong cùng job được dùng lại nếu FFmpeg xác nhận đọc được.

Nếu SD-Turbo báo hết VRAM, `POC_VIDEO_IMAGE_BACKEND=cpu` cho phép tạo ảnh trên CPU. Nếu Wan báo lỗi cấp phát bộ nhớ cho T5, `POC_VIDEO_TEXT_PARAMS_BACKEND=disk` cho phép thử dùng trọng số từ đĩa. Thiết lập này vẫn cần RAM để chạy đồ thị mã hóa. Sau khi sửa `.env`, khởi động lại API Windows trước khi retry.

### Bản video giữ hình sản phẩm

Khi mục tiêu là giới thiệu đúng hình dáng sản phẩm, gửi PNG đã được duyệt cùng job `renderMode: "reference"`. OpenClaw vẫn chuẩn bị storyboard. FFmpeg tạo chuyển động camera nhẹ từ chính ảnh đó, chừa vùng riêng cho tiêu đề và phụ đề, rồi lưu ba tỷ lệ và bản nháp WordPress. Ảnh tham chiếu được gắn với đầu ra bằng SHA-256. Bản nháp chờ người có quyền duyệt hình ảnh.

```powershell
node --env-file=.env poc-app/video-smoke.mjs --second --reference-cut --reference poc-app/samples/l02-reference.png
```

`l02-reference.png` là ảnh đèn giả lập do SD-Turbo chạy local tạo ra. Khi làm video cho sản phẩm thật, dùng ảnh đã xác nhận của đúng mẫu. Với `--auto-script`, worker lấy `description` và CTA để tạo lời đọc từ nội dung brief đã cung cấp. Nếu có `narration`, hai câu đó được ưu tiên. Bản giữ hình có provenance `reference-image-and-ffmpeg`. Dùng chế độ `model` để thử năng lực sinh chuyển động của Wan từ text và ảnh.

Khi cần thử luồng ghép/upload nhanh, đặt thêm `POC_ALLOW_VIDEO_FIXTURES=1` và dùng `--fixture`. Bằng chứng fixture ghi rõ nguồn FFmpeg. Tài khoản reviewer đánh dấu được duyệt trong API local. Bài WordPress vẫn có trạng thái draft.

Đối với luồng nội dung trên cùng API Windows, đặt `POC_CONTENT_CMS=1` để tự lưu bản Website vào WordPress bằng cùng tài khoản WordPress local. Chạy `node poc-app/smoke-local.mjs host`, `node poc-app/smoke-local.mjs host --second` và `node poc-app/smoke-local.mjs host --missing`. Hai brief đầy đủ phải trả bản nháp đủ kênh. Brief thiếu trả `NEEDS_INPUT` và `missingInfo`. Chạy `node --env-file=.env poc-app/close-draft.mjs host` để xác nhận phê duyệt bản nháp thứ nhất và đối chiếu receipt n8n.

Khi Control UI cần đọc catalog hoặc trạng thái video của API Windows, xác nhận Docker truy cập được cổng API host rồi cấu hình lại MCP bằng `docker compose -f compose.yaml -f compose.integrations.yaml exec -T openclaw-gateway node /opt/poc/configure-gateway.mjs --host-api`. Đặt địa chỉ bind của API phù hợp với mạng Docker trên máy PoC. Kiểm tra policy mạng và dùng token riêng theo vai trò khi mở cổng API ngoài loopback.

## Kiểm tra Custom Skill, giọng đọc và quyền local

Custom Skill nhận mã catalog hoặc JSON brief. Khi nhắc `$campaign_content`, Content Agent gọi MCP `digitech__campaign_content` để validate brief và tạo preview năm kênh theo quy tắc. Model của bài thử là Qwen3 1.7B. Nội dung tự động vẫn có luồng Content Agent và Review Agent qua NestJS. [Custom Skills](https://docs.openclaw.ai/tools/skills)

```powershell
docker compose cp openclaw-poc/content-agent/skills/campaign-content/SKILL.md openclaw-gateway:/tmp/campaign-content-skill.md
docker compose exec -T openclaw-gateway cp /tmp/campaign-content-skill.md /home/node/.openclaw/workspaces/content-agent/skills/campaign-content/SKILL.md
node --env-file=.env poc-app/skill-smoke.mjs
```

Với giọng đọc, `POC_WHISPER_MODEL=large-v3-turbo` chọn ASR chất lượng cao hơn cho timestamp hậu kỳ. Đặt `POC_WHISPER_CACHE` tới thư mục cache tuyệt đối khi gọi renderer thủ công. `poc-app/verify-voice.py` đối chiếu mã sản phẩm, thông số và lời kêu gọi từ audio MP4 với script, đồng thời so thời điểm lời đọc với SRT. Truyền `--require` cho từng cụm từ đã xác nhận và dùng cùng FFmpeg/ffprobe như khi render. Script xác nhận ba tỷ lệ dùng cùng track audio. [Faster Whisper](https://github.com/SYSTRAN/faster-whisper)

Chạy `docker compose exec openclaw-gateway node dist/index.js tui` để xác nhận phiên operator local kết nối Gateway, sau đó thoát TUI. Với browser profile đang hoạt động và ba token theo vai trò, chạy `node --env-file=.env poc-app/security-smoke.mjs <approved-video-job-id>`. Bài thử ghi audit sâu, xác nhận vai trò tạo/đọc/duyệt và kiểm tra một container ngoài namespace Gateway không truy cập được cổng CDP. [OpenClaw security audit](https://docs.openclaw.ai/gateway/security/audit-checks)
