/**
 * The table a game's page opens with before tip: each team's places out of 30 this season, and who is out. Once a game starts it leaves: the lead and the reasons (src/gamereasons.ts) are the Game tab then, and the numbers are on
 * Teams and Players (his pick "1. Faces", Dec 29 2026; his words: "I like the main team page as the synthesized info and then other tabs for when you want more intentional look"). The three tabs are his pick "3. Both", the same day.
 * PLACES NEVER MOVE: the headline has a fixed space, its text gets smaller before the space grows, and the rows never change order. Left is the visitor and right is home, like the score above.
 * Nothing here is worked out twice: what a team did in a game is `gameNumbers`, used by the comparison on the Teams tab and by the reasons, and places are `teamNumbers`'.
 */
import { placeMark } from "./charts";
import type { Env } from "./ingest";
import { SMALL } from "./injurycost";
import type { LiveGame, PlayerLine, TeamLine } from "./live";
import { judged, normKey, usual, type NormKey, type Norms } from "./norms";
import { shortNames } from "./shortnames";
import { TEAM, nameTap, type Named } from "./statnames";
import type { TeamsNow } from "./teamsnow";
import { esc } from "./ui";
import { placeOf, teamNumbers, type Counts, type TeamNums } from "../stats/src/teamnums";

type S = "away" | "home";
/** What one team did in a game, for both tables. A percent is 0 to 100, points are points. */
export function gameNumbers(g: LiveGame, s: S) {
  const t = g.teams![s], o = g.teams![s === "home" ? "away" : "home"], p = g.points?.[s] ?? null, plus = (a: { m: number; a: number }, b: { m: number; a: number }) => ({ m: a.m + b.m, a: a.a + b.a });
  return { rim: p?.rim ?? null, rest: p && plus(p.paint, p.mid), twos: { m: t.fgm - t.tpm, a: t.fga - t.tpa }, three: { m: t.tpm, a: t.tpa }, ft: { m: t.ftm, a: t.fta }, to: t.to, orb: boards(t, o) };
}
/** The share of its own misses a team got back. */
export const boards = (t: TeamLine, o: TeamLine) => (t.oreb + o.dreb ? (100 * t.oreb) / (t.oreb + o.dreb) : 0);

const cell = (html: string, on = false) => `<td${on ? ' class="up"' : ""}>${html}</td>`, line = (a: string, name: string, h: string, cls = "") => `<tr${cls}>${a}<th scope="row">${name}</th>${h}</tr>`;
const draw = (rows: string[]) => (rows.length ? `<table class="s3">${rows.join("")}</table>` : "");
/** A stat's card, with what a team usually gets. */
export const usually = (n: Named, norms: Norms | null, k: NormKey, unit = ""): Named => { const u = usual(norms, k); return u === null ? n : [n[0], `${n[1]} In a usual NBA game this season: ${u}${unit}.`]; };
export const PLACES = ["off", "def", "ts", "ftr", "tov", "oreb"] as const;
export type Places = Record<(typeof PLACES)[number], number>;
/** Each team's places out of 30 this season, by its short code. Null until all thirty have numbers. */
export async function seasonPlaces(env: Env, season: string): Promise<Map<string, Places> | null> {
  if (!env.STATS_DB) return null;
  const r = (await env.STATS_DB.prepare("SELECT t.abbr, l.split, l.vals FROM stat_latest l JOIN teams t ON t.team_id = l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.season=? AND l.phase='regular' AND l.entity_kind='team' AND l.split IN ('team','opponent')").bind(season).all<{ abbr: string; split: string; vals: string }>()).results;
  const own = new Map<string, Counts>(), opp = new Map<string, Counts>(); for (const x of r) (x.split === "team" ? own : opp).set(x.abbr, JSON.parse(x.vals));
  const N = new Map<string, TeamNums>([...own].flatMap(([k, v]) => (opp.has(k) ? [[k, teamNumbers(v, opp.get(k)!)] as const] : []))), all = [...N.values()];
  return N.size === 30 ? new Map([...N].map(([k, n]) => [k, Object.fromEntries(PLACES.map((p) => [p, placeOf(all, n, p)])) as Places])) : null;
}
const IN_DOUBT: Record<string, string> = { doubtful: "doubtful", questionable: "questionable", unclear: "no word yet" };
/** Before tip. The last row is who is missing, the men who matter most first; what each one costs is on the Players tab. */
export function placeSheet(g: Pick<LiveGame, "home" | "away">, p: Map<string, Places> | null, now: TeamsNow | null): string {
  const a = p?.get(g.away.abbr), h = p?.get(g.home.abbr), rows = a && h ? PLACES.map((k) => line(cell(placeMark(a[k])), nameTap(TEAM[k]), cell(placeMark(h[k])))) : [];
  const t = (["away", "home"] as const).map((s) => now?.teams.find((x) => x.abbr === g[s].abbr));
  if (t[0] && t[1]) { const said = shortNames(t.flatMap((x) => x!.men.map((m) => m.name))); const who = (x: (typeof t)[number]) => { const l = x!.men.filter((m) => m.cost >= SMALL), more = l.length - 3; return cell(l.slice(0, 3).map((m) => `<span>${esc(said.get(m.name) ?? m.name)}${IN_DOUBT[m.avail] ? `<small>${IN_DOUBT[m.avail]}</small>` : ""}</span>`).join("") + (more > 0 ? `<small>and ${more} more</small>` : "") || "–"); }; rows.push(line(who(t[0]), "Out", who(t[1]), ' class="nm"')); }
  return rows.length ? `${a && h ? `<p class="cap">Places out of 30, this season</p>` : ""}${draw(rows)}` : "";
}
