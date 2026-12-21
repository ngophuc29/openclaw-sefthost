# Nạp catalog DigiTech vào OpenClaw local

Hướng dẫn này dành cho máy đã chạy PoC. Dùng đồng bộ trực tiếp với Omni cho catalog tenant `info`. Có thể dùng file local để chạy thử khi chưa có kết nối Omni.

## Đồng bộ trực tiếp trên web

1. Bật các dịch vụ theo [hướng dẫn chạy lại OpenClaw](Huong-dan-chay-lai-OpenClaw.md). Nếu vừa cập nhật source, chạy `npm.cmd --prefix poc-app ci` trước khi bật API Windows.
2. Mở [Đồng bộ catalog Omni](http://127.0.0.1:18822/catalog/admin). Nhập `POC_REVIEW_TOKEN` từ `.env`, email và mật khẩu Omni. Tài khoản Omni cần quyền đọc dịch vụ của tenant `info`.
3. Chọn phạm vi **Chỉ lấy dịch vụ được bật cho đại lý đọc** hoặc bỏ chọn để lấy toàn bộ mục tài khoản có quyền đọc. Đây là phạm vi đọc của Omni. Phạm vi đưa ra cho khách hàng cần được xác nhận riêng trước khi mở truy cập bên ngoài PoC.
4. Nếu đã xác nhận một nhóm khách hàng chung, điền **Đối tượng mặc định cho bản nháp**. Bấm **Đồng bộ từ Omni** và chờ trang hiện số dịch vụ cùng thời điểm cập nhật.
5. Mở Control UI và chat với Content Agent. Nếu chưa cài plugin tra catalog, làm bước 3 ở dưới một lần. Ví dụ tra cứu `Bên mình có giải pháp nào giúp viết nội dung trên Zalo không?` hoặc tạo nháp `Viết 5 bản nháp giới thiệu giải pháp tạo nội dung trên Zalo dành cho chủ cửa hàng.`

Backend tải đủ các trang rồi cập nhật danh sách dùng chung ngay. Khi đồng bộ lỗi, danh sách cũ tiếp tục phục vụ. Bản đồng bộ gần nhất được nạp lại khi API khởi động. Mật khẩu Omni và JWT chỉ dùng cho lượt đồng bộ. Trang quản trị báo trạng thái khi anh bấm **Xem lần đồng bộ gần nhất** với token người duyệt.

## Dùng file local khi cần

API ưu tiên bản đồng bộ Omni gần nhất. Các bước dùng file dưới đây áp dụng khi môi trường chưa có bản đồng bộ.

## 1. Tạo file catalog

Mở PowerShell ở thư mục dự án và chạy hai dòng sau. Nếu Notepad hỏi có tạo file mới không, chọn **Yes**.

```powershell
cd D:\openclaw_sefthost
New-Item -ItemType Directory -Path .\artifacts\local-integrations -Force | Out-Null
notepad .\artifacts\local-integrations\digitech-catalog.json
```

Dán cả khối sau vào Notepad. Đây là **mẫu giả lập** để thấy cấu trúc file. Thay mã, tên và nội dung bằng dữ liệu đã xác nhận của DigiTech rồi lưu dưới dạng UTF-8. Nếu có nhiều sản phẩm, thêm một khối `{ ... }` cho mỗi sản phẩm, ngăn cách bằng dấu phẩy.

```json
[
  {
    "productId": "DT-DV-001",
    "product": {
      "name": "Tên sản phẩm hoặc dịch vụ đã duyệt",
      "fact": "Thông số hoặc phạm vi dịch vụ đã xác nhận",
      "audience": "Nhóm khách hàng mục tiêu",
      "cta": "Liên hệ để được tư vấn",
      "brandVoice": "Rõ ràng, chuyên nghiệp, tiếng Việt",
      "keyword": "Từ khóa Website đã duyệt"
    }
  }
]
```

- Dùng đúng `productId` khi chat. Mã có thể gồm chữ, số, dấu gạch ngang hoặc gạch dưới. Mỗi mã chỉ xuất hiện một lần. Các mã mẫu `POC-BINH-01`, `POC-DEN-02`, `POC-KE-03` và `POC-INCOMPLETE` đã được dành cho PoC.
- Để tạo đủ 5 bản nháp, điền đủ 6 trường trong `product`. Nếu chỉ có bảng Excel, lấy mã và tên từ bảng, gom thông số đã xác nhận vào `fact`, rồi bổ sung đối tượng, CTA, giọng văn và từ khóa. Trường thiếu có thể bỏ khỏi file để Agent hỏi lại khi tạo nháp.
- Nếu có trang giới thiệu đã duyệt, thêm `"ctaUrl": "https://..."` cùng cấp với `product`. Chỉ đưa vào file những dữ liệu mà người test được phép xem. Thư mục `artifacts/` được Git bỏ qua.

## 2. Bật API Windows với file vừa tạo

Giữ Docker Desktop và các container PoC chạy. Trong cửa sổ API Windows, bấm `Ctrl+C` nếu API đang chạy. Sau đó dán khối sau. Nếu lưu file ở vị trí khác, sửa đường dẫn sau `Resolve-Path`.

```powershell
cd D:\openclaw_sefthost
$env:POC_CATALOG_FILE = (Resolve-Path .\artifacts\local-integrations\digitech-catalog.json).Path
npm.cmd --prefix poc-app run start
```

Khi terminal báo `Loaded ... products from the local catalog file`, giữ cửa sổ đó mở. Nếu API báo lỗi JSON hoặc mã bị trùng, sửa file rồi chạy lại.

Trong một cửa sổ PowerShell khác, kiểm tra Gateway đang đọc API nào.

```powershell
cd D:\openclaw_sefthost
docker compose exec -T openclaw-gateway node dist/index.js config get mcp.servers.digitech.url --json
```

Nếu kết quả đã là `http://host.docker.internal:18822/mcp`, sang bước 3. Nếu vẫn trỏ `poc-api:18820`, chạy lệnh dưới để Gateway đọc từ API Windows vừa nạp dữ liệu.

```powershell
docker compose -f compose.yaml -f compose.integrations.yaml exec -T openclaw-gateway node /opt/poc/configure-gateway.mjs --host-api
```

## 3. Bật tra catalog bằng câu tự nhiên trong Control UI

Bước này cài plugin local cho **Content Agent**. Anh chỉ làm một lần sau khi cập nhật source có thư mục `poc-app/catalog-chat-plugin`. Giữ API Windows đang chạy, rồi dán cả khối trong cửa sổ PowerShell còn lại tại thư mục dự án.

```powershell
docker compose exec -T openclaw-gateway mkdir -p /home/node/.openclaw/digitech-catalog-chat
docker compose cp poc-app/catalog-chat-plugin/. openclaw-gateway:/home/node/.openclaw/digitech-catalog-chat/
docker compose -f compose.yaml -f compose.integrations.yaml exec -T openclaw-gateway node /opt/poc/configure-gateway.mjs --host-api --catalog-chat
```

Mở [Control UI](http://127.0.0.1:18792), chọn **Content Agent** và mở phiên mới. Dán một câu theo nhu cầu thực tế, ví dụ:

```text
Bên mình có giải pháp nào giúp viết nội dung trên Zalo không?
```

```text
Viết 5 bản nháp giới thiệu giải pháp tạo nội dung trên Zalo.
```

Với catalog Omni mẫu, câu đầu tìm **DigiZaloAI Content**, câu sau trả bản nháp theo năm kênh. Khi có nhiều kết quả gần nhau, chat đưa lựa chọn hoặc hỏi thêm. Plugin chỉ kích hoạt cho Control UI của Content Agent. Nội dung trả về lấy từ catalog local và có thể dùng Qwen3 mặc định cho những câu ngoài catalog. [OpenClaw plugin hooks](https://docs.openclaw.ai/plugins/hooks)

## 4. Đối chiếu theo mã khi cần test kỹ thuật

Mở [Control UI](http://127.0.0.1:18792), chọn **Content Agent** và mở phiên mới. Với câu hỏi tự nhiên, chọn **Qwen3 1.7B**. Thay `DT-DV-001` bằng mã trong file của anh rồi gửi:

```text
Tra giúp tôi sản phẩm hoặc dịch vụ mã DT-DV-001 trong catalog. Cho tôi tên và thông tin đã xác nhận.
```

Để tạo 5 bản nháp trong chat bằng Qwen3 1.7B, dán câu sau và thay mã cho đúng với file của anh.

```text
Dùng $campaign_content để soạn 5 bản nháp cho mã DT-DV-001. Gửi đúng DT-DV-001 vào trường command, rồi cho tôi xem kết quả.
```

Nếu chat báo thiếu công cụ hoặc model truyền sai mã, dùng lệnh dưới trong PowerShell. Lệnh gửi mã trực tiếp qua Gateway và in dữ liệu bản xem trước. Nếu thiếu dữ kiện, xem trường `missingInfo`.

```powershell
node --env-file=.env poc-app/catalog-preview.mjs DT-DV-001
```

Anh có thể thay `DT-DV-001` bằng `POC-KE-03` để thử trước khi có dữ liệu DigiTech. Kỳ vọng thấy năm kênh Facebook, Website, Zalo, TikTok và YouTube. Muốn chạy quy trình có lưu nháp WordPress và webhook n8n, xem [hướng dẫn test đầy đủ](Huong-dan-chay-va-kiem-thu-OpenClaw.md).
