/**
 * "Why they won": a written explanation of every finished game, ready the next morning (his card, Dec 25 2026; GPT-6.1 Terra, about 1.3 cents a game).
 * Everything a game page or chat already states comes from the saved report (gamereport.ts). This adds what a box score can't say: what changed with a player on
 * the bench, what the coaches said, what analysts saw. Nothing is fetched or written when a page opens.
 *
 * jobs_settings: game_story = on (everyone sees it), preview (written, shown only with ?story=1) or off. game_story_run = <event id> writes one game now.
 */
import { saidSummary } from "./kbnames";
import type { Env } from "./ingest";
import { aiOf } from "./spend";
import { getSetting, setSetting } from "./jobs";
import { visibleCond } from "./kbchange";
import { iqRatings, leagueOf, showName, teamLine, type League, type Metric } from "./briefdata";
import { fold, personKey } from "./answerpack";
import { unzip, type GameReport } from "./gamereport";
import { gameText } from "./gamenotes";
import { boards } from "./gamesheet";
import { parsePlays, sources, stints, type Ev, type HA, type PlayerBase, type WhyRow } from "./livewhy";
import { nick } from "./rows";
import { isSponsorRead } from "./kbtools";
import { noReaders } from "./answerwriter";
import { costOf, readChat, WRITERS } from "./writers";
import { queryTeam } from "../stats/src/teamquery";
import { readQuotes } from "../stats/src/quotes";

export const STORY_V = 4; // 4 = after a fresh reader, the same day: what carries over is never a forecast, gray lines add something, plain words; 2 = rows as at night (`side` on a reason), Dec 31 2026; 3 = after reading the first 15 real ones, the same morning: nicknames, the night's own faces, no luck score in the words
export const STORY_CAP_USD = 7; // a month, his limit (Dec 26 2026); about $5 expected
const HOLD = 0.06, MAX_WRITES = 2, MAX_TRIES = 3, CLIP_CHARS = 10_000, MORE = 2500;
export const STATS = ["points", "rebounds", "assists", "turnovers", "plus-minus", "shooting", "threes", "free throws"] as const;
export interface StorySource { name: string; date: string; url: string | null }
/** `head` and `text` are all a story of version 1 has; the rest makes it a row of the night's shape (his pick "1. Same rows as at night", Dec 30 2026). Numbers and places are filled in by code, the writer only says which. */
export interface Point { head: string; text: string; /** the team it helped, or the team it is about in "What will carry over" */ side?: HA; line?: string; /** ESPN ids of the men in the picture, one or two of one team */ men?: string[]; num?: string; unit?: string; /** whose number, and the stat whose color it takes when unusual */ of?: HA; norm?: WhyRow["norm"]; /** 1 to 30 this season, on the day it was written */ place?: number }
export interface StoryPlayer { id: string; side: HA; effect: "helped" | "hurt"; key: string; detail: string }
export interface Band { from: number; to: number }
/** `shade` is only in stories of version 1: the numbered moments took its place on the graph. */
export interface GameStory { v: number; verdict: string; reasons: Point[]; players: StoryPlayer[]; last: Point[]; shade?: { bands: Band[]; caption: string } | null; /** the last day in the season places */ asOf?: string; sources: StorySource[] }
export interface DraftReason { helped: string; head: string; line: string; who: string[]; of: string; stat: string; text: string; used: string[] }
export interface DraftLast { team: string; head: string; place: string; text: string; used: string[] }
export interface Draft { verdict: string; reasons: DraftReason[]; players: { name: string; effect: "helped" | "hurt"; stat: string; detail: string }[]; last: DraftLast[] }
export interface Clip { id: string; who: string; text: string; source: StorySource; order: number }
/** `facts` is the part worked out by code: only its numbers may be used, since hosts misremember them. */
export interface Notes { text: string; facts: string; clips: Clip[]; chars: number; /** each team's places out of 30 */ places?: Record<HA, Partial<Record<Metric, number>>>; asOf?: string }

/* ---------- facts only this page needs ---------- */
const other = (s: HA): HA => (s === "home" ? "away" : "home");
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const pct = (x: { m: number; a: number }) => (x.a >= 20 ? `${Math.round((100 * x.m) / x.a)}%` : null);
export const last = (n: string) => n.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/, "").split(" ").pop()!;
export const gameMinutes = (r: GameReport) => 48 + 5 * Math.max(0, r.period - 4);
/** One line for everyone who mattered: his night, his usual, and what the score did with and without him. */
export function playerLines(r: GameReport, base: Map<string, PlayerBase>): string {
  const all = gameMinutes(r);
  return (["away", "home"] as const).map((s) => { const margin = r[s].score - r[other(s)].score;
    return `${r[s].name}:\n${r.players.filter((p) => p.side === s && p.min >= 8).sort((a, b) => b.min - a.min).map((p) => {
      const b = base.get(p.id), three = b && pct(b.three), off = all - p.min;
      return `- ${p.full}: ${p.min} minutes, ${p.pts} points${b ? ` (usual ${Math.round(b.ppg)})` : ""}, ${p.fgm} of ${p.fga} shots, ${p.tpm} of ${p.tpa} on threes${three ? ` (${three} this season before this game)` : ""}, ${p.ftm} of ${p.fta} free throws, ${p.reb} rebounds, ${p.ast} assists, ${p.to} turnovers, ${p.pf} fouls. Plus-minus ${signed(p.pm)}${off >= 4 ? `; the other ${off} minutes without him ${signed(margin - p.pm)}` : ""}.`; }).join("\n")}`; }).join("\n");
}

