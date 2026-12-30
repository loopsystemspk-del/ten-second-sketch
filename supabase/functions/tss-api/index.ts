import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const PROJECT_REF = "mvnnakucekqqgaxilxym";
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const ALLOWED_EVENTS = new Set([
  "open",
  "model_loaded",
  "model_error",
  "start",
  "round_done",
  "finish",
  "share_img",
  "share_text",
  "client_error",
  "heartbeat",
]);

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function signAdminToken(secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + 86400; // 24h
  const payload = btoa(JSON.stringify({ role: "tss_admin", exp }));
  const sig = await sha256Hex(`${secret}:${payload}`);
  return `${payload}.${sig}`;
}

async function verifyAdminToken(token: string | null, secret: string): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = await sha256Hex(`${secret}:${payload}`);
  if (!timingSafeEqual(sig, expected)) return false;
  try {
    const parsed = JSON.parse(atob(payload));
    return parsed.role === "tss_admin" && typeof parsed.exp === "number" && parsed.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "";
  return fwd.split(",")[0].trim();
}

// Derive ISO-2 country code without EVER storing the raw IP
async function resolveCountry(req: Request, tzFallback?: string): Promise<string> {
  const headerCountry =
    req.headers.get("cf-ipcountry") ||
    req.headers.get("x-vercel-ip-country") ||
    req.headers.get("x-country-code") ||
    req.headers.get("fly-client-country");
  if (headerCountry && /^[A-Z]{2}$/i.test(headerCountry) && headerCountry.toUpperCase() !== "XX") {
    return headerCountry.toUpperCase();
  }

  // Free GeoIP lookup (short timeout, never store IP)
  const ip = getClientIp(req);
  if (ip && !ip.startsWith("127.") && !ip.startsWith("10.") && !ip.startsWith("192.168.") && ip !== "::1") {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1400);
      const r = await fetch(`https://get.geojs.io/v1/ip/country/${encodeURIComponent(ip)}.json`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (r.ok) {
        const d = await r.json();
        if (d?.country && /^[A-Z]{2}$/i.test(d.country)) {
          return d.country.toUpperCase();
        }
      }
    } catch {
      // Fall through to timezone mapping
    }
  }

  // Browser timezone fallback
  if (tzFallback && typeof tzFallback === "string") {
    const tz = tzFallback.toLowerCase();
    if (tz.includes("karachi")) return "PK";
    if (tz.includes("dubai")) return "AE";
    if (tz.includes("riyadh")) return "SA";
    if (tz.includes("kolkata") || tz.includes("calcutta")) return "IN";
    if (tz.includes("london")) return "GB";
    if (tz.includes("new_york") || tz.includes("chicago") || tz.includes("los_angeles") || tz.includes("denver")) return "US";
    if (tz.includes("toronto") || tz.includes("vancouver")) return "CA";
    if (tz.includes("sydney") || tz.includes("melbourne")) return "AU";
    if (tz.includes("berlin") || tz.includes("frankfurt")) return "DE";
    if (tz.includes("paris")) return "FR";
    if (tz.includes("tokyo")) return "JP";
    if (tz.includes("singapore")) return "SG";
    if (tz.includes("istanbul")) return "TR";
    if (tz.includes("sao_paulo")) return "BR";
  }
  return "ZZ";
}

async function checkRateLimit(
  sb: ReturnType<typeof createClient>,
  bucket: string,
  maxHits: number,
  windowSec: number
): Promise<boolean> {
  const now = new Date();
  const { data } = await sb.from("rate_limits").select("count, window_start").eq("bucket", bucket).maybeSingle();
  if (!data) {
    await sb.from("rate_limits").upsert({ bucket, count: 1, window_start: now.toISOString() });
    return true;
  }
  const ageSec = (now.getTime() - new Date(data.window_start).getTime()) / 1000;
  if (ageSec > windowSec) {
    await sb.from("rate_limits").upsert({ bucket, count: 1, window_start: now.toISOString() });
    return true;
  }
  if (data.count >= maxHits) {
    return false;
  }
  await sb.from("rate_limits").update({ count: data.count + 1 }).eq("bucket", bucket);
  return true;
}

