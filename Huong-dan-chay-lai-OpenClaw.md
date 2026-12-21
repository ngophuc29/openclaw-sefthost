# Chạy lại OpenClaw trên máy đã cài

Dành cho máy đã chạy PoC ít nhất một lần, có `.env`, model local và dữ liệu mẫu. Lần chạy này dùng lại cấu hình và dữ liệu đang có. Nếu máy vừa clone repo, xem [hướng dẫn cài đặt lần đầu](Huong-dan-chay-va-kiem-thu-OpenClaw.md).

## 1. Bật OpenClaw và các dịch vụ

Mở **Docker Desktop**. Đợi Docker báo Engine đang chạy. Mở **PowerShell A**, dán cả khối dưới và bấm Enter. Nếu anh clone repo ở ổ khác, sửa đường dẫn ở dòng đầu.

```powershell
cd D:\openclaw_sefthost
docker compose -f compose.yaml -f compose.integrations.yaml --profile local-model --profile browser-poc up -d --wait --wait-timeout 180 ollama openclaw-gateway poc-api n8n wordpress poc-browser
```

Khi lệnh kết thúc thành công và PowerShell hiện lại dấu nhắc `PS`, tiếp tục bước 2. Nếu thấy lỗi `dockerDesktopLinuxEngine`, kiểm tra Docker Desktop đã bật Engine rồi chạy lại khối trên.

## 2. Bật API Windows để test nội dung và video

Nếu anh còn cửa sổ API Windows đang chạy từ lần trước, kiểm tra ở cuối bước này. Nếu chưa bật, mở thêm **PowerShell B**, dán cả khối sau và để cửa sổ B chạy trong suốt buổi test. Dòng `POC_WHISPER_MODEL` chọn model nhận diện tiếng Việt cho lần chạy này.

```powershell
cd D:\openclaw_sefthost
$env:POC_WHISPER_MODEL = 'large-v3-turbo'
npm.cmd --prefix poc-app run start
```

Quay lại **PowerShell A** và dán hai dòng dưới. Bắt đầu test khi Gateway phản hồi và API Windows trả `status: ok`. Nếu API Windows đã trả `ok` từ trước, dùng tiến trình đang chạy.

```powershell
Invoke-RestMethod http://127.0.0.1:18792/healthz
Invoke-RestMethod http://127.0.0.1:18822/healthz
```

## 3. Test cùng một câu hỏi bằng prompt hoặc CLI

**Prompt trong trình duyệt.** Mở [Control UI](http://127.0.0.1:18792), chọn **Content Agent** và **Qwen3 1.7B**, rồi mở chat mới. Nếu UI hỏi Gateway Token, mở `.env` bằng Notepad và dán phần sau dấu `=` của dòng `OPENCLAW_GATEWAY_TOKEN`. Nếu UI yêu cầu ghép nối trình duyệt, thực hiện [bước A4 trong hướng dẫn đầy đủ](Huong-dan-chay-va-kiem-thu-OpenClaw.md#a4-chạy-api-windows-và-đăng-nhập-control-ui).

Copy nguyên câu sau và dán vào ô chat.

```text
Đèn bàn mã POC-DEN-02 tên đầy đủ là gì, công suất bao nhiêu và có màu gì? Tra theo thông tin sản phẩm đang lưu giúp tôi.
```

**CLI tương ứng.** Trong **PowerShell A**, dán cả khối dưới. Lệnh gửi đúng câu hỏi trên tới cùng Content Agent và model, trong một phiên chat mới.

```powershell
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$cauHoi = 'Đèn bàn mã POC-DEN-02 tên đầy đủ là gì, công suất bao nhiêu và có màu gì? Tra theo thông tin sản phẩm đang lưu giúp tôi.'
$phien = 'manual-' + [guid]::NewGuid().ToString('N')
$cauHoi | docker compose exec -T openclaw-gateway node dist/index.js agent `
  --agent content-agent --model ollama/qwen3:1.7b --session-key $phien `
  --thinking off --timeout 105 --message-file - --json
```

Cả hai cách đều phải trả **Đèn bàn L-02, công suất 5 W, màu trắng**. CLI hiển thị kết quả trong JSON.

Nếu chat hiện một mã khác như `POM-02`, nhìn tên model ở hàng dưới ô chat. Bấm vào tên model, chọn **Qwen3 1.7B**, mở phiên mới và kiểm tra tên model lần nữa trước khi gửi lại cùng câu hỏi. `POM-02` là ví dụ model đọc sai mã khi tra danh mục.

## 4. Tạo bản nháp thật và xem kết quả

Trong **PowerShell A**, chạy từng lệnh. Chờ lệnh nội dung xong rồi mới chạy lệnh video.

```powershell
# Tạo nội dung cho năm kênh từ sản phẩm mẫu L-02
node poc-app/smoke-local.mjs host --second

# Tạo clip L-02 từ ảnh tham chiếu và lưu nháp WordPress
node --env-file=.env poc-app/video-smoke.mjs --second --reference-cut --reference poc-app/samples/l02-reference.png
```

- **Nội dung** đạt khi trả `DRAFT`, `channels: 5` và mã bản nháp WordPress trong `cms.draftId`.
- **Video** đạt khi trả `DRAFT`, có ba tỷ lệ 9:16, 16:9 và 1:1. Mở `previewUrl` in trong terminal để xem clip của lượt vừa chạy. Muốn xem đủ ba file, mở `artifacts/jobs/video/<jobId>/` và thay `<jobId>` bằng mã ở dòng `Video job`.

Sau khi có mã video, có thể mở lại **Content Agent** và dán câu sau, thay `ID_VIDEO_VUA_TAO` bằng mã thật.

```text
Video mã ID_VIDEO_VUA_TAO đã làm xong chưa? Nếu đã có bản nháp, cho tôi mã bài nháp, mã file video và đường dẫn xem thử.
```

Prompt trên đọc trạng thái của job. Bước tạo MP4 được thực hiện bằng lệnh video trong PowerShell.

Để tra và tạo nháp từ danh mục của công ty, xem [cách nạp catalog DigiTech](Huong-dan-nap-du-lieu-DigiTech.md). Nếu model hiểu sai mã trong câu tự nhiên, chạy `node --env-file=.env poc-app/catalog-preview.mjs POC-KE-03` để gửi đúng mã trực tiếp qua Gateway.

## 5. Dừng sau khi test

Trong **PowerShell B**, bấm `Ctrl+C` để dừng API Windows. Nếu muốn tắt cả dịch vụ Docker của PoC, dán dòng sau trong **PowerShell A**. Dữ liệu và bản nháp được giữ cho lần chạy tiếp theo.

```powershell
docker compose -f compose.yaml -f compose.integrations.yaml --profile local-model --profile browser-poc stop
```

Xem [hướng dẫn kiểm thử đầy đủ](Huong-dan-chay-va-kiem-thu-OpenClaw.md) khi cần chạy toàn bộ TC-01 đến TC-14 hoặc xử lý lỗi ngoài các bước trên.
