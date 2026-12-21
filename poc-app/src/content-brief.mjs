import { readFile } from 'node:fs/promises';
import { z } from 'zod';

export const channels = ['Facebook', 'Website', 'Zalo', 'TikTok', 'YouTube'];
const catalog = new Map([
  ['POC-BINH-01', {
    id: 'POC-BINH-01', name: 'Bình giữ nhiệt S-01',
    capacity: '500 ml', color: 'bạc', audience: 'nhân viên văn phòng',
    fact: 'dung tích 500 ml, màu bạc', cta: 'Xem thông tin sản phẩm',
    brandVoice: 'Gọn, rõ, trung tính', keyword: 'bình giữ nhiệt 500 ml',
  }],
  ['POC-DEN-02', {
    id: 'POC-DEN-02', name: 'Đèn bàn L-02',
    power: '5 W', color: 'trắng', audience: 'người làm việc tại nhà',
    fact: 'công suất 5 W, màu trắng', cta: 'Xem thông tin đèn bàn',
    brandVoice: 'Gọn, rõ, trung tính', keyword: 'đèn bàn 5 W',
  }],
  ['POC-KE-03', {
    id: 'POC-KE-03', name: 'Kệ gỗ M-03', color: 'nâu', audience: 'người làm việc tại nhà',
    fact: 'rộng 40 cm, màu nâu', cta: 'Xem thông tin kệ',
    brandVoice: 'Gọn và rõ', keyword: 'kệ gỗ 40 cm',
  }],
]);
const importedCatalog = new Map();
const fields = ['name', 'fact', 'audience', 'cta', 'brandVoice', 'keyword'];
const optionalText = (max = 150) => z.string().trim().min(1).max(max).optional();
export const briefSchema = z.object({
  productId: z.string().trim().regex(/^[A-Za-z0-9_-]{1,60}$/),
  product: z.object({
    ...Object.fromEntries(fields.map((field) => [field, optionalText()])),
    name: optionalText(90), keyword: optionalText(70),
  }).strict().optional(),
  ctaUrl: z.string().url().startsWith('https://').max(500).optional(),
}).strict();

export function prepareProductCatalog(input, { replace = false } = {}) {
  const records = z.array(briefSchema.extend({
    product: briefSchema.shape.product.unwrap().required({ name: true }),
  })).parse(input);
  const additions = new Map();
  for (const { productId, product, ctaUrl } of records) {
    if (catalog.has(productId) || (!replace && importedCatalog.has(productId)) || additions.has(productId) || productId === 'POC-INCOMPLETE') {
      throw new Error(`Catalog code is duplicated or reserved: ${productId}`);
    }
    additions.set(productId, { ...product, id: productId, ...(ctaUrl && { ctaUrl }) });
  }
  return () => {
    if (replace) importedCatalog.clear();
    for (const [id, product] of additions) importedCatalog.set(id, product);
    return additions.size;
  };
}

export async function loadProductCatalog(path) {
  const records = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
  if (!Array.isArray(records) || !records.length) throw new Error('The catalog file must contain at least one product');
  return prepareProductCatalog(records)();
}

export function lookupProduct(productId) {
  return importedCatalog.get(productId) ?? catalog.get(productId);
}

export function listCatalogProducts() {
  return [...importedCatalog.values(), ...catalog.values()];
}

export function resolveBrief(brief) {
  const imported = importedCatalog.get(brief.productId);
  const product = imported
    ? { ...brief.product, ...imported }
    : { ...catalog.get(brief.productId), ...brief.product, id: brief.productId };
  return {
    product,
    missingInfo: fields.filter((field) => !product[field]),
    ctaUrl: imported?.ctaUrl ?? brief.ctaUrl,
  };
}

const text = z.string().min(1).max(1500);
const common = { title: z.string().min(1).max(180), body: text };
export const outputSchema = z.object({
  drafts: z.array(z.discriminatedUnion('platform', [
    z.object({ ...common, platform: z.literal('Facebook'), cta: text, hashtags: z.array(text).min(1) }),
    z.object({ ...common, platform: z.literal('Website'), metaDescription: text, outline: z.array(text).min(2) }),
    z.object({ ...common, platform: z.literal('Zalo'), cta: text }),
    z.object({ ...common, platform: z.literal('TikTok'), caption: text, hook: text, script: text }),
    z.object({ ...common, platform: z.literal('YouTube'), description: text, script: text }),
  ])).length(5).refine((items) => new Set(items.map(({ platform }) => platform)).size === channels.length),
});

export function formatDrafts(caption, { product, ctaUrl }) {
  const { name, keyword, cta: ctaText } = product;
  const cta = ctaUrl ? `${ctaText} · ${ctaUrl}` : ctaText;
  const headline = `Thông tin về ${name}`;
  const outline = ['Giới thiệu sản phẩm', 'Thông số đã xác nhận', 'Đối tượng sử dụng'];
  const tiktokScript = `Mở cảnh sản phẩm. Lời đọc: ${caption}\nKết cảnh: ${cta}.`;
  const youtubeScript = `Mở đầu: ${caption}\nKết thúc: ${cta}.`;
  return outputSchema.parse({ drafts: [
    { platform: 'Facebook', title: name, body: `${caption}\n${cta}.`, cta, hashtags: ['#GioiThieuSanPham'] },
    {
      platform: 'Website', title: `${name} | ${keyword}`, metaDescription: caption, outline,
      body: `${outline[0]}\n${caption}\n\n${outline[1]}\n${product.fact}\n\n${outline[2]}\nDành cho ${product.audience}.\n${cta}.`,
    },
    { platform: 'Zalo', title: headline, body: `${caption}\n${cta}.`, cta },
    { platform: 'TikTok', title: name, body: tiktokScript, caption, hook: headline, script: tiktokScript },
    { platform: 'YouTube', title: `Giới thiệu ${name}`, body: youtubeScript, description: caption, script: youtubeScript },
  ] });
}
