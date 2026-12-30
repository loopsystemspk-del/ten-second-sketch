import { SketchCanvas } from './canvas.js';
import { BrowserClipJudge } from './ai-judge.js';
import { getMascotSvg, getScoreEmoji, getScoreMood, getTier, getReactionQuip } from './reactions.js';
import { generateShareCardBlob, buildShareText } from './share-card.js';
import { sendEvent, fetchRemoteConfig } from './telemetry.js';

const STORAGE_PREFIX = 'tss_v1_';
const ROUND_SECONDS = 10.0;

// --- Sound Synth (Web Audio API, zero files) ---
class SoundFX {
  constructor() {
    this.muted = localStorage.getItem(STORAGE_PREFIX + 'muted') === '1';
    this.ctx = null;
  }
  _ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  tone(freq, dur = 0.08, type = 'triangle', gainVal = 0.12) {
    const ctx = this._ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gainVal, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }
  tick(panic = false) {
    this.tone(panic ? 980 : 620, 0.05, 'square', panic ? 0.1 : 0.06);
  }
  buzzer() {
    this.tone(190, 0.28, 'sawtooth', 0.14);
  }
  reveal(score) {
    if (score >= 70) {
      this.tone(523, 0.09, 'triangle', 0.12);
      setTimeout(() => this.tone(659, 0.09, 'triangle', 0.12), 80);
      setTimeout(() => this.tone(784, 0.18, 'triangle', 0.14), 160);
    } else if (score >= 40) {
      this.tone(440, 0.12, 'triangle', 0.1);
      setTimeout(() => this.tone(494, 0.14, 'triangle', 0.1), 100);
    } else {
      this.tone(280, 0.14, 'sawtooth', 0.09);
      setTimeout(() => this.tone(210, 0.22, 'sawtooth', 0.1), 120);
    }
  }
  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem(STORAGE_PREFIX + 'muted', this.muted ? '1' : '0');
    return this.muted;
  }
}

function getTodayUtcStr() {
  return new Date().toISOString().slice(0, 10);
}

function formatShortDate(isoDate) {
  const dt = new Date(isoDate + 'T00:00:00Z');
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).toUpperCase();
}

function getMsUntilNextUtcMidnight() {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
  return Math.max(0, next - now.getTime());
}

function formatCountdown(ms) {
  const totalSec = Math.floor(ms / 1000);
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function loadStats() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_PREFIX + 'stats')) || { streak: 0, lastDate: null, bestScore: 0 };
  } catch {
    return { streak: 0, lastDate: null, bestScore: 0 };
  }
}

function saveStats(todayDate, totalScore) {
  const stats = loadStats();
  if (stats.lastDate !== todayDate) {
    const yesterday = new Date(new Date(todayDate + 'T00:00:00Z').getTime() - 86400000).toISOString().slice(0, 10);
    stats.streak = stats.lastDate === yesterday ? stats.streak + 1 : 1;
    stats.lastDate = todayDate;
  }
  if (totalScore > (stats.bestScore || 0)) stats.bestScore = totalScore;
  localStorage.setItem(STORAGE_PREFIX + 'stats', JSON.stringify(stats));
  return stats;
}

function loadDayRun(todayDate) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + 'run_' + todayDate);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveDayRun(todayDate, payload) {
  try {
    localStorage.setItem(STORAGE_PREFIX + 'run_' + todayDate, JSON.stringify(payload));
  } catch {
    const slim = { ...payload, results: payload.results.map((r) => ({ ...r, thumb: '' })) };
    try { localStorage.setItem(STORAGE_PREFIX + 'run_' + todayDate, JSON.stringify(slim)); } catch {}
  }
}

const $ = (id) => document.getElementById(id);
const sfx = new SoundFX();
const judge = new BrowserClipJudge();

const state = {
  todayDate: getTodayUtcStr(),
  dayNumber: 1,
  dayData: null,
  roundIndex: 0,
  results: [],
  timerRaf: null,
  timerStartedAt: 0,
  timerRunning: false,
  lastTickSec: 10,
  sketchCanvas: null,
  countdownInterval: null,
  heartbeatInterval: null,
};

