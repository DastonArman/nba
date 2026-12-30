import { days, failingKey, getJson, putJson, DATABASES, type Env, type Failing } from "./backup";
import { sha } from "./dump";

/** The alarm. It runs outside the site, so it still works when the site does not. Few emails, on purpose (Daston, Dec 29 2026: "Can I get less emails about the site btw? Most I archive immediately").
 *  At once: only what is urgent or a matter of who got in (URGENT). Everything else goes into kb_report guard:latest, which Claude reads and fixes every morning at 9:10 ET, and is mailed only when it is still broken after 3 days.
 *  Three sources: errors the Workers log (tail), the site's own checks (kb_report watch:latest), and what only an outsider can see: the site is down, its schedule stopped, a backup is late. */
const WAIT_MS = 3 * 864e5, REPEAT_MS = 7 * 864e5, SEEN_MS = 7 * 864e5, H = 3600e3, SITE = "https://dastonarman.com/";
const URGENT = /^(site_down|db_down|schedule_stopped|morning_silent|watch:(guessing$|ai_credit_out$|(connected|face|google|code):))/;
/** Never mailed: a budget running low stops by itself, and raising one is a card. The prepaid AI credit running out is the other thing (URGENT): nothing brings it back but Daston. */
const NEVER = /^watch:(spend_|mon:spend )/;
/** News about a sign-in, not something that gets fixed. */
const NOTICE = /^watch:(connected|face|google|code):/;
const SEEN = "guard:seen";   // the morning check writes { at } here after reading guard:latest
/** An uncaught error is listed at once. One the code caught and logged is listed the third time in a day: one-off network blips are not news. Errors are never mailed. */
/** A backup is tried every 10 minutes: three failures in one morning are a problem, with the reason, hours before it counts as late. */
const TRIES = 3;
const TIMES = { crash: 1, logged: 3 };
/** A script error on Daston's or Deanna's phone (src/phone.ts): always a bug of ours, so it is listed the first time. */
const PHONE = /^On a phone, /;
export interface Problem { key: string; text: string; detail?: string }
interface Listed { at: number; text: string; detail?: string }
interface State { open: Record<string, { since?: number; sent: number; text: string }>; errors: Record<string, number>; list?: Listed[]; siteBad: number }

const plain = (v: unknown) => typeof v === "string" ? v : JSON.stringify(v) ?? "";
/** The same failure with other numbers or ids in it is the same failure. */
export const kind = (s: string) => s.split("\n")[0].replace(/https?:\/\/\S+/g, "URL").replace(/[0-9a-f]{8,}/gi, "#").replace(/\d+/g, "#").slice(0, 160);

const recent = new Map<string, number>();   // per running copy: stop storing after enough repeats to decide
export async function tail(events: TraceItem[], env: Env): Promise<void> {
  const day = new Date().toISOString().slice(0, 10);
  for (const e of events) {
    const found: { crash: boolean; text: string }[] = e.exceptions.map((x) => ({ crash: true, text: `${x.name}: ${x.message}` }));
    if (/^exceeded/.test(e.outcome)) found.push({ crash: true, text: e.outcome === "exceededMemory" ? "ran out of memory" : "ran out of processing time" });
    for (const l of e.logs) if (l.level === "error") { const text = [l.message].flat().map(plain).join(" "); found.push({ crash: PHONE.test(text), text }); }
    for (const f of found) {
      const id = (await sha(`${e.scriptName} ${kind(f.text)}`)).slice(0, 16), k = `${day}/${id}`, n = (recent.get(k) ?? 0) + 1;
      if (n > TIMES.logged) continue;
      if (recent.size > 2000) recent.clear();
      recent.set(k, n);
      await env.BACKUPS.put(`errors/${k}/${crypto.randomUUID()}`, JSON.stringify({ at: Date.now(), worker: e.scriptName, crash: f.crash, text: f.text.slice(0, 600) }));
    }
  }
}

async function newErrors(env: Env, st: State, t: number): Promise<Problem[]> {
  const out: Problem[] = [], seen = new Map<string, string[]>();
  for (const day of [new Date(t - 864e5), new Date(t)].map((d) => d.toISOString().slice(0, 10))) {
    let cursor: string | undefined;
    do { const r = await env.BACKUPS.list({ prefix: `errors/${day}/`, cursor }); for (const o of r.objects) { const id = o.key.split("/")[2]; seen.set(id, [...(seen.get(id) ?? []), o.key]); } cursor = r.truncated ? r.cursor : undefined; } while (cursor);
  }
  for (const [id, keys] of seen) {
    if (t - (st.errors[id] ?? 0) < SEEN_MS) continue;
    const e = (await getJson<{ worker: string; crash: boolean; text: string }>(env.BACKUPS, keys[keys.length - 1]))!.v;
    if (keys.length < (e.crash ? TIMES.crash : TIMES.logged)) continue;
    out.push({ key: `error:${id}`, text: PHONE.test(e.text) ? `A page broke on a phone. ${kind(e.text).replace(PHONE, "")}` : `${e.worker === "nba-kb" ? "The site" : e.worker} ${e.crash ? "crashed on something" : "keeps failing at something"}: ${kind(e.text)}`, detail: e.text });
  }
  return out;
}

