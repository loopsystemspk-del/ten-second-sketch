import { AutoTokenizer, CLIPTextModelWithProjection, AutoProcessor, CLIPVisionModelWithProjection, RawImage, env } from '@huggingface/transformers';
import sharp from 'sharp';

env.cacheDir = '/workspace/ten-second-sketch/.model-cache';

console.log('Loading CLIP text & vision models (q8)...');
const t0 = Date.now();
const [tokenizer, textModel, processor, visionModel] = await Promise.all([
  AutoTokenizer.from_pretrained('Xenova/clip-vit-base-patch32'),
  CLIPTextModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32', { dtype: 'q8' }),
  AutoProcessor.from_pretrained('Xenova/clip-vit-base-patch32'),
  CLIPVisionModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32', { dtype: 'q8' }),
]);
console.log('Loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's');

function normalize(vec) {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
  return out;
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

async function embedPrompt(prompt) {
  const templates = [
    `a quick black and white sketch of ${prompt}`,
    `a simple doodle of ${prompt}`,
    `a line drawing of ${prompt}`,
    `${prompt}`,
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
  return normalize(avg);
}

async function embedSvg(svg) {
  const pngBuf = await sharp(Buffer.from(svg)).resize(224, 224).flatten({ background: '#ffffff' }).raw().toBuffer({ resolveWithObject: true });
  const img = new RawImage(new Uint8ClampedArray(pngBuf.data), pngBuf.info.width, pngBuf.info.height, pngBuf.info.channels);
  const inputs = await processor(img);
  const { image_embeds } = await visionModel(inputs);
  return normalize(image_embeds.data);
}

const tests = [
  {
    name: 'a sad fridge',
    decoys: ['a happy toaster', 'a flying bicycle', 'a sleepy cactus', 'a pizza slice', 'a haunted house', 'a rubber duck', 'a volcano'],
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="224" height="224" viewBox="0 0 224 224">
      <rect width="224" height="224" fill="white"/>
      <rect x="65" y="30" width="94" height="164" rx="10" fill="none" stroke="black" stroke-width="6"/>
      <line x1="65" y1="90" x2="159" y2="90" stroke="black" stroke-width="5"/>
      <line x1="142" y1="50" x2="142" y2="75" stroke="black" stroke-width="5" stroke-linecap="round"/>
      <line x1="142" y1="108" x2="142" y2="142" stroke="black" stroke-width="5" stroke-linecap="round"/>
      <circle cx="95" cy="122" r="5" fill="black"/>
      <circle cx="122" cy="122" r="5" fill="black"/>
      <path d="M 92 152 Q 108 136 124 152" fill="none" stroke="black" stroke-width="5" stroke-linecap="round"/>
      <path d="M 93 133 Q 89 141 93 144 Q 97 141 93 133" fill="black"/>
    </svg>`,
  },
  {
    name: 'a cat',
    decoys: ['a bicycle', 'a refrigerator', 'a sailboat', 'a hamburger', 'a guitar', 'a rocket ship', 'a toothbrush'],
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="224" height="224" viewBox="0 0 224 224">
      <rect width="224" height="224" fill="white"/>
      <circle cx="112" cy="118" r="52" fill="none" stroke="black" stroke-width="6"/>
      <polyline points="68,88 64,38 98,70" fill="none" stroke="black" stroke-width="6" stroke-linejoin="round"/>
      <polyline points="156,88 160,38 126,70" fill="none" stroke="black" stroke-width="6" stroke-linejoin="round"/>
      <circle cx="94" cy="108" r="5" fill="black"/>
      <circle cx="130" cy="108" r="5" fill="black"/>
      <polygon points="106,120 118,120 112,128" fill="black"/>
      <path d="M 98 134 Q 105 142 112 134 Q 119 142 126 134" fill="none" stroke="black" stroke-width="4"/>
      <line x1="42" y1="115" x2="75" y2="120" stroke="black" stroke-width="4"/>
      <line x1="42" y1="130" x2="75" y2="128" stroke="black" stroke-width="4"/>
      <line x1="182" y1="115" x2="149" y2="120" stroke="black" stroke-width="4"/>
      <line x1="182" y1="130" x2="149" y2="128" stroke="black" stroke-width="4"/>
    </svg>`,
  },
  {
    name: 'a volcano',
    decoys: ['a birthday cake', 'a coffee mug', 'a penguin', 'a grand piano', 'a wristwatch', 'a skateboard', 'a cactus'],
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="224" height="224" viewBox="0 0 224 224">
      <rect width="224" height="224" fill="white"/>
      <path d="M 30 190 L 90 95 L 134 95 L 194 190 Z" fill="none" stroke="black" stroke-width="6" stroke-linejoin="round"/>
      <path d="M 95 95 Q 105 115 112 98 Q 120 118 130 95" fill="none" stroke="black" stroke-width="5"/>
      <path d="M 112 90 Q 95 55 70 60" fill="none" stroke="black" stroke-width="5"/>
      <path d="M 112 90 Q 125 45 155 55" fill="none" stroke="black" stroke-width="5"/>
      <path d="M 112 90 Q 112 45 110 28" fill="none" stroke="black" stroke-width="5"/>
      <circle cx="80" cy="40" r="10" fill="none" stroke="black" stroke-width="4"/>
      <circle cx="140" cy="35" r="12" fill="none" stroke="black" stroke-width="4"/>
    </svg>`,
  },
  {
    name: 'random scribble (should lose to a sad fridge)',
    trueLabel: 'a sad fridge',
    decoys: ['a happy toaster', 'a flying bicycle', 'a sleepy cactus', 'a pizza slice', 'a haunted house', 'a rubber duck', 'a volcano'],
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="224" height="224" viewBox="0 0 224 224">
      <rect width="224" height="224" fill="white"/>
      <path d="M 30 40 Q 180 20 50 180 T 190 90 Q 80 120 160 190" fill="none" stroke="black" stroke-width="5"/>
    </svg>`,
  },
];

for (const tc of tests) {
  const target = tc.trueLabel || tc.name;
  const labels = [target, ...tc.decoys, 'random meaningless scribbles', 'a blank empty page'];
  const textVecs = await Promise.all(labels.map(embedPrompt));
  const imgVec = await embedSvg(tc.svg);
  const sims = textVecs.map(v => dot(imgVec, v));
  const temp = 25;
  const maxS = Math.max(...sims);
  const exps = sims.map(s => Math.exp((s - maxS) * temp));
  const sumExp = exps.reduce((a, b) => a + b, 0);
  const probs = exps.map(e => e / sumExp);
  const ranked = labels.map((l, i) => ({ label: l, sim: +sims[i].toFixed(3), prob: +(probs[i] * 100).toFixed(1) })).sort((a, b) => b.sim - a.sim);
  console.log('\nTEST:', tc.name);
  console.log('  Target:', target, '-> sim:', sims[0].toFixed(3), 'prob:', (probs[0]*100).toFixed(1) + '%');
  console.log('  Top 3:', ranked.slice(0, 3));
}
