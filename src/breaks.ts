/**
 * Half court, fast breaks and putbacks: how a team's points came, in a game and over the season (his pick "just ranks, and game page", Dec 29 2026).
 * The job: see whether a team scores by running or by beating a set defense, at both ends.
 *
 * `howOf` counts it from the play list, the same for a live game and a finished one, and it is saved with the game (`LiveGame.how`). The season is those saved counts added up
 * (`breaksTick`, kb_report key `breaks:latest`), so a game's page, the matchup before tip and a team's page can't disagree.
 *
 * The rule. Fast break: the first shot, trip to the line or turnover within 8 seconds of a steal or a live defensive rebound, with no whistle in between. Putback: within 3 seconds of a live
 * offensive rebound. Everything else is half court. Technical free throws belong to none of them. Why 8: points a chance fall to normal at about 6 seconds after a steal and 8 after a rebound.
 * Checked Dec 29 2026 on 465 games: the parts add up to the final score in 464 (ESPN's plays miss 4 points of the other), and fast breaks are 15.5% of possessions, Cleaning the Glass's average being 15.6%.
 * Ours runs higher than ESPN's own fast-break points (17 a game against 14; team averages agree at 0.94), so a page shows one of the two, never both.
 * What is ranked: half court by points per 100 chances, fast breaks by points per 100 possessions. Never points per break: between odd and even games it hardly repeats (0.11 to 0.49).
 */
import { playsOf, type Play } from "../stats/src/plays";
import { placeMark } from "./charts";
import type { Env } from "./ingest";
import type { LiveGame, TeamLine } from "./live";
import { nick } from "./rows";
import { nameTap } from "./statnames";
import { esc } from "./ui";

const BREAK_S = 8, PUTBACK_S = 3;
export const KINDS = ["half", "fast", "put"] as const;
export type Kind = (typeof KINDS)[number];
/** One side of a game: points and chances of each kind, and points from technical free throws. */
export interface How extends Record<Kind, { pts: number; n: number }> { tech: number }
export type GameHow = Record<"home" | "away", How> & { /** possessions a side, from the box score */ poss: number };

interface Chance { s: string; from: "oreb" | "dreb" | "steal" | "make" | "dead" | "tech"; after: number; n: number; pts: number }
const secs = (c: string) => { const m = /^(\d+):(\d+)/.exec(c); return m ? +m[1] * 60 + +m[2] : parseFloat(c) || 0; };

/** Every chance to score: a shot with its and-one, a trip to the line, or a turnover; what started it and how many seconds before. */
export function chancesOf(plays: Play[], home: string, away: string): Chance[] {
  const out: Chance[] = [], last = new Map<string, { t: number; c: Chance }>(), opp = (s: string) => (s === home ? away : home);
  let ball: string | null = null, from: Chance["from"] = "dead", since = 0, trip: { s: string; c: Chance } | null = null, foul: { s: string; t: number; take: boolean; c: Chance } | null = null;
  const start = (s: string, how: Chance["from"], t: number) => { ball = s; from = how; since = t; };
  for (const p of plays) {
    const type = p.type.replace(/\s+/g, " "), s = p.team === home || p.team === away ? p.team : null, t = (p.period <= 4 ? p.period * 720 : 2880 + (p.period - 4) * 300) - secs(p.clock);
    const chance = (side: string, pts = 0, n = 1): Chance => ({ s: side, from: ball === side ? from : "dead", after: t - since, n, pts });
    if (/^End|^Jumpball/.test(type)) { from = "dead"; since = t; if (/^End/.test(type)) ball = null; trip = foul = null; continue; }
    if (/^Free Throw/.test(type)) {
      if (!s) continue;
      if (/Technical/.test(type)) { out.push({ s, from: "tech", after: 0, n: 0, pts: p.scoring ? p.pts : 0 }); continue; }
      const m = /(\d) of (\d)/.exec(type), i = m ? +m[1] : 1, of = m ? +m[2] : 1;
      if (i === 1 || !trip || trip.s !== s) {
        const shot = last.get(s);
        if (of === 1 && shot && t - shot.t <= 1) trip = { s, c: shot.c }; // the and-one belongs to the shot
        else { const c: Chance = foul && foul.s === s && t - foul.t <= 1 ? foul.c : chance(s); if (of === 1) c.n = 0; out.push(c); trip = { s, c }; }
      }
      if (p.scoring) trip.c.pts += p.pts;
      if (i === of) { if (/Flagrant|Clear/.test(type) || foul?.take) start(s, "dead", t); else if (p.scoring) start(opp(s), "make", t); foul = null; }
    } else if (/turnover|^traveling|^palming|double dribble/i.test(type)) {
      if (!s) continue; out.push(chance(s)); start(opp(s), / steals\)/.test(p.text) ? "steal" : "dead", t);
    } else if (/Rebound$/.test(type)) {
      if (s) start(s, /team rebound/.test(p.text) ? "dead" : /^Off/.test(type) ? "oreb" : "dreb", t); // a team rebound is a ball out of bounds
    } else if (/Foul/.test(type) && !/Technical/.test(type) && s) {
      if (!/^Offensive/.test(type)) foul = { s: opp(s), t, take: /Take/.test(type), c: chance(opp(s)) }; // free throws count from before the whistle
      if (ball) from = "dead";
    } else if (!p.shot && /Timeout|Kicked|Violation|Delay|Substitution|Technical|Lane|Seconds/i.test(type)) from = "dead";
    else if (p.shot && s) { const c = chance(s, p.scoring ? p.pts : 0); out.push(c); last.set(s, { t, c }); if (p.scoring) start(opp(s), "make", t); }
  }
  return out;
}
const kindOf = (c: Chance): Kind => (c.from === "oreb" && c.after <= PUTBACK_S ? "put" : (c.from === "steal" || c.from === "dreb") && c.after <= BREAK_S ? "fast" : "half");

