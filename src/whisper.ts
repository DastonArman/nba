import { Env, ingestItems } from "./ingest";
import { aiOf } from "./spend";

const MODEL = "@cf/openai/whisper-large-v3-turbo";
const USD_PER_MIN = 0.000513; // developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo, checked 2026-12-05
const CHUNK = 1024 * 1024;
const CHUNKS_PER_STEP = 20; // keeps subrequests (1 fetch + 1 AI call each) under the 50 free-plan limit

export interface WhisperEnv extends Env { AI?: { run(model: string, input: unknown): Promise<{ text?: string }> }; WHISPER_MAX_USD?: string }

const dec = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'");
const tag = (x: string, t: string) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? dec(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).trim() : null; };
const dur = (s: string | null) => { if (!s) return null; const p = s.split(":").map(Number); if (p.some(isNaN)) return null; return p.reduce((a, n) => a * 60 + n, 0); };

export function parseFeed(xml: string, since: Date) {
  const out: { guid: string; title: string; date: string; audio: string; link: string | null; duration: number | null }[] = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/g)) {
    const x = m[0], date = new Date(tag(x, "pubDate") ?? "");
    const audio = x.match(/<enclosure[^>]*\burl="([^"]+)"/)?.[1];
    if (isNaN(date.getTime()) || !audio || date < since) continue;
    out.push({ guid: tag(x, "guid") ?? audio, title: tag(x, "title") ?? "(untitled)", date: date.toISOString(), audio: dec(audio), link: tag(x, "link"), duration: dur(tag(x, "itunes:duration")) });
  }
  return out;
}

const cap = (env: WhisperEnv) => Number(env.WHISPER_MAX_USD ?? 0) || 0;
const spent = async (env: Env) => (await env.DB.prepare("SELECT COALESCE(SUM(usd),0) s FROM whisper_jobs").first<{ s: number }>())?.s ?? 0;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export async function scan(env: Env, shows: { name: string; feed: string }[], days: number) {
  const since = new Date(Date.now() - days * 864e5);
  const res: Record<string, number> = {};
  for (const s of shows) {
    const eps = parseFeed(await (await fetch(s.feed)).text(), since);
    let n = 0;
    for (const e of eps) {
      const r = await env.DB.prepare(
        "INSERT OR IGNORE INTO whisper_jobs (source,external_id,title,url,published_at,audio_url,duration_s) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM items WHERE external_id = ?)",
      ).bind(s.name, `pod:${e.guid}`, e.title, e.link, e.date, e.audio, e.duration, `pod:${e.guid}`).run();
      n += r.meta.changes ?? 0;
    }
    res[s.name] = n;
  }
  return res;
}

export async function status(env: WhisperEnv) {
  const rows = (await env.DB.prepare("SELECT status, COUNT(*) n, ROUND(SUM(usd),4) usd FROM whisper_jobs GROUP BY status").all()).results;
  return { capUsd: cap(env), spentUsd: Math.round((await spent(env)) * 10000) / 10000, jobs: rows };
}

