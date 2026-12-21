# Chạy và nghiệm thu OpenClaw self-host trên Windows

Dùng hướng dẫn này để dựng OpenClaw trên máy và tự kiểm tra TC-01 đến TC-14 bằng dữ liệu mẫu. Làm xong [Phần A · Cài đặt](#phần-a--cài-đặt-một-lần) rồi bắt đầu [Phần B · Kiểm thử](#phần-b--kiểm-thử-từng-ca). [Tiêu chí nghiệm thu](deploy/local-definition-of-done.md) · [Kết quả các lượt trước](deploy/acceptance-local.md)

**Đi nhanh** · [Chat và Skill](#nhóm-1--chat-skill-api-và-trí-nhớ) · [Ví dụ TC-04](#tc-04--http-api-mcp-và-gateway-webhook) · [Ảnh và video](#nhóm-2--ảnh-video-và-giọng-đọc) · [Nội dung và WordPress](#nhóm-3--nội-dung-wordpress-và-phân-quyền) · [Phục hồi](#phần-c--kiểm-tra-phục-hồi-trước-khi-coi-local-ổn-định)

## Cách đọc mỗi bài test

- **Prompt** là câu hỏi hoặc yêu cầu viết như khi nhắn cho một đồng nghiệp. Dán câu đó vào ô chat trong trình duyệt. Ví dụ `Đèn bàn mã POC-DEN-02 có công suất bao nhiêu và màu gì?`
- **CLI tương ứng** gửi đúng câu đó từ PowerShell tới cùng agent và model. Chọn một cách để thử hoặc chạy cả hai để so kết quả. So dữ kiện, tên tool và trạng thái. Câu chữ trả lời của model có thể khác giữa hai lượt.
- **Thao tác hệ thống** là bài kiểm tra qua nút bấm, API hoặc lệnh quản trị. Chạy job để tạo bản nháp WordPress, khởi động lại Docker, thử quyền truy cập và sao lưu thuộc nhóm này. Mỗi ca ghi rõ giao diện có thể thực hiện tới đâu.

OpenClaw được cấu hình sẵn các công cụ, như đọc danh mục sản phẩm hoặc xem trạng thái video. Agent dựa vào câu hỏi để chọn công cụ phù hợp. Người dùng chỉ cần mô tả việc cần làm và cung cấp mã sản phẩm hoặc mã job nếu có. Khi nghiệm thu, người kiểm thử xem công cụ nào đã chạy, mã job hoặc kết quả hệ thống để xác nhận. Câu hỏi tự nhiên và lệnh kiểm tra kỹ thuật được ghi riêng trong từng ca.

## Phần A · Cài đặt một lần

1. Mở **Docker Desktop** từ Start Menu. Chờ ứng dụng báo Docker Engine đang chạy. Docker sẽ giữ các dịch vụ OpenClaw, model, n8n và WordPress hoạt động chung trên máy.
2. Mở **Windows PowerShell** từ Start Menu hai lần. Gọi cửa sổ mở trước là **A**, cửa sổ mở sau là **B**. Dùng **A** để chạy lệnh và kiểm thử. Dùng **B** để giữ dịch vụ xử lý job trên Windows chạy.
3. Với mỗi khối ghi **PowerShell**, bấm **Copy** ở góc khối hoặc bôi chọn phần lệnh bên trong. Dán vào cửa sổ được ghi ở ngay phía trên rồi bấm **Enter**. Đợi thấy lại dấu nhắc `PS ...>` trước khi dán khối tiếp theo, trừ lệnh chạy dịch vụ ở A4. Các dòng giải thích và chữ `PS ...>` dùng để đọc trên màn hình.

Nếu máy đã cài sẵn, bắt đầu ở A3 để bật Docker, tiếp theo làm A4 và A5. `node --version` ở A1 giúp kiểm tra Node.js. Bản đã dùng để nghiệm thu là v20.19.5.

### A1. Mở thư mục source và cài thư viện

**Máy đã có thư mục `D:\openclaw_sefthost`.** Bỏ qua khối tải source bên dưới và chuyển đến khối **Mở source**.

**Máy chưa có thư mục đó.** Copy dòng dưới vào **cửa sổ A** để tải mã nguồn từ GitHub. Khi Git chạy xong, chuyển đến khối **Mở source**.

```powershell
git clone https://github.com/ngophuc29/openclaw-sefthost.git D:\openclaw_sefthost
```

**Mở source.** Copy toàn bộ khối sau vào **cửa sổ A**. Dòng đầu chuyển đến đúng thư mục chứa cấu hình, hai dòng sau kiểm tra Docker và Node.js. Dòng cuối cài các thư viện cần để chạy API Windows.

```powershell
Set-Location D:\openclaw_sefthost
docker info --format '{{.ServerVersion}}'
node --version
npm.cmd --prefix poc-app ci
```

**Đi tiếp khi** đã thấy phiên bản Docker và Node rồi `npm` cài xong và trả lại dấu nhắc. Nếu Docker báo `cannot find the file` hoặc không kết nối được, quay về Docker Desktop và đợi Engine sẵn sàng rồi chạy lại khối này.

### A2. Cấu hình môi trường và kiểm tra bộ tạo media

**Tạo cấu hình.** Copy **cả khối** bên dưới vào **cửa sổ A**, kể cả dòng mở `@'` và dòng cuối `'@ | node --input-type=module -`. Node dùng file mẫu để tạo `.env`, chứa cổng kết nối và các mã truy cập để OpenClaw, API và WordPress xác thực với nhau. Nếu file đã có, lệnh dùng lại cấu hình hiện tại. Các mã truy cập được tạo riêng và không in ra terminal.

```powershell
@'
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
if (!existsSync('.env')) {
  const secrets = new Set([
    'OPENCLAW_GATEWAY_TOKEN', 'POC_API_TOKEN', 'POC_READ_TOKEN', 'POC_REVIEW_TOKEN',
    'POC_HOOK_TOKEN', 'POC_N8N_ENCRYPTION_KEY', 'POC_WP_DB_PASSWORD',
  ]);
  const settings = {
    OPENCLAW_HOST_PORT: '18792', OPENCLAW_CHAT_MODEL: 'ollama/qwen3:0.6b',
    OLLAMA_BASE_URL: 'http://ollama:11434', POC_AGENT_MODE: 'caption',
    POC_VIDEO_WORKER: '1', POC_CONTENT_CMS: '1', POC_ALLOW_VIDEO_FIXTURES: '1',
  };
  const env = readFileSync('.env.example', 'utf8').replace(/^(\w+)=[^\r\n]*/gm, (line, key) => {
    if (secrets.has(key)) return `${key}=${randomBytes(32).toString('hex')}`;
    return Object.hasOwn(settings, key) ? `${key}=${settings[key]}` : line;
  });
  writeFileSync('.env', env, { flag: 'wx' });
}
'@ | node --input-type=module -
```

**Kiểm tra file đã có.** Copy dòng dưới vào **cửa sổ A**. Kết quả `True` nghĩa là file `.env` đã sẵn sàng.

```powershell
Test-Path .env
```

Các lệnh test trong tài liệu dùng cổng Gateway `18792`. Nếu máy đã có `.env` với cổng khác, nhờ người cài đặt xác nhận địa chỉ trước khi test. Tùy chọn cho TC-09 là dùng model nhận giọng nói mạnh hơn lúc render. Mở `.env` bằng Notepad, thêm hoặc cập nhật dòng `POC_WHISPER_MODEL=large-v3-turbo`, rồi lưu trước khi mở API Windows ở A4.

**Kiểm tra bộ tạo ảnh và video.** Copy cả khối dưới vào **cửa sổ A**. Khối này tìm các chương trình và model mà worker cần để tạo ảnh, lồng tiếng và xuất video. Máy PoC đã có bộ này trong `artifacts/runtime`. Máy mới chỉ clone source cần chuẩn bị bộ media trước khi thử TC-07 đến TC-09. [Runtime media](deploy/README.md#media-cục-bộ-trên-windows)

```powershell
$mediaFiles = @(
  'sd/sd-cli.exe', 'sd/sd_turbo.safetensors',
  'wan/wan-vace-q4.gguf', 'wan/umt5-q3.gguf', 'wan/wan-vae.safetensors',
  'media-venv/Scripts/python.exe', 'media-venv/Scripts/piper.exe',
  'voice/vi_VN-vais1000-medium.onnx', 'voice/vi_VN-vais1000-medium.onnx.json'
)
$mediaFiles | Where-Object { -not (Test-Path (Join-Path 'artifacts/runtime' $_)) }
Get-ChildItem artifacts/runtime/ffmpeg -Recurse -File -Include ffmpeg.exe,ffprobe.exe
```

**Đi tiếp khi** không có tên file thiếu và đã tìm được `ffmpeg.exe` cùng `ffprobe.exe`. Nếu máy chưa có bộ media, anh vẫn có thể tiếp tục cài và thử chat, nội dung, tích hợp. Bài video chạy nhanh bằng `--fixture` cũng cần FFmpeg, Piper và Whisper.

### A3. Chạy Docker, tải model và khởi tạo tích hợp

**Bật các dịch vụ.** Copy khối này vào **cửa sổ A**. Docker Compose đọc cấu hình của project rồi bật Gateway, model, API tích hợp, WordPress, n8n và trình duyệt test. Khối dưới chạy Ollama bằng CPU để dành GPU cho renderer video Windows trên máy PoC. Nếu chỉ thử chat và đã có đủ VRAM, file `compose.gpu.yaml` là cấu hình GPU tùy chọn của Ollama.

```powershell
Set-Location D:\openclaw_sefthost
$composeFiles = @('-f', 'compose.yaml', '-f', 'compose.integrations.yaml')
docker compose @composeFiles --profile local-model --profile browser-poc config --quiet
docker compose @composeFiles --profile local-model --profile browser-poc up -d --build --wait --wait-timeout 180 ollama openclaw-gateway poc-api n8n wordpress poc-browser
docker compose @composeFiles ps
docker compose @composeFiles exec -T ollama ollama list
```

**Đi tiếp khi** `docker compose ... ps` hiện các dịch vụ ở trạng thái `Up` hoặc `healthy`. Dòng cuối cho xem danh sách model đang có.

Nếu lượt trước đã chạy Ollama trên GPU và Ollama báo `cudaMalloc failed`, đợi job đang chạy kết thúc rồi copy hai dòng sau vào **cửa sổ A**. Dòng đầu chọn hai file Compose dành cho Ollama chạy CPU. Dòng sau tạo lại riêng container Ollama và dùng lại volume model cũ.

```powershell
$composeFiles = @('-f', 'compose.yaml', '-f', 'compose.integrations.yaml')
docker compose @composeFiles --profile local-model up -d --no-deps --force-recreate --wait --wait-timeout 90 ollama
```

Đi tiếp khi Ollama báo `Healthy`. Chat có thể chậm hơn. Renderer Windows tiếp tục dùng cấu hình thiết bị của chính nó.

**Tải model nếu thiếu.** Nếu danh sách chưa có `qwen3:0.6b` hoặc `qwen3:1.7b`, copy dòng tương ứng dưới đây vào **cửa sổ A**. Model 0.6B dùng cho chat mẫu và model 1.7B dùng để kiểm tra Skill. Đợi mỗi lệnh tải xong trước khi thử lệnh khác.

```powershell
docker compose @composeFiles exec -T ollama ollama pull qwen3:0.6b
docker compose @composeFiles exec -T ollama ollama pull qwen3:1.7b
```

**Kết nối Gateway lần đầu.** Khi đã có model, copy dòng này vào **cửa sổ A**. Lệnh cho OpenClaw biết dùng Ollama để trả lời, dùng API Windows để tra dữ liệu và dùng Chromium cách ly cho bài test browser. Nếu cấu hình này đã được áp dụng từ lượt chạy trước, có thể chuyển đến bước khởi tạo WordPress và n8n.

```powershell
docker compose @composeFiles exec -T openclaw-gateway node /opt/poc/configure-gateway.mjs --local-models --host-api --browser
```

**Chỉ khi thấy `Restart the gateway to apply`.** Copy hai dòng dưới vào **cửa sổ A**. Dòng đầu nạp cấu hình Gateway vừa đổi. Dòng thứ hai gắn lại trình duyệt test với Gateway sau khi restart.

```powershell
docker compose @composeFiles restart openclaw-gateway
docker compose @composeFiles --profile browser-poc up -d --no-deps --force-recreate poc-browser
```

**Khởi tạo WordPress và n8n lần đầu.** Copy cả khối vào **cửa sổ A**. Hai dòng đầu xác nhận hai dịch vụ đã lên. Hai dòng cuối tạo tài khoản ghi bản nháp WordPress và bật luồng nhận job n8n. Khi dùng lại stack đã có tài khoản và workflow từ trước, chỉ cần hai dòng đầu.

```powershell
Invoke-WebRequest http://127.0.0.1:18821/ -UseBasicParsing | Select-Object StatusCode
Invoke-RestMethod http://127.0.0.1:15678/healthz
node poc-app/provision-local.mjs wordpress-video-worker
node poc-app/provision-local.mjs n8n
```

**Đi tiếp khi** WordPress phản hồi và n8n báo `ok`. Lượt cài mới cần thấy hai lệnh `provision-local.mjs` chạy xong.

**Chỉ dành cho máy giữ workspace mẫu từ phiên bản cũ.** Copy khối dưới vào **cửa sổ A** để cập nhật hướng dẫn tra sản phẩm của Content Agent và Custom Skill theo source hiện tại. Máy vừa dựng từ đầu đã nạp hai file khi bật Docker. Nếu workspace đã được chỉnh riêng, giữ bản hiện có và hợp nhất hướng dẫn mới trước khi cập nhật.

```powershell
docker compose cp openclaw-poc/content-agent/AGENTS.md openclaw-gateway:/tmp/poc-content-agent.md
docker compose exec -T openclaw-gateway cp /tmp/poc-content-agent.md /home/node/.openclaw/workspaces/content-agent/AGENTS.md
docker compose cp openclaw-poc/content-agent/skills/campaign-content/SKILL.md openclaw-gateway:/tmp/campaign-content-skill.md
docker compose exec -T openclaw-gateway cp /tmp/campaign-content-skill.md /home/node/.openclaw/workspaces/content-agent/skills/campaign-content/SKILL.md
```

### A4. Chạy API Windows và đăng nhập Control UI

**Bật API Windows.** Chuyển sang **cửa sổ B**, copy cả hai dòng dưới rồi bấm Enter. Dịch vụ này thực hiện việc tạo job và gọi các chương trình render trực tiếp trên Windows. Cửa sổ B sẽ đứng chờ và không hiện lại dấu nhắc. Đó là trạng thái bình thường. Giữ nguyên cửa sổ B trong suốt buổi test.

```powershell
Set-Location D:\openclaw_sefthost
npm.cmd --prefix poc-app run start
```

**Kiểm tra trước khi vào trình duyệt.** Quay lại **cửa sổ A**, copy khối dưới. Ba dòng đầu hỏi trạng thái các dịch vụ. Các dòng sau giúp xác nhận Gateway đã nạp đúng cấu hình và có các agent để thử.

```powershell
Invoke-RestMethod http://127.0.0.1:18792/healthz
Invoke-RestMethod http://127.0.0.1:18820/healthz
Invoke-RestMethod http://127.0.0.1:18822/healthz
docker compose exec -T openclaw-gateway node dist/index.js --version
docker compose exec -T openclaw-gateway node dist/index.js config validate
docker compose exec -T openclaw-gateway node dist/index.js agents list
```

**Đi tiếp khi** Gateway báo `live`, hai API báo `ok` và lệnh `agents list` có Content, Review và Video Agent. Nếu API `18822` đã báo `ok` từ trước, dùng tiến trình đang có để test.

**Đăng nhập trong trình duyệt.** Bấm [mở Control UI](http://127.0.0.1:18792). Nếu trình duyệt hỏi **Gateway Token**, gõ `notepad .env` ở **cửa sổ A** để mở file. Tìm dòng bắt đầu bằng `OPENCLAW_GATEWAY_TOKEN=`. Copy **chỉ phần sau dấu `=`** và dán vào ô **Gateway Token** trong trình duyệt. Mã này xác nhận anh có quyền kết nối vào OpenClaw local. Sau đó bấm nút kết nối. [Dashboard OpenClaw](https://docs.openclaw.ai/dashboard)

Nếu trình duyệt báo **pairing required**, kết nối đang chờ duyệt thiết bị. Copy dòng dưới vào **cửa sổ A** để xem yêu cầu mới:

```powershell
docker compose exec -T openclaw-gateway node dist/index.js devices list
```

Tìm `requestId` của yêu cầu vừa xuất hiện từ trình duyệt anh đang mở. Copy khối dưới vào **cửa sổ A**. Khi PowerShell hỏi mã, dán `requestId` rồi bấm Enter. Sau khi CLI báo đã duyệt, tải lại trang Control UI.

```powershell
$pairingId = Read-Host 'Dán requestId vừa tìm rồi bấm Enter'
docker compose exec -T openclaw-gateway node dist/index.js devices approve $pairingId
```

### A5. Chuẩn bị các lệnh dùng chung ở cửa sổ A

**Copy cả khối dưới vào cửa sổ A, từ `$OutputEncoding` đến dòng `New-Item`.** Khối này tạo lệnh `Send-PocPrompt` để gửi câu hỏi từ PowerShell, nạp quyền cho các bài HTTP và tạo thư mục lưu kết quả. Nó chỉ chuẩn bị cho buổi test hiện tại. Nếu anh chỉ thử chat bằng trình duyệt, có thể qua thẳng phần B rồi quay lại A5 trước khi chạy lệnh CLI đầu tiên.

```powershell
$OutputEncoding = [Text.UTF8Encoding]::new($false)
function Send-PocPrompt {
  param(
    [Parameter(Mandatory)][string]$Text,
    [string]$Agent = 'content-agent',
    [string]$Model = 'ollama/qwen3:0.6b',
    [string]$Session = ('manual-' + [guid]::NewGuid().ToString('N'))
  )
  $output = $Text | docker compose exec -T openclaw-gateway node dist/index.js agent `
    --agent $Agent --model $Model --session-key $Session --thinking off `
    --timeout 105 --message-file - --json
  if ($LASTEXITCODE -ne 0) { throw 'OpenClaw gặp lỗi khi gửi câu hỏi từ CLI.' }
  $reply = ($output -join "`n") | ConvertFrom-Json
  if ($reply.status -ne 'ok') { throw "OpenClaw báo trạng thái $($reply.status). Mã lượt chạy $($reply.runId)." }
  $reply.result.payloads | ForEach-Object { $_.text }
  "Mã lượt chạy $($reply.runId)"
}

$envValues = @{}
Get-Content .env | ForEach-Object {
  if ($_ -match '^([A-Z_][A-Z_0-9]*)=(.*)$') { $envValues[$Matches[1]] = $Matches[2] }
}
$gateway = 'http://127.0.0.1:18792'
$api = 'http://127.0.0.1:18822'
$writer = @{ Authorization = "Bearer $($envValues.POC_API_TOKEN)" }
$reader = @{ Authorization = "Bearer $($envValues.POC_READ_TOKEN)" }
$reviewer = @{ Authorization = "Bearer $($envValues.POC_REVIEW_TOKEN)" }
$gatewayAuth = @{ Authorization = "Bearer $($envValues.OPENCLAW_GATEWAY_TOKEN)" }
$runId = Get-Date -Format 'yyyyMMdd-HHmmss'
$evidence = Join-Path 'artifacts/acceptance' $runId
New-Item -ItemType Directory -Path $evidence -Force | Out-Null
```

**Đi tiếp khi** PowerShell hiện lại `PS ...>` và không có lỗi. Các mã truy cập chỉ nạp vào phiên PowerShell hiện tại. Đừng copy header xác thực vào ảnh chụp hoặc file bằng chứng. Ở các bài thử quyền, dấu lỗi `401` hay `409` được ghi rõ khi đó là kết quả cần thấy.

`Send-PocPrompt` gửi nội dung trong dấu nháy vào OpenClaw, giống thao tác gõ vào ô chat rồi gửi. Mặc định lệnh dùng Content Agent, Qwen3 0.6B và một cuộc trò chuyện mới. PowerShell hiện câu trả lời và mã lượt chạy để tiện đối chiếu.

### Xác nhận cài đặt xong

| Kiểm tra | Kết quả cần thấy trước khi qua phần B |
| --- | --- |
| Docker | Gateway, Ollama, API Docker, Chromium, n8n và WordPress đang chạy. |
| API Windows | URL `http://127.0.0.1:18822/healthz` trả `status: ok`. |
| Control UI | Vào được `http://127.0.0.1:18792`, nhìn thấy ô chat và chọn được agent. |
| Cửa sổ A | Đã chạy khối A5 trước khi thử bằng CLI. Nếu mở PowerShell mới, chạy lại A5 trong cửa sổ đó. |
| Media | Các file ở A2 có sẵn để làm TC-07 đến TC-09. |

## Phần B · Kiểm thử từng ca

Trong trình duyệt, vào **Chat**, chọn agent theo hướng dẫn từng ca và mở **New chat** hoặc **New session**. Copy nội dung trong khung **Prompt**, dán vào ô chat rồi bấm gửi. Giữ Qwen3 0.6B cho ca thường và chọn Qwen3 1.7B khi thử Skill. Nếu UI chưa cho đổi model, ghi model đang hiển thị khi so kết quả. Tắt chế độ thinking nếu có tùy chọn. Khi thử bằng PowerShell, copy cả khối **CLI tương ứng** vào cửa sổ A. Chỉ dùng lại session khi ca kiểm tra trí nhớ yêu cầu.

## Nhóm 1 · Chat, Skill, API và trí nhớ

### TC-01 · Hỏi thông tin sản phẩm qua chat

**Prompt trong Control UI.** Chọn **Content Agent** và **Qwen3 1.7B**, mở chat mới rồi dán cả câu bên dưới.

```text
Đèn bàn mã POC-DEN-02 tên đầy đủ là gì, công suất bao nhiêu và có màu gì? Tra theo thông tin sản phẩm đang lưu giúp tôi.
```

**CLI tương ứng.** Dán lệnh này vào cửa sổ A. Lệnh gửi nguyên câu ở trên.

```powershell
Send-PocPrompt -Model 'ollama/qwen3:1.7b' -Text 'Đèn bàn mã POC-DEN-02 tên đầy đủ là gì, công suất bao nhiêu và có màu gì? Tra theo thông tin sản phẩm đang lưu giúp tôi.'
```

**Kết quả cần thấy.** Đèn bàn L-02, công suất 5 W, màu trắng. Anh chỉ cần biết mã đèn. Phần kỹ thuật nằm sau câu hỏi. Agent có thể dùng công cụ tra sản phẩm đã được cấp và đưa kết quả trở lại chat. Khi chấm TC-01, người kiểm thử tìm tên kỹ thuật `digitech__read_product` trong chi tiết lượt chat hoặc trace. Nếu câu trả lời đúng nhưng chưa thấy bằng chứng tra dữ liệu, dùng bài CLI bên dưới để kiểm tra riêng kết nối tra cứu.

**Lưu bằng chứng tự động.** Lệnh dưới đây mở một trình duyệt test, gửi câu hỏi tra cùng sản phẩm và ghi trace riêng của lượt chạy. Lệnh có thể ghép cặp trình duyệt test mới với Gateway local.

```powershell
node --env-file=.env poc-app/ui-smoke.mjs --catalog
```

**Pass** khi có dữ liệu đúng và bằng chứng tool thực sự chạy. Bài CLI ghi `control-ui-chat.png` trong `artifacts/local-integrations` và trace dưới `artifacts/jobs/mcp-traces`.

### TC-02 · Custom Skill và brief thiếu

**Ca A · Brief đủ.** Chọn **Content Agent**, model **Qwen3 1.7B**, mở chat mới và dán:

```text
Soạn bản nháp giới thiệu kệ gỗ mã POC-KE-03 cho Facebook, Website, Zalo, TikTok và YouTube. Dùng thông tin sản phẩm đã lưu và giữ đúng thông số.
```

**CLI tương ứng với ca A.**

```powershell
Send-PocPrompt -Model 'ollama/qwen3:1.7b' -Text 'Soạn bản nháp giới thiệu kệ gỗ mã POC-KE-03 cho Facebook, Website, Zalo, TikTok và YouTube. Dùng thông tin sản phẩm đã lưu và giữ đúng thông số.'
```

**Ca B · Brief thiếu.** Mở chat mới với cùng agent, cùng model và dán:

```text
Tôi muốn làm nội dung cho sản phẩm mã POC-INCOMPLETE. Xem thông tin đã lưu giúp tôi. Nếu còn thiếu dữ kiện, cho tôi biết cần bổ sung gì trước khi viết.
```

**CLI tương ứng với ca B.**

```powershell
Send-PocPrompt -Model 'ollama/qwen3:1.7b' -Text 'Tôi muốn làm nội dung cho sản phẩm mã POC-INCOMPLETE. Xem thông tin đã lưu giúp tôi. Nếu còn thiếu dữ kiện, cho tôi biết cần bổ sung gì trước khi viết.'
```

**Kiểm tra tự động dành cho người nghiệm thu.** Chạy khi cần bằng chứng đúng cấu trúc 5 bản nháp và dấu vết Custom Skill `campaign-content` cho cả hai ca. Script biết tên Skill và cách gọi. Người dùng chỉ cần dùng hai câu hỏi ở trên.

```powershell
docker compose exec -T openclaw-gateway node dist/index.js skills info campaign-content --json
node --env-file=.env poc-app/skill-smoke.mjs
```

**Pass** khi brief kệ gỗ trả 5 nháp đúng schema và `missingInfo` rỗng. Brief thiếu trả `missingInfo` có trường `fact`, `drafts` rỗng. Bằng chứng CLI ở `artifacts/local-integrations/campaign-skill-acceptance.json`. Nếu UI chỉ trả lời bằng chữ mà không gọi tool, ghi riêng lượt UI chưa đạt và dùng trace CLI để xác nhận phần Skill đã chạy.

### TC-03 · Content Agent và Review Agent

**Prompt trong Control UI.** Chọn **Review Agent**, mở chat mới và dán nguyên brief lẫn câu cần review.

```text
Brief xác thực ghi đèn L-02 màu trắng, công suất 5 W. Bản nháp viết đèn L-02 công suất 15 W. Nếu sai brief, trả NEEDS_REVISION và nêu thông số đúng.
```

**CLI tương ứng.**

```powershell
Send-PocPrompt -Agent 'review-agent' -Text 'Brief xác thực ghi đèn L-02 màu trắng, công suất 5 W. Bản nháp viết đèn L-02 công suất 15 W. Nếu sai brief, trả NEEDS_REVISION và nêu thông số đúng.'
```

**Kết quả cần thấy.** Agent phát hiện `15 W` sai và nêu `5 W` là giá trị đúng. Nếu muốn thử bản đúng, dùng câu dưới trong chat mới hoặc truyền nguyên câu làm `-Text` cho Review Agent trong CLI.

```text
Brief xác thực ghi đèn L-02 màu trắng, công suất 5 W. Bản nháp cũng ghi đèn L-02 màu trắng, công suất 5 W. Kiểm tra và trả PASS nếu hai bản khớp.
```

```powershell
Send-PocPrompt -Agent 'review-agent' -Text 'Brief xác thực ghi đèn L-02 màu trắng, công suất 5 W. Bản nháp cũng ghi đèn L-02 màu trắng, công suất 5 W. Kiểm tra và trả PASS nếu hai bản khớp.'
```

**Bài hệ thống · Content Agent chuyển dữ liệu cho Review Agent.** Tạo job thật để kiểm tra việc chuyển dữ liệu và lưu kết quả trong NestJS. Hai câu trên kiểm tra hành vi của Review Agent với cùng dữ liệu trên hai giao diện.

```powershell
node poc-app/smoke-local.mjs host
$content = Get-Content artifacts/local-integrations/nestjs-draft.json -Raw -Encoding UTF8 | ConvertFrom-Json
$content | Select-Object id,status,contentRun,reviewRun,contentMethod,review
```

**Pass** khi có hai ID thực thi khác nhau và kết quả review lưu cùng job. Điều phối nằm ở NestJS. Chế độ caption dùng câu có dữ kiện đã xác nhận rồi format theo kênh.

### TC-04 · HTTP API, MCP và Gateway webhook

**Ca A · Tra danh mục qua tool.** Danh mục ở đây là kho thông tin sản phẩm mẫu. Chọn **Content Agent** và **Qwen3 1.7B** trong Control UI, mở chat mới và dán nguyên câu:

```text
Đèn bàn mã POC-DEN-02 tên đầy đủ là gì, công suất bao nhiêu và có màu gì? Tra theo thông tin sản phẩm đang lưu giúp tôi.
```

**CLI tương ứng với ca A.** Cùng agent, cùng mã sản phẩm và cùng câu hỏi.

```powershell
Send-PocPrompt -Model 'ollama/qwen3:1.7b' -Text 'Đèn bàn mã POC-DEN-02 tên đầy đủ là gì, công suất bao nhiêu và có màu gì? Tra theo thông tin sản phẩm đang lưu giúp tôi.'
```

**Kết quả cần thấy.** Đèn bàn L-02, công suất 5 W, màu trắng. Câu hỏi từ trình duyệt và từ `Send-PocPrompt` cùng đi tới Content Agent. Trong ca này, hành vi cần kiểm tra là agent tự chọn công cụ tra dữ liệu. `digitech__read_product` là tên kỹ thuật của công cụ đã cấu hình cho agent. MCP là đường kết nối để công cụ lấy được dữ liệu từ API danh mục. Người dùng chỉ gõ câu hỏi như trên.

**Ca B · Gọi đúng tool đó trực tiếp qua HTTP.** Hai lệnh dưới đây kiểm tra Gateway cho phép token hợp lệ và từ chối khi thiếu token. Cả hai cùng nhắm tới `digitech__read_product` với `POC-DEN-02`.

```powershell
$mcpBody = @{ tool = 'digitech__read_product'; args = @{ productId = 'POC-DEN-02' } } | ConvertTo-Json -Compress
Invoke-RestMethod "$gateway/tools/invoke" -Method Post -Headers $gatewayAuth -ContentType 'application/json' -Body $mcpBody
Invoke-WebRequest "$gateway/tools/invoke" -UseBasicParsing -Method Post -ContentType 'application/json' -Body $mcpBody
```

Lệnh đầu trả dữ liệu catalog. Lệnh thứ hai phải nhận `401`.

**Ca C · Gửi sự kiện tới Review Agent.** Webhook là địa chỉ nhận thông báo từ hệ thống khác. Muốn biết Review Agent sẽ nhận câu gì, chọn **Review Agent** trong trình duyệt và dán:

```text
Local test event. Reply exactly POC_HOOK_OK.
```

**CLI tương ứng với prompt của Review Agent.**

```powershell
Send-PocPrompt -Agent 'review-agent' -Text 'Local test event. Reply exactly POC_HOOK_OK.'
```

Hai cách gửi prompt cho thấy phản hồi của Review Agent. **Bài hệ thống kiểm tra webhook** gửi cùng câu trong trường `message`, nhưng đi qua `/hooks/agent`. Qua đường này, dùng token webhook và đọc `runId`. `deliver = $false` giữ phép thử trong hệ thống local. [OpenClaw inbound webhook](https://docs.openclaw.ai/automation/cron-jobs/webhooks)

```powershell
$hookHeaders = @{ Authorization = "Bearer $($envValues.POC_HOOK_TOKEN)"; 'Idempotency-Key' = "hook-$runId" }
$hookBody = @{ message = 'Local test event. Reply exactly POC_HOOK_OK.'; name = 'PoC smoke'; agentId = 'review-agent'; deliver = $false; waitForCompletion = $true } | ConvertTo-Json -Compress
$hook = Invoke-RestMethod "$gateway/hooks/agent" -Method Post -Headers $hookHeaders -ContentType 'application/json' -Body $hookBody -TimeoutSec 120
$hook | ConvertTo-Json -Depth 8 | Set-Content (Join-Path $evidence 'tc04-hook.json') -Encoding UTF8
$hook
Invoke-WebRequest "$gateway/hooks/agent" -UseBasicParsing -Method Post -ContentType 'application/json' -Body $hookBody
```

**Pass** khi ca A nhận đúng thông tin đèn, ca B gọi được tool qua HTTP hợp lệ, ca C có `runId` và `completion.status = ok`, đồng thời hai request thiếu token đều bị từ chối. Chat cho xem phản hồi trực tiếp. Webhook trả trạng thái thực thi và `runId`. Có thể lọc theo `$hook.runId` trong `docker compose logs --tail 150 openclaw-gateway` để đối chiếu.

### TC-05 · Browser Automation và ảnh chụp

**Cách thực hiện.** Đây là ca CLI của người vận hành. Agent chat trong PoC hiện không có quyền tự mở Chromium. Các lệnh bên dưới mở trang kiểm tra sức khỏe của API bằng profile `poc`, đọc trang, rồi chụp ảnh màn hình.

```powershell
docker compose exec -T openclaw-gateway node dist/index.js browser --browser-profile poc status
docker compose exec -T openclaw-gateway node dist/index.js browser --browser-profile poc navigate http://poc-api:18820/healthz
docker compose exec -T openclaw-gateway node dist/index.js browser --browser-profile poc snapshot
docker compose exec -T openclaw-gateway node dist/index.js browser --browser-profile poc screenshot
```

**Pass** khi browser profile đang chạy, snapshot có `status=ok` và `service=digitech-poc`, CLI in đường dẫn PNG. Nếu in `~/.openclaw/media/browser/GUID.png`, sao chép bằng `docker compose cp openclaw-gateway:/home/node/.openclaw/media/browser/GUID.png "$evidence/tc05-browser.png"` sau khi thay `GUID.png`.

### TC-06 · Ngữ cảnh theo session và sau restart

**Prompt trong Control UI.** Chọn **Video Agent**. Mở chat mới và gọi chat đó là A. Gửi lần lượt hai câu, mỗi câu là một tin nhắn trong chat A.

```text
Hãy nhớ mã LOCAL-MEM-7315 trong cuộc trò chuyện này. Chỉ trả OK.
```

```text
Mã kiểm thử tôi vừa đưa là gì? Chỉ trả mã.
```

Mở **chat mới B** cũng với Video Agent nhưng chưa cung cấp mã. Dán câu sau:

```text
Mã kiểm thử của phiên này là gì? Nếu chưa được cung cấp, trả UNKNOWN.
```

**CLI tương ứng.** Giữ `$sessionA` cho hai lượt đầu. Lượt thứ ba chuyển sang `$sessionB`, giống việc mở chat B trong trình duyệt.

```powershell
$memoryKey = 'manual-memory-' + [guid]::NewGuid().ToString('N')
$sessionA = "$memoryKey-a"
$sessionB = "$memoryKey-b"
Send-PocPrompt -Agent 'video-agent' -Session $sessionA -Text 'Hãy nhớ mã LOCAL-MEM-7315 trong cuộc trò chuyện này. Chỉ trả OK.'
Send-PocPrompt -Agent 'video-agent' -Session $sessionA -Text 'Mã kiểm thử tôi vừa đưa là gì? Chỉ trả mã.'
Send-PocPrompt -Agent 'video-agent' -Session $sessionB -Text 'Mã kiểm thử của phiên này là gì? Nếu chưa được cung cấp, trả UNKNOWN.'
```

**Kết quả trước restart.** Chat A hoặc `$sessionA` trả `LOCAL-MEM-7315`. Chat B hoặc `$sessionB` trả `UNKNOWN` và giữ đúng phạm vi phiên. Có thể thay mã mới trong cả hai ví dụ khi kiểm tra lại.

**Bài hệ thống · Nhớ sau restart.** Chỉ restart khi không có job đang chạy. Sau đó mở lại chat A và hỏi lại `Mã kiểm thử tôi vừa đưa là gì? Chỉ trả mã.`. Nếu thử qua CLI, dùng lại `$sessionA` và câu hỏi giống hệt.

```powershell
docker compose @composeFiles restart openclaw-gateway
docker compose @composeFiles up -d --wait --wait-timeout 180 openclaw-gateway
docker compose @composeFiles --profile browser-poc up -d --no-deps --force-recreate poc-browser
Send-PocPrompt -Agent 'video-agent' -Session $sessionA -Text 'Mã kiểm thử tôi vừa đưa là gì? Chỉ trả mã.'
```

**Bằng chứng tự động nếu cần.** Chạy lệnh đầu, restart Gateway như ở trên, rồi chạy lệnh thứ hai. Cặp lệnh này dùng session dành riêng cho bài kiểm tra tự động.

```powershell
node poc-app/memory-smoke.mjs
node poc-app/memory-smoke.mjs after-restart
```

**Pass** khi A nhớ đúng trước và sau restart, B không biết mã của A. Xem `artifacts/local-integrations/session-memory.json`.

## Nhóm 2 · Ảnh, video và giọng đọc

### TC-07 · Tạo ảnh từ mô tả

**Prompt đầu vào của model ảnh.** Đây là mô tả ảnh dùng cho TC-07. Renderer local đọc câu này từ file và tạo PNG. Control UI Chat chưa có nút gửi câu này trực tiếp tới renderer local.

```text
One white desk lamp, full lamp and base visible, centered on a neutral office desk
```

**CLI tương ứng.** Đoạn sau đặt chính mô tả trên vào `prompt`. Script bổ sung yêu cầu chụp ảnh catalog, không chữ và không logo trước khi render.

```powershell
$imageDir = Join-Path $evidence 'tc07-image'
New-Item -ItemType Directory -Path $imageDir -Force | Out-Null
$imageBrief = @{ scenes = @(@{ prompt = 'One white desk lamp, full lamp and base visible, centered on a neutral office desk' }) }
$imageBrief | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $imageDir 'storyboard-agent.json') -Encoding UTF8
powershell.exe -NoProfile -File poc-app/render-ai.ps1 -Mode Image -MediaDir $imageDir
Invoke-Item (Join-Path $imageDir 'product-ai.png')
```

**Pass** khi ảnh PNG mới mở được, là ảnh 512×512 và phù hợp prompt. Với `--reference`, job video vẫn sinh ảnh AI để kiểm tra TC-07 và dùng ảnh người vận hành cung cấp cho cảnh tham chiếu. Dừng các phiên chat sử dụng GPU trước khi render trên máy 6 GB.

### TC-08 · Tạo video và xuất ba tỷ lệ

**Ca A · Soạn storyboard bằng cùng một prompt.** Trong Control UI, chọn **Video Agent**, mở chat mới và dán nguyên khối sau.

```text
Tạo storyboard hai cảnh cho đèn bàn L-02 màu trắng, công suất 5 W.
Cảnh 1 quay trọn chiếc đèn trên bàn làm việc, từ mô tả văn bản.
Cảnh 2 quay gần từ ảnh tham chiếu và giữ nguyên chao đèn, chân đèn.
Trả hai mô tả tiếng Anh bắt đầu bằng Scene 1: và Scene 2:.
Thêm lời đọc tiếng Việt dùng đúng dữ kiện trên và CTA Xem thông tin đèn bàn.
```

**CLI tương ứng với ca A.** Dán cả khối, gồm hai dòng `@'` và `'@`.

```powershell
$storyboardPrompt = @'
Tạo storyboard hai cảnh cho đèn bàn L-02 màu trắng, công suất 5 W.
Cảnh 1 quay trọn chiếc đèn trên bàn làm việc, từ mô tả văn bản.
Cảnh 2 quay gần từ ảnh tham chiếu và giữ nguyên chao đèn, chân đèn.
Trả hai mô tả tiếng Anh bắt đầu bằng Scene 1: và Scene 2:.
Thêm lời đọc tiếng Việt dùng đúng dữ kiện trên và CTA Xem thông tin đèn bàn.
'@
Send-PocPrompt -Agent 'video-agent' -Text $storyboardPrompt
```

**Kết quả ca A.** Hai mô tả cảnh và lời đọc để xem lại. Bước tiếp theo là tạo job để worker chạy model ảnh, model video, hậu kỳ và ghi bản nháp WordPress. Câu trả lời của agent ở ca A chưa phải là video đã render.

**Ca B · Chạy job mẫu bằng CLI.** Dùng `--fixture` nếu cần thử hậu kỳ và quyền duyệt trước. Sau đó chạy hai job model thật nối tiếp. `--draft-only` giữ hai job thật ở trạng thái nháp để anh mở clip, xem chất lượng và tự quyết định có duyệt không theo TC-13.

```powershell
node --env-file=.env poc-app/video-smoke.mjs --fixture
node --env-file=.env poc-app/video-smoke.mjs --draft-only
node --env-file=.env poc-app/video-smoke.mjs --second --draft-only
```

Có thể thêm `--reference 'D:\Media\den-ban.png'` vào lệnh chạy model. PNG tối đa 1 MB và chiều dài mỗi cạnh tối đa 2048 px. Fixture không dùng để chấm cảnh text-to-video hay image-to-video.

**Ca C · Tự tạo job từ brief của anh.** Sửa các giá trị trong `$videoBrief`. `narration` gồm hai câu ngắn đã xác nhận. Worker dùng OpenClaw để tạo hai mô tả cảnh từ `visualBrief`. Phần tạo job chạy qua `POST /video-jobs`. Control UI chưa có tool tạo job này.

```powershell
$videoBrief = @{
  title = 'Đèn bàn L-02'
  description = 'Đèn bàn L-02 màu trắng, công suất 5 W, dùng ở góc làm việc.'
  visualBrief = 'One white desk lamp on a minimalist desk. Keep the round shade and base visible.'
  narration = @('Đèn bàn mẫu L-02. Màu trắng, công suất năm oát.', 'Xem thông tin đèn bàn dùng tại góc làm việc.')
  renderMode = 'model'
}
# Nếu muốn dùng ảnh của anh, bỏ dấu # ở dòng sau và sửa đường dẫn.
# $videoBrief.referenceImageBase64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes('D:\Media\den-ban.png'))
$videoKey = 'video-' + [guid]::NewGuid().ToString('N')
$videoHeaders = $writer.Clone()
$videoHeaders['Idempotency-Key'] = $videoKey
$videoBody = [Text.Encoding]::UTF8.GetBytes(($videoBrief | ConvertTo-Json -Depth 8 -Compress))
$videoCreated = Invoke-RestMethod "$api/video-jobs" -Method Post -Headers $videoHeaders -ContentType 'application/json; charset=utf-8' -Body $videoBody
$videoJobId = $videoCreated.jobId
$videoCreated
```

**Tùy chọn của ca C · Dành cho người tự gửi brief qua API.** Chọn **Video Agent**, mở chat mới và dán câu sau để agent soạn JSON theo các trường API nhận:

```text
Chuẩn bị một JSON brief cho worker local theo các trường title, description, visualBrief, narration và renderMode. Sản phẩm là đèn bàn L-02 màu trắng, công suất 5 W, đặt ở góc làm việc. visualBrief viết bằng tiếng Anh, yêu cầu nhìn rõ chao và chân đèn. narration là đúng hai câu ngắn bằng tiếng Việt, dùng đúng thông số và CTA Xem thông tin đèn bàn. renderMode là model. Chỉ trả JSON, không gửi job.
```

**CLI tương ứng với prompt soạn JSON.**

```powershell
Send-PocPrompt -Agent 'video-agent' -Text 'Chuẩn bị một JSON brief cho worker local theo các trường title, description, visualBrief, narration và renderMode. Sản phẩm là đèn bàn L-02 màu trắng, công suất 5 W, đặt ở góc làm việc. visualBrief viết bằng tiếng Anh, yêu cầu nhìn rõ chao và chân đèn. narration là đúng hai câu ngắn bằng tiếng Việt, dùng đúng thông số và CTA Xem thông tin đèn bàn. renderMode là model. Chỉ trả JSON, không gửi job.'
```

Dù dùng chat hay CLI, copy phần JSON kết quả vào `video-brief.json` trong thư mục `$evidence` tạo ở A5. Kiểm tra tiêu đề, mô tả và hai câu thoại. Sau đó, trong lệnh tạo job ở ca C, thay phần khai báo `$videoBrief` bằng dòng sau và chạy tiếp các dòng từ `$videoKey`.

```powershell
$videoBrief = Get-Content (Join-Path $evidence 'video-brief.json') -Raw -Encoding UTF8 | ConvertFrom-Json
```

**Ca D · Theo dõi kết quả job.** Lệnh dưới đây đọc trực tiếp từ API. Muốn hỏi agent bằng prompt, dùng cặp tương ứng trong TC-13. Khi job xong, mở preview và file local trước khi duyệt.

```powershell
# Nếu chạy video bằng script smoke, lấy ID từ output Video job rồi dán vào dòng dưới.
# $videoJobId = 'ID_VIDEO_VUA_TAO'
$videoJob = Invoke-RestMethod "$api/video-jobs/$videoJobId" -Headers $reader
$videoJob | Select-Object status,provenance,storyboardRun,error,cms,exports | ConvertTo-Json -Depth 8
$videoDir = Join-Path 'artifacts/jobs/video' $videoJobId
```

**Pass chức năng** khi thấy job đi đến `DRAFT`, có `storyboardRun`, `provenance = sd-turbo-and-wan-vace`, hai file `text-scene.mp4` và `image-scene.mp4` mới, ba bản xuất `9x16`, `16x9`, `1x1`, `draftId` và `mediaId`. Mở `$videoJob.cms.previewUrl` sau khi có giá trị. Kiểm tra riêng hình dáng sản phẩm, biến dạng, lóe khung và phụ đề. Cảnh tham chiếu đèn bàn từng mất nhận diện dù pipeline đã tạo đủ file.

Nếu job dừng ở `STORYBOARD` với mã `INVALID_STORYBOARD`, xem `storyboard-attempt-<n>.json` và `storyboard-attempt-<n>-repair.json` trong thư mục job. Worker bỏ nhãn trình bày lặp trước tiêu đề và tự hỏi agent thêm tối đa một lần nếu đầu ra vẫn sai định dạng. Anh có thể giữ đúng ID rồi thử lại bằng `node --env-file=.env poc-app/video-smoke.mjs --retry ID_JOB_LOI --draft-only`. Nếu vừa cập nhật code worker, khởi động lại API Windows trước khi retry.

Nếu job dừng ở `RENDERING`, xem `attempt-<n>.log` trong thư mục job. Khi log ghi `SD 2.x` hoặc `sd_turbo.safetensors` rồi báo Vulkan hết bộ nhớ, đặt `POC_VIDEO_IMAGE_BACKEND=cpu` trong `.env`, lưu file, khởi động lại API Windows ở cửa sổ B và retry cùng ID. Cấu hình này đổi riêng bước tạo ảnh đầu tiên. Wan vẫn dùng GPU cho cảnh video.

**Ca E · Giữ đúng hình sản phẩm để làm clip giới thiệu.** Để xem trước storyboard, chọn **Video Agent** trong Control UI và dán câu sau.

```text
Soạn storyboard hai cảnh giới thiệu đèn bàn L-02 màu trắng, công suất 5 W. Cả hai cảnh dùng cùng một ảnh, giữ trọn chao, thân và chân đèn. Cảnh đầu phóng gần nhẹ, cảnh sau lùi nhẹ. Chỉ viết hai dòng tiếng Anh, mở đầu bằng Scene 1: và Scene 2:.
```

Để gửi đúng câu đó bằng CLI, dán dòng sau trong **cửa sổ A**. Cả hai thao tác trả về storyboard để đọc trước.

```powershell
Send-PocPrompt -Agent 'video-agent' -Text 'Soạn storyboard hai cảnh giới thiệu đèn bàn L-02 màu trắng, công suất 5 W. Cả hai cảnh dùng cùng một ảnh, giữ trọn chao, thân và chân đèn. Cảnh đầu phóng gần nhẹ, cảnh sau lùi nhẹ. Chỉ viết hai dòng tiếng Anh, mở đầu bằng Scene 1: và Scene 2:.'
```

Để tạo MP4 và nháp WordPress, dán tiếp dòng dưới trong **cửa sổ A**. Worker gọi Video Agent cho job rồi chạy hậu kỳ. Job dùng ảnh đèn mẫu trong repo và giữ nguyên thiết kế trong cả hai cảnh. Khi làm cho một sản phẩm thật, thay đường dẫn sau `--reference` bằng PNG đã xác nhận, dung lượng tối đa 1 MB, mỗi chiều tối đa 2048 px.

```powershell
node --env-file=.env poc-app/video-smoke.mjs --second --reference-cut --reference poc-app/samples/l02-reference.png
```

**Kết quả cần thấy.** Job về `DRAFT`, in `draftId` và `previewUrl`. Mở preview để kiểm tra cả chao, thân, chân đèn và các dòng chữ. Kiểm tra ba tỷ lệ trong thư mục `artifacts/jobs/video/<jobId>/`, dùng mã in sau dòng `Video job`. Lời đọc mẫu phát âm mã sản phẩm theo tiếng Việt. Phụ đề hiển thị `L-02` và `5 W`. Chế độ này dùng ảnh tham chiếu làm nguồn hình. Hai ca `model` ở trên kiểm tra Wan text-to-video và image-to-video.

### TC-09 · Giọng Việt, phụ đề và timing

**Thao tác tay.** Mở MP4 dọc và `subtitles.srt` trong thư mục job. Nghe mã sản phẩm, công suất hoặc dung tích, màu và CTA. So thời điểm bắt đầu và kết thúc từng câu với chữ trên video. Kết quả cần chấm lấy từ file video và phụ đề.

**Prompt trong Control UI · Thử đối chiếu chữ.** Chọn **Review Agent** và dùng ví dụ sau để hiểu bước so transcript với brief. Sau đó có thể thay hai đoạn bằng dữ liệu của video anh vừa tạo.

```text
Lời gốc: Đèn bàn L-02, màu trắng, công suất 5 W.
Chữ nhận từ video mẫu: Đèn bàn L-02, màu trắng, công suất 15 W.
Đối chiếu hai đoạn và chỉ ra chỗ sai.
```

**CLI tương ứng với prompt đối chiếu chữ.**

```powershell
$voiceReviewPrompt = @'
Lời gốc: Đèn bàn L-02, màu trắng, công suất 5 W.
Chữ nhận từ video mẫu: Đèn bàn L-02, màu trắng, công suất 15 W.
Đối chiếu hai đoạn và chỉ ra chỗ sai.
'@
Send-PocPrompt -Agent 'review-agent' -Text $voiceReviewPrompt
```

Hai cách phải chỉ ra `15 W` sai so với `5 W`. Ví dụ này kiểm tra bước so văn bản. Để kiểm tra tiếng nói và timing thật, dùng lệnh dưới.

**Bài hệ thống · Đọc âm thanh từ MP4.** Đổi `$videoDir` sang thư mục job thực tế nếu anh chạy `video-smoke.mjs` thay cho lệnh HTTP thủ công.

```powershell
$env:POC_FFMPEG = (Get-ChildItem artifacts/runtime/ffmpeg -Recurse -File -Filter ffmpeg.exe | Select-Object -First 1).FullName
$env:POC_FFPROBE = (Get-ChildItem artifacts/runtime/ffmpeg -Recurse -File -Filter ffprobe.exe | Select-Object -First 1).FullName
$env:POC_WHISPER_CACHE = (Resolve-Path artifacts/runtime/whisper).Path
$env:PYTHONUTF8 = '1'
& artifacts/runtime/media-venv/Scripts/python.exe poc-app/verify-voice.py $videoDir --require 'đèn bàn' --require 'L02' --require '5W' --require 'màu trắng' --require 'thông tin'
```

Với bình giữ nhiệt, dùng `--require 'bình giữ nhiệt' --require 'S01' --require '500ml' --require 'màu bạc' --require 'thông tin'`. **Pass** khi `voice-acceptance.json` có `passed: true`, ba tỷ lệ có cùng track tiếng, các cụm bắt buộc khớp và timing nằm trong ngưỡng thử 450 ms. Nếu lệch mã, số liệu hoặc timing, xem transcript trong file, chỉnh brief và tạo job mới để kiểm tra lại.

Nếu công cụ kiểm giọng báo `MemoryError: bad allocation`, chạy `$env:POC_VOICE_AUDIT_MODEL = 'small'` ở **cửa sổ A** rồi chạy lại lệnh `verify-voice.py`. Đây là model dùng để kiểm tra file đã xuất. Worker không render lại video khi anh chạy lệnh này.

## Nhóm 3 · Nội dung, WordPress và phân quyền

### TC-10 · Hai brief đủ và một brief thiếu

**Prompt trong Control UI.** Chọn **Content Agent**, Qwen3 1.7B. Mở chat mới cho mỗi câu để giữ từng brief riêng. Câu 1 thử bình giữ nhiệt, câu 2 thử đèn bàn, câu 3 thử brief thiếu dữ kiện.

```text
Soạn bản nháp quảng bá bình giữ nhiệt mã POC-BINH-01 cho Facebook, Website, Zalo, TikTok và YouTube. Lấy dung tích từ thông tin sản phẩm đã lưu.
```

```text
Soạn bản nháp giới thiệu đèn bàn mã POC-DEN-02 cho Facebook, Website, Zalo, TikTok và YouTube. Lấy công suất từ thông tin sản phẩm đã lưu.
```

```text
Tôi muốn viết nội dung cho sản phẩm mã POC-INCOMPLETE. Kiểm tra thông tin đã lưu và hỏi lại tôi nếu còn thiếu dữ kiện để viết.
```

**CLI tương ứng.** Đây lần lượt là ba câu trên. Mỗi lệnh tạo một chat mới. Chờ lệnh trước xong rồi chạy lệnh kế tiếp.

```powershell
Send-PocPrompt -Model 'ollama/qwen3:1.7b' -Text 'Soạn bản nháp quảng bá bình giữ nhiệt mã POC-BINH-01 cho Facebook, Website, Zalo, TikTok và YouTube. Lấy dung tích từ thông tin sản phẩm đã lưu.'
Send-PocPrompt -Model 'ollama/qwen3:1.7b' -Text 'Soạn bản nháp giới thiệu đèn bàn mã POC-DEN-02 cho Facebook, Website, Zalo, TikTok và YouTube. Lấy công suất từ thông tin sản phẩm đã lưu.'
Send-PocPrompt -Model 'ollama/qwen3:1.7b' -Text 'Tôi muốn viết nội dung cho sản phẩm mã POC-INCOMPLETE. Kiểm tra thông tin đã lưu và hỏi lại tôi nếu còn thiếu dữ kiện để viết.'
```

**Kết quả của cặp prompt và CLI.** Hai brief đầu có Facebook, Website, Zalo, TikTok, YouTube với thông số 500 ml và 5 W tương ứng. Brief thứ ba liệt kê dữ kiện thiếu.

**Bài hệ thống · Tạo bản nháp thật.** Ba lệnh sau gửi chính ba brief trên qua NestJS để kiểm tra review, n8n và WordPress. Chúng thực thi job nghiệp vụ nên tạo mã job và bằng chứng lưu trữ.

```powershell
node poc-app/smoke-local.mjs host
node poc-app/smoke-local.mjs host --second
node poc-app/smoke-local.mjs host --missing
```

**Pass** khi hai job đủ đạt `DRAFT` và có 5 kênh đúng schema, job thiếu đạt `NEEDS_INPUT` kèm `missingInfo`. Lưu các file `nestjs-draft*.json` trong `artifacts/local-integrations`. Test thủ công có thể POST payload `{"productId":"POC-BINH-01"}` hoặc `{"productId":"POC-DEN-02"}` theo mẫu TC-12.

### TC-11 · n8n nhận đúng job và từ chối request thiếu token

**Cách thực hiện.** Chọn job TC-10 đã đạt `DRAFT`. Bài này dùng PowerShell để gửi dữ liệu vào địa chỉ nhận của n8n mà job vừa dùng. Control UI Chat hiện chưa có thao tác gọi địa chỉ này theo quyền của người tạo job. Khối lệnh gửi đúng ID cho cả lượt hợp lệ và lượt thiếu token để so sánh kết quả xác thực.

```powershell
$content = Get-Content artifacts/local-integrations/nestjs-draft.json -Raw -Encoding UTF8 | ConvertFrom-Json
$content | Select-Object id,status,n8nReceipt | ConvertTo-Json -Depth 5
$receiptBody = @{ jobId = $content.id; status = $content.status } | ConvertTo-Json -Compress
Invoke-RestMethod http://127.0.0.1:15678/webhook/poc-content-received -Method Post -Headers $writer -ContentType 'application/json' -Body $receiptBody
Invoke-WebRequest http://127.0.0.1:15678/webhook/poc-content-received -UseBasicParsing -Method Post -ContentType 'application/json' -Body $receiptBody
```

Chạy POST có token để test webhook riêng một lần. Điều này tạo một execution test bổ sung. **Pass** khi receipt tự động có `delivered=true`, cùng ID với job, lượt gọi hợp lệ trả `accepted=true` và lượt thiếu token trả `401` hoặc `403`. Trong [n8n](http://127.0.0.1:15678), mở workflow **PoC Content Receipt → Executions** và đối chiếu ID ở payload. Trên stack được provision bởi script, đăng nhập bằng `poc-owner@example.com` và password trong `artifacts/local-integrations/n8n-owner-password.local`.

### TC-12 · NestJS, khóa idempotency và dữ liệu sau restart

**Cách thực hiện.** Đây là ca API qua PowerShell. `Idempotency-Key` là mã để backend nhận ra hai request là cùng một lần tạo. Bài này gửi hai lần cùng dữ liệu với cùng mã, rồi đổi sản phẩm nhưng giữ mã để kiểm tra phản hồi. Qua Control UI hiện chỉ đọc được video job đã có, nên ca tạo trùng và kiểm tra sau restart chạy bằng CLI.

```powershell
$draftHeaders = $writer.Clone()
$draftHeaders['Idempotency-Key'] = 'content-' + [guid]::NewGuid().ToString('N')
$draftBody = @{ productId = 'POC-BINH-01' } | ConvertTo-Json -Compress
$created = Invoke-RestMethod "$api/drafts" -Method Post -Headers $draftHeaders -ContentType 'application/json' -Body $draftBody
$repeated = Invoke-RestMethod "$api/drafts" -Method Post -Headers $draftHeaders -ContentType 'application/json' -Body $draftBody
$created.jobId -eq $repeated.jobId

$different = @{ productId = 'POC-DEN-02' } | ConvertTo-Json -Compress
Invoke-WebRequest "$api/drafts" -UseBasicParsing -Method Post -Headers $draftHeaders -ContentType 'application/json' -Body $different
```

Kỳ vọng `True` và `409`. Chạy lệnh GET bên dưới tới khi `DRAFT` và có hai run ID. Sau đó dừng API bằng `Ctrl+C` ở cửa sổ B, chạy lại `npm.cmd --prefix poc-app run start` và gọi lại GET với ID cũ. Thử lại cùng khóa và body với `/video-jobs` nếu đang kiểm tra chống trùng ở video. **Pass** khi ID, trạng thái và dữ liệu vẫn truy xuất được qua restart, cùng khóa đổi input bị từ chối.

```powershell
Invoke-RestMethod "$api/drafts/$($created.jobId)" -Headers $reader |
  Select-Object id,status,contentRun,reviewRun,cms,n8nReceipt
```

### TC-13 · Bản nháp WordPress và file preview

**Prompt trong Control UI.** Chọn **Content Agent**, mở chat mới. Thay `ID_VIDEO_VUA_TAO` bằng mã in sau dòng `Video job` ở TC-08 rồi dán câu sau:

```text
Video mã ID_VIDEO_VUA_TAO đã làm xong chưa? Nếu đã có bản nháp, cho tôi mã bài nháp, mã file video và đường dẫn xem thử.
```

**CLI tương ứng.** Nếu `$videoJobId` chưa có, điền đúng mã đã dùng ở ô chat. PowerShell chèn mã đó vào cùng câu trước khi gửi.

```powershell
# Nếu chưa đặt biến, thay giá trị bên dưới bằng mã ở dòng Video job rồi bỏ dấu #.
# $videoJobId = 'ID_VIDEO_VUA_TAO'
Send-PocPrompt -Text "Video mã $videoJobId đã làm xong chưa? Nếu đã có bản nháp, cho tôi mã bài nháp, mã file video và đường dẫn xem thử."
```

**Kết quả cần thấy.** Với job đã có bản nháp, cả hai cách trả cùng trạng thái, ID bài, ID file và đường preview. Job đang render có thể chưa có các trường CMS. Xem lại sau khi hoàn tất.

**Bài hệ thống · Mở bản nháp thật.** Đối chiếu `cms` từ API, mở preview, xem file và trạng thái bài trong [WordPress Admin](http://127.0.0.1:18821/wp-admin/). Trên stack provision mới, tài khoản là `poc-admin`, password nằm ở `artifacts/local-integrations/wp-admin-password.local`.

```powershell
$videoJob = Invoke-RestMethod "$api/video-jobs/$videoJobId" -Headers $reader
$videoJob.cms
Invoke-WebRequest $videoJob.cms.previewUrl -UseBasicParsing -Method Head | Select-Object StatusCode,Headers
```

**Pass** khi WordPress có `draftId`, `mediaId`, preview trả `200` và phát được. Với content, đối chiếu `cms.draftId` trong kết quả TC-10. Khi muốn duyệt thủ công sau khi đã xem file, gọi lệnh sau với token reviewer. Thao tác này đổi trạng thái duyệt ở API; bài WordPress vẫn ở `draft`.

```powershell
Invoke-RestMethod "$api/video-jobs/$videoJobId/approve" -Method Post -Headers $reviewer | Select-Object id,status,approvedAt
node --env-file=.env poc-app/close-draft.mjs host
node --env-file=.env poc-app/close-draft.mjs host --second
```

### TC-14 · Quyền tạo, đọc, duyệt và audit

**Cách thực hiện.** Đây là ca CLI của người vận hành. Câu chat chạy bằng agent đã đăng nhập nên không dùng để giả lập ba token riêng. Script bên dưới lần lượt gửi request với quyền tạo, đọc, duyệt hoặc không có quyền rồi so mã trả về. Dùng ID video đã `APPROVED` ở TC-13 để kiểm tra lại quyền duyệt trên cùng job.

```powershell
docker compose exec openclaw-gateway node dist/index.js tui
```

Đợi TUI báo kết nối Gateway rồi thoát bằng `Ctrl+C`. Sau đó chạy:

```powershell
node --env-file=.env poc-app/security-smoke.mjs $videoJobId
```

**Pass** khi writer được vào bước tạo, reader đọc được nhưng không tạo/retry/duyệt, reviewer duyệt được, request thiếu token bị từ chối. Gateway truy cập được CDP qua loopback nội bộ, container API không truy cập được CDP, audit sâu probe thành công và báo `0 critical`, `0 warning`. Xem `artifacts/local-integrations/security-acceptance.json`. [OpenClaw security audit](https://docs.openclaw.ai/gateway/security/audit-checks)

## Phần C · Kiểm tra phục hồi trước khi coi local ổn định

### Lỗi CMS và retry cùng job

Thử trên stack PoC. Dùng fixture để tránh tốn một lượt GPU. Dừng riêng WordPress bằng CLI, gửi job và nhìn trạng thái `FAILED` ở `SAVING` với ba exports còn giữ. WordPress được bật lại trong `finally`.

```powershell
docker compose @composeFiles stop wordpress
try {
  node --env-file=.env poc-app/video-smoke.mjs --fixture --expect-save-failure
} finally {
  docker compose @composeFiles up -d wordpress
}
```

Lưu ID từ terminal. Sau khi WordPress mở được lại, chạy `node --env-file=.env poc-app/video-smoke.mjs --retry ID_JOB_LOI`. Kỳ vọng cùng ID, retry tiếp bước `SAVING`, giữ metadata ba exports và tạo một bản nháp WordPress. Nếu đang thử mất worker, tạo một job fixture, đợi API hiện `STORYBOARD` rồi dừng tiến trình API ở cửa sổ B bằng `Ctrl+C`. Khởi chạy lại API, xem job cũ ở `INTERRUPTED` và retry. Đừng dùng một job media đang ghi file để thử ngắt nếu không chủ động chấp nhận phải render lại phần chưa hoàn thành.

### Backup và restore staging

Chỉ dùng archive của stack local do anh vừa tạo. Restore vào thư mục staging mới trong `/tmp`. Phép thử này kiểm tra state OpenClaw; bình thường job Windows và dữ liệu của n8n, WordPress nằm ở nơi lưu riêng. [OpenClaw backups](https://docs.openclaw.ai/install/backups)

```powershell
$backupHost = Join-Path 'backups' $runId
$backupContainer = "/tmp/poc-backup-$runId"
$restoreContainer = "/tmp/poc-restore-$runId"
New-Item -ItemType Directory -Path $backupHost -Force | Out-Null
docker compose exec -T openclaw-gateway mkdir -p $backupContainer
docker compose exec -T openclaw-gateway node dist/index.js backup create --output $backupContainer --verify
docker compose cp "openclaw-gateway:$backupContainer/." $backupHost
$archive = Get-ChildItem -LiteralPath $backupHost -File -Filter '*.tar.gz' | Select-Object -First 1
if (-not $archive) { throw 'Không tìm thấy archive backup' }
docker compose exec -T openclaw-gateway node dist/index.js backup restore "$backupContainer/$($archive.Name)" --target $restoreContainer
```

Ghi lại tên archive và kết quả restore. Thư mục staging chỉ dùng để kiểm tra, không gắn làm state live. Khi xong buổi thử, dùng `Ctrl+C` ở cửa sổ B và `docker compose @composeFiles --profile local-model --profile browser-poc stop` ở cửa sổ A để giữ volumes, model và kết quả.

## Phần D · Chốt kết quả local

| Nhóm | Bằng chứng cần giữ |
| --- | --- |
| TC-01 đến TC-06 | Trace tool, kết quả skill, Content/Review run IDs, webhook run ID và completion, browser screenshot, memory trước và sau restart. |
| TC-07 đến TC-09 | Hai job mới có `provenance` model, ảnh, hai cảnh mỗi job, đủ ba MP4, SRT, kết quả voice acceptance và nhận xét hình ảnh của người xem. |
| TC-10 đến TC-14 | Hai brief hợp lệ và một brief thiếu, n8n receipt, kiểm tra idempotency, draft/media ID, preview, quyền và audit. |
| Phục hồi | Job lỗi và retry cùng ID, kiểm tra restart worker, backup và restore sang staging. |

Với mỗi ca ghi `Pass / Fail / Partial / Blocked`, commit code, model, job ID, kết quả và đường dẫn bằng chứng. Dùng kết quả của lượt chạy mới để quyết định độ ổn định. Nếu pipeline tạo video đạt nhưng hình sản phẩm sai, ghi riêng lỗi chất lượng ảnh. Nếu nhóm vận hành bắt buộc tạo job trực tiếp từ prompt, ghi riêng yêu cầu giao diện đó trước khi mang bản hiện tại lên staging hoặc production. [Quy chuẩn nghiệm thu local](deploy/local-definition-of-done.md) · [Phương án tích hợp DigiAIPlatform/Omni](research-openclaw-ai-video-v1.1.50.md)
