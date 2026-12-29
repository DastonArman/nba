/**
 * The few alerts the site may send to a phone. Daston, Dec 29 2026: "generally very skeptical of notifications", only for "yeah, you're going to regret not watching this", and
 * "if it gets noisy or anything, I'm going to immediately turn it off and never turn it back on". So these three and nothing else; a new kind needs his pick and a count of how often it would have fired.
 * His picks the same night:
 *  - clutch time in EVERY game with an orange ball: the last 5 minutes (or overtime), within 5 points;
 *  - something historic in any game: a player at 45 with 4 minutes or more left, or a team that was down 25 and is within 5 late;
 *  - the words are just the score. No jokes.
 * One game never rings a phone twice within 10 minutes: 45 points and a close finish at the same moment are one alert.
 * Ours: nothing with under 2 minutes left (too late to turn on), except a comeback from 25, which often gets there in the last minute, one alert a game for a close finish however often it gets close again, none for a game that person has open here.
 * An orange ball here is what was marked, or our pick, as before the tip. Home also lights the ball of an unmarked game that turns out close; that alone is not a reason to ring.
 */
import { once } from "./once";
import { caught } from "./log";
import type { Env } from "./ingest";
import { lit } from "./gamelist";
import { getSetting } from "./jobs";
import { ESPN, espnJson, parseSummary, slateNow, type GameRow, type LiveGame } from "./live";
import { isOurs, todaysPicks, type Today } from "./picks";
import { isApple, ourKeys, send, SITE, unb64u, type Phone } from "./push";
import { nick } from "./rows";

export const NEAR = 5, FROM = 300, UNTIL = 120, UNTIL_HOLE = 30, BIG = 45, BIG_LEFT = 240, HOLE = 25, APART_MS = 600_000;
type Look = Pick<LiveGame, "state" | "period" | "clock" | "home" | "away" | "players"> & { why: { diff: { x: number; y: number }[] } | null };
/** `key`: sent once per phone and game. `historic`: rings whether or not the game is marked. */
export interface Alert { key: string; clutch: boolean; historic: boolean; title: string; body: string }

const secs = (c: string) => { const m = /^(\d+):(\d+)/.exec(c); return m ? +m[1] * 60 + +m[2] : parseFloat(c) || 0; };
/** What is worth a ring at this moment. Pure: the replay in scripts/alerts-test.ts runs whole games through it. */
export function alertsIn(g: Look): Alert[] {
  if (g.state !== "in" || !g.period || !g.clock) return [];
  const left = secs(g.clock), m = g.home.score - g.away.score, out: Alert[] = [], score = `${nick(g.away)} ${g.away.score}, ${nick(g.home)} ${g.home.score}`;
  const mins = Math.max(1, Math.round(left / 60)), last = left < 45 ? "Under a minute" : `${mins} minute${mins > 1 ? "s" : ""}`, when = g.period < 4 ? `Still in the ${["1st", "2nd", "3rd"][g.period - 1]} quarter` : `${last} left${g.period > 4 ? " in overtime" : ""}`;
  if (g.period < 4 || (g.period === 4 && left >= BIG_LEFT)) for (const p of g.players) if (p.pts >= BIG) out.push({ key: `big:${p.id}`, clutch: false, historic: true, title: `${p.name} has ${p.pts}`, body: `${score}. ${when}.` });
  const top = [...g.players].sort((a, b) => b.pts - a.pts)[0];
  const d = (g.why?.diff ?? []).map((q) => q.y), hi = Math.max(0, ...d), lo = Math.min(0, ...d), was = hi >= HOLE ? g.away : lo <= -HOLE ? g.home : null;
  if (g.period >= 4 && left <= FROM && left >= (was ? UNTIL_HOLE : UNTIL) && Math.abs(m) <= NEAR) {
    out.push({ key: "close", clutch: true, historic: !!was, title: score, body: `${when}. ${was ? `The ${nick(was)} were down ${was === g.away ? hi : -lo}.` : top?.pts ? `${top.name} has ${top.pts}.` : ""}`.trim() });
  }
  return out;
}

