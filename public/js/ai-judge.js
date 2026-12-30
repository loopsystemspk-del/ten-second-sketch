// In-browser open-vocabulary CLIP Vision judge (Xenova/clip-vit-base-patch32, q8)
// Only downloads the vision model (~88 MB, cached in browser Cache API) because
// daily prompt + decoy text embeddings are precomputed at build time (~42 KB/day).

const MODEL_ID = 'Xenova/clip-vit-base-patch32';
const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0/dist/transformers.min.js';

function decodeInt8Embedding({ s, b }) {
  const bin = atob(b);
  const len = bin.length;
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    let v = bin.charCodeAt(i);
    if (v > 127) v -= 256;
    out[i] = v * s;
  }
  return out;
}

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

export class BrowserClipJudge {
  constructor() {
    this.ready = false;
    this.loadingPromise = null;
    this.processor = null;
    this.visionModel = null;
    this.RawImage = null;
    this.loadTimeMs = 0;
    this.fileProgress = new Map();
  }

  startBackgroundLoad(onProgress) {
    if (this.loadingPromise) return this.loadingPromise;
    const t0 = performance.now();

    this.loadingPromise = (async () => {
      onProgress?.({ status: 'loading', pct: 2, text: 'Loading AI runtime...' });
      const transformers = await import(TRANSFORMERS_CDN);
      const { AutoProcessor, CLIPVisionModelWithProjection, RawImage, env } = transformers;

      env.allowLocalModels = false;
      env.useBrowserCache = true;
      this.RawImage = RawImage;

      const handleProgress = (info) => {
        if (!info || !info.file) return;
        if (info.status === 'progress' && typeof info.progress === 'number') {
          this.fileProgress.set(info.file, { loaded: info.loaded || 0, total: info.total || 1, pct: info.progress });
        } else if (info.status === 'done') {
          const prev = this.fileProgress.get(info.file);
          this.fileProgress.set(info.file, { loaded: prev?.total || 1, total: prev?.total || 1, pct: 100 });
        }
        // Aggregate progress weighted by bytes
        let loaded = 0, total = 0;
        for (const v of this.fileProgress.values()) {
          loaded += v.loaded;
          total += v.total;
        }
        const pct = total > 0 ? Math.min(99, Math.max(5, Math.round((loaded / total) * 100))) : 15;
        onProgress?.({
          status: 'loading',
          pct,
          text: pct < 95 ? `Loading AI vision (${pct}%)...` : 'Initializing AI critic...',
        });
      };

      const [processor, visionModel] = await Promise.all([
        AutoProcessor.from_pretrained(MODEL_ID),
        CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, {
          dtype: 'q8',
          progress_callback: handleProgress,
        }),
      ]);

      this.processor = processor;
      this.visionModel = visionModel;
      this.ready = true;
      this.loadTimeMs = Math.round(performance.now() - t0);
      onProgress?.({ status: 'ready', pct: 100, text: 'AI Critic Ready ✓' });
      return true;
    })().catch((err) => {
      console.error('CLIP load failed:', err);
      onProgress?.({ status: 'error', pct: 0, text: 'AI failed to load — tap to retry' });
      this.loadingPromise = null;
      throw err;
    });

    return this.loadingPromise;
  }

  async judgeSketch(preprocessed, promptEntry, anchors) {
    if (preprocessed.blank || !preprocessed.canvas224) {
      return {
        blank: true,
        score: 0,
        targetProb: 0,
        topGuess: 'nothing at all',
        topGuessProb: 100,
        guessedCorrectly: false,
        targetRank: 99,
        candidates: [
          { label: promptEntry.prompt, prob: 0, isTarget: true },
          { label: 'a blank empty page', prob: 100, isTarget: false },
        ],
      };
    }

    if (!this.ready) {
      await this.startBackgroundLoad();
    }

    const canvas224 = preprocessed.canvas224;
    const rawImage = this.RawImage.fromCanvas(canvas224);
    const inputs = await this.processor(rawImage);
    const { image_embeds } = await this.visionModel(inputs);
    const imgVec = normalize(image_embeds.data);

    // Build candidate list: [target, ...7 decoys, ...2 scribble anchors]
    const candidates = [
      { label: promptEntry.prompt, vec: decodeInt8Embedding(promptEntry.emb), isTarget: true, isScribble: false },
      ...promptEntry.decoys.map((d) => ({
        label: d.label,
        vec: decodeInt8Embedding(d.emb),
        isTarget: false,
        isScribble: false,
      })),
      ...anchors.map((a) => ({
        label: a.label,
        vec: decodeInt8Embedding(a.emb),
        isTarget: false,
        isScribble: true,
      })),
    ];

    const sims = candidates.map((c) => dot(imgVec, c.vec));
    const temp = 68;
    const maxS = Math.max(...sims);
    const exps = sims.map((s) => Math.exp((s - maxS) * temp));
    const sumExp = exps.reduce((a, b) => a + b, 0);
    const probs = exps.map((e) => e / sumExp);

    const ranked = candidates
      .map((c, i) => ({
        label: c.label,
        isTarget: c.isTarget,
        isScribble: c.isScribble,
        sim: sims[i],
        prob: probs[i],
      }))
      .sort((a, b) => b.sim - a.sim);

    const targetIdx = ranked.findIndex((r) => r.isTarget);
    const targetRank = targetIdx + 1;
    const targetSim = sims[0];
    const targetProb = probs[0];
    const bestOtherSim = Math.max(...sims.slice(1));
    const margin = targetSim - bestOtherSim;
    const top = ranked[0];

    // Smooth calibrated 0..100 score combining softmax probability + cosine margin
    const marginScore = 1 / (1 + Math.exp(-(margin + 0.005) * 75));
    const blended = 0.45 * targetProb + 0.55 * marginScore;
    let score = Math.round(Math.max(4, Math.min(99, blended * 100)));

    if (top.isScribble) {
      score = Math.min(score, 32);
    } else if (targetRank === 1) {
      score = Math.max(score, 62);
    }

    return {
      blank: false,
      score,
      targetProb: Math.round(targetProb * 100),
      targetSim: +targetSim.toFixed(4),
      margin: +margin.toFixed(4),
      topGuess: top.label,
      topGuessProb: Math.round(top.prob * 100),
      guessedCorrectly: targetRank === 1,
      targetRank,
      candidates: ranked.slice(0, 4).map((r) => ({
        label: r.label,
        prob: Math.round(r.prob * 100),
        isTarget: r.isTarget,
      })),
    };
  }
}
