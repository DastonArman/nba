/**
 * Monday's Daily Lion looks back at the week (his card "Yes, after the team pages", then "1. One poster, then rows", Dec 31 2026): which results were real and which were shooting luck, the player of the week and the two biggest
 * moves. It takes the place of Monday's usual idea, so it costs the same one morning. RULES pick the teams, the headline and every number; a model writes only why a team was really that good or bad and the line about the player,
 * from what experts said that week, and a line that fails a check gives way to the rule's own words. A week with too little in it gets the usual brief.
 *
 * THE TEST (Jan 1 2027; 4,160 games of four seasons, every team's week of three games or more, 1,491 of them, against its next ten games): a week's margin without shooting luck says more about what comes next (r .53) than the margin
 * itself (.44). Teams that lost big and deserved it stayed 2.6 points a game worse than before; teams that lost big on luck were back at their usual. The two kinds of winners hardly differed afterwards (+1.5 and +1.6 over their
 * usual). So the page says what happened in that week and never what comes next, and never "hot", "cold" or "due".
 *
 * Switch: jobs_settings `brief_week` = `on`.
 */
import type { Brief } from "./brief";
import { strangers } from "./briefoff";
import { lineProblems, type Ref } from "./briefcheck";
import { nicknames } from "./gamestory";
import { gameScore } from "./bestfive";
import { lionPoster, type Cover } from "./dailylion";
import type { Env } from "./ingest";
import { iqRatings, lastName, OFF_COURT, showName } from "./briefdata";
import { esc, tapNote } from "./ui";
import { luckOff } from "./luckswitch";
import { playerHref, teamHref } from "./links";
import { hasPoster, poster } from "./playerart";
import { typo } from "./posterpage";
import { readRankings } from "./rankings";
import { teamNick } from "./rows";
import { seasonOf } from "./live";
import { sentWindow } from "./kbtools";
import { todaysStars, type Stars } from "./stars";
import { leadStory, TOP_CSS, type Lines } from "./topstories";
import { fold } from "./answerpack";

/** One finished game. `luck` is each team's score with shooting luck taken out, `three` its threes made and tried. */
export interface WeekGame { id: string; night: string; home: string; away: string; score: [number, number]; luck: [number, number] | null; three: [number, number, number, number] | null; /** not in the standings: the Cup final */ off?: boolean; /** ESPN ids of who played */ men?: string[] }
/** Arrays run home, away. */
export type Kind = "bad" | "unlucky" | "good" | "lucky";
export interface TeamWeek { abbr: string; kind: Kind; w: number; n: number; /** points a game it won or lost by, as it ended and without shooting luck */ real: number; luck: number; /** its season, in points a game */ usual: number; streak: number; /** points a game scored and allowed */ pts: [number, number]; /** and without luck */ fair: [number, number]; /** threes made, tried and usually made over the week: its own, then its opponents' */ three: [number, number, number][] | null; /** a star who missed every game */ without?: string }

