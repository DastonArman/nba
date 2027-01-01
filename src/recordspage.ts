/**
 * Misleading records (/stats/records): whose record flatters them, who is better than theirs, who is better once healthy, then all 30. Daston's pick "1. Short lists, table", Jan 1 2027, over the standings corrected and a map, after
 * "whose record is more fraud or paper tiger vs. teams to watch out for" and "where the standings page might mislead someone".
 * The job: know in ten seconds which records not to believe. Rules, never a model, and nothing is worked out here: the wins are src/records.ts, the healthy places `readNow`'s, so they match the "Healthy" list on Team rankings.
 * It says what happened and never what comes next: about half of a gap goes away later in a season (the test is in src/records.ts).
 * It opens with two posters, the paper tiger and the team to watch out for (his pick "1. Two posters", Jan 1 2027, over one poster and over rows without their reason).
 * LUCK AND INJURIES ARE TWO LISTS AND NEVER ADDED UP. No team is in two lists: one that was unlucky and is hurt too says so in its row.
 * A list holds only teams somebody would be misled about: flattered ones with a winning record, unlucky ones that played like a winning team. The other unlucky ones get one sentence, and every team is in the table.
 */
import { MARK_CSS, KEY_COLORS } from "./charts";
import type { Env } from "./ingest";
import { teamHref } from "./links";
import { poster } from "./playerart";
import { day, ord, typo } from "./posterpage";
import { readRankings, type Rankings } from "./rankings";
import { CLOSE, readRecords, TELLS, type Records, type TeamRecord } from "./records";
import { plainName } from "./shortnames";
import { todaysStars, type Stars } from "./stars";
import { starOf, type Tile } from "./statspage";
import { logoOf } from "./teamlogo";
import { readNow, type TeamsNow } from "./teamsnow";
import { leadStory, TOP_CSS, type Lead } from "./topstories";
import { back, emptyPage, goRows, nav, opens, page, tapNote } from "./ui";
import { below, SPREAD } from "./winchance";

export const RECORDS = "Misleading records", RECORDS_HREF = "/stats/records";
/** Places a healthy team climbs past its record, and how high it has to be then. Healthy places count men who are done for the season, so a team has to clear the climb without those too. */
const CLIMB = 5, TOP = 10;
/** A man whose absence is worth naming, in points a game. */
const BIG = 2;
export interface RecordsData { r: Records; ranks: Rankings; now: TeamsNow | null; stars: Stars["teams"]; /** ESPN's team id by abbreviation */ ids: Map<string, string> }
export interface RecordRow { abbr: string; name: string; /** the line under the name */ what: string; why: string; n: string; unit: string }
export interface RecordsSaid { lead: Lead & { abbr: string; why: string } | null; /** the unlucky team to watch out for, in a poster of its own under it */ other: Lead & { abbr: string } | null; worse: RecordRow[]; better: RecordRow[]; /** unlucky teams that still played like losing ones */ also: string; healthy: RecordRow[] }

