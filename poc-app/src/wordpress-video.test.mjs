import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { formatDrafts } from './content-brief.mjs';
import { saveContentDraft } from './wordpress-video.mjs';

test('Website draft preserves headings, escaped excerpt, and draft ID on retry', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'openclaw-wordpress-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const credentialsPath = join(dir, 'writer.json');
  await writeFile(credentialsPath, JSON.stringify({ username: 'test-writer', applicationPassword: 'test-password' }));

  let saved;
  let postCount = 0;
  t.mock.method(globalThis, 'fetch', async (endpoint, request) => {
    assert.equal(endpoint.searchParams.get('rest_route'), '/wp/v2/posts');
    if (request.method === 'POST') {
      postCount++;
      saved = JSON.parse(request.body);
      return Response.json({ id: 7, status: saved.status });
    }
    return Response.json(saved && endpoint.searchParams.has('search')
      ? [{ id: 7, title: { raw: saved.title }, status: saved.status }]
      : []);
  });

  const content = formatDrafts('Đèn trắng <5 W>', {
    product: {
      name: 'Đèn bàn', keyword: 'đèn để bàn', cta: 'Xem thông tin',
      fact: 'Công suất 5 W', audience: 'người làm việc tại nhà',
    },
  });
  const input = { cmsUrl: 'http://127.0.0.1', credentialsPath, job: { id: 'example', content } };
  assert.deepEqual(await saveContentDraft(input), { draftId: 7, status: 'draft' });
  assert.equal(saved.excerpt, 'Đèn trắng &lt;5 W&gt;');
  assert.deepEqual([...saved.content.matchAll(/<h2>(.*?)<\/h2>/g)].map(([, heading]) => heading), [
    'Giới thiệu sản phẩm', 'Thông số đã xác nhận', 'Đối tượng sử dụng',
  ]);
  assert.match(saved.content, /<p>Dành cho người làm việc tại nhà\.<\/p>/);
  assert.deepEqual(await saveContentDraft(input), { draftId: 7, status: 'draft' });
  assert.equal(postCount, 1);
});
