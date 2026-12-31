/**
 * The Players tab of a game that has started: both teams side by side, with a switch for the box score and for who played when.
 * His picks, Dec 29 2026: "I like side by side plus the selector for different info... I'd rather sort players by importance starters and then bench and then maybe just light mark who is in the game at that moment but not that focused", then "1. With faces".
 * THE ORDER NEVER CHANGES DURING A GAME: starters, then bench, each by the points a night a man usually adds (`worth`, src/teamrating.ts). The mark for who is in the game is a small dot on his face.
 * Points sit on a color when he is far above or far below his usual for the time played (`farAbove` / `farBelow`, src/livewhy.ts), from halftime on like every color in a game. Four or more fouls are said beside his points. Every number says what it is.
 */
import { KEY_COLORS } from "./charts";
import type { Env } from "./ingest";
import type { LiveGame, PlayerLine } from "./live";
import { playerHref } from "./links";
import { farAbove, farBelow } from "./livewhy";
import { played } from "./norms";
import { poster } from "./playerart";
import { inksOf } from "./rows";
import { worth } from "./teamrating";
import { BOX } from "./statnames";
import { esc, opens } from "./ui";

/** What the page knows about each man in a game, by ESPN id: `pid` for his picture, his points a game this season and how many games, and `w`, the points a night he adds. */
export type GameMen = Record<string, { pid: number; avg: number; gp: number; w: number; /** minutes a game */ mpg?: number }>;
export async function gameMen(env: Env, g: Pick<LiveGame, "players">, season: string): Promise<GameMen> {
  if (!env.STATS_DB || !g.players.length) return {};
  const of = (a: string, source: string, dataset: string, more = "") => `LEFT JOIN stat_latest ${a} ON ${a}.entity_id = p.player_id AND ${a}.entity_kind = 'player' AND ${a}.source = '${source}' AND ${a}.dataset = '${dataset}' AND ${a}.season = ?2${more}`;
  const r = await env.STATS_DB.prepare(`SELECT p.espn_id id, p.player_id pid, json_extract(t.vals,'$.Points') pts, json_extract(t.vals,'$.Minutes') min, json_extract(t.vals,'$.GamesPlayed') gp, json_extract(e.vals,'$.tot') epm, json_extract(d.vals,'$.dpm') dpm FROM players p
    ${of("t", "pbpstats", "totals", " AND t.phase = 'regular' AND t.split = 'player'")} ${of("e", "dunksandthrees", "epm")} ${of("d", "darko", "dpm")} WHERE p.espn_id IN (SELECT value FROM json_each(?1))`)
    .bind(JSON.stringify(g.players.map((p) => p.id)), season).all<{ id: string; pid: number; pts: number | null; min: number | null; gp: number | null; epm: number | null; dpm: number | null }>();
  return Object.fromEntries(r.results.map((p) => { const gp = p.gp ?? 0; return [String(p.id), { pid: p.pid, gp, avg: gp ? (p.pts ?? 0) / gp : 0, mpg: gp ? (p.min ?? 0) / gp : 0, w: gp ? worth(p.epm, p.dpm, (p.min ?? 0) / gp) : 0 }]; }));
}

type S = "away" | "home";
/** Starters and bench of one team, each in the order the page keeps. `start` is null when the plays can't say who started: one list then. */
export function lineup(g: LiveGame, men: GameMen, s: S): { start: PlayerLine[] | null; rest: PlayerLine[] } {
  const by = (a: PlayerLine, b: PlayerLine) => (men[b.id]?.w ?? 0) - (men[a.id]?.w ?? 0) || (men[b.id]?.avg ?? 0) - (men[a.id]?.avg ?? 0) || a.id.localeCompare(b.id);
  const all = g.players.filter((p) => p.side === s).sort(by), first = new Set(g.rot?.rows.filter((r) => r.start).map((r) => r.id)), start = all.filter((p) => first.has(p.id));
  return start.length === 5 ? { start, rest: all.filter((p) => !first.has(p.id)) } : { start: null, rest: all };
}
/** 1 far above his usual, -1 far below, 0 neither or too soon to say. A row in the reasons that calls him far above says the same here. */
export function farFrom(g: LiveGame, men: GameMen, p: PlayerLine): 1 | -1 | 0 {
  const f = played(g), m = men[p.id]; if (f < 0.5) return 0;
  if (g.why?.rows.some((r) => r.far && r.key.split(":")[1] === p.id)) return 1;
  return !m || m.gp < 5 ? 0 : farAbove(p.pts, m.avg, f) ? 1 : farBelow(p.pts, m.avg, f) ? -1 : 0;
}