const rec = (w: number, l: number) => `${w}-${l}`, games = (t: TeamRecord) => t.w + t.l, likeOf = (t: TeamRecord) => rec(t.like, games(t) - t.like);
const list = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`), NUM = ["no", "one", "two", "three", "four", "five", "six"];
const points = (n: number) => { const r = Math.round(Math.abs(n)); return `${r} point${r === 1 ? "" : "s"}`; };
/** A record is never cut at the end of a line. */
const said = (s: string) => typo(s).replace(/\b\d+-\d+\b/g, "<nobr>$&</nobr>");
/** The points a game a team with this share of wins usually wins by. */
function usually(share: number): number { let lo = -30, hi = 30; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (below(m / SPREAD) < share) lo = m; else hi = m; } return lo; }
/** What they win by, and what a team with their record usually wins by: the gap behind "close games". */
function marginOf(t: TeamRecord): string {
  const by = Math.round(usually(t.w / games(t))), own = Math.round(t.points), side = (n: number) => (n ? `${n > 0 ? "win" : "lose"} by ${points(n)}` : "break even");
  return `They ${side(own)} a game. ${rec(t.w, t.l)} teams usually ${own * by > 0 ? `${by > 0 ? "win" : "lose"} by ${Math.abs(by)}` : side(by)}.`;
}
/** The one biggest reason a record is off, in a sentence with its number. */
export function reasonOf(t: TeamRecord): string {
  const d = Math.sign(t.gap), [w, l] = t.near, parts = [["close", t.close * d], ["luck", t.luck * d], ["schedule", t.schedule * d]] as const, top = [...parts].sort((a, b) => b[1] - a[1])[0][0];
  if (top === "luck") return `Shooting luck ${d > 0 ? "was worth" : "cost them"} ${points(t.luckPoints)} a game.`;
  if (top === "schedule") return `They’ve had ${d > 0 ? "an easy" : "a hard"} schedule.`;
  if (d > 0 && t.w > t.l && t.points <= -0.5) return "Opponents have outscored them.";
  if (d < 0 && t.w < t.l && t.points >= 0.5) return "They’ve outscored their opponents.";
  // the record in close games says it only when it is lopsided, and leans the right way by several games
  if ((w - l) * d >= 3 && Math.max(w, l) / (w + l) >= 0.75) return `They are ${rec(w, l)} in games decided by ${CLOSE} points or less.`;
  return marginOf(t);
}
const kind = (t: TeamRecord) => { const s = t.like / games(t); return s >= 0.6 ? "a good team" : s > 0.55 ? "a slightly better team than average" : s >= 0.45 ? "an average team" : "a losing team"; };

/** Its biggest star who plays, because a row may say who is out. */
const faceOf = (d: RecordsData, a: string): number => { const s = d.stars[d.ids.get(a) ?? ""] ?? []; return (s.find((m) => m.playing === "playing") ?? s.find((m) => m.playing === "maybe") ?? s[0])?.pid ?? 0; };

/** Everything the page says over its table. */
export function saidOf(d: RecordsData): RecordsSaid {
  const T = d.r.teams, byRecord = new Map(d.ranks.teams.map((t) => [t.abbr, t.byRecord])), name = (a: string) => d.ranks.teams.find((t) => t.abbr === a)?.name ?? a;
  const best = (a: string) => { const p = byRecord.get(a) ?? 0, tied = [...byRecord.values()].filter((x) => x === p).length > 1; return `${tied ? "tied for " : ""}the ${p === 1 ? "" : `${ord(p)} `}best record`; };
  const N = d.now?.teams.length === 30 ? d.now.teams : [], full = new Map(N.map((t) => [t.abbr, t.full])), spot = (a: string, v: number) => 1 + N.filter((x) => x.abbr !== a && x.full > v).length, out = (a: string) => (N.find((t) => t.abbr === a)?.men ?? []).filter((m) => m.avail === "out" && !m.from && m.cost >= 0.5);
  const climbs = (a: string) => { const v = full.get(a); if (v === undefined) return false; const gone = (N.find((t) => t.abbr === a)?.men ?? []).filter((m) => m.gone).reduce((s, m) => s + m.cost, 0); return out(a).length > 0 && spot(a, v) <= TOP && [v, v - gone].every((x) => (byRecord.get(a) ?? 0) - spot(a, x) >= CLIMB); };
  const missing = (a: string) => { const all = out(a), big = all.filter((m) => m.cost >= BIG), men = big.length ? big : all.slice(0, 1), two = men.slice(0, 2), names = two.map((m) => plainName(m.name)), more = men.length - two.length; return `${more ? `${names.join(", ")} and ${NUM[more] ?? more} more` : list(names)} ${men.length > 1 ? "are" : "is"} out.`; };
  const row = (t: TeamRecord): RecordRow => ({ abbr: t.abbr, name: name(t.abbr), what: `${rec(t.w, t.l)}, played like ${likeOf(t)}`, why: `${reasonOf(t)}${t.gap < 0 && climbs(t.abbr) ? ` On top of that, ${missing(t.abbr)}` : ""}`, n: String(Math.abs(t.gap)), unit: t.gap > 0 ? "extra wins" : "wins short" });
  const wins = (t: TeamRecord) => t.w > t.l, size = (a: TeamRecord, b: TeamRecord) => Math.abs(b.gap) - Math.abs(a.gap) || b.w / games(b) - a.w / games(a);
  const flat = T.filter((t) => t.gap >= TELLS && wins(t)).sort(size), under = T.filter((t) => t.gap <= -TELLS).sort(size), good = under.filter((t) => t.like * 2 > games(t)), poor = under.filter((t) => t.like * 2 <= games(t));
  // a paper tiger looks good and isn't: the biggest gap among those who played like an average team or worse, before a good team that is only flattered
  const tiger = flat.find((t) => t.like / games(t) <= 0.55 && t.w / games(t) >= 0.55), first = tiger ?? flat[0] ?? good[0], face = (a: string) => faceOf(d, a);
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const lead = first ? { abbr: first.abbr, why: reasonOf(first), href: teamHref(first.abbr), pid: face(first.abbr), team: d.ids.get(first.abbr) ?? "", title: first === tiger ? `The ${name(first.abbr)} are a paper tiger` : `The ${name(first.abbr)} are${first.gap > 0 ? "n’t as good as" : " better than"} their record`,
    say: `${cap(best(first.abbr))}, but they’ve played like ${kind(first)}. ${reasonOf(first)}`, nums: { cap: `After ${games(first)} games`, rows: [["Their record", rec(first.w, first.l), false], ["Played like", likeOf(first), true]] as [string, string, boolean][] } } : null;
  const o = good.find((t) => t !== first), other = first && first.gap > 0 && o ? { abbr: o.abbr, href: teamHref(o.abbr), pid: face(o.abbr), team: d.ids.get(o.abbr) ?? "", title: `Watch out for the ${name(o.abbr)}`,
    say: `${o.w < o.l ? "A losing record, but they’ve played like a winning team." : `${cap(best(o.abbr))}, but they’ve played better than that.`} ${row(o).why}`, nums: { cap: `After ${games(o)} games`, rows: [["Their record", rec(o.w, o.l), false], ["Played like", likeOf(o), true]] as [string, string, boolean][] } } : null;
  const shown = new Set([lead?.abbr, ...flat.map((t) => t.abbr), ...under.map((t) => t.abbr)]), W = new Map(T.map((t) => [t.abbr, t]));
  const healthy = N.filter((t) => !shown.has(t.abbr) && climbs(t.abbr)).sort((a, b) => b.full - a.full).map((t): RecordRow => { const x = W.get(t.abbr)!; return { abbr: t.abbr, name: name(t.abbr), what: `${rec(x.w, x.l)}, ${ord(byRecord.get(t.abbr)!)} best record`, why: missing(t.abbr), n: `#${spot(t.abbr, t.full)}`, unit: "when healthy" }; });
  const still = poor.filter((t) => t !== first).map((t) => name(t.abbr)), hit = poor.filter((t) => t !== first);
  return { lead, other, worse: flat.filter((t) => t !== first).map(row), better: good.filter((t) => t !== first).map(row), healthy, also: still.length ? `The ${list(still)} have been unlucky too, but ${hit.length > 1 ? "they’ve" : "they have"} still played like ${hit.length > 1 ? "losing teams" : "a losing team"}.` : "" };
}