/* ---------- which phones, and what has been sent ---------- */
export const ALERT_DDL = ["CREATE TABLE IF NOT EXISTS alert_phones (endpoint TEXT PRIMARY KEY, who TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, clutch INTEGER NOT NULL, historic INTEGER NOT NULL, at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS alerts_sent (event_id TEXT NOT NULL, key TEXT NOT NULL, endpoint TEXT NOT NULL, who TEXT NOT NULL, at TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, note TEXT, PRIMARY KEY (event_id, key, endpoint))",
  "CREATE TABLE IF NOT EXISTS alert_open (who TEXT NOT NULL, event_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (who, event_id))"];
const tables = (env: Env) => once(env.DB, "alerts", () => env.DB.batch(ALERT_DDL.map((q) => env.DB.prepare(q))));
interface Row extends Phone { who: string; clutch: number; historic: number }

const told = new Map<string, number>();
/** Someone has this game's page on their screen: it asks every 20 seconds while it shows. Written at most every 45 seconds. */
export async function sawGame(env: Env, who: string, id: string, now = Date.now()): Promise<void> {
  const k = `${who}:${id}`; if (now - (told.get(k) ?? 0) < 45_000) return;
  if (told.size > 200) told.clear(); told.set(k, now); if ((await getSetting(env, "alerts")) !== "on") return; await tables(env);
  await env.DB.prepare("INSERT INTO alert_open (who, event_id, at) VALUES (?,?,?) ON CONFLICT(who, event_id) DO UPDATE SET at = excluded.at").bind(who, id, now).run();
}
const OPEN_MS = 100_000;

/** Who should hear about this alert: their switch for its kind is on, and for clutch time their ball on the game is orange. */
export const wants = (a: Alert, p: Pick<Row, "clutch" | "historic">, marked: boolean) => (a.historic && !!p.historic) || (a.clutch && !!p.clutch && marked);
export const markedFor = (g: GameRow, today: Today, night: number, who: string) => lit(isOurs(g, today.picks, night), today.taps.get(g.id), who);

/** Cron, every minute. Does nothing until someone has turned alerts on, and asks ESPN only about games in the second half's later stages. */
export async function alertTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<number> {
  if ((await getSetting(env, "alerts")) !== "on") return 0;
  await tables(env);
  const phones = (await env.DB.prepare("SELECT endpoint, who, p256dh, auth, clutch, historic FROM alert_phones").all<Row>()).results; if (!phones.length) return 0;
  const { games } = await slateNow(fetcher, now), late = games.filter((g) => g.state === "in" && /3rd|4th|OT/i.test(g.detail)); if (!late.length) return 0;
  const found: { g: GameRow; a: Alert }[] = [];
  for (const g of late) { // one after the other: each answer is about a megabyte
    try { for (const a of alertsIn(parseSummary(await espnJson(`${ESPN}/summary?event=${encodeURIComponent(g.id)}`, fetcher, now.getTime()), new Map(), now.getTime()))) found.push({ g, a }); } catch (e) { console.warn("alerts: a game could not be read, tried again next minute:", e); }
  }
  if (!found.length) return 0;
  const [today, open] = await Promise.all([todaysPicks(env, games, now, "home"), env.DB.prepare("SELECT who, event_id FROM alert_open WHERE at > ?").bind(now.getTime() - OPEN_MS).all<{ who: string; event_id: string }>()]), watching = new Set(open.results.map((r) => `${r.who}:${r.event_id}`));
  let sent = 0;
  for (const { g, a } of found) for (const p of phones) {
    if (!wants(a, p, markedFor(g, today, games.length, p.who)) || watching.has(`${p.who}:${g.id}`)) continue;
    // written down before it is sent: two overlapping runs can't ring twice, and a failure stays silent rather than late
    const mine = await env.DB.prepare("INSERT OR IGNORE INTO alerts_sent (event_id, key, endpoint, who, at, title, body) SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE NOT EXISTS (SELECT 1 FROM alerts_sent WHERE event_id = ?1 AND endpoint = ?3 AND at > ?8) RETURNING 1 ok").bind(g.id, a.key, p.endpoint, p.who, now.toISOString(), a.title, a.body, new Date(now.getTime() - APART_MS).toISOString()).first(); if (!mine) continue;
    const r = await send(env, p, { title: a.title, body: a.body, url: `${SITE}/game/${g.id}` }, Math.floor(now.getTime() / 1000), fetcher).catch((e) => ({ ok: false, gone: false, note: String(e).slice(0, 160) }));
    if (r.ok) sent++; else if (!r.gone) caught("an alert was not accepted by Apple")(r.note);
    await env.DB.batch([env.DB.prepare("UPDATE alerts_sent SET note = ? WHERE event_id = ? AND key = ? AND endpoint = ?").bind(r.note, g.id, a.key, p.endpoint), ...(r.gone ? [env.DB.prepare("DELETE FROM alert_phones WHERE endpoint = ?").bind(p.endpoint)] : [])]);
  }
  return sent;
}