function showScreen(name) {
  for (const el of document.querySelectorAll('.screen')) {
    el.classList.toggle('active', el.id === 'screen-' + name);
  }
  window.scrollTo(0, 0);
}

function updateAiStatusUI({ status, pct, text }) {
  const bar = $('ai-status-bar');
  const dot = $('ai-dot');
  const txt = $('ai-status-text');
  const pctEl = $('ai-status-pct');
  const fill = $('ai-progress-fill');

  bar.classList.toggle('ready', status === 'ready');
  dot.className = 'ai-dot ' + status;
  txt.textContent = text;
  pctEl.textContent = status === 'ready' ? 'READY' : status === 'error' ? 'RETRY' : `${pct}%`;
  fill.style.width = `${pct}%`;
}

function showMaintenanceOverlay(message) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `
    <div class="modal-card" style="text-align:center">
      <div style="width:76px;height:76px;margin:0 auto 10px">${getMascotSvg('squint')}</div>
      <h2 style="margin:0 0 8px">Quick Pit Stop</h2>
      <p style="margin:0;color:#5C584F;font-size:15px;line-height:1.45">${String(message || 'Sketchy is sharpening pencils. Back soon!')}</p>
    </div>
  `;
  document.body.appendChild(wrap);
}

async function loadTodayData() {
  const [manifestRes, remoteCfg] = await Promise.all([
    fetch('./data/manifest.json'),
    fetchRemoteConfig(state.todayDate),
  ]);
  const manifest = await manifestRes.json();

  if (remoteCfg?.maintenance?.enabled) {
    showMaintenanceOverlay(remoteCfg.maintenance.message);
  }

  const startMs = new Date(manifest.startDate + 'T00:00:00Z').getTime();
  const todayMs = new Date(state.todayDate + 'T00:00:00Z').getTime();
  const diffDays = Math.floor((todayMs - startMs) / 86400000);
  const dayNumber = Math.max(1, diffDays + 1);
  const idx = ((diffDays % manifest.dates.length) + manifest.dates.length) % manifest.dates.length;
  const fileDate = manifest.dates[idx];

  const dayRes = await fetch(`./data/days/${fileDate}.json`);
  const dayData = await dayRes.json();

  // Apply admin prompt override if present and valid (with embeddings)
  if (Array.isArray(remoteCfg?.overridePrompts) && remoteCfg.overridePrompts.length === 7) {
    const valid = remoteCfg.overridePrompts.every((p) => p?.prompt && p?.emb?.b && Array.isArray(p?.decoys));
    if (valid) {
      dayData.prompts = remoteCfg.overridePrompts;
    }
  }

  state.dayNumber = dayNumber;
  state.dayData = dayData;

  $('header-day-pill').textContent = `DAY #${dayNumber}`;
  $('home-date-tag').textContent = `DAY #${dayNumber} · ${formatShortDate(state.todayDate)}`;
}

function renderRoundDots() {
  const wrap = $('round-dots');
  wrap.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const d = document.createElement('span');
    d.className = 'round-dot' + (i < state.roundIndex ? ' done' : i === state.roundIndex ? ' current' : '');
    wrap.appendChild(d);
  }
}

function startRound(idx) {
  state.roundIndex = idx;
  const item = state.dayData.prompts[idx];

  renderRoundDots();
  $('round-counter').textContent = `(${idx + 1}/7)`;
  $('prompt-text').textContent = item.prompt;
  $('timer-value').textContent = ROUND_SECONDS.toFixed(1);
  $('timer-badge').classList.remove('panic');
  $('timer-bar-fill').style.width = '100%';
  $('timer-bar-fill').className = 'timer-bar-fill';
  $('canvas-overlay').classList.remove('hidden');
  $('judging-overlay').classList.add('hidden');
  $('btn-done-early').classList.add('hidden');

  state.timerRunning = false;
  state.lastTickSec = 10;
  cancelAnimationFrame(state.timerRaf);

  state.sketchCanvas.setLocked(false);
  state.sketchCanvas.clear(false);

  showScreen('play');
}

