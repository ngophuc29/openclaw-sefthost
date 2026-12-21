import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadProductCatalog, lookupProduct, resolveBrief } from './content-brief.mjs';

test('load a local catalog while keeping approved facts and rejecting duplicates atomically', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openclaw-catalog-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'catalog.json');
  const record = {
    productId: 'DT-UNIT-01',
    product: { name: 'Dịch vụ mẫu', fact: 'Hỗ trợ qua email' },
    ctaUrl: 'https://example.com/approved',
  };
  await writeFile(file, '\uFEFF' + JSON.stringify([record]));
  assert.equal(await loadProductCatalog(file), 1);
  assert.equal(lookupProduct(record.productId).fact, record.product.fact);
  const resolved = resolveBrief({
    productId: record.productId,
    product: { fact: 'Hỗ trợ 24/7', audience: 'Doanh nghiệp' },
    ctaUrl: 'https://example.com/other',
  });
  assert.equal(resolved.product.fact, record.product.fact);
  assert.equal(resolved.product.audience, 'Doanh nghiệp');
  assert.equal(resolved.ctaUrl, record.ctaUrl);
  assert.equal(lookupProduct('POC-KE-03').id, 'POC-KE-03');

  await writeFile(file, JSON.stringify([{ ...record, productId: 'DT-UNIT-02' }, record]));
  await assert.rejects(loadProductCatalog(file), /duplicated or reserved/);
  assert.equal(lookupProduct('DT-UNIT-02'), undefined);
});