/** Measured on 1,491 weeks: about one team in nine is one of these each week. */
const BIG = 8, APART = 7, LEAST = 3;
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0), mean = (l: number[]) => (l.length ? sum(l) / l.length : 0);
const NUM = ["no", "one", "two", "three", "four", "five"], word = (n: number) => NUM[n] ?? String(n), cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Every team with a week worth telling, clearest first within its kind. `season` is every game up to the week's end. */
export function weekTeams(season: WeekGame[], from: string, to: string, rating: Map<string, number>, stars: Map<string, { espn: string; short: string; fill?: true }[]> = new Map(), /** how clear it has to be */ big = BIG, apart = APART): TeamWeek[] {
  const out: TeamWeek[] = [], done = season.filter((g) => !g.off && g.night <= to).sort((a, b) => a.night.localeCompare(b.night)), threes = new Map<string, [number, number]>();
  for (const g of done) if (g.three) for (const [t, m, a] of [[g.home, g.three[0], g.three[1]], [g.away, g.three[2], g.three[3]]] as const) { const x = threes.get(t) ?? [0, 0]; threes.set(t, [x[0] + m, x[1] + a]); }
  const league = sum([...threes.values()].map((x) => x[0])) / (sum([...threes.values()].map((x) => x[1])) || 1);
  for (const abbr of new Set(done.flatMap((g) => [g.home, g.away]))) {
    const all = done.filter((g) => g.home === abbr || g.away === abbr).map((g) => { const h = g.home === abbr ? 0 : 1, o = 1 - h; return { g, us: g.score[h], them: g.score[o], a: g.luck?.[h], b: g.luck?.[o], own: g.three?.slice(2 * h, 2 * h + 2), opp: g.three?.slice(2 * o, 2 * o + 2) }; });
    const wk = all.filter((x) => x.g.night >= from && x.a !== undefined && x.b !== undefined), usual = rating.get(abbr); if (wk.length < LEAST || usual === undefined || wk.length !== all.filter((x) => x.g.night >= from).length) continue;
    const n = wk.length, w = wk.filter((x) => x.us > x.them).length, real = mean(wk.map((x) => x.us - x.them)), luck = mean(wk.map((x) => x.a! - x.b!)), won = w * 2 > n, lost = w * 2 < n;
    const kind: Kind | null = lost && luck <= -big && luck - usual <= -apart ? "bad" : won && luck >= big && luck - usual >= apart ? "good" : lost && luck - real >= big && luck > -4 && luck - usual > -apart ? "unlucky" : won && real - luck >= big && luck < 4 && luck - usual < apart ? "lucky" : null;
    if (!kind) continue;
    let streak = 0; for (const x of [...all].reverse()) { if (x.us > x.them !== won) break; streak++; }
    const own = threes.get(abbr)!, tally = (k: "own" | "opp", p: number): [number, number, number] => { const m = sum(wk.map((x) => x[k]![0])), a = sum(wk.map((x) => x[k]![1])); return [m, a, a * p]; };
    const played = new Set(wk.flatMap((x) => x.g.men ?? [])), gone = played.size ? (stars.get(abbr) ?? []).filter((s) => !s.fill).slice(0, 2).find((s) => !played.has(s.espn) && all.filter((x) => x.g.men?.includes(s.espn)).length > 4) : undefined; // more than four of its games: he was on this team, not only against it
    out.push({ abbr, kind, w, n, real, luck, usual, streak, pts: [mean(wk.map((x) => x.us)), mean(wk.map((x) => x.them))], fair: [mean(wk.map((x) => x.a!)), mean(wk.map((x) => x.b!))], three: wk.every((x) => x.own && x.opp) && own ? [tally("own", own[0] / own[1]), tally("opp", league)] : null, ...(gone ? { without: gone.short } : {}) });
  }
  const size = (t: TeamWeek) => (t.kind === "bad" || t.kind === "good" ? Math.abs(t.luck - t.usual) + Math.abs(t.luck) / 2 : Math.abs(t.luck - t.real)) + (t.w === 0 || t.w === t.n ? 3 : 0);
  return out.sort((a, b) => size(b) - size(a));
}
/** A quiet week is asked again a little less strictly before it is given up. */
export function clearWeek(...a: [WeekGame[], string, string, Map<string, number>, Map<string, { espn: string; short: string; fill?: true }[]>?]): TeamWeek[] { const l = weekTeams(...a), full = (x: TeamWeek[]) => x.length >= LEAST && !!pairOf(x); return full(l) ? l : weekTeams(a[0], a[1], a[2], a[3], a[4], BIG - 2, APART - 2); }
/** Five at most, in the order of the page: trouble, then bad luck, then the good weeks. `told`: how many takes said why; a team the experts explained goes before one they passed over (on Dec 31 2026 the Nuggets, with five, before the Raptors, with none). */
export function pickWeek(l: TeamWeek[], told: Map<string, number> = new Map()): TeamWeek[] {
  const of = (k: Kind, n: number) => l.filter((t) => t.kind === k).slice(0, n), first = [...of("bad", 1), ...of("unlucky", 1), ...of("good", 1), ...of("lucky", 1)], left = l.filter((t) => !first.includes(t)), isReal = (t: TeamWeek) => t.kind === "bad" || t.kind === "good", more = [...left.filter(isReal).sort((a, b) => +((told.get(b.abbr) ?? 0) > 1) - +((told.get(a.abbr) ?? 0) > 1)), ...left.filter((t) => !isReal(t))].slice(0, 5 - first.length), all = [...first, ...more];
  return (["bad", "unlucky", "good", "lucky"] as Kind[]).flatMap((k) => all.filter((t) => t.kind === k));
}

