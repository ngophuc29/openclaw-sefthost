import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const media = resolve(process.env.POC_MEDIA_DIR ?? 'artifacts/media');
const ffmpeg = process.env.POC_FFMPEG;
const ffprobe = process.env.POC_FFPROBE;
const piper = process.env.POC_PIPER;
const voice = process.env.POC_PIPER_VOICE;
const referenceCut = process.env.POC_MEDIA_REFERENCE === '1';
if (![ffmpeg, ffprobe, piper, voice].every(Boolean)) {
  throw new Error('Set POC_FFMPEG, POC_FFPROBE, POC_PIPER and POC_PIPER_VOICE.');
}
await mkdir(media, { recursive: true });
const scenes = [
  { voice: 'Bình giữ nhiệt S không một, dung tích năm trăm mi li lít.', file: 'text-scene.mp4' },
  { voice: 'Bình màu bạc. Xem thông tin sản phẩm.', file: 'image-scene.mp4' },
];
let referenceTitle;
if (process.env.POC_MEDIA_DIR) {
  const board = JSON.parse(await readFile(resolve(media, 'storyboard-agent.json'), 'utf8'));
  if (board.scenes?.length !== 2 || board.scenes.some((scene) => typeof scene.voice !== 'string' || !scene.voice.trim())) {
    throw new Error('The video storyboard must include narration for both scenes');
  }
  scenes.forEach((scene, index) => {
    scene.voice = board.scenes[index].voice;
    scene.subtitle = board.scenes[index].subtitle;
  });
  if (referenceCut && typeof board.title === 'string') {
    referenceTitle = board.title.replace(/\s+/gu, ' ').trim();
    if (referenceTitle) await writeFile(resolve(media, 'reference-title.txt'), referenceTitle);
  }
}

function run(executable, args, input) {
  const r = spawnSync(executable, args, {
    cwd: media, input, encoding: 'utf8', timeout: 300_000, windowsHide: true,
    maxBuffer: 2 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(`${executable}: ${(r.stderr || r.error?.message || r.stdout || '').slice(-1800)}`);
  return r.stdout;
}

function probe(file, fields) {
  return JSON.parse(run(ffprobe, [
    '-v', 'error', '-show_entries', fields, '-of', 'json', file,
  ]));
}

function timestamp(seconds) {
  const ms = Math.round(seconds * 1000);
  const hours = String(Math.floor(ms / 3_600_000)).padStart(2, '0');
  const minutes = String(Math.floor(ms / 60_000) % 60).padStart(2, '0');
  const wholeSeconds = String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  return `${hours}:${minutes}:${wholeSeconds},${String(ms % 1000).padStart(3, '0')}`;
}

async function exists(file) {
  try {
    await access(resolve(media, file));
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

const fixtureSources = [];
const visualSource = referenceCut ? {
  file: 'reference.png',
  sha256: createHash('sha256').update(await readFile(resolve(media, 'reference.png'))).digest('hex'),
  method: 'reference-pan-and-zoom',
} : undefined;
if (process.env.POC_MEDIA_FIXTURE === '1') {
  if (!await exists('text-scene.mp4')) {
    run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x233348:s=720x720:r=24:d=5',
      '-vf', 'drawtext=text=S-01  500 ml:x=(w-tw)/2:y=(h-th)/2:fontsize=58:fontcolor=white',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', 'text-fixture.mp4']);
    scenes[0].file = 'text-fixture.mp4';
    fixtureSources.push('text-to-video: rendered title card');
  }
  if (!await exists('image-scene.mp4')) {
    if (await exists('product-ai.png')) {
      run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', 'product-ai.png',
        '-vf', "zoompan=z='min(1.12,1+on*0.001)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=120:s=720x720:fps=24",
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', 'image-fixture.mp4']);
      fixtureSources.push('image-to-video: deterministic pan over generated image');
    } else {
      run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x233348:s=720x720:r=24:d=5',
        '-vf', 'drawbox=x=292:y=180:w=136:h=365:color=silver:t=fill,drawbox=x=305:y=153:w=110:h=40:color=gray:t=fill,drawtext=text=S-01:x=(w-tw)/2:y=580:fontsize=40:fontcolor=white',
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', 'image-fixture.mp4']);
      fixtureSources.push('image-to-video: product shape fixture rendered by FFmpeg');
    }
    scenes[1].file = 'image-fixture.mp4';
  }
}

let offset = 0;
const subtitles = [];
const voiceControls = referenceCut ? ['--length-scale', '1.08', '--noise-scale', '0.35', '--noise-w-scale', '0.45'] : [];
for (const [index, scene] of scenes.entries()) {
  run(piper, ['--model', voice, ...voiceControls, '--output_file', `voice-${index + 1}.wav`], scene.voice + '\n');
}
if (process.env.POC_PYTHON) {
  run(process.env.POC_PYTHON, [fileURLToPath(new URL('./transcribe.py', import.meta.url))]);
}
const transcription = await exists('subtitle-asr-evidence.json')
  ? JSON.parse(await readFile(resolve(media, 'subtitle-asr-evidence.json'), 'utf8'))
  : [];
for (const [index, scene] of scenes.entries()) {
  const speech = `voice-${index + 1}.wav`;
  const segment = `segment-${index + 1}.mp4`;
  const seconds = Number(probe(speech, 'format=duration').format.duration);
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('Piper did not produce valid narration audio');
  const duration = Math.ceil((seconds + 0.25) * 24) / 24;
  const segments = transcription.find((item) => item.source === speech)?.segments;
  const start = Math.min(Math.max(0, segments?.[0]?.start ?? 0), Math.max(0, seconds - 0.1));
  const end = Math.min(seconds, segments?.at(-1)?.end ?? seconds);
  const subtitle = (scene.subtitle ?? scene.voice).replace(/\s+/gu, ' ').trim();
  subtitles.push(`${index + 1}\n${timestamp(offset + start)} --> ${timestamp(offset + Math.max(start + 0.1, end))}\n${subtitle}\n`);
  offset += duration;
  const frames = Math.round(duration * 24);
  const travel = Math.max(frames - 1, 1);
  const zoom = index === 0 ? `1+0.07*on/${travel}` : `1.07-0.07*on/${travel}`;
  const videoInput = referenceCut ? ['-i', 'reference.png'] : ['-stream_loop', '-1', '-i', scene.file];
  // The source fits inside a 650px box, so even at 1.07x the complete image fits in the 720px canvas.
  const filter = referenceCut
    ? `scale=650:650:force_original_aspect_ratio=decrease,pad=720:720:(ow-iw)/2:(oh-ih)/2:color=0x17212b,zoompan=z='${zoom}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=${frames}:s=720x720:fps=24,setsar=1`
    : 'fps=24,scale=720:720:force_original_aspect_ratio=decrease,pad=720:720:(ow-iw)/2:(oh-ih)/2,setsar=1';
  run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...videoInput,
    '-i', speech, '-map', '0:v:0', '-map', '1:a:0', '-vf', filter,
    '-af', 'apad', '-t', String(duration), '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-ar', '48000', '-ac', '1', segment]);
}
await writeFile(resolve(media, 'subtitles.srt'), subtitles.join('\n'));
await writeFile(resolve(media, 'concat.txt'), "file 'segment-1.mp4'\nfile 'segment-2.mp4'\n");
run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'concat.txt',
  '-c', 'copy', 'master.mp4']);

