import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpException, StreamableFile } from '@nestjs/common';
import { z } from 'zod';
import { saveVideoDraft } from './wordpress-video.mjs';

const app = fileURLToPath(new URL('..', import.meta.url));
const project = dirname(app.replace(/[\\/]$/, ''));
const runtime = resolve(process.env.POC_MEDIA_RUNTIME ?? join(project, 'artifacts/runtime'));
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const assetTypes = new Map([
  ['product-9x16.mp4', 'video/mp4'], ['product-16x9.mp4', 'video/mp4'], ['product-1x1.mp4', 'video/mp4'],
  ['product-ai.png', 'image/png'], ['reference.png', 'image/png'], ['subtitles.srt', 'application/x-subrip'],
]);
const stages = ['STORYBOARD', 'RENDERING', 'ASSEMBLING', 'SAVING'];
const hashes = /^[a-f0-9]{24}$/;
const briefSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().min(10).max(600),
  visualBrief: z.string().trim().min(10).max(300),
  narration: z.tuple([z.string().trim().min(3).max(140), z.string().trim().min(3).max(140)]).optional(),
  subtitleLines: z.tuple([z.string().trim().min(3).max(140), z.string().trim().min(3).max(140)]).optional(),
  cta: z.string().trim().min(3).max(140).optional(),
  referenceImageBase64: z.string().min(32).max(1_350_000).optional(),
  renderMode: z.enum(['model', 'reference', 'fixture']).default('model'),
}).strict().refine((brief) => brief.renderMode !== 'reference' || !!brief.referenceImageBase64);

async function writeJson(path, data) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  await rename(temporary, path);
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

function referenceImage(base64) {
  if (!base64) return undefined;
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length < 24 || bytes.length > 1_000_000 || bytes.toString('base64') !== base64
      || !bytes.subarray(0, 8).equals(pngSignature) || bytes.toString('ascii', 12, 16) !== 'IHDR'
      || [bytes.readUInt32BE(16), bytes.readUInt32BE(20)].some((size) => size < 1 || size > 2048)) {
    throw new HttpException('Reference must be a PNG of at most 1 MB and 2048 pixels per side', 400);
  }
  return bytes;
}

async function execute(command, args, { mediaDir, log, env, timeout }) {
  const handle = await open(log, 'a', 0o600);
  try {
    await new Promise((resolveRun, rejectRun) => {
      const child = spawn(command, args, {
        cwd: project, windowsHide: true, stdio: ['ignore', handle.fd, handle.fd],
        env: { ...process.env, ...env, POC_MEDIA_DIR: mediaDir },
      });
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        // PowerShell can have a GPU renderer child writing to the job directory.
        if (process.platform === 'win32' && child.pid) {
          const kill = spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
            windowsHide: true, stdio: 'ignore',
          });
          kill.on('error', () => child.kill());
        } else {
          child.kill('SIGKILL');
        }
      }, timeout);
      child.on('error', (error) => {
        clearTimeout(timer);
        rejectRun(error);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) rejectRun(new Error('Media worker timed out. See the stage log.'));
        else if (code !== 0) rejectRun(new Error(`Media command exited with code ${code}. See the stage log.`));
        else resolveRun();
      });
    });
  } finally {
    await handle.close();
  }
}

async function localMediaTools() {
  const versions = await readdir(join(runtime, 'ffmpeg'), { withFileTypes: true });
  const version = versions.filter((item) => item.isDirectory()).map((item) => item.name).sort().at(-1);
  if (!version) throw new Error('Install the local FFmpeg bundle before running video jobs');
  const bin = join(runtime, 'ffmpeg', version, 'bin');
  const python = join(runtime, 'media-venv', 'Scripts');
  return {
    POC_FFMPEG: join(bin, 'ffmpeg.exe'),
    POC_FFPROBE: join(bin, 'ffprobe.exe'),
    POC_PIPER: join(python, 'piper.exe'),
    POC_PIPER_VOICE: join(runtime, 'voice', 'vi_VN-vais1000-medium.onnx'),
    POC_PYTHON: join(python, 'python.exe'),
    POC_WHISPER_CACHE: join(runtime, 'whisper'),
    PYTHONUTF8: '1',
  };
}