export function sideBySide(g: LiveGame, men: GameMen): string {
  if (!g.players.length) return "";
  const ink = inksOf(g), live = g.state === "in", on = new Set(live ? g.rot?.rows.filter((r) => r.on).map((r) => r.id) : []), L = { away: lineup(g, men, "away"), home: lineup(g, men, "home") }, split = !!L.away.start && !!L.home.start, colors = played(g) >= 0.5;
  const man = (p: PlayerLine | undefined) => {
    if (!p) return "<span></span>"; const far = farFrom(g, men, p);
    return `<a href="${playerHref(p.id)}"><span class="fpic">${poster({ pid: men[p.id]?.pid ?? null, team: g[p.side].id }, 36, true, true)}${on.has(p.id) ? `<i style="background:${ink[p.side]}" role="img" aria-label="in the game"></i>` : ""}</span><span class="mtx"><b>${esc(p.name)}</b><span><strong${far ? ` style="background:${far > 0 ? KEY_COLORS.good : KEY_COLORS.bad}"` : ""}>${p.pts} pts</strong>${p.pf >= 4 ? `<em>${p.pf} fouls</em>` : ""}</span><small>${p.reb} reb, ${p.ast} ast</small></span></a>`;
  };
  const pair = (a: PlayerLine[], h: PlayerLine[]) => `<div class="sbs">${Array.from({ length: Math.max(a.length, h.length) }, (_, i) => man(a[i]) + man(h[i])).join("")}</div>`, all = (s: S) => [...(L[s].start ?? []), ...L[s].rest];
  const key = [on.size ? `<span><i class="on"></i>in the game</span>` : "", colors ? `<span><i style="background:${KEY_COLORS.good}"></i>far above</span><span><i style="background:${KEY_COLORS.bad}"></i>far below usual</span>` : ""].join("");
  return `${key ? `<p class="mkey">${key}</p>` : ""}${split ? `<div class="sec">Starters</div>${pair(L.away.start!, L.home.start!)}<div class="sec">Bench</div>${pair(L.away.rest, L.home.rest)}` : pair(all("away"), all("home"))}`;
}

function boxScore(g: LiveGame): string {
  return (["away", "home"] as const).map((s) => {
    const rows = g.players.filter((p) => p.side === s).sort((a, b) => b.min - a.min);
    return `<div class="lab" style="margin-top:18px">${esc(g[s].name)}</div><div class="pbx"><div class="pbn">${rows.map((p) => `<a href="${playerHref(p.id)}">${esc(p.name)}</a>`).join("")}</div><div class="pbs" tabindex="0" role="region" aria-label="${esc(g[s].name)} box score, slides sideways"><table class="full" data-cols><tr><td></td>${Object.values(BOX).map((x) => `<th scope="col">${opens("boxh", esc(x[0]), esc(x[0]), `<p>${esc(x[1])}</p>`)}</th>`).join("")}</tr>${rows.map((p) =>
      `<tr><th scope="row"><span>${esc(p.name)}</span></th><td>${p.min}</td><td class="b">${p.pts}</td><td>${p.reb}</td><td>${p.ast}</td><td>${p.fgm}-${p.fga}</td><td>${p.tpm}-${p.tpa}</td><td>${p.to}</td><td>${p.pf}</td><td>${p.pm > 0 ? "+" : ""}${p.pm}</td></tr>`).join("")}</table></div></div>`;
  }).join("");
}

