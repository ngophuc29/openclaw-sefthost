# BRD — Nghiên cứu OpenClaw self-host và quy trình tạo video AI

| Thông tin | Giá trị |
| --- | --- |
| Mã yêu cầu | `[DEV] v1.1.50` |
| Đơn vị triển khai | DigiTech Solutions |
| Tính chất | Nghiên cứu và thử nghiệm khả thi (Proof of Concept) |
| Khung thời gian theo đề bài | 03 ngày làm việc |
| Phạm vi môi trường | Dựng và kiểm chứng local trước. Mục tiêu bàn giao theo đề bài là OpenClaw self-host trên Linux Server công ty bằng Docker Compose. |
| Mục đích tài liệu | Ghi lại cách hiểu yêu cầu, phạm vi, việc cần chuẩn bị và tiêu chí nghiệm thu tại thời điểm lập kế hoạch. |

## 1. Bối cảnh và quyết định cần đưa ra

DigiTech Solutions cần xác định OpenClaw có thể nhận yêu cầu bằng ngôn ngữ tự nhiên, điều phối các trợ lý AI và kết nối các công cụ có sẵn để tạo nội dung truyền thông đến mức nào. Kết quả thử nghiệm sẽ giúp quyết định tính năng nào nên đưa vào DigiAIPlatform, hệ thống nào chịu trách nhiệm xử lý và lưu kết quả, và công đoạn nào cần người kiểm tra.

Trong tài liệu này, **self-host** nghĩa là tự vận hành OpenClaw trên máy do công ty quản lý. **Gateway** là dịch vụ tiếp nhận và định tuyến yêu cầu, **Control UI** là giao diện dùng để chat và quan sát hoạt động, **Agent** là trợ lý AI được giao vai trò riêng, còn **Skill** mô tả cách Agent thực hiện một nghiệp vụ.

PoC cần trả lời ba câu hỏi.

1. OpenClaw cung cấp những tính năng nào, và tính năng nào chạy được trong cấu hình thử nghiệm?
2. Từ một brief sản phẩm, có thể tự động tạo những nội dung và thành phần video nào, với chất lượng và mức can thiệp thủ công ra sao?
3. DigiAIPlatform/Omni nên kết nối với OpenClaw ở bước nào, và cần giữ quyền sở hữu dữ liệu, trạng thái xử lý và phê duyệt ở đâu?

## 2. Người dùng và trách nhiệm

| Vai trò | Nhu cầu hoặc trách nhiệm |
| --- | --- |
| Người làm nội dung | Gửi brief bằng ngôn ngữ tự nhiên, biết dữ kiện nào còn thiếu, nhận bản nháp theo kênh và xem trước video. |
| Người duyệt | Kiểm tra thông tin sản phẩm, chất lượng đầu ra và quyết định nội dung đủ điều kiện sử dụng. |
| Kỹ thuật Backend và AI | Dựng PoC, cấu hình Agent và model, nối API, kiểm thử luồng và thu bằng chứng. |
| Vận hành hạ tầng | Chuẩn bị máy chủ, mạng, quyền truy cập, cấu hình vận hành và quy trình sao lưu. |
| Nhóm sản phẩm DigiAIPlatform/Omni | Xác nhận nghiệp vụ, đánh giá phương án tích hợp và quyết định phạm vi pilot. |

## 3. Phạm vi và kết quả mong đợi

| Mã | Nhóm yêu cầu | Việc cần làm và điều kiện chấp nhận |
| --- | --- | --- |
| BR-01 | Self-host và vận hành | Dựng Gateway và Control UI bằng Docker Compose. Cấu hình ít nhất một model chạy được, xác thực truy cập, ghi log và sao lưu cấu hình/dữ liệu cần thiết. Kiểm tra có thể vào UI, chat với Agent và tra trạng thái dịch vụ. Môi trường công ty dùng Linux Server, có domain và TLS nếu cách truy cập yêu cầu. |
| BR-02 | Tính năng OpenClaw | Khảo sát cơ chế hoạt động và thử Agent Runtime, nhiều Agent, phối hợp Agent, Custom Skill, Tools, Plugins, Memory/Context, Browser Automation, API, webhook và MCP. Ghi rõ cấu hình, tính năng chạy được, phụ thuộc provider và giới hạn. |
| BR-03 | AI Content | Từ một brief tạo Facebook Fanpage với CTA và hashtag, Website có tiêu đề, mô tả SEO, đề mục và nội dung, Zalo OA có nội dung ngắn, TikTok có caption và kịch bản, YouTube có tiêu đề, mô tả và kịch bản. Kiểm tra dữ kiện trước khi lưu nháp. Brief thiếu thông tin phải trả danh sách cần bổ sung. |
| BR-04 | AI Media và Video | Thử tạo ảnh từ mô tả, video từ văn bản và video từ ảnh. Chạy luồng từ brief qua kịch bản, phân cảnh, hình/clip, giọng đọc, phụ đề, ghép logo và xuất 9:16, 16:9, 1:1. Đối chiếu hình sản phẩm, lời đọc và phụ đề trên file cuối. Nếu một khả năng phụ thuộc provider, ghi rõ giới hạn và bằng chứng đã thử. |
| BR-05 | Tích hợp và duyệt | Thử luồng NestJS gọi Gateway, OpenClaw phối hợp tạo và rà soát nội dung, n8n nhận webhook, WordPress/CMS lưu bản nháp. Kết quả có mã tra cứu để đối chiếu giữa các hệ thống. Người có quyền duyệt thực hiện bước phê duyệt. |
| BR-06 | Đánh giá DigiAIPlatform/Omni | Phân tích cách gửi brief từ hệ thống hiện có, nhận kết quả, lưu nháp và xem preview. Đề xuất hệ thống quản lý job, file và quyền duyệt. So sánh tích hợp nội bộ với PoC dùng NestJS, n8n và CMS thử nghiệm. |