/* ---------- the switches on the Account page ---------- */
const json = (x: unknown, status = 200) => Response.json(x, { status, headers: { "cache-control": "no-store" } });
/** POST {endpoint}: how this phone is set. POST {endpoint, keys, clutch, historic}: set it. Both off forgets the phone. The first time a phone is saved it gets one alert, so a phone that can't receive them shows it at once. */
export async function alertRoute(req: Request, env: Env, who: string, fetcher: typeof fetch = fetch): Promise<Response> {
  if (req.method !== "POST" || !(req.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "bad request" }, 400);
  if ((await getSetting(env, "alerts")) !== "on") return json({ error: "Alerts aren’t open yet." }, 404);
  const d = (await req.json().catch(() => null)) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown }; clutch?: unknown; historic?: unknown } | null, endpoint = String(d?.endpoint ?? "");
  if (!isApple(endpoint)) return json({ error: "Alerts work on an iPhone, from the home screen icon." }, 400);
  await tables(env);
  const had = await env.DB.prepare("SELECT clutch, historic FROM alert_phones WHERE endpoint = ? AND who = ?").bind(endpoint, who).first<{ clutch: number; historic: number }>();
  if (d!.clutch === undefined && d!.historic === undefined) return json({ clutch: !!had?.clutch, historic: !!had?.historic });
  const clutch = d!.clutch === true, historic = d!.historic === true;
  if (!clutch && !historic) { await env.DB.prepare("DELETE FROM alert_phones WHERE endpoint = ?").bind(endpoint).run(); return json({ clutch, historic }); }
  const p256dh = String(d!.keys?.p256dh ?? ""), auth = String(d!.keys?.auth ?? ""), size = (s: string) => { try { return unb64u(s).length; } catch { return 0; } };
  if (size(p256dh) !== 65 || size(auth) !== 16) return json({ error: "This phone’s answer couldn’t be read. Try again." }, 400);
  if (!had) {
    const r = await send(env, { endpoint, p256dh, auth }, { title: "Alerts are on", body: "You’ll only hear about games worth turning on.", url: `${SITE}/account` }, undefined, fetcher).catch((e) => ({ ok: false, note: String(e) }));
    if (!r.ok) { caught("a phone could not be set up for alerts")(r.note); return json({ error: "Apple didn’t accept this phone. Try again in a minute." }, 502); }
  }
  await env.DB.prepare("INSERT INTO alert_phones (endpoint, who, p256dh, auth, clutch, historic, at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET who = excluded.who, p256dh = excluded.p256dh, auth = excluded.auth, clutch = excluded.clutch, historic = excluded.historic")
    .bind(endpoint, who, p256dh, auth, +clutch, +historic, new Date().toISOString()).run();
  return json({ clutch, historic });
}