/* ---------- words by rule ---------- */
type Nick = (abbr: string) => string;
export const resultOf = (t: TeamWeek): string => {
  const k = t.w * 2 > t.n ? t.w : t.n - t.w, verb = t.w * 2 > t.n ? "Won" : "Lost";
  return `${verb} ${k === t.n ? `all ${word(k)}` : `${word(k)} of ${word(t.n)}`}${t.streak >= 6 ? `, ${t.streak} in a row` : ""}.`;
};
export const signed = (x: number): string => { const r = Math.round(x); return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : "Even"; };
/** What the shooting did, with the usual count beside it. */
function shooting(t: TeamWeek, nick: Nick): string {
  const way = t.kind === "lucky" ? 1 : -1, off = t.three ? [way * (t.three[0][0] - t.three[0][2]), -way * (t.three[1][0] - t.three[1][2])] : [0, 0], [i, x] = off[0] > off[1] ? [0, off[0]] : [1, off[1]];
  if (x >= 4) { const [m, a, e] = t.three![i]; return `${i ? "Opponents" : "They"} made ${m < e ? "only " : ""}${m} of ${a} threes, where about ${Math.round(e)} is usual.`; }
  return Math.abs(t.pts[1] - t.fair[1]) >= Math.abs(t.pts[0] - t.fair[0]) ? (way > 0 ? "Opponents missed shots that usually go in." : "Opponents made shots that usually miss.") : way > 0 ? "They made shots that usually miss." : "They missed shots that usually go in.";
}
export interface Row { abbr: string; team: string; pid: number | null; kind: Kind; title: string; text: string; num: string }
/** A row without the model. `avg` is what the average team scored a game. */
export function ruleRow(t: TeamWeek, nick: Nick, avg: number): { title: string; why: string } {
  const the = `The ${nick(t.abbr)}`, own = t.three && t.three[0][2] - t.three[0][0] >= 4 && t.three[0][2] - t.three[0][0] > t.three[1][0] - t.three[1][2], opp = t.three && t.three[1][0] - t.three[1][2] >= 4;
  if (t.kind === "lucky") return { title: `${the} got lucky`, why: shooting(t, nick) };
  if (t.kind === "unlucky") return { title: own ? `${the}’ threes didn’t go in` : opp && t.three![1][0] - t.three![1][2] >= 5.5 ? `Opponents couldn’t miss against the ${nick(t.abbr)}` : `${the} had bad luck`, why: shooting(t, nick) };
  // the end of the floor where both what happened and what it was worth say the same
  const way = t.kind === "good" ? 1 : -1, by = [0, 1].map((i) => Math.min(...[t.pts[i], t.fair[i]].map((p) => way * (i ? avg - p : p - avg)))), end = by[1] >= by[0] ? 1 : 0, line = `${end ? "Opponents" : "They"} scored ${Math.round(t.pts[end])} a game. The average team scores ${Math.round(avg)}.`;
  const alone = t.kind === "bad" && t.without ? `${the} ${t.real <= -BIG ? "lost big" : "struggled"} without ${t.without}` : "";
  if (by[end] < 3) return { title: alone || `${the} played ${way > 0 ? "better" : "worse"} than the scores say`, why: shooting({ ...t, kind: t.luck > t.real ? "unlucky" : "lucky" }, nick) };
  if (t.kind === "bad") return { title: alone || (end ? `${the} ${by[1] < 7 ? "had trouble on defense" : "couldn’t stop anyone"}` : `${the} ${by[0] < 7 ? "had trouble scoring" : "couldn’t score"}`), why: line };
  return { title: end ? `${the} ${by[1] < 7 ? "defended well" : "were hard to score on"}` : `${the} scored ${by[0] < 7 ? "well" : "easily"}`, why: line };
}
const says: Record<Kind, (n: string, t: TeamWeek) => string> = { bad: (n, t) => (t.without ? `The ${n} ${t.real <= -BIG ? "lost big" : "struggled"} without ${t.without}` : `The ${n} have a real problem`), unlucky: (n) => `The ${n} had bad luck`, good: (n) => `The ${n} were for real`, lucky: (n) => `The ${n} got lucky` };
/** The two teams of the headline: the real one and the lucky or unlucky one beside it. */
export function pairOf(l: TeamWeek[]): [TeamWeek, TeamWeek] | null {
  const f = (k: Kind) => l.find((t) => t.kind === k), ways: [Kind, Kind][] = [["bad", "unlucky"], ["good", "lucky"], ["bad", "lucky"], ["good", "unlucky"], ["good", "bad"], ["lucky", "unlucky"]];
  for (const [a, b] of ways) { const x = f(a), y = f(b); if (x && y) return [x, y]; }
  return null;
}
export const headlineOf = ([a, b]: [TeamWeek, TeamWeek], nick: Nick): string => `${says[a.kind](nick(a.abbr), a)}. ${says[b.kind](nick(b.abbr), b)}.`;
export function callOf([a, b]: [TeamWeek, TeamWeek], nick: Nick): string {
  const res = (t: TeamWeek) => resultOf({ ...t, streak: 0 }).replace(/\.$/, "").toLowerCase(), same = res(a) === res(b), won = (t: TeamWeek) => t.w * 2 > t.n;
  const now = (t: TeamWeek) => { const r = Math.round(t.luck); return Math.abs(r) < 2 ? "come out even" : `${(r > 0) === won(t) && (t.kind === "bad" || t.kind === "good") ? "still " : ""}${r > 0 ? "win" : "lose"} by ${(t.kind === "unlucky" || t.kind === "lucky") && (r > 0) === won(t) ? "only " : ""}${Math.abs(r)} a game`; };
  const first = same ? `Both ${res(a)}${/ all /.test(` ${res(a)} `) ? " games" : ""}.` : `The ${nick(a.abbr)} ${res(a)}, the ${nick(b.abbr)} ${won(a) === won(b) ? res(b).replace(/^\w+ /, "") : res(b)}.`;
  return `${first} Take out shooting luck, and the ${nick(a.abbr)} ${now(a)}. The ${nick(b.abbr)} ${now(b)}.`;
}

