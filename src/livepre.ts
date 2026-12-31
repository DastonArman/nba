/**
 * Pregame read (v3): who should win and why, how each season has gone, who's out, what could swing tonight, and three or four players who matter.
 * Code builds the evidence (src/livepack.ts), a model writes the sentences (Haiku 5.5, or Terra when jobs_settings `pregame_writer` = terra), code checks each line against the evidence and drops what doesn't hold.
 * Built the first time someone opens that game, then saved and kept right until tip: freshenTick.
 */
import type { HurtTap } from "./hurtcard";
import { once } from "./once";
import { inShort, shortName } from "./shortnames";
import type { Env } from "./ingest";
import { aiOf, anthropicUrl, etDay, paidFetch } from "./spend";
import { costOf, readChat, WRITERS } from "./writers";
import { esc } from "./ui";
import { MODELS, PRICES } from "./kbreplay";
import type { Side } from "./live";
import { buildPack, episodeLink, packText, checkRead, repairNote, mergeChecked, fillGaps, manCost, lastName, READ_SYSTEM, READ_SCHEMA, FORECAST, SECOND_NOTE, type Checked, type Pack, type PackSide, type OutRow } from "./livepack";

type S = "away" | "home";
export interface PreRead {
  v: 3; verdict: string; rec: Record<S, string>; season: { side: S; text: string }[]; out: OutRow[];
  watch: { chip: string; call: string | null; lead: string; text: string }[];
  players: { name: string; side: S; call: string | null; text: string }[];
  takes: { speaker: string; show: string; episode: string; date: string; quote: string; link: string | null }[];
  regulars: { side: S; name: string }[]; dropped: number; tries: number; stats_as_of: string | null; players_as_of: string | null; model: string; usd: number; at: string;
  /** the injury report and rosters it was written from (newsSig) */ sig?: string; /** expected margin then, home minus away */ margin?: number | null; /** times it was written again */ rewrites?: number; /** a change that matters came in and the new version isn't written yet */ due?: boolean;
}
/** Reads saved before Dec 24 2026. Still shown for games already played; a game that hasn't finished gets a new one. */
interface OldRead { v: 2; season: { side: S; text: string }[]; storylines: string[]; players: { name: string; side: S; text: string }[]; stats_as_of: string | null; at: string }

const LIVE_READS_DDL = "CREATE TABLE IF NOT EXISTS live_reads (event_id TEXT PRIMARY KEY, at INTEGER NOT NULL, model TEXT NOT NULL, usd REAL NOT NULL DEFAULT 0, status TEXT NOT NULL, read TEXT, error TEXT)";
export const ensureLiveReads = (env: Env) => once(env.DB, "live_reads", () => env.DB.prepare(LIVE_READS_DDL).run());
/** Month-to-date pregame-read spend, added to the website chat cap. */
export async function liveReadSpend(env: Env, since: number): Promise<number> {
  try { return (await env.DB.prepare("SELECT COALESCE(SUM(usd),0) s FROM live_reads WHERE at >= ?").bind(since).first<{ s: number }>())?.s ?? 0; } catch { return 0; }
}

export const qOf = (db: D1Database) => async (sql: string, binds: unknown[] = []) => (await db.prepare(sql).bind(...binds).all<any>()).results;

