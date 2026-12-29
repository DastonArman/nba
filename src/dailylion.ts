/**
 * The Daily Lion: the name of the morning's brief and the poster it opens with (his picks on Dec 29 2026, "The Daily Lion" and "2 Poster", after "The brief seems really deprioritized when to me
 * it's a core component I want to read. Maybe we need to brand it better since I think regular ppl would be VERY confused"). News opens with it and its own page wears the same one.
 * The block is the color of the team the idea is about, with the player it is about standing in it. Rules pick him, never a model; `coverTick` saves the pick in the brief as `cover`,
 * so a page works nothing out and an old one keeps the team he played for then. A man who isn't drawn yet leaves the color and the words; nobody else stands in for him.
 */
import { topColor } from "./app";
import type { Brief } from "./brief";
import { lastName, plainName, resolve } from "./briefdata";
import type { Env } from "./ingest";
import { hasPoster, heroColors, standing } from "./playerart";
import { todaysStars, type Stars } from "./stars";
import { back, esc } from "./ui";

/** Every page and link says this, never "the brief": that word is for the code. */
export const DAILY = "The Daily Lion";
export interface Cover { /** player_id */ pid: number | null; /** ESPN's team id */ team: string | null }
export interface Rosters { teams: { espn: string; nick: string }[]; players: { id: number; name: string; team: string | null }[] }

/** `subject` is what the writer was given, always one team or one player. For a team: the drawn player the brief names most, the first one named when tied, and its best drawn star when it names none. */
export function coverOf(subject: string, b: Pick<Brief, "headline" | "call" | "rows">, r: Rosters, stars: Stars["teams"] = {}): Cover {
  const who = resolve(r as never, subject) as unknown as { teams: Rosters["teams"]; players: Rosters["players"] }, him = who.players[0], team = who.teams[0]?.espn;
  if (him) return { pid: him.id, team: him.team };
  if (!team) return { pid: null, team: null };
  const said = ` ${plainName([b.headline, b.call, ...b.rows.flatMap((x) => [x.bold, x.rest])].join(" ")).replace(/'s?(?= |$)/g, "")} `;
  const named = r.players.filter((p) => p.team === team && hasPoster(p.id)).map((p) => { const n = ` ${lastName(p.name)} `; return { id: p.id, n: said.split(n).length - 1, at: said.indexOf(n) }; }).filter((p) => p.n).sort((x, y) => y.n - x.n || x.at - y.at);
  return { pid: named[0]?.id ?? stars[team]?.find((s) => hasPoster(s.pid))?.pid ?? null, team };
}
/** Gives each saved brief its poster, once. Reads one row when there is nothing to do. */
export async function coverTick(env: Env): Promise<number> {
  if (!env.STATS_DB) return 0;
  const todo = (await env.DB.prepare("SELECT day, brief, json_extract(plan, '$.lead.subject') subject FROM briefs WHERE status = 'ok' AND json_extract(brief, '$.cover') IS NULL ORDER BY day DESC LIMIT 10").all<{ day: string; brief: string; subject: string | null }>()).results;
  if (!todo.length) return 0;
  const [t, p, s] = await Promise.all([env.STATS_DB.prepare("SELECT espn_id espn, name FROM teams").all<{ espn: string; name: string }>(), env.STATS_DB.prepare("SELECT player_id id, name, team_espn_id team FROM players WHERE active = 1").all<Rosters["players"][0]>(), todaysStars(env)]);
  const r = { teams: t.results.map((x) => ({ espn: x.espn, nick: x.name.match(/Trail Blazers$|\S+$/)![0] })), players: p.results };
  for (const x of todo) await env.DB.prepare("UPDATE briefs SET brief = json_set(brief, '$.cover', json(?)) WHERE day = ?").bind(JSON.stringify(coverOf(x.subject ?? "", JSON.parse(x.brief), r, s?.teams)), x.day).run();
  return todo.length;
}

/** The block on top. `day` and `headline` are HTML already. `from` puts a back arrow in it, for the page that isn't under a tab. */
export function lionPoster(c: Cover | undefined, day: string, headline: string, from = ""): string {
  const k = heroColors(c?.team), him = standing(c?.pid, k.jersey, 210);
  return `<header class="dl${him ? "" : " none"}" style="background:${k.back};color:${k.ink}">${from ? back(from, "News") : ""}<p><b>${esc(DAILY)}</b><span>${day}</span></p><h1>${headline.replace(/\.$/, "")}</h1>${him}</header>`;
}
/** He stands under the words, never behind them: at 320 px a long headline would run over his face. */
const CSS = `.dl{margin:calc(-16px - env(safe-area-inset-top)) -18px 16px;padding:calc(20px + env(safe-area-inset-top)) 18px 0;overflow:hidden}.dl.none{padding-bottom:24px}.dl p{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:16px;margin:0 0 12px}.dl p b{font-size:22px;font-weight:800;letter-spacing:-.03em;white-space:nowrap}.dl p span{white-space:nowrap}.dl h1{font-size:28px;line-height:1.12;letter-spacing:-.025em;margin:0;text-wrap:balance}.dl .st{display:block;margin:6px -14px 0 auto}.dl .back{color:inherit}@media(min-width:677px){.dl{border-radius:0 0 24px 24px}}`;
/** What a page with the poster needs. The color runs up behind the phone's clock, as on a player's page. */
export const lionCss = (c: Cover | undefined) => CSS + topColor(heroColors(c?.team).back);