/* ---------- the player of the week ---------- */
export interface ManGame { espn: string; name: string; team: string; won: boolean; pts: number; reb: number; oreb: number; ast: number; stl: number; blk: number; to: number; pf: number; fgm: number; fga: number; ftm: number; fta: number }
export interface Man { espn: string; pid: number; name: string; team: string; n: number; w: number; pts: number; reb: number; ast: number }
/** The best average game score (src/bestfive.ts) over at least two games, a little less for only two. Someone without a picture can't stand on a poster. */
export function bestMan(l: ManGame[], pidOf: (espn: string) => number | undefined): Man | null {
  const by = new Map<string, ManGame[]>(); for (const g of l) by.set(g.espn, [...(by.get(g.espn) ?? []), g]);
  const [x] = [...by].filter(([e, g]) => g.length >= 2 && hasPoster(pidOf(e))).sort(([, a], [, b]) => (sum(b.map(gameScore)) / (b.length + 0.5)) - (sum(a.map(gameScore)) / (a.length + 0.5))); if (!x) return null;
  const [espn, g] = x, last = g[g.length - 1]; return { espn, pid: pidOf(espn)!, name: last.name, team: last.team, n: g.length, w: g.filter((y) => y.won).length, pts: mean(g.map((y) => y.pts)), reb: mean(g.map((y) => y.reb)), ast: mean(g.map((y) => y.ast)) };
}
const recordSaid = (m: Man) => `${cap(word(m.n))} games, ${m.w === m.n ? `${word(m.w)} wins` : m.w ? `${word(m.w)} win${m.w > 1 ? "s" : ""}` : "no wins"}.`;
export const manLines = (m: Man): Lines => ({ cap: "Per game", rows: [["Points", String(Math.round(m.pts)), true], m.ast * 1.4 >= m.reb ? ["Assists", String(Math.round(m.ast)), true] : ["Rebounds", String(Math.round(m.reb)), true]] });

/* ---------- what the model is asked ---------- */
export const WEEK_SYSTEM = `You write a few short lines for a Monday page about the NBA week, for someone who follows basketball but is new to the details. The page already shows each team's result and how much it won or lost by. You say WHY, from what experts said that week.

You get one or more subjects. Each has facts about the week and numbered clips (C1, C2...) of what experts said. For each subject write:
- title: what was going on, in plain words, at most 8 words and 50 characters. Start from the basketball, not the result: "The Heat's defense is the problem", "The trade helped the Nuggets' defense". Name the team or the player. A team goes by the nickname given and is plural, never by its city: "The Celtics take more chances", not "Boston takes more chances".
- why: one or two short sentences, at most 120 characters in all, with the reason the experts gave: what the team or player does, in words a new fan understands. It must add to the title, not repeat it.
- end: "offense", "defense" or "both", the end of the floor your reason is about; "" for a player.
- used: the clips it rests on.

Rules
- Only a reason a clip really gives, about the end of the floor the facts name. A clip about their offense does not explain bad defense. If no clip explains it, return an empty title and why. An honest blank is better than a guess.
- Say what goes wrong or right, not what the team should add or trade for: "The Heat can't defend when Giannis sits", not "The Heat need another center".
- Prefer the reason a TV broadcast would not give: what changed, what they do differently, who is in the wrong place.
- Say what is true now. No forecast, no "will". Nothing about being hot, cold, due, lucky or unlucky.
- No names of experts or shows, no "analysts say". Never open title or why with "he", "they" or "it": name who, such as "Opponents" or "Defenders".
- No win-loss record, no score, no rank, no day. A number only if a clip gives it and it is the point.
- Say which trade, which injury or which player you mean. No loose "it" or "that".
- Keep how sure the expert was: "may", "looks".
- Explain basketball terms in passing or use plain words: "mix up who guards whom", not "blow switches".
- No dashes. Full sentences in why.

Answer with JSON only: {"lines":[{"id":"","title":"","why":"","end":"","used":["C1"]}]}`;
export interface Asked { id: string; name: string; facts: string; /** his team's roster as the site spells it: transcripts write "Chris Dunn" */ men?: string[]; /** a team: what the page calls it, and how many points a game each end was better or worse than average, the way the week went */ nick?: string; ends?: { offense: number; defense: number }; clips: { c: string; text: string; show: string; date: string; speaker: string }[] }
export const promptOf = (l: Asked[]): string => l.map((a) => `# ${a.id}: ${a.name}${a.nick ? `, called "the ${a.nick}"` : ""}\nFacts: ${a.facts}${a.men?.length ? `\nSpell names like this: ${a.men.join(", ")}` : ""}\n${a.clips.map((c) => `${c.c} (${c.date}): ${c.text}`).join("\n\n")}`).join("\n\n\n");
export interface Said { title: string; why: string; used: string[]; end?: string }
/** The writer slips in a city now and then ("Boston's defense"): the page says the nickname. "in Dallas" is a place and stays. */
const named = (t: string, a: Asked) => (a.nick ? t.split(/(\b(?:in|at) \p{Lu}[\p{L}]+)/u).map((x, i) => (i % 2 ? x : nicknames(x, { home: { name: a.name, short: a.nick! }, away: { name: "No Team", short: "Team" } } as unknown as Parameters<typeof nicknames>[1]))).join("") : t);
const BANNED = /\b(hot|cold|due|streaky|momentum|lucky|unlucky|luck|will|won['’]t|going to|experts?|analysts?|podcasts?)\b/i, VAGUE = /^(He|They|It|His|Their)\b/;
/** Why a line can't be used, or null. */
export function wrongLine(x: Said, a: Asked): string | null {
  const refs: Record<string, Ref> = Object.fromEntries(a.clips.map((c) => [c.c, { text: c.text, sec: 0 }])), both = `${x.title}. ${x.why}`, clips = x.used.map((u) => refs[u]?.text ?? "").join(" "), heard = ` ${fold(clips).replace(/[^a-z]+/g, " ")} `, read = `${a.name} ${a.nick ?? ""} ${a.facts} ${clips} ${(a.men ?? []).filter((m, _, l) => { const first = (x: string) => fold(x).split(" ")[0]; return heard.includes(` ${lastName(m)} `) || (first(m).length > 3 && heard.includes(` ${first(m)} `) && l.filter((o) => first(o) === first(m)).length === 1); }).join(" ")}`;
  if (!x.title || !x.why) return "is empty"; if (!x.used.some((u) => refs[u])) return "cites no clip"; if (x.title.length > 56) return "has a long title"; if (x.why.length > 140) return "is too long";
  if (/[–—]|\s-\s/.test(both)) return "has a dash"; const b = both.match(BANNED); if (b) return `says "${b[0]}"`; if (VAGUE.test(x.title) || (VAGUE.test(x.why) && !(a.nick && /^Their\b/.test(x.why) && x.title.includes(a.nick)))) return "opens with a word that could be anyone";
  if (a.ends && (x.end === "offense" || x.end === "defense") && a.ends[x.end] < 1) return `is about ${x.end}, which was not what made the week`;
  const other = a.clips.map((c) => c.speaker).find((s) => s && fold(both).includes(fold(s))); if (other) return "names the expert";
  const who = strangers(both, ["N"], { N: { text: read } as never })[0]; if (who) return `"${who}" is not in its clips`;
  return lineProblems(both, x.used, refs)[0] ?? null;
}
export const readSaid = (j: any): Map<string, Said> => new Map((Array.isArray(j?.lines) ? j.lines : []).map((l: any): [string, Said] => [String(l?.id ?? ""), { title: String(l?.title ?? "").trim().replace(/\.$/, ""), why: String(l?.why ?? "").trim(), end: String(l?.end ?? "").toLowerCase(), used: Array.isArray(l?.used) ? l.used.map(String) : [] }]));

/* ---------- putting it together ---------- */
export interface News { pid: number | null; team: string | null; head: string; why: string }
export interface WeekPage { from: string; to: string; rows: Row[]; man: { pid: number; espn: string; team: string; title: string; say: string; nums: Lines } | null; news: News[] }
const DAY = 86400_000, ago = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) - n * DAY).toISOString().slice(0, 10);
export const isMonday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay() === 1;
const md = (d: string, month = true) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { ...(month ? { month: "short" as const } : {}), day: "numeric", timeZone: "UTC" });
export const weekSaid = (w: Pick<WeekPage, "from" | "to">) => `${md(w.from)} to ${md(w.to, w.from.slice(0, 7) !== w.to.slice(0, 7))}`;

