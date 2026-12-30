import { API_BASE } from '../js/telemetry.js';

const $ = (id) => document.getElementById(id);
const TOKEN_KEY = 'tss_admin_token';

// Approximate equirectangular [lon, lat] centers for world map radar pins
const COUNTRY_COORDS = {
  PK: [69.3, 30.4], IN: [78.9, 20.6], AE: [53.8, 23.4], SA: [45.1, 23.9],
  US: [-98.5, 39.8], CA: [-106.3, 56.1], GB: [-2.5, 54.0], DE: [10.4, 51.2],
  FR: [2.2, 46.2], ES: [-3.7, 40.5], IT: [12.6, 41.9], NL: [5.3, 52.1],
  TR: [35.2, 39.0], EG: [30.8, 26.8], NG: [8.7, 9.1], ZA: [22.9, -30.6],
  BR: [-51.9, -14.2], MX: [-102.5, 23.6], AR: [-63.6, -38.4],
  AU: [133.8, -25.3], NZ: [174.9, -40.9], JP: [138.3, 36.2], KR: [127.8, 35.9],
  SG: [103.8, 1.35], MY: [101.9, 4.2], ID: [113.9, -0.8], PH: [121.8, 12.9],
  CN: [104.2, 35.9], RU: [105.3, 61.5], SE: [18.6, 60.1], NO: [8.5, 60.5],
  BD: [90.4, 23.7], QA: [51.2, 25.3], KW: [47.5, 29.3],
};

let adminToken = sessionStorage.getItem(TOKEN_KEY) || '';
let manifest = null;
let overridesMap = new Map();
let refreshTimer = null;
let fairnessTargetIdx = 0;
let clipCache = null;

