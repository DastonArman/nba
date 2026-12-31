/**
 * The game plan: two or three questions about tonight, and the answer filling in while the game is played (his pick "Questions", Dec 29 2026).
 * Rules only, no model, $0. `planOf` picks the questions from the same evidence as the pregame read; they are saved with the pregame margin (src/pregame.ts), last save before tip.
 * `answerOf` words the answer from the box score: a word or two, and a few numbers to go under it (his pick "3. Question left, answer right", Dec 29 2026). Every question is one code can check: a point it can't score is never asked.
 *
 * When a call may be made was measured on 254 saved games since Nov 20 2026, as the share of calls that ended the other way round:
 *  - a scorer against his own average: 17 to 20% at 18 minutes, 13 to 14% at halftime, 7 to 8% after three quarters. So nothing before halftime.
 *  - one team against the other (3 turnovers, 6 free throws or 3 offensive rebounds apart): 10 to 14% at 18 minutes, 7 to 14% at halftime, 3 to 4% after three quarters. So nothing in the first quarter.
 */
import { besideUsual } from "./livewhy";
import { elapsedFrac, type LiveGame, type TeamLine } from "./live";
import { nick } from "./rows";
import { shortNames } from "./shortnames";
import { esc, opens } from "./ui";

type S = "away" | "home";
export type Kind = "to+" | "to-" | "ft+" | "ft-" | "or+" | "or-" | "tp+";
export interface MenAsk { k: "men"; side: S; /** ESPN ids, season averages, and what they averaged in the games without him */ men: { id: string; name: string; avg: number; went: number | null }[]; /** he is the team's best scorer left */ lead: boolean; out: { name: string; avg: number }; /** games `went` is over */ n: number }
/** "+" = the team's own strength against a weakness, "-" = its weakness against a strength. `r` = its place out of 30, then the other team's. */
export interface TeamAsk { k: Kind; side: S; r: [number, number]; /** a game, for threes */ usual?: number }
export type Ask = MenAsk | TeamAsk;

/** A man as the pack knows him. `lately` = his points in the team's recent games, newest first, null when he sat. */
export interface PlanMan { id: string; name: string; side: S; ppg: number; gp: number; share: number; here: boolean; gone: boolean; lately: (number | null)[] }
export interface PlanEdge { weak?: boolean; k: Kind; side: S; r: [number, number]; z: number; usual?: number }
export const PLAN_MAX = 3;

/** One question a team about its best missing scorer, then the clearest matchups. A matchup that is only fairly clear (`weak`) is used when there would be fewer than two questions. */
export function planOf(men: PlanMan[], edges: PlanEdge[]): Ask[] {
  const asks: MenAsk[] = [];
  for (const side of ["away", "home"] as const) {
    const mine = men.filter((m) => m.side === side && m.gp >= 3), left = mine.filter((m) => m.here).sort((a, b) => b.ppg - a.ppg);
    const missed = (m: PlanMan) => { const i = m.lately.findIndex((x) => x != null); return i < 0 ? m.lately.length : i; };
    // out for weeks: the averages of the men who took over already hold it, so there is nothing left to ask
    const out = mine.filter((m) => m.gone && m.ppg >= 15 && m.share >= 0.4 && missed(m) <= 10).sort((a, b) => b.ppg - a.ppg)[0]; if (!out || !left.length) continue;
    const without = out.lately.map((x, i) => (x == null ? i : -1)).filter((i) => i >= 0).slice(0, 8);
    const went = (m: PlanMan) => { const p = without.map((i) => m.lately[i]).filter((x): x is number => x != null); return p.length >= Math.max(2, without.length / 2) ? p.reduce((a, b) => a + b, 0) / p.length : null; };
    const up = left.filter((m) => m.ppg >= 8).map((m) => ({ m, by: (went(m) ?? -99) - m.ppg })).filter((x) => x.by >= 3).sort((a, b) => b.by - a.by).slice(0, 2).map((x) => x.m);
    const who = (up.length ? up : left.slice(0, 1)).sort((a, b) => b.ppg - a.ppg).filter((m, _, all) => m.ppg >= all[0].ppg / 2); // a 10-point man beside a 25-point one isn't half of the question
    if (who[0].ppg < 8) continue;
    asks.push({ k: "men", side, men: who.map((m) => ({ id: m.id, name: m.name, avg: r1(m.ppg), went: went(m) == null ? null : r1(went(m)!) })), lead: who.length === 1 && who[0] === left[0], out: { name: out.name, avg: r1(out.ppg) }, n: without.length });
  }
  const seen = new Set<string>(), each = (weak: boolean) => edges.filter((e) => !!e.weak === weak).sort((a, b) => b.z - a.z).filter((e) => { const x = e.k.slice(0, 2); return !seen.has(x) && seen.add(x); }); // one question on each subject
  const teams = each(false); teams.push(...each(true).slice(0, Math.max(0, 2 - asks.length - teams.length)));
  return [...asks.sort((a, b) => b.out.avg - a.out.avg), ...teams.map(({ k, side, r, usual }): TeamAsk => ({ k, side, r, ...(usual ? { usual: r1(usual) } : {}) }))].slice(0, PLAN_MAX);
}
const r1 = (x: number) => Math.round(x * 10) / 10, ord = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th");

