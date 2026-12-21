---
name: campaign-content
description: Create five platform-specific drafts from one approved product brief.
---

# Tạo nội dung từ một brief sản phẩm

Với câu tự nhiên hoặc khi người dùng gọi $campaign_content, gọi digitech__campaign_content. Nếu đã có mã catalog, chỉ truyền mã trong trường command, ví dụ {"command":"POC-KE-03"}. Nếu người dùng cung cấp brief đầy đủ, truyền JSON brief dưới dạng chuỗi trong command. Khi có requestTag, truyền nguyên giá trị đó. Trả briefId, drafts và missingInfo từ kết quả tool.

1. Đọc brief, liệt kê các dữ kiện thiếu trong `missingInfo`. Dừng trước khi viết nếu thiếu dữ kiện bắt buộc.
2. Chỉ dùng thông số, thông tin sản phẩm và link được cung cấp. Nếu CTA cần link mà brief chưa có link, giữ CTA bằng văn bản và báo thiếu link.
3. Tạo bản nháp Facebook Fanpage có nội dung bài đăng, CTA và hashtag. Tạo bản nháp Website có tiêu đề, mô tả SEO, heading và nội dung. Tạo thông báo ngắn cho Zalo OA. Tạo caption và kịch bản theo cảnh cho TikTok. Tạo tiêu đề, mô tả và kịch bản cho YouTube.
4. Mỗi bản nháp có `platform`, `title` và `body`. Facebook thêm `cta` và `hashtags`, Website thêm `metaDescription` và `outline`, Zalo thêm `cta`, TikTok thêm `caption`, `hook`, `script`, YouTube thêm `description` và `script`. Khi có tool `return_content_drafts`, dùng tool để trả `drafts` theo schema của backend. Trong chat, trả JSON có `briefId`, `drafts` và `missingInfo`.
5. Chuyển brief và bản nháp sang bước review khi workflow yêu cầu.