Phạm vi ba ngày tập trung vào nghiên cứu, chứng minh khả thi và bàn giao demo. Các hạng mục ngoài phạm vi gồm AI Studio hoàn chỉnh, quản lý chiến dịch và lịch đăng, multi-tenant, xuất bản lên toàn bộ mạng xã hội, fine-tuning, tối ưu hiệu suất production và thương mại hóa.

## 4. Ba luồng cần phân tích trước khi triển khai

| Luồng | Đầu vào | Xử lý dự kiến | Kết quả và ngoại lệ |
| --- | --- | --- | --- |
| Một brief, năm kênh | Tên/mã sản phẩm, dữ kiện xác thực, đối tượng, giọng thương hiệu, CTA, từ khóa | Content Agent tạo theo từng kênh. Review Agent đối chiếu thông tin và cấu trúc đầu ra. | Trả năm bản nháp để duyệt. Nếu thiếu dữ kiện bắt buộc, hỏi bổ sung trước khi tạo. |
| Tạo video sản phẩm | Brief, thông số đã xác nhận, ảnh đã được phép dùng nếu cần giữ đúng hình, mục tiêu video | Lập storyboard, chọn cách tạo cảnh, tạo lời đọc và phụ đề, ghép và xuất ba tỷ lệ. | Có MP4 xem trước và bằng chứng nguồn. Nếu model làm biến dạng sản phẩm, thử phương án giữ ảnh tham chiếu cho bản giới thiệu catalog. Ghi riêng kết quả thử video sinh từ văn bản và ảnh. |
| Gửi yêu cầu từ DigiAIPlatform/Omni | Brief, danh tính có quyền và mã theo dõi | NestJS chuyển brief sang OpenClaw, nhận kết quả sau review, lưu nháp và gửi sự kiện qua n8n khi cần. Người dùng mở nháp để duyệt. | Cùng một mã dùng để tra trạng thái và đối chiếu kết quả. Luồng cần xác định cách xử lý yêu cầu gửi lặp và lỗi tạm thời khi lưu CMS. |

## 5. Việc cần làm trước khi bắt tay triển khai

| Thứ tự | Việc cần chốt hoặc kiểm tra | Đầu ra của bước phân tích |
| --- | --- | --- |
| 1 | Đọc đề bài và xác nhận phạm vi PoC | Chốt ba luồng demo, trách nhiệm từng bên, mục P0/P1 và các phần để giai đoạn sau. |
| 2 | Kiểm tra môi trường chạy | Xác định máy local có Docker, dung lượng và tài nguyên cho model. Xác định thông tin Linux Server, quyền triển khai, mạng nội bộ và nhu cầu domain/TLS. |
| 3 | Xác định provider và chi phí thử | Chọn tối thiểu một model để chạy luồng cơ bản. Xác nhận model media hỗ trợ ảnh, video và tiếng Việt, cùng yêu cầu bộ nhớ, quota và chi phí. Định hướng hybrid gồm Local LLM và Cloud API khi có quyền. |
| 4 | Chuẩn bị dữ liệu và kỳ vọng | Chuẩn bị hai brief hợp lệ, một brief thiếu, thông số đã xác nhận, ảnh mẫu được phép dùng và kết quả mong đợi để đối chiếu. |
| 5 | Xác định ranh giới tích hợp | Chốt đầu vào, định dạng trả kết quả, endpoint local, mã theo dõi, quyền tạo/đọc/duyệt và cách xử lý lỗi. Kiểm tra endpoint và tenant test trước khi nối DigiAIPlatform/Omni thật. |
| 6 | Viết kịch bản nghiệm thu trước khi làm | Định nghĩa ca thành công và lỗi, mẫu ghi kết quả, vị trí lưu log/file và người xác nhận chất lượng. Các thao tác qua chat cần có câu prompt mẫu và lệnh CLI tương ứng tại bước được hỗ trợ. |

**Điều kiện để bắt đầu.** Có máy local, dữ liệu giả lập và model chạy được thì có thể tiến hành PoC cục bộ. Nghiệm thu Linux Server cần máy và quyền triển khai. Thử Cloud API cần credential và quota. Thử DigiAIPlatform/Omni thật cần endpoint, danh tính và phạm vi dữ liệu test được cấp. Kết quả local được ghi theo môi trường chạy để đối chiếu khi chuyển sang môi trường công ty.