/** Null when the plays are more than a basket or so away from the score: a split that doesn't add up is worse than none. */
export function howOf(j: any, home: { id: string; score: number }, away: { id: string; score: number }, teams: { home: TeamLine; away: TeamLine } | null): GameHow | null {
  if (!teams || !j?.plays?.length) return null;
  const none = (): How => ({ half: { pts: 0, n: 0 }, fast: { pts: 0, n: 0 }, put: { pts: 0, n: 0 }, tech: 0 }), used = (x: TeamLine) => x.fga + 0.44 * x.fta + x.to - x.oreb;
  const out: GameHow = { home: none(), away: none(), poss: Math.round((10 * (used(teams.home) + used(teams.away))) / 2) / 10 };
  for (const c of chancesOf(playsOf(j), home.id, away.id)) { const h = out[c.s === home.id ? "home" : "away"]; if (c.from === "tech") h.tech += c.pts; else { const k = h[kindOf(c)]; k.pts += c.pts; k.n += c.n; } }
  const total = (h: How) => h.half.pts + h.fast.pts + h.put.pts + h.tech;
  return Math.abs(total(out.home) - home.score) <= 4 && Math.abs(total(out.away) - away.score) <= 4 ? out : null;
}

/* ---------- the season ---------- */
/** The first report version with `how` in it. Raise it to REPORT_V when the rule above changes: the season then waits for the games to be counted again. */
export const HOW_V = 19;
const KEY = "breaks:latest", MIN_GAMES = 10;
export interface TeamBreaks { /** places out of 30, 1 is best */ half: { off: number; def: number }; fast: { off: number; def: number }; /** its own points a game of each kind */ usual: Record<Kind, number> }
export interface SeasonBreaks { sig: string; season: string; /** last night counted */ through: string; teams: Record<string, TeamBreaks> }

/** Season places by ESPN abbreviation. Empty until 30 teams have played enough. */
export function seasonBreaks(games: { home: string; away: string; how: GameHow }[]): Record<string, TeamBreaks> {
  const sum = new Map<string, { g: number; poss: number; us: How; them: How }>(), blank = (): How => ({ half: { pts: 0, n: 0 }, fast: { pts: 0, n: 0 }, put: { pts: 0, n: 0 }, tech: 0 });
  for (const g of games) for (const [me, us, them] of [[g.home, g.how.home, g.how.away], [g.away, g.how.away, g.how.home]] as const) {
    const t = sum.get(me) ?? { g: 0, poss: 0, us: blank(), them: blank() }; sum.set(me, t); t.g++; t.poss += g.how.poss;
    for (const k of KINDS) { t.us[k].pts += us[k].pts; t.us[k].n += us[k].n; t.them[k].pts += them[k].pts; t.them[k].n += them[k].n; }
  }
  const T = [...sum.values()]; if (T.length !== 30 || T.some((t) => t.g < MIN_GAMES)) return {};
  const half = (h: How) => h.half.pts / h.half.n, place = (f: (t: (typeof T)[number]) => number, t: (typeof T)[number]) => 1 + T.filter((u) => f(u) > f(t) + 1e-9).length;
  return Object.fromEntries([...sum].map(([a, t]) => [a, { half: { off: place((x) => half(x.us), t), def: place((x) => -half(x.them), t) }, fast: { off: place((x) => x.us.fast.pts / x.poss, t), def: place((x) => -x.them.fast.pts / x.poss, t) },
    usual: { half: t.us.half.pts / t.g, fast: t.us.fast.pts / t.g, put: t.us.put.pts / t.g } }]));
}

