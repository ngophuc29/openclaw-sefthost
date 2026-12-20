import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';

const token = process.env.OPENCLAW_GATEWAY_TOKEN;
if (!token) throw new Error('OPENCLAW_GATEWAY_TOKEN is required');
const catalogTest = process.argv.includes('--catalog');
const requestTag = `UI-${randomBytes(6).toString('hex').toUpperCase()}`;

function devices(...args) {
  const response = spawnSync('docker', [
    'compose', 'exec', '-T', 'openclaw-gateway', 'node', 'dist/index.js', 'devices', ...args,
  ], { encoding: 'utf8', timeout: 20_000 });
  if (response.status !== 0) throw new Error(`Gateway devices command failed: ${args[0]}`);
  return args.includes('--json') ? JSON.parse(response.stdout) : undefined;
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.POC_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
});
try {
  const known = new Set((devices('list', '--json').pending ?? []).map((item) => item.requestId));
  const page = await browser.newPage();
  let sent = false;
  page.on('websocket', (socket) => {
    socket.on('framesent', ({ payload }) => {
      try {
        if (JSON.parse(String(payload)).method === 'chat.send') sent = true;
      } catch { /* only JSON RPC frames are relevant */ }
    });
  });
  await page.goto(`http://127.0.0.1:18792/chat#token=${encodeURIComponent(token)}`);
  const message = page.locator('textarea:visible:not(#openclaw-boot-composer)').first();
  try {
    await message.waitFor({ timeout: 4500 });
  } catch {
    const pending = (devices('list', '--json').pending ?? []).filter((item) => !known.has(item.requestId));
    if (pending.length !== 1 || pending[0].clientId !== 'openclaw-control-ui') {
      await page.screenshot({ path: 'artifacts/local-integrations/control-ui-pairing-unverified.png' });
      throw new Error('Could not identify one new Control UI pairing request');
    }
    devices('approve', pending[0].requestId);
    await page.reload();
  }
  await message.waitFor({ timeout: 12000 });
  await message.fill(catalogTest
    ? `Use the digitech__read_product tool now with productId POC-DEN-02 and requestTag ${requestTag}. Reply with the product name and its power from the tool result.`
    : 'Reply with exactly UI_POC_OK and no other text.');
  const send = page.getByRole('button', { name: 'Send', exact: true });
  if (await send.isVisible()) await send.click();
  else await message.press('Enter');
  await delay(1200);
  if (!sent) throw new Error('Control UI did not send a chat request');
  if (catalogTest) {
    let trace;
    for (let attempt = 0; attempt < 24; attempt += 1) {
      try {
        trace = JSON.parse(await readFile(`artifacts/jobs/mcp-traces/${requestTag}.json`, 'utf8'));
        break;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      await delay(1500);
    }
    if (trace?.tool !== 'read_product' || trace.productId !== 'POC-DEN-02') {
      await page.screenshot({ path: 'artifacts/local-integrations/control-ui-catalog-unverified.png' });
      throw new Error(`No matching catalog tool trace for ${requestTag}`);
    }
  }
  const assistant = catalogTest ? page.getByText(/Đèn bàn L-02/i).last() : page.getByText('UI_POC_OK', { exact: true }).first();
  await assistant.waitFor({ timeout: 35000 });
  await page.screenshot({ path: 'artifacts/local-integrations/control-ui-chat.png' });
  console.log(catalogTest ? `Control UI called read_product with trace ${requestTag}.` : 'Control UI displayed UI_POC_OK.');
} finally {
  await browser.close();
}