/** What a tap on a difference says: its three parts, in wins. They add up, but for rounding. */
function partsCard(t: TeamRecord, name: string): string {
  const say = (v: number, what: string, more = "") => { const r = Math.round(Math.abs(v)); return `<p>${what}: ${r ? `about ${r} ${v > 0 ? "extra" : "short"}` : "no difference"}.${said(more)}</p>`; };
  return `<p>The ${typo(name)} are ${said(rec(t.w, t.l))} and played like ${said(likeOf(t))}. Where the difference comes from, in wins:</p>${say(t.close, "Close games", ` ${marginOf(t)}`)}${say(t.luck, "Shooting luck", ` ${Math.round(t.luckPoints) ? `It ${t.luckPoints > 0 ? "was worth" : "cost them"} ${points(t.luckPoints)} a game.` : ""}`.trimEnd())}${say(t.schedule, "Who they’ve played")}`;
}
const HOW: [short: string, rest: string] = ["Our estimate, from every game’s score", "We take what each team won and lost its games by, without the minutes after a game was decided. We take out shooting luck and account for how good the opponents were. Then we turn those points into wins. In three past seasons about half of a difference was gone by the end, so a record still counts. Injuries are not part of it."];

export function recordsHtml(d: RecordsData): Response {
  const s = saidOf(d), T = d.r.teams, of = new Map(d.ranks.teams.map((t) => [t.abbr, t]));
  const row = (x: RecordRow) => `<a class="mr" href="${teamHref(x.abbr)}">${poster({ pid: faceOf(d, x.abbr), team: d.ids.get(x.abbr) ?? "" }, 56, true, true)}<span><b>${typo(x.name)}</b><em>${typo(x.what)}</em><small>${said(x.why)}</small></span><i><b>${x.n}</b><small>${x.unit}</small></i></a>`;
  const part = (title: string, l: RecordRow[], more = "", under = "") => (l.length || more ? `<h2 class="t2">${title}</h2>${under && `<p class="un">${under}</p>`}${l.map(row).join("")}${more && `<p class="al">${typo(more)}</p>`}` : "");
  const diff = (t: TeamRecord) => opens("nr", t.gap ? `<u${Math.abs(t.gap) < TELLS ? "" : ` class="${t.gap > 0 ? "hi" : "lo"}"`}>${Math.abs(t.gap)} ${t.gap > 0 ? "extra" : "short"}</u>` : "Same", typo(`${of.get(t.abbr)?.name ?? t.abbr}: ${t.gap ? `${Math.abs(t.gap)} ${t.gap > 0 ? "extra wins" : "wins short"}` : "a fair record"}`), partsCard(t, of.get(t.abbr)?.name ?? t.abbr));
  const table = `<table class="stt"><thead><tr><th></th><th class="n1">Team</th><th>Record</th><th>Played like</th><th>Wins</th></tr></thead><tbody>${T.map((t) => { const k = of.get(t.abbr); return `<tr><td>${k?.byRecord ?? ""}</td><td class="n1"><a href="${teamHref(t.abbr)}">${logoOf(t.abbr, k?.color ?? "#9aa3b0")}<b>${typo(k?.name ?? t.abbr)}</b></a></td><td>${rec(t.w, t.l)}</td><td><b>${likeOf(t)}</b></td><td>${diff(t)}</td></tr>`; }).join("")}</tbody></table>`;
  return page(RECORDS, `${nav("stats")}${back("/stats", "Stats")}<h1>${RECORDS}</h1><p class="sub">Through ${day(d.r.through)}. What each record would be without luck in close games, shooting luck and the schedule.</p>${s.lead ? leadStory(s.lead) + (s.other ? leadStory(s.other) : "") : `<p class="al">No record is far off right now. Every team has won about as often as it has played.</p>`}${part(s.lead && s.lead.title.startsWith("The") ? "Also worse than their record" : "Worse than their record", s.worse)}${part(s.other ? "Also better than their record" : "Better than their record", s.better.filter((x) => x.abbr !== s.other?.abbr), s.also)}${part("Better once healthy", s.healthy, "", "Their place out of 30 with everyone back. Injuries aren’t counted in the lists above or in the table.")}<h2 class="t2">Every team</h2>${tapNote(HOW[0], "How we count it", HOW[1])}${table}`, { css: `${TOP_CSS}${MARK_CSS}${RECORDS_CSS}`, about: "Whose record is better or worse than the team" });
}
export async function recordsPage(env: Env, now = new Date()): Promise<Response> {
  const d = await readData(env, now); return d ? recordsHtml(d) : emptyPage(RECORDS, `${nav("stats")}<h1>${RECORDS}</h1><p class="sub">Starts once every team has played ten games.</p>${goRows(["/stats/teams", "Team rankings"], ["/stats", "Stats"])}`);
}
export async function readData(env: Env, now = new Date()): Promise<RecordsData | null> {
  const [r, ranks, men, stars, ids] = await Promise.all([readRecords(env, now), readRankings(env, now), readNow(env, now), todaysStars(env, now), env.STATS_DB?.prepare("SELECT espn_id id, abbr FROM teams WHERE espn_id IS NOT NULL").all<{ id: string; abbr: string }>()]);
  return r && ranks?.teams.length === 30 ? { r, ranks, now: men, stars: stars?.teams ?? {}, ids: new Map((ids?.results ?? []).map((t) => [t.abbr, String(t.id)])) } : null;
}
/** Its tile on Stats: the man its page opens with. */
export const recordsTile = (d: RecordsData | null): Tile[] => { const l = d && saidOf(d).lead; return l ? [{ title: RECORDS, href: RECORDS_HREF, ...starOf(l) }] : []; };