const saved = async (env: Env): Promise<SeasonBreaks | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };
/** Cron, every ten minutes: adds the season up again when a game has been saved or counted again. Waits while over 5% of the games don't have the split yet. */
export async function breaksTick(env: Env, season: string, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 10 !== 8) return false;
  const r = await env.DB.prepare("SELECT COUNT(*) n, MAX(saved_at) at, MAX(night) night, SUM(v < ?2) old FROM game_reports WHERE status='ok' AND season=?1 AND phase='regular'").bind(season, HOW_V).first<{ n: number; at: number | null; night: string | null; old: number | null }>();
  const old = r?.old ?? 0, sig = `${HOW_V}:${season}:${r?.n ?? 0}:${r?.at ?? 0}:${old}`;
  if (!r?.night || old > r.n / 20 || (await saved(env))?.sig === sig) return false;
  const rows = (await env.DB.prepare("SELECT home, away, json_extract(facts,'$.how') how FROM game_reports WHERE status='ok' AND season=? AND phase='regular'").bind(season).all<{ home: string; away: string; how: string | null }>()).results;
  const teams = seasonBreaks(rows.flatMap((x) => (x.how ? [{ home: x.home, away: x.away, how: JSON.parse(x.how) as GameHow }] : [])));
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ sig, season, through: r.night, teams } satisfies SeasonBreaks)).run();
  return true;
}
/** This season's places, or null when there are none yet for that season. */
export async function readBreaks(env: Env, season: string): Promise<SeasonBreaks | null> {
  const r = await saved(env); return r && r.season === season && Object.keys(r.teams).length ? r : null;
}

/* ---------- on a page ---------- */
export const NAMES: Record<Kind, string> = { half: "Half court", fast: "Fast breaks", put: "Putbacks" };
export const MEANING: Record<Kind, string> = {
  half: "Points scored against a defense that had time to set up. It is everything that isn’t a fast break or a putback.",
  fast: "Points from a chance taken within eight seconds of a steal or a defensive rebound, before the defense got set.",
  put: "Points scored within three seconds of a team getting its own miss back.",
};
/** What the part is called: the kind where the leader's edge was biggest, when it was clear, otherwise just what the table holds. A fact, never the reason for the result: that is the headline's job. */
export function howTitle(g: LiveGame): string {
  const h = g.how!, d = g.home.score - g.away.score, top = d > 0 ? "home" : "away", low = d > 0 ? "away" : "home", first = d ? [...KINDS].sort((a, b) => h[top][b].pts - h[low][b].pts - (h[top][a].pts - h[low][a].pts))[0] : "half";
  const x = h[top][first].pts, y = h[low][first].pts; if (!d || x - y < 8) return "How they scored";
  return `${nick(g[top])} ${g.state === "in" ? "lead" : "won"} ${{ half: "the half court", fast: "fast breaks", put: "putbacks" }[first]}, ${x} to ${y}`;
}
/** The points the rows don't hold, so a reader who adds them up gets the score. */
export function techNote(g: LiveGame): string {
  const says = (["away", "home"] as const).flatMap((s) => (g.how![s].tech ? [`${g.how![s].tech} for the ${nick(g[s])}`] : []));
  return says.length ? ` Technical free throws aren’t counted: ${says.join(", ")}.` : "";
}
/** Two rows of places for a team's table of both ends (src/teampage.ts). */
export const breakRows = (b: SeasonBreaks | null, abbr: string): string => { const t = b?.teams[abbr]; return t ? (["half", "fast"] as const).map((k) => `<tr><th scope="row">${nameTap([NAMES[k], MEANING[k]])}</th><td>${placeMark(t[k].off)}</td><td>${placeMark(t[k].def)}</td></tr>`).join("") : ""; };
/** Before tip: each team's scoring against the other's defense, in places. */
export function matchup(g: Pick<LiveGame, "home" | "away">, b: SeasonBreaks | null): string {
  if (!b?.teams[g.home.abbr] || !b.teams[g.away.abbr]) return "";
  const part = (a: "home" | "away", d: "home" | "away") => { const A = b.teams[g[a].abbr], D = b.teams[g[d].abbr], an = esc(nick(g[a])), dn = esc(nick(g[d]));
    return `<div class="sec">When the ${an} have the ball</div><table class="mu"><tr><td></td><th scope="col">${an} scoring</th><th scope="col">${dn} stopping it</th></tr>${(["half", "fast"] as const).map((k) => `<tr><th scope="row">${NAMES[k]}</th><td>${placeMark(A[k].off)}</td><td>${placeMark(D[k].def)}</td></tr>`).join("")}</table>`; };
  const day = new Date(`${b.through}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${part("away", "home")}${part("home", "away")}<p class="src">#1 is the best of 30 teams. A fast break is a chance taken within eight seconds of a steal or a defensive rebound. Games through ${day}.</p>`;
}
/** `.pl` is also a row of a player on this page, so the mark is set back to itself here. */
export const BREAKS_CSS = `.tc.hw table col.n{width:92px}.hw small{white-space:nowrap}.mu{width:100%;border-collapse:collapse;table-layout:fixed;font-size:16px}.mu tr{display:table-row}.mu th,.mu td{display:table-cell;border:0;border-top:1px solid var(--line);height:46px;padding:0;font-size:16px;font-weight:400;color:var(--fg);text-align:left;vertical-align:middle}.mu tr:first-child>*{border:0;height:auto;padding:0 4px 8px;font-size:14px;line-height:1.25;color:var(--mut);vertical-align:bottom}.mu tr>:not(:first-child){text-align:center;width:33%}
.mu .pl{display:inline-block;box-sizing:border-box;min-width:44px;border:0;border-radius:7px;padding:5px 7px;font-size:16px;font-weight:700;line-height:1;text-align:center}`;