async function api(path, opts = {}) {
  const res = await fetch(API_BASE + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(adminToken ? { Authorization: 'Bearer ' + adminToken } : {}),
      ...(opts.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'HTTP ' + res.status);
  return data;
}

function renderFunnel(f) {
  const steps = [
    { label: '1. Page Opened', val: f.opened },
    { label: '2. AI Model Loaded', val: f.model_loaded },
    { label: '3. Play Started', val: f.started },
    { label: '4. All 7 Finished', val: f.finished },
    { label: '5. Shared Result', val: f.shared },
  ];
  const base = Math.max(1, f.opened);
  $('funnel-bars').innerHTML = steps
    .map((s) => {
      const pct = Math.round((s.val / base) * 100);
      return `<div class="bar-row">
        <div class="bar-meta"><span>${s.label}</span><span style="font-family:JetBrains Mono,monospace">${s.val} (${pct}%)</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, pct)}%"></div></div>
      </div>`;
    })
    .join('');
}

function renderTrend(trend) {
  const maxDau = Math.max(1, ...trend.map((t) => t.dau));
  const W = 560, H = 165, padL = 24, padB = 26, padT = 16;
  const barW = Math.floor((W - padL - 10) / trend.length) - 6;
  const bars = trend
    .map((t, i) => {
      const x = padL + i * (barW + 6);
      const h = Math.max(4, Math.round(((H - padB - padT) * t.dau) / maxDau));
      const y = H - padB - h;
      const lbl = t.date.slice(5);
      return `
        <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="3" fill="url(#jarvisGrad)" />
        <text x="${x + barW / 2}" y="${y - 4}" fill="#00F0FF" font-size="9" font-family="JetBrains Mono" text-anchor="middle">${t.dau || ''}</text>
        ${i % 2 === 0 ? `<text x="${x + barW / 2}" y="${H - 8}" fill="#7C98B6" font-size="9" font-family="JetBrains Mono" text-anchor="middle">${lbl}</text>` : ''}
      `;
    })
    .join('');

  $('trend-chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}">
    <defs>
      <linearGradient id="jarvisGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#00F0FF"/>
        <stop offset="100%" stop-color="#2563EB"/>
      </linearGradient>
    </defs>
    <line x1="${padL}" y1="${H - padB}" x2="${W - 8}" y2="${H - padB}" stroke="rgba(0,240,255,0.25)" />
    ${bars}
  </svg>`;
}

function renderWorldMap(countries) {
  const W = 600, H = 290;
  const project = ([lon, lat]) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
  const maxC = Math.max(1, ...countries.map((c) => c.count));

  const pins = countries
    .filter((c) => COUNTRY_COORDS[c.code])
    .map((c) => {
      const [x, y] = project(COUNTRY_COORDS[c.code]);
      const r = 4 + Math.round((c.count / maxC) * 7);
      return `
        <circle cx="${x}" cy="${y}" r="${r + 6}" fill="rgba(0,240,255,0.16)" />
        <circle cx="${x}" cy="${y}" r="${r}" fill="#00F0FF" stroke="#040812" stroke-width="1.5">
          <title>${c.code}: ${c.count} sessions</title>
        </circle>
        <text x="${x + r + 3}" y="${y + 3}" fill="#E2F1FF" font-size="9" font-family="JetBrains Mono">${c.code}</text>
      `;
    })
    .join('');

  // Clean stylized holographic continent silhouettes
  $('world-map-wrap').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%">
    <g fill="rgba(0,240,255,0.1)" stroke="rgba(0,240,255,0.32)" stroke-width="1">
      <!-- North America -->
      <path d="M55,48 L145,42 L175,78 L155,118 L125,135 L95,112 L68,90 Z"/>
      <!-- South America -->
      <path d="M148,148 L188,162 L198,205 L172,258 L152,250 L145,195 Z"/>
      <!-- Europe -->
      <path d="M270,45 L335,40 L345,75 L312,92 L278,86 Z"/>
      <!-- Africa -->
      <path d="M275,102 L338,104 L365,148 L345,222 L310,235 L292,175 L268,140 Z"/>
      <!-- Asia -->
      <path d="M342,42 L485,48 L510,98 L475,138 L420,145 L370,120 L345,88 Z"/>
      <!-- Australia -->
      <path d="M468,195 L532,198 L540,240 L488,248 L465,225 Z"/>
    </g>
    <g stroke="rgba(0,240,255,0.08)" stroke-width="0.6">
      <line x1="0" y1="${H/2}" x2="${W}" y2="${H/2}"/>
      <line x1="${W/2}" y1="0" x2="${W/2}" y2="${H}"/>
    </g>
    ${pins}
  </svg>`;

  $('country-list').innerHTML = countries.length
    ? countries.map((c) => `<span class="country-chip">${c.code}: <strong>${c.count}</strong></span>`).join('')
    : '<span style="color:var(--muted);font-size:12px">No country signals yet.</span>';
}

function renderReferrers(refs) {
  const max = Math.max(1, ...refs.map((r) => r.count));
  $('ref-bars').innerHTML = refs.length
    ? refs
        .map((r) => {
          const pct = Math.round((r.count / max) * 100);
          return `<div class="bar-row">
            <div class="bar-meta"><span>${r.source}</span><span style="font-family:JetBrains Mono,monospace">${r.count}</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, pct)}%"></div></div>
          </div>`;
        })
        .join('')
    : '<div style="color:var(--muted);font-size:13px">No traffic recorded yet.</div>';
}

function renderUsage(limits) {
  $('usage-grid').innerHTML = (limits || [])
    .map(
      (u) => `<div class="usage-card">
        <div class="usage-top">
          <span class="usage-prov">${u.provider}</span>
          <span class="verdict ${u.status}">${u.label}</span>
        </div>
        <div class="usage-metric">${u.metric}</div>
        <div class="usage-nums">${u.current} / ${u.limit} (${u.pct}%)</div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.max(2, u.pct))}%;background:${u.status === 'critical' ? 'var(--crimson)' : u.status === 'warn' ? 'var(--amber)' : 'linear-gradient(90deg,#00FF9D,#00F0FF)'}"></div></div>
        <div class="usage-foot">
          Est. hit date: <strong>${u.projectedHitDate}</strong><br/>
          Upgrade: ${u.paidPlan}
        </div>
      </div>`
    )
    .join('');
}

function renderPromptsTable(prompts) {
  $('prompt-tbody').innerHTML = prompts.length
    ? prompts
        .slice(0, 20)
        .map(
          (p) => `<tr>
            <td>${p.prompt}</td>
            <td style="font-family:JetBrains Mono,monospace">${p.plays}</td>
            <td style="font-family:JetBrains Mono,monospace;color:var(--cyan)">${p.avgScore}</td>
            <td style="font-family:JetBrains Mono,monospace;color:var(--muted)">${p.min}–${p.max}</td>
          </tr>`
        )
        .join('')
    : '<tr><td colspan="4" style="color:var(--muted)">No rounds completed yet.</td></tr>';
}

function renderHealth(h) {
  const chips = [
    ...Object.entries(h.devices || {}).map(([k, v]) => `<span class="stat-chip">📱 ${k}: ${v}</span>`),
    ...Object.entries(h.browsers || {}).map(([k, v]) => `<span class="stat-chip">🌐 ${k}: ${v}</span>`),
  ];
  $('device-chips').innerHTML = chips.length ? chips.join('') : '<span style="color:var(--muted);font-size:12px">No device telemetry yet.</span>';

  $('error-log').innerHTML = h.recentErrors?.length
    ? h.recentErrors
        .map(
          (e) => `<div class="err-item">
            <div style="color:var(--crimson)">[${e.type}] ${e.at.slice(5, 19).replace('T', ' ')} UTC · ${e.device}/${e.browser}</div>
            <div style="margin-top:3px;color:var(--text)">${e.msg}</div>
          </div>`
        )
        .join('')
    : '<div style="color:var(--emerald);font-family:JetBrains Mono,monospace;font-size:12px">✓ ZERO CLIENT ERRORS RECORDED</div>';
}

async function loadPromptEditorForDate(date) {
  let prompts = null;
  if (overridesMap.has(date)) {
    prompts = overridesMap.get(date);
  } else {
    try {
      const r = await fetch(`../data/days/${date}.json`);
      if (r.ok) {
        const d = await r.json();
        prompts = d.prompts;
      }
    } catch {}
  }
  if (!prompts) return;

  $('prompt-editor-list').innerHTML = prompts
    .map((p, idx) => {
      const decoyStr = (p.decoys || []).map((d) => (typeof d === 'string' ? d : d.label)).join(', ');
      return `<div class="pe-row" data-idx="${idx}">
        <div class="pe-top">
          <span class="pe-num">#${idx + 1}</span>
          <input type="text" class="hud-input pe-prompt" value="${p.prompt.replace(/"/g, '&quot;')}" />
          <button type="button" class="hud-btn hud-btn-sm pe-test-btn" data-idx="${idx}">⚡ TEST</button>
        </div>
        <input type="text" class="hud-input pe-decoys" value="${decoyStr.replace(/"/g, '&quot;')}" placeholder="7 comma-separated decoys" style="font-size:11px;color:var(--muted)" />
      </div>`;
    })
    .join('');

  for (const btn of document.querySelectorAll('.pe-test-btn')) {
    btn.addEventListener('click', () => openFairnessModal(Number(btn.dataset.idx)));
  }
}

async function syncOverview() {
  const data = await api('/admin/overview');
  $('hdr-live').textContent = String(data.livePlayingNow);
  $('kpi-live').textContent = String(data.livePlayingNow);
  $('kpi-dau').textContent = String(data.kpis.dauToday);
  $('kpi-new-ret').textContent = `New ${data.kpis.newToday} · Ret ${data.kpis.returningToday}`;
  $('kpi-score').textContent = String(data.kpis.avgScore);
  $('kpi-comp').textContent = `Completion ${data.kpis.completionRate}%`;
  $('kpi-shares').textContent = String(data.kpis.totalShares);
  $('kpi-share-split').textContent = `Card ${data.kpis.shareImgCount} · Text ${data.kpis.shareTextCount}`;
  $('kpi-streak').textContent = String(data.kpis.avgStreak);
  $('kpi-max-streak').textContent = `Max: ${data.kpis.maxStreak} days`;
  $('kpi-load').textContent = data.health.avgModelLoadMs ? (data.health.avgModelLoadMs / 1000).toFixed(1) + 's' : '--';
  $('kpi-load-err').textContent = `${data.health.modelLoadFailures} failures`;

  $('ticker-sync').textContent = 'SYNC: ' + data.generatedAt.slice(11, 19) + ' UTC';
  const maintOn = Boolean(data.maintenance?.enabled);
  $('ticker-maint').textContent = maintOn ? 'GAME STATUS: MAINTENANCE' : 'GAME STATUS: ONLINE';
  $('ticker-maint').className = 'ticker-pill ' + (maintOn ? 'warn' : 'ok');
  $('ticker-render').textContent = 'RENDER: ' + String(data.renderInfo?.status || 'LIVE').toUpperCase();

  $('maint-toggle').checked = maintOn;
  $('maint-msg').value = data.maintenance?.message || '';

  overridesMap.clear();
  for (const ov of data.overrides || []) {
    overridesMap.set(ov.day_date, ov.prompts);
  }

  renderFunnel(data.funnel);
  renderTrend(data.trend);
  renderWorldMap(data.countries);
  renderReferrers(data.referrers);
  renderUsage(data.usageLimits);
  renderPromptsTable(data.prompts);
  renderHealth(data.health);

  if (!manifest) {
    manifest = await fetch('../data/manifest.json').then((r) => r.json());
    const sel = $('prompt-date-select');
    sel.innerHTML = manifest.dates
      .map((d, i) => `<option value="${d}">Day #${i + 1} · ${d}${overridesMap.has(d) ? ' ★' : ''}</option>`)
      .join('');
    await loadPromptEditorForDate(sel.value);
  }
}

// --- Lazy-load CLIP in Admin ONLY when testing fairness or saving prompt overrides ---
async function ensureAdminClip() {
  if (clipCache) return clipCache;
  const tf = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0/dist/transformers.min.js');
  tf.env.allowLocalModels = false;
  tf.env.useBrowserCache = true;
  const [tokenizer, textModel, processor, visionModel] = await Promise.all([
    tf.AutoTokenizer.from_pretrained('Xenova/clip-vit-base-patch32'),
    tf.CLIPTextModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32', { dtype: 'q8' }),
    tf.AutoProcessor.from_pretrained('Xenova/clip-vit-base-patch32'),
    tf.CLIPVisionModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32', { dtype: 'q8' }),
  ]);
  clipCache = { tokenizer, textModel, processor, visionModel, RawImage: tf.RawImage };
  return clipCache;
}

function normVec(vec) {
  let s = 0;
  for (let i = 0; i < vec.length; i++) s += vec[i] * vec[i];
  s = Math.sqrt(s) || 1;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / s;
  return out;
}

function quantizeInt8(vec) {
  let maxAbs = 0;
  for (let i = 0; i < vec.length; i++) maxAbs = Math.max(maxAbs, Math.abs(vec[i]));
  const scale = maxAbs / 127 || 1;
  const bytes = new Uint8Array(vec.length);
  for (let i = 0; i < vec.length; i++) bytes[i] = Math.max(-127, Math.min(127, Math.round(vec[i] / scale))) & 0xff;
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return { s: +scale.toFixed(6), b: btoa(bin) };
}

async function embedPromptText(clip, text) {
  const templates = [
    `a quick black and white sketch of ${text}`,
    `a simple doodle of ${text}`,
    `a line drawing of ${text}`,
    text,
  ];
  const inputs = clip.tokenizer(templates, { padding: true, truncation: true });
  const { text_embeds } = await clip.textModel(inputs);
  const dim = text_embeds.dims[1];
  const avg = new Float32Array(dim);
  for (let t = 0; t < templates.length; t++) {
    const n = normVec(text_embeds.data.subarray(t * dim, (t + 1) * dim));
    for (let i = 0; i < dim; i++) avg[i] += n[i];
  }
  return normVec(avg);
}

// --- Fairness Modal Sketchpad ---
const fCanvas = $('fairness-canvas');
const fCtx = fCanvas.getContext('2d');
let fDrawing = false;

function clearFairnessCanvas() {
  fCtx.fillStyle = '#FFFFFF';
  fCtx.fillRect(0, 0, fCanvas.width, fCanvas.height);
}
clearFairnessCanvas();

fCanvas.addEventListener('pointerdown', (e) => {
  fDrawing = true;
  const r = fCanvas.getBoundingClientRect();
  fCtx.beginPath();
  fCtx.moveTo(((e.clientX - r.left) / r.width) * fCanvas.width, ((e.clientY - r.top) / r.height) * fCanvas.height);
});
fCanvas.addEventListener('pointermove', (e) => {
  if (!fDrawing) return;
  const r = fCanvas.getBoundingClientRect();
  fCtx.lineWidth = 6;
  fCtx.lineCap = 'round';
  fCtx.strokeStyle = '#111111';
  fCtx.lineTo(((e.clientX - r.left) / r.width) * fCanvas.width, ((e.clientY - r.top) / r.height) * fCanvas.height);
  fCtx.stroke();
});
window.addEventListener('pointerup', () => (fDrawing = false));

function openFairnessModal(idx) {
  fairnessTargetIdx = idx;
  const row = document.querySelector(`.pe-row[data-idx="${idx}"]`);
  const prompt = row.querySelector('.pe-prompt').value.trim();
  $('fairness-prompt-label').textContent = `Prompt #${idx + 1}: "${prompt}"`;
  clearFairnessCanvas();
  $('fairness-result').textContent = 'Draw a quick test sketch above and click Run CLIP Judgment.';
  $('fairness-modal').classList.remove('hidden');
}

$('btn-fairness-clear').addEventListener('click', clearFairnessCanvas);
$('btn-close-fairness').addEventListener('click', () => $('fairness-modal').classList.add('hidden'));

$('btn-fairness-run').addEventListener('click', async () => {
  const row = document.querySelector(`.pe-row[data-idx="${fairnessTargetIdx}"]`);
  const prompt = row.querySelector('.pe-prompt').value.trim();
  const decoys = row.querySelector('.pe-decoys').value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 7);
  $('fairness-result').textContent = 'Loading CLIP & judging sketch...';
  try {
    const clip = await ensureAdminClip();
    const labels = [prompt, ...decoys, 'random meaningless scribbles'];
    const textVecs = await Promise.all(labels.map((l) => embedPromptText(clip, l)));
    const imgInputs = await clip.processor(clip.RawImage.fromCanvas(fCanvas));
    const { image_embeds } = await clip.visionModel(imgInputs);
    const imgVec = normVec(image_embeds.data);
    const sims = textVecs.map((v) => v.reduce((acc, x, i) => acc + x * imgVec[i], 0));
    const maxS = Math.max(...sims);
    const exps = sims.map((s) => Math.exp((s - maxS) * 68));
    const sum = exps.reduce((a, b) => a + b, 0);
    const ranked = labels
      .map((l, i) => ({ label: l, prob: Math.round((exps[i] / sum) * 100), isTarget: i === 0 }))
      .sort((a, b) => b.prob - a.prob);
    const won = ranked[0].isTarget;
    $('fairness-result').innerHTML =
      `<div style="color:${won ? 'var(--emerald)' : 'var(--crimson)'};font-weight:700">${won ? '✓ FAIR! Target ranked #1' : '✗ Target lost to: ' + ranked[0].label}</div>` +
      ranked.slice(0, 4).map((r) => `<div>${r.isTarget ? '🎯 ' : '• '}${r.label}: ${r.prob}%</div>`).join('');
  } catch (err) {
    $('fairness-result').textContent = 'Error: ' + err.message;
  }
});

// --- Wire Auth & Controls ---
async function enterHud() {
  $('auth-gate').classList.add('hidden');
  $('hud-app').classList.remove('hidden');
  await syncOverview();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => syncOverview().catch(() => {}), 30000);
}