function beginTimer() {
  if (state.timerRunning) return;
  state.timerRunning = true;
  state.timerStartedAt = performance.now();
  $('canvas-overlay').classList.add('hidden');
  $('btn-done-early').classList.remove('hidden');

  const step = (now) => {
    if (!state.timerRunning) return;
    const elapsed = (now - state.timerStartedAt) / 1000;
    const left = Math.max(0, ROUND_SECONDS - elapsed);
    const pct = (left / ROUND_SECONDS) * 100;

    $('timer-value').textContent = left.toFixed(1);
    $('timer-bar-fill').style.width = `${pct}%`;

    const secCeil = Math.ceil(left);
    if (secCeil < state.lastTickSec && secCeil > 0) {
      state.lastTickSec = secCeil;
      if (secCeil <= 3) sfx.tick(true);
      else if (secCeil <= 5) sfx.tick(false);
    }

    if (left <= 3.0) {
      $('timer-badge').classList.add('panic');
      $('timer-bar-fill').className = 'timer-bar-fill panic';
    } else if (left <= 5.5) {
      $('timer-bar-fill').className = 'timer-bar-fill warn';
    }

    if (left <= 0) {
      finishRound();
      return;
    }
    state.timerRaf = requestAnimationFrame(step);
  };

  state.timerRaf = requestAnimationFrame(step);
}

async function finishRound() {
  if (!state.timerRunning && state.sketchCanvas.locked) return;
  state.timerRunning = false;
  cancelAnimationFrame(state.timerRaf);
  state.sketchCanvas.setLocked(true);
  sfx.buzzer();

  $('judging-overlay').classList.remove('hidden');
  $('judging-text').textContent = judge.ready
    ? 'Sketchy is judging...'
    : 'AI critic is finishing setup (one-time)...';

  const item = state.dayData.prompts[state.roundIndex];
  const preprocessed = state.sketchCanvas.preprocessForClip();
  const thumb = state.sketchCanvas.captureThumbnail();

  let judgment;
  try {
    judgment = await judge.judgeSketch(preprocessed, item, state.dayData.anchors);
  } catch (err) {
    console.error('Judge error:', err);
    sendEvent('client_error', { error_msg: 'Judge failed: ' + String(err?.message || err).slice(0, 120) });
    judgment = {
      blank: preprocessed.blank,
      score: preprocessed.blank ? 0 : 50,
      topGuess: 'a mysterious blur',
      topGuessProb: 50,
      guessedCorrectly: false,
      targetRank: 2,
      candidates: [{ label: item.prompt, prob: 50, isTarget: true }],
    };
  }

  sendEvent('round_done', {
    round_idx: state.roundIndex,
    prompt_text: item.prompt,
    score: judgment.score,
  });

  const quip = await getReactionQuip({
    prompt: item.prompt,
    score: judgment.score,
    topGuess: judgment.topGuess,
    guessedCorrectly: judgment.guessedCorrectly,
    blank: judgment.blank,
  });

  const roundResult = {
    prompt: item.prompt,
    score: judgment.score,
    topGuess: judgment.topGuess,
    topGuessProb: judgment.topGuessProb,
    guessedCorrectly: judgment.guessedCorrectly,
    candidates: judgment.candidates,
    quip,
    thumb,
  };
  state.results.push(roundResult);

  renderReveal(roundResult);
}

