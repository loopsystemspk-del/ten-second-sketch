import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const PUBLIC_DIR = '/workspace/ten-second-sketch/public';
const SHOTS_DIR = '/workspace/ten-second-sketch-shots';
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/`;
console.log('Local server:', baseUrl);

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
});

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
});

const page = await context.newPage();
let modelBytes = 0;
page.on('response', (resp) => {
  const u = resp.url();
  if (u.includes('huggingface.co') || u.includes('hf.co')) {
    const len = Number(resp.headers()['content-length'] || 0);
    if (len > 0) modelBytes += len;
  }
});
page.on('pageerror', (e) => console.error('PAGEERROR:', e.message));

const tNav = Date.now();
await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#btn-play');

// Wait for CLIP vision model to finish loading
console.log('Waiting for CLIP vision model in browser...');
await page.waitForFunction(() => window.__TSS__?.judge?.ready === true, null, { timeout: 120000 });
const loadSec = ((Date.now() - tNav) / 1000).toFixed(1);
console.log(`CLIP vision ready in ${loadSec}s! Downloaded ~${(modelBytes / 1e6).toFixed(1)} MB`);

await page.screenshot({ path: path.join(SHOTS_DIR, '01-home-mobile.png') });

// Helper to draw strokes onto canvas by normalized [0..1] polylines
async function drawStrokes(strokes) {
  const box = await page.locator('#draw-canvas').boundingBox();
  for (const stroke of strokes) {
    const [x0, y0] = stroke[0];
    await page.mouse.move(box.x + x0 * box.width, box.y + y0 * box.height);
    await page.mouse.down();
    for (let i = 1; i < stroke.length; i++) {
      const [x, y] = stroke[i];
      await page.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: 3 });
    }
    await page.mouse.up();
  }
}

// Strokes for Day 1's 7 prompts:
// 1. a sad fridge, 2. a cat wearing sunglasses, 3. a haunted toaster,
// 4. a pizza in space, 5. a penguin on a skateboard, 6. a crying volcano, 7. a ghost drinking coffee
const SKETCHES = [
  // 1. a sad fridge (tall box + freezer line + handles + sad face)
  [
    [[0.30, 0.14], [0.70, 0.14], [0.70, 0.86], [0.30, 0.86], [0.30, 0.14]],
    [[0.30, 0.40], [0.70, 0.40]],
    [[0.62, 0.22], [0.62, 0.34]],
    [[0.62, 0.48], [0.62, 0.64]],
    [[0.43, 0.54], [0.43, 0.56]],
    [[0.55, 0.54], [0.55, 0.56]],
    [[0.41, 0.70], [0.49, 0.63], [0.57, 0.70]],
    [[0.43, 0.60], [0.41, 0.65]],
  ],
  // 2. a cat wearing sunglasses (round head + triangle ears + dark glasses + whiskers)
  [
    [[0.50, 0.30], [0.70, 0.38], [0.74, 0.58], [0.65, 0.75], [0.50, 0.78], [0.35, 0.75], [0.26, 0.58], [0.30, 0.38], [0.50, 0.30]],
    [[0.31, 0.38], [0.28, 0.16], [0.44, 0.31]],
    [[0.69, 0.38], [0.72, 0.16], [0.56, 0.31]],
    // Sunglasses
    [[0.32, 0.48], [0.48, 0.48], [0.46, 0.57], [0.34, 0.57], [0.32, 0.48]],
    [[0.52, 0.48], [0.68, 0.48], [0.66, 0.57], [0.54, 0.57], [0.52, 0.48]],
    [[0.48, 0.51], [0.52, 0.51]],
    // Whiskers & mouth
    [[0.18, 0.58], [0.34, 0.61]],
    [[0.18, 0.65], [0.34, 0.65]],
    [[0.82, 0.58], [0.66, 0.61]],
    [[0.82, 0.65], [0.66, 0.65]],
    [[0.46, 0.66], [0.50, 0.69], [0.54, 0.66]],
  ],
  // 3. a haunted toaster (toaster box + toast popping + ghost above)
  [
    [[0.26, 0.52], [0.74, 0.52], [0.76, 0.84], [0.24, 0.84], [0.26, 0.52]],
    [[0.75, 0.64], [0.84, 0.64]],
    [[0.35, 0.52], [0.35, 0.36], [0.65, 0.36], [0.65, 0.52]],
    // Ghost floating out
    [[0.42, 0.34], [0.42, 0.18], [0.50, 0.12], [0.58, 0.18], [0.58, 0.34]],
    [[0.47, 0.21], [0.47, 0.23]],
    [[0.53, 0.21], [0.53, 0.23]],
  ],
  // 4. a pizza in space (big pizza slice + pepperonis + ringed planet + stars)
  [
    [[0.50, 0.24], [0.76, 0.74], [0.24, 0.74], [0.50, 0.24]],
    [[0.24, 0.74], [0.50, 0.80], [0.76, 0.74]],
    [[0.48, 0.48], [0.52, 0.48], [0.52, 0.52], [0.48, 0.52], [0.48, 0.48]],
    [[0.40, 0.62], [0.44, 0.62], [0.44, 0.66], [0.40, 0.66], [0.40, 0.62]],
    [[0.57, 0.62], [0.61, 0.62], [0.61, 0.66], [0.57, 0.66], [0.57, 0.62]],
    // Saturn & stars
    [[0.18, 0.24], [0.26, 0.24], [0.22, 0.18], [0.18, 0.24]],
    [[0.12, 0.24], [0.32, 0.21]],
    [[0.80, 0.22], [0.84, 0.26]],
    [[0.84, 0.22], [0.80, 0.26]],
  ],
  // 5. a penguin on a skateboard (penguin oval + beak + flippers + skateboard with 2 wheels)
  [
    [[0.50, 0.18], [0.64, 0.30], [0.66, 0.62], [0.50, 0.70], [0.34, 0.62], [0.36, 0.30], [0.50, 0.18]],
    [[0.46, 0.28], [0.46, 0.30]],
    [[0.54, 0.28], [0.54, 0.30]],
    [[0.47, 0.34], [0.53, 0.34], [0.50, 0.40], [0.47, 0.34]],
    [[0.34, 0.42], [0.22, 0.54]],
    [[0.66, 0.42], [0.78, 0.54]],
    // Skateboard
    [[0.22, 0.74], [0.78, 0.74]],
    [[0.34, 0.78], [0.38, 0.82], [0.34, 0.86], [0.30, 0.82], [0.34, 0.78]],
    [[0.66, 0.78], [0.70, 0.82], [0.66, 0.86], [0.62, 0.82], [0.66, 0.78]],
  ],
  // 6. a crying volcano (volcano cone + lava + sad face + tear)
  [
    [[0.16, 0.84], [0.40, 0.42], [0.60, 0.42], [0.84, 0.84], [0.16, 0.84]],
    [[0.44, 0.40], [0.36, 0.22]],
    [[0.50, 0.40], [0.50, 0.16]],
    [[0.56, 0.40], [0.64, 0.22]],
    [[0.44, 0.62], [0.44, 0.64]],
    [[0.56, 0.62], [0.56, 0.64]],
    [[0.42, 0.76], [0.50, 0.70], [0.58, 0.76]],
  ],
  // 7. a ghost drinking coffee (ghost sheet + eyes + coffee mug with handle + steam)
  [
    [[0.24, 0.78], [0.26, 0.30], [0.42, 0.16], [0.58, 0.30], [0.60, 0.78], [0.50, 0.70], [0.42, 0.78], [0.34, 0.70], [0.24, 0.78]],
    [[0.36, 0.36], [0.36, 0.39]],
    [[0.48, 0.36], [0.48, 0.39]],
    // Coffee mug
    [[0.64, 0.48], [0.82, 0.48], [0.82, 0.70], [0.64, 0.70], [0.64, 0.48]],
    [[0.82, 0.53], [0.90, 0.56], [0.90, 0.64], [0.82, 0.66]],
    [[0.70, 0.42], [0.72, 0.34]],
    [[0.76, 0.42], [0.78, 0.34]],
  ],
];

await page.click('#btn-play');
await page.waitForSelector('#screen-play.active');

const roundLogs = [];
for (let i = 0; i < 7; i++) {
  const prompt = await page.textContent('#prompt-text');
  await drawStrokes(SKETCHES[i]);
  if (i === 0) {
    await page.screenshot({ path: path.join(SHOTS_DIR, '02-drawing-mobile.png') });
  }
  await page.click('#btn-done-early');
  await page.waitForSelector('#screen-reveal.active', { timeout: 30000 });
  const score = await page.textContent('#reveal-score');
  const guess = await page.textContent('#reveal-guess-pill');
  const quip = await page.textContent('#reveal-quip');
  roundLogs.push({ round: i + 1, prompt, score: Number(score), guess, quip });
  if (i === 0) {
    await page.screenshot({ path: path.join(SHOTS_DIR, '03-reveal-mobile.png') });
  }
  await page.click('#btn-next-round');
  if (i < 6) await page.waitForSelector('#screen-play.active');
}

await page.waitForSelector('#screen-end.active');
const total = await page.textContent('#end-total-score');
const tier = await page.textContent('#end-tier');
await page.screenshot({ path: path.join(SHOTS_DIR, '04-end-mobile.png'), fullPage: true });

console.log('=== E2E RESULTS ===');
for (const r of roundLogs) {
  console.log(`  #${r.round} "${r.prompt}" -> ${r.score}/100 | ${r.guess}`);
}
console.log(`TOTAL: ${total}/700 | ${tier}`);

await browser.close();
server.close();
