/**
 * /player/<ESPN id>. The page's job: someone says his name, and in ten seconds you know how he is playing right now. His pick "Poster" (Dec 28 2026).
 * Everything is read from what is already saved (game reports, the shot map, the shows), so opening it asks nobody outside and costs nothing. $0, no model.
 * A player without a drawing gets the same page with a shorter block of color. ESPN's id is the address because every box score has it.
 */
import { shotChart, SHOT_CSS, shotSub, shotTitle, STRIP_CSS } from "./charts";
import { expertsSay, type Said } from "./expertsay";
import { boxGames, type BoxGame, type Line } from "./gamelog";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { availOf } from "./livepack";
import { caught } from "./log";
import { comingGames, nextFor } from "./nextgame";
import { teamHref } from "./links";
import { avg, clockCss, day, gameTable, part, POSTER_CSS, POSTER_JS, saidHtml, statusOf, three, top, typo } from "./posterpage";
import { hasPoster, heroColors, standing } from "./playerart";
import { nick } from "./rows";
import { shortName } from "./shortnames";
import { emptyPage, esc, nav, page } from "./ui";
import type { ShotMap } from "../stats/src/shotmap";

type Night = BoxGame & { line: Line };
export interface PlayerView {
  pid: number; name: string; team: { id: string; abbr: string; nick: string } | null; games: Night[]; /** his team's games since he last played */ missed: number;
  status: { word: string; out: boolean } | null; part: string; next: { text: string; href: string | null } | null; shots: { map: ShotMap; through: string } | null; said: Said[];
}
/** Games behind "lately", and how many more a season needs before the two can be set side by side. */
const LATELY = 10, MORE = 5;

export async function playerView(env: Env, espnId: string, now = new Date()): Promise<PlayerView | null> {
  const S = env.STATS_DB; if (!S || !/^\d{1,12}$/.test(espnId)) return null;
  const qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results, qs = async (sql: string, b: unknown[] = []) => (await S.prepare(sql).bind(...b).all<any>()).results, season = seasonOf(now);
  const p = (await qs(`SELECT p.player_id pid, p.name, p.active, t.espn_id tid, t.abbr, t.name team, i.status, i.short_comment c, i.reported_at ra,
      (SELECT json_group_array(x.abbr) FROM player_teams pt JOIN teams x ON x.team_id = pt.team_id WHERE pt.player_id = p.player_id AND pt.season = ?2) was
    FROM players p LEFT JOIN teams t ON t.espn_id = p.team_espn_id LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.espn_id = ?1`, [espnId, season]))[0]; if (!p) return null;
  const teams = [...new Set([...(p.abbr ? [p.abbr] : []), ...JSON.parse(p.was ?? "[]")])] as string[];
  const [box, shot, said, coming] = await Promise.all([
    boxGames(qk, season, teams),
    qs("SELECT data, through FROM shot_maps WHERE season = ? AND espn_id = ?", [season, espnId]).catch(caught("player page shots")),
    qk("SELECT key FROM names WHERE kind = 'person' AND stats_id = ?", [p.pid]).then((k) => (k[0] ? expertsSay(qk, { key: k[0].key, about: [...new Set([shortName(p.name), p.name.split(" ").slice(1).join(" ").replace(/ (?:Jr\.?|Sr\.?|II|III|IV)$/, ""), p.name.split(" ")[0]])], team: false, names: [p.name] }, now) : [])).catch(caught("player page quotes")),
    comingGames(env, now).catch(caught("player page next game"))]);
  const games = [...box.values()].flat().flatMap((g) => { const line = g.lines.get(espnId); return line ? [{ ...g, line }] : []; }).sort((a, b) => a.night.localeCompare(b.night) || a.id.localeCompare(b.id));
  const mine = p.abbr ? box.get(p.abbr)! : [], last = games[games.length - 1]?.night ?? "", missed = mine.filter((g) => g.night > last).length;
  return { pid: p.pid, name: p.name, team: p.abbr ? { id: String(p.tid), abbr: p.abbr, nick: nick({ short: p.team.replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, "") }) } : null, games, missed,
    status: p.status ? statusOf(availOf(String(p.status), String(p.c ?? ""), now, p.ra, missed), missed) : null, part: part(p.c),
    next: p.abbr ? nextFor(coming ?? [], p.abbr, now, new Set(mine.map((g) => g.id))) : null, shots: shot?.[0] ? { map: JSON.parse(shot[0].data), through: shot[0].through } : null, said: said ?? [] };
}

const KS = [["pts", "points"], ["reb", "rebounds"], ["ast", "assists"]] as const;
const mean = (G: Night[], k: keyof Line) => String(Math.round(avg(G.map((g) => g.line[k]))));
export function renderPlayer(v: PlayerView): string {
  const G = v.games, n = G.length, lately = n >= LATELY + MORE ? G.slice(-LATELY) : null, use = lately ?? G, [first, ...rest] = v.name.split(" "), c = heroColors(v.team?.id);
  const hurt = v.status ? `${v.status.word}${v.part ? `, ${v.part}` : ""}` : "", away = v.missed >= 3 && n ? `Has missed ${v.missed} games in a row` : "";
  const under = [v.team ? `<a href="${teamHref(v.team.abbr)}">${esc(v.team.nick)}</a>` : "No team", esc(hurt), v.next && !v.status?.out ? (v.next.href ? `<a href="${v.next.href}">${typo(v.next.text)}</a>` : typo(v.next.text)) : ""].filter(Boolean).join("<br>");
  const art = hasPoster(v.pid) ? standing(v.pid, c.jersey, 262) : "";
  const body = n ? `${three(KS.map(([k, w]) => [mean(use, k), w, lately ? `${mean(G, k)} this season` : ""]))}<p class="note">${lately ? `A game, over his last ${LATELY}.` : `A game, over ${n === 1 ? "his only game" : `${n} games`} this season.`}${away ? ` ${away}.` : ""}</p>
${gameTable(G.slice(-5).reverse(), ["Pts", "Reb", "Ast"], (g) => `${day(g.night)}. ${g.us > g.them ? "Won" : "Lost"} by ${Math.abs(g.us - g.them)}`, (g) => { const l = (g as Night).line; return [l.pts, l.reb, l.ast].map(String); })}` : `<p>He hasn’t played this season.</p>`;
  return `${top({ team: v.team?.id ?? null, title: rest.length ? [first, rest.join(" ")] : [first], name: v.name, right: n ? `${mean(use, "pts")} a game${lately ? " lately" : ""}` : "", under, art, cls: "one", href: "/" })}
${body}${v.shots ? `<h2>${esc(shotTitle(shortName(v.name), v.shots.map))}</h2>${shotChart(v.shots.map)}<p class="note">${shotSub(v.shots.through)}</p>` : ""}${saidHtml(v.said)}`;
}
export const playerHtml = (v: PlayerView): Response => page(v.name, `${nav("none")}${renderPlayer(v)}`, { css: STRIP_CSS + SHOT_CSS + POSTER_CSS + clockCss(v.team?.id ?? null), script: POSTER_JS });
export async function playerPage(env: Env, espnId: string, now = new Date()): Promise<Response> {
  const v = await playerView(env, espnId, now);
  return v ? playerHtml(v) : emptyPage("Not found", `${nav("none")}<h1>We don’t know this player</h1><p class="sub">Find him on his team’s page, or type his name in <a href="/stats">Stats</a>.</p>`);
}