/** Transcribe up to CHUNKS_PER_STEP chunks of the oldest pending job. Hard-stops at the spend cap. */
export async function step(env: WhisperEnv) {
  const ai = aiOf(env);
  if (!ai) return { ok: false, reason: "AI binding missing" };
  const limit = cap(env);
  if (limit <= 0) return { ok: false, reason: "disabled: WHISPER_MAX_USD not set" };
  const job = await env.DB.prepare("SELECT * FROM whisper_jobs WHERE status='pending' ORDER BY published_at DESC LIMIT 1").first<any>();
  if (!job) return { ok: true, idle: true };
  let { next_byte: pos, text, usd, total_bytes: total, final_url: finalUrl, duration_s: duration } = job as { next_byte: number; text: string; usd: number; total_bytes: number | null; final_url: string | null; duration_s: number | null };
  let total_spent = await spent(env);
  try {
    if (!total || !finalUrl) {
      const r = await fetch(job.audio_url, { headers: { range: "bytes=0-0" } });
      const cr = r.headers.get("content-range")?.match(/\/(\d+)$/);
      total = cr ? Number(cr[1]) : Number(r.headers.get("content-length") ?? 0);
      finalUrl = r.url;
      await r.arrayBuffer();
      if (!total) throw new Error("server gave no size (no Range support)");
    }
    if (!duration) duration = Math.round((total * 8) / 128000); // assume 128 kbps when the feed has no duration
    for (let i = 0; i < CHUNKS_PER_STEP && pos < total; i++) {
      const end = Math.min(pos + CHUNK, total) - 1;
      const cost = ((end - pos + 1) / total) * (duration / 60) * USD_PER_MIN;
      if (total_spent + cost > limit) { await save(env, job.id, { pos, text, usd, total, finalUrl, duration, error: "spend cap reached" }); return { ok: false, reason: "spend cap reached", ...(await status(env)) }; }
      const r = await fetch(finalUrl, { headers: { range: `bytes=${pos}-${end}` } });
      if (r.status !== 206 && r.status !== 200) throw new Error(`audio fetch ${r.status}`);
      const buf = new Uint8Array(await r.arrayBuffer());
      let b64 = ""; for (let k = 0; k < buf.length; k += 0x8000) b64 += String.fromCharCode(...buf.subarray(k, k + 0x8000));
      const out = await ai.run(MODEL, { audio: btoa(b64) });
      const t = (out.text ?? "").trim();
      if (t) text += (text ? "\n\n" : "") + `[~${mmss((pos / total) * duration)}] ${t}`;
      pos = end + 1; usd += cost; total_spent += cost;
    }
    if (pos >= total) {
      await ingestItems(env, [{ source: job.source, external_id: job.external_id, title: job.title, url: job.url, published_at: job.published_at, body: text, via: "whisper" }]);
      await save(env, job.id, { pos, text: "", usd, total, finalUrl, duration, status: "done" });
      return { ok: true, finished: job.title };
    }
    await save(env, job.id, { pos, text, usd, total, finalUrl, duration });
    return { ok: true, progress: `${Math.round((pos / total) * 100)}% of ${job.title}` };
  } catch (e) {
    await save(env, job.id, { pos, text, usd, total, finalUrl, duration, error: String((e as Error).message) });
    return { ok: false, reason: String((e as Error).message) };
  }
}

async function save(env: Env, id: number, s: { pos: number; text: string; usd: number; total: number | null; finalUrl: string | null; duration: number | null; error?: string; status?: string }) {
  await env.DB.prepare("UPDATE whisper_jobs SET next_byte=?, text=?, usd=?, total_bytes=?, final_url=?, duration_s=?, error=?, status=COALESCE(?, status), updated_at=datetime('now') WHERE id=?")
    .bind(s.pos, s.text, s.usd, s.total, s.finalUrl, s.duration, s.error ?? null, s.status ?? null, id).run();
}

/** Mac pickup: hand out the newest pending job (or one claimed >6h ago) and mark it claimed. */
export async function claim(env: Env) {
  const job = await env.DB.prepare(
    "SELECT id, source, title, audio_url FROM whisper_jobs WHERE status='pending' OR (status='claimed' AND updated_at < datetime('now','-6 hours')) ORDER BY published_at DESC LIMIT 1",
  ).first<{ id: number; source: string; title: string; audio_url: string }>();
  if (!job) return { idle: true };
  await env.DB.prepare("UPDATE whisper_jobs SET status='claimed', updated_at=datetime('now') WHERE id=?").bind(job.id).run();
  return job;
}

/** Mac result: segments [{start:sec,text}] become timestamped paragraphs, then go through the normal ingest. */
export async function complete(env: Env, id: number, segments: { start: number; text: string }[]) {
  const job = await env.DB.prepare("SELECT * FROM whisper_jobs WHERE id=?").bind(id).first<any>();
  if (!job) return { ok: false, reason: "no such job" };
  const paras: string[] = []; let cur = "", start = 0;
  for (const g of segments) {
    const t = (g.text ?? "").replace(/\s+/g, " ").trim();
    if (!t) continue;
    if (!cur) start = g.start;
    cur += (cur ? " " : "") + t;
    if (cur.length >= 600 && /[.?!]$/.test(t)) { paras.push(`[${mmss(start)}] ${cur}`); cur = ""; }
  }
  if (cur) paras.push(`[${mmss(start)}] ${cur}`);
  if (!paras.length) { await env.DB.prepare("UPDATE whisper_jobs SET status='failed', error='empty transcript' WHERE id=?").bind(id).run(); return { ok: false, reason: "empty transcript" }; }
  const r = await ingestItems(env, [{ source: job.source, external_id: job.external_id, title: job.title, url: job.url, published_at: job.published_at, body: paras.join("\n\n"), via: "whisper" }]);
  await env.DB.prepare("UPDATE whisper_jobs SET status='done', text='', error=NULL, updated_at=datetime('now') WHERE id=?").bind(id).run();
  return { ok: true, ...r };
}
