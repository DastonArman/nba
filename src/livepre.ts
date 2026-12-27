/**
 * Pregame read (v3): who should win and why, how each season has gone, who's out, what could swing tonight, and three or four players who matter.
 * Code builds the evidence (src/livepack.ts), a model writes the sentences (Haiku 5.5, or Terra when jobs_settings `pregame_writer` = terra), code checks each line against the evidence and drops what doesn't hold.
 * Built only the first time someone opens that game, then saved.
 */
import type { Env } from "./ingest";
import { aiOf, anthropicUrl, paidFetch } from "./spend";
import { costOf, readChat, WRITERS } from "./writertest";
import { esc } from "./ui";
import { MODELS, PRICES } from "./kbreplay";
import type { Side } from "./live";
import { buildPack, episodeLink, packText, checkRead, repairNote, mergeChecked, fillGaps, READ_SYSTEM, READ_SCHEMA, SECOND_NOTE, type Checked, type Pack, type PackSide, type OutRow } from "./livepack";

type S = "away" | "home";
export interface PreRead {
  v: 3; verdict: string; rec: Record<S, string>; season: { side: S; text: string }[]; out: OutRow[];
  watch: { chip: string; call: string | null; lead: string; text: string }[];
  players: { name: string; side: S; call: string | null; text: string }[];
  takes: { speaker: string; show: string; episode: string; date: string; quote: string; link: string | null }[];
  regulars: { side: S; name: string }[]; dropped: number; tries: number; stats_as_of: string | null; players_as_of: string | null; model: string; usd: number; at: string;
}
/** Reads saved before Dec 24 2026. Still shown for games already played; a game that hasn't finished gets a new one. */
interface OldRead { v: 2; season: { side: S; text: string }[]; storylines: string[]; players: { name: string; side: S; text: string }[]; stats_as_of: string | null; at: string }

const LIVE_READS_DDL = "CREATE TABLE IF NOT EXISTS live_reads (event_id TEXT PRIMARY KEY, at INTEGER NOT NULL, model TEXT NOT NULL, usd REAL NOT NULL DEFAULT 0, status TEXT NOT NULL, read TEXT, error TEXT)";
export const ensureLiveReads = (env: Env) => env.DB.prepare(LIVE_READS_DDL).run();
/** Month-to-date pregame-read spend, added to the website chat cap. */
export async function liveReadSpend(env: Env, since: number): Promise<number> {
  try { return (await env.DB.prepare("SELECT COALESCE(SUM(usd),0) s FROM live_reads WHERE at >= ?").bind(since).first<{ s: number }>())?.s ?? 0; } catch { return 0; }
}

export const qOf = (db: D1Database) => async (sql: string, binds: unknown[] = []) => (await db.prepare(sql).bind(...binds).all<any>()).results;

/** How long a build may take before another may start. */
export const BUILD_S = 300;