## 6. Tiêu chí nghiệm thu dự kiến

Mỗi ca lưu môi trường, cấu hình/model, đầu vào thử nghiệm, kết quả thực tế và bằng chứng như run ID, log, ảnh chụp, MP4 hoặc mã bản nháp. Dùng `Pass`, `Fail` hoặc `Partial` theo mức đáp ứng. Với ca chưa thể chạy vì thiếu điều kiện, ghi rõ `Blocked` và điều kiện cần có.

| Ca | Ưu tiên | Dấu hiệu đạt |
| --- | --- | --- |
| TC-01 · Chat và Agent Runtime | P0 | Control UI phản hồi đúng dữ kiện mẫu và có bằng chứng Agent thực thi công cụ. |
| TC-02 · Custom Skill | P0 | Skill tạo đúng cấu trúc từ brief hợp lệ và trả `missingInfo` khi thiếu dữ kiện. |
| TC-03 · Multi-Agent | P0 | Có dấu vết bàn giao giữa Agent tạo nội dung và Agent rà soát. |
| TC-04 · API, webhook và MCP | P0 | Yêu cầu hợp lệ trả kết quả hoặc mã thực thi. Request thiếu quyền bị từ chối. |
| TC-05 · Browser Automation | P1 | Agent đọc đúng thông tin trên trang thử nghiệm và lưu bằng chứng. |
| TC-06 · Memory/Context | P1 | Cùng phiên nhớ đúng dữ kiện. Kiểm tra phạm vi phiên mới và hành vi sau khởi động lại. |
| TC-07 · Image Generation | P0 | Ảnh sinh mới mở được, đúng nội dung và thông số yêu cầu. |
| TC-08 · Video Generation | P0 | Có kết quả thử từ text và ảnh, file phát được, đủ tỷ lệ trong luồng hoàn chỉnh hoặc bằng chứng nêu rõ giới hạn. |
| TC-09 · Voice-over và phụ đề | P1 | Track tiếng Việt nghe được, nội dung chính đúng và phụ đề khớp thời điểm lời đọc. |
| TC-10 · Nội dung đa kênh | P0 | Đủ năm bản nháp đúng cấu trúc, có bước rà soát và có ca brief thiếu. |
| TC-11 · n8n | P0 | Workflow xử lý webhook đã xác thực và trả mã trùng với job nguồn. |
| TC-12 · NestJS | P0 | Gọi Gateway, kiểm tra và truy xuất được kết quả. Thử gửi lặp và khôi phục trạng thái. |
| TC-13 · WordPress/CMS | P0 | Có ID bản nháp, đọc lại được trạng thái và mở được preview video. |
| TC-14 · Bảo mật và phân quyền | P0 | Xác thực Gateway và API, phân quyền tạo/đọc/duyệt, kiểm tra cả ca bị từ chối. |

## 7. Kế hoạch ba ngày dự kiến

| Ngày | Trọng tâm | Mốc kiểm tra |
| --- | --- | --- |
| 1 | Chuẩn bị môi trường và dựng self-host. Cấu hình Gateway, UI, model, xác thực, log và sao lưu. | Truy cập được UI, model trả lời, Agent chạy tác vụ đơn giản. Ghi các phụ thuộc hạ tầng đang chờ. |
| 2 | Kiểm thử tính năng OpenClaw. Tạo Agent, Skill và dữ liệu thử. Bắt đầu chạy luồng nội dung và media để phát hiện sớm giới hạn provider. | Có kết quả từng tính năng và ít nhất một đầu ra nội dung, ảnh hoặc cảnh video để kiểm tra. |
| 3 | Khép luồng nội dung, video, NestJS/n8n/CMS. Rà chất lượng và phân quyền, đối chiếu tích hợp với DigiAIPlatform/Omni. | Chạy demo, ghi bằng chứng theo test case và trình bày đề xuất tích hợp, việc còn phụ thuộc môi trường. |

## 8. Đầu ra bàn giao

1. OpenClaw self-host hoạt động trên Linux Server công ty theo mục tiêu đề bài.
2. Docker Compose và bộ file cấu hình triển khai.
3. Hướng dẫn cài đặt, kiểm thử và vận hành cơ bản.
4. Hướng dẫn cấu hình AI Model Provider local và cloud.
5. Danh sách tính năng OpenClaw đã kiểm thử.
6. Ma trận kết quả test case và bằng chứng tương ứng.
7. Agent và Custom Skill mẫu.
8. Demo AI Content Production đa kênh.
9. Demo AI Video Production.
10. Demo tích hợp API và webhook.
11. Báo cáo đánh giá khả năng ứng dụng vào DigiAIPlatform/Omni.
12. Đề xuất kiến trúc và lộ trình thử nghiệm cho AI Content Studio, AI Video Studio, AI Marketing Planner và AI Marketing Automation.

Tài liệu đối chiếu sau triển khai gồm [báo cáo nghiên cứu](research-openclaw-ai-video-v1.1.50.md), [hướng dẫn tự chạy thử](Huong-dan-chay-va-kiem-thu-OpenClaw.md) và [biên bản nghiệm thu local](deploy/acceptance-local.md).
