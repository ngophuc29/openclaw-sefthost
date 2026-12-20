import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';

const settings = new Map((await readFile('.env', 'utf8')).split(/\r?\n/)
  .filter((line) => /^\w+=/.test(line)).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
const root = process.argv[2] === 'host' ? 'http://127.0.0.1:18822' : 'http://127.0.0.1:18820';
const output = 'artifacts/local-integrations';
await mkdir(output, { recursive: true });

if (process.argv[2] === 'browser') {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.POC_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  });
  try {
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:18821/');
    const title = await page.title();
    if (!title.includes('DigiTech OpenClaw PoC')) throw new Error('Unexpected WordPress fixture title');
    await page.screenshot({ path: `${output}/browser-wordpress.png`, fullPage: true });
    console.log({ title, browser: 'Playwright / isolated Chrome context' });
  } finally {
    await browser.close();
  }
} else {
  const info = { productId: 'POC-BINH-01' };
  const idempotencyKey = `poc-${randomUUID()}`;
  const headers = {
    authorization: `Bearer ${settings.get('POC_API_TOKEN')}`,
    'content-type': 'application/json',
    'idempotency-key': idempotencyKey,
  };
  const refused = await fetch(`${root}/drafts`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(info) });
  const created = await fetch(`${root}/drafts`, { method: 'POST', headers, body: JSON.stringify(info) });
  const result = await created.json();
  if (refused.status !== 401 || created.status !== 202 || !result.jobId) throw new Error('Unexpected NestJS admission response');
  const duplicate = await fetch(`${root}/drafts`, { method: 'POST', headers, body: JSON.stringify(info) });
  if ((await duplicate.json()).jobId !== result.jobId) throw new Error('Duplicate did not return the same job');
  const draftPath = `${root}/drafts/${result.jobId}`;
  const invalidReview = await fetch(`${draftPath}/approve`, { method: 'POST', headers });
  if (invalidReview.status !== 401) throw new Error('Creation credential must not approve drafts');
  const pendingFile = `${output}/nestjs-draft.json`;
  await writeFile(pendingFile, JSON.stringify({ jobId: result.jobId, status: 'QUEUED' }, null, 2));
  for (let tries = 0; tries < 80; tries += 1) {
    const response = await fetch(draftPath, { headers });
    if (!response.ok) throw new Error(`NestJS draft query HTTP ${response.status}`);
    const job = await response.json();
    if (['DRAFT', 'NEEDS_REVISION', 'FAILED', 'INTERRUPTED'].includes(job.status)) {
      if (job.status === 'DRAFT' && !job.n8nReceipt && tries < 79) {
        await delay(1500);
        const settled = await fetch(draftPath, { headers });
        if (settled.ok) Object.assign(job, await settled.json());
      }
      await writeFile(pendingFile, JSON.stringify(job, null, 2) + '\n');
      console.log({ jobId: job.id, status: job.status, contentRun: job.contentRun, reviewRun: job.reviewRun, error: job.error });
      if (['FAILED', 'INTERRUPTED'].includes(job.status)) process.exitCode = 1;
      break;
    }
    if (tries === 79) throw new Error('Draft job still processing after 400 seconds');
    await delay(5000);
  }
}
