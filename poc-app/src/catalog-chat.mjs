import { formatDrafts, listCatalogProducts, resolveBrief } from './content-brief.mjs';

const genericWords = new Set('ai cho cua ben minh cong ty nao ho tro lam bang viet giup co khong can muon tim mot toi anh em cac nhung ve de tu trong theo cua va voi tren san pham dich vu giai phap khoa hoc soan noi dung bai dang ban nhap tao gioi thieu facebook website tiktok youtube'.split(' '));
const normalize = (text = '') => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
const terms = (text) => new Set(normalize(text).split(' ').filter((word) => word.length >= 2 && !genericWords.has(word)));
const markdown = (text) => text.replace(/[\\`*_{}\[\]<>|]/g, '\\$&');

function findProducts(message, query) {
  const products = listCatalogProducts();
  const exactCodes = new Set(message.toLowerCase().match(/[a-z0-9_-]+/g));
  const byCode = products.filter((product) => exactCodes.has(product.id.toLowerCase()));
  if (byCode.length) return byCode;

  const words = terms(query);
  const ranked = products.map((product) => {
    const name = normalize(product.name);
    const separatedName = product.name.replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2');
    const nameWords = terms(`${product.name} ${separatedName} ${product.keyword ?? ''}`);
    const factWords = terms(product.fact ?? '');
    const exactName = name.length > 4 && ` ${query} `.includes(` ${name} `);
    const score = [...words].reduce((total, word) => total + (nameWords.has(word) ? 4 : factWords.has(word) ? 2 : 0), 0);
    return { product, score: exactName ? score + 100 : score };
  }).filter(({ score }) => score >= 4).sort((first, second) => second.score - first.score);
  const top = ranked[0]?.score;
  return ranked.filter(({ score }) => top - score < 3).slice(0, 4).map(({ product }) => product);
}

export function replyToCatalogPrompt(message) {
  let query = normalize(message);
  const wantsDraft = /^(?:(?:ban|anh|chi|giup|cho|toi|minh|em|hay|vui long|muon|can)\s+)*(?:soan|viet|tao)\b.{0,45}\b(?:ban nhap|bai dang|bai viet|bai facebook|noi dung|kich ban|caption)\b/.test(query);
  const target = wantsDraft ? message.match(/(?:dành cho|danh cho|đối tượng\s*:)\s+([^.!?\n]{1,150})[.!?]?\s*$/iu) : null;
  const audience = target?.[1].trim();
  if (audience) query = normalize(message.slice(0, target.index));
  const asksCatalog = /\b(?:san pham|dich vu|giai phap|khoa hoc|cong suat|thong so|danh muc|goi tu van|gia bao nhieu|tra cuu|thong tin|ben minh co|lam duoc gi|la gi|tim hieu)\b/.test(query);
  const matches = findProducts(message, query);
  const namedProduct = matches.some((product) => normalize(product.name) === query);
  if (!asksCatalog && !wantsDraft && !namedProduct && !/[A-Za-z0-9]+-[A-Za-z0-9-]+/.test(message)) return undefined;
  if (!matches.length) {
    if (!asksCatalog && !wantsDraft) return undefined;
    return 'Em chưa tìm được mục phù hợp trong catalog DigiTech. Anh/chị cho em biết mình cần giải quyết việc gì hoặc đang dùng kênh nào nhé.';
  }
  if (matches.length > 1) {
    const names = [...new Set(matches.map((product) => product.name))];
    if (names.length === 1) {
      return `Catalog có nhiều bản ghi cùng tên **${markdown(names[0])}**. Anh/chị cho em biết phiên bản hoặc mục tiêu cụ thể để xác định đúng bản ghi nhé.`;
    }
    return `Em tìm thấy vài mục gần với yêu cầu:\n\n${names.map((name) => `- ${markdown(name)}`).join('\n')}\n\nAnh/chị quan tâm mục nào, hoặc cần hỗ trợ việc gì cụ thể hơn?`;
  }

  const [product] = matches;
  const title = `**${markdown(product.name)}**`;
  if (!wantsDraft) {
    const detail = product.fact ? markdown(product.fact) : 'Catalog chưa có mô tả chi tiết cho mục này.';
    return `${title}\n\n${detail}${product.audience ? `\n\nPhù hợp với ${markdown(product.audience)}.` : ''}`;
  }

  const resolved = resolveBrief({ productId: product.id, ...(audience && { product: { audience } }) });
  if (audience) resolved.product.audience = audience;
  if (resolved.missingInfo.length) {
    const fieldNames = { name: 'tên', fact: 'mô tả đã xác nhận', audience: 'đối tượng', cta: 'lời kêu gọi', brandVoice: 'giọng thương hiệu', keyword: 'từ khóa' };
    return `${title}\n\nCần bổ sung ${resolved.missingInfo.map((field) => fieldNames[field]).join(', ')} trước khi soạn bản nháp.`;
  }
  const requestedChannels = new Set([...query.matchAll(/\b(?:bai|kenh|cho)\s+(facebook|website|zalo|tiktok|youtube)\b/g)].map((match) => match[1]));
  const { drafts } = formatDrafts(`${product.name}, ${product.fact}.`, resolved);
  const selected = requestedChannels.size === 1 && !/\b(?:5|nam|da) kenh\b/.test(query)
    ? drafts.filter((draft) => requestedChannels.has(draft.platform.toLowerCase())) : drafts;
  return `Bản nháp cho ${title}\n\n${selected.map((draft) => `### ${draft.platform}\n\n${markdown(draft.body)}`).join('\n\n')}`;
}
