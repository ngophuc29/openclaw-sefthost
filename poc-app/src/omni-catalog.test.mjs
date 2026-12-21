import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { lookupProduct, resolveBrief } from './content-brief.mjs';
import { createOmniCatalog } from './omni-catalog.mjs';

test('Omni sync reads every page, reopens the snapshot, and preserves it on a failed refresh', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'openclaw-omni-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'snapshot');
  const rows = Array.from({ length: 101 }, (_, index) => ({
    id: `43dabf10-e165-470d-9252-${String(index).padStart(12, '0')}`,
    name: `Dịch vụ ${index}`, description: '<p>Tạo nội dung &amp; chăm sóc khách hàng.</p>',
    isDelete: false, agencyPublished: true,
  }));
  let broken = false;
  const request = async (url, options) => {
    assert.equal(options.headers['company-name'], 'info');
    const body = JSON.parse(options.body);
    if (url.endsWith('/auth/login')) return Response.json({ accessToken: 'test-jwt' });
    assert.equal(url, 'https://omni-api.vndigitech.com/service-item/list');
    assert.equal(options.headers.authorization, 'Bearer test-jwt');
    assert.equal(body.agencyPublished, true);
    if (broken && body.page === 2) return Response.json({}, { status: 503 });
    return Response.json({ success: true, data: {
      data: rows.slice((body.page - 1) * 100, body.page * 100),
      meta: { page: body.page, pageSize: 100, itemCount: 101, pageCount: 2, hasNextPage: body.page === 1 },
    } });
  };
  const catalog = await createOmniCatalog(path, { request });
  const input = { email: 'test@example.com', password: 'test-password', agencyOnly: true };
  assert.equal((await catalog.sync(input)).count, 101);
  assert.equal(lookupProduct(rows[100].id).fact, 'Tạo nội dung & chăm sóc khách hàng.');
  assert.deepEqual(resolveBrief({ productId: rows[100].id }).missingInfo, ['audience']);
  const saved = await readFile(path, 'utf8');
  assert.doesNotMatch(saved, /test-password|test-jwt|test@example.com/);
  broken = true;
  await assert.rejects(catalog.sync(input), /HTTP 503/);
  assert.equal(await readFile(path, 'utf8'), saved);
  assert.equal((await createOmniCatalog(path, { request })).status().count, 101);
});