type G = Pick<LiveGame, "state" | "period" | "clock" | "players" | "teams" | "home" | "away">;
const other = (s: S): S => (s === "home" ? "away" : "home"), R = Math.round;
const allNames = (asks: Ask[]) => shortNames(asks.flatMap((a) => (a.k === "men" ? [...a.men.map((m) => m.name), a.out.name] : [])));

export function questionOf(a: Ask, g: Pick<G, "home" | "away">, called = allNames([a])): string {
  if (a.k === "men") { const n = a.men.map((m) => called.get(m.name)!), y = called.get(a.out.name)!; return a.lead ? `Can ${n[0]} carry the scoring without ${y}?` : `${n.length > 1 ? "Do" : "Does"} ${n.join(" and ")} step up without ${y}?`; }
  const us = `the ${nick(g[a.side])}`, them = `the ${nick(g[other(a.side)])}`;
  return { "to+": `Do ${us} take care of the ball?`, "to-": `Do ${us} give the ball away?`, "ft+": `Do ${us} live at the line?`, "ft-": `Do ${them} keep ${us} off the line?`, "or+": `Do ${us} win the offensive glass?`, "or-": `Do ${them} keep ${us} off the offensive glass?`, "tp+": `Do ${us} get their threes up?` }[a.k];
}
/** Before tip: why it is a question. */
export function becauseOf(a: Ask, g: Pick<G, "home" | "away">, called = allNames([a])): string {
  if (a.k === "men") {
    const y = `${called.get(a.out.name)!}’s ${R(a.out.avg)} points are missing.`, [m] = a.men, sum = (f: (m: MenAsk["men"][number]) => number) => R(a.men.reduce((t, x) => t + f(x), 0));
    const went = a.men.every((x) => x.went != null) && a.n >= 2 ? sum((x) => x.went!) : null, avg = sum((x) => x.avg);
    return `${y} ${a.men.length > 1 ? `These two average ${avg} together` : `${called.get(m.name)} averages ${avg}`}${went == null || went === avg ? "" : `, and ${went} in the last ${a.n} games without him`}.`;
  }
  const them = nick(g[other(a.side)]), [x, y] = a.r.map(ord);
  const [ours, theirs] = ({ to: ["avoiding turnovers", "forcing them"], ft: ["getting to the line", "keeping teams off it"], or: ["rebounding their own misses", "defensive rebounds"], tp: ["how many of their shots are threes", "limiting them"] } as Record<string, string[]>)[a.k.slice(0, 2)];
  return `The ${nick(g[a.side])} are ${x} in the NBA at ${ours}. The ${them} are ${y} at ${theirs}.`;
}

export interface Answer { /** "" = nothing to say yet */ word: string; soft: boolean; text: string }
const COUNT: Record<string, { of: (t: TeamLine) => number; unit: string; even: number; gap: number }> = { to: { of: (t) => t.to, unit: "turnover", even: 1, gap: 3 }, ft: { of: (t) => t.fta, unit: "free throw", even: 2, gap: 6 }, or: { of: (t) => t.oreb, unit: "off. rebound", even: 1, gap: 3 } };
/** Which way a question that asks for less is turned. */
const LESS = new Set<Kind>(["to+", "ft-", "or-"]);
const played = (g: Pick<G, "state" | "period" | "clock">) => (g.state === "post" ? 1 : elapsedFrac(g.period, g.clock));