const pinInput = $('admin-pass');
pinInput.addEventListener('input', () => {
  pinInput.value = pinInput.value.replace(/[^0-9]/g, '').slice(0, 4);
});
$('pin-keypad').addEventListener('click', (e) => {
  const key = e.target.closest('button[data-pin]')?.dataset.pin;
  if (key === undefined || $('btn-login').disabled) return;
  if (key === 'clear') pinInput.value = '';
  else if (key === 'back') pinInput.value = pinInput.value.slice(0, -1);
  else if (pinInput.value.length < 4) pinInput.value += key;
});

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ($('btn-login').disabled) return;
  if (!/^[0-9]{4}$/.test(pinInput.value)) {
    $('login-err').textContent = 'Enter your 4-digit PIN.';
    $('login-err').classList.remove('hidden');
    return;
  }
  $('login-err').classList.add('hidden');
  $('btn-login').disabled = true;
  try {
    const res = await api('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password: $('admin-pass').value }),
    });
    adminToken = res.token;
    sessionStorage.setItem(TOKEN_KEY, adminToken);
    $('admin-pass').value = '';
    await enterHud();
  } catch (err) {
    pinInput.value = '';
    $('login-err').textContent = 'ACCESS DENIED: ' + err.message;
    $('login-err').classList.remove('hidden');
  } finally {
    $('btn-login').disabled = false;
  }
});