/** The switch, always in this order. Which one is open is `data-men` on #live, which no refresh touches (`tabs` in TABS_JS). `story` = who made the difference, once a finished game has been written up. */
export const VIEWS = [["men", "Players"], ["box", "Box score"], ["when", "Who played when"]] as const;
export function playersTab(g: LiveGame, men: GameMen, /** rotationChart's drawing */ when: string, story = ""): string {
  if (!g.players.length) return "";
  const parts = { men: story + sideBySide(g, men), box: boxScore(g), when: when || `<p class="none">The play-by-play doesn’t say who was on the floor yet.</p>` };
  return `<div class="sg" role="group" aria-label="What to show about the players">${VIEWS.map(([k, n], i) => `<button type="button" data-men-to="${k}" aria-pressed="${!i}"><span>${n}</span></button>`).join("")}</div>${VIEWS.map(([k]) => `<div class="mv" data-m="${k}">${parts[k]}</div>`).join("")}`;
}

export const MEN_CSS = `
#live:not([data-men]) .mv:not([data-m=men]),#live[data-men=men] .mv:not([data-m=men]),#live[data-men=box] .mv:not([data-m=box]),#live[data-men=when] .mv:not([data-m=when]){display:none}
.gt>.sg{margin-top:18px}.gt>.sg button{flex:1 1 auto}.gt>.sg button span{white-space:nowrap}.mv>.none{color:var(--mut);margin:24px 0}.mv .rot{margin-top:18px}.mv .rot .rh{display:none}
.mkey{display:flex;flex-wrap:wrap;gap:0 14px;margin:16px 0 0;font-size:14px;line-height:20px;color:var(--mut)}.mkey span{white-space:nowrap}.mkey i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px}.mkey .on{width:8px;height:8px;border-radius:50%;background:var(--fg);vertical-align:1px}.mkey+.sec{margin-top:18px}.mv .sec{margin-bottom:0;font-size:18px}
.sbs{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:16px}.sbs>a{display:flex;align-items:center;gap:9px;min-height:82px;box-sizing:border-box;border-top:1px solid var(--line);color:var(--fg);text-decoration:none}.sbs>:nth-child(-n+2){border-top:0}.sbs>a:active{opacity:.55}
.fpic{position:relative;flex:none;width:36px;height:36px}.fpic svg{display:block}.fpic i{position:absolute;right:-2px;bottom:-2px;width:10px;height:10px;border-radius:50%;box-shadow:0 0 0 2px #fff}
.mtx{min-width:0}.mtx b{display:block;font-size:16px;font-weight:600;line-height:20px;letter-spacing:-.01em;overflow-wrap:break-word}.mtx>span{display:flex;align-items:center;gap:8px;min-height:24px;white-space:nowrap}.mtx strong{font-size:16px;font-weight:700;line-height:22px;border-radius:6px;padding:0 6px;margin:0 -6px}.mtx em{font-style:normal;font-size:14px}.mtx small{display:block;font-size:14px;line-height:18px;color:var(--mut);white-space:nowrap}
@media(max-width:350px){.sbs{column-gap:12px}.sbs>a{gap:8px;padding:8px 0}.sbs .fpic,.sbs .fpic svg{width:30px;height:30px}.mtx b{font-size:14px}.mtx>span{gap:0 8px;flex-wrap:wrap}.gt>.sg button span{padding:7px 6px}.mkey{gap:0 10px}}`;

/** Inside POLL's block, after TABS_JS. The page never moves on a tap: what changes is under the switch. */
export const MEN_JS = `el.addEventListener("click",e=>{const b=e.target.closest("[data-men-to]");if(!b)return;el.dataset.men=b.dataset.menTo;tabs()});`;