const RECORDS_CSS = `.mr{display:grid;grid-template-columns:56px minmax(0,1fr) 62px;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line);color:var(--fg);text-decoration:none;touch-action:manipulation}.mr:active{opacity:.55}.mr>span>b{display:block;font-size:18px;line-height:1.25}.mr em{display:block;font-style:normal;font-size:16px;line-height:1.3}.mr small{display:block;font-size:14px;line-height:1.35;color:var(--mut);text-wrap:pretty}.mr i{font-style:normal;text-align:center}.mr i b{font-size:22px;line-height:1.1}.mr i small{line-height:1.15}main .un{font-size:14px;line-height:1.4;color:var(--mut);margin:2px 0 4px}main .al{font-size:16px;line-height:1.4;margin:12px 0 0;color:var(--mut)}
.stt{table-layout:fixed;width:100%;border-collapse:collapse}.stt td{line-height:48px}.stt td,.stt th{padding:0;height:48px;vertical-align:middle;text-align:center;font-size:16px;white-space:nowrap;font-variant-numeric:tabular-nums}.stt th{font-size:14px;font-weight:400;white-space:normal;line-height:1.15;color:var(--mut)}.stt tr>:first-child{width:26px;text-align:left;color:var(--mut)}.stt .n1{width:134px;text-align:left}.stt .n1 a{display:flex;align-items:center;gap:8px;min-height:48px;color:var(--fg);text-decoration:none}.stt .n1 a:active{opacity:.55}.stt tr>:last-child{width:78px}.stt u{text-decoration:none;display:inline-block;line-height:20px;border-radius:7px;padding:5px 7px}.stt u[class]{font-weight:700}.stt .hi{background:${KEY_COLORS.good}}.stt .lo{background:${KEY_COLORS.bad}}.stt .nr{all:unset;display:block;width:100%;line-height:48px;text-align:center;cursor:pointer;touch-action:manipulation}.stt .nr:active{opacity:.55}.stt .nr:focus-visible{outline:2px solid var(--fg);border-radius:6px}
.lgo{flex:none;display:block;width:28px;height:28px}.lgo img{display:block;width:100%;height:100%}.lgo:empty{border-radius:14px;background:var(--c)}@media(max-width:359px){.stt tr>:first-child{width:20px}.stt .n1{width:102px}.stt .n1 a{gap:5px}.stt td{letter-spacing:-.03em}.stt th{letter-spacing:-.05em}.lgo{width:22px;height:22px}.stt tr>:last-child{width:68px}}`;
