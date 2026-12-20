import { readFile, writeFile } from 'node:fs/promises';

const base = 'artifacts/local-integrations';
const suffix = process.argv.includes('--second') ? '-second' : '';
const draft = JSON.parse(await readFile(`${base}/nestjs-draft${suffix}.json`, 'utf8'));
if (draft.status !== 'DRAFT') throw new Error('Select a draft that reached review first');
const apiRoot = process.argv[2] === 'host' ? 'http://127.0.0.1:18822' : 'http://127.0.0.1:18820';
const headers = { authorization: `Bearer ${process.env.POC_API_TOKEN}`, 'content-type': 'application/json' };
let receipt = { jobId: draft.n8nReceipt?.jobId, accepted: draft.n8nReceipt?.delivered };
if (receipt.jobId !== draft.id || !receipt.accepted) {
  const n8n = await fetch('http://127.0.0.1:15678/webhook/poc-content-received', {
    method: 'POST', headers, body: JSON.stringify({ jobId: draft.id, status: draft.status }),
  });
  receipt = await n8n.json();
  if (!n8n.ok || receipt.jobId !== draft.id || !receipt.accepted) throw new Error('n8n receipt did not match the draft');
}
const path = `${apiRoot}/drafts/${draft.id}/approve`;
const forbidden = await fetch(path, { method: 'POST', headers });
const accepted = await fetch(path, {
  method: 'POST', headers: { authorization: `Bearer ${process.env.POC_REVIEW_TOKEN}` },
});
const approved = await accepted.json();
if (forbidden.status !== 401 || !accepted.ok || approved.status !== 'APPROVED') {
  throw new Error('Separate reviewer credential check failed');
}
const evidence = {
  jobId: draft.id, contentRun: draft.contentRun, reviewRun: draft.reviewRun,
  n8nReceipt: receipt, unprivilegedApproval: forbidden.status, approvalStatus: approved.status,
  approvedAt: approved.approvedAt,
};
await writeFile(`${base}/draft-approval${suffix}.json`, JSON.stringify(evidence, null, 2) + '\n');
console.log(evidence);
