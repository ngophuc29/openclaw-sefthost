const [productId] = process.argv.slice(2);
if (!/^[A-Za-z0-9_-]{1,60}$/.test(productId ?? '')) {
  throw new Error('Cách chạy: node --env-file=.env poc-app/catalog-preview.mjs MÃ_SẢN_PHẨM');
}
if (!process.env.OPENCLAW_GATEWAY_TOKEN) throw new Error('Thiếu OPENCLAW_GATEWAY_TOKEN trong .env');

const gateway = process.env.POC_GATEWAY_URL ?? 'http://127.0.0.1:18792';
const response = await fetch(new URL('/tools/invoke', gateway), {
  method: 'POST',
  headers: {
    authorization: `Bearer ${process.env.OPENCLAW_GATEWAY_TOKEN}`,
    'content-type': 'application/json',
  },
  body: JSON.stringify({ tool: 'digitech__campaign_content', args: { command: productId } }),
  signal: AbortSignal.timeout(15000),
});
if (!response.ok) throw new Error(`Gateway trả HTTP ${response.status} khi gọi công cụ catalog`);

const { result } = await response.json();
const text = result?.content?.find((item) => item.type === 'text')?.text;
if (!text || result.isError) throw new Error(text ?? 'Gateway không trả kết quả từ catalog');
const preview = JSON.parse(text);
if (preview.briefId !== productId) throw new Error('Mã trong kết quả không trùng mã yêu cầu');
console.log(JSON.stringify(preview, null, 2));
