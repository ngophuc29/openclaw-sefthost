import { deepStrictEqual, rejects, throws } from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { generateStoryboard, parseStoryboard } from './video-jobs.mjs';

const brief = { visualBrief: 'A white desk lamp.', narration: ['Mở cảnh.', 'Kết cảnh.'] };
const plain = 'Scene 1: A lamp on a desk.\n\nScene 2: A closer view of the lamp.';

test('recover descriptions when a display tag repeats each numbered scene', () => {
  const wrapped = '[[Scene 1:]]\r\nScene 1: A lamp on a desk.\r\n\r\n[[Scene 2:]]\r\n\r\n**Scene 2:** A closer view of the lamp.';
  deepStrictEqual(parseStoryboard(wrapped, brief), parseStoryboard(plain, brief));
});

test('accept display tags as the only headings when each has a description', () => {
  const wrapped = '[[Scene 1:]]\nA lamp on a desk.\n\n[[Scene 2:]]\nA closer view of the lamp.';
  deepStrictEqual(parseStoryboard(wrapped, brief), parseStoryboard(plain, brief));
});

test('build narration from verified brief facts and CTA when lines are omitted', () => {
  const automaticBrief = { visualBrief: brief.visualBrief, description: 'Đèn bàn mẫu L-02, màu trắng.', cta: 'Xem thông tin đèn bàn.' };
  deepStrictEqual(parseStoryboard(plain, automaticBrief).map(({ voice }) => voice),
    [automaticBrief.description, automaticBrief.cta]);
  deepStrictEqual(parseStoryboard(plain, { ...automaticBrief, narration: brief.narration }).map(({ voice }) => voice), brief.narration);
  const subtitleLines = ['Đèn bàn L-02, 5 W.', 'Xem thông tin.'];
  deepStrictEqual(parseStoryboard(plain, { ...brief, subtitleLines }).map(({ voice, subtitle }) => [voice, subtitle]),
    [[brief.narration[0], subtitleLines[0]], [brief.narration[1], subtitleLines[1]]]);
});

test('reject missing, genuinely repeated, extra and empty scenes', () => {
  for (const response of [
    'Scene 1: A lamp on a desk.',
    'Scene 1: A lamp on a desk.\nScene 1: A different lamp.\nScene 2: A closer view of the lamp.',
    `${plain}\nScene 3: A third view of the lamp.`,
    'Scene 1:\nScene 2: A closer view of the lamp.',
  ]) {
    throws(() => parseStoryboard(response, brief), /Video Agent/);
  }
});

test('retry an invalid storyboard once and retain both agent responses', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openclaw-storyboard-'));
  const records = [['storyboard-attempt-2.json', 'first'], ['storyboard-attempt-2-repair.json', 'second']];
  t.after(async () => {
    await Promise.all(records.map(([name]) => rm(join(directory, name), { force: true })));
    await rmdir(directory);
  });
  const sessions = [];
  const result = await generateStoryboard({ id: 'demo', attempt: 2, brief }, directory, async (agent, prompt, session) => {
    sessions.push(session);
    return session.endsWith('-repair') ? { id: 'second', text: plain } : { id: 'first', text: 'Only one shot.' };
  });
  deepStrictEqual(sessions, ['video-demo-2', 'video-demo-2-repair']);
  deepStrictEqual(result, { runId: 'second', scenes: parseStoryboard(plain, brief) });
  for (const [name, runId] of records) {
    deepStrictEqual(JSON.parse(await readFile(join(directory, name), 'utf8')).runId, runId);
  }
});

test('propagate transport errors without starting a format repair', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openclaw-storyboard-'));
  t.after(() => rmdir(directory));
  const outage = new Error('Gateway HTTP 503');
  await rejects(generateStoryboard({ id: 'demo', attempt: 2, brief }, directory, async () => { throw outage; }), outage);
  deepStrictEqual(await readdir(directory), []);
});
