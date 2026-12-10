// Usage:
//   node render_intro.mjs                                   -> renders ./assets/intro_bumper.mp4 (1080x1920, 30 fps, 2.80 s)
//   node render_intro.mjs video [outPath] [fps]             -> renders intro bumper mp4 (default ./assets/intro_bumper.mp4, 30)
//   node render_intro.mjs stills 0.22,0.67,1.12,1.57,2.30 <outDir> -> saves PNG stills into <outDir>
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const W = 1080;
const H = 1920;

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.m4a': 'audio/mp4',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

function ensureFfmpegOnPath() {
  const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (!probe.error && probe.status === 0) return;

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

  const recheck = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (recheck.error || recheck.status !== 0) {
    throw new Error('ffmpeg was not found on PATH.');
  }
}

const args = process.argv.slice(2);
const mode = args[0] || 'video';
if (mode !== 'stills') ensureFfmpegOnPath();

const server = http.createServer((req, res) => {
  let reqPath;
  try {
    reqPath = path.posix.normalize('/' + decodeURIComponent(req.url.split('?')[0]));
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }
  if (reqPath === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }
  const p = path.resolve(ROOT, '.' + reqPath);
  if (p.includes('\0') || (p !== ROOT && !p.startsWith(ROOT + path.sep))) {
    res.writeHead(403);
    res.end();
    return;
  }
  fs.readFile(p, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'content-type': MIME_TYPES[path.extname(p)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(0, '127.0.0.1');

if (!server.listening) {
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
}
const port = server.address().port;

const GL = process.env.GL === 'swiftshader'
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--enable-gpu'];
const BR = process.env.ANIM_BROWSER || (process.platform === 'win32' ? 'chrome' : 'bundled');
const launch = (br) =>
  chromium.launch({
    ...(br === 'bundled' ? {} : { channel: br }),
    args: [...GL, '--ignore-gpu-blocklist'],
  });

const browser = await launch(BR).catch((err) => {
  if (process.env.ANIM_BROWSER || BR === 'bundled') throw err;
  console.log(`[render_intro] could not start ${BR}; using Playwright's Chromium`);
  return launch('bundled');
});

try {
  const page = await browser.newPage({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text());
  });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));

  await page.goto(`http://127.0.0.1:${port}/intro.html?render=1`);
  await page.waitForFunction(() => window.renderAt && window.ready);
  await page.evaluate(() => window.ready);

  const shot = () => page.screenshot({ clip: { x: 0, y: 0, width: W, height: H }, type: 'png' });

  if (mode === 'stills') {
    const timesArg = args[1] || '0.22,0.67,1.12,1.57,2.30';
    const outDir = path.resolve(args[2] || path.join(ROOT, 'stills_intro'));
    fs.mkdirSync(outDir, { recursive: true });
    for (const t of timesArg.split(',').map((s) => Number(s.trim())).filter(Number.isFinite)) {
      const t0 = Date.now();
      await page.evaluate((ts) => window.renderAt(ts), t);
      const outFile = path.join(outDir, `t_${t.toFixed(2)}.png`);
      fs.writeFileSync(outFile, await shot());
      console.log('still', t.toFixed(2), outFile, Date.now() - t0, 'ms');
    }
  } else {
    const outArg = mode === 'video' ? args[1] : mode;
    const fpsArg = mode === 'video' ? args[2] : args[1];
    const outPath = path.resolve(outArg || path.join(ROOT, 'assets', 'intro_bumper.mp4'));
    const fps = Number(fpsArg || 30);
    const dur = await page.evaluate(() => window.DURATION);
    const totalFrames = Math.round(dur * fps);

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const ff = spawn(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
        '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
        '-shortest',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k',
        outPath,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] }
    );

    const ffDone = new Promise((resolve, reject) => {
      ff.once('error', reject);
      ff.once('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with code ${code}`));
      });
    });

    const t0 = Date.now();
    for (let n = 0; n < totalFrames; n++) {
      await page.evaluate((ts) => window.renderAt(ts), n / fps);
      const buf = await shot();
      if (!ff.stdin.write(buf)) {
        await new Promise((resolve) => ff.stdin.once('drain', resolve));
      }
      if (n % 30 === 0 || n === totalFrames - 1) {
        console.log(`frame ${n + 1}/${totalFrames} (${((Date.now() - t0) / (n + 1)).toFixed(0)} ms/frame)`);
      }
    }
    ff.stdin.end();
    await ffDone;
    console.log(`wrote ${outPath} (${totalFrames} frames @ ${fps} fps, ${dur.toFixed(2)} s)`);
  }
} finally {
  await browser.close();
  server.close();
}
