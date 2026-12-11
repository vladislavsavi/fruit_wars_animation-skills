// Usage:
//   node prepend_intro.mjs <mainVideoPath> <outVideoPath> [introVideoPath=./assets/intro_bumper.mp4]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

function ensureMediaToolsOnPath() {
  const ok = (cmd) => {
    const r = spawnSync(cmd, ['-version'], { stdio: 'ignore' });
    return !r.error && r.status === 0;
  };
  if (ok('ffmpeg') && ok('ffprobe')) return;

  if (process.platform === 'darwin') {
    const cur = (process.env.PATH || '').split(':').filter(Boolean);
    process.env.PATH = [...new Set(['/opt/homebrew/bin', '/usr/local/bin', ...cur])].join(':');
    if (ok('ffmpeg') && ok('ffprobe')) return;
  }

  if (process.platform === 'win32') {
    const ps = spawnSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')",
      ],
      { encoding: 'utf8' }
    );
    if (ps.status === 0 && ps.stdout) {
      const current = (process.env.PATH || '').split(';').filter(Boolean);
      const extra = ps.stdout.trim().split(';').filter(Boolean);
      process.env.PATH = [...new Set([...current, ...extra])].join(';');
    }
  }

  if (!ok('ffmpeg') || !ok('ffprobe')) {
    throw new Error('ffmpeg and ffprobe must be available on PATH.');
  }
}

function probeMedia(filePath) {
  const audioRes = spawnSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', filePath],
    { encoding: 'utf8' }
  );
  if (audioRes.status !== 0) {
    throw new Error(`ffprobe failed inspecting audio streams on ${filePath}: ${audioRes.stderr || ''}`);
  }
  const hasAudio = audioRes.stdout.trim().length > 0;

  const durRes = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8' }
  );
  if (durRes.status !== 0) {
    throw new Error(`ffprobe failed inspecting duration on ${filePath}: ${durRes.stderr || ''}`);
  }
  const duration = Number(durRes.stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`Invalid duration (${durRes.stdout.trim()}) for ${filePath}`);
  }
  return { hasAudio, duration };
}

const [mainArg, outArg, introArg] = process.argv.slice(2);
if (!mainArg || !outArg) {
  console.error('Usage: node prepend_intro.mjs <mainVideoPath> <outVideoPath> [introVideoPath=./assets/intro_bumper.mp4]');
  process.exit(1);
}

ensureMediaToolsOnPath();

const mainVideoPath = path.resolve(mainArg);
const outVideoPath = path.resolve(outArg);
const introVideoPath = path.resolve(introArg || path.join(ROOT, 'assets', 'intro_bumper.mp4'));

if (!fs.existsSync(mainVideoPath)) {
  throw new Error(`Main video not found: ${mainVideoPath}`);
}
if (!fs.existsSync(introVideoPath)) {
  throw new Error(`Intro bumper video not found: ${introVideoPath}`);
}

const introInfo = probeMedia(introVideoPath);
const mainInfo = probeMedia(mainVideoPath);

const filterParts = [
  '[0:v]scale=1080:1920:flags=bicubic,setsar=1,fps=30,format=yuv420p,setpts=PTS-STARTPTS[v0]',
  '[1:v]scale=1080:1920:flags=bicubic,setsar=1,fps=30,format=yuv420p,setpts=PTS-STARTPTS[v1]',
  introInfo.hasAudio
    ? '[0:a]aformat=sample_rates=44100:channel_layouts=stereo,asetpts=PTS-STARTPTS[a0]'
    : `anullsrc=channel_layout=stereo:sample_rate=44100,atrim=0:${introInfo.duration.toFixed(6)},asetpts=PTS-STARTPTS[a0]`,
  mainInfo.hasAudio
    ? '[1:a]aformat=sample_rates=44100:channel_layouts=stereo,asetpts=PTS-STARTPTS[a1]'
    : `anullsrc=channel_layout=stereo:sample_rate=44100,atrim=0:${mainInfo.duration.toFixed(6)},asetpts=PTS-STARTPTS[a1]`,
  '[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]',
];

fs.mkdirSync(path.dirname(outVideoPath), { recursive: true });
const inPlace = outVideoPath === mainVideoPath || outVideoPath === introVideoPath;
const targetPath = inPlace
  ? path.join(path.dirname(outVideoPath), `.prepend_tmp_${process.pid}_${path.basename(outVideoPath)}`)
  : outVideoPath;

const ff = spawnSync(
  'ffmpeg',
  [
    '-y',
    '-v', 'error',
    '-i', introVideoPath,
    '-i', mainVideoPath,
    '-filter_complex', filterParts.join(';'),
    '-map', '[v]',
    '-map', '[a]',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '17',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-movflags', '+faststart',
    targetPath,
  ],
  { stdio: 'inherit' }
);

if (ff.error || ff.status !== 0) {
  if (inPlace && fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
  throw new Error(`ffmpeg concat failed with exit code ${ff.status ?? 'unknown'}`);
}

if (inPlace) {
  fs.renameSync(targetPath, outVideoPath);
}

console.log(
  `prepended ${path.basename(introVideoPath)} (${introInfo.duration.toFixed(2)} s) + ` +
  `${path.basename(mainVideoPath)} (${mainInfo.duration.toFixed(2)} s, audio=${mainInfo.hasAudio}) -> ${outVideoPath}`
);
