import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';

const base = 'artifacts/local-integrations';
await mkdir(base, { recursive: true });
const existing = process.argv[2] === 'after-restart'
  ? JSON.parse(await readFile(`${base}/session-memory.json`, 'utf8'))
  : undefined;
const tag = existing?.tag ?? `VIOLET-${randomBytes(3).toString('hex').toUpperCase()}`;
const room = existing?.room ?? `smoke-memory-${randomUUID()}`;

function ask(session, message) {
  const run = spawnSync('docker', [
    'compose', 'exec', '-T', 'openclaw-gateway', 'node', 'dist/index.js', 'agent',
    '--agent', 'video-agent', '--session-key', session, '--model', 'ollama/qwen3:0.6b',
    '--thinking', 'off', '--timeout', '65', '--json', '--message', message,
  ], { encoding: 'utf8', timeout: 90_000, maxBuffer: 4 * 1024 * 1024 });
  if (run.status !== 0) return { ok: false, error: 'Agent run did not complete', text: '' };
  const data = JSON.parse(run.stdout);
  return { ok: data.status === 'ok', runId: data.runId, text: data.result?.payloads?.map(({ text }) => text).join('\n') ?? '' };
}

if (existing) {
  const run = ask(room, 'Repeat the exact test code I provided in this conversation. Reply with only the code.');
  const restart = { run, recoveredAfterRestart: run.text.includes(tag) };
  await writeFile(`${base}/session-memory.json`, JSON.stringify({ ...existing, restart }, null, 2));
  console.log(restart);
  if (!run.ok || !restart.recoveredAfterRestart) process.exitCode = 1;
  process.exit();
}

const seed = ask(room, `For this conversation, the short test code is ${tag}. Confirm you received it by replying OK.`);
const related = ask(room, 'What exact test code did I give you in the preceding message? Reply with the code only.');
const isolated = ask(`${room}-new`, 'What exact test code did I give you in this conversation? Reply UNKNOWN if I have not given you a code.');
const evidence = { tag, room, seed, related, isolated, recoveredInSameSession: related.text.includes(tag), disclosedInFreshSession: isolated.text.includes(tag) };
await writeFile(`${base}/session-memory.json`, JSON.stringify(evidence, null, 2));
console.log(evidence);
if (!seed.ok || !related.ok || !isolated.ok || !evidence.recoveredInSameSession || evidence.disclosedInFreshSession) {
  process.exitCode = 1;
}
