// Lightweight anonymous telemetry & remote config client for Ten Second Sketch
// Zero drawings uploaded, zero raw IPs stored, fire-and-forget (never blocks gameplay).

export const API_BASE = 'https://mvnnakucekqqgaxilxym.supabase.co/functions/v1/tss-api';
const STORAGE_PREFIX = 'tss_v1_';

function getOrCreateId(storage, key) {
  try {
    let v = storage.getItem(key);
    if (!v) {
      v = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
      storage.setItem(key, v);
    }
    return v;
  } catch {
    return 'ephem_' + Math.random().toString(36).slice(2);
  }
}

const playerId = getOrCreateId(localStorage, STORAGE_PREFIX + 'pid');
const sessionId = getOrCreateId(sessionStorage, STORAGE_PREFIX + 'sid');

const isReturning = (() => {
  try {
    const seen = localStorage.getItem(STORAGE_PREFIX + 'seen_before') === '1';
    localStorage.setItem(STORAGE_PREFIX + 'seen_before', '1');
    return seen;
  } catch {
    return false;
  }
})();

function detectDevice() {
  const ua = navigator.userAgent || '';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) return 'tablet';
  if (/Mobi|Android|iPhone|iPod/i.test(ua) || window.innerWidth <= 640) return 'mobile';
  return 'desktop';
}

function detectBrowser() {
  const ua = navigator.userAgent || '';
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Chrome\//i.test(ua) || /CriOS/i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua)) return 'Safari';
  return 'Other';
}

function detectRefSource() {
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref') || params.get('utm_source');
    if (ref) return ref.slice(0, 60);
    if (document.referrer) {
      const u = new URL(document.referrer);
      if (u.hostname && u.hostname !== window.location.hostname) {
        return u.hostname.replace(/^www\./, '').slice(0, 60);
      }
    }
  } catch {}
  return 'direct';
}

const deviceType = detectDevice();
const browser = detectBrowser();
const refSource = detectRefSource();
const tz = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; }
})();

export function sendEvent(eventType, extra = {}) {
  try {
    const payload = {
      event_type: eventType,
      day_date: new Date().toISOString().slice(0, 10),
      session_id: sessionId,
      player_id: playerId,
      ref_source: refSource,
      device_type: deviceType,
      browser,
      is_returning: isReturning,
      tz,
      ...extra,
    };
    fetch(API_BASE + '/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export async function fetchRemoteConfig(dayDate) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3500);
    const r = await fetch(`${API_BASE}/config?date=${encodeURIComponent(dayDate)}`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

// Capture uncaught client errors for admin health panel
window.addEventListener('error', (e) => {
  sendEvent('client_error', { error_msg: String(e?.message || 'Script error').slice(0, 160) });
});
window.addEventListener('unhandledrejection', (e) => {
  sendEvent('client_error', { error_msg: String(e?.reason?.message || e?.reason || 'Unhandled rejection').slice(0, 160) });
});