$('btn-refresh').addEventListener('click', () => syncOverview().catch(() => {}));
$('btn-logout').addEventListener('click', () => {
  adminToken = '';
  sessionStorage.removeItem(TOKEN_KEY);
  clearInterval(refreshTimer);
  $('hud-app').classList.add('hidden');
  $('auth-gate').classList.remove('hidden');
});

$('btn-save-maint').addEventListener('click', async () => {
  $('maint-status').textContent = 'Updating...';
  try {
    await api('/admin/maintenance', {
      method: 'POST',
      body: JSON.stringify({ enabled: $('maint-toggle').checked, message: $('maint-msg').value.trim() }),
    });
    $('maint-status').textContent = '✓ Maintenance state saved live.';
    await syncOverview();
  } catch (err) {
    $('maint-status').textContent = 'Error: ' + err.message;
  }
});

$('prompt-date-select').addEventListener('change', (e) => loadPromptEditorForDate(e.target.value));

$('btn-save-prompts').addEventListener('click', async () => {
  const date = $('prompt-date-select').value;
  $('prompt-save-status').textContent = 'Loading CLIP & computing embeddings...';
  try {
    const clip = await ensureAdminClip();
    const rows = [...document.querySelectorAll('.pe-row')];
    const promptsOut = [];
    for (const row of rows) {
      const prompt = row.querySelector('.pe-prompt').value.trim();
      const decoyLabels = row.querySelector('.pe-decoys').value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 7);
      const emb = quantizeInt8(await embedPromptText(clip, prompt));
      const decoys = [];
      for (const dl of decoyLabels) {
        decoys.push({ label: dl, emb: quantizeInt8(await embedPromptText(clip, dl)) });
      }
      promptsOut.push({ prompt, emb, decoys });
    }
    await api('/admin/prompts', {
      method: 'POST',
      body: JSON.stringify({ day_date: date, prompts: promptsOut }),
    });
    $('prompt-save-status').textContent = `✓ Saved live override for ${date}!`;
    await syncOverview();
  } catch (err) {
    $('prompt-save-status').textContent = 'Error: ' + err.message;
  }
});

// Auto-enter if valid token already in sessionStorage
if (adminToken) {
  enterHud().catch(() => {
    adminToken = '';
    sessionStorage.removeItem(TOKEN_KEY);
    $('hud-app').classList.add('hidden');
    $('auth-gate').classList.remove('hidden');
  });
}