function renderReveal(r) {
  sfx.reveal(r.score);
  $('reveal-thumb').src = r.thumb;
  $('reveal-round-tag').textContent = `${state.roundIndex + 1}/7`;
  $('reveal-prompt-mini').textContent = `Prompt: "${r.prompt}"`;
  $('reveal-score').textContent = String(r.score);
  $('reveal-emoji').textContent = getScoreEmoji(r.score);

  const pill = $('reveal-guess-pill');
  if (r.guessedCorrectly) {
    pill.textContent = `✓ AI saw: ${r.topGuess}`;
    pill.className = 'ai-guess-pill';
  } else {
    pill.textContent = `AI thought: ${r.topGuess}`;
    pill.className = 'ai-guess-pill wrong';
  }

  $('reveal-mascot').innerHTML = getMascotSvg(getScoreMood(r.score));
  $('reveal-quip').textContent = `"${r.quip}"`;

  const runners = $('reveal-runners');
  runners.innerHTML = '';
  for (const c of (r.candidates || []).slice(0, 3)) {
    const row = document.createElement('div');
    row.className = 'runner-row';
    row.innerHTML = `
      <span class="runner-label">${c.isTarget ? '🎯 ' : ''}${c.label}</span>
      <div class="runner-bar-bg"><div class="runner-bar-fill ${c.isTarget ? 'target' : ''}" style="width: ${Math.max(4, c.prob)}%"></div></div>
      <span class="runner-pct">${c.prob}%</span>
    `;
    runners.appendChild(row);
  }

  $('btn-next-round').textContent = state.roundIndex < 6 ? 'NEXT PROMPT →' : 'SEE FINAL SCORE 🏆';
  showScreen('reveal');
}

function renderEndScreen(results, stats) {
  const totalScore = results.reduce((acc, r) => acc + r.score, 0);
  const tier = getTier(totalScore);

  $('end-day-tag').textContent = `DAY #${state.dayNumber} COMPLETE`;
  $('end-total-score').textContent = String(totalScore);
  $('end-tier').textContent = tier.title;
  $('end-mascot').innerHTML = getMascotSvg(tier.mood);
  $('end-emoji-strip').textContent = results.map((r) => getScoreEmoji(r.score)).join('');

  $('end-streak').textContent = `🔥 ${stats.streak}`;
  $('end-best').textContent = String(stats.bestScore);
  if (stats.streak > 0) {
    $('header-streak-pill').textContent = `🔥 ${stats.streak}`;
    $('header-streak-pill').classList.remove('hidden');
  }

  const grid = $('end-scribble-grid');
  grid.innerHTML = '';
  for (const r of results) {
    const tile = document.createElement('div');
    tile.className = 'scribble-tile';
    tile.innerHTML = `
      ${r.thumb ? `<img src="${r.thumb}" alt="${r.prompt}" />` : '<div style="aspect-ratio:1/1;display:grid;place-items:center;font-size:24px;">✏️</div>'}
      <div class="scribble-tile-meta">
        <span class="scribble-tile-prompt">${r.prompt}</span>
        <span class="scribble-tile-score">${r.score}</span>
      </div>
    `;
    grid.appendChild(tile);
  }

  clearInterval(state.countdownInterval);
  const updateTimer = () => {
    $('end-countdown').textContent = formatCountdown(getMsUntilNextUtcMidnight());
  };
  updateTimer();
  state.countdownInterval = setInterval(updateTimer, 1000);

  showScreen('end');
}