const packSide = (s: Side): PackSide => ({ espn_id: s.id, abbr: s.abbr, name: s.name, short: s.short, record: s.record });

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
/** Which of these games have never been asked for, or were asked for and dropped. One that failed waits for someone to open it. */
export async function unwritten(env: Env, ids: string[], now = new Date()): Promise<string[]> {
  await ensureLiveReads(env);
  const had = new Set((await env.DB.prepare("SELECT event_id FROM live_reads WHERE event_id IN (SELECT value FROM json_each(?)) AND NOT (status = 'queued' AND at <= ?)").bind(JSON.stringify(ids), Math.floor(now.getTime() / 1000) - 600).all<{ event_id: string }>()).results.map((r) => r.event_id));
  return ids.filter((id) => !had.has(id));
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
  const before = await env.DB.prepare("SELECT error, read FROM live_reads WHERE event_id = ?").bind(g.id).first<{ error: string | null; read: string | null }>(); // why an earlier build failed; kept next to this one's notes
  const last: PreRead | null = before?.read ? JSON.parse(before.read) : null;
  let usd = 0;
  const paid = async (x: number) => { if (!x) return; usd += x; await env.DB.prepare("UPDATE live_reads SET usd = usd + ? WHERE event_id = ?").bind(x, g.id).run(); };
  // think = false is the try after a lost reply. Haiku takes that one, so a Terra outage never leaves a game without a read.
  const ask = async (user: string, think = true) => { if (!think) model = MODELS.haiku; try { const r = model === MODELS.haiku ? await llm(env, READ_SYSTEM, user, READ_SCHEMA, { think }) : await terra(env, user); await paid(r.usd); return r.data; } catch (e) { await paid(Number((e as { usd?: number })?.usd) || 0); throw e; } };
  try {
    if (!env.STATS_DB) throw new Error("stats database is not connected");
    const pg = { away: packSide(g.away), home: packSide(g.home) };
    const sig = (await newsSig(env, now))([g.away.id, g.home.id]); // read before the evidence, so news that lands in between is seen as news next time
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
      sig, margin: pack.paper?.margin ?? null, rewrites: last?.v === 3 ? (last.rewrites ?? 0) + 1 : 0,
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

/* ---------- keeping a read right until tip ---------- */
/** How many times one game's read may be written again. After that code alone keeps it correct. */
export const MAX_REWRITES = 6;
/** What a read depends on that can change during the day, in one string per game: the day, and for each team its roster and every line of its injury report. One query for the league. */
export async function newsSig(env: Env, now = new Date()): Promise<(teams: string[]) => string> {
  const rows = await qOf(env.STATS_DB!)("SELECT p.team_espn_id t, p.player_id id, i.row_hash h FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.active = 1 AND p.team_espn_id IS NOT NULL ORDER BY p.player_id");
  return (teams) => { let h = 5381; for (const r of rows) if (teams.includes(String(r.t))) for (const c of `${r.t}:${r.id}:${r.h ?? ""};`) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return `${etDay(now)}:${h.toString(36)}`; };
}
const IN = (a?: string) => !a || a === "probable";
const wrote = (r: PreRead) => [r.verdict, ...r.season.map((x) => x.text), ...r.watch.map((x) => `${x.lead}. ${x.text}`), ...r.players.map((x) => x.text)].join(" ");
const names = (text: string, name: string) => new RegExp(`(?<!\\p{L})${lastName(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "u").test(text);
/** The men whose news changes what the read says: his new status takes away or gives back half a point or more, or a written line rests on him or is about him (his own line leaves his name out). Anyone else only moves in the list of who's out. */
export function changedMen(r: PreRead, pack: Pick<Pack, "out" | "paper">): string[] {
  const was = new Map(r.out.map((o) => [`${o.side} ${o.name}`, o])), is = new Map(pack.out.map((o) => [`${o.side} ${o.name}`, o])), text = wrote(r), res: string[] = [];
  for (const k of new Set([...was.keys(), ...is.keys()])) {
    const a = was.get(k), b = is.get(k), o = (b ?? a)!; if (a?.avail === b?.avail || (IN(a?.avail) && IN(b?.avail))) continue;
    const worth = pack.paper?.sides[o.side].men.find((m) => m.name === o.name)?.worth, cost = (x?: OutRow) => (x ? manCost({ avail: x.avail, worth: worth ?? 0, played: 1 }) : 0);
    if (names(text, o.name) || r.players.some((x) => x.name === o.name) || Math.abs(cost(b) - cost(a)) >= 0.5 || (o.regular && !b)) res.push(o.name); // back from the report: his worth is no longer in the margin's list, so any regular counts
  }
  return res;
}
/** The read put right by code alone: the new list of who's out, and no line that rests on old news. The verdict becomes the plain one until the writer has done it again. $0. */
export function correctRead(r: PreRead, men: string[], pack: Pack, g: { away: PackSide; home: PackSide }, shifted: boolean): PreRead {
  const old = (t: string) => men.some((m) => names(t, m)), none = { watch: [], players: [], dropped: [] };
  const plain = fillGaps({ ...none, verdict: shifted || old(r.verdict) ? null : { text: r.verdict, refs: [] }, season: r.season.filter((x) => !old(x.text)).map((x) => ({ ...x, refs: [] })) }, pack, g);
  return { ...r, out: pack.out, verdict: plain.verdict?.text ?? "", season: plain.season.map((x) => ({ side: x.side, text: x.text })), watch: r.watch.filter((x) => !old(`${x.lead} ${x.text}`)), players: r.players.filter((x) => !men.includes(x.name) && !old(x.text)) };
}
/**
 * Every five minutes until tip: a saved read whose injury report, roster or day has changed. Who's out is brought up to date for free. When the change matters to what is written,
 * code takes out the lines it made wrong at once and the writer does the whole read again (about half a cent). Nothing is left on the page with a note that it is old.
 */
export async function freshenTick(env: Env, budgetOk: () => Promise<boolean>, load: (id: string) => Promise<{ id: string; away: Side; home: Side; state?: string }>, now = new Date(), build: typeof buildRead = buildRead): Promise<{ updated: string[]; rewritten: string[] } | null> {
  if (now.getUTCMinutes() % 5 !== 2 || !env.STATS_DB) return null;
  const done = { updated: [] as string[], rewritten: [] as string[] }, at = Math.floor(now.getTime() / 1000);
  const rows = (await env.DB.prepare(`SELECT r.event_id id, r.read, p.away, p.home FROM live_reads r JOIN pregame_estimates p ON p.event_id = r.event_id
    WHERE p.tip > ? AND r.read IS NOT NULL AND json_extract(r.read, '$.v') = 3 AND NOT (r.status = 'building' AND r.at > ?)`).bind(now.toISOString().slice(0, 16), at - BUILD_S).all<{ id: string; read: string; away: string; home: string }>().catch((e) => { if (/no such table/.test(String(e))) return { results: [] }; throw e; })).results;
  if (!rows.length) return done;
  const sig = await newsSig(env, now), ids = new Map((await qOf(env.STATS_DB)("SELECT abbr, espn_id FROM teams")).map((t) => [String(t.abbr), String(t.espn_id)]));
  const due = rows.map((x) => ({ ...x, r: JSON.parse(x.read) as PreRead })).filter(({ r, away, home }) => r.due || r.sig !== sig([ids.get(away) ?? "", ids.get(home) ?? ""]));
  const one = async ({ id, r, read: was }: (typeof due)[number]) => {
    const g = await load(id); if (g.state && g.state !== "pre") return;
    const pg = { away: packSide(g.away), home: packSide(g.home) }, newSig = sig([g.away.id, g.home.id]), pack = await buildPack(qOf(env.STATS_DB!), qOf(env.DB), pg, now, { paperOnly: true });
    const men = changedMen(r, pack), margin = pack.paper?.margin ?? null, shifted = margin != null && r.margin != null && Math.abs(margin - r.margin) >= 1.5;
    const next: PreRead = { ...(men.length || shifted ? correctRead(r, men, pack, pg, shifted) : { ...r, out: pack.out }), rec: { away: g.away.record, home: g.home.record }, sig: newSig };
    next.margin = men.length || shifted || r.margin == null ? margin : r.margin; // small moves add up against the margin it was written at
    next.due = r.due || !r.sig || men.length > 0 || shifted || etDay(new Date(r.at)) < etDay(now) || undefined; // a read written yesterday has yesterday's ranks
    if (next.due && (r.rewrites ?? 0) >= MAX_REWRITES) next.due = undefined;
    const saved = await env.DB.prepare("UPDATE live_reads SET read = ?, status = 'ok' WHERE event_id = ? AND read = ? AND NOT (status = 'building' AND at > ?)").bind(JSON.stringify(next), id, was, at - BUILD_S).run();
    if (!saved.meta.changes) return; // someone else got here first
    done.updated.push(id);
    if (!next.due || !(await budgetOk())) return; // no budget: it stays due, and what is on the page is already correct
    await env.DB.prepare("UPDATE live_reads SET status = 'redo' WHERE event_id = ?").bind(id).run();
    if (await build(env, g, budgetOk, now)) { done.rewritten.push(id); return; }
    // a failed try counts, so a broken writer can't be paid over and over
    await env.DB.prepare("UPDATE live_reads SET status = 'ok', read = ? WHERE event_id = ? AND status IN ('redo', 'failed')").bind(JSON.stringify({ ...next, rewrites: (r.rewrites ?? 0) + 1 }), id).run();
  };
  for (let i = 0; i < due.length; i += 4) for (const x of await Promise.allSettled(due.slice(i, i + 4).map(one))) if (x.status === "rejected") console.warn("pregame read not brought up to date:", x.reason); // asked again in five minutes
  return done;
}

/** status "old" = written by the previous version for a game that may not have been played yet, so the game page builds a new one. */
export async function storedRead(env: Env, id: string, now = Date.now()): Promise<{ status: string; read: PreRead | null; at: number } | null> {
  await ensureLiveReads(env);
  const r = await env.DB.prepare("SELECT status, read, at FROM live_reads WHERE event_id = ?").bind(id).first<{ status: string; read: string | null; at: number }>();
  if (!r) return null;
  const read = r.read ? JSON.parse(r.read) : null;
  if (read?.v === 3) return { status: "ok", read, at: r.at }; // while a new version is being written, or if that failed, the one it replaces stays up
  return { status: r.status === "ok" && read?.v !== 3 && now / 1000 - r.at < 12 * 3600 ? "old" : r.status, read, at: r.at };
}

const day = (d: string) => new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const row = (tag: string, html: string, call?: string | null) => `<tr><td class="k">${esc(tag)}${call ? `<em>${esc(call)}</em>` : ""}</td><td>${html}</td></tr>`;

/** One line a team: tonight's absences first, then the doubtful ones, then those out for a long time. Written by code from ESPN's report, never by the model. */
function outLine(out: OutRow[], s: S, tap: HurtTap = (_, x) => x): string {
  const mine = out.filter((o) => o.side === s && o.regular && o.avail !== "probable"), name = (o: OutRow) => tap(o.name, `${esc(shortName(o.name))}${o.what ? ` (${esc(o.what)})` : ""}`);
  const part = (label: string, f: (o: OutRow) => boolean) => { const xs = mine.filter(f); return xs.length ? `<b>${label}:</b> ${xs.map(name).join(", ")}.` : ""; };
  return [part("Out", (o) => o.avail === "out" && o.since === "new"), part("Doubtful", (o) => o.avail === "doubtful"), part("Questionable", (o) => o.avail === "questionable"), part("No word yet for tonight", (o) => o.avail === "unclear"), part("Out most of the season", (o) => o.avail === "out" && o.since === "long")].filter(Boolean).join(" ") || "No regulars out or in doubt.";
}
/** Both teams' absences as table rows: the one place a page says who is out. */
const outRows = (out: OutRow[], g: { away: Side; home: Side }, tap?: HurtTap) => table((["away", "home"] as const).map((s) => row("", `<b>${esc(g[s].abbr)}</b> ${outLine(out, s, tap)}`)).join(""));
const table = (rows: string) => (rows ? `<div class="why"><table>${rows}</table></div>` : ""), sec = (t: string, html: string) => (html ? `<div class="sec">${t}</div>${html}` : "");
/** The list with pictures and what it does to each team's rank (src/injurycost.ts), before tip only. Null = the words above. */
export type Costs = (out: OutRow[]) => string | null;
const outPart = (out: OutRow[], g: { away: Side; home: Side }, costs?: Costs, tap?: HurtTap) => { const c = costs?.(out); return c ? sec("Who’s out", c) : sec("Who’s out", outRows(out, g, tap)); };
/** The same list for a game with no read yet. */
export async function whosOut(env: Env, g: { away: Side; home: Side }, now = new Date(), costs?: Costs, tap?: HurtTap): Promise<string> {
  if (!env.STATS_DB) return "";
  const { out } = await buildPack(qOf(env.STATS_DB), qOf(env.DB), { away: packSide(g.away), home: packSide(g.home) }, now, { paperOnly: true });
  return outPart(out, g, costs, tap);
}
/** The read cut into the pieces a game's page puts under its tabs before tip (src/live.ts). Safe HTML, "" for a piece it hasn't got. */
export interface ReadParts { /** plain text */ verdict: string; season: string; out: string; watch: string; players: string; foot: string }
export function readParts(r: PreRead, g: { away: Side; home: Side }, /** visitors see who said it and where, not the words or the link */ bare = false, costs?: Costs, /** the game has questions (src/gameplan.ts), which take the place of the points to watch */ asked = false, /** opens an injured player's card */ tap?: HurtTap): ReadParts | null {
  const old = (r as unknown as OldRead)?.v === 2 ? (r as unknown as OldRead) : null;
  if (r?.v !== 3 && !old) return null;
  if (old) return { verdict: "", season: sec("This season", table(old.season.map((x) => row("", `<b>${esc(g[x.side].abbr)}:</b> ${esc(x.text)}`)).join(""))), out: "", watch: sec("What to watch", table(old.storylines.map((x) => row("", esc(x))).join(""))), players: sec("Players to watch", table(old.players.map((x) => row("", `<b>${esc(x.name)}:</b> ${esc(x.text)}`)).join(""))), foot: "" };
  const all = [...r.out, ...r.regulars, ...r.players].map((x) => x.name), called = (t: string) => inShort(t, all), say = (t: string) => esc(called(t)); // the model writes last names, the page says what fans say
  // Stats are pulled overnight. If a pull failed, say how old the numbers are instead of letting them pass as last night's.
  const night = new Date(Date.parse(r.at) - 86400_000).toLocaleDateString("en-CA", { timeZone: "America/New_York" }), late = r.stats_as_of && r.stats_as_of < night && r.stats_as_of === r.players_as_of ? `team and player numbers stop at ${day(r.stats_as_of)}` : [r.stats_as_of && r.stats_as_of < night ? `team numbers stop at ${day(r.stats_as_of)}` : "", r.players_as_of && r.players_as_of < night ? `player numbers stop at ${day(r.players_as_of)}` : ""].filter(Boolean).join(" and ");
  const takes = r.takes.length ? `<details class="qs"><summary>Sources (${r.takes.length})</summary>${r.takes.map((q) => `${q.quote && !bare ? `<p class="qt">“${esc(q.quote)}”</p>` : ""}<div class="by">${esc(q.speaker)}, ${esc(q.show)}${q.episode ? `, ${!bare && episodeLink(q.link, null) ? `<a href="${esc(q.link!)}" rel="noopener">${esc(q.episode)}</a>` : esc(q.episode)}` : ""}, ${esc(q.date)}</div>`).join("")}</details>` : "";
  return {
    verdict: called(r.verdict ?? ""),
    season: sec("This season", table(r.season.map((x) => row("", `<b>${esc(g[x.side].abbr)}${r.rec[x.side] ? ` ${esc(r.rec[x.side])}` : ""}:</b> ${say(x.text)}`)).join(""))),
    out: outPart(r.out, g, costs, tap),
    watch: sec("What to watch", table((asked ? [] : r.watch.filter((x) => !FORECAST.test(`${x.lead}. ${x.text}`))).map((x) => row(x.chip, `<b>${say(x.lead)}.</b> ${say(x.text)}`, x.call && !FORECAST.test(x.call) ? x.call : null)).join(""))),
    players: sec("Players to watch", table(r.players.filter((x) => !r.out.some((o) => o.name === x.name && o.avail === "out") && !FORECAST.test(x.text)).map((x) => row("", `<b>${esc(x.name)} (${esc(g[x.side].abbr)}):</b> ${say(x.text)}${x.call && !FORECAST.test(x.call) ? ` <em>${esc(x.call)}</em>` : ""}`)).join(""))), // whatever a saved read holds, a man listed out above never gets a line about his night
    foot: `${takes}${late ? `<p class="src">${late[0].toUpperCase()}${late.slice(1)}.</p>` : ""}`,
  };
}
/** The whole read in one piece: the card on a game's page once it has started. */
export function renderRead(r: PreRead, g: { away: Side; home: Side }, bare = false, costs?: Costs, asked = false, tap?: HurtTap): string {
  const p = readParts(r, g, bare, costs, asked, tap); return p ? `${p.verdict ? `<p class="pv">${esc(p.verdict)}</p>` : ""}${p.season}${p.out}${p.watch}${p.players}${p.foot}` : "";
}
/** The preview page (`previewPage` in src/live.ts): the shape it had in the card, with the page's own title over it. */
export const PREVIEW_CSS = ".pvp{margin-top:18px}.pvp>.hr:first-child,.pvp>.sec:first-child{border-top:0;margin-top:0}";
export const READ_CSS = `.qt{margin:8px 0 0}.by{font-size:14px;color:var(--mut)}
.pv{font-size:22px;font-weight:700;line-height:1.24;letter-spacing:-.02em;margin:0;max-width:none;color:var(--fg);text-wrap:pretty}.why td>em{font-style:normal;background:var(--pale);color:var(--fg);font-weight:600;font-size:14px;padding:1px 6px;border-radius:4px;white-space:nowrap}`;
