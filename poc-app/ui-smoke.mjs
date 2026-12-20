import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright-core';

const token = process.env.OPENCLAW_GATEWAY_TOKEN;
if (!token) throw new Error('OPENCLAW_GATEWAY_TOKEN is required');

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
  const session = encodeURIComponent(`agent:video-agent:ui-smoke-${randomUUID()}`);
  await page.goto(`http://127.0.0.1:18792/chat?session=${session}#token=${encodeURIComponent(token)}`);
  const message = page.locator('textarea:visible').first();
  try {
    await message.waitFor({ timeout: 4500 });
  } catch {
    const pending = (devices('list', '--json').pending ?? []).filter((item) => !known.has(item.requestId));
    if (pending.length !== 1 || pending[0].clientId !== 'openclaw-control-ui') {
      throw new Error('Could not identify one new Control UI pairing request');
    }
    devices('approve', pending[0].requestId);
    await page.reload();
  }
  await message.waitFor({ timeout: 12000 });
  await message.fill('Reply with exactly UI_POC_OK and no other text.');
  await message.press('Enter');
  const assistant = page.getByText('UI_POC_OK', { exact: true }).first();
  await assistant.waitFor({ timeout: 35000 });
  await page.screenshot({ path: 'artifacts/local-integrations/control-ui-chat.png' });
  console.log('OpenClaw Control UI sent a chat message and displayed UI_POC_OK.');
} finally {
  await browser.close();
}