export async function callHaiku(env: Env, system: string, user: string, schema: object = READ_SCHEMA, o: { model?: string; think?: boolean } = {}): Promise<{ data: any; usd: number }> {
  const model = o.model ?? MODELS.haiku;
  if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY not set");
  const res = await paidFetch(env, anthropicUrl(env), {
    method: "POST", headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model, max_tokens: o.think ? 16000 : 8000, system, thinking: { type: o.think ? "adaptive" : "disabled" }, output_config: { effort: o.think ? "medium" : "low", format: { type: "json_schema", schema } }, messages: [{ role: "user", content: user }] }),
  });
  if (!res.ok) throw new Error(`messages ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j: any = await res.json();
  const text = (j.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  const p = PRICES[model], u = j.usage ?? {};
  const usd = (((u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 1.25 + (u.cache_read_input_tokens ?? 0) * 0.1) * p.in + (u.output_tokens ?? 0) * p.out) / 1e6;
  // A bad reply was still paid for, so the cost travels with the error.
  const bad = (msg: string) => Object.assign(new Error(msg), { usd });
  if (j.stop_reason === "refusal") throw bad("model declined");
  if (j.stop_reason === "max_tokens") throw bad(`cut off at ${u.output_tokens} output tokens`);
  if (!text.trim()) throw bad(`empty reply (stop ${j.stop_reason}, blocks ${(j.content ?? []).map((b: any) => b.type).join(",")})`);
  try { return { data: JSON.parse(text), usd }; } catch { throw bad(`reply is not JSON: ${text.slice(0, 80)}`); }
}

/** The same notes and the same shape of answer, written by Terra. */
export async function askTerra(env: Env, user: string): Promise<{ data: any; usd: number }> {
  const ai = aiOf(env), w = WRITERS.terra; if (!ai) throw new Error("no AI binding");
  const r = readChat(await ai.run(w.model, { messages: [{ role: "system", content: `${READ_SYSTEM}\n\nReply with the JSON only.` }, { role: "user", content: user }], max_completion_tokens: 8000, ...w.extra, response_format: { type: "json_schema", json_schema: { name: "read", strict: true, schema: READ_SCHEMA } } }, { gateway: { id: "default" } }));
  const usd = costOf("terra", r.inTok, r.outTok);
  try { return { data: JSON.parse(r.text.slice(r.text.indexOf("{"), r.text.lastIndexOf("}") + 1)), usd }; } catch { throw Object.assign(new Error(`reply is not JSON: ${r.text.slice(0, 80)}`), { usd }); }
}

/**
 * Asks for a read. The writer thinks before it writes, which can take longer than the 30 seconds Cloudflare allows after a page is sent, so the page only leaves this note and the every-minute job (queuedReads) does the work.
 */
export async function queueRead(env: Env, id: string, now = new Date()): Promise<void> {
  await ensureLiveReads(env);
  const at = Math.floor(now.getTime() / 1000);
  await env.DB.prepare(`INSERT INTO live_reads (event_id, at, model, usd, status) VALUES (?, ?, ?, 0, 'queued')
    ON CONFLICT(event_id) DO UPDATE SET at = excluded.at, status = 'queued'
    WHERE NOT (live_reads.status IN ('building', 'queued') AND live_reads.at > ?) AND NOT (live_reads.status = 'ok' AND COALESCE(json_extract(live_reads.read, '$.v'), 0) = 3)`).bind(id, at, MODELS.haiku, at - BUILD_S).run();
}
/** Games waiting for a read. A request older than ten minutes is dropped: opening the page again renews it. */
export async function queuedReads(env: Env, now = new Date()): Promise<string[]> {
  try { return (await env.DB.prepare("SELECT event_id FROM live_reads WHERE status = 'queued' AND at > ? ORDER BY at LIMIT 4").bind(Math.floor(now.getTime() / 1000) - 600).all<{ event_id: string }>()).results.map((r) => r.event_id); } catch { return []; } // no table yet = nothing asked for
}

/**
 * Builds and stores the read. One statement claims the game, so two people opening it together pay for one read.
 * Every call's cost is added to the row as soon as it is known, and stays there through a failure or a rebuild, so the site cap sees all of it.
 * At most two calls: the second only when the first is missing its verdict, a season line or most of the points.
 */
export async function buildRead(env: Env, g: { id: string; away: Side; home: Side }, budgetOk: () => Promise<boolean>, now = new Date(), llm: typeof callHaiku = callHaiku, terra: typeof askTerra = askTerra): Promise<PreRead | null> {
  await ensureLiveReads(env);
  if (!(await budgetOk())) return null;
  const at = Math.floor(now.getTime() / 1000), set = async (key: string) => (await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = ?").bind(key).first<{ value: string }>().catch(() => null))?.value;
  let model = (await set("pregame_writer")) === "terra" ? WRITERS.terra.model : MODELS.haiku;
  const claim = await env.DB.prepare(`INSERT INTO live_reads (event_id, at, model, usd, status) VALUES (?, ?, ?, 0, 'building')
    ON CONFLICT(event_id) DO UPDATE SET at = excluded.at, model = excluded.model, status = 'building'
    WHERE NOT (live_reads.status = 'building' AND live_reads.at > ?) AND NOT (live_reads.status = 'ok' AND COALESCE(json_extract(live_reads.read, '$.v'), 0) = 3)`).bind(g.id, at, model, at - BUILD_S).run();
  if (!claim.meta.changes) return null;
  const before = await env.DB.prepare("SELECT error FROM live_reads WHERE event_id = ?").bind(g.id).first<{ error: string | null }>(); // why an earlier build failed; kept next to this one's notes
  let usd = 0;
  const paid = async (x: number) => { if (!x) return; usd += x; await env.DB.prepare("UPDATE live_reads SET usd = usd + ? WHERE event_id = ?").bind(x, g.id).run(); };
  // think = false is the try after a lost reply. Haiku takes that one, so a Terra outage never leaves a game without a read.
  const ask = async (user: string, think = true) => { if (!think) model = MODELS.haiku; try { const r = model === MODELS.haiku ? await llm(env, READ_SYSTEM, user, READ_SCHEMA, { think }) : await terra(env, user); await paid(r.usd); return r.data; } catch (e) { await paid(Number((e as { usd?: number })?.usd) || 0); throw e; } };
  try {
    if (!env.STATS_DB) throw new Error("stats database is not connected");
    const ps = (s: Side): PackSide => ({ espn_id: s.id, abbr: s.abbr, name: s.name, short: s.short, record: s.record });
    const pg = { away: ps(g.away), home: ps(g.home) };
    const pack = await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, now), text = packText(pack, pg);
    const { c, tries } = await writeRead(pack, pg, text, ask, budgetOk, (await set("pregame_second")) === "1");
    if (!c.verdict && !c.season.length) throw new Error("no line passed the check and there are no team stats to fall back on");
    const byId = new Map(pack.items.map((i) => [i.id, i]));
    const used = new Set([c.verdict, ...c.season, ...c.watch, ...c.players].flatMap((x) => x?.refs ?? []).filter((r) => byId.get(r)?.kind === "take"));
    const read: PreRead = {
      v: 3, verdict: c.verdict?.text ?? "", rec: { away: g.away.record, home: g.home.record }, season: c.season.map((x) => ({ side: x.side, text: x.text })), out: pack.out,
      watch: c.watch.map((x) => ({ chip: x.chip, call: x.call, lead: x.lead, text: x.text })), players: c.players.map((x) => ({ name: x.name, side: byId.get(x.ref)!.side as S, call: x.call, text: x.text })),
      takes: [...used].map((r) => { const t = byId.get(r)!; return { speaker: t.speaker!, show: t.show!, episode: t.episode ?? "", date: t.date!, quote: t.quote ?? "", link: t.link ?? null }; }),
      regulars: pack.regulars, dropped: c.dropped.length, tries, stats_as_of: pack.stats_as_of, players_as_of: pack.players_as_of, model, usd, at: now.toISOString(),
    };
    await env.DB.prepare("UPDATE live_reads SET status='ok', read=?, error=?, model=? WHERE event_id=?").bind(JSON.stringify(read), c.dropped.length || before?.error ? JSON.stringify([...(before?.error ? [{ where: "earlier build", text: "", why: before.error.slice(0, 300) }] : []), ...c.dropped]).slice(0, 2000) : null, model, g.id).run();
    return read;
  } catch (e) {
    console.error("pregame read failed:", e);
    await env.DB.prepare("UPDATE live_reads SET status='failed', error=? WHERE event_id=?").bind(String((e as Error).message ?? e).slice(0, 300), g.id).run();
    return null;
  }
}

/** From evidence to checked lines: a draft, one repair when parts are missing, then the second reading when it is on. */
export async function writeRead(pack: Pack, pg: { away: PackSide; home: PackSide }, text: string, ask: (user: string, think?: boolean) => Promise<any>, budgetOk: () => Promise<boolean>, second = false): Promise<{ c: Checked; tries: number }> {
  let first: any, tries = 1, lost = "";
  // A cut-off or empty first reply uses up the second try, without thinking, which is the short and sure way.
  try { first = await ask(text); } catch (e) { lost = String((e as Error).message ?? e).slice(0, 200); if (!(await budgetOk())) throw e; tries = 2; first = await ask(text, false); }
  let c = checkRead(first, pack); if (lost) c.dropped.push({ where: "first try", text: "", why: lost });
  const fix = tries === 1 ? repairNote(c, pack) : null;
  if (fix && (await budgetOk())) {
    tries = 2;
    try { const again = await ask(`${text}\n\n## Your last draft\n${JSON.stringify(first)}\n\n${fix}`); c = mergeChecked(c, checkRead(again, pack)); } catch (e) { c.dropped.push({ where: "second try", text: "", why: String((e as Error).message ?? e).slice(0, 200) }); }
  }
  if (second && c.verdict && (await budgetOk())) {
    const draft = { verdict: c.verdict, season: c.season, watch: c.watch.map(({ lead, text, refs }) => ({ lead, text, refs })), players: c.players.map(({ ref, text, refs }) => ({ ref, text, refs })) };
    try { const e = checkRead(await ask(`${text}\n\n## The draft\n${JSON.stringify(draft)}\n\n${SECOND_NOTE}`), pack); c = { ...mergeChecked(c, e), dropped: [...c.dropped, ...e.dropped.map((d) => ({ ...d, where: `edit ${d.where}` }))] }; } catch (e) { c.dropped.push({ where: "second reading", text: "", why: String((e as Error).message ?? e).slice(0, 200) }); }
  }
  return { c: fillGaps(c, pack, pg), tries };
}

