import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { replyToCatalogPrompt } from './catalog-chat.mjs';
import { loadProductCatalog } from './content-brief.mjs';

test('catalog replies match plain Vietnamese requests and ask when a product is ambiguous', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'openclaw-catalog-chat-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'test.json');
  const product = {
    name: 'DigiZaloAI Content', fact: 'Hỗ trợ tạo và biên tập nội dung trên Zalo',
    audience: 'doanh nghiệp truyền thông trên Zalo', brandVoice: 'chuyên nghiệp',
    cta: 'Xem thông tin chi tiết', keyword: 'DigiZaloAI Content',
  };
  await writeFile(path, JSON.stringify([
    { productId: 'CATALOG-ZALO', product },
    { productId: 'CATALOG-TRAINING-A', product: { name: 'Khóa học AI quản trị' } },
    { productId: 'CATALOG-TRAINING-B', product: { name: 'Khóa học AI quản trị' } },
  ]));
  await loadProductCatalog(path);

  assert.match(replyToCatalogPrompt('Bên mình có giải pháp nào giúp viết nội dung trên Zalo không?'), /DigiZaloAI Content.*Hỗ trợ tạo/s);
  assert.match(replyToCatalogPrompt('DigiZaloAI Content'), /DigiZaloAI Content/);
  assert.match(replyToCatalogPrompt('DigiZaloAI làm được gì?'), /DigiZaloAI Content/);
  const facebook = replyToCatalogPrompt('Soạn bài Facebook giới thiệu giải pháp viết nội dung trên Zalo.');
  assert.match(facebook, /### Facebook.*Xem thông tin chi tiết/s);
  assert.doesNotMatch(facebook, /### Website/);
  const five = replyToCatalogPrompt('Viết 5 bản nháp giới thiệu giải pháp tạo nội dung trên Zalo.');
  assert.equal(five.match(/^### /gm).length, 5);
  assert.match(replyToCatalogPrompt('Viết 5 bản nháp giới thiệu giải pháp tạo nội dung trên Zalo dành cho chủ cửa hàng.'), /Dành cho chủ cửa hàng/);
  assert.match(replyToCatalogPrompt('Khóa học AI quản trị có thông tin gì?'), /nhiều bản ghi cùng tên/);
  assert.match(replyToCatalogPrompt('Bên mình có dịch vụ sửa máy bay không?'), /chưa tìm được mục phù hợp/);
  assert.equal(replyToCatalogPrompt('Xin chào'), undefined);
});
