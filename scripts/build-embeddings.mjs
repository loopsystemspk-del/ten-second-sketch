import fs from 'node:fs';
import path from 'node:path';
import { AutoTokenizer, CLIPTextModelWithProjection, env } from '@huggingface/transformers';
import { buildAllDays, SCRIBBLE_ANCHORS, START_DATE } from './prompts-seed.mjs';

env.cacheDir = '/workspace/ten-second-sketch/.model-cache';

const OUT_DIR = '/workspace/ten-second-sketch/public/data';
const DAYS_DIR = path.join(OUT_DIR, 'days');
fs.mkdirSync(DAYS_DIR, { recursive: true });

console.log('Loading CLIP text encoder (Xenova/clip-vit-base-patch32, q8)...');
const [tokenizer, textModel] = await Promise.all([
  AutoTokenizer.from_pretrained('Xenova/clip-vit-base-patch32'),
  CLIPTextModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32', { dtype: 'q8' }),
]);

function normalize(vec) {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
  return out;
}

// Quantize unit-normalized 512-dim float32 vector to Int8 + scale (max error < 0.0015, 512 bytes/vector!)
function quantizeInt8(vec) {
  let maxAbs = 0;
  for (let i = 0; i < vec.length; i++) {
    const a = Math.abs(vec[i]);
    if (a > maxAbs) maxAbs = a;
  }
  const scale = maxAbs / 127 || 1;
  const bytes = new Uint8Array(vec.length);
  for (let i = 0; i < vec.length; i++) {
    const q = Math.max(-127, Math.min(127, Math.round(vec[i] / scale)));
    bytes[i] = q & 0xff;
  }
  return {
    s: +scale.toFixed(6),
    b: Buffer.from(bytes).toString('base64'),
  };
}

const cache = new Map();
async function embedText(text) {
  if (cache.has(text)) return cache.get(text);
  const templates = [
    `a quick black and white sketch of ${text}`,
    `a simple doodle of ${text}`,
    `a line drawing of ${text}`,
    `${text}`,
  ];
  const inputs = tokenizer(templates, { padding: true, truncation: true });
  const { text_embeds } = await textModel(inputs);
  const dim = text_embeds.dims[1];
  const avg = new Float32Array(dim);
  for (let t = 0; t < templates.length; t++) {
    const slice = text_embeds.data.subarray(t * dim, (t + 1) * dim);
    const n = normalize(slice);
    for (let i = 0; i < dim; i++) avg[i] += n[i];
  }
  const vec = normalize(avg);
  const q = quantizeInt8(vec);
  cache.set(text, q);
  return q;
}

const days = buildAllDays();
console.log(`Embedding ${days.length} days (${days.length * 7} prompts)...`);

// Pre-embed scribble anchors
const anchors = [];
for (const a of SCRIBBLE_ANCHORS) {
  anchors.push({ label: a, emb: await embedText(a) });
}

let totalBytes = 0;
for (const day of days) {
  const promptsOut = [];
  for (const item of day.prompts) {
    const targetEmb = await embedText(item.prompt);
    const decoysOut = [];
    for (const d of item.decoys) {
      decoysOut.push({ label: d, emb: await embedText(d) });
    }
    promptsOut.push({
      prompt: item.prompt,
      emb: targetEmb,
      decoys: decoysOut,
    });
  }
  const payload = {
    dayNumber: day.dayNumber,
    date: day.date,
    anchors,
    prompts: promptsOut,
  };
  const json = JSON.stringify(payload);
  totalBytes += json.length;
  fs.writeFileSync(path.join(DAYS_DIR, `${day.date}.json`), json);
}

const manifest = {
  startDate: START_DATE,
  totalDays: days.length,
  dates: days.map(d => d.date),
  model: 'Xenova/clip-vit-base-patch32',
  dtype: 'q8',
  dim: 512,
};
fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

console.log(`Done! ${cache.size} unique texts embedded. ${days.length} day files written. Avg file size: ${(totalBytes / days.length / 1024).toFixed(1)} KB`);