/** status "old" = written by the previous version for a game that may not have been played yet, so the game page builds a new one. */
export async function storedRead(env: Env, id: string, now = Date.now()): Promise<{ status: string; read: PreRead | null; at: number } | null> {
  await ensureLiveReads(env);
  const r = await env.DB.prepare("SELECT status, read, at FROM live_reads WHERE event_id = ?").bind(id).first<{ status: string; read: string | null; at: number }>();
  if (!r) return null;
  const read = r.read ? JSON.parse(r.read) : null;
  return { status: r.status === "ok" && read?.v !== 3 && now / 1000 - r.at < 12 * 3600 ? "old" : r.status, read, at: r.at };
}

const short = (n: string) => { const p = n.split(" "); return p.length > 1 && !/^(Jr\.?|Sr\.?|II|III|IV)$/.test(p[p.length - 1]) ? p.slice(1).join(" ") : p.slice(-2).join(" "); };
const day = (d: string) => new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const row = (tag: string, html: string, call?: string | null) => `<tr><td class="k">${esc(tag)}${call ? `<em>${esc(call)}</em>` : ""}</td><td>${html}</td></tr>`;

/** One line a team: tonight's absences first, then the doubtful ones, then those out for a long time. Written by code from ESPN's report, never by the model. */
function outLine(out: OutRow[], s: S): string {
  const mine = out.filter((o) => o.side === s && o.regular && o.avail !== "probable"), name = (o: OutRow) => `${esc(short(o.name))}${o.what ? ` (${esc(o.what)})` : ""}`;
  const part = (label: string, f: (o: OutRow) => boolean) => { const xs = mine.filter(f); return xs.length ? `<b>${label}:</b> ${xs.map(name).join(", ")}.` : ""; };
  return [part("Out", (o) => o.avail === "out" && o.since === "new"), part("Doubtful", (o) => o.avail === "doubtful"), part("Questionable", (o) => o.avail === "questionable"), part("No word yet for tonight", (o) => o.avail === "unclear"), part("Out most of the season", (o) => o.avail === "out" && o.since === "long")].filter(Boolean).join(" ") || "No regulars out or in doubt.";
}
/** What ESPN's live list says now against what it said when the read was written. The page's list uses short names ("J. Morant") and only marks "Out" reliably. */
export function sinceWritten(r: PreRead, inj: { side: S; name: string; status: string }[]): string[] {
  if (!inj.length) return [];
  const nm = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.]/g, ""), key = (n: string) => { const p = nm(n).split(" "); return `${p[0][0]} ${p.slice(1).join(" ")}`; };
  const nowOut = new Set(inj.filter((i) => /^out/i.test(i.status)).map((i) => `${i.side} ${key(i.name)}`)), was = new Map(r.out.map((o) => [`${o.side} ${key(o.name)}`, o])), res: string[] = [];
  for (const p of r.regulars) if (nowOut.has(`${p.side} ${key(p.name)}`) && was.get(`${p.side} ${key(p.name)}`)?.avail !== "out") res.push(`${short(p.name)} is now out.`);
  for (const o of r.out) if (o.regular && o.avail === "out" && !nowOut.has(`${o.side} ${key(o.name)}`)) res.push(`${short(o.name)} is no longer listed as out.`);
  return res;
}
export function renderRead(r: PreRead, g: { away: Side; home: Side; state?: string; injuries?: { side: S; name: string; status: string }[] }, open: boolean, /** visitors see who said it and where, not the words or the link */ bare = false): string {
  const old = (r as unknown as OldRead)?.v === 2 ? (r as unknown as OldRead) : null;
  if (r?.v !== 3 && !old) return "";
  const box = (inner: string) => `<details class="more pre"${open ? " open" : ""}><summary>Pregame read</summary><div class="inner">${inner}</div></details>`;
  const saved = new Date(r.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
  const first = (tag: string, i: number) => (i ? "" : tag);
  if (old) return box(`<div class="why"><table>${old.season.map((x, i) => row(first("Season", i), `<b>${esc(g[x.side].abbr)}:</b> ${esc(x.text)}`)).join("")}${old.storylines.map((x, i) => row(first("Watch", i), esc(x))).join("")}${old.players.map((x, i) => row(first("Players", i), `<b>${esc(short(x.name))}:</b> ${esc(x.text)}`)).join("")}</table></div><div class="src">PBPStats${old.stats_as_of ? `, as of ${esc(old.stats_as_of)}` : ""}. Written ${esc(saved)} ET.</div>`);
  const changed = g.state === "pre" || g.state === undefined ? sinceWritten(r, g.injuries ?? []) : [];
  const rows = [
    ...r.season.map((x, i) => row(first("Season", i), `<b>${esc(g[x.side].abbr)}${r.rec[x.side] ? ` ${esc(r.rec[x.side])}` : ""}:</b> ${esc(x.text)}`)),
    ...(["away", "home"] as const).map((s, i) => row(first("Who's out", i), `<b>${esc(g[s].abbr)}</b> ${outLine(r.out, s)}`)),
    ...r.watch.map((x) => row(x.chip, `<b>${esc(x.lead)}.</b> ${esc(x.text)}`, x.call)),
    ...r.players.map((x, i) => row(first("Players", i), `<b>${esc(short(x.name))} (${esc(g[x.side].abbr)}):</b> ${esc(x.text)}`, x.call)),
  ].join("");
  // Stats are pulled overnight. If a pull failed, say how old the numbers are instead of letting them pass as last night's.
  const night = new Date(Date.parse(r.at) - 86400_000).toLocaleDateString("en-CA", { timeZone: "America/New_York" }), late = [r.stats_as_of && r.stats_as_of < night ? `team numbers stop at ${day(r.stats_as_of)}` : "", r.players_as_of && r.players_as_of < night ? `player numbers stop at ${day(r.players_as_of)}` : ""].filter(Boolean).join(" and ");
  const rep = r.out.filter((o) => o.regular && o.reported).map((o) => o.reported!).sort((a, b) => Date.parse(`${b} 2000`) - Date.parse(`${a} 2000`));
  const takes = r.takes.length ? `<details class="qs"><summary>Sources (${r.takes.length})</summary>${r.takes.map((q) => `${q.quote && !bare ? `<p class="qt">“${esc(q.quote)}”</p>` : ""}<div class="by">${esc(q.speaker)}, ${esc(q.show)}${q.episode ? `, ${!bare && episodeLink(q.link, null) ? `<a href="${esc(q.link!)}" rel="noopener">${esc(q.episode)}</a>` : esc(q.episode)}` : ""}, ${esc(q.date)}</div>`).join("")}</details>` : "";
  return box(`${r.verdict ? `<p class="pv">${esc(r.verdict)}</p>` : ""}${changed.length ? `<p class="chg"><b>Since this was written:</b> ${esc(changed.join(" "))}</p>` : ""}<div class="why"><table>${rows}</table></div>${takes}
<div class="src">PBPStats${r.stats_as_of ? ` through ${day(r.stats_as_of)}` : ""}${late ? ` (${late})` : ""} · EPM, DARKO · ESPN injury report${rep.length ? `, newest ${esc(rep[0])}` : ""} · Written by ${/terra/i.test(r.model) ? "Terra" : "Haiku"} ${esc(saved)} ET, each line checked against those numbers</div>`);
}
export const READ_CSS = `.qt{margin:8px 0 0;font-size:14px}.by{font-size:13px;color:var(--mut)}
.pre .pv{font:700 19px/1.32 Georgia,ui-serif,serif;margin:4px 0 12px;color:var(--fg)}.pre .chg{font-size:14px;margin:0 0 10px;border-left:3px solid var(--acc);padding-left:9px}
.pre .why td{color:var(--mut)}.pre .why td b{color:var(--fg)}.pre .why td.k{color:var(--fg)}
details.qs summary{cursor:pointer;font-size:13px;font-weight:700;padding:8px 0}`;
