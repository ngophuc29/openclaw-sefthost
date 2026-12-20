---
name: campaign-content
description: Create five platform-specific drafts from one approved product brief.
---

# Tạo nội dung từ một brief sản phẩm

1. Đọc brief, giữ `briefId` và liệt kê các dữ kiện thiếu trong `missingInfo`.
2. Chỉ dùng thông số, thông tin sản phẩm và link được cung cấp. Nếu CTA cần link mà brief chưa có link, giữ CTA bằng văn bản và báo thiếu link.
3. Tạo bản nháp Facebook Fanpage có nội dung bài đăng, CTA và hashtag. Tạo bản nháp Website có tiêu đề, mô tả SEO, heading và nội dung. Tạo thông báo ngắn cho Zalo OA. Tạo caption và kịch bản theo cảnh cho TikTok. Tạo tiêu đề, mô tả và kịch bản cho YouTube.
4. Trả JSON có `briefId`, `drafts` và `missingInfo`. Mỗi bản nháp có `platform` và `body`, cùng các trường phù hợp như `title`, `seoDescription`, `cta`, `hashtags` hoặc `script`.
5. Chuyển brief và bản nháp sang bước review khi workflow yêu cầu.
