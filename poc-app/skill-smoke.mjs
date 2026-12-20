import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { outputSchema } from './src/content-brief.mjs';

const model = process.env.POC_SKILL_MODEL ?? 'ollama/qwen3:1.7b';
const directory = 'artifacts/local-integrations';
await mkdir(directory, { recursive: true });

function runSkill(productId, trace) {
  const session = `agent:content-agent:campaign-${trace.toLowerCase()}`;
  const prompt = `Use $campaign_content now. Call digitech__campaign_content with command ${productId} and requestTag ${trace}. Then summarize the result in one sentence.`;
  const output = execFileSync('docker', [
    'compose', 'exec', '-T', 'openclaw-gateway', 'node', 'dist/index.js', 'agent',
    '--agent', 'content-agent', '--session-key', session, '--model', model, '--thinking', 'off',
    '--message-file', '-', '--json', '--timeout', '105',
  ], { input: `${prompt}\n`, encoding: 'utf8', timeout: 125000 });
  const run = JSON.parse(output);
  if (run.status !== 'ok') throw new Error(`OpenClaw did not complete ${session}`);
  return { session, runId: run.runId };
}

async function verify(productId) {
  const trace = `UI-${randomBytes(6).toString('hex').toUpperCase()}`;
  const invocation = runSkill(productId, trace);
  const result = JSON.parse(await readFile(`artifacts/jobs/mcp-traces/${trace}.json`, 'utf8'));
  if (result.skill !== 'campaign-content' || result.briefId !== productId) throw new Error(`Unexpected skill result ${trace}`);
  return { ...invocation, trace, result };
}

const complete = await verify('POC-KE-03');
outputSchema.parse({ drafts: complete.result.drafts });
if (complete.result.missingInfo.length) throw new Error('Complete brief reported missing information');
const incomplete = await verify('POC-INCOMPLETE');
if (incomplete.result.drafts.length || !incomplete.result.missingInfo.includes('fact')) {
  throw new Error('Incomplete brief did not stop generation');
}
await writeFile(`${directory}/campaign-skill-acceptance.json`, JSON.stringify({ model, complete, incomplete }, null, 2) + '\n');
console.log({ model, complete: complete.trace, drafts: complete.result.drafts.length,
  incomplete: incomplete.trace, missingInfo: incomplete.result.missingInfo });
