import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';

const id = process.argv[2];
if (!/^[a-f0-9]{24}$/.test(id ?? '')) throw new Error('Specify an approved local video job ID');
const names = ['POC_API_TOKEN', 'POC_READ_TOKEN', 'POC_REVIEW_TOKEN'];
const [writer, reader, reviewer] = names.map((name) => process.env[name]);
if ([writer, reader, reviewer].some((value) => !value) || new Set([writer, reader, reviewer]).size !== 3) {
  throw new Error('Configure separate local writer, reader and reviewer tokens');
}
const gateway = 'http://127.0.0.1:18792';
const collection = 'http://127.0.0.1:18822/video-jobs';
const video = `${collection}/${id}`;
const existing = await fetch(video, { headers: { authorization: `Bearer ${reader}` } });
if (!existing.ok || (await existing.json()).status !== 'APPROVED') {
  throw new Error('Use a job that has already been approved for the permission test');
}
const checks = [
  ['anonymous Gateway tool', `${gateway}/tools/invoke`, 'POST', undefined, 401],
  ['anonymous video read', video, 'GET', undefined, 401],
  ['reader video read', video, 'GET', reader, 200],
  ['reader retry', `${video}/retry`, 'POST', reader, 401],
  ['reader approval', `${video}/approve`, 'POST', reader, 401],
  ['reader creation', collection, 'POST', reader, 401],
  ['reviewer creation', collection, 'POST', reviewer, 401],
  ['writer reaches brief validation', collection, 'POST', writer, 400],
  ['writer approval', `${video}/approve`, 'POST', writer, 401],
  ['reviewer approval', `${video}/approve`, 'POST', reviewer, 200],
];
const responses = await Promise.all(checks.map(async ([name, url, method, token, expected]) => {
  const response = await fetch(url, { method, headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (response.status !== expected) throw new Error(`${name}: expected ${expected}, received ${response.status}`);
  if (name === 'reviewer approval' && (await response.json()).status !== 'APPROVED') throw new Error('Approval state did not match');
  return { name, status: response.status };
}));

function container(service, ...args) {
  return execFileSync('docker', ['compose', 'exec', '-T', service, ...args], { encoding: 'utf8', timeout: 30000 });
}
const cdp = "fetch(process.argv[1], {signal:AbortSignal.timeout(2000)}).then(r=>console.log(r.ok?'reachable':'unavailable')).catch(()=>console.log('unavailable'))";
const gatewayCdp = container('openclaw-gateway', 'node', '-e', cdp, 'http://127.0.0.1:9222/json/version').trim();
const peerCdp = container('poc-api', 'node', '-e', cdp, 'http://openclaw-gateway:9222/json/version').trim();
if (gatewayCdp !== 'reachable' || peerCdp !== 'unavailable') throw new Error('CDP is outside the expected loopback boundary');
const audit = JSON.parse(container('openclaw-gateway', 'node', 'dist/index.js', 'security', 'audit', '--deep', '--json'));
if (audit.summary.warn || audit.summary.critical || !audit.deep?.gateway?.ok) throw new Error('OpenClaw deep audit did not pass');
const result = { id, responses, gatewayCdp, peerCdp, audit };
await mkdir('artifacts/local-integrations', { recursive: true });
await writeFile('artifacts/local-integrations/security-acceptance.json', JSON.stringify(result, null, 2) + '\n');
console.log({ responses, gatewayCdp, peerCdp, audit: audit.summary });