const exports = [
  ['9x16', 720, 1280],
  ['16x9', 1280, 720],
  ['1x1', 720, 720],
];
const metadata = [];
for (const [ratio, width, height] of exports) {
  const file = `product-${ratio}.mp4`;
  const portrait = ratio === '9x16';
  const format = referenceCut
    ? `scale=${width}:${portrait ? 720 : 550}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:${portrait ? 226 : 72}:color=0x17212b`
    : `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=0x17212b`;
  const titleSize = referenceTitle && Math.min(portrait ? 54 : 40, Math.floor((width - 80) / referenceTitle.length));
  const title = titleSize
    ? `,drawtext=textfile=reference-title.txt:expansion=none:x=(w-tw)/2:y=${portrait ? 126 : 22}:fontsize=${titleSize}:fontcolor=white`
    : '';
  run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', 'master.mp4', '-vf',
    `${format},drawbox=x=24:y=24:w=108:h=36:color=black@0.7:t=fill,drawtext=text=DigiTech:x=32:y=34:fontsize=19:fontcolor=white${title},subtitles=subtitles.srt`,
    '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', file]);
  const result = probe(file, 'stream=width,height,codec_type,codec_name:format=duration');
  const video = result.streams?.find((stream) => stream.codec_type === 'video');
  if (video?.width !== width || video.height !== height
      || !result.streams.some((stream) => stream.codec_type === 'audio') || !(Number(result.format?.duration) > 0)) {
    throw new Error(`Invalid video or missing narration in ${file}`);
  }
  metadata.push({ ratio, file, ...result });
}
await writeFile(resolve(media, 'export-evidence.json'), JSON.stringify({ fixtureSources, visualSource, exports: metadata }, null, 2) + '\n');
console.log(JSON.stringify(metadata));