/** Everything the page rests on, read once. */
export interface WeekFacts { from: string; to: string; teams: TeamWeek[]; all: number; avg: number; man: Man | null; club: Map<string, { id: string; name: string }>; faces: Map<string, number>; /** each team's players, by ESPN's team id */ rosters: Map<string, string[]>; news: News[] }
export async function weekFacts(env: Env, day: string, now: Date): Promise<WeekFacts | null> {
  const db = env.STATS_DB; if (!db) return null;
  const from = ago(day, 7), to = ago(day, 1), season = seasonOf(now), qk = async (sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).all<any>()).results, qs = async (sql: string, ...b: unknown[]) => (await db.prepare(sql).bind(...b).all<any>()).results;
  const [off, games, men, ranks, stars, teams, players] = await Promise.all([luckOff(env),
    qk(`SELECT event_id id, night, home, away, home_score hs, away_score aws, json_extract(facts,'$.luck.home') lh, json_extract(facts,'$.luck.away') la, json_extract(facts,'$.teams.home.tpm') hm, json_extract(facts,'$.teams.home.tpa') ha, json_extract(facts,'$.teams.away.tpm') am, json_extract(facts,'$.teams.away.tpa') aa, json_extract(facts,'$.home.record') rec, (SELECT group_concat(json_extract(p.value,'$.id')) FROM json_each(facts,'$.players') p WHERE json_extract(p.value,'$.min') > 0) men FROM game_reports WHERE status = 'ok' AND season = ? AND phase = 'regular' AND night <= ? ORDER BY night`, season, to),
    qk(`SELECT r.event_id id, r.home, r.away, r.home_score hs, r.away_score aws, p.value v FROM game_reports r, json_each(r.facts, '$.players') p WHERE r.status = 'ok' AND r.season = ? AND r.phase = 'regular' AND r.night BETWEEN ? AND ? AND json_extract(p.value, '$.min') > 0 ORDER BY r.night`, season, from, to),
    readRankings(env, now), todaysStars(env, now), qs("SELECT espn_id id, abbr, name FROM teams WHERE espn_id IS NOT NULL"), qs("SELECT player_id pid, espn_id espn, name, team_espn_id team FROM players WHERE espn_id IS NOT NULL")]);
  if (off || !ranks?.teams.length || !games.length) return null;
  const club = new Map<string, { id: string; name: string }>(teams.map((t) => [t.abbr, { id: String(t.id), name: t.name }])), pid = new Map<string, number>(players.map((p) => [String(p.espn), p.pid])), box: ManGame[] = [];
  for (const r of men) { const p = JSON.parse(r.v), h = p.side === "home"; box.push({ ...p, espn: String(p.id), name: p.full ?? p.name, team: h ? r.home : r.away, won: h === r.hs > r.aws }); }
  const list: WeekGame[] = games.map((g) => ({ id: String(g.id), night: g.night, home: g.home, away: g.away, score: [g.hs, g.aws], luck: g.lh === null ? null : [g.lh, g.la], three: g.hm === null ? null : [g.hm, g.ha, g.am, g.aa], ...(g.rec ? {} : { off: true }), men: String(g.men ?? "").split(",").filter(Boolean) }));
  const mine = starsBy(stars, club), found = clearWeek(list, from, to, new Map(ranks.teams.map((t) => [t.abbr, t.rating])), mine), picked = pickWeek(found, await explained(env, found, club, from, day));
  const rosters = new Map<string, string[]>(); for (const p of players) if (p.team) rosters.set(String(p.team), [...(rosters.get(String(p.team)) ?? []), p.name]);
  // the face of a team is its biggest drawn star who played that week
  const faces = new Map<string, number>(); for (const t of picked) { const ids = new Set(list.filter((g) => g.night >= from && (g.home === t.abbr || g.away === t.abbr)).flatMap((g) => g.men ?? [])), s = (mine.get(t.abbr) ?? []).find((x) => hasPoster(x.pid) && ids.has(x.espn)) ?? (mine.get(t.abbr) ?? []).find((x) => hasPoster(x.pid)); if (s) faces.set(t.abbr, s.pid); }
  return { from, to, teams: picked, all: list.filter((g) => g.night >= from).length, avg: mean(list.flatMap((g) => g.score)), man: bestMan(box, (e) => pid.get(e)), club, faces, rosters, news: await bigNews(env, from, day, players) };
}
const starsBy = (s: Stars | null, club: Map<string, { id: string }>) => new Map([...club].map(([a, c]) => [a, (s?.teams[c.id] ?? []).filter((x) => x.espn).map((x) => ({ espn: x.espn!, short: x.short, pid: x.pid, fill: x.fill }))]));
/** The week's two biggest moves, in the words News wrote for them (src/newslines.ts). */
async function bigNews(env: Env, from: string, day: string, players: { pid: number; name: string; team: string | null }[]): Promise<News[]> {
  const rows = (await env.DB.prepare(`SELECT s.id, s.kind, n.head, n.why, (SELECT json_group_array(who) FROM (SELECT who FROM story_names WHERE story_id = s.id ORDER BY main DESC, rowid)) people FROM stories s JOIN news_lines n ON n.story_id = s.id
    WHERE s.private = 0 AND s.happened = 1 AND s.kind IN ('trade','signing','extension','firing') AND s.size >= 60 AND s.first_at >= ? AND s.first_at < ? AND n.head IS NOT NULL AND n.same IS NULL ORDER BY s.size DESC, s.first_at DESC LIMIT 2`).bind(`${from}T10:00:00Z`, `${day}T11:00:00Z`).all<{ head: string; why: string | null; people: string }>()).results;
  const by = new Map(players.map((p) => [fold(p.name), p])), one = (s: string) => s.match(/^.*?[.!?](?=\s+\p{Lu}|$)/u)?.[0] ?? s;
  return rows.map((r) => { const m = (JSON.parse(r.people) as string[]).map((w) => by.get(fold(w))).find((p) => p && hasPoster(p.pid)); return { pid: m?.pid ?? null, team: m?.team ?? null, head: r.head.replace(/\.$/, ""), why: one(r.why ?? "") }; });
}
/** Words of a take that says how, not only how good. "Flagg is a top-five player" explains nothing. */
const HOW = /footwork|attack|downhill|driv|pass|playmak|screen|switch|blitz|trap|help|rotation|transition|fast break|\bpace\b(?! for)|rim\b|paint|wall|spacing|lineup|bench|rebound|turnover|steal|pressure|coverage|scheme|zone|mismatch|isolation|pick.and.roll|shot (?:mix|selection|quality)|guard|versatil|defensive|effort/i;
interface Take { speaker: string; facet: string; centrality: string; stance: string; summary: string; date: string; show: string; seg: number; quote: string; text: string }
/** What experts said that week about a team or a player: first the ones he rates, who say how, and who agree with the week. */
export function bestClips(rows: Take[], iq: (speaker: string) => string | null, /** what the week was: a take that says the opposite explains nothing */ stance: "bullish" | "bearish", most = 5): Take[] {
  const score = (r: Take) => (({ Gold: 4, Expert: 3 } as Record<string, number>)[iq(r.speaker) ?? ""] ?? 0) + (HOW.test(r.summary) ? 4 : 0) + (r.centrality === "headline" ? 1 : 0) + (r.stance === stance ? 2 : 0), segs = new Set<number>(), had = new Map<string, number>();
  return rows.filter((r) => !OFF_COURT.test(r.facet) && (r.stance === stance || !/ish$/.test(r.stance))).sort((a, b) => score(b) - score(a) || b.date.localeCompare(a.date)).filter((r) => { const n = had.get(r.speaker) ?? 0; if (segs.has(r.seg) || n >= 2) return false; segs.add(r.seg); had.set(r.speaker, n + 1); return true; }).slice(0, most);
}
const DOES = (stance: string, kind: Kind) => stance !== (kind === "bad" ? "bullish" : "bearish");
/** For each team with a real week, how many takes of rated experts said how. */
async function explained(env: Env, l: TeamWeek[], club: Map<string, { name: string }>, from: string, day: string): Promise<Map<string, number>> {
  const real = new Map(l.filter((t) => t.kind === "bad" || t.kind === "good").map((t) => [club.get(t.abbr)?.name.toLowerCase() ?? "", t])), out = new Map<string, number>(); if (!real.size) return out;
  const iq = await iqRatings(env), rows = (await env.DB.prepare(`SELECT e.entity, p.speaker, p.facet, p.stance, p.summary FROM positions p JOIN position_entities e ON e.position_id = p.id AND e.role = 'primary' WHERE e.entity IN (SELECT value FROM json_each(?)) AND p.said_at >= ? AND p.said_at < ? AND p.variant = 'main' AND p.status != 'held' AND p.speech_act = 'genuine' AND p.centrality != 'passing'`).bind(JSON.stringify([...real.keys()]), from, ago(day, -1)).all<{ entity: string; speaker: string; facet: string; stance: string; summary: string }>()).results;
  for (const r of rows) { const t = real.get(r.entity)!; if (DOES(r.stance, t.kind) && HOW.test(r.summary) && /Gold|Expert/.test(iq(r.speaker) ?? "") && !OFF_COURT.test(r.facet)) out.set(t.abbr, (out.get(t.abbr) ?? 0) + 1); }
  return out;
}
async function clipsOf(env: Env, entity: string, f: Pick<WeekFacts, "from" | "to">, start: number, stance: "bullish" | "bearish"): Promise<Asked["clips"]> {
  const rows = (await env.DB.prepare(`SELECT p.speaker, p.facet, p.centrality, p.stance, p.summary, substr(p.said_at,1,10) date, s.name show, q.segment_id seg, q.quote, g.text FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id JOIN position_quotes q ON q.position_id = p.id JOIN segments g ON g.id = q.segment_id
    WHERE p.id IN (SELECT position_id FROM position_entities WHERE entity = ? AND role = 'primary') AND p.said_at >= ? AND p.said_at < ? AND p.variant = 'main' AND p.status != 'held' AND i.ep_status = 'live' AND p.speech_act = 'genuine' AND p.centrality != 'passing'`).bind(entity, f.from, ago(f.to, -2)).all<Take>()).results;
  return bestClips(rows, await iqRatings(env), stance).map((r, i) => ({ c: `C${start + i}`, text: sentWindow(String(r.text), String(r.quote), 1100, 600), show: showName(r.show), date: r.date, speaker: r.speaker }));
}
/** The teams the model is asked about, and the player. */
export async function askedOf(env: Env, f: WeekFacts): Promise<Asked[]> {
  const out: Asked[] = []; let c = 1;
  const add = async (id: string, name: string, entity: string, stance: "bullish" | "bearish", team: string, facts: string, more: Partial<Asked> = {}) => { const clips = await clipsOf(env, entity, f, c, stance); c += clips.length; if (clips.length) out.push({ id, name, facts, ...more, men: f.rosters.get(f.club.get(team)?.id ?? "") ?? [], clips }); };
  for (const t of f.teams) if ((t.kind === "bad" || t.kind === "good") && !(t.kind === "bad" && t.without)) { /* a team without its star all week is told by that alone: the headline says so too */ const name = f.club.get(t.abbr)!.name, way = t.kind === "good" ? 1 : -1, ends = { offense: way * (t.pts[0] - f.avg), defense: way * (f.avg - t.pts[1]) }, gap = ends.offense - ends.defense, what = gap > 4 ? "Mostly their offense." : gap < -4 ? "Mostly their defense." : "Both their offense and their defense."; await add(t.abbr, name, name.toLowerCase(), t.kind === "bad" ? "bearish" : "bullish", t.abbr, `${resultOf(t)} ${t.kind === "bad" ? "They played badly, and it was not shooting luck." : "They played very well, and it was not shooting luck."} A game they scored ${Math.round(t.pts[0])} and allowed ${Math.round(t.pts[1])}; the average team scores ${Math.round(f.avg)}. What made the week: ${what}${t.without ? ` ${t.without} missed every game.` : ""}`, { nick: teamNick(name), ends }); }
  if (f.man) await add("PLAYER", f.man.name, fold(f.man.name), "bullish", f.man.team, `The player of the week. ${recordSaid(f.man)} He averaged ${Math.round(f.man.pts)} points, ${Math.round(f.man.reb)} rebounds and ${Math.round(f.man.ast)} assists. His team: ${f.club.get(f.man.team)?.name}.`);
  return out;
}
/** The page from the facts and whatever lines passed. Null when the week has too little for it. */
export function weekPage(f: WeekFacts, asked: Asked[], said: Map<string, Said>, asOf: string): { brief: Brief; notes: string[] } | null {
  const nick: Nick = (a) => teamNick(f.club.get(a)?.name ?? a), two = pairOf(f.teams), notes: string[] = [], used = new Set<string>(); if (f.teams.length < 3 || !two) return null;
  const line = (id: string): Said | null => { const a = asked.find((x) => x.id === id), raw = said.get(id); if (!a || !raw) return null; const x = { ...raw, title: named(raw.title, a), why: named(raw.why, a) }; const bad = wrongLine(x, a); if (bad) { if (x.title) notes.push(`${id}: ${bad}: ${x.title}. ${x.why}`); return null; } for (const u of x.used) used.add(u); return x; };
  const rows = f.teams.map((t): Row => { const x = line(t.abbr), r = ruleRow(t, nick, f.avg); return { abbr: t.abbr, team: f.club.get(t.abbr)!.id, pid: f.faces.get(t.abbr) ?? null, kind: t.kind, title: x?.title ?? r.title, text: `${resultOf(t)} ${x?.why ?? r.why}`, num: signed(t.luck) }; });
  const m = f.man, mx = m && line("PLAYER"), cover: Cover = { pid: f.faces.get(two[0].abbr) ?? null, team: f.club.get(two[0].abbr)!.id };
  const man = m && { pid: m.pid, espn: m.espn, team: f.club.get(m.team)?.id ?? "", title: mx?.title ?? `${m.name} was the best player of the week`, say: `${recordSaid(m)}${mx ? ` ${mx.why}` : ""}`, nums: manLines(m) };
  const sources = [...new Map(asked.flatMap((a) => a.clips).filter((c) => used.has(c.c)).map((c) => [`${c.show}|${c.date}`, { show: c.show, date: c.date }])).values()];
  return { notes, brief: { headline: headlineOf(two, nick), call: callOf(two, nick), rows: [], graph: null, also: [], trade: null, quietFrom: null, sources, asOf, cover, week: { from: f.from, to: f.to, rows, man, news: f.news } } };
}

