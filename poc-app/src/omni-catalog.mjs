import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { json } from 'express';
import { convert } from 'html-to-text';
import { z } from 'zod';
import { prepareProductCatalog } from './content-brief.mjs';

const omni = 'https://omni-api.vndigitech.com';
const pageSize = 100;
const syncInput = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
  agencyOnly: z.boolean(),
  audience: z.string().trim().max(150).optional(),
}).strict();
const itemSchema = z.object({
  id: z.string().uuid(), name: z.string().trim().min(1), description: z.string().nullable().optional(),
  isDelete: z.literal(false), agencyPublished: z.boolean(),
});
const pageSchema = z.object({
  success: z.literal(true), data: z.object({ data: z.array(itemSchema), meta: z.object({
    page: z.number().int().positive(), pageSize: z.literal(pageSize), itemCount: z.number().int().nonnegative(),
    pageCount: z.number().int().nonnegative(), hasNextPage: z.boolean(),
  }) }),
});
const snapshotSchema = z.object({
  syncedAt: z.string().datetime(), agencyOnly: z.boolean(), records: z.array(z.unknown()),
});

function clip(value, max) {
  const text = value.replace(/\s+/gu, ' ').trim();
  if (text.length <= max) return text;
  const prefix = text.slice(0, max - 1);
  const boundary = prefix.lastIndexOf(' ');
  return `${boundary > max / 2 ? prefix.slice(0, boundary) : prefix.trimEnd()}…`;
}

export async function fetchOmniCatalog(input, request = fetch) {
  const { email, password, agencyOnly, audience } = input;
  const headers = { 'content-type': 'application/json', 'company-name': 'info' };
  async function post(path, body, jwt) {
    const response = await request(omni + path, {
      method: 'POST', headers: { ...headers, ...(jwt && { authorization: `Bearer ${jwt}` }) },
      body: JSON.stringify(body), signal: AbortSignal.timeout(15000), redirect: 'error',
    });
    if (!response.ok) throw new Error(`Omni ${path} trả HTTP ${response.status}.`);
    return response.json();
  }

  const login = await post('/auth/login', { email, password });
  const jwt = login.accessToken ?? login.data?.accessToken;
  if (typeof jwt !== 'string' || !jwt) throw new Error('Omni từ chối đăng nhập. Kiểm tra lại tài khoản.');

  const records = new Map();
  let expected;
  for (let page = 1; page <= 100; page++) {
    const payload = await post('/service-item/list', { page, pageSize, ...(agencyOnly && { agencyPublished: true }) }, jwt);
    if (payload.success !== true) throw new Error('Không đọc được danh mục Omni. Kiểm tra quyền đọc của tài khoản.');
    const { data, meta } = pageSchema.parse(payload).data;
    expected ??= meta.itemCount;
    if (meta.page !== page || expected !== meta.itemCount || meta.pageCount !== Math.ceil(expected / pageSize)
        || meta.hasNextPage !== (page < meta.pageCount) || data.length !== Math.min(pageSize, expected - records.size)) {
      throw new Error('Phân trang Omni thay đổi trong lúc đồng bộ. Thử lại.');
    }
    for (const item of data) {
      if (records.has(item.id) || (agencyOnly && !item.agencyPublished)) throw new Error('Danh sách Omni có mã trùng hoặc sai phạm vi.');
      const fact = item.description ? clip(convert(item.description, {
        wordwrap: false, selectors: [{ selector: 'a', options: { ignoreHref: true } }, { selector: 'img', format: 'skip' }],
      }), 150) : '';
      records.set(item.id, { productId: item.id, product: {
        name: clip(item.name, 90), keyword: clip(item.name, 70),
        cta: 'Xem thông tin chi tiết', brandVoice: 'Tiếng Việt, rõ ràng, chuyên nghiệp',
        ...(audience && { audience }), ...(fact && { fact }),
      } });
    }
    if (!meta.hasNextPage) return [...records.values()];
  }
  throw new Error('Catalog vượt quá giới hạn 100 trang của PoC.');
}

export async function createOmniCatalog(snapshotPath, { request = fetch } = {}) {
  let snapshot;
  try {
    snapshot = snapshotSchema.parse(JSON.parse(await readFile(snapshotPath, 'utf8')));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (snapshot) prepareProductCatalog(snapshot.records, { replace: true })();

  let syncing = false;
  function status() {
    return { syncing, count: snapshot?.records.length ?? null, syncedAt: snapshot?.syncedAt ?? null, agencyOnly: snapshot?.agencyOnly ?? null };
  }
  async function sync(input) {
    syncing = true;
    const temporary = `${snapshotPath}.${randomUUID()}.tmp`;
    try {
      const records = await fetchOmniCatalog(input, request);
      const activate = prepareProductCatalog(records, { replace: true });
      const next = { syncedAt: new Date().toISOString(), agencyOnly: input.agencyOnly, records };
      await writeFile(temporary, `${JSON.stringify(next)}\n`, { flag: 'wx', mode: 0o600 });
      await rename(temporary, snapshotPath);
      activate();
      snapshot = next;
    } finally {
      syncing = false;
      await rm(temporary, { force: true }).catch(() => {});
    }
    return status();
  }
  return { status, sync };
}

export function mountOmniCatalog(express, catalog, isReviewer) {
  const page = fileURLToPath(new URL('../web/omni-catalog.html', import.meta.url));
  const script = fileURLToPath(new URL('../web/omni-catalog.js', import.meta.url));
  const authenticate = (req, res, next) => isReviewer(req.headers.authorization)
    ? next() : res.status(401).json({ error: 'Cần token người duyệt của PoC.' });
  express.get('/catalog/admin', (_req, res) => res.set({
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'",
  }).sendFile(page));
  express.get('/catalog/admin.js', (_req, res) => res.sendFile(script));
  express.get('/catalog/sync', authenticate, (_req, res) => res.set('Cache-Control', 'no-store').json(catalog.status()));
  express.post('/catalog/sync', authenticate, json({ limit: '8kb' }), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const parsed = syncInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Kiểm tra email, mật khẩu và thiết lập đồng bộ.' });
    if (catalog.status().syncing) return res.status(409).json({ error: 'Đang có lượt đồng bộ khác.' });
    try {
      return res.json(await catalog.sync(parsed.data));
    } catch (error) {
      const message = /^(?:Omni |Không đọc |Phân trang |Danh sách |Catalog vượt)/u.test(error.message)
        ? error.message : 'Không thể đồng bộ catalog Omni. Catalog đang dùng vẫn được giữ.';
      return res.status(502).json({ error: message });
    }
  });
}