/* ---------- how the game was played, from the play list ---------- */
const clockAt = (t: number) => { const p = t <= 2880 ? Math.min(4, 1 + Math.floor(t / 720)) : 5 + Math.floor((t - 2880.01) / 300), left = Math.round((p <= 4 ? p * 720 : 2880 + (p - 4) * 300) - t); return `${p <= 4 ? `Q${p}` : p === 5 ? "OT" : `${p - 4}OT`} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
/** Shot choice by half, long scoring droughts, big quarters, who set up what, starters against bench, starters who left, and a close finish. */
export function flowLines(r: GameReport, espn: any, st: Map<string, [number, number][]>): string {
  const evs = parsePlays(espn, r.home.id), L: string[] = [], order = ["away", "home"] as const, name = new Map(r.players.map((p) => [p.id, p])), shot = (e: Ev) => e.k === "three" || e.k === "rim" || e.k === "mid";
  const lead = (t: number) => { let y = 0; for (const q of r.why?.diff ?? []) { if (q.x > t) break; y = q.y; } return y; };
  const score = (t: number) => { const y = lead(t); return y === 0 ? "tied" : `${(y > 0 ? r.home : r.away).abbr} by ${Math.abs(y)}`; };
  for (const [half, from, to] of [["First half", 0, 1440], ["After halftime", 1440, 9999]] as const) {
    const s = sources(evs.filter((e) => (from === 0 ? e.period <= 2 : e.period > 2))), z = (x: HA, k: "rim" | "three") => `${s[x][k].m} of ${s[x][k].a}`, mid = (x: HA) => `${s[x].paint.m + s[x].mid.m} of ${s[x].paint.a + s[x].mid.a}`;
    L.push(`- ${half} shots. ${order.map((x) => `${r[x].abbr}: ${z(x, "three")} on threes, ${z(x, "rim")} at the rim, ${mid(x)} on 2s away from the rim`).join(". ")}.`);
  }
  for (const s of order) {
    const made = [0, ...evs.filter((e) => e.side === s && e.made && shot(e)).map((e) => e.t), gameMinutes(r) * 60]; let best = [0, 0]; for (let i = 1; i < made.length; i++) if (made[i] - made[i - 1] > best[1] - best[0]) best = [made[i - 1], made[i]];
    if (best[1] - best[0] >= 240) L.push(`- Longest drought: ${r[s].name} went ${mmss(best[1] - best[0])} without a basket, from ${clockAt(best[0])} to ${clockAt(best[1])}. Missed shots in it: ${evs.filter((e) => e.side === s && shot(e) && !e.made && e.t >= best[0] && e.t <= best[1]).length}. The score went from ${score(best[0])} to ${score(best[1] - 1)}.`);
  }
  const q = new Map<string, number>(); for (const e of evs) if (e.made && e.pts) { const k = `${e.who}|${e.period}`; q.set(k, (q.get(k) ?? 0) + e.pts); }
  for (const [k, n] of [...q].sort((a, b) => b[1] - a[1]).slice(0, 5)) { const [id, p] = k.split("|"), x = name.get(id); if (x && n >= 10) L.push(`- ${x.full} scored ${n} in ${+p <= 4 ? `Q${p}` : "overtime"}.`); }
  const set = new Map<string, Record<string, number>>(), byId = new Map((espn.plays ?? []).map((p: any) => [String(p.id ?? ""), p]));
  for (const e of evs) if (e.made && shot(e)) { const h = (byId.get(e.id) as any)?.participants?.[1]?.athlete?.id, a = h && name.get(String(h)); if (a && a.side === e.side) { const m = set.get(a.id) ?? {}; m[e.k] = (m[e.k] ?? 0) + 1; const to = `>${e.who}`; m[to] = (m[to] ?? 0) + 1; set.set(a.id, m); } }
  for (const [id, m] of set) { const p = name.get(id)!; if (p.ast < 7) continue; const top = Object.entries(m).filter(([k]) => k[0] === ">").sort((a, b) => b[1] - a[1])[0]; L.push(`- Of ${p.full}'s ${p.ast} assists, ${m.three ?? 0} were for threes and ${m.rim ?? 0} at the rim${top && top[1] >= 3 ? `; ${top[1]} went to ${name.get(top[0].slice(1))?.full}` : ""}.`); }
  const first = new Set<string>((espn.boxscore?.players ?? []).flatMap((t: any) => (t.statistics?.[0]?.athletes ?? []).filter((a: any) => a.starter).map((a: any) => String(a.athlete?.id))));
  for (const s of order) { const mine = r.players.filter((p) => p.side === s && p.min > 0), five = mine.filter((p) => first.has(p.id)); if (five.length !== 5) continue; const b = mine.filter((p) => !first.has(p.id)).reduce((n, p) => n + p.pts, 0);
    L.push(`- ${r[s].name} started ${five.map((p) => p.full).join(", ")}. The bench scored ${b} of ${r[s].score}.`);
    for (const p of five) { const l = st.get(p.id), end = l?.[l.length - 1]?.[1]; if (end && end < 2160 && p.min < 20) L.push(`- ${p.full} started but played ${p.min} minutes and did not return after ${clockAt(end)}.`); } }
  if (r.period > 4 || Math.abs(lead(2580)) <= 8) L.push(`- With 5:00 left in Q4 the score was ${score(2580)}. After that: ${order.map((s) => { const z = evs.filter((e) => e.side === s && shot(e) && e.t >= 2580); return `${r[s].abbr} made ${z.filter((e) => e.made).length} of ${z.length} shots`; }).join(", ")}.`);
  // how a close game was closed out, play by play
  const all = gameMinutes(r) * 60, end = evs.filter((e) => e.t >= all - 150); if (Math.abs(lead(all - 150)) <= 7) { const rows = end.flatMap((e) => { const p = byId.get(e.id) as any, t = String(p?.text ?? "").replace(/\s+/g, " ").trim(); return t && (shot(e) || e.k === "ft" || e.k === "to" || (e.k === "foul" && /offensive|flagrant/i.test(t))) ? [`  ${e.clock} ${t}${e.made ? ` (${r.away.abbr} ${e.away}, ${r.home.abbr} ${e.home})` : ""}`] : []; }); if (rows.length) L.push(`- The last 2:30, play by play:\n${rows.slice(0, 30).join("\n")}`); }
  return L.join("\n");
}

