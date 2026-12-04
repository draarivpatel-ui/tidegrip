// Renders the social preview card (docs/og-preview.png, 1200 x 630) with headless Chrome.
// Node stdlib only. Usage: node scripts/og-preview.mjs
// Env: CHROME_PATH points at a Chrome or Chromium binary when it is not in the default location.
// On macOS, keep the render off the foreground:
//   taskpolicy -c background nice -n 15 node scripts/og-preview.mjs
//
// The card markup below is served on 127.0.0.1, captured at 2x device scale and box filtered
// down to 1200 x 630, so the PNG depends only on this file, the installed fonts and the Chrome
// build. A throwaway Chrome profile in one temp folder is removed on exit, together with the
// local server, whether the run succeeds or fails.

import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateSync, deflateSync } from 'node:zlib';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUTPUT = join(ROOT, 'docs', 'og-preview.png');
const WIDTH = 1200;
const HEIGHT = 630;
const SCALE = 2;

const CARD = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>preview card</title>
<style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body { background: #102E33; color: #F6EBDD; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
  .art { position: absolute; inset: 0; width: 1200px; height: 630px; }
  .card { position: relative; box-sizing: border-box; width: 1200px; height: 630px; padding: 52px 72px 56px; display: flex; flex-direction: column; }
  .brand { display: flex; align-items: center; gap: 18px; }
  .brand svg { display: block; width: 60px; height: 60px; }
  .brand span { font-size: 30px; font-weight: 700; letter-spacing: -0.01em; white-space: nowrap; }
  .brand i { font-style: normal; font-weight: 500; }
  .url { position: absolute; top: 66px; right: 72px; font: 500 21px ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace; white-space: nowrap; }
  h1 { margin: 40px 0 0; max-width: 670px; font-size: 72px; line-height: 1.05; font-weight: 800; letter-spacing: -0.035em; }
  h1 em { font-style: normal; }
  .lede { margin: 24px 0 0; max-width: 650px; font-size: 28px; line-height: 1.4; color: #B9CFCC; }
  .chips { display: flex; flex-wrap: wrap; gap: 12px; margin-top: auto; max-width: 690px; }
  .chip { padding: 9px 18px; border: 1.5px solid #2C5A60; border-radius: 999px; background: #14383E; color: #D8E6E2; font-size: 20px; font-weight: 600; }
</style>
</head>
<body>
<svg class="art" viewBox="0 0 1200 630" aria-hidden="true">
  <defs>
    <linearGradient id="tg-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#F3B38A"/><stop offset="0.34" stop-color="#D9785F"/><stop offset="0.6" stop-color="#7A5A63"/><stop offset="0.82" stop-color="#1F5560"/><stop offset="1" stop-color="#173F47"/>
    </linearGradient>
    <clipPath id="tg-frame"><rect x="800" y="120" width="328" height="442" rx="18"/></clipPath>
  </defs>
  <rect x="800" y="120" width="328" height="442" rx="18" fill="url(#tg-sky)"/>
  <g clip-path="url(#tg-frame)">
    <circle cx="880" cy="196" r="40" fill="#F3B38A" fill-opacity="0.18"/>
    <circle cx="880" cy="196" r="26" fill="#F6EBDD"/>
    <path d="M1004 120H1128V562H1036L1052 502L1026 442L1046 382L1020 322L1040 262L1016 202L1032 152Z" fill="#1A2C31"/>
    <path d="M1032 152L1016 202L1040 262L1020 322L1046 382L1026 442L1052 502L1036 562" fill="none" stroke="#2C4A50" stroke-width="3" stroke-linejoin="round"/>
    <g fill="#F6EBDD"><rect x="1043" y="191" width="18" height="10" rx="5"/><rect x="1019" y="251" width="18" height="10" rx="5"/><rect x="1039" y="311" width="18" height="10" rx="5"/><rect x="1021" y="371" width="18" height="10" rx="5"/><rect x="1041" y="431" width="18" height="10" rx="5"/><rect x="1027" y="489" width="18" height="10" rx="5"/></g>
    <polyline points="1023.7,343.9 1015.2,343.1 1006.8,341.4 998.6,338.9 990.7,335.7 983.1,331.7 976,327 969.4,321.6 963.3,315.6 957.8,309.1 953,302 948.9,294.5 945.5,286.7 942.9,278.5 941.1,270.2" fill="none" stroke="#F6EBDD" stroke-opacity="0.7" stroke-width="2.5" stroke-dasharray="2 9" stroke-linecap="round"/>
    <path d="M1028 256L969.4 321.6" stroke="#F6EBDD" stroke-width="3" stroke-linecap="round"/>
    <circle cx="969.4" cy="321.6" r="12" fill="#F3B38A" stroke="#102E33" stroke-width="3"/>
    <path d="M800 562L800,484 808,486 816,487.7 824,488.8 832,489 840,488.3 848,486.9 856,485 864,482.9 872,481 880,479.6 888,479 896,479.3 904,480.4 912,482.1 920,484.2 928,486.2 936,487.8 944,488.8 952,488.9 960,488.2 968,486.8 976,484.8 984,482.7 992,480.9 1000,479.5 1008,479 1016,479.3 1024,480.5 1032,482.3 1040,484.3 1048,486.3 1056,487.9 1064,488.9 1072,488.9 1080,488.1 1088,486.6 1096,484.6 1104,482.6 1112,480.7 1120,479.5 1128,479L1128 562Z" fill="#2A6B72"/>
    <path d="M800 562L800,504 808,506.5 816,508.5 824,509.7 832,510 840,509.2 848,507.5 856,505.2 864,502.7 872,500.4 880,498.7 888,498 896,498.3 904,499.7 912,501.7 920,504.2 928,506.6 936,508.6 944,509.8 952,509.9 960,509.1 968,507.3 976,505 984,502.5 992,500.2 1000,498.6 1008,498 1016,498.4 1024,499.8 1032,501.9 1040,504.4 1048,506.8 1056,508.7 1064,509.8 1072,509.9 1080,509 1088,507.1 1096,504.8 1104,502.3 1112,500.1 1120,498.6 1128,498L1128 562Z" fill="#1F5560"/>
    <path d="M800 562L800,526 808,528.9 816,531.2 824,532.7 832,533 840,532 848,530 856,527.4 864,524.4 872,521.8 880,519.9 888,519 896,519.4 904,520.9 912,523.3 920,526.2 928,529.1 936,531.4 944,532.7 952,532.9 960,531.9 968,529.9 976,527.1 984,524.2 992,521.6 1000,519.8 1008,519 1016,519.5 1024,521.1 1032,523.6 1040,526.5 1048,529.3 1056,531.5 1064,532.8 1072,532.9 1080,531.8 1088,529.7 1096,526.9 1104,524 1112,521.4 1120,519.7 1128,519L1128 562Z" fill="#163F46"/>
  </g>
  <rect x="800" y="120" width="328" height="442" rx="18" fill="none" stroke="rgba(243,179,138,0.4)" stroke-width="2"/>
</svg>
<main class="card">
  <div class="brand">
    <svg viewBox="0 0 60 60" aria-hidden="true"><defs><linearGradient id="tg-mark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3B38A"/><stop offset="1" stop-color="#D9785F"/></linearGradient></defs><rect width="60" height="60" rx="14" fill="url(#tg-mark)"/><circle cx="30" cy="20" r="7" fill="none" stroke="#102E33" stroke-width="4"/><path d="M30 27V46" stroke="#102E33" stroke-width="4" stroke-linecap="round"/></svg>
    <span>Tidegrip</span>
  </div>
  <span class="url">aariv.xyz/tidegrip</span>
  <h1>Hold to swing higher. <em style="color:#F3B38A">Let go to fly.</em></h1>
  <p class="lede">A one-button vertical climber: time each swing, chain the holds, and outclimb the rising tide before it catches you.</p>
  <div class="chips">
    <span class="chip">One button</span>
    <span class="chip">Seeded deterministic cliffs</span>
    <span class="chip">Fixed-step 60 Hz physics</span>
    <span class="chip">Art and audio drawn in code</span>
    <span class="chip">Keyboard and touch</span>
  </div>
</main>
</body>
</html>`;

/* ---------- PNG codec (8 bit RGB and RGBA, no interlacing) ---------- */

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function decodePng(buf) {
  if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG file');
  let width = 0;
  let height = 0;
  let channels = 0;
  const idat = [];
  for (let offset = 8; offset + 12 <= buf.length;) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    if (crc32(buf.subarray(offset + 4, offset + 8 + length)) !== buf.readUInt32BE(offset + 8 + length)) {
      throw new Error(`corrupt ${type} chunk`);
    }
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const depth = data[8];
      const colorType = data[9];
      if (depth !== 8 || (colorType !== 2 && colorType !== 6)) throw new Error(`unsupported PNG format: depth ${depth}, type ${colorType}`);
      if (data[10] !== 0 || data[11] !== 0 || data[12] !== 0) throw new Error('unsupported PNG compression, filter or interlace');
      channels = colorType === 2 ? 3 : 4;
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = Buffer.alloc(height * stride);
  let pos = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[pos];
    pos += 1;
    const row = pixels.subarray(y * stride, (y + 1) * stride);
    const prior = y ? pixels.subarray((y - 1) * stride, y * stride) : null;
    raw.copy(row, 0, pos, pos + stride);
    pos += stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? row[x - channels] : 0;
      const up = prior ? prior[x] : 0;
      const corner = prior && x >= channels ? prior[x - channels] : 0;
      if (filter === 1) row[x] = (row[x] + left) & 0xff;
      else if (filter === 2) row[x] = (row[x] + up) & 0xff;
      else if (filter === 3) row[x] = (row[x] + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) row[x] = (row[x] + paeth(left, up, corner)) & 0xff;
      else if (filter !== 0) throw new Error(`unsupported PNG filter ${filter}`);
    }
  }
  return { width, height, channels, pixels };
}

function encodePng({ width, height, channels, pixels }) {
  const stride = width * channels;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = channels === 3 ? 2 : 6;
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* Averages each SCALE x SCALE block. Colors are weighted by alpha so transparent edges stay clean. */
function downsample(image) {
  const { channels, pixels } = image;
  const width = image.width / SCALE;
  const height = image.height / SCALE;
  const opaque = channels === 3 || !pixels.some((v, i) => i % 4 === 3 && v !== 255);
  const outChannels = opaque ? 3 : 4;
  const out = Buffer.alloc(width * height * outChannels);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let dy = 0; dy < SCALE; dy += 1) {
        for (let dx = 0; dx < SCALE; dx += 1) {
          const i = ((y * SCALE + dy) * image.width + x * SCALE + dx) * channels;
          const alpha = channels === 4 ? pixels[i + 3] : 255;
          r += pixels[i] * alpha;
          g += pixels[i + 1] * alpha;
          b += pixels[i + 2] * alpha;
          a += alpha;
        }
      }
      const o = (y * width + x) * outChannels;
      out[o] = Math.round(r / a);
      out[o + 1] = Math.round(g / a);
      out[o + 2] = Math.round(b / a);
      if (outChannels === 4) out[o + 3] = Math.round(a / (SCALE * SCALE));
    }
  }
  return { width, height, channels: outChannels, pixels: out };
}

/* ---------- Capture ---------- */

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('Chrome not found; set CHROME_PATH to a Chrome or Chromium binary');
  return found;
}

function serveCard(html) {
  const body = Buffer.from(html, 'utf8');
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-length': body.length });
    res.end(body);
  });
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolvePromise({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

function capture(url, workDir) {
  const shot = join(workDir, 'capture.png');
  const args = [
    '--headless=new',
    `--user-data-dir=${join(workDir, 'profile')}`,
    `--screenshot=${shot}`,
    `--window-size=${WIDTH},${HEIGHT}`,
    `--force-device-scale-factor=${SCALE}`,
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-sync',
    '--disable-background-networking',
    '--disable-component-update',
    '--metrics-recording-only',
    '--mute-audio',
    '--lang=en-US',
    '--virtual-time-budget=2000',
    '--run-all-compositor-stages-before-draw',
    url,
  ];
  return new Promise((resolvePromise, reject) => {
    const chrome = spawn(findChrome(), args, { stdio: 'ignore' });
    const timer = setTimeout(() => {
      chrome.kill('SIGKILL');
      reject(new Error('Chrome capture timed out'));
    }, 60000);
    chrome.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    chrome.once('exit', (code) => {
      clearTimeout(timer);
      if (code === 0 && existsSync(shot)) resolvePromise(readFileSync(shot));
      else reject(new Error(`Chrome capture failed (exit ${code})`));
    });
  });
}

async function main() {
  const workDir = mkdtempSync(join(tmpdir(), 'og-preview-'));
  let handle = null;
  try {
    handle = await serveCard(CARD);
    const shot = await capture(handle.url, workDir);
    const image = decodePng(shot);
    if (image.width !== WIDTH * SCALE || image.height !== HEIGHT * SCALE) {
      throw new Error(`captured ${image.width}x${image.height}, expected ${WIDTH * SCALE}x${HEIGHT * SCALE}`);
    }
    const png = encodePng(downsample(image));
    mkdirSync(dirname(OUTPUT), { recursive: true });
    writeFileSync(OUTPUT, png);
    console.log(`${OUTPUT} ${WIDTH}x${HEIGHT} ${png.length} bytes sha256 ${createHash('sha256').update(png).digest('hex')}`);
  } finally {
    if (handle) {
      handle.server.closeAllConnections();
      await new Promise((done) => handle.server.close(done));
    }
    rmSync(workDir, { recursive: true, force: true });
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => process.exit(130));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