export const ALERT_CSS = `.sw{display:grid;grid-template-columns:minmax(0,1fr) 56px;gap:16px;align-items:center;border-top:1px solid var(--line);padding:15px 0}.sw b{display:block;font-size:18px}.sw p{margin:2px 0 0;font-size:16px;color:var(--body)}
.sw button{position:relative;width:56px;min-height:44px;padding:0;background:none}.sw button:before{content:"";position:absolute;inset:6px 0;border-radius:16px;background:#c9cfd8;transition:background .2s}.sw button:after{content:"";position:absolute;left:3px;top:9px;width:26px;height:26px;border-radius:50%;background:#fff;transition:transform .2s}.sw [aria-pressed=true]:before{background:var(--fg)}.sw [aria-pressed=true]:after{transform:translateX(24px)}
#al{border-top:1px solid var(--line);padding-top:12px;margin:0 0 8px;min-height:80px;font-size:16px;color:var(--mut)}`;
const KEY_NOTE = "Turning the ball off on a game also stops its clutch alert. You won’t get one for a game you already have open here.";
const row = (k: string, name: string, words: string) => `<div class="sw"><div><b>${name}</b><p>${words}</p></div><button type="button" data-al="${k}" aria-pressed="false" aria-label="${name} alerts" disabled></button></div>`;
/** What is on the page "Alerts on this phone" (src/account.ts), or nothing while the switch in jobs_settings is off. */
export async function alertPanel(env: Env): Promise<{ html: string; script: string } | null> {
  if ((await getSetting(env, "alerts")) !== "on") return null;
  const { pub } = await ourKeys(env);
  return { html: `${row("clutch", "Clutch time", "A game with an orange ball before tip is within 5 points in the last 5 minutes. About 7 a week.")}${row("historic", "Something historic", "In any game: a player reaches 45 with time left, or a team down 25 makes it close late. About 3 every 2 weeks.")}<p id="al" role="status" data-note="${KEY_NOTE}">${KEY_NOTE}</p>`,
    script: `{const KEY=${JSON.stringify(pub)},P=window.pushManager,say=document.getElementById("al"),B=[...document.querySelectorAll("[data-al]")],on={clutch:false,historic:false};let sub=null,busy=false;
const draw=()=>B.forEach(b=>b.setAttribute("aria-pressed",String(on[b.dataset.al]))),tell=t=>{say.textContent=t||say.dataset.note};
const post=async b=>{const r=await fetch("/api/alerts",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"That didn’t save. Try again.");return d};
const BLOCKED="Your iPhone is blocking these. Open Settings, Notifications, then this app, and allow them.";
(async()=>{if(!P)return tell("Alerts work on an iPhone, from the home screen icon. Open the site from there to turn them on.");
if(window.Notification&&Notification.permission==="denied")return tell(BLOCKED);
try{sub=await P.getSubscription();if(sub)Object.assign(on,await post({endpoint:sub.endpoint}));draw();B.forEach(b=>{b.disabled=false})}catch(e){tell("Couldn’t check this phone. Open this page again in a minute.")}})();
// the phone asks for permission only straight from a tap, so nothing may be awaited before subscribe
B.forEach(b=>{b.onclick=async()=>{if(busy)return;busy=true;const k=b.dataset.al,was={...on};on[k]=!on[k];draw();tell("");
try{if(!sub)sub=await P.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(KEY.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))});
const j=sub.toJSON();Object.assign(on,await post({endpoint:sub.endpoint,keys:j.keys,...on}));if(!on.clutch&&!on.historic){await sub.unsubscribe().catch(()=>{});sub=null}}
catch(e){Object.assign(on,was);tell(e.name==="NotAllowedError"?BLOCKED:e.message||"That didn’t save. Try again.")}finally{busy=false;draw()}}})}` };
}