function showToast(msg) {
  const t = $('share-toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add('hidden'), 2400);
}

async function init() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  sendEvent('open');
  state.heartbeatInterval = setInterval(() => {
    if (document.visibilityState === 'visible') sendEvent('heartbeat');
  }, 60000);

  $('home-mascot').innerHTML = getMascotSvg('idle');
  $('btn-sound').textContent = sfx.muted ? '🔇' : '🔊';

  const stats = loadStats();
  if (stats.streak > 0) {
    $('header-streak-pill').textContent = `🔥 ${stats.streak}`;
    $('header-streak-pill').classList.remove('hidden');
  }

  state.sketchCanvas = new SketchCanvas($('draw-canvas'), {
    onFirstStroke: () => beginTimer(),
  });

  // Start loading CLIP vision model in background immediately
  judge
    .startBackgroundLoad(updateAiStatusUI)
    .then(() => {
      sendEvent('model_loaded', { load_ms: judge.loadTimeMs });
    })
    .catch((err) => {
      sendEvent('model_error', { error_msg: String(err?.message || err).slice(0, 160) });
    });

  $('ai-status-bar').addEventListener('click', () => {
    if (!judge.ready && !judge.loadingPromise) {
      judge
        .startBackgroundLoad(updateAiStatusUI)
        .then(() => sendEvent('model_loaded', { load_ms: judge.loadTimeMs }))
        .catch((err) => sendEvent('model_error', { error_msg: String(err?.message || err).slice(0, 160) }));
    }
  });

  await loadTodayData();

  const existingRun = loadDayRun(state.todayDate);
  if (existingRun && Array.isArray(existingRun.results) && existingRun.results.length === 7) {
    state.results = existingRun.results;
    $('btn-play').textContent = "VIEW TODAY'S RESULTS 🏆";
  }

  $('btn-play').addEventListener('click', () => {
    if (existingRun && existingRun.results?.length === 7) {
      renderEndScreen(existingRun.results, loadStats());
      return;
    }
    state.results = [];
    sendEvent('start');
    startRound(0);
  });

  $('btn-next-round').addEventListener('click', () => {
    if (state.roundIndex < 6) {
      startRound(state.roundIndex + 1);
    } else {
      const totalScore = state.results.reduce((a, r) => a + r.score, 0);
      const updatedStats = saveStats(state.todayDate, totalScore);
      saveDayRun(state.todayDate, {
        date: state.todayDate,
        dayNumber: state.dayNumber,
        totalScore,
        results: state.results,
      });
      sendEvent('finish', { score: totalScore, streak: updatedStats.streak });
      renderEndScreen(state.results, updatedStats);
    }
  });

  for (const btn of document.querySelectorAll('.size-btn')) {
    btn.addEventListener('click', () => {
      for (const b of document.querySelectorAll('.size-btn')) b.classList.remove('active');
      btn.classList.add('active');
      state.sketchCanvas.setPenSize(btn.dataset.size);
    });
  }

  $('btn-undo').addEventListener('click', () => state.sketchCanvas.undo());
  $('btn-clear').addEventListener('click', () => {
    if (!state.sketchCanvas.locked) state.sketchCanvas.clear(true);
  });
  $('btn-done-early').addEventListener('click', () => finishRound());

  $('btn-sound').addEventListener('click', () => {
    const muted = sfx.toggleMute();
    $('btn-sound').textContent = muted ? '🔇' : '🔊';
  });
  $('btn-help').addEventListener('click', () => $('help-modal').classList.remove('hidden'));
  $('btn-close-help').addEventListener('click', () => $('help-modal').classList.add('hidden'));
  $('btn-help-ok').addEventListener('click', () => $('help-modal').classList.add('hidden'));
  $('help-modal').addEventListener('click', (e) => {
    if (e.target === $('help-modal')) $('help-modal').classList.add('hidden');
  });

  $('btn-share-img').addEventListener('click', async () => {
    const btn = $('btn-share-img');
    btn.disabled = true;
    btn.textContent = 'Generating card...';
    try {
      const totalScore = state.results.reduce((a, r) => a + r.score, 0);
      const baseUrl = window.location.origin + window.location.pathname;
      const shareUrl = baseUrl + '?ref=card';
      const blob = await generateShareCardBlob({
        dayNumber: state.dayNumber,
        date: formatShortDate(state.todayDate),
        results: state.results,
        totalScore,
        siteUrl: baseUrl,
      });
      const file = new File([blob], `ten-second-sketch-day-${state.dayNumber}.png`, { type: 'image/png' });
      const text = buildShareText(state.dayNumber, state.results, totalScore, shareUrl);

      sendEvent('share_img');
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Ten Second Sketch', text });
        showToast('Shared!');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        showToast('Sketch card downloaded!');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') showToast('Could not generate card');
    } finally {
      btn.disabled = false;
      btn.textContent = '📸 Share Sketch Card';
    }
  });

  $('btn-copy-text').addEventListener('click', async () => {
    const totalScore = state.results.reduce((a, r) => a + r.score, 0);
    const shareUrl = window.location.origin + window.location.pathname + '?ref=text';
    const text = buildShareText(state.dayNumber, state.results, totalScore, shareUrl);
    sendEvent('share_text');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Score copied to clipboard!');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('Score copied!');
    }
  });

  window.__TSS__ = { judge, state };
}

init().catch((err) => {
  console.error('Init failed:', err);
});
