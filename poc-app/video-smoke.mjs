import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const api = 'http://127.0.0.1:18822';
const base = 'artifacts/local-integrations';
await mkdir(base, { recursive: true });
const referenceCut = process.argv.includes('--reference-cut');
const fixture = process.argv.includes('--fixture');
if (referenceCut && fixture) throw new Error('Choose one render mode');
const mode = referenceCut ? 'reference' : fixture ? 'fixture' : 'model';
const second = process.argv.includes('--second');
const retryAt = process.argv.indexOf('--retry');
const expectSaveFailure = process.argv.includes('--expect-save-failure');
const draftOnly = process.argv.includes('--draft-only');
const headers = { authorization: `Bearer ${process.env.POC_API_TOKEN}`, 'content-type': 'application/json' };
const review = { authorization: `Bearer ${process.env.POC_REVIEW_TOKEN}` };
const reader = process.env.POC_READ_TOKEN ? { authorization: `Bearer ${process.env.POC_READ_TOKEN}` } : undefined;
const product = second
  ? {
      title: 'Đèn bàn L-02',
      description: 'Đèn bàn L-02 màu trắng, công suất 5 W.',
      cta: 'Xem thông tin đèn bàn dùng tại góc làm việc.',
      visualBrief: 'A small white desk lamp with a rounded shade and simple base, on a minimalist office desk.',
      narration: ['Đèn bàn mẫu e lờ không hai. Màu trắng, công suất năm oát.', 'Xem thông tin đèn bàn dùng tại góc làm việc.'],
      subtitleLines: ['Đèn bàn L-02 màu trắng, công suất 5 W.', 'Xem thông tin đèn bàn dùng tại góc làm việc.'],
    }
  : {
      title: 'Bình giữ nhiệt S-01',
      description: 'Bình giữ nhiệt S-01 màu bạc, dung tích 500 ml, dùng tại văn phòng.',
      cta: 'Xem thông tin sản phẩm.',
      visualBrief: 'One upright silver stainless steel tumbler, a clean catalog product shot with a plain studio background.',
      narration: ['Bình giữ nhiệt S không một, dung tích năm trăm mi li lít.', 'Phiên bản này có màu bạc ánh kim. Xem thông tin sản phẩm.'],
    };
const referenceAt = process.argv.indexOf('--reference');
if (referenceAt !== -1 && !process.argv[referenceAt + 1]) throw new Error('Provide the PNG path after --reference');
if (referenceAt !== -1) product.referenceImageBase64 = (await readFile(process.argv[referenceAt + 1])).toString('base64');
if (referenceCut && retryAt === -1 && !product.referenceImageBase64) throw new Error('--reference-cut requires --reference <file.png>');
if (process.argv.includes('--auto-script')) delete product.narration;

let id;
let previousJob;
if (retryAt !== -1) {
  id = process.argv[retryAt + 1];
  const prior = await fetch(`${api}/video-jobs/${id}`, { headers });
  if (!prior.ok) throw new Error(`Read failed job HTTP ${prior.status}`);
  previousJob = await prior.json();
  const response = await fetch(`${api}/video-jobs/${id}/retry`, { method: 'POST', headers });
  if (response.status !== 202) throw new Error(`Retry HTTP ${response.status}: ${await response.text()}`);
} else {
  const request = {
    method: 'POST',
    headers: { ...headers, 'idempotency-key': `video-${randomUUID()}` },
    body: JSON.stringify({ ...product, renderMode: mode }),
  };
  const create = await fetch(`${api}/video-jobs`, request);
  if (create.status !== 202) throw new Error(`Create HTTP ${create.status}: ${await create.text()}`);
  id = (await create.json()).jobId;
  const repeated = await fetch(`${api}/video-jobs`, request);
  if ((await repeated.json()).jobId !== id) throw new Error('The duplicate key returned a different job');
  const changed = await fetch(`${api}/video-jobs`, {
    ...request, body: JSON.stringify({ ...product, title: 'A different title', renderMode: mode }),
  });
  if (changed.status !== 409) throw new Error('Reusing the key for a different brief must return HTTP 409');
}
console.log(`Video job ${id}`);

let job;
let previous;
const finish = Date.now() + 16 * 60_000;
while (Date.now() < finish) {
  const response = await fetch(`${api}/video-jobs/${id}`, { headers });
  if (!response.ok) throw new Error(`Read job HTTP ${response.status}`);
  job = await response.json();
  if (job.status !== previous) console.log(job.status);
  if (['DRAFT', 'FAILED', 'INTERRUPTED'].includes(job.status)) break;
  previous = job.status;
  await delay(4000);
}
const path = `${base}/video-${id}.json`;
await writeFile(path, JSON.stringify(job, null, 2) + '\n');
if (expectSaveFailure) {
  if (job.status !== 'FAILED' || job.error?.stage !== 'SAVING' || job.exports?.length !== 3) {
    throw new Error('Expected a WordPress failure after producing three exports');
  }
  console.log({ id, stage: job.error.stage, exportsRetained: job.exports.length });
  process.exit(0);
}
if (job.status !== 'DRAFT') throw new Error(`Video job stopped at ${job.status}: ${JSON.stringify(job.error)}`);
if (!job.storyboardRun || job.exports.length !== 3 || !job.cms?.mediaId) throw new Error('Video evidence is incomplete');
if (job.brief.renderMode === 'reference') {
  const source = await fetch(`${api}/video-jobs/${id}/assets/reference.png`, { headers });
  const fingerprint = createHash('sha256').update(Buffer.from(await source.arrayBuffer())).digest('hex');
  if (!source.ok || fingerprint !== job.visualSource?.sha256 || job.provenance !== 'reference-image-and-ffmpeg') {
    throw new Error('The final video must be linked to the retained reference image');
  }
}
if (previousJob?.error?.stage === 'SAVING' && previousJob.exports?.length === 3) {
  const retryStages = job.stages.filter((stage) => stage.attempt === job.attempt).map((stage) => stage.status);
  if (retryStages.join(',') !== 'QUEUED,SAVING,DRAFT'
      || JSON.stringify(previousJob.exports) !== JSON.stringify(job.exports)) {
    throw new Error('CMS retry should reuse the completed video exports');
  }
}
for (const output of job.exports) {
  const download = await fetch(api + output.url, { headers });
  if (!download.ok || !download.headers.get('content-type')?.includes('video/mp4')
      || (await download.arrayBuffer()).byteLength < 128) {
    throw new Error(`Output ${output.ratio} could not be downloaded`);
  }
}
const keepDraft = draftOnly || job.brief.renderMode === 'reference';
if (!keepDraft) {
  const approval = `${api}/video-jobs/${id}/approve`;
  const denied = await fetch(approval, { method: 'POST', headers });
  if (reader) {
    const read = await fetch(`${api}/video-jobs/${id}`, { headers: reader });
    const readOnly = await fetch(approval, { method: 'POST', headers: reader });
    if (!read.ok || readOnly.status !== 401) throw new Error('Read-only credential check failed');
  }
  const approved = await fetch(approval, { method: 'POST', headers: review });
  if (denied.status !== 401 || !approved.ok || (await approved.json()).status !== 'APPROVED') {
    throw new Error('Separate reviewer credential check failed');
  }
}
const result = { id, provenance: job.provenance, cms: job.cms, exports: job.exports, review: keepDraft ? 'DRAFT' : 'APPROVED' };
await writeFile(path, JSON.stringify({ ...job, ...result }, null, 2) + '\n');
console.log(result);