export function answerOf(a: Ask, g: G): Answer {
  const f = played(g), done = g.state === "post", many = (n: number, u: string) => `${n} ${u}${n === 1 ? "" : "s"}`;
  const say = (yes: boolean, some: boolean): string => (yes ? (done ? "Yes" : "Yes, so far") : some ? "Only a little" : done || f > 0.9 ? "No" : "Not yet"), soon = { word: "Too soon", soft: true };
  /** against what is usual: 15% more (at least `least`) by the end is a yes; not a whole point ahead is a no, so the word agrees with the number under it */
  const usual = (v: number, u: number, least: number) => say(v + u * (1 - f) >= u + Math.max(0.15 * u, least), R(v) > R(u * f));
  const than = (u: number) => (done ? `average ${R(u)}` : besideUsual(u, f, false));
  if (a.k === "men") {
    const ps = a.men.map((m) => g.players.find((p) => p.id === m.id)), sat = a.men.filter((_, i) => !ps[i]?.min), two = a.men.length > 1, v = ps.reduce((t, p) => t + (p?.pts ?? 0), 0), u = a.men.reduce((t, m) => t + m.avg, 0);
    if (sat.length && (done || f >= 0.5)) return { word: done ? "No" : "Not yet", soft: false, text: sat.length < 2 && two ? `${allNames([a]).get(sat[0].name)} ${done ? "didn’t play" : "hasn’t played"}` : two ? (done ? "Neither played" : "Neither has played") : done ? "Didn’t play" : "Hasn’t played" };
    if (f < 0.5) return { ...soon, text: `${many(v, "point")} so far` };
    return { word: usual(v, u, 3), soft: false, text: `${many(v, "point")}, ${done && !two ? besideUsual(u, f, true) : than(u)}` };
  }
  if (!g.teams) return { ...soon, text: "" };
  const me = g.teams[a.side], it = g.teams[other(a.side)];
  if (a.k === "tp+") { const v = me.tpa, u = a.usual ?? 0; return f < 0.5 ? { ...soon, text: `${v} tried so far` } : { word: usual(v, u, 4), soft: false, text: `${v} tried, ${than(u)}` }; }
  // the team the question opens with comes first, so the numbers read in its order
  const c = COUNT[a.k.slice(0, 2)], x = c.of(me), y = c.of(it), d = (x - y) * (LESS.has(a.k) ? -1 : 1), [first, then] = a.k === "ft-" || a.k === "or-" ? [y, x] : [x, y], text = `${first} to ${then} ${c.unit}s`;
  return f < 0.25 ? { ...soon, text } : { word: Math.abs(d) <= c.even ? "About the same" : say(d >= c.gap, d > 0).replace("Not yet", "Not so far"), soft: false, text };
}

/** The questions the news hasn't overtaken: `out` = who is out on the newest list. */
export function stillAsked(asks: Ask[] | null | undefined, out: { name: string; avail: string }[] = []): Ask[] {
  const gone = (n: string) => out.some((o) => o.name === n && (o.avail === "out" || o.avail === "doubtful"));
  return (asks ?? []).filter((a) => a.k !== "men" || !out.length || (gone(a.out.name) && !a.men.some((m) => gone(m.name))));
}
/** After the final buzzer it is only the questions: the page puts them and the written preview in one row, "What we said before tip" (his pick "2. Everything stays", tidied, Dec 30 2026). The part of the game page: before tip in the full preview (src/gamebefore.ts), where the ones that are reasons say so in their rows; after it one row that opens. */
export function planHtml(asks: Ask[] | null | undefined, g: G, out: { name: string; avail: string }[] = []): string {
  const live = stillAsked(asks, out); if (!live.length) return "";
  const called = allNames(live), pre = g.state === "pre", n = live.length;
  // once a game starts the questions are one row that opens (his pick, Dec 29 2026): what turned out to matter is among the reasons already
  const answers = pre ? "" : `<section class="gp">${live.map((a) => { const r = answerOf(a, g); return `<div class="qa"><p>${esc(questionOf(a, g, called))}</p><div${r.soft ? ' class="so"' : ""}><strong>${r.word}</strong>${r.text ? `<small>${esc(r.text)}</small>` : ""}</div></div>`; }).join("")}</section>`;
  if (g.state === "post") return answers; if (!pre) return opens("hr fold", "What we asked before tip", "What we asked before tip", answers, false, "f");
  return `<section class="gp"><h2>${n === 1 ? "The question tonight" : `${n === 2 ? "Two" : "Three"} questions tonight`}</h2>${live.map((a) => `<div><b>${esc(questionOf(a, g, called))}</b><p>${esc(becauseOf(a, g, called))}</p></div>`).join("")}</section>`;
}
export const PLAN_CSS = `.gp h2{font-size:18px;letter-spacing:-.015em;margin:32px 0 6px}.gp>div{border-top:1px solid var(--line);padding:13px 0}.gp h2+div{border-top:0;padding-top:4px}.gp p{margin:0;color:var(--body);line-height:1.42}.gp b{font-weight:600;line-height:1.35}.gp .qa{display:grid;grid-template-columns:minmax(0,1fr) 146px;gap:14px;padding:12px 0}.qa p{font-size:16px}.qa>div{text-align:right}.qa strong{display:block;font-size:16px;font-weight:700;line-height:1.42}.qa .so strong{color:var(--mut);font-weight:600}.qa small{display:block;text-wrap:balance;font-size:14px;line-height:1.35;color:var(--mut)}@media(max-width:350px){.gp .qa{grid-template-columns:minmax(0,1fr) 132px;gap:12px}}`;

/** The questions saved for a game, or none. */
export async function readPlan(db: D1Database, id: string): Promise<Ask[] | null> {
  const r = await db.prepare("SELECT json_extract(facts, '$.asks') a FROM pregame_estimates WHERE event_id = ?").bind(id).first<{ a: string | null }>().catch((e) => { if (/no such table/.test(String(e))) return null; throw e; });
  return r?.a ? JSON.parse(r.a) : null;
}
