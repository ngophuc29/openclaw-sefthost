# [DEV] v1.1.50 — Nghiên cứu OpenClaw và khả năng ứng dụng vào DigiAIPlatform

**Đơn vị triển khai** DigiTech Solutions. **Thời lượng PoC** 03 ngày làm việc. **Môi trường** Linux Server nội bộ và Docker Compose. **Định hướng model** Hybrid, gồm Local LLM và Cloud API. Yêu cầu cập nhật ngày 20/12/2026. Ghi tag OpenClaw, commit Compose và digest image khi triển khai. [OpenClaw Releases](https://github.com/openclaw/openclaw/releases)

## Định nghĩa — OpenClaw là gì?

**OpenClaw là nền tảng mã nguồn mở để chạy AI agent trên hạ tầng tự quản lý.** Gateway nhận yêu cầu từ giao diện web, CLI hoặc kênh chat và chuyển đến agent phù hợp. Agent dùng mô hình AI để hiểu yêu cầu và gọi các công cụ trong phạm vi quyền được cấp. [OpenClaw Overview](https://docs.openclaw.ai/) · [Gateway architecture](https://docs.openclaw.ai/architecture)

Trong bài toán này, **OpenClaw** có thể nhận brief Marketing và gọi công cụ tạo video, **video provider** như Runway thực hiện render, còn **Omni** quản lý job, lưu clip, phân quyền và duyệt bản nháp khi hai hệ thống được tích hợp. [OpenClaw Video generation](https://docs.openclaw.ai/tools/video-generation)

## Cơ chế hoạt động — từ yêu cầu đến kết quả

### Các thành phần qua một ví dụ

Một nhân viên Marketing mở giao diện web của OpenClaw, gửi ảnh chiếc bình giữ nhiệt và yêu cầu: “Tạo video dọc 5 giây, camera tiến nhẹ, giữ nguyên hình dáng sản phẩm”. Trong một cuộc trò chuyện, người dùng có thể mô tả yêu cầu, bổ sung thông tin còn thiếu và nhận kết quả. Các thành phần bên dưới xử lý từng phần của công việc. [Gateway architecture](https://docs.openclaw.ai/architecture) · [Agent loop](https://docs.openclaw.ai/concepts/agent-loop)

| Thành phần | Vai trò trong ví dụ |
| --- | --- |
| **Control UI** | Giao diện web để gửi yêu cầu, đính kèm ảnh và xem phản hồi. Kênh chat như Telegram hoặc Zalo có thể là điểm vào khác nếu được cấu hình. |
| **Gateway** | Dịch vụ OpenClaw chạy trên máy chủ, xác thực kết nối và chuyển tin nhắn vào đúng agent và cuộc hội thoại. |
| **Agent và session** | Agent chịu trách nhiệm xử lý yêu cầu theo chỉ dẫn và quyền đã cấp. Session giữ ngữ cảnh của cuộc hội thoại, chẳng hạn ảnh và yêu cầu “dọc 5 giây” đã gửi ở lượt trước. |
| **Model hội thoại (LLM)** | Xử lý ngôn ngữ, xác định thông tin còn thiếu và đề xuất hành động. Ví dụ, model chuyển yêu cầu thành prompt và thông số cho tool. |
| **Skill và tool** | Skill hướng dẫn cách chuẩn hóa brief. Tool là hành động agent có thể thực hiện, ví dụ `video_generate` nhận prompt và ảnh rồi gửi tác vụ tạo video. |
| **Video provider** | Dịch vụ như Runway chạy model tạo hình chuyển động và trả file. Đây là nơi xử lý tác vụ render trong phương án thử nghiệm. |

### Một lượt xử lý đi qua những bước nào?

1. **Nhận yêu cầu.** Gateway tiếp nhận tin nhắn và ảnh, kiểm tra quyền truy cập rồi định tuyến vào session của agent.
2. **Chuẩn bị ngữ cảnh.** Agent nạp yêu cầu hiện tại, các lượt liên quan trong session, chỉ dẫn áp dụng và danh sách tool được phép dùng.
3. **Hiểu yêu cầu và chọn hành động.** Model có thể trả lời trực tiếp, hỏi người dùng bổ sung hoặc đề xuất gọi tool. Trong ví dụ này, model đề xuất tạo clip theo ảnh sản phẩm, tỷ lệ 9:16 và thời lượng 5 giây.
4. **Thực hiện hành động.** OpenClaw kiểm tra tham số và quyền của tool, sau đó tool gửi yêu cầu đến Runway bằng credential đã cấu hình. Runway xử lý render ở nền. Khi còn chờ, agent có thể trả thông báo tiến độ trong chat.
5. **Trả kết quả.** Khi có clip, OpenClaw tiếp tục phiên để gửi file hoặc đường dẫn theo khả năng của kênh. Nếu tạo video thất bại, agent có thể báo tình trạng dựa trên kết quả lỗi của tool. Khi đã tích hợp Omni, clip chỉ xuất hiện dưới dạng bản nháp trên CMS sau khi Omni nhận và lưu file thành công.

[Agent loop và thực thi tool](https://docs.openclaw.ai/concepts/agent-loop) · [Tác vụ media chạy nền](https://docs.openclaw.ai/tools/media-overview#async-vs-synchronous)

```mermaid
flowchart LR
    U["Marketing gửi brief và ảnh"] --> G["Gateway chuyển vào đúng phiên"]
    G --> A["Agent dùng model để hiểu yêu cầu"]
    A --> T["Tool gửi lệnh tạo video"]
    T --> R["Runway render clip"]
    R --> C["OpenClaw trả clip trong chat"]
    C -. "Khi tích hợp" .-> O["Omni lưu clip và đưa vào CMS để duyệt"]
```

### Self-host có ý nghĩa gì với luồng này?

Self-host nghĩa là công ty vận hành **Gateway OpenClaw** trên máy chủ của mình và quản lý cấu hình, phiên làm việc, quyền tool, log và backup. Nếu chọn model hội thoại hoặc video provider trên cloud, phần dữ liệu cần cho từng tác vụ vẫn được gửi tới dịch vụ tương ứng. Trong ví dụ này, ảnh sản phẩm và prompt được dùng làm đầu vào cho Runway. Khi đánh giá phương án, cần xác định dữ liệu được phép gửi, ai cấp quyền cho agent và file cuối cùng lưu ở đâu. [Gateway architecture](https://docs.openclaw.ai/architecture) · [OpenClaw Runway provider](https://docs.openclaw.ai/providers/runway)

Nếu cần nắm nhanh trước khi trình bày, đọc đến **Tóm tắt đề xuất** ngay bên dưới. Mục 2 đi sâu vào các nhóm tính năng, mục 3 trình bày cách host, còn mục 4–6 trình bày AI Media, tích hợp DigiAIPlatform và luồng video với Omni.

## 1. Tóm tắt đề xuất

**Dựng OpenClaw trên Linux Server nội bộ bằng Docker Compose.** Ngày đầu ưu tiên Gateway, Control UI, xác thực, log, backup và một Cloud API hoạt động. Thử Local LLM qua Ollama khi có hạ tầng. Đánh giá riêng chat, JSON có cấu trúc và khả năng gọi tool. [Docker VM runtime](https://docs.openclaw.ai/install/docker-vm-runtime) · [Ollama](https://docs.openclaw.ai/providers/ollama/configuration)

**Dùng một brief sản phẩm để demo xuyên suốt.** Content Agent tạo bản nháp cho Facebook, Website, Zalo OA, TikTok và YouTube. Review Agent kiểm tra nội dung và xác định thông tin cần bổ sung. Luồng video thử tạo ảnh, tạo clip qua Runway và ghép cảnh, giọng đọc, phụ đề và logo. Demo kỹ thuật bắt đầu bằng clip 5 giây, sau đó mở rộng thành video nhiều cảnh nếu đủ đầu ra media. [OpenClaw media](https://docs.openclaw.ai/tools/media-overview) · [Runway provider](https://docs.openclaw.ai/providers/runway)

**Đường tích hợp ưu tiên là DigiAIPlatform → NestJS → OpenClaw → NestJS → bản nháp.** Thử thêm n8n qua webhook và một bản nháp WordPress/CMS. Phần video kết hợp Omni kiểm chứng việc chuyển artifact về storage và CMS để duyệt. PoC dùng dữ liệu mẫu và một môi trường test. Việc xây AI Studio hoàn chỉnh, quản lý chiến dịch/lịch đăng, triển khai multi-tenant cho khách hàng, tích hợp đầy đủ các mạng xã hội, fine-tune, tối ưu quy mô lớn và thương mại hóa thuộc phạm vi đánh giá sau PoC.

## 2. Nghiên cứu các tính năng của OpenClaw

Mức khả dụng thực tế của từng tính năng phụ thuộc vào release, plugin, credential, kênh và quyền đã cấu hình. Cần ghi cụ thể các yếu tố này khi demo. [Danh mục tính năng](https://docs.openclaw.ai/concepts/features)

### 2.1. Gateway, Control UI và ứng dụng

- **Gateway** giữ kết nối WebSocket với ứng dụng và thiết bị, quản lý routing, session và các tác vụ theo lịch. Control UI được phục vụ qua HTTP trên cùng cổng. Với VM, đây là tiến trình cần theo dõi và sao lưu state.
- **Control UI** dùng để chat, kiểm tra cấu hình, phiên và các bề mặt vận hành tùy quyền. **CLI/TUI** phù hợp để kiểm tra health, provider, thiết bị, log và chạy smoke test. OpenClaw còn có ứng dụng desktop và node di động. Với v1.1.50, dùng Control UI để nghiệm thu luồng agent và dùng CLI để thu bằng chứng vận hành.

[Gateway protocol](https://docs.openclaw.ai/gateway/protocol) · [Control UI](https://docs.openclaw.ai/web/control-ui) · [Dashboard và pairing](https://docs.openclaw.ai/dashboard)

### 2.2. Kênh chat, quản lý người gửi và routing

- OpenClaw có tích hợp Telegram, Discord, Slack, WhatsApp, Zalo và các kênh khác. Mỗi kênh có cách cài plugin, đăng nhập, pairing và hỗ trợ media riêng. Chọn một kênh thử sau khi Control UI chạy ổn. Kiểm tra DM, nhóm, allowlist, gửi ảnh vào, trả video ra và giới hạn dung lượng trước khi chốt cho người dùng.
- **Zalo** có ba hướng cần phân biệt. Tài liệu kênh `zalo` hướng dẫn Bot Creator/Marketplace và nêu OA là bề mặt sản phẩm riêng. Zalo ClawBot dùng QR từ Mini App và gắn với chủ tài khoản trên hạ tầng bot chính thức. `zalouser` tự động hóa tài khoản cá nhân qua tích hợp không chính thức. Với pilot cho team, khảo sát `zalo` khi có token phù hợp. Vì giới hạn media mặc định là 5 MB, thử nhận ảnh đầu vào và so sánh cách trả MP4 với link preview. Có thể bắt đầu bằng long-polling, phù hợp với Gateway nội bộ. Telegram là lựa chọn thử chat nếu team chưa sẵn sàng credential Zalo.
- **Routing** có thể ánh xạ tài khoản hoặc hội thoại về agent phù hợp. Ví dụ Marketing gửi brief vào agent video còn operator kiểm tra gateway qua Control UI. Quyền gửi tin nhắn vào agent và quyền đọc dữ liệu Omni cần được kiểm tra ở từng hệ thống.

[Danh sách kênh](https://docs.openclaw.ai/channels) · [Zalo Bot API](https://docs.openclaw.ai/channels/zalo) · [Zalo ClawBot](https://docs.openclaw.ai/channels/zaloclawbot) · [Zalo personal](https://docs.openclaw.ai/channels/zalouser) · [Multi-agent routing](https://docs.openclaw.ai/multi-agent)

### 2.3. Agent runtime, chọn model và phối hợp giữa các agent

- **Agent runtime** đọc chỉ dẫn, dựng ngữ cảnh, gọi model, chạy các tool được phép và đưa kết quả về phiên. Mỗi agent có thể có workspace, cấu hình model, auth profile và lịch sử riêng. Một agent Marketing có thể đọc brief, hỏi lại thông tin thiếu, chuẩn hóa prompt và gọi tool tạo clip.
- **Model provider và failover.** OpenClaw có thể dùng nhiều provider theo credential hỗ trợ như API key hoặc OAuth. Chế độ failover có thể xoay auth profile hoặc thử model dự phòng với các nhóm lỗi được hỗ trợ. Cấu hình LLM hội thoại và cấu hình model video cần theo dõi riêng. Chọn một model mỗi loại trong PoC để đọc được lỗi và chi phí từng phần.
- **Multi-agent routing** phân công yêu cầu theo agent được cấu hình. **Sub-agent** xử lý một phần việc được giao trong phiên riêng, ví dụ thu thập dữ liệu rồi trả kết quả cho agent chính. **ACP** kết nối với coding harness bên ngoài. Một agent đủ cho PoC video. Chỉ mở phối hợp nhiều agent khi có việc độc lập và đã kiểm tra quyền truy cập liên phiên.

[Agent runtime](https://docs.openclaw.ai/agent) · [Model providers](https://docs.openclaw.ai/providers/models) · [Model failover](https://docs.openclaw.ai/concepts/model-failover) · [Delegation và tool policy](https://docs.openclaw.ai/gateway/config-tools/sessions-and-subagents)

### 2.4. Session, workspace và memory

| Thành phần | Hành vi và ví dụ |
| --- | --- |
| Session | Lưu lịch sử và ngữ cảnh hội thoại. Cùng một brief có thể được bổ sung qua nhiều lượt. Nghiệm thu bằng một lượt hỏi tiếp trong cùng session và một session mới để kiểm tra phạm vi ngữ cảnh. |
| Workspace | Thư mục làm việc và các file chỉ dẫn như `AGENTS.md`. Có thể giữ quy trình dựng prompt, template brief và file test đã được phép sử dụng. Mức đọc/ghi thay đổi theo sandbox và policy. |
| Memory | Ghi và truy hồi thông tin từ nội dung lưu bền như `MEMORY.md` và ghi chú ngày. Có thể dùng để nhớ quy ước format nội bộ. Phải kiểm tra phạm vi recall và cơ chế lưu, xóa trước khi dùng dữ liệu khách hàng. |
| Các tính năng nâng cao | Compaction giảm tải ngữ cảnh phiên dài. Dreaming tổng hợp memory theo lịch và có quy tắc provenance. Đánh giá riêng giá trị, quyền truy cập và chi phí LLM trước khi dựa vào chúng cho nghiệp vụ. |

PoC dùng brief giả lập và thông tin thương hiệu mẫu. Sau khi kết nối, dữ liệu nguồn như trạng thái chiến dịch, hạn mức và người được duyệt phải được đọc từ Omni theo quyền hiện hành. [Agent workspace](https://docs.openclaw.ai/concepts/agent-workspace) · [Memory](https://docs.openclaw.ai/concepts/memory-architecture) · [Memory provenance và deletion](https://docs.openclaw.ai/concepts/memory-provenance) · [Dreaming](https://docs.openclaw.ai/concepts/dreaming)

### 2.5. Tools, Skills, Plugins và MCP

| Cơ chế | Dùng khi | Ví dụ cho Omni |
| --- | --- | --- |
| Tool | Agent cần thực hiện hành động có input có cấu trúc. Khả năng gọi phụ thuộc policy và runtime. | `video_generate` tạo clip. `get_video_job` đọc trạng thái từ Omni sau khi có tích hợp. |
| Skill | Cần hướng dẫn agent làm một quy trình lặp lại, thường qua `SKILL.md` và file hỗ trợ. | Chuẩn hóa brief, hỏi lại nếu thiếu ảnh, đề xuất chuyển động camera phù hợp. |
| Plugin | Cần cài thêm cách tích hợp kênh, provider, tool hoặc hook vào runtime. | Provider video hoặc kênh Zalo. Plugin có mã chạy trên host/runtime, nên kiểm tra nguồn, phiên bản và quyền trước khi cài. |
| MCP | Muốn agent gọi tool do hệ thống khác cung cấp qua một giao thức chuẩn. | Omni cung cấp tool đọc job và tạo nháp qua MCP Streamable HTTP. Backend Omni xác thực và kiểm tra quyền cho từng hành động. |

Skill có thể chỉ dẫn agent gọi tool. Tool policy và backend đích quyết định quyền thực thi thực tế. ClawHub cung cấp danh mục skills/plugins, còn Tool Search giúp agent tìm tool thích hợp khi danh mục nhiều. PoC chỉ cần tool video và có thể thêm một skill nhỏ cho brief. [Tools](https://docs.openclaw.ai/tools) · [Skills](https://docs.openclaw.ai/tools/skills) · [ClawHub](https://docs.openclaw.ai/clawhub/how-it-works) · [MCP](https://docs.openclaw.ai/tools/mcp)

### 2.6. Tìm kiếm web, browser, file và tác vụ hệ thống

- **Web search và web fetch** tìm nguồn và đọc nội dung web. **Deep Research** có thể tổng hợp nhiều nguồn hoặc tài liệu đầu vào thành báo cáo có dẫn chứng và ghi phần thiếu bằng chứng. Ứng dụng sau PoC là soạn brief từ tài liệu sản phẩm đã được duyệt.
- **Browser** điều khiển trình duyệt bằng profile riêng, phù hợp khi công việc thực sự cần đi qua UI. **File tools** đọc và sửa nội dung trong phạm vi được cấp. **Shell/process** chạy công cụ trên môi trường thực thi tương ứng. Agent video chỉ cần file đầu vào/đầu ra và quyền gọi provider. Tắt browser, shell và quyền ghi ngoài vùng cần thiết, rồi kiểm tra lệnh người dùng không mở rộng được phạm vi này.

[Web và tool categories](https://docs.openclaw.ai/tools) · [Deep Research](https://docs.openclaw.ai/tools/deep-research) · [Managed browser](https://docs.openclaw.ai/tools/browser) · [Sandboxing](https://docs.openclaw.ai/help/faq/sandboxing-and-memory)

### 2.7. Media và giọng nói

| Năng lực | Ứng dụng | Điều kiện |
| --- | --- | --- |
| Media understanding | Phân tích ảnh đầu vào, tóm tắt clip hoặc tài liệu được gửi. | Chọn model hiểu đúng loại media, kiểm tra giới hạn size và khả năng của kênh. |
| Image generation | Tạo hoặc chỉnh key visual trước khi dùng làm ảnh đầu vào. | Cần provider tạo ảnh. Với catalogue ưu tiên ảnh có thật và đã được phép dùng. |
| Video generation | Tạo từ prompt, ảnh hoặc video tham chiếu tùy model. Đây là bài nghiệm thu chính. | Cần video provider có quyền và hạn mức. Kiểm tra tính năng theo từng model, kể cả thông số đầu ra thực tế. |
| Nhạc, speech-to-text, text-to-speech và Talk | Tạo nhạc nền, nhận brief bằng giọng nói, tổng hợp lời thoại hoặc hội thoại realtime. | Có thể dùng provider và mode khác nhau. Đưa vào vòng sau nếu có yêu cầu voiceover hoặc tương tác bằng giọng nói. |
| Nodes và Canvas | Kết nối thiết bị được ghép nối để dùng năng lực của thiết bị như camera hoặc giao diện Canvas khi được cấp quyền. | Cần client và pairing phù hợp. Gateway PoC chỉ cần Control UI và ảnh test có sẵn. |

[Media overview](https://docs.openclaw.ai/tools/media-overview) · [Video generation](https://docs.openclaw.ai/tools/video-generation) · [Talk](https://docs.openclaw.ai/talk) · [Gateway và nodes](https://docs.openclaw.ai/gateway/protocol)

### 2.8. Automation, event và workflow

- **Automations** hỗ trợ chạy một lần, theo khoảng thời gian hoặc cron, có lịch sử lần chạy và đích gửi kết quả. Gateway phải đang chạy khi tới lịch. Khi nâng từ các bản có heartbeat cũ, kiểm tra cách Doctor chuyển monitor sang automation của release được ghim.
- **Hooks** phản ứng với sự kiện nội bộ như bắt đầu, kết thúc hoặc reset phiên. **Webhook** nhận yêu cầu bên ngoài qua HTTP có xác thực. Ví dụ gửi sự kiện media đã sẵn sàng để agent thông báo trong chat, sau khi có thiết kế xác thực và chống trùng.
- **Lobster** là plugin workflow có checkpoint nhập liệu/duyệt và resume token. Có thể dùng để demo điều phối nội bộ. Quyền duyệt bản nháp và đăng thật vẫn được thực thi theo quyền người dùng trên Omni. **Workboard** hỗ trợ theo dõi thẻ việc và lần chạy, phù hợp khảo sát riêng nếu team cần theo dõi công việc trong OpenClaw.

[Automation và heartbeat](https://docs.openclaw.ai/plugins/webhooks) · [Scheduler runtime](https://docs.openclaw.ai/automation/cron-jobs/how-it-works) · [Lobster](https://docs.openclaw.ai/automation/taskflow) · [Workboard](https://docs.openclaw.ai/plugins/workboard)

### 2.9. API, bảo mật và vận hành

- **Tích hợp hệ thống.** `/tools/invoke` gọi trực tiếp một tool theo policy Gateway. Các endpoint tương thích OpenAI như Chat Completions và Responses có thể bật theo cấu hình. MCP phù hợp để OpenClaw tiêu thụ tool nghiệp vụ có schema. Các bài thử cho DigiAIPlatform và Omni lần lượt ở mục 5 và 6.
- **Kiểm soát quyền.** Các lớp chính gồm xác thực Gateway, pairing và channel allowlist, tool policy, workspace/sandbox permissions, và bảo vệ secret. Một Gateway nên phục vụ một trust boundary. Với nhóm không tin cậy lẫn nhau, tách Gateway và runtime tương ứng. Với SaaS Omni, backend kiểm tra tenant, role và quyền thao tác trên từng request.
- **Vận hành host.** Có health/status, doctor, security audit, logs và backup/restore. Theo dõi thời gian xử lý qua agent/provider, lỗi, dung lượng state và artifact, quyền truy cập, và usage. Đối chiếu release notes trước khi nâng cấp hoặc bật thêm plugin.

[Tools invoke API](https://docs.openclaw.ai/gateway/tools-invoke-http-api) · [Gateway HTTP endpoints](https://docs.openclaw.ai/gateway/config-gateway) · [Trust model](https://docs.openclaw.ai/gateway/security/trust-model) · [Logging](https://docs.openclaw.ai/logging) · [Backups](https://docs.openclaw.ai/install/backups)

### 2.10. Những tính năng cần kiểm chứng trên bản host

| Ưu tiên | Tính năng | Bằng chứng |
| --- | --- | --- |
| P0 | Gateway, Control UI, auth và session | Gateway healthy, operator được pairing, agent chat được, hội thoại test còn sau restart, người ngoài mạng quản trị không truy cập được. |
| P0 | Model hội thoại, quyền tool và AI Media | Model/provider dùng đúng cấu hình. Có ảnh và clip từ hai đầu vào hoặc bằng chứng giới hạn. Agent media bị giới hạn shell/browser. |
| P0 | State, backup và vận hành | Ghi version, plugin và digest. Recreate còn dữ liệu. Restore thử trên môi trường cô lập và có log kiểm chứng. |
| P0 | Custom Skill, Multi-Agent và Content Production | Content Agent áp dụng Skill, sinh năm định dạng từ cùng brief, Review Agent trả kết quả kiểm tra có cấu trúc. |
| P0 | API/Webhook, NestJS, n8n và WordPress/CMS | Gửi yêu cầu có xác thực, nhận kết quả có cùng mã đối chiếu và lưu được bản nháp. MCP cũng có bài thử với một tool đọc. |
| P1 | Browser, memory, voice/audio | Thử browser trên trang test, kiểm tra ngữ cảnh theo session và xuất giọng đọc nếu provider hỗ trợ. |

Các mục trên mô tả tính năng theo tài liệu chính thức. Cột bằng chứng là tiêu chí nghiệm thu cho bản host, sẽ được ghi nhận trong PoC.

## 3. Hướng self-host

| Phương án | Khi dùng |
| --- | --- |
| Ubuntu VM riêng, Docker Compose, image official | **Đề xuất cho PoC và pilot nội bộ.** Dễ tái lập, tách dependency và dữ liệu khỏi backend Omni. |
| Linux cài trực tiếp, quản lý bằng systemd | Phù hợp nếu đội infra đã chuẩn hóa vận hành Node/systemd và ưu tiên giảm lớp container. |
| Windows/WSL2 hoặc Docker Desktop | Phù hợp demo cá nhân. Pilot cần máy chạy liên tục và có người phụ trách vận hành. |
| Tự host inference bằng ComfyUI | Đánh giá khi có yêu cầu dữ liệu nội bộ hoặc cần kiểm soát workflow render. Cần thêm bài toán GPU, model, VRAM, queue và cập nhật workflow. |

OpenClaw ghi mức khuyến nghị cơ bản 1–2 vCPU và 2 GB RAM trở lên. Điểm xuất phát đề xuất cho VM PoC là **2 vCPU, 4 GB RAM, SSD 30 GB**, dùng image dựng sẵn. Đo RAM, dung lượng media và log sau thử nghiệm để điều chỉnh. Tài liệu Docker khuyến nghị ít nhất 6 GB RAM nếu tự build image từ source. [Hosting FAQ](https://docs.openclaw.ai/help/faq-first-run/providers-and-hosting) · [Docker VM runtime](https://docs.openclaw.ai/install/docker-vm-runtime) · [ComfyUI](https://docs.openclaw.ai/providers/comfy)

### Triển khai và vận hành

1. **Hạ tầng.** Tạo VM Ubuntu và một tài khoản triển khai riêng. Bật firewall trước khi setup, chỉ cho SSH từ mạng quản trị. Gateway trong container cần bind phù hợp với mạng bridge. Kiểm tra cổng host 18789 chỉ truy cập được từ host hoặc mạng quản trị. Mở qua SSH tunnel cho PoC. Nếu nhiều operator dùng thường xuyên, cân nhắc Tailscale Serve private và phân quyền tailnet. [Docker VM runtime](https://docs.openclaw.ai/install/docker-vm-runtime) · [Remote access](https://docs.openclaw.ai/gateway/remote) · [Tailscale](https://docs.openclaw.ai/gateway/tailscale)
2. **Bản phát hành.** Checkout release ổn định, ghim image official cùng release bằng tag đã xác nhận hoặc digest. Chạy script từ đúng checkout. Đọc Compose thực tế trước khi publish port và kiểm tra firewall từ máy khác. Ghi image digest và phiên bản vào biên bản PoC. [Docker VM runtime](https://docs.openclaw.ai/install/docker-vm-runtime) · [Releases](https://github.com/openclaw/openclaw/releases)
3. **Dữ liệu và quyền.** Giữ state, workspace và thư mục secret theo hướng dẫn Docker trên SSD cục bộ. Mount cả thư mục state để cập nhật config được nhận đúng. Dùng credential PoC riêng cho LLM hội thoại và video provider, giữ secret trong cơ chế được infra phê duyệt. Agent chỉ được dùng tool cần thiết, tránh mount source, Docker socket, credential hoặc DB của Omni vào Gateway. Gateways tách riêng khi có các nhóm người dùng thuộc các trust boundary khác nhau. [Docker state](https://docs.openclaw.ai/install/docker-vm-runtime#what-persists-where) · [Security trust model](https://docs.openclaw.ai/gateway/security/trust-model)
4. **Kiểm tra và phục hồi.** Kiểm tra health, chat, tạo video và policy tool. Bật cảnh báo disk, container restart, lỗi provider và mức tiêu thụ. Tạo backup có verify, lưu mã hóa ngoài VM, rồi restore thử sang môi trường cô lập. Trước khi nâng cấp giữ image cũ và backup trước migration. Khi rollback, dùng bản state tương thích với image. [Security audit](https://docs.openclaw.ai/gateway/security/running-the-audit) · [Backups](https://docs.openclaw.ai/install/backups) · [Rollback](https://docs.openclaw.ai/install/updating/rollback-and-recovery)

Sau khi checkout đúng release, đặt `OPENCLAW_IMAGE` theo image đã ghim và khai báo cấu hình onboarding, chạy trên VM:

```bash
./scripts/docker/setup.sh
docker compose ps
docker compose logs --tail=100 openclaw-gateway
curl -fsS http://127.0.0.1:18789/healthz
docker compose run --rm openclaw-cli dashboard --no-open
docker compose run --rm openclaw-cli security audit --deep
```

Từ máy quản trị, mở tunnel rồi vào `http://127.0.0.1:18789/`. Lần đầu kiểm tra yêu cầu pairing và chỉ duyệt thiết bị của operator đã xác thực. `/healthz` kiểm tra tiến trình Gateway. Một lượt chat và một clip thực mới kiểm tra được thông tin xác thực và kết nối provider. [Docker VM runtime](https://docs.openclaw.ai/install/docker-vm-runtime#verify-and-administer-the-gateway) · [Dashboard](https://docs.openclaw.ai/dashboard)

```bash
ssh -N -L 18789:127.0.0.1:18789 <operator>@<vm>
```

### Mô hình Hybrid — Local LLM và Cloud API

| Nhánh | Cách thử | Điều kiện đạt |
| --- | --- | --- |
| Cloud LLM | Dùng một provider công ty cấp, chạy chat, Content Agent và một lượt gọi tool có schema. | Có bản nháp đúng schema, log ghi model và thời gian xử lý. |
| Local LLM | Đăng ký Ollama và model hỗ trợ tool calling. Dùng API native `ollama`, trỏ tới máy nội bộ hoặc tên service Docker mà Gateway truy cập được. Thử chat, một câu trả lời có cấu trúc và một tool đọc. | Ghi model/quantization, RAM/VRAM, độ trễ và tỷ lệ đúng schema. Nếu phần cứng hoặc tool calling chưa đủ, lưu lỗi và phạm vi đã thử. |
| Cloud media | Dùng Runway cho video, tách cấu hình provider tạo ảnh và TTS nếu được cấp quyền. | Ghi provider theo từng bước, file đầu ra, quota và usage nếu có. |

Đặt model rõ ràng theo agent hoặc job trong PoC để so sánh cùng một brief. Với brief chỉ được xử lý nội bộ, giữ route local và chỉ chuyển sang cloud khi đã được phép gửi dữ liệu. Kiểm tra `baseUrl` từ container Gateway vì `localhost` bên trong container chỉ trỏ về container đó. Cấu hình 2 vCPU/4 GB của Gateway là điểm bắt đầu cho điều phối và render trên cloud. Host chạy Local LLM cần sizing riêng theo model và phần cứng sẵn có. [Ollama configuration](https://docs.openclaw.ai/providers/ollama/configuration) · [Ollama troubleshooting](https://docs.openclaw.ai/providers/ollama/troubleshooting)

### Hồ sơ vận hành cần lưu

Ghi domain/TLS nếu dùng, Docker Compose của release và override nội bộ, mẫu biến môi trường với placeholder, danh sách plugin/tool bật, luồng đăng nhập, vị trí state và backup, lệnh health/status, cách xem log và quy trình restore. Kiểm tra truy cập từ máy được phép và máy ngoài vùng quản trị. Lưu credential qua hệ thống secret nội bộ và xác nhận log/bản demo chỉ chứa dữ liệu mẫu.

## 4. Luồng tạo video AI với OpenClaw

```mermaid
sequenceDiagram
    actor User as Nhân viên Marketing
    participant OC as OpenClaw Gateway và agent
    participant VP as Video provider
    User->>OC: Brief, ảnh sản phẩm nếu có, 9:16, 5 giây
    OC->>OC: Chuẩn hóa prompt và gọi video_generate
    OC->>VP: Tạo render task
    OC-->>User: Báo đang xử lý
    loop Theo dõi render
        OC->>VP: Kiểm tra tình trạng
    end
    VP-->>OC: Trả kết quả
    OC-->>User: Trả clip hoặc đường dẫn theo kênh
    User->>User: Kiểm tra sản phẩm, khung hình và duyệt bản nháp
```

- `video_generate` xuất hiện khi có video provider khả dụng. Không có file tham chiếu thì chạy text-to-video. Có ảnh thì chạy image-to-video. Có video thì chạy video-to-video khi model hỗ trợ. `action=list` trả provider và capability. `action=status` theo dõi task của session, nên cần kiểm chứng cách ánh xạ sang job Omni nếu dùng API. Trong chat, tác vụ media chạy nền và OpenClaw tiếp tục phiên khi có kết quả. [Video generation](https://docs.openclaw.ai/tools/video-generation) · [Media overview](https://docs.openclaw.ai/tools/media-overview)
- Truyền model cụ thể trong PoC để khóa provider. Khi dùng cấu hình primary và fallback, runtime có thể thử nhà cung cấp tiếp theo. Tỷ lệ, thời lượng và độ phân giải có thể được điều chỉnh theo khả năng của provider. Ghi thông số thực tế và xác nhận từ file đầu ra. Khả năng khôi phục sau restart trong lúc đang render, lấy task ID, hủy và lưu file đều là tiêu chí kiểm chứng riêng. [Video generation](https://docs.openclaw.ai/tools/video-generation)
- Với video quảng cáo sản phẩm, bắt đầu từ ảnh sản phẩm được phép sử dụng. Prompt ưu tiên một chuyển động camera đơn giản. Chèn logo, giá, CTA và phụ đề bằng hậu kỳ có thể kiểm soát. Nếu có yêu cầu clip 15–30 giây, thử tạo nhiều cảnh rồi ghép và duyệt thành phẩm ở giai đoạn sau.

### Chọn provider để thử

| Provider/model | Khi chọn |
| --- | --- |
| `runway/gen4.5` | **Baseline.** Có sẵn trong OpenClaw, hỗ trợ text và một ảnh, dùng được 9:16. Runway có API task trực tiếp để chạy đối chứng cùng model. |
| `runway/gen4_turbo` | Đối chứng giảm chi phí cho luồng từ ảnh, dùng cùng credential Runway. Đo mức giữ hình dáng và bao bì trước khi chọn. |
| `runway/veo3.1_fast` | Thử nếu brief cần audio sinh cùng video. Kiểm thử audio và đồng bộ thực tế. Với đường `google/` dùng Gemini API, cờ `audio` có thể bị bỏ qua vì API không nhận tham số đó. |
| fal + Seedance 2.0 | Đưa vào vòng sau nếu brief cần nhiều ảnh, video hoặc âm thanh tham chiếu. Xác nhận model ID, quota và giá theo endpoint. |
| ComfyUI local/cloud | Đưa vào vòng riêng nếu có yêu cầu kiểm soát workflow và dữ liệu. Đo thời gian render, mức sử dụng GPU và chi phí vận hành. |

[OpenClaw Runway provider](https://docs.openclaw.ai/providers/runway) · [Video provider notes](https://docs.openclaw.ai/tools/video-generation#provider-notes) · [Fal](https://docs.openclaw.ai/providers/fal) · [ComfyUI](https://docs.openclaw.ai/providers/comfy)

Theo bảng giá Runway, Gen-4.5 dùng 12 credits/giây và Gen-4 Turbo dùng 5 credits/giây. Clip 5 giây là 60 hoặc 25 credits tương ứng. Kế hoạch 3 brief × 2 luồng đầu vào × 2 đường gọi cùng Gen-4.5 sử dụng **720 credits cho 12 lượt render theo giá niêm yết**, nếu mỗi lượt tạo đúng một clip 5 giây. Ghi riêng chi phí render lại, LLM hội thoại, lưu trữ và VM. Số liệu thực tế lấy từ báo cáo usage. [Runway API Pricing](https://docs.dev.runwayml.com/guides/pricing/)

### Smoke test video

Cấp `RUNWAYML_API_SECRET` cho Gateway và container CLI bằng cơ chế quản lý secret của môi trường. Kiểm tra provider trước rồi gửi một lượt render có giới hạn. Lưu clip vào workspace đã mount để đọc từ host sau khi container CLI thoát. Lệnh CLI kiểm chứng đường gọi provider, còn bước Control UI kiểm chứng luồng qua Gateway và agent. [Inference CLI](https://docs.openclaw.ai/cli/infer) · [Runway provider](https://docs.openclaw.ai/providers/runway)

```bash
docker compose run --rm openclaw-cli infer video providers --json
docker compose run --rm openclaw-cli infer video generate \
  --model runway/gen4.5 --aspect-ratio 9:16 --duration 5 \
  --timeout-ms 300000 --output /home/node/.openclaw/workspace/poc-text.mp4 \
  --prompt 'Vertical studio shot of a plain stainless-steel tumbler. Slow push-in. Stable product shape. Soft neutral background. No text or logo.' \
  --json
```

Sau đó, trong Control UI, đính kèm một ảnh sản phẩm test và yêu cầu agent dùng ảnh làm khung đầu, giữ nguyên hình dáng, tạo clip dọc 5 giây. Xác nhận agent thực sự gọi tool với ảnh, báo trạng thái và trả clip phát được. Dùng `ffprobe` hoặc trình phân tích media tương đương để kiểm tra container, codec, độ phân giải, tỷ lệ và thời lượng. Sao chép file vào lưu trữ thử nghiệm để kiểm tra kết quả vẫn mở được sau khi thay container.

### Từ kịch bản đến video truyền thông hoàn chỉnh

| Bước | Thực hiện | Bằng chứng |
| --- | --- | --- |
| 1. Script và storyboard | Agent tách brief thành 2–3 cảnh, mỗi cảnh có mục tiêu, prompt, đầu vào, thời lượng và lời đọc. | Kịch bản có thứ tự cảnh và nội dung bám dữ liệu gốc. |
| 2. Text-to-image | Tạo một key visual từ prompt và kiểm tra chất lượng. Dùng ảnh sản phẩm có quyền sử dụng cho cảnh đòi hỏi đúng bao bì. | File ảnh, prompt và model. |
| 3. Text-to-video / image-to-video | Tạo clip theo từng cảnh. Lấy ít nhất một clip từ text và một clip từ ảnh. | MP4 gốc, thông số yêu cầu/thực tế và mã tác vụ nếu có. |
| 4. Voice-over và phụ đề | Tạo giọng đọc tiếng Việt qua TTS. Ưu tiên lấy timestamp từ provider nếu có hoặc căn theo audio sinh ra bằng công cụ transcribe/căn thời gian. | File giọng đọc và SRT/VTT đã kiểm tra dấu tiếng Việt, tên sản phẩm và đồng bộ. |
| 5. Assembly | Dùng worker hậu kỳ hoặc FFmpeg chạy trong môi trường riêng để nối cảnh, ghép audio, phụ đề và logo. | MP4 tổng hợp, tệp phụ đề và thông số đã dùng. |
| 6. Export | Xuất 9:16, 16:9 và 1:1 từ bản master bằng quy tắc crop/pad phù hợp. | File từng tỷ lệ, kết quả kiểm tra không mất logo, chữ hoặc phần quan trọng của sản phẩm. |

Script-to-video là quy trình ghép nhiều bước. OpenClaw điều phối phần sáng tạo và gọi provider, còn bước xuất file do worker hậu kỳ thực hiện. Nếu provider audio hoặc một công đoạn chưa đạt, demo phần chạy được và đánh dấu đúng công đoạn chưa đạt. Bài demo video hoàn chỉnh đạt khi clip ghép xem được và lời đọc, phụ đề, logo đã được kiểm tra. [Media generation](https://docs.openclaw.ai/tools/media-overview) · [Text-to-speech](https://docs.openclaw.ai/tools/tts) · [FFmpeg filters](https://ffmpeg.org/ffmpeg-filters.html)

Khi video dùng để giới thiệu một sản phẩm cụ thể, PoC dùng ảnh tham chiếu đã xác nhận cho cả hai cảnh và chỉ thay đổi độ phóng. Video Agent soạn storyboard. Worker tạo giọng đọc và phụ đề, xuất ba tỷ lệ, ghi mã SHA-256 của ảnh nguồn và lưu WordPress draft. Đây là cách dùng cho demo L-02 sau khi cảnh Wan làm biến dạng chao và chân đèn. Khi dùng cho catalog thật, người vận hành cung cấp ảnh đúng SKU đã được phép sử dụng. Luồng Wan vẫn dùng để đánh giá khả năng sinh chuyển động từ văn bản và ảnh. [Cách chạy bản giữ hình](Huong-dan-chay-va-kiem-thu-OpenClaw.md#tc-08--tạo-video-và-xuất-ba-tỷ-lệ)

## 5. AI Content Production và tích hợp DigiAIPlatform

### 5.1. Một brief, năm bản nháp

Chọn một sản phẩm mẫu và chuẩn bị dữ liệu nguồn gồm tên, thông số đã xác nhận, ưu điểm có bằng chứng, đối tượng, giọng thương hiệu, CTA, từ khóa và ảnh đã được phép dùng. Content Agent tạo năm bản nháp có cấu trúc. Review Agent đánh dấu claim thiếu căn cứ, dữ liệu bị thiếu, sai giọng hoặc sai định dạng. Người dùng xem kết quả và duyệt.

| Kênh | Bản nháp cần có |
| --- | --- |
| Facebook Fanpage | Bài giới thiệu hoặc quảng cáo, tiêu đề/hook, CTA và hashtag. |
| Website | Bài viết theo chủ đề và từ khóa, tiêu đề SEO, mô tả, bố cục heading và nội dung. |
| Zalo OA | Thông báo ngắn, thông điệp chính, CTA và link được cấp. |
| TikTok | Caption, hook, kịch bản video ngắn theo cảnh và hashtag. |
| YouTube | Tiêu đề, mô tả và kịch bản có mở đầu, nội dung chính, CTA. |

Schema mẫu dùng các trường `briefId`, `platform`, `title`, `body`, `cta`, `hashtags` hoặc `script` theo kênh. Review Agent trả `decision` và `issues[]`, trong đó mỗi issue chỉ ra bản nháp, trường và lý do. Nghiệm thu bằng một bộ đủ năm kênh, có dấu vết hai lần chạy agent và một tình huống thiếu dữ liệu khiến Review Agent yêu cầu sửa hoặc bổ sung.

### 5.2. DigiAIPlatform → NestJS → OpenClaw → bản nháp

```mermaid
sequenceDiagram
    actor U as Người dùng DigiAIPlatform
    participant B as NestJS Backend
    participant C as OpenClaw Content Agent
    participant R as Review Agent
    U->>B: Gửi brief tạo bài SEO và Fanpage
    B->>B: Xác thực, lưu jobId và đối chiếu input
    B->>C: Gọi Gateway nội bộ với brief đã xác thực
    C->>R: Gửi bản nháp và dữ liệu nguồn để kiểm tra
    R-->>C: Kết quả review và vấn đề cần sửa
    C-->>B: Trả nội dung và kết quả review
    B->>B: Validate schema và lưu draft
    U->>B: Mở bản nháp, kiểm tra và duyệt
```

NestJS cấp `jobId`, giữ bí mật Gateway ở backend và xác thực kết quả trước khi ghi. PoC có thể dùng OpenResponses API với agent test cho luồng hỏi đáp trực tiếp. Chạy ở worker nếu luồng có nhiều công đoạn hoặc thời gian biến thiên. Với webhook vào Gateway, theo dõi `runId` và xác nhận riêng đường trả kết quả. Kiểm tra trên release đã ghim rằng runtime và policy của endpoint cho phép Content Agent phối hợp Review Agent. Nếu gọi hai agent theo thứ tự từ NestJS, ghi rõ đây là điều phối ở backend và lưu bằng chứng riêng cho TC-03. [OpenResponses API](https://docs.openclaw.ai/gateway/openresponses-http-api) · [OpenClaw webhooks](https://docs.openclaw.ai/automation/cron-jobs/webhooks)

### 5.3. Các điểm tích hợp cần chứng minh

| Điểm tích hợp | Bài thử PoC | Kết quả cần lưu |
| --- | --- | --- |
| NestJS | Gửi một brief đến Gateway, nhận kết quả, validate schema và lưu bản nháp. Thử token sai và payload sai. | Request ID, Gateway run ID nếu có, draft ID và phản hồi lỗi. |
| n8n | Gọi Webhook node có xác thực với `jobId` và payload mẫu. Workflow kiểm tra dữ liệu, gọi service đích hoặc trả kết quả xác nhận. Phân biệt URL test và URL của workflow đã publish. | Workflow export đã bỏ secret, execution ID và log của từng bước. |
| WordPress/CMS | Tạo nháp bằng WordPress REST `POST /wp-json/wp/v2/posts` với `status: "draft"` bằng tài khoản test quyền tối thiểu qua HTTPS, hoặc đường lưu nháp của CMS nội bộ. Kiểm tra lại trạng thái qua API và giao diện. | Draft ID, trạng thái thực tế và ảnh màn hình. Nếu dùng CMS thay thế, ghi rõ WordPress chưa được kiểm chứng. |
| MCP | Đăng ký một MCP server nội bộ có tool đọc dữ liệu sản phẩm mẫu. Thử schema hợp lệ, request trái quyền và kiểm tra agent chỉ thấy tool đã cấp. | Tool được phát hiện, mẫu kết quả, lỗi quyền và log đã lọc. |
| DigiAIPlatform | Trả kết quả theo `jobId` và mở bản nháp được từ luồng demo. Có thể dùng API NestJS làm điểm nghiệm thu kỹ thuật khi UI chưa được nối. | ID bản nháp, bằng chứng thao tác và ghi rõ hệ thống nào đã nối thật. |

[n8n Webhook](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/) · [WordPress Posts API](https://developer.wordpress.org/rest-api/reference/posts/) · [WordPress Authentication](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/) · [Connect MCP servers](https://docs.openclaw.ai/tools/mcp)

## 6. Tạo video AI với OpenClaw kết hợp Omni

Trong repo DigiOmni.API tại commit `a28952cc`, tham chiếu `src/app.module.ts:147` cho BullMQ/Redis, `src/modules/facebook-page/processors/facebook-publish-job.processor.ts:48` và `src/modules/tiktok/processors/tiktok-publish-job.processor.ts:19` cho worker đăng bài, `src/modules/marketing-plan/marketing-plan.controller.ts:187` cho API gợi ý nội dung và `src/modules/file/file.service.ts:41` cho metadata/link file. Có thể tái dùng cách chạy job và quy trình đăng hiện tại. Cần xác nhận cơ chế storage dùng chung và quyền truy cập media khi API và worker chạy trên các máy khác nhau.

| Hướng | Thiết kế | Khi chốt |
| --- | --- | --- |
| **OpenClaw → Omni** | Agent nhận brief, gọi qua MCP Streamable HTTP hoặc tool nội bộ giới hạn theo nghiệp vụ. Bắt đầu với `create_video_draft` và `get_video_job`. Omni xác thực tài khoản dịch vụ, suy ra tenant theo quyền đã cấp và kiểm soát mọi job. | **Ưu tiên nếu cần chat.** Demo đọc status trước, sau đó mới cấp thao tác tạo bản nháp có kiểm soát. |
| **Omni → provider** | CMS tạo job, worker gọi API render, lưu `providerTaskId`, poll, tải file vào storage và đưa bản nháp vào CMS. | **Ưu tiên nếu yêu cầu chính là tạo video từ CMS.** |
| **Omni → OpenClaw** | Worker gọi một adapter hoặc `POST /tools/invoke` trên Gateway nội bộ để thử `video_generate`. Dùng session riêng cho job, giữ token ở backend, kiểm tra output và cách nhận kết quả. | Chỉ chọn làm đường render sản phẩm khi chứng minh được correlate job, phục hồi sau restart, đối soát chi phí và lấy file về storage. |

`/tools/invoke` được kiểm soát bởi quyền của Gateway. Bearer dùng chung tương ứng quyền operator của Gateway. `sessionKey` định tuyến ngữ cảnh và `idempotencyKey` tạo ID lần gọi tool ổn định. Omni vẫn phải kiểm tra quyền tenant và chống tạo job trùng ở DB. Với Runway trực tiếp, tạo qua `/v1/text_to_video` hoặc `/v1/image_to_video` và đọc kết quả qua `/v1/tasks/{id}`. URL đầu ra của Runway hết hạn trong 24–48 giờ, nên tải file vào kho của Omni trước khi công bố preview. [Tools invoke API](https://docs.openclaw.ai/gateway/tools-invoke-http-api) · [Connect MCP servers](https://docs.openclaw.ai/tools/mcp) · [Runway API](https://docs.dev.runwayml.com/api/) · [Runway output URLs](https://docs.dev.runwayml.com/assets/outputs/)

**Hợp đồng tối thiểu nếu làm MVP.** `POST /video-jobs` trả `202` và `jobId`. `GET /video-jobs/:id` trả trạng thái và preview có thời hạn khi file sẵn sàng. Job lưu tenant, người tạo, input asset, model, thông số yêu cầu và thực tế, external task ID nếu lấy được, trạng thái lỗi, chi phí và output asset.

- Trạng thái đề xuất `QUEUED → SUBMITTING → RENDERING → SAVING → READY`. Tách `SUBMISSION_UNKNOWN` cho trường hợp request có thể đã đến provider nhưng mất phản hồi. Job chỉ `READY` khi file mở được từ storage.
- Chống trùng bằng khóa duy nhất theo tenant và idempotency key. Ghi nhận job và đảm bảo enqueue có thể khôi phục qua outbox hoặc reconciliation. Khi đã có external task ID, retry poll/download trên task đó. Với `SUBMISSION_UNKNOWN`, đối soát hoặc xử lý thủ công trước khi gửi yêu cầu render mới.
- CMS áp dụng quyền duyệt và xuất bản. Chuyển asset đã duyệt sang luồng publish Facebook/TikTok đã có nếu phù hợp với quy định media của từng kênh. Test PoC dừng ở bản nháp.

### 6.1. Demo xuyên suốt khi cần chứng minh OpenClaw render và Omni nhận video

**Kịch bản demo.** Nhân viên Marketing yêu cầu trong Control UI: “Dùng ảnh bình giữ nhiệt của chiến dịch mẫu, tạo clip dọc 5 giây, camera tiến nhẹ, giữ hình dáng sản phẩm”. Agent chuẩn hóa brief và gọi `video_generate` với ảnh test. Sau khi có MP4, operator import file bằng đường được cấp quyền của Omni dev và mở bản nháp trong CMS để duyệt. Nếu Omni chưa có luồng import đủ yêu cầu, bước này là phần thử nghiệm cần làm. Bản PoC giữ lại prompt, model, MP4, mã asset và dấu vết thao tác để đối chiếu.

**Khi cần tự động hóa bước bàn giao**, chọn một cơ chế lấy artifact được hỗ trợ trên release đã ghim hoặc viết adapter nội bộ chuyên biệt. Adapter gắn kết quả với `jobId`, chuyển file vào storage của Omni và trả `assetId` sau khi xác nhận file mở được. Chỉ dùng metadata hoặc đường dẫn do runtime tin cậy trả về. Endpoint nhận media cần kiểm tra quyền trên job, kích thước, loại file và tính lặp an toàn. Đường dẫn cục bộ của Gateway không dùng được trực tiếp từ container Omni trên máy khác. Cần thử cả việc lưu file thất bại và gửi lại cùng kết quả. [OpenClaw media files](https://docs.openclaw.ai/tools/media-overview) · [Runway output URLs](https://docs.dev.runwayml.com/assets/outputs/)

### 6.2. Hướng tích hợp nếu pilot cần dùng thường xuyên

Đề xuất **OpenClaw là điểm nhận brief qua chat, Omni sở hữu job và gọi video provider**. Luồng này phù hợp khi team muốn thao tác bằng ngôn ngữ tự nhiên nhưng cần trạng thái thống nhất giữa chat và CMS.

```mermaid
sequenceDiagram
    actor M as Marketing
    participant C as OpenClaw
    participant O as Omni API và worker
    participant P as Video provider
    participant S as Storage và CMS Omni
    M->>C: Gửi brief và mã ảnh đã có trên Omni
    C->>C: Chuẩn hóa brief, gửi lại thông số để xác nhận
    M->>C: Xác nhận tạo bản nháp
    C->>O: create_video_draft với brief và assetId
    O-->>C: jobId và trạng thái QUEUED
    C-->>M: Trả mã job
    O->>P: Tạo tác vụ render
    P-->>O: Trả mã render và kết quả khi sẵn sàng
    O->>S: Lưu MP4, đăng ký asset, cập nhật bản nháp
    M->>C: Kiểm tra tiến độ
    C->>O: get_video_job theo jobId
    C-->>M: Trả link mở bản nháp trong CMS
    M->>S: Mở video và duyệt theo quyền Omni
```

- **Danh tính và quyền.** Pilot nội bộ dùng service account giới hạn vào một tenant test và các tool được cấp. Nếu mở cho nhiều tenant, liên kết người dùng chat với người dùng Omni đã xác thực trước khi cho phép ghi dữ liệu. Omni suy ra tenant, người thực hiện và quyền từ danh tính đã xác thực. Các trường do agent tạo như tenant, vai trò hoặc người duyệt chỉ là dữ liệu đầu vào và không cấp quyền.
- **Media và trạng thái.** Dùng ảnh có sẵn bằng `assetId` trong pilot. Omni cấp quyền đọc tạm thời cho provider hoặc upload qua đường provider hỗ trợ. Chat trả `jobId` và link bản nháp trong CMS. Cùng một ID dùng để đối chiếu brief, job, lượt render và video khi cần hỗ trợ.
- **Nghiệm thu phần kết hợp.** Một brief tạo được một job và một bản nháp có MP4 phát được. Gửi lại cùng yêu cầu vẫn trả cùng job theo idempotency key. Người của tenant khác đọc job bị từ chối. Khi worker hoặc Gateway khởi động lại giữa luồng, CMS vẫn phản ánh chính xác trạng thái đã ghi. Người có quyền thực hiện bước duyệt bằng danh tính Omni.

Nếu sản phẩm yêu cầu **OpenClaw trực tiếp chạy `video_generate` cho job tạo từ CMS**, dùng đường Omni → OpenClaw ở bảng trên và làm riêng bài kiểm chứng theo `jobId`. Chỉ đưa vào pilot khi tái hiện được cách nhận trạng thái, lấy artifact, phục hồi sau restart và tránh gởi thêm lượt render khi trạng thái submit chưa rõ. [OpenClaw video actions và session](https://docs.openclaw.ai/tools/video-generation#actions) · [Tools invoke API](https://docs.openclaw.ai/gateway/tools-invoke-http-api)

## 7. Kế hoạch PoC trong 03 ngày làm việc

| Ngày | Công việc | Đầu ra |
| --- | --- | --- |
| **1 · Triển khai** | Chuẩn bị Linux và Docker Compose, dựng Gateway, vào Control UI, kết nối một Cloud API, kiểm tra chat/agent, xác thực, giới hạn quyền, log, backup và restore cơ bản. Thử kết nối Ollama nếu máy và model sẵn sàng. | Endpoint nội bộ, ảnh health/Control UI, lệnh vận hành, tag và digest, cấu hình có placeholder, kết quả kết nối model. |
| **2 · Tính năng và media** | Chạy Content Agent, Review Agent, Custom Skill, tool/plugin và Multi-Agent. Thử memory, browser trên trang test, API/Webhook/MCP, tạo ảnh và hai loại video. Thử TTS nếu được cấp provider và bắt đầu ghép hai cảnh. | Log TC-01 đến TC-09, Agent/Skill mẫu, ảnh và clip render, các giới hạn thực tế theo provider. |
| **3 · Demo nghiệp vụ và tích hợp** | Chạy một brief ra năm kênh, demo video ghép, thử ba tỷ lệ export, lưu nháp qua NestJS và thử n8n, WordPress/CMS. Tổng hợp bằng chứng, mức độ ứng dụng và kiến trúc. | Demo Content, Video và API/Webhook, draft ID, ma trận kết quả, báo cáo DigiAIPlatform và đề xuất giai đoạn tiếp theo. |

**Phân công.** Tech Lead/PM điều phối và đánh giá. DevOps phụ trách server, mạng, domain/TLS và quyền truy cập. Backend phụ trách Docker, Gateway, API, webhook và nhánh lưu nháp. AI Developer phụ trách model, Agent/Skill, nội dung và media. Frontend hỗ trợ luồng demo nếu cần.

### Mẫu agent và Custom Skill

| Agent | Chỉ dẫn mẫu | Quyền đề xuất cho PoC |
| --- | --- | --- |
| `content-agent` | Chỉ lấy claim từ dữ liệu brief. Tạo năm bản nháp đúng schema và chuyển review kèm brief. Ghi `missingInfo` khi thiếu đầu vào. | Skill nội dung và tool đọc brief mẫu. |
| `review-agent` | Đối chiếu brief với mỗi bản nháp, đánh dấu sai thông tin, sai định dạng hoặc CTA thiếu. Trả `decision` và `issues[]`. | Đọc dữ liệu được giao và trả kết quả review. |
| `video-agent` | Tạo storyboard theo cảnh, yêu cầu xác nhận media trước khi render, ghi model và thông số của mỗi clip. | Tool media đã được chọn và phạm vi file test cần thiết. |

Các file chỉ dẫn có sẵn trong [workspace mẫu cho PoC](openclaw-poc/README.md), kèm brief giả lập. Đặt `campaign-content` vào workspace Content Agent, xác nhận bằng `openclaw skills check` và chạy một brief đầy đủ cùng một brief thiếu dữ liệu. [Skills](https://docs.openclaw.ai/tools/skills)

### Ma trận kiểm thử và bằng chứng

**Pass** khi đủ điều kiện và có bằng chứng. **Partial** khi chạy được một phần hoặc có giới hạn đã tái hiện. **Fail** khi đã chạy nhưng không đạt. **Chưa chạy** dùng trước khi có lần thử. Ghi ngày, môi trường, tag/digest, provider/model, thời gian, log hoặc file để mở lại cho mỗi TC.

| ID | Ưu tiên | Bài thử và điều kiện đạt | Hiện trạng |
| --- | --- | --- | --- |
| TC-01 | P0 | Chat và Agent Runtime trả đúng dữ liệu mẫu và thực thi được một tool được cấp qua Control UI. | Pass local · Control UI trả đúng đèn bàn L-02 và có trace MCP `UI-D18275F893E4`. |
| TC-02 | P0 | Custom Skill được nhận, chạy đúng format và xử lý brief thiếu bằng `missingInfo`. | Pass local · OpenClaw chạy `$campaign_content` với Qwen3 1.7B và MCP. Brief mới trả năm nháp hợp schema. Brief thiếu trả `missingInfo` và dừng tạo nháp. |
| TC-03 | P0 | Content Agent và Review Agent phối hợp một workflow, có dấu vết bàn giao và kết quả review. | Pass local · NestJS điều phối tuần tự hai agent, có hai ID thực thi và bản nháp qua review. |
| TC-04 | P0 | API/Webhook nhận request hợp lệ, từ chối token sai, có ID và bằng chứng hoàn tất. Thử thêm MCP read-only và ghi kết quả riêng. | Pass local · Tools Invoke 200/401, MCP trả catalog mẫu, webhook xác thực trả run ID và kết thúc `status=ok`. |
| TC-05 | P1 | Browser dùng profile test, mở trang mẫu nội bộ, đọc một trường hoặc thao tác form thử nghiệm và lưu ảnh làm bằng chứng. | Pass local · OpenClaw mở Chromium qua CDP, đọc trạng thái từ NestJS và xuất screenshot. |
| TC-06 | P1 | Hỏi tiếp cùng session có ngữ cảnh đúng. Thử phiên mới và restart để xác định dữ liệu nào còn trong session hoặc memory đã cấu hình. | Pass local · cùng session nhớ mã test, phiên mới không có mã, session vẫn xuất hiện sau khi restart Gateway. |
| TC-07 | P0 | Text-to-image tạo file ảnh mở được, đúng prompt và kích thước dự kiến. | Pass media local · có ảnh SD-Turbo 512×512. Native tool `image_generate` chưa chạy với provider được cấp. |
| TC-08 | P0 | Tạo clip từ text và ảnh, file phát được. Ghép thử script-to-video và ghi riêng kết quả subtitle, assembly và export cho từng tỷ lệ. | Pass pipeline local · Hai job sinh video mới từ một request, mỗi job có ba tỷ lệ và draft WordPress. Tiêu chí chất lượng hình cho đèn bàn còn thiếu. |
| TC-09 | P1 | TTS tiếng Việt sinh file nghe được và phát âm được thông tin quan trọng. Kiểm tra độ khớp lời đọc với phụ đề. | Pass local · Whisper large-v3-turbo xác nhận cụm bắt buộc trên track tiếng Việt của MP4 cuối. Sai lệch timing lớn nhất 209 ms. Ba tỷ lệ dùng cùng track AAC. |
| TC-10 | P0 | Một brief sinh đủ năm bản nháp, qua review và đáp ứng trường bắt buộc của từng kênh. | Pass phạm vi demo local · hai brief qua review, mỗi brief đủ năm bản nháp đúng schema. Brief trống dữ kiện trả `NEEDS_INPUT`. Caption và template là chế độ local đã chạy. |
| TC-11 | P0 | n8n nhận webhook có xác thực, chạy workflow và trả kết quả có cùng `jobId`. | Pass local · cùng ID job NestJS, HTTP 200 hợp lệ và HTTP 403 thiếu token. |
| TC-12 | P0 | NestJS gọi Gateway, validate kết quả và lưu draft truy xuất được. | Pass local · có hai run ID, kiểm tra cùng khóa trùng và xung đột. Đọc lại sau restart. Worker thử bị dừng lúc xử lý, báo `INTERRUPTED` và retry thành công. |
| TC-13 | P0 | WordPress hoặc CMS test tạo và đọc được bản nháp, lưu ID và bằng chứng trạng thái. | Pass local · hai draft Website, hai draft video có MP4 phát qua WordPress. Thử lỗi CMS trên fixture rồi retry, giữ ba bản xuất đã tạo. |
| TC-14 | P0 | Auth Gateway, quyền tool, kênh nội bộ, người duyệt và quyền truy cập job được kiểm tra ở cả đường hợp lệ và bị từ chối. | Pass local · ba token tách quyền. CDP chỉ nghe loopback nội bộ Gateway. Audit sâu và probe đạt, có 0 critical và 0 warning. |

Kết quả ma trận chức năng local là **14/14 Pass** qua các lượt thử đã lưu. Demo giới thiệu sản phẩm dùng bản giữ ảnh tham chiếu và có bằng chứng kiểm tra hình, tiếng, phụ đề theo từng bản xuất. [Bằng chứng nghiệm thu local](deploy/acceptance-local.md)

Điều kiện nghiệm thu deployment, Cloud Model, Gateway, Agent, log, backup và Security được đối chiếu với kết quả ngày 1. Kiểm tra Local LLM theo khả năng hạ tầng. Với media, lưu file thực tế hoặc ghi rõ giới hạn đã xác định. So sánh chất lượng và thao tác tay trên cùng brief. Đối chứng 12 lượt Gen-4.5 ở mục 4 là vòng mở rộng khi đủ ngân sách và thời gian.

### Bàn giao và lựa chọn sau PoC

| Nhóm | Hạng mục bàn giao |
| --- | --- |
| Vận hành | (1) OpenClaw chạy trên Server công ty, (2) Docker Compose và cấu hình đã lọc secret, (3) hướng dẫn cài đặt/vận hành, (4) hướng dẫn cấu hình provider Local/Cloud. |
| Kiểm thử | (5) Danh sách tính năng đã chạy, (6) ma trận Pass/Fail/Partial có bằng chứng, (7) Agent và Custom Skill mẫu. |
| Demo | (8) AI Content Production, (9) AI Video Production, (10) API/Webhook với NestJS hoặc n8n. |
| Quyết định | (11) Báo cáo khả năng ứng dụng vào DigiAIPlatform, (12) kiến trúc đề xuất và danh sách tính năng nên phát triển tiếp. |

Sau PoC, dùng bằng chứng để trả lời OpenClaw làm được những gì trên bản host đã chọn, tự động hóa content và video tới bước nào, và những phần nào đáng tích hợp vào DigiAIPlatform. **AI Content Studio** là ứng viên đầu nếu luồng nhiều bản nháp và review đạt. **AI Video Studio** phụ thuộc vào kết quả tạo cảnh, hậu kỳ và chi phí trên mỗi clip đạt. **AI Marketing Planner** và **AI Marketing Automation** được đánh giá tiếp khi đã làm rõ nguồn dữ liệu, quyền duyệt và quy trình xuất bản.

### Phạm vi đã xác minh

Đã đối chiếu yêu cầu R&D, nguồn chính thức và checkout backend Omni tại `a28952cc`. PoC chạy trên Docker Desktop (Linux container) và các công cụ media trên host Windows. Xem [hướng dẫn triển khai](deploy/README.md), [smoke test Gateway](deploy/local-smoke.md) và [bằng chứng nghiệm thu PoC](deploy/acceptance-local.md). Linux Server công ty, Cloud API và các endpoint DigiAIPlatform/Omni thật được đánh giá khi có môi trường tương ứng.