class StoryboardFormatError extends Error {
  code = 'INVALID_STORYBOARD';
}

export function parseStoryboard(text, brief) {
  const narration = brief.narration ?? [brief.description, brief.cta ?? 'Xem thông tin sản phẩm.'];
  // Models may repeat a heading as a standalone display tag immediately before the real heading.
  const storyboard = text
    .replace(/^[ \t]*\[\[[ \t]*Scene[ \t]*(\d+)[ \t]*:[ \t]*\]\][ \t]*\r?\n(?=(?:[ \t]*\r?\n)*[ \t]*\**Scene[ \t]*\1[ \t]*\**[ \t]*:)/gim, '')
    .replace(/^[ \t]*\[\[[ \t]*(Scene[ \t]*\d+[ \t]*:)[ \t]*\]\][ \t]*$/gim, '$1');
  const headings = [...storyboard.matchAll(/\bScene[ \t]*(\d+)[ \t]*\**[ \t]*:/gi)];
  if (headings.length !== 2 || headings[0][1] !== '1' || headings[1][1] !== '2') {
    throw new StoryboardFormatError('Video Agent did not return the required two numbered scenes');
  }
  return headings.map((heading, index) => {
    const description = storyboard.slice(heading.index + heading[0].length, headings[index + 1]?.index)
      .replace(/[*`]/g, '').replace(/\s+/g, ' ').replace(/^[\s:-]+|[\s:-]+$/g, '');
    if (description.length < 3) throw new StoryboardFormatError('Video Agent returned an empty scene');
    const prompt = `${brief.visualBrief} ${description.slice(0, 350)}`;
    return {
      mode: index === 0 ? 'text' : 'image', prompt, voice: narration[index],
      ...(brief.subtitleLines && { subtitle: brief.subtitleLines[index] }), durationSeconds: 2.125,
    };
  });
}

export async function generateStoryboard(job, mediaDir, askAgent) {
  const sceneDirection = job.brief.renderMode === 'reference'
    ? 'Use the supplied product photograph for both shots, with a gentle push in and a pull out. Keep the whole product visible and preserve its design.'
    : 'The first scene is a text-to-video studio shot. The second is a close-up using the product reference image.';
  const prompt = `Create a storyboard for this verified visual brief: ${job.brief.visualBrief}. Return two plain English lines, starting with "Scene 1:" and "Scene 2:" once each. Omit Markdown, bracketed labels, and repeated headings. ${sceneDirection} Return descriptions only, without asking for confirmation or using tools.`;
  const session = `video-${job.id}-${job.attempt}`;
  for (const repair of [false, true]) {
    const result = await askAgent('video-agent', repair
      ? `${prompt}\nUse this exact layout, replacing both placeholder descriptions:\nScene 1: Wide studio shot of the product.\nScene 2: Close-up of the product from the reference image.`
      : prompt, repair ? `${session}-repair` : session);
    const suffix = repair ? '-repair' : '';
    await writeJson(join(mediaDir, `storyboard-attempt-${job.attempt}${suffix}.json`), {
      runId: result.id, response: result.text.slice(0, 3000),
    });
    try {
      return { runId: result.id, scenes: parseStoryboard(result.text, job.brief) };
    } catch (error) {
      if (repair || !(error instanceof StoryboardFormatError)) throw error;
    }
  }
}

function missing(error) {
  return error.code === 'ENOENT';
}

export async function createVideoJobs({ directory, askAgent }) {
  const enabled = process.platform === 'win32' && process.env.POC_VIDEO_WORKER === '1';
  const root = resolve(directory, 'video');
  const credentialsPath = resolve(process.env.POC_WP_VIDEO_CREDENTIALS
    ?? join(project, 'artifacts/local-integrations/wp-video-writer.local'));
  const cmsUrl = process.env.POC_WP_URL ?? 'http://127.0.0.1:18821';
  const creating = new Map();
  const retrying = new Map();
  let queue = Promise.resolve();

  function jobDir(id) {
    if (!hashes.test(id)) throw new HttpException('Video job not found', 404);
    return join(root, id);
  }

  async function load(id) {
    try {
      return await readJson(join(jobDir(id), 'job.json'));
    } catch (error) {
      if (missing(error)) throw new HttpException('Video job not found', 404);
      throw error;
    }
  }

  function save(job) {
    job.updatedAt = new Date().toISOString();
    return writeJson(join(jobDir(job.id), 'job.json'), job);
  }

  async function stage(job, status) {
    job.status = status;
    job.stages.push({ status, at: new Date().toISOString(), attempt: job.attempt });
    await save(job);
  }

  async function processJob(job) {
    const mediaDir = jobDir(job.id);
    try {
      if (!job.storyboard) {
        await stage(job, 'STORYBOARD');
        const { runId, scenes } = await generateStoryboard(job, mediaDir, askAgent);
        await writeJson(join(mediaDir, 'storyboard-agent.json'), {
          runId, title: job.brief.title, scenes, narrationSource: job.brief.narration ? 'verified brief' : 'brief description and CTA',
        });
        job.storyboardRun = runId;
        job.storyboard = scenes;
        await save(job);
      }

      const log = join(mediaDir, `attempt-${job.attempt}.log`);
      if (!job.exports) {
        const env = await localMediaTools();
        if (job.brief.renderMode === 'model' && !job.rendered) {
          await stage(job, 'RENDERING');
          const imagePath = join(mediaDir, 'product-ai.png');
          let renderMode = 'All';
          if (job.attempt > 1) {
            try {
              await stat(imagePath);
              await execute(env.POC_FFMPEG, ['-v', 'error', '-xerror', '-i', imagePath, '-frames:v', '1', '-f', 'null', '-'],
                { mediaDir, log, env, timeout: 15_000 });
              renderMode = 'Video';
            } catch (error) {
              if (!missing(error)) await writeFile(log, 'Key visual could not be verified. Rendering it again.\n', { flag: 'a' });
            }
          }
          await execute('powershell.exe', [
            '-NoProfile', '-NonInteractive',
            '-File', join(app, 'render-ai.ps1'), '-Mode', renderMode, '-MediaDir', mediaDir,
            '-VideoSize', '192', '-VideoSteps', '4',
            '-ImageBackend', process.env.POC_VIDEO_IMAGE_BACKEND ?? 'vulkan1',
            '-TextBackend', process.env.POC_VIDEO_TEXT_BACKEND ?? 'cpu',
            '-TextParamsBackend', process.env.POC_VIDEO_TEXT_PARAMS_BACKEND ?? 'cpu',
            '-VaeBackend', process.env.POC_VIDEO_VAE_BACKEND ?? 'cpu',
          ], { mediaDir, log, env, timeout: 600_000 });
          for (const asset of ['product-ai.png', 'text-scene.mp4', 'image-scene.mp4']) {
            if (!(await stat(join(mediaDir, asset))).size) throw new Error('Renderer did not produce all source media');
          }
          job.rendered = true;
          await save(job);
        }
        await stage(job, 'ASSEMBLING');
        await execute(process.execPath, [join(app, 'render-media.mjs')], {
          mediaDir, log, timeout: 240_000,
          env: {
            ...env,
            POC_MEDIA_FIXTURE: job.brief.renderMode === 'fixture' ? '1' : '0',
            POC_MEDIA_REFERENCE: job.brief.renderMode === 'reference' ? '1' : '0',
          },
        });
        const evidence = await readJson(join(mediaDir, 'export-evidence.json'));
        const referenceCut = job.brief.renderMode === 'reference';
        if (evidence.exports?.length !== 3 || (job.brief.renderMode === 'model' && (evidence.fixtureSources.length || evidence.visualSource))
          || (referenceCut && evidence.visualSource?.method !== 'reference-pan-and-zoom')) {
          throw new Error('Expected all three verified exports for the selected render mode');
        }
        job.exports = evidence.exports.map(({ ratio, file, format }) => ({
          ratio, file, duration: Number(format.duration), url: `/video-jobs/${job.id}/assets/${file}`,
        }));
        job.provenance = {
          fixture: 'ffmpeg-fixture', model: 'sd-turbo-and-wan-vace', reference: 'reference-image-and-ffmpeg',
        }[job.brief.renderMode];
        if (referenceCut) job.visualSource = evidence.visualSource;
        await save(job);
      }

      await stage(job, 'SAVING');
      job.cms = await saveVideoDraft({
        cmsUrl, credentialsPath, job, videoPath: join(mediaDir, 'product-9x16.mp4'),
      });
      await stage(job, 'DRAFT');
    } catch (error) {
      job.error = { stage: job.status, code: error.code ?? 'VIDEO_JOB_FAILED', message: error.message };
      await stage(job, 'FAILED');
    }
  }

  function enqueue(job) {
    queue = queue.then(() => processJob(job)).catch((error) => {
      console.error('Video worker could not persist a job', error.code ?? 'unknown');
    });
  }

  if (enabled) {
    await mkdir(root, { recursive: true });
    for (const id of await readdir(root)) {
      if (!hashes.test(id)) continue;
      let job;
      try {
        job = await load(id);
      } catch (error) {
        if (error instanceof HttpException && error.getStatus() === 404) continue;
        throw error;
      }
      if (stages.includes(job.status)) {
        job.error = { stage: job.status, code: 'INTERRUPTED', message: 'Worker restarted. Retry this job.' };
        await stage(job, 'INTERRUPTED');
      } else if (job.status === 'QUEUED') {
        enqueue(job);
      }
    }
  }

  return {
    async create(key, input) {
      if (!enabled) throw new HttpException('Video worker is available on the configured Windows host API', 503);
      const parsed = briefSchema.safeParse(input);
      if (!parsed.success || !/^[a-zA-Z0-9_-]{1,100}$/.test(key ?? '')) {
        throw new HttpException('Invalid video brief or idempotency key', 400);
      }
      const { referenceImageBase64, ...brief } = parsed.data;
      if (brief.renderMode === 'fixture' && process.env.POC_ALLOW_VIDEO_FIXTURES !== '1') {
        throw new HttpException('Fixture rendering is disabled', 400);
      }
      const reference = referenceImage(referenceImageBase64);
      const briefHash = createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex');
      const id = createHash('sha256').update(`video:${key}`).digest('hex').slice(0, 24);
      if (!creating.has(id)) {
        const pending = (async () => {
          try {
            return await load(id);
          } catch (error) {
            if (!(error instanceof HttpException) || error.getStatus() !== 404) throw error;
          }
          await mkdir(jobDir(id), { recursive: true, mode: 0o700 });
          if (reference) await writeFile(join(jobDir(id), 'reference.png'), reference, { mode: 0o600 });
          const job = { id, brief, briefHash, attempt: 1, stages: [] };
          job.createdAt = new Date().toISOString();
          await stage(job, 'QUEUED');
          enqueue(job);
          return job;
        })().finally(() => creating.delete(id));
        creating.set(id, pending);
      }
      const job = await creating.get(id);
      if (job.briefHash !== briefHash) throw new HttpException('Key already used for another brief', 409);
      return { jobId: id, status: job.status };
    },
    get: load,
    async retry(id) {
      if (!enabled) throw new HttpException('Video worker is unavailable', 503);
      if (creating.has(id)) throw new HttpException('Video request already processing', 409);
      if (retrying.has(id)) return retrying.get(id);
      const pending = (async () => {
        const job = await load(id);
        if (!['FAILED', 'INTERRUPTED'].includes(job.status)) throw new HttpException('This job does not need retry', 409);
        delete job.error;
        job.attempt += 1;
        await stage(job, 'QUEUED');
        enqueue(job);
        return { jobId: id, status: job.status, attempt: job.attempt };
      })().finally(() => retrying.delete(id));
      retrying.set(id, pending);
      return pending;
    },
    async approve(id) {
      const job = await load(id);
      if (job.status === 'APPROVED') return job;
      if (job.status !== 'DRAFT' || !job.cms) throw new HttpException('WordPress draft must be ready for review', 409);
      job.approvedAt = new Date().toISOString();
      await stage(job, 'APPROVED');
      return job;
    },
    async asset(id, name) {
      const type = assetTypes.get(name);
      const job = await load(id);
      if (!type || !job.exports || (name === 'product-ai.png' && !job.rendered)) {
        throw new HttpException('Video asset not found', 404);
      }
      const path = join(jobDir(id), name);
      try {
        const info = await stat(path);
        return new StreamableFile(createReadStream(path), { type, length: info.size });
      } catch (error) {
        if (missing(error)) throw new HttpException('Video asset not found', 404);
        throw error;
      }
    },
  };
}