function getVerdict(pct: number): { status: "ok" | "warn" | "critical"; label: string } {
  if (pct >= 85) return { status: "critical", label: "Upgrade needed" };
  if (pct >= 60) return { status: "warn", label: "Getting close" };
  return { status: "ok", label: "Free plan OK" };
}

function projectHitDate(current: number, limit: number, dailyRate: number): string {
  if (current >= limit) return "Limit reached";
  if (dailyRate <= 0.0001) return "Never (at current rate)";
  const daysLeft = Math.ceil((limit - current) / dailyRate);
  if (daysLeft > 3650) return "> 10 years";
  const target = new Date(Date.now() + daysLeft * 86400000);
  return target.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const jwtSecret = Deno.env.get("TSS_JWT_SECRET") || serviceKey.slice(0, 32);
  const mgmtToken = Deno.env.get("TSS_SUPA_MGMT_TOKEN") || "";
  const renderKey = Deno.env.get("TSS_RENDER_API_KEY") || "";
  const renderServiceId = Deno.env.get("TSS_RENDER_SERVICE_ID") || "";

  const sb = createClient(supabaseUrl, serviceKey, {
    db: { schema: "tss" },
    auth: { persistSession: false },
  });

  const url = new URL(req.url);
  // Path after /tss-api
  const idx = url.pathname.indexOf("/tss-api");
  const route = idx >= 0 ? url.pathname.slice(idx + "/tss-api".length) || "/" : url.pathname;

  try {
    // 1. PUBLIC: GET /config?date=YYYY-MM-DD
    if (req.method === "GET" && route === "/config") {
      const date = url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
      const [{ data: maint }, { data: override }] = await Promise.all([
        sb.from("config").select("value").eq("key", "maintenance_mode").maybeSingle(),
        sb.from("prompt_overrides").select("prompts, updated_at").eq("day_date", date).maybeSingle(),
      ]);
      return json({
        maintenance: maint?.value || { enabled: false, message: "" },
        overridePrompts: override?.prompts || null,
      });
    }

    // 2. PUBLIC: POST /event (tiny rate-limited telemetry, zero raw IPs, zero drawings)
    if (req.method === "POST" && route === "/event") {
      const rawIp = getClientIp(req) || "unknown";
      const ipHash = (await sha256Hex("ev:" + jwtSecret + ":" + rawIp)).slice(0, 24);
      const allowed = await checkRateLimit(sb, "ev:" + ipHash, 80, 60);
      if (!allowed) return json({ error: "rate_limited" }, 429);

      const text = await req.text();
      if (text.length > 2048) return json({ error: "payload_too_large" }, 413);
      const body = JSON.parse(text);

      const eventType = String(body.event_type || "");
      if (!ALLOWED_EVENTS.has(eventType)) return json({ error: "invalid_event" }, 400);

      const country = await resolveCountry(req, body.tz);
      const row = {
        day_date: String(body.day_date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        session_id: String(body.session_id || "anon").slice(0, 64),
        player_id: String(body.player_id || "anon").slice(0, 64),
        event_type: eventType,
        country,
        ref_source: body.ref_source ? String(body.ref_source).slice(0, 80) : "direct",
        device_type: body.device_type ? String(body.device_type).slice(0, 20) : "unknown",
        browser: body.browser ? String(body.browser).slice(0, 30) : "unknown",
        load_ms: typeof body.load_ms === "number" ? Math.max(0, Math.min(300000, Math.round(body.load_ms))) : null,
        score: typeof body.score === "number" ? Math.max(0, Math.min(700, Math.round(body.score))) : null,
        round_idx: typeof body.round_idx === "number" ? Math.max(0, Math.min(6, Math.round(body.round_idx))) : null,
        prompt_text: body.prompt_text ? String(body.prompt_text).slice(0, 80) : null,
        streak: typeof body.streak === "number" ? Math.max(0, Math.min(9999, Math.round(body.streak))) : null,
        is_returning: Boolean(body.is_returning),
        error_msg: body.error_msg ? String(body.error_msg).slice(0, 180) : null,
      };

      const { error } = await sb.from("events").insert(row);
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true, country });
    }

    // 3. ADMIN: POST /admin/login — 5 attempts / 15 min per hashed IP,
    // 20 failed attempts / hour across all IPs locks login for one hour.
    if (req.method === "POST" && route === "/admin/login") {
      // Prefer the Cloudflare edge address, which clients cannot freely forge.
      const rawIp = req.headers.get("cf-connecting-ip")?.trim() || getClientIp(req) || "unknown";
      const ipHash = (await sha256Hex("login:" + jwtSecret + ":" + rawIp)).slice(0, 24);
      const bucket = "login:" + ipHash;
      const { data: gate, error: gateError } = await sb.rpc("begin_admin_login", { p_ip: bucket });
      if (gateError || !gate) return json({ error: "Login temporarily unavailable. Try again shortly." }, 503);
      if (!gate.allowed) {
        return json({
          error: gate.reason === "global"
            ? "Too many failed login attempts. Login is locked. Try again later."
            : "Too many login attempts. Try again in 15 minutes.",
        }, 429);
      }

      const body = await req.json().catch(() => ({}));
      const password = typeof body?.password === "string" ? body.password : "";
      const { data: authRow } = await sb.from("config").select("value").eq("key", "admin_auth").maybeSingle();
      if (!authRow?.value?.salt || !authRow?.value?.hash || !authRow?.value?.session_version) {
        return json({ error: "Admin auth not initialized" }, 500);
      }
      const isPin = /^[0-9]{4}$/.test(password);
      const candidate = await sha256Hex(`${authRow.value.salt}:${password}`);
      const success = isPin && timingSafeEqual(candidate, authRow.value.hash);
      const { data: done, error: finishError } = await sb.rpc("finish_admin_login", {
        p_ip: bucket, p_ticket: gate.ticket, p_success: success,
      });
      if (finishError) return json({ error: "Login temporarily unavailable. Try again shortly." }, 503);
      if (!success) {
        if (done?.locked) return json({ error: "Too many failed login attempts. Login is locked for one hour." }, 429);
        return json({ error: "Invalid PIN" }, 401);
      }

      const token = await signAdminToken(`${jwtSecret}:pin:${authRow.value.session_version}`);
      return json({ ok: true, token });
    }

    // --- All routes below require valid Admin Bearer token ---
    const authHeader = req.headers.get("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    let isAdmin = false;
    if (bearer) {
      const { data: currentAuth } = await sb.from("config").select("value").eq("key", "admin_auth").maybeSingle();
      const version = currentAuth?.value?.session_version;
      if (version) isAdmin = await verifyAdminToken(bearer, `${jwtSecret}:pin:${version}`);
    }
    if (!isAdmin) return json({ error: "Unauthorized" }, 401);

    // 4. ADMIN: GET /admin/overview
    if (req.method === "GET" && route === "/admin/overview") {
      const since14d = new Date(Date.now() - 14 * 86400000).toISOString();
      const todayUtc = new Date().toISOString().slice(0, 10);
      const liveCutoff = Date.now() - 3 * 60 * 1000;

      const [{ data: events = [] }, { data: maintRow }, { data: overrides = [] }] = await Promise.all([
        sb.from("events").select("*").gte("created_at", since14d).order("created_at", { ascending: false }).limit(25000),
        sb.from("config").select("value").eq("key", "maintenance_mode").maybeSingle(),
        sb.from("prompt_overrides").select("day_date, prompts, updated_at").order("day_date", { ascending: true }),
      ]);

      const evList = events || [];
      const liveSessions = new Set<string>();
      const todayPlayers = new Set<string>();
      const todayNew = new Set<string>();
      const todayRet = new Set<string>();
      const allPlayers = new Set<string>();

      // Funnel sets (today & 14d)
      const funnelSets = {
        opened: new Set<string>(),
        model_loaded: new Set<string>(),
        started: new Set<string>(),
        finished: new Set<string>(),
        shared: new Set<string>(),
      };

      const dailyMap = new Map<string, { dau: Set<string>; starts: number; finishes: number; shares: number; scoreSum: number; scoreCount: number }>();
      for (let i = 13; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        dailyMap.set(d, { dau: new Set(), starts: 0, finishes: 0, shares: 0, scoreSum: 0, scoreCount: 0 });
      }

      const countryMap = new Map<string, number>();
      const refMap = new Map<string, number>();
      const deviceMap = new Map<string, number>();
      const browserMap = new Map<string, number>();
      const promptMap = new Map<string, { plays: number; scoreSum: number; min: number; max: number }>();
      const recentErrors: Array<{ at: string; type: string; msg: string; device: string; browser: string }> = [];

      let loadMsSum = 0, loadMsCount = 0, modelFailCount = 0;
      let finishScoreSum = 0, finishCount = 0, streakSum = 0, streakCount = 0, maxStreak = 0;
      let shareImgCount = 0, shareTextCount = 0;

      for (const e of evList) {
        const ts = new Date(e.created_at).getTime();
        if (ts >= liveCutoff) liveSessions.add(e.session_id);
        allPlayers.add(e.player_id);

        const day = e.day_date || e.created_at.slice(0, 10);
        const dBucket = dailyMap.get(day);
        if (dBucket) dBucket.dau.add(e.player_id);

        if (day === todayUtc) {
          todayPlayers.add(e.player_id);
          if (e.is_returning) todayRet.add(e.player_id);
          else todayNew.add(e.player_id);
        }

        if (e.event_type === "open") {
          funnelSets.opened.add(e.session_id);
          const c = e.country || "ZZ";
          countryMap.set(c, (countryMap.get(c) || 0) + 1);
          const ref = e.ref_source || "direct";
          refMap.set(ref, (refMap.get(ref) || 0) + 1);
          deviceMap.set(e.device_type || "unknown", (deviceMap.get(e.device_type || "unknown") || 0) + 1);
          browserMap.set(e.browser || "unknown", (browserMap.get(e.browser || "unknown") || 0) + 1);
        } else if (e.event_type === "model_loaded") {
          funnelSets.model_loaded.add(e.session_id);
          if (typeof e.load_ms === "number" && e.load_ms > 0) {
            loadMsSum += e.load_ms;
            loadMsCount++;
          }
        } else if (e.event_type === "model_error" || e.event_type === "client_error") {
          if (e.event_type === "model_error") modelFailCount++;
          if (recentErrors.length < 30) {
            recentErrors.push({
              at: e.created_at,
              type: e.event_type,
              msg: e.error_msg || "Unknown error",
              device: e.device_type || "unknown",
              browser: e.browser || "unknown",
            });
          }
        } else if (e.event_type === "start") {
          funnelSets.started.add(e.session_id);
          if (dBucket) dBucket.starts++;
        } else if (e.event_type === "round_done" && e.prompt_text) {
          const p = promptMap.get(e.prompt_text) || { plays: 0, scoreSum: 0, min: 100, max: 0 };
          p.plays++;
          const s = e.score ?? 0;
          p.scoreSum += s;
          if (s < p.min) p.min = s;
          if (s > p.max) p.max = s;
          promptMap.set(e.prompt_text, p);
        } else if (e.event_type === "finish") {
          funnelSets.finished.add(e.session_id);
          if (typeof e.score === "number") {
            finishScoreSum += e.score;
            finishCount++;
            if (dBucket) {
              dBucket.finishes++;
              dBucket.scoreSum += e.score;
              dBucket.scoreCount++;
            }
          }
          if (typeof e.streak === "number") {
            streakSum += e.streak;
            streakCount++;
            if (e.streak > maxStreak) maxStreak = e.streak;
          }
        } else if (e.event_type === "share_img" || e.event_type === "share_text") {
          funnelSets.shared.add(e.session_id);
          if (e.event_type === "share_img") shareImgCount++;
          else shareTextCount++;
          if (dBucket) dBucket.shares++;
        }
      }

      // --- Usage vs Free-Plan Limits (server-side calls to Supabase Management API & Render API) ---
      let dbBytes = 0;
      let supaApiReqs24h = 0;
      if (mgmtToken) {
        const [dbRes, apiRes] = await Promise.all([
          fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
            method: "POST",
            headers: { Authorization: `Bearer ${mgmtToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({ query: "SELECT pg_database_size(current_database()) AS db_bytes;" }),
          }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/analytics/endpoints/usage.api-counts`, {
            headers: { Authorization: `Bearer ${mgmtToken}` },
          }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (Array.isArray(dbRes) && dbRes[0]?.db_bytes) dbBytes = Number(dbRes[0].db_bytes);
        if (Array.isArray(apiRes?.result)) {
          for (const row of apiRes.result) {
            supaApiReqs24h +=
              Number(row.total_rest_requests || 0) +
              Number(row.total_auth_requests || 0) +
              Number(row.total_storage_requests || 0);
          }
        }
      }

      let renderInfo: { status: string; updatedAt: string | null; deployCount30d: number; estBandwidthGb: number } = {
        status: "live",
        updatedAt: null,
        deployCount30d: 1,
        estBandwidthGb: 0,
      };
      if (renderKey && renderServiceId) {
        const [svcRes, depRes] = await Promise.all([
          fetch(`https://api.render.com/v1/services/${renderServiceId}`, {
            headers: { Authorization: `Bearer ${renderKey}` },
          }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(`https://api.render.com/v1/services/${renderServiceId}/deploys?limit=20`, {
            headers: { Authorization: `Bearer ${renderKey}` },
          }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (svcRes) {
          renderInfo.status = svcRes.suspended === "not_suspended" ? "live" : svcRes.suspended || "live";
          renderInfo.updatedAt = svcRes.updatedAt || null;
        }
        if (Array.isArray(depRes)) {
          renderInfo.deployCount30d = depRes.length;
        }
      }

      // Compute Free-Plan Limit Metrics + Projections
      const dbMb = +(dbBytes / (1024 * 1024)).toFixed(1);
      const dbLimitMb = 500;
      const dbPct = +Math.min(100, (dbMb / dbLimitMb) * 100).toFixed(1);
      // Estimate ~0.4 KB per event growth/day
      const dailyEvents = Math.max(1, evList.length / 14);
      const dbGrowthMbPerDay = (dailyEvents * 0.4) / 1024;

      const edgeInvocationsMo = Math.round((evList.length / 14) * 30);
      const edgeLimitMo = 500000;
      const edgePct = +Math.min(100, (edgeInvocationsMo / edgeLimitMo) * 100).toFixed(2);

      const mauEst = Math.round((allPlayers.size / 14) * 30);
      const mauLimit = 50000;
      const mauPct = +Math.min(100, (mauEst / mauLimit) * 100).toFixed(2);

      // Render static site: ~150 KB app shell + daily JSON per session (CLIP model comes from Hugging Face CDN, NOT Render!)
      const estRenderBwGb = +(((funnelSets.opened.size / 14) * 30 * 0.00018)).toFixed(3);
      renderInfo.estBandwidthGb = estRenderBwGb;
      const renderBwLimitGb = 100;
      const renderBwPct = +Math.min(100, (estRenderBwGb / renderBwLimitGb) * 100).toFixed(3);

      const buildMinsEst = +(renderInfo.deployCount30d * 0.5).toFixed(1);
      const buildMinsLimit = 500;
      const buildMinsPct = +Math.min(100, (buildMinsEst / buildMinsLimit) * 100).toFixed(1);

      const usageLimits = [
        {
          provider: "Supabase",
          metric: "Database Size",
          current: `${dbMb} MB`,
          limit: "500 MB",
          pct: dbPct,
          ...getVerdict(dbPct),
          paidPlan: "Supabase Pro · $25/mo",
          projectedHitDate: projectHitDate(dbMb, dbLimitMb, dbGrowthMbPerDay),
        },
        {
          provider: "Supabase",
          metric: "Edge Invocations (30d proj)",
          current: edgeInvocationsMo.toLocaleString(),
          limit: "500,000 / mo",
          pct: edgePct,
          ...getVerdict(edgePct),
          paidPlan: "Supabase Pro · $25/mo (2M incl)",
          projectedHitDate: projectHitDate(edgeInvocationsMo, edgeLimitMo, edgeInvocationsMo * 0.05),
        },
        {
          provider: "Supabase",
          metric: "Monthly Active Players (proj)",
          current: mauEst.toLocaleString(),
          limit: "50,000 MAU",
          pct: mauPct,
          ...getVerdict(mauPct),
          paidPlan: "Supabase Pro · $25/mo",
          projectedHitDate: projectHitDate(mauEst, mauLimit, mauEst * 0.05),
        },
        {
          provider: "Render",
          metric: "Static Bandwidth (30d proj)",
          current: `${estRenderBwGb} GB`,
          limit: "100 GB / mo",
          pct: renderBwPct,
          ...getVerdict(renderBwPct),
          paidPlan: "Render Pro · $19/mo + $0.15/GB",
          projectedHitDate: projectHitDate(estRenderBwGb, renderBwLimitGb, estRenderBwGb * 0.05),
        },
        {
          provider: "Render",
          metric: "Build Minutes (est)",
          current: `${buildMinsEst} min`,
          limit: "500 min / mo",
          pct: buildMinsPct,
          ...getVerdict(buildMinsPct),
          paidPlan: "Render Pro · $19/mo",
          projectedHitDate: "Never (static deploys)",
        },
      ];

      const trend = Array.from(dailyMap.entries()).map(([date, d]) => ({
        date,
        dau: d.dau.size,
        starts: d.starts,
        finishes: d.finishes,
        shares: d.shares,
        avgScore: d.scoreCount ? Math.round(d.scoreSum / d.scoreCount) : 0,
      }));

      const prompts = Array.from(promptMap.entries())
        .map(([prompt, p]) => ({
          prompt,
          plays: p.plays,
          avgScore: Math.round(p.scoreSum / p.plays),
          min: p.min,
          max: p.max,
        }))
        .sort((a, b) => b.plays - a.plays);

      const countries = Array.from(countryMap.entries())
        .map(([code, count]) => ({ code, count }))
        .sort((a, b) => b.count - a.count);

      const referrers = Array.from(refMap.entries())
        .map(([source, count]) => ({ source, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 12);

      return json({
        generatedAt: new Date().toISOString(),
        todayUtc,
        livePlayingNow: liveSessions.size,
        kpis: {
          dauToday: todayPlayers.size,
          newToday: todayNew.size,
          returningToday: todayRet.size,
          totalPlayers14d: allPlayers.size,
          avgScore: finishCount ? Math.round(finishScoreSum / finishCount) : 0,
          avgStreak: streakCount ? +(streakSum / streakCount).toFixed(1) : 0,
          maxStreak,
          totalShares: shareImgCount + shareTextCount,
          shareImgCount,
          shareTextCount,
          completionRate: funnelSets.started.size
            ? Math.round((funnelSets.finished.size / funnelSets.started.size) * 100)
            : 0,
          supaApiReqs24h,
        },
        funnel: {
          opened: funnelSets.opened.size,
          model_loaded: funnelSets.model_loaded.size,
          started: funnelSets.started.size,
          finished: funnelSets.finished.size,
          shared: funnelSets.shared.size,
        },
        trend,
        countries,
        referrers,
        prompts,
        health: {
          avgModelLoadMs: loadMsCount ? Math.round(loadMsSum / loadMsCount) : 0,
          modelLoadSuccesses: loadMsCount,
          modelLoadFailures: modelFailCount,
          devices: Object.fromEntries(deviceMap),
          browsers: Object.fromEntries(browserMap),
          recentErrors,
        },
        usageLimits,
        renderInfo,
        maintenance: maintRow?.value || { enabled: false, message: "" },
        overrides: overrides || [],
      });
    }

    // 5. ADMIN: POST /admin/maintenance
    if (req.method === "POST" && route === "/admin/maintenance") {
      const body = await req.json();
      const val = {
        enabled: Boolean(body.enabled),
        message: String(body.message || "Sketchy is sharpening pencils. Back in a few minutes!").slice(0, 240),
      };
      const { error } = await sb.from("config").upsert({ key: "maintenance_mode", value: val, updated_at: new Date().toISOString() });
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true, maintenance: val });
    }

    // 6. ADMIN: POST /admin/prompts
    if (req.method === "POST" && route === "/admin/prompts") {
      const body = await req.json();
      const dayDate = String(body.day_date || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dayDate)) return json({ error: "Invalid day_date" }, 400);
      if (!Array.isArray(body.prompts) || body.prompts.length !== 7) {
        return json({ error: "Must provide exactly 7 prompts" }, 400);
      }
      const { error } = await sb.from("prompt_overrides").upsert({
        day_date: dayDate,
        prompts: body.prompts,
        updated_at: new Date().toISOString(),
      });
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true, day_date: dayDate });
    }

    return json({ error: "Not found" }, 404);
  } catch (err) {
    console.error("tss-api error:", err);
    return json({ error: String(err?.message || err) }, 500);
  }
});