/* ---------- the page ---------- */
const face = (pid: number | null, team: string | null) => `<span class="fc">${poster({ pid, team }, 56, true, true)}</span>`, tight = (s: string) => typo(s).replace(/\b\d+ of \d+\b/g, "<nobr>$&</nobr>");
/** One poster, then rows: who was for real, the player of the week, the moves. */
export function renderWeek(b: Brief, w: WeekPage, note = ""): string {
  const rows = w.rows.map((r) => `<a class="wk" href="${esc(teamHref(r.abbr))}">${face(r.pid, r.team)}<span><b>${tight(r.title)}</b><small>${tight(r.text)}</small></span><b class="wn">${esc(r.num)}</b></a>`).join("");
  return `${lionPoster(b.cover, weekSaid(w), typo(b.headline), "/news")}<div class="brief">${note}<p class="bc">${typo(b.call)}</p>
<h2>Who was for real?</h2>${tapNote("Average margin in points, without shooting luck", "Shooting luck", "How many points a game a team won or lost by, if every shot had gone in as often as that shot by that player usually does. A team can play badly and win because its threes went in, or play well and lose. It is our estimate, and it is about this week only.")}${rows}
${w.man ? `<h2>Player of the week</h2>${leadStory({ href: playerHref(w.man.espn), pid: w.man.pid, team: w.man.team, title: w.man.title, say: w.man.say, nums: w.man.nums })}` : ""}
${w.news.length ? `<h2>Also this week</h2>${w.news.map((n) => `<div class="wk no">${face(n.pid, n.team)}<span><b>${typo(n.head)}</b>${n.why ? `<small>${typo(n.why)}</small>` : ""}</span></div>`).join("")}` : ""}`;
}
export const WEEK_CSS = `${TOP_CSS}.wk{display:grid;grid-template-columns:56px minmax(0,1fr) auto;gap:12px;align-items:center;padding:14px 0;border-bottom:1px solid var(--line);color:var(--fg);text-decoration:none}a.wk:active{opacity:.6}.wk.no{grid-template-columns:56px minmax(0,1fr)}.wk span>b{display:block;font-size:18px;line-height:1.25;text-wrap:balance}.wk small{display:block;margin-top:3px;font-size:16px;line-height:1.4;color:var(--mut);text-wrap:pretty}.wn{font-size:22px;min-width:44px;text-align:right;font-variant-numeric:tabular-nums}@media(max-width:350px){.wk,.wk.no{gap:10px;grid-template-columns:40px minmax(0,1fr) auto}.wk.no{grid-template-columns:40px minmax(0,1fr)}.wk .fc svg{width:40px;height:40px}}.brief h2{margin:32px 0 4px}.brief .ld{margin-top:12px}.brief .bc{margin-bottom:0}`;