export async function problems(env: Env, st: State, t: number, get: typeof fetch = fetch): Promise<Problem[]> {
  const out: Problem[] = [];
  const up = await get(SITE, { signal: AbortSignal.timeout(20_000), redirect: "manual" }).then((r) => r.status < 500 ? "" : `error ${r.status}`, (e) => String(e).slice(0, 120));
  st.siteBad = up ? st.siteBad + 1 : 0;
  if (st.siteBad >= 2) out.push({ key: "site_down", text: `The website is not answering (${up}).` });
  try {
    const w = JSON.parse((await env.KB.prepare("SELECT value FROM kb_report WHERE key = 'watch:latest'").first<{ value: string }>())?.value ?? "null") as { at: string; alerts: { key: string; msg: string; fix: string }[] } | null;
    const h = w ? (t - Date.parse(w.at)) / H : Infinity;
    if (h > 1.75) out.push({ key: "schedule_stopped", text: `The site's background work has stopped: its last self-check was ${w ? `${Math.round(h)} hours` : "never"} ago. New episodes and scores may not be coming in.` });
    const seen = JSON.parse((await env.KB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(SEEN).first<{ value: string }>())?.value ?? "null") as { at: string } | null;
    const quiet = seen ? t - Date.parse(seen.at) : Infinity;
    if (!(quiet < WAIT_MS)) out.push({ key: "morning_silent", text: `Claude's morning check of the site has not run ${seen && quiet < Infinity ? `for ${Math.round(quiet / 864e5)} days` : "yet"}, so smaller problems may be going unseen.` });
    for (const a of w?.alerts ?? []) out.push({ key: `watch:${a.key}`, text: a.msg, detail: a.fix });
  } catch (e) { out.push({ key: "db_down", text: "The site's database could not be read.", detail: String(e).slice(0, 300) }); }
  for (const n of Object.keys(DATABASES)) {
    const last = (await days(env.BACKUPS, n)).pop();
    const f = (await getJson<Failing>(env.BACKUPS, failingKey(n)))?.v;
    if (f && f.tries >= TRIES) { out.push({ key: `backup_failing:${n}`, text: `The nightly backup of ${n} keeps failing. The last good one is ${last ? `from ${last}` : "missing"}.`, detail: f.error }); continue; }
    if (last && t - Date.parse(last + "T09:00:00Z") > 27 * H) out.push({ key: `backup_late:${n}`, text: `The nightly backup of ${n} did not finish. The last good one is from ${last}.` });
  }
  return out;
}

export async function watchTick(env: Env, t = Date.now(), get: typeof fetch = fetch): Promise<string | null> {
  const b = env.BACKUPS, st = (await getJson<State>(b, "state/alerts.json"))?.v ?? { open: {}, errors: {}, siteBad: 0 };
  const now = await problems(env, st, t, get), errors = await newErrors(env, st, t);
  const fixed: string[] = [];
  for (const [k, v] of Object.entries(st.open)) if (!now.some((p) => p.key === k)) { delete st.open[k]; if (v.sent && !NOTICE.test(k)) fixed.push(v.text); }
  for (const p of now) { const o = st.open[p.key]; st.open[p.key] = { since: o?.since ?? o?.sent ?? t, sent: o?.sent ?? 0, text: p.text }; }
  for (const [k, at] of Object.entries(st.errors)) if (t - at > SEEN_MS) delete st.errors[k];
  for (const p of errors) st.errors[p.key.slice(6)] = t;
  st.list = [...(st.list ?? []).filter((e) => t - e.at < SEEN_MS), ...errors.map((p) => ({ at: t, text: p.text, detail: p.detail }))].slice(-50);
  const iso = (x: number) => new Date(x).toISOString();
  await env.KB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('guard:latest', ?)").bind(JSON.stringify({ at: iso(t),
    open: now.map((p) => ({ ...p, since: iso(st.open[p.key].since!), mailed: st.open[p.key].sent > 0 })), errors: st.list.map((e) => ({ ...e, at: iso(e.at) })) })).run()
    .catch((e) => console.warn("list for the morning check not saved:", String(e).slice(0, 200)));   // a database that is down is mailed as db_down

  const due = now.filter((p) => { const o = st.open[p.key]; return !NEVER.test(p.key) && (URGENT.test(p.key) || t - o.since! >= WAIT_MS) && t - o.sent >= REPEAT_MS; });
  let subject: string | null = null;
  if (due.length) {
    subject = due.length === 1 ? `NBA site: ${due[0].text}`.slice(0, 110) : `NBA site: ${due.length} problems`;
    const text = [
      ...due.map((p) => `- ${p.text}${URGENT.test(p.key) ? "" : ` Broken since ${iso(st.open[p.key].since!).slice(0, 10)}.`}`),
      ...(fixed.length ? ["", "Fixed since the last email:", ...fixed.map((f) => `- ${f}`)] : []),
      "", "What to do: tell Claude in the NBA project \"look at the alert email\".", "", "Details for Claude:", ...due.map((p) => `${p.key}: ${p.detail ?? "no more detail"}`),
    ].join("\n");
    // sent first, remembered after: a failed send is tried again in 10 minutes
    if (env.EMAIL && env.ALERT_TO) await env.EMAIL.send({ from: { email: "guard@alerts.dastonarman.com", name: "NBA site" }, to: env.ALERT_TO, subject, text });
    else console.warn("no email set up:", subject);
    for (const p of due) st.open[p.key].sent = t;
  }
  await putJson(b, "state/alerts.json", st);
  return subject;
}
