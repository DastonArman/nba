/**
 * The table on a game's page (first before tip; right under the lead graphs once a game starts: his pick "1. The lead first", Dec 29 2026, with the graphs at full size, his "No, keep the sizes"), and the three tabs under the score (his pick "3. Both", Dec 29 2026, over tabs alone and over one long sheet; Dec 22 he had picked one scroll, when the page was far shorter).
 * His words: "getting kinda long and congested", "get quick info in a structured format easy to build muscle memory with". So the rule here is PLACES: the table starts at the same height in every game that is on (the headline
 * over it has a fixed space, and the text gets smaller before the space grows), its rows never change order, and a row with nothing to say yet shows a dash instead of leaving.
 * Before tip the rows hold places out of 30 this season; once a game starts, what happened in it. Turnovers and rebounds are the same two rows in both. The first four rows of a game add up to the score.
 * Left is the visitor and right is home, like the score above. Nothing here is worked out twice: a game's numbers are `gameNumbers`, which the full comparison on the Teams tab also uses, and places are `teamNumbers`'.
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
/** Two players a team, or a dash. */
const men = (l: PlayerLine[], by: "pts" | "pf", least: number) => cell(l.filter((p) => p[by] >= least).sort((a, b) => b[by] - a[by] || b.min - a.min).slice(0, 2).map((p) => `<span${((n) => (n > 16 ? ' class="xl"' : n > 13 ? ' class="lg"' : ""))(`${p.name} ${p[by]}`.length)}>${esc(p.name)} <b>${p[by]}</b></span>`).join("") || "–");

/** A stat's card, with what a team usually gets. */
export const usually = (n: Named, norms: Norms | null, k: NormKey, unit = ""): Named => { const u = usual(norms, k); return u === null ? n : [n[0], `${n[1]} In a usual NBA game this season: ${u}${unit}.`]; };
/** Once a game has started. `means` = the sentence a tap on a name shows (src/live.ts). */
export function gameSheet(g: LiveGame, names: { rim: Named; rest: Named; twos: Named; three: Named; ft: Named; to: Named; orb: Named }, /** what is normal in a game this season */ norms: Norms | null = null): string {
  const rows: string[] = [];
  if (g.teams) {
    const a = gameNumbers(g, "away"), h = gameNumbers(g, "home");
    const num = (n: Named, k: NormKey, x: number, y: number, o: { less?: boolean; unit?: string; sub?: [string, string] } = {}) => { const [p, q] = [Math.round(x), Math.round(y)], d = (p - q) * (o.less ? -1 : 1), v = (z: number, i: 0 | 1) => `${judged(norms, g, k, i ? y : x, `${z}${o.unit ?? ""}`)}${o.sub ? `<small>${o.sub[i]}</small>` : ""}`; rows.push(line(cell(v(p, 0), d > 0), nameTap(usually(n, norms, k, o.unit)), cell(v(q, 1), d < 0))); };
    const made = (n: Named, k: "rim" | "rest" | "twos" | "three" | "ft", worth: number) => { const x = a[k]!, y = h[k]!; num(n, k, worth * x.m, worth * y.m, { sub: [`${x.m} of ${x.a}`, `${y.m} of ${y.a}`] }); };
    if (a.rim && h.rim && a.rest && h.rest) { made(names.rim, "rim", 2); made(names.rest, "rest", 2); } else made(names.twos, "twos", 2);
    made(names.three, "three", 3); made(names.ft, "ft", 1); num(names.to, "to", a.to, h.to, { less: true }); num(names.orb, "orb", a.orb, h.orb, { unit: "%" });
  }
  const side = (s: S) => g.players.filter((p) => p.side === s), names2: string[] = [];
  if (g.players.length) names2.push(line(men(side("away"), "pts", 1), "Top scorers", men(side("home"), "pts", 1), ' class="nm"'), line(men(side("away"), "pf", 2), "Most fouls", men(side("home"), "pf", 2), ' class="nm"'));
  // "Alexander-Walker 18" ran into the edge of the page (Hawks, Dec 29 2026): these two rows then get a narrower middle, at the same height
  const long = /class="xl"/.test(names2.join(""));
  return rows.length + names2.length ? `${g.teams ? normKey(norms, g, `<p class="cap">Points from each kind of shot</p>`) : ""}${long ? draw(rows) + draw(names2).replace('class="s3"', 'class="s3 nmid"') : draw([...rows, ...names2])}` : "";
}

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