/* ---------- what was said ---------- */
interface Seg { id: number; item: number; idx: number; speaker: string | null; text: string; show: string; title: string; url: string | null; at: string; block: number | null; probably: number }
/** ESPN's short name, the full name's last word, and the way hosts shorten it. */
const nicks = (t: { short: string; name: string }) => [...new Set([t.short, t.name.split(" ").pop()!, ...(t.short === "Timberwolves" ? ["Wolves"] : t.short === "Cavaliers" ? ["Cavs"] : t.short === "76ers" ? ["Sixers", "Philly"] : t.short === "Mavericks" ? ["Mavs"] : [])])];
const safeUrl = (u: string | null) => (u && /^https:\/\/(?:www\.)?(?:hoopsrumors\.com|talkbasket\.net|bsky\.app)\//.test(u) ? u : null); // show links can hold a private feed token
const hits = (t: string, names: string[]) => names.reduce((n, x) => n + (t.match(new RegExp(`\\b${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"))?.length ?? 0), 0);
/** Words that mean someone is explaining how the game was played. */
const HOW = /\b(?:defen[cs]\w*|offen[cs]\w*|coverage|drop|switch\w*|zone|match-?ups?|paint|rim|threes?|shots?|turnovers?|rebound\w*|glass|transition|line-?ups?|bench|starters?|adjust\w*|pick.and.roll|screens?|trap\w*|doubl\w*|guard\w*|minutes|quarter|fouls?|size|pace|rotations?|attack\w*|drives?|driving|because|effort|spacing|post|layups?)\b/g;
const pieces = (t: string) => { const out: string[] = []; let c = ""; for (const x of t.replace(/\s+/g, " ").split(/(?<=[.!?]) (?=[A-Z])/)) { if (c && c.length + x.length > 650) { out.push(c); c = ""; } c = c ? `${c} ${x}` : x; } if (c) out.push(c.slice(0, 1400)); return out; };
/** The parts of shows and posts that came out after the game and talk about both teams, best first, kept whole and in order. */
export function pickClips(r: GameReport, segs: Seg[], iq: (who: string) => string | null, room = CLIP_CHARS): { segs: Seg[]; score: number }[] {
  const names = (s: HA) => [...nicks(r[s]), ...r.players.filter((p) => p.side === s && p.min >= 12).map((p) => last(p.full))], H = names("home"), A = names("away"), TH = nicks(r.home), TA = nicks(r.away);
  const groups = new Map<string, Seg[]>(); for (const s of segs) { const k = `${s.item}:${s.block ?? "-"}`; groups.set(k, [...(groups.get(k) ?? []), s]); }
  const own = [...groups.values()].map((g) => {
    const t = `${g[0].title} ${g.map((x) => x.text).join(" ")}`, h = hits(t, H), a = hits(t, A), both = Math.min(hits(t, TH), hits(t, TA)), long = t.length > 1200;
    const top = g.some((x) => ["Gold", "Expert"].includes(iq(x.speaker ?? "") ?? "")) ? 1.3 : 1;
    return { segs: g.sort((x, y) => x.idx - y.idx), score: both >= 1 && Math.min(h, a) >= (long ? 4 : 1) ? (Math.min(h, a) / Math.max(1, t.length / 1500)) * top + (long ? 2 : 0) : 0 };
  }).filter((g) => g.score > 0).sort((x, y) => y.score - x.score);
  const out: { segs: Seg[]; score: number }[] = []; let left = room;
  for (const g of own) {
    // a host can talk for ten minutes without a break: cut into pieces, keep the ones that explain the game, and put them back in order
    const bits = g.segs.flatMap((s) => pieces(s.text).map((text, k) => ({ s, k, text }))).filter((x) => x.text.length >= 90 && !isSponsorRead(x.text) && !/locked on podcast network|your first listen/i.test(x.text))
      .map((x) => ({ ...x, v: (new Set(x.text.toLowerCase().match(HOW) ?? []).size + Math.min(4, hits(x.text, [...H, ...A]))) / Math.sqrt(Math.max(350, x.text.length)) })).filter((x) => x.v > 0.1).sort((x, y) => y.v - x.v);
    const cap = Math.min(left, own.length > 1 ? room * 0.6 : room), keep: typeof bits = []; let n = 0; for (const x of bits) { if (n + x.text.length > cap) continue; n += x.text.length; keep.push(x); }
    left -= n; if (keep.length) out.push({ ...g, segs: keep.sort((x, y) => x.s.idx - y.s.idx || x.k - y.k).map((x) => ({ ...x.s, text: x.text })) }); if (left < 300) break;
  }
  return out;
}
async function clipsFor(env: Env, r: GameReport): Promise<Clip[]> {
  const tip = Date.parse(r.start), from = new Date(tip + 2 * 3600_000), to = new Date(tip + 60 * 3600_000), db = from.toISOString().slice(0, 19).replace("T", " "), vis = await visibleCond(env, "i");
  const like = (s: HA) => `(${nicks(r[s]).map((n) => `sg.text LIKE '%${n.replace(/'/g, "''")}%'`).join(" OR ")})`, win = `${vis} AND i.published_at >= ?1 AND i.published_at < ?2 AND i.ingested_at >= ?3`;
  const items = (await env.DB.prepare(`SELECT sg.item_id id FROM segments sg JOIN items i ON i.id = sg.item_id WHERE ${win} GROUP BY sg.item_id HAVING SUM(${like("home")}) > 0 AND SUM(${like("away")}) > 0 LIMIT 40`).bind(from.toISOString(), to.toISOString(), db).all<{ id: number }>()).results.map((x) => x.id);
  if (!items.length) return [];
  const segs = (await env.DB.prepare(`SELECT sg.id, sg.item_id item, sg.idx, sg.speaker, sg.probably, sg.text, s.name show, i.title, i.url, substr(i.published_at,1,16) at,
      (SELECT b.idx FROM topic_blocks b WHERE b.item_id = sg.item_id AND sg.id BETWEEN b.start_seg AND b.end_seg LIMIT 1) block
    FROM segments sg JOIN items i ON i.id = sg.item_id JOIN sources s ON s.id = i.source_id WHERE sg.item_id IN (SELECT value FROM json_each(?)) AND sg.kind IN ('analysis','report')`).bind(JSON.stringify(items)).all<Seg>()).results;
  const iq = await iqRatings(env); let n = 0;
  return pickClips(r, segs, iq).flatMap((g) => g.segs.map((s): Clip => { const rated = iq(s.speaker ?? "");
    return { id: `C${++n}`, order: n, who: `${s.speaker ?? "Unknown"}${s.probably ? " (probably)" : ""}${rated === "Gold" || rated === "Expert" ? ` (${rated})` : ""}, ${showName(s.show)}`, text: s.text.replace(/\s+/g, " ").slice(0, 1400), source: { name: showName(s.show), date: s.at.slice(0, 10), url: safeUrl(s.url) } }; }));
}
/** What trusted voices said about each team in the two weeks before the game: the known strength or weakness this game may have shown again. */
async function viewsBefore(env: Env, r: GameReport): Promise<Clip[]> {
  const iq = await iqRatings(env), out: Clip[] = [], tip = r.start.slice(0, 10), from = new Date(Date.parse(r.start) - 16 * 86400_000).toISOString().slice(0, 10);
  for (const s of ["away", "home"] as const) {
    const rows = (await env.DB.prepare(`SELECT p.id, p.speaker, ${saidSummary()} summary, p.conviction, substr(p.said_at,1,10) said, sc.name show, i.url FROM position_entities e JOIN positions p ON p.id = e.position_id JOIN items i ON i.id = p.item_id JOIN sources sc ON sc.id = i.source_id
      WHERE e.entity = ? AND e.role = 'primary' AND p.variant = 'main' AND p.status != 'held' AND p.speech_act = 'genuine' AND p.centrality = 'central' AND ${await visibleCond(env, "i")} AND p.said_at >= ? AND p.said_at < ? AND p.facet NOT LIKE '%trade%' AND p.facet NOT LIKE '%contract%' ORDER BY p.said_at DESC LIMIT 60`).bind(r[s].name.toLowerCase(), from, tip).all<any>()).results;
    const seen = new Map<string, number>(); let k = 0;
    for (const x of rows) { const rated = iq(x.speaker), w = personKey(x.speaker); if ((rated !== "Gold" && rated !== "Expert") || (seen.get(w) ?? 0) >= 2) continue; seen.set(w, (seen.get(w) ?? 0) + 1);
      out.push({ id: `B${out.length + 1}`, order: 0, who: `${x.speaker} (${rated}) on ${r[s].name}, ${x.said}`, text: x.summary, source: { name: showName(x.show), date: x.said, url: safeUrl(x.url) } }); if (++k === 4) break; }
  }
  return out;
}

/** Everything the writer reads. Facts first, then what people said. */
export async function storyNotes(env: Env, r: GameReport, now = new Date()): Promise<Notes> {
  const row = await env.DB.prepare("SELECT inputs FROM game_reports WHERE event_id = ?").bind(r.id).first<{ inputs: number[] }>(), inputs = row ? await unzip(row.inputs) : null;
  const base = new Map<string, PlayerBase>(inputs?.base?.players ?? []), st = inputs ? stints(parsePlays(inputs.espn, r.home.id), gameMinutes(r) * 60) : new Map();
  const L = await leagueOf(env, now), T = [gameText(r)], order = ["away", "home"] as const;
  T.push(`Records after this game: ${order.map((s) => `${r[s].name} ${r[s].record}`).join(", ")}.`);
  T.push(`Every player with 8 minutes or more. Plus-minus is the score while he played:\n${playerLines(r, base)}`);
  if (inputs) T.push(`How it was played, from the play list${r.playsOff ? " (it is missing a shot or two, so for full-game totals use the numbers above)" : ""}:\n${flowLines(r, inputs.espn, st)}`);
  const out = order.map((s) => absent(L, r, s)).filter(Boolean); if (out.length) T.push(`Regulars who did not play:\n${out.join("\n")}`);
  T.push(`Season numbers through ${L.asOf}:\n${order.map((s) => { const t = L.teams.find((x) => x.espn === r[s].id); return t ? `- ${teamLine(L, t)}` : ""; }).join("\n")}`);
  const oo = await Promise.all(order.map((s) => queryTeam(env.STATS_DB!, { team: r[s].name, topOnOff: 6 }, now).catch(() => null)));
  const lines = oo.flatMap((q: any, i) => ((q?.ok && (q.on_off?.players ?? q.on_off)) || []).filter?.((x: any) => x.player && r.players.some((p) => p.side === order[i] && personKey(p.full) === personKey(x.player))).map((x: any) => `- ${x.player} (${r[order[i]].abbr}): ${x.display.replace(/ \(\d+ min\)/g, "")}`) ?? []);
  if (lines.length) T.push(`This season, his team's points per 100 possessions compared with the opponent, with him on and off the floor:\n${lines.join("\n")}`);
  const facts = T.join("\n\n"), quotes = (await readQuotes(env.STATS_DB!, r.id).catch(() => [])).map((q, i): Clip => ({ id: `Q${i + 1}`, order: 0, who: `${q.speaker ?? "Unnamed"}${q.role ? `, ${q.role}` : ""}${q.team ? `, team ${q.team}` : ""}`, text: `${q.lead ? `(${q.lead}) ` : ""}"${q.text}"${q.unchecked.length ? ` [these numbers don't match the box score, leave them out: ${q.unchecked.join(", ")}]` : ""}`, source: { name: "TalkBasket", date: r.night, url: safeUrl(q.url) } }));
  const after = await clipsFor(env, r), before = await viewsBefore(env, r), block = (title: string, l: Clip[]) => { if (l.length) T.push(`${title}\n${l.map((c) => `[${c.id}] ${c.who}: ${c.text}`).join("\n")}`); };
  block("What players and coaches said after the game:", quotes); block("What analysts said after the game (speech, so names can be misspelled; some parts may be about another game or topic: use only what is clearly about this one):", after);
  block("What trusted analysts said about these teams before this game:", before);
  const rank = (s: HA) => L.teams.find((x) => x.espn === r[s].id)?.rank ?? {};
  return { text: T.join("\n\n"), facts, clips: [...quotes, ...after, ...before], chars: [...quotes, ...after].reduce((n, c) => n + c.text.length, 0), places: { home: rank("home"), away: rank("away") }, asOf: L.asOf };
}
function absent(L: League, r: GameReport, s: HA): string {
  const box = new Set(r.players.filter((p) => p.min > 0).map((p) => personKey(p.full)));
  const l = L.players.filter((p) => p.team?.espn === r[s].id && p.cur && p.cur.GamesPlayed >= 5 && p.cur.Points / p.cur.GamesPlayed >= 7 && !box.has(personKey(p.name))).sort((a, b) => b.cur!.Points / b.cur!.GamesPlayed - a.cur!.Points / a.cur!.GamesPlayed);
  return l.length ? `- ${r[s].name}: ${l.map((p) => `${p.name} (averages ${Math.round(p.cur!.Points / p.cur!.GamesPlayed)} points${p.hurt ? `; injury list now: ${p.hurt.status}` : ""})`).join(", ")}` : "";
}

/* ---------- writing ---------- */
export const STORY_SYSTEM = `You explain why one NBA game was won. The readers know basketball well, saw only the score, and ask: why did they win, what happened in terms of real basketball strategy, who was good or bad, and how did that drive the result?

You get notes: the box score, the reasons already worked out from the plays, what the score did with and without each player, season numbers, and what coaches, players and analysts said. Read all of it first. It is raw material, not an outline.

How to think
- Find the two to five things that decided it and rank them. For each, say what happened, how it worked on the court, and what shows it. A number shows that something happened; it is not the explanation. "They missed threes" is weak. "They took 34 threes in the first half because the drives were walled off, and made 9" is an explanation.
- Tie players to the result: who caused each reason, and how. Use what the score did with and without a player when the gap is large. Say when a weakness seen here has held all season, or when this was the opposite of the usual.
- Coaching and strategy (matchups, coverages, lineups, adjustments) come only from the coaches' and analysts' words here. If nobody explained the strategy, explain the game from the plays and the numbers and say nothing about schemes. Never guess at one, and never say that something is missing.
- Before you write, go through what the coaches, players and analysts said and list every real explanation of this game: a matchup, a coverage, a lineup choice, an adjustment, effort, a player who left hurt, where the shots came from. Each one the facts support belongs in the answer, joined with the number that shows it. Leaving out the best basketball explanation in the notes is the worst mistake you can make. Skip talk about trades, contracts, other games, and lines that explain nothing.
- Join several sources in one point. Do not go through people one by one. When the analysts' view and the numbers disagree, say so in the point.
- Separate what will last from luck. Three-point shooting far from the usual is mostly luck, and the notes give the shooting luck-adjusted score to judge it by: don't call it luck when that score barely moves, and don't credit shooting far above or below the usual as skill when it does. Never write that a team or player was hot, went cold or will cool off: say they hit or missed their shots, and what they usually make. Shot mix, role, and lineup problems that show up all season usually last.
- Free throws are worth a point only when they truly decided the game.
- A team that won by a lot may simply be better or healthier. Say so when that is the reason.

How to write
- Plain, specific sentences, like a smart friend. Call a team by its nickname ("the Spurs"), never by its city: the rest of the page does. A team is "they" and "their", never "it" or "its". Whole numbers, one to three per point. Compare teams on season stats by rank out of 30, written "8th of 30".
- State it directly. Do not report who said what. Name a coach or player as the speaker only when their own words are the evidence, at most twice. Never name a show or an analyst.
- Every number must be in the facts at the top, exactly, and belong to the player or team you give it to. A number that only a person said in a clip is not to be used: hosts misremember them. Do not work out new numbers. Write numbers as digits.
- At most three numbers in a reason, and never a list of stats. Lead with what happened and why; the number comes after, as the proof.
- Say plus-minus in words: "they won Dent's 22 minutes by 22 and lost the rest by 17", never "+22 with Dent and -17 without Dent", and never "coincided with". A big gap needs its cause: who was out there, what they did. One such split in the whole piece, for the player it says most about: every story leaned on them.
- Use a number once. Do not repeat a fact from one section in another.
- Words in quotation marks must be exact.
- Never say how many threes or shots a team would normally make: the reader has to do the math. Never write the shooting luck-adjusted score either, and never explain that estimate: the page has it in a box of its own. When luck made the margin, say that in words, once.
- No em dashes. Say "he" and "his" once a player has been named. The same last name twice in one sentence reads badly, and so does "the Suns won Bridges' minutes" right after a sentence about Bridges: say "his minutes".

Give JSON:
- verdict: one or two short sentences, 35 words at most. The real reason, not the score.
- reasons: 3 to 6 rows, biggest first. At least 3 say why the winner won; 1 or 2 may say what worked for the team that lost, when it was close or it led by a lot. The page shows a row as a picture, head, line and one number, and opens text on a tap.
  - helped: the team this reason helped. A row that only says a team built a lead or came back explains nothing: say how, in the head.
  - head: what happened, 3 to 6 words and 34 characters at most, no number, no full stop. Name the team or the man first: "Clippers fell apart late", "Aldama opened the floor". It has to make sense to someone who reads nothing else on the page: not "Heat crowded transition lanes" but "Heat threw the ball away on the run". A verb, never a label like "Turnover battle". Whole English with its small words, not a newspaper's: "Hornets broke the game open", not "broke game open".
  - line: one gray line under it with how it happened, 9 words and 52 characters at most, no full stop. Something new: never the head in other words ("missed from deep", then "struggled from outside"), never the number beside it, and it has to fit that number: "finished inside" can't stand beside shots away from the rim. Words any fan knows, never coach talk like "matchup hunting" or "reset in the corner". Never the same phrase in two lines ("carried the scoring"). "" when there is nothing to add.
  - who: the one or two players in the picture, the ones who did it, both on the same team. When head names a player, only him. Never the same man alone in two rows.
  - of and stat: the one number that proves the head. of = a player or a team, stat = what to show for him or it. The page fills in the number, so pick only a stat whose number in the facts really proves it: a small number proves nothing, a full-game number doesn't prove "late", and a number of threes doesn't prove that a team sped up. When head names a player, the number is his, not his team's; when it names two men or none, never one man's number. Never the same number in two rows. stat "none" when no number does.
  - text: the evidence and how it worked, 2 to 4 short sentences, 60 words at most. used: ids of the clips it rests on, like ["Q1","C4"], or [].
- players: 2 to 4 per team, the ones who drove the result, as they are named in the notes. effect: "helped" or "hurt" their own team. stat: the one that shows it best. detail: what else matters, 12 words at most, a different fact from that stat and from the reasons above. For a "hurt" player, both the stat and the detail must show the damage: missed shots, turnovers, fouls, what the other team did with them on the floor. Never a good number alone, like "9 assists": say what went wrong. The winner can have players who hurt, the loser players who helped.
- last: 1 to 3 rows on what this team is like all season, seen again or for once not seen in this game, only about things your reasons already told. team: whose. head: 4 to 7 words, 38 characters at most, no number: "Clippers turn it over all season", or, when this game was the exception, what they usually are: "Heat usually protect the ball". Never a forecast: nothing "should ease", "bounce back", "recover", "fade" or "be harder". Skip a stat where they are in the middle of the league. place: the season stat whose rank out of 30 shows it (a bad rank for a weakness that lasts, a good one for a strength), or "none". It has to be the stat your head is about, and when text gives a rank, that very rank. text: 45 words at most. used as above. The page already prints a line on shooting luck, so leave that out.

The voice, with invented teams and people. Never reuse these facts:
Weak head: "Three-point shooting". Strong head: "Dent pulled the center away". Its line: "Rowe had to follow him to the corner"
Weak text: "The Comets made 18 of 43 threes and the Foxes made 14 of 52. Dent was +22."
Strong text: "Dent, a center who shoots threes, stood in the corner and Rowe had to follow. That opened the lane for Vance, and the Comets won Dent's 22 minutes by 22. The starters lost the rest."`;
const obj = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties }), str = { type: "string" }, list = (items: unknown) => ({ type: "array", items });
const one = (l: readonly string[]) => ({ type: "string", enum: l });
/** What a row's number can be. A man's comes from his line, a team's from the box score and the plays: the writer names it, code fills it in. */
const TEAM_STATS = ["team threes", "team shots at the rim", "team 2s away from the rim", "team free throws", "team turnovers", "team offensive rebounds", "team points off turnovers", "team second-chance points", "team fast-break points", "score of the 1st quarter", "score of the 2nd quarter", "score of the 3rd quarter", "score of the 4th quarter"] as const;
/** The season ranks a last row can show, and what the page prints under one. */
export const PLACE: Record<string, [Metric, string]> = { offense: ["off", "offense"], defense: ["def", "defense"], "three-point percentage": ["threepct", "3P%"], "share of shots from three": ["threerate", "3PA rate"], "share of shots at the rim": ["rimrate", "shots at the rim"], "offensive rebounds": ["orb", "off. rebounds"], "defensive rebounds": ["drb", "def. rebounds"], "avoiding turnovers": ["tov", "avoiding turnovers"], "forcing turnovers": ["otov", "forcing turnovers"], "opponents' three-point percentage": ["opp3", "opponents’ 3P%"], "keeping teams from the rim": ["opprim", "keeping teams from the rim"], "opponents' makes at the rim": ["opprimpct", "opponents’ FG% at the rim"], "opponents' share of shots from three": ["opp3rate", "opponents’ 3PA rate"] };
export const storySchema = (names: string[], teams: string[]) => obj({ verdict: str, reasons: list(obj({ helped: one(teams), head: str, line: str, who: list(one(names)), of: one([...names, ...teams]), stat: one([...STATS, ...TEAM_STATS, "none"]), text: str, used: list(str) })),
  players: list(obj({ name: { type: "string", enum: names }, effect: { type: "string", enum: ["helped", "hurt"] }, stat: { type: "string", enum: STATS }, detail: str })), last: list(obj({ team: one(teams), head: str, place: one([...Object.keys(PLACE), "none"]), text: str, used: list(str) })) });
/** The number of a row, with what it counts. Null when that man or team has no such number, or it is zero. */
export function numberFor(of: string, stat: string, r: GameReport): Pick<Point, "num" | "unit" | "of" | "norm"> | null {
  const p = r.players.find((x) => x.full === of), many = (n: number, a: string, b = `${a}s`) => (n ? { num: String(n), unit: n === 1 ? a : b } : null), made = (m: number, a: number, unit: string) => (a ? { num: `${m} of ${a}`, unit } : null);
  if (p) switch (stat) {
    case "points": return many(p.pts, "point"); case "rebounds": return many(p.reb, "rebound"); case "assists": return many(p.ast, "assist"); case "turnovers": return many(p.to, "turnover");
    case "shooting": return made(p.fgm, p.fga, "shots"); case "threes": return made(p.tpm, p.tpa, "threes"); case "free throws": return made(p.ftm, p.fta, "free throws");
    case "plus-minus": return p.pm ? { num: `${nick(r[p.side])} ${p.pm > 0 ? "+" : "\u2212"}${Math.abs(p.pm)}`, unit: `in his ${p.min} min` } : null; default: return null;
  }
  const s = (["home", "away"] as const).find((x) => nick(r[x]) === of), t = s && r.teams?.[s]; if (!s || !t) return null; const z = r.points?.[s], tag = (n: { num: string; unit: string } | null, k?: NonNullable<WhyRow["norm"]>["k"]) => n && { ...n, of: s, ...(k ? { norm: { k, good: true } } : {}) };
  const q = /^score of the (\d)/.exec(stat); if (q) { const a = r.lines?.[s]?.[+q[1] - 1], b = r.lines?.[other(s)]?.[+q[1] - 1]; return a && b ? { num: `${a}\u2011${b}`, unit: `${["1st", "2nd", "3rd", "4th"][+q[1] - 1]} quarter`, of: s } : null; }
  switch (stat) {
    case "team threes": return tag(made(t.tpm, t.tpa, "threes"), "three"); case "team shots at the rim": return tag(z ? made(z.rim.m, z.rim.a, "at the rim") : null, "rim"); case "team 2s away from the rim": return tag(z ? made(z.paint.m + z.mid.m, z.paint.a + z.mid.a, "non-rim 2s") : null, "rest");
    case "team free throws": return tag(made(t.ftm, t.fta, "free throws"), "ft"); case "team turnovers": return tag(many(t.to, "turnover"), "to"); case "team offensive rebounds": return tag(many(t.oreb, "off. rebound"), boards(t, r.teams![other(s)]) ? "orb" : undefined);
    case "team points off turnovers": return tag(many(t.offTo ?? 0, "off turnovers", "off turnovers")); case "team second-chance points": return tag(many(r.second?.[s] ?? 0, "2nd-chance point")); case "team fast-break points": return tag(many(r.how?.[s]?.fast.pts ?? 0, "fast-break point")); default: return null;
  }
}

/* ---------- checking: no number, name or quote that the notes don't hold ---------- */
const flat = (s: string) => fold(s).replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/\s+/g, " ");
const sentences = (s: string) => s.split(/(?<=[.!?]["”]?)\s+(?=[A-Z0-9"“])/).filter(Boolean);
export function lineTrouble(text: string, n: Pick<Notes, "text" | "facts">, r: GameReport): string[] {
  const N = flat(n.text), rows = n.facts.split("\n").map(flat), out: string[] = [], nums = new Set(flat(n.facts).match(/\d+(?:\.\d+)?/g) ?? []);
  const who = (t: string) => r.players.filter((p) => new RegExp(`\\b${flat(last(p.full)).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t));
  for (const s of sentences(text)) {
    const t = flat(s).replace(/"[^"]*"/g, '""'), named = who(t), teams = (["home", "away"] as const).filter((x) => hits(s, [...nicks(r[x]), r[x].name.split(" ").slice(0, -1).join(" ")]));
    const given = t.replace(/(missed )\d+(?= of )/gi, "$1"); // the misses are worked out from the notes' makes, and checked just below
    for (const n of given.match(/\d+(?:\.\d+)?/g) ?? []) if (!nums.has(n)) out.push(`the number ${n} is not in the facts, or was only heard in a clip: "${s}"`);
    // "8 of 16" has to be said somewhere about the player this sentence names
    for (const [p, miss] of t.matchAll(/(?<!\d)(missed )?\d+ of (?:the |their |his )?\d+/gi)) { const c = p.match(/\d+/g)!, q = `${miss ? +c[1] - +c[0] : c[0]} of ${c[1]}`, // "missed 11 of 15" is the notes' 4 of 15
        at = rows.filter((l) => new RegExp(`\\b${q}\\b`).test(l)); if (!at.length) out.push(`"${p}" is not in the notes: "${s}"`); else if (named.length && !teams.length && !at.some((l) => named.some((x) => l.includes(flat(last(x.full)))))) out.push(`"${p}" is not ${named.map((x) => last(x.full)).join(" or ")}'s: "${s}"`); }
    if (named.length === 1 && !teams.length) { const own = rows.filter((l) => l.includes(flat(last(named[0].full)))).join(" "), have = new Set(own.match(/\d+/g) ?? []); for (const n of given.match(/\b\d{2,}\b/g) ?? []) if (nums.has(n) && !have.has(n)) out.push(`${n} is never given for ${named[0].full}: "${s}"`); }
    for (const q of s.match(/["“][^"”]{12,}["”]/g) ?? []) if (!N.replace(/["\s]+/g, " ").includes(flat(q).replace(/["\s]+/g, " ").replace(/[.,!?]?\s*$/, "").trim().replace(/[.,!?]$/, ""))) out.push(`these words are not an exact quote: ${q}`);
    for (const m of s.matchAll(/(?<![.!?:]["”]?\s|^|["“])\b([A-Z][\p{L}'’-]{2,})/gu)) if (!m[1].split("-").every((w) => /^\p{Ll}/u.test(w) || N.includes(flat(w).replace(/'s?$/, "")))) out.push(`${m[1]} is not in the notes: "${s}"`);
  }
  return out;
}
const words = (s: string) => s.trim().split(/\s+/).length;
/** A sentence that counts how many shots should have gone in ("would normally make 10 threes"). */
export const COUNTS_LUCK = /\b(?:would|should|usual(?:ly)?|normal(?:ly)?|expect(?:ed)?)\b[^.]*\b\d+ (?:threes|3s|shots|makes)\b|\b\d+ (?:threes|3s|shots|makes)\b[^.]*\b(?:usual(?:ly)?|normal(?:ly)?|expected)\b/i;
/** What a team is all season, never what comes next (Daston: no forecast from makes and misses). */
const FORECAST = /\b(?:should|may|might|bounce|recover|ease|fade|regress|harder|due)\b/i;
const forecast = (s: string) => (FORECAST.test(s) ? [`a forecast: say what they usually are this season instead: "${s}"`] : []);
const luckTrouble = (s: string) => (COUNTS_LUCK.test(s) ? [`never count how many shots should have gone in; say in words that shots fell or didn't: "${s}"`] : []);
/** What is wrong with a draft, by place. */
export function draftTrouble(d: Draft, n: Notes, r: GameReport): { at: string; why: string }[] {
  const out: { at: string; why: string }[] = [], say = (at: string, l: string[]) => l.forEach((why) => out.push({ at, why }));
  say("verdict", [...lineTrouble(d.verdict, n, r), ...luckTrouble(d.verdict)]); if (words(d.verdict) > 45) say("verdict", ["the verdict is too long: 35 words at most"]);
  const long = (t: string, chars: number) => (t.length > chars ? [`too long for its place on a phone: ${chars - 6} characters at most: "${t}"`] : []);
  d.reasons.forEach((x, i) => {
    say(`reasons.${i}`, [...lineTrouble(x.head, n, r), ...lineTrouble(x.text, n, r), ...luckTrouble(x.text), ...long(x.head, 40)]); if (words(x.text) > 85) say(`reasons.${i}`, ["too long: 60 words at most"]); if (words(x.head) < 2) say(`reasons.${i}`, ["the head has to say what happened"]);
    say(`reasons.${i}.line`, [...lineTrouble(x.line, n, r), ...luckTrouble(x.line), ...long(x.line, 60)]); // a bad gray line goes alone, the row stays
  });
  d.last.forEach((x, i) => say(`last.${i}`, [...forecast(x.head), ...lineTrouble(x.head, n, r), ...lineTrouble(x.text, n, r), ...luckTrouble(x.text), ...long(x.head, 44)]));
  d.players.forEach((x, i) => { const p = r.players.find((q) => q.full === x.name); if (!p) say(`players.${i}`, [`${x.name} did not play`]); else say(`players.${i}`, [...lineTrouble(`${last(p.full)}: ${x.detail}`, n, r), ...(x.effect === "hurt" && x.detail.trim() && !WRONG.test(x.detail) ? [`${x.name} is listed as hurt, but the detail never says what went wrong`] : [])]); });
  return out;
}
/** A team is its nickname on the page, never its city: "Boston found more" is "the Celtics found more". The prompt says so and the writer slips in half the games, so it is done here. */
const PLURAL: Record<string, string> = { ranks: "rank", is: "are", was: "were", has: "have", takes: "take", gives: "give", needs: "need", relies: "rely", leans: "lean", allows: "allow", turns: "turn", makes: "make", shoots: "shoot", plays: "play", protects: "protect", struggles: "struggle", doesn: "don", gets: "get", keeps: "keep", loses: "lose", wants: "want", sends: "send", saves: "save", adds: "add", sees: "see", pays: "pay", hopes: "hope", believes: "believe", owes: "owe", holds: "hold", owns: "own", goes: "go", finishes: "finish" };
export function nicknames(text: string, r: Pick<GameReport, "home" | "away">): string {
  const cities = (["home", "away"] as const).map((s) => { const n = nick(r[s]), words = r[s].name.split(" "), two = /Trail Blazers$/.test(r[s].name) ? 2 : 1; return { n, city: words.slice(0, -two).join(" "), own: words.slice(-two).join(" ") }; });
  let t = text; if (cities[0].city === cities[1].city) return t;
  for (const { n, city, own } of cities) t = t.replace(new RegExp(`(\\b[Tt]he )?(?<![\\p{L}-])${city}(?![\\p{L}-])(?: (${own}|${n})\\b)?(['’]s)?( [a-z]+)?`, "gu"), (_, the: string | undefined, full: string | undefined, has: string | undefined, next: string | undefined, at: number, whole: string) => {
    const verb = next && !has && !full ? ` ${PLURAL[next.slice(1)] ?? next.slice(1)}` : next ?? "", art = the ?? (full ? "" : /(?:^|[.!?]["”]?\s+)$/.test(whole.slice(0, at)) ? "The " : "the ");
    return `${art}${n}${has ? (n.endsWith("s") ? "'" : "'s") : ""}${verb}`; });
  return t;
}
/** A nickname is "they": "the Rockets stalled, but its offense" is "but their offense". Words in quotation marks stay as they were said. Done when a story is read, so saved ones need no new writing. */
export const theirs = (t: string) => t.split(/([“"][^”"]*[”"])/).map((x, i) => (i % 2 ? x : x.replace(/\b([Ii])ts\b/g, (_, c: string) => (c === "I" ? "Their" : "their")))).join("");
/** The shooting luck-adjusted score stands in its own box (src/leadsplit.ts), so a sentence that gives it again, or explains that estimate, goes. Said in words, luck may stay. */
const LUCK_SCORE = /shooting[ -](?:luck|adjusted|variance)|luck[ -]adjusted/i;
export const noLuckScore = (text: string) => { const l = sentences(text), out = l.filter((s, i) => !(LUCK_SCORE.test(s) && /\d/.test(s)) && !(/\b(?:that|the|this) estimate\b/i.test(s) && l.slice(0, i + 1).some((x) => LUCK_SCORE.test(x)))); return (out.length ? out : l).join(" "); };
const STAT: Record<string, (p: GameReport["players"][0]) => string> = { points: (p) => `${p.pts} pts`, rebounds: (p) => `${p.reb} reb`, assists: (p) => `${p.ast} ast`, turnovers: (p) => `${p.to} TO`, "plus-minus": (p) => signed(p.pm), shooting: (p) => `${p.fgm} of ${p.fga}`, threes: (p) => `${p.tpm} of ${p.tpa} 3s`, "free throws": (p) => `${p.ftm} of ${p.fta} FT` };
const clean = (s: string) => s.replace(/\s*\[(?:[QCB]\d+(?:,\s*)?)+\]/g, "").replace(/\s*—\s*/g, ", ").replace(/\s+/g, " ").trim();
/** Does a line under Hurt say what went wrong? "9 assists" alone reads like praise. */
const WRONG = /\b(?:but|only|just|despite|without|not|never|no|none|couldn't|didn't|wasn't|miss\w*|turnovers?|turned|fouls?|fouled|foul(?:ing)?|lost|los(?:e|ing)|outscored|trailed|struggl\w*|poor\w*|cold|empty|bad\w*|beaten|burned|exposed|targeted|hunted|late|blocked|stripped|forced|fail\w*|allowed|gave|scoreless|quiet|limited|held|short|injur\w*|ejected|benched|\d+ of \d+)\b/i;
/** The big number beside a hurt player: the writer's pick when it can show harm, else the worst thing in the box score. */
const hurtStat = (stat: string, p: GameReport["players"][number]) => !["points", "rebounds", "assists"].includes(stat) ? stat : p.pm <= -5 ? "plus-minus" : p.fga >= 6 && p.fgm / p.fga < 0.4 ? "shooting" : p.to >= 4 ? "turnovers" : p.pm < 0 ? "plus-minus" : "shooting";
/** The page's version of a draft, without the parts that failed the check. Null when too little is left to be an explanation. Player numbers come from the box score, never from the writer. */
export function finish(d: Draft, bad: { at: string }[], n: Notes, r: GameReport): GameStory | null {
  const drop = new Set(bad.map((b) => b.at)); if (drop.has("verdict")) return null;
  const W: HA = r.home.score > r.away.score ? "home" : "away", sideOf = (t: string): HA => (t === nick(r.home) ? "home" : "away"), kept = d.reasons.flatMap((x, i) => (drop.has(`reasons.${i}`) ? [] : [{ ...x, line: drop.has(`reasons.${i}.line`) ? "" : x.line, side: sideOf(x.helped) }]));
  const reasons = [...kept.filter((x) => x.side === W).slice(0, 4), ...kept.filter((x) => x.side !== W).slice(0, 2)], lasts = d.last.filter((_, i) => !drop.has(`last.${i}`)).slice(0, 3); if (kept.filter((x) => x.side === W).length < 2) return null;
  const seen = new Set<string>(), players = d.players.flatMap((x, i): StoryPlayer[] => { const p = r.players.find((q) => q.full === x.name); if (!p || seen.has(p.id) || !STAT[x.stat]) return []; seen.add(p.id); const free = (k: string) => !new RegExp(`\\b${/\d+( of \d+)?/.exec(STAT[k](p))?.[0]}\\b`).test(x.detail.replace(/(\d)-of-(\d)/g, "$1 of $2")), hurt = x.effect === "hurt", key = [hurt ? hurtStat(x.stat, p) : x.stat, ...(hurt ? (p.pm < 0 ? ["plus-minus"] : ["turnovers"]) : p.pts >= 8 ? ["points"] : []), "shooting", ...(!hurt && p.pm > 0 ? ["plus-minus"] : [])].find(free) ?? x.stat; // the big number and the line under it never say the same thing
    return [{ id: p.id, side: p.side, effect: hurt ? "hurt" : "helped", key: STAT[key](p), detail: drop.has(`players.${i}`) ? "" : nicknames(clean(x.detail), r) }]; });
  const used = new Set([...reasons, ...lasts].flatMap((x) => x.used)), src = new Map<string, StorySource>(); for (const c of n.clips) if (used.has(c.id)) src.set(`${c.source.name}|${c.source.date}|${c.source.url}`, c.source);
  const say = (t: string) => nicknames(noLuckScore(clean(t)), r), shown = new Set<string>(), alone = new Set<string>();
  const bare = (t: string) => { const x = clean(t), y = nicknames(x, r).replace(/[.\s]+$/, ""); return /^the /i.test(x) ? y : y.replace(/^The /, ""); }; // a head or gray line starts with the bare name: "Rockets turned mistakes into points"
  const named = (t: string) => r.players.filter((p) => p.min > 0 && new RegExp(`(?<![\\p{L}-])${last(p.full).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}-])`, "u").test(t));
  const HIS: Record<string, string> = { "team threes": "threes", "team free throws": "free throws", "team turnovers": "turnovers" }, most: Record<string, "to" | "reb" | "tpm" | "ftm"> = { "team turnovers": "to", "team offensive rebounds": "reb", "team threes": "tpm", "team free throws": "ftm" };
  const row = (x: DraftReason & { side: HA }): Point => {
    const hero = named(x.head), quarter = /^score of/.test(x.stat), of = hero.length === 1 && HIS[x.stat] ? hero[0].full : quarter ? nick(r[x.side]) : x.of, stat = of === x.of || quarter ? x.stat : HIS[x.stat]; // a head about one man never carries his team's number, and a quarter is told from the side it helped
    let n = stat === "none" ? null : numberFor(of, stat, r); const key = n && `${of}|${n.num}|${n.unit}`; if (key && shown.has(key)) n = null; else if (key) shown.add(key);
    const line = bare(x.line), his = r.players.find((p) => p.full === of), told = hero.length ? hero : named(line), night = n?.of && r.why?.rows.find((q) => q.of === n!.of && q.num === n!.num)?.led;
    // who is in the picture: the man the number is about, whoever the words name, the men of the night's own row (`ledBy`), then the writer's choice
    let men = his ? [his] : told.length ? told : (night ? night.ids.slice(0, night.one && !alone.has(night.ids[0]) ? 1 : 2) : []).flatMap((id) => r.players.find((p) => p.id === id) ?? []);
    if (!men.length) men = [...new Set(x.who)].flatMap((m) => r.players.find((p) => p.full === m) ?? []);
    men = men.filter((p) => p.side === men[0].side).slice(0, 2);
    if (!men.length || (men.length === 1 && !his && !told.length && alone.has(men[0].id))) { const s = n?.of ?? x.side, k = most[stat] ?? "pts"; men = r.players.filter((p) => p.side === s && p.min > 0 && !alone.has(p.id)).sort((a, b) => b[k] - a[k] || b.pts - a.pts).slice(0, 2); } // never an empty spot, and nobody alone twice
    if (men.length === 1) alone.add(men[0].id);
    return { head: bare(x.head), text: say(x.text), side: x.side, line: n && new RegExp(`(?<!\\d)${n.num!.replace(/[+\u2212]| pts/g, "")}(?!\\d)`).test(line) ? "" : line, men: men.map((p) => p.id), ...(n ? { ...n, ...(n.norm ? { norm: { k: n.norm.k, good: n.of === x.side } } : {}) } : {}) };
  };
  const later = (x: DraftLast): Point => { const side = sideOf(x.team), p = PLACE[x.place], rank = p && n.places?.[side]?.[p[0]], said = [...x.text.matchAll(/\b(\d+)(?:st|nd|rd|th)? of 30\b/g)].map((m) => +m[1]), place = rank && (!said.length || said.includes(rank)) ? rank : undefined; /* a place that isn't the one his words give is another stat's */ return { head: bare(x.head), text: say(x.text), side, ...(place ? { place, unit: p[1] } : {}) }; };
  return { v: STORY_V, verdict: say(d.verdict), reasons: reasons.map(row), players, last: lasts.map(later), ...(n.asOf ? { asOf: n.asOf } : {}), sources: [...src.values()] };
}

type Ask = (system: string, user: string, schema: object) => Promise<{ data: Draft; usd: number }>;
const spent = (e: unknown) => Number((e as { usd?: number })?.usd) || 0;
const terra = (env: Env): Ask => async (system, user, schema) => {
  const ai = aiOf(env); if (!ai) throw new Error("no AI binding");
  const w = WRITERS.terra, input = { messages: [{ role: "system", content: noReaders(system) }, { role: "user", content: noReaders(user) }], max_completion_tokens: 8000, ...w.extra, response_format: { type: "json_schema", json_schema: { name: "game_story", strict: true, schema } } };
  let t: ReturnType<typeof setTimeout>; const r = readChat(await Promise.race([ai.run(w.model, input, { gateway: { id: "default" } }), new Promise<never>((_, no) => { t = setTimeout(() => no(Object.assign(new Error("timed out"), { usd: 0.03 })), 180_000); })]).finally(() => clearTimeout(t))), usd = costOf("terra", r.inTok, r.outTok);
  try { if (r.stop !== "stop") throw new Error(`stopped: ${r.stop}`); return { data: JSON.parse(r.text.replace(/^```(?:json)?\s*|\s*```$/g, "")), usd }; } catch (e) { throw Object.assign(e as Error, { usd }); }
};
/** One write and, when the check finds something, one repair with the problems named. */
export async function writeStory(r: GameReport, n: Notes, ask: Ask): Promise<{ story: GameStory; usd: number; notes: string[]; draft: Draft }> {
  const schema = storySchema(r.players.filter((p) => p.min >= 8).map((p) => p.full), [nick(r.home), nick(r.away)]); let usd = 0;
  try {
    const one = await ask(STORY_SYSTEM, n.text, schema); usd += one.usd; let d = one.data, bad = draftTrouble(d, n, r);
    const first = bad.map((b) => `${b.at}: ${b.why}`), lost = new Set(bad.map((b) => b.at)); // a bad line is simply left out; a second call is only for a page that would miss its verdict or a main reason
    if (lost.has("verdict") || lost.has("reasons.0") || d.reasons.filter((x, i) => !lost.has(`reasons.${i}`) && x.helped === nick(r[r.home.score > r.away.score ? "home" : "away"])).length < 2) {
      const two = await ask(STORY_SYSTEM, `${n.text}\n\nYour first draft:\n${JSON.stringify(d)}\n\nA check found problems. Fix each one, or cut the claim, and change nothing else:\n${bad.map((b) => `- ${b.at}: ${b.why}`).join("\n")}`, schema).catch((e) => { usd += spent(e); return null; });
      if (two) { usd += two.usd; const again = draftTrouble(two.data, n, r); if (again.length <= bad.length) { d = two.data; bad = again; } }
    }
    const story = finish(d, bad, n, r); if (!story) throw new Error(`too little passed the check: ${bad.map((b) => `${b.at} ${b.why}`).join(" | ")}`.slice(0, 900));
    return { story, usd, notes: first, draft: d };
  } catch (e) { throw Object.assign(e as Error, { usd: usd + spent(e) }); }
}

/* ---------- storage and schedule ---------- */
export const STORY_DDL = "CREATE TABLE IF NOT EXISTS game_stories (event_id TEXT PRIMARY KEY, night TEXT NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL, writes INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, usd REAL NOT NULL DEFAULT 0, said INTEGER NOT NULL DEFAULT 0, note TEXT, story TEXT, draft TEXT, evidence TEXT)";
export const storyMode = async (env: Env): Promise<"on" | "preview" | "off"> => { const m = await getSetting(env, "game_story").catch(() => ""); return m === "on" || m === "preview" ? m : "off"; };
/** The saved explanation, or null: not written yet, or not live and not asked for. */
export async function readStory(env: Env, id: string, peek = false): Promise<GameStory | null> {
  const [m, r] = await Promise.all([storyMode(env), env.DB.prepare("SELECT story FROM game_stories WHERE event_id = ? AND story IS NOT NULL").bind(id).first<{ story: string }>().catch(() => null)]);
  if (m === "off" || (m === "preview" && !peek)) return null;
  if (!r) return null; const s = JSON.parse(r.story) as GameStory; if (s.v < 2) return s;
  const t = <T extends Point>(x: T): T => ({ ...x, head: theirs(x.head), text: theirs(x.text), ...(x.line ? { line: theirs(x.line) } : {}) });
  return { ...s, verdict: theirs(s.verdict), reasons: s.reasons.map(t), last: s.last.map(t), players: s.players.map((p) => ({ ...p, detail: theirs(p.detail) })) };
}
/** The explanation as a game's page shows it. Rows of version 2 are written every morning but stay hidden until someone has read real ones (`jobs_settings` `story_rows` = `on`): without them the page keeps the night's own rows. `peek` (?story=1) shows them anyway. */
export async function pageStory(env: Env, id: string, peek = false): Promise<GameStory | null> {
  const [s, on] = await Promise.all([readStory(env, id, peek), getSetting(env, "story_rows").catch(() => "")]);
  return s && s.v >= 2 && !peek && on !== "on" ? null : s;
}
/** The first morning after a night: 5:45 AM ET, once box scores are corrected and the coaches' quotes are in. */
export const readyAt = (night: string) => Date.parse(`${night}T10:45:00Z`) + 86400_000;
const report = async (env: Env, id: string) => { const r = await env.DB.prepare("SELECT facts FROM game_reports WHERE event_id = ? AND status = 'ok'").bind(id).first<{ facts: string }>(); return r ? (JSON.parse(r.facts) as GameReport) : null; };
/** Writes one game. The hold goes on in one statement with the monthly check, so two runs can't both pass it and the cap always holds. */
export async function buildStory(env: Env, id: string, now = new Date(), o: { ask?: Ask; notes?: Notes; force?: boolean } = {}): Promise<boolean> {
  const r = await report(env, id); if (!r?.why) return false; const t = Math.floor(now.getTime() / 1000), month = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000);
  await env.DB.prepare("INSERT OR IGNORE INTO game_stories (event_id, night, status, at) VALUES (?, ?, 'new', ?)").bind(id, r.night, t).run();
  const got = await env.DB.prepare(`UPDATE game_stories SET status = 'running', at = ?1, tries = tries + 1, usd = usd + ?2 WHERE event_id = ?3 AND (status != 'running' OR at < ?1 - 900) AND (SELECT COALESCE(SUM(usd),0) FROM game_stories WHERE at >= ?4) + ?2 <= ?5`).bind(t, HOLD, id, month, STORY_CAP_USD).run();
  if (!got.meta.changes) return false;
  try {
    const n = o.notes ?? (await storyNotes(env, r, now)), w = await writeStory(r, n, o.ask ?? terra(env));
    await env.DB.prepare("UPDATE game_stories SET status = 'ok', usd = MAX(0, usd - ? + ?), writes = writes + 1, tries = 0, said = ?, note = ?, story = ?, draft = ?, evidence = ? WHERE event_id = ?").bind(HOLD, w.usd, n.chars, w.notes.join(" | ").slice(0, 1500) || null, JSON.stringify(w.story), JSON.stringify(w.draft), n.text, id).run(); return true;
  } catch (e) { // a failed rewrite leaves the story it had
    await env.DB.prepare("UPDATE game_stories SET status = CASE WHEN story IS NULL THEN 'failed' ELSE 'ok' END, usd = MAX(0, usd - ? + ?), note = ? WHERE event_id = ?").bind(HOLD, spent(e), String((e as Error).message ?? e).slice(0, 1500), id).run(); return false;
  }
}
/** Cron, every minute: at most one game. New games from 5:45 AM ET; one rewrite in the two days after when a show about the game has landed since. */
export async function storyTick(env: Env, now = new Date(), o: { ask?: Ask } = {}): Promise<string | null> {
  if ((await storyMode(env)) === "off") return null;
  await env.DB.prepare(STORY_DDL).run();
  const run = await getSetting(env, "game_story_run"); if (run && run !== "0") { await setSetting(env, "game_story_run", "0"); return (await buildStory(env, run, now, { ...o, force: true })) ? run : null; }
  const day = (n: number) => new Date(now.getTime() - n * 86400_000).toISOString().slice(0, 10), since = (await getSetting(env, "game_story_from")) || day(3), t = Math.floor(now.getTime() / 1000);
  const due = (await env.DB.prepare(`SELECT g.event_id id, g.night FROM game_reports g LEFT JOIN game_stories s ON s.event_id = g.event_id WHERE g.status = 'ok' AND g.night >= ? AND g.night >= ? AND (s.event_id IS NULL OR (s.story IS NULL AND s.tries < ${MAX_TRIES} AND s.at < ?)) ORDER BY g.night DESC, g.event_id LIMIT 30`).bind(since, day(5), t - 1800).all<{ id: string; night: string }>()).results.find((g) => readyAt(g.night) <= now.getTime());
  if (due) return (await buildStory(env, due.id, now, o)) ? due.id : null;
  // the last two nights' stories from before a new shape are written again, so the newest mornings all read the same; the monthly limit still holds
  const dated = await env.DB.prepare(`SELECT event_id id FROM game_stories WHERE status = 'ok' AND tries < ${MAX_TRIES} AND night >= ? AND json_extract(story, '$.v') < ${STORY_V} ORDER BY night DESC, event_id LIMIT 1`).bind(day(2)).first<{ id: string }>();
  if (dated) return (await buildStory(env, dated.id, now, o)) ? dated.id : null;
  if (now.getUTCMinutes() % 10 !== 7) return null;
  const old = (await env.DB.prepare(`SELECT event_id id, said, night FROM game_stories WHERE status = 'ok' AND writes < ${MAX_WRITES} AND tries < ${MAX_TRIES} AND night >= ? ORDER BY night DESC, event_id`).bind(day(3)).all<{ id: string; said: number; night: string }>()).results; if (!old.length) return null;
  const g = old[Math.floor(now.getTime() / 600_000) % old.length], r = readyAt(g.night) <= now.getTime() ? await report(env, g.id) : null; if (!r) return null; // one game each time, so a run stays light
  const n = await storyNotes(env, r, now); return n.chars >= g.said + MORE && n.chars >= 1.5 * g.said && (await buildStory(env, g.id, now, { ...o, notes: n })) ? g.id : null;
}
