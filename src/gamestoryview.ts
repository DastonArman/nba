/** How a written explanation looks on a finished game's page, and the list of a night's results. The numbers come from the saved report; the words from gamestory.ts. */
import type { Env } from "./ingest";
import { esc } from "./ui";
import { findReports, type GameReport } from "./gamereport";
import { COUNTS_LUCK, last, readStory, storyMode, type GameStory, type StoryPlayer } from "./gamestory";
import type { LiveGame } from "./live";
import { luckVerdict, type HA } from "./livewhy";

const typo = (s: string) => esc(s).replace(/&#39;/g, "’").replace(/(^|[\s(])&quot;/g, "$1“").replace(/&quot;/g, "”");
const dot = (s: string) => (/[.?!]["”]?$/.test(s) ? s : `${s}.`);
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
/** ESPN's logo by its abbreviation; the name beside it always says the same thing, so the picture is decoration. */
export const logo = (abbr: string, px = 32) => `<img class="lg" src="https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/500/${esc(abbr.toLowerCase())}.png&amp;w=${px * 3}&amp;h=${px * 3}" width="${px}" height="${px}" alt="" loading="lazy">`;
export const winner = (g: Pick<LiveGame, "home" | "away">): HA => (g.home.score > g.away.score ? "home" : "away");

export const storyReasons = (s: GameStory) => `<div class="sec">How it was won</div><div class="st"><ol>${s.reasons.map((x) => `<li><b>${typo(dot(x.head))}</b> ${typo(x.text)}</li>`).join("")}</ol></div>`;
const UNIT: Record<string, [string, string]> = { pts: ["point", "points"], reb: ["rebound", "rebounds"], ast: ["assist", "assists"], TO: ["turnover", "turnovers"], "3s": ["threes", "threes"], FT: ["free throws", "free throws"], "": ["shots", "shots"] };
/** A player's big number with what it counts in plain words, so nobody has to know the shorthand. Read from the saved short form ("+10", "2 of 13", "6 TO"), so stories already written say it too. */
export function plainKey(p: StoryPlayer, g: Pick<LiveGame, "home" | "away">, name: string): { big: string; unit: string; line: string } {
  const us = g[p.side].short, them = g[p.side === "home" ? "away" : "home"].short, pm = /^[+-]?\d+$/.test(p.key) ? Number(p.key) : null;
  if (pm !== null) return { big: `${name.length + us.length > 26 ? g[p.side].abbr : us} ${p.key.replace("-", "\u2212")}`, unit: "", line: pm > 0 ? `Outscored the ${them} by ${pm} while ${last(name)} played.` : pm < 0 ? `The ${them} outscored them by ${-pm} while ${last(name)} played.` : `The score was even while ${last(name)} played.` };
  const [, n, u] = /^(\d+(?: of \d+)?)\s*(.*)$/.exec(p.key) ?? [], w = UNIT[u ?? "?"]; return w ? { big: n, unit: w[n === "1" ? 0 : 1], line: "" } : { big: p.key, unit: "", line: "" };
}
export function storyPlayers(s: GameStory, g: LiveGame): string {
  const name = new Map(g.players.map((p) => [p.id, p.full])), w = winner(g);
  const box = (l: StoryPlayer[], up: boolean) => (l.length ? `<div class="hb ${up ? "up" : "dn"}"><p><i aria-hidden="true">${up ? "▲" : "▼"}</i>${up ? "Helped" : "Hurt"}</p><ul>${l.map((p) => { const n = name.get(p.id) ?? "", k = plainKey(p, g, n), d = [k.line, p.detail].filter(Boolean).join(" "); return `<li><b>${typo(n)}</b><strong>${typo(k.big)}${k.unit ? ` <small>${k.unit}</small>` : ""}</strong>${d ? `<span>${typo(d)}</span>` : ""}</li>`; }).join("")}</ul></div>` : "");
  const team = (t: HA) => { const l = s.players.filter((p) => p.side === t && name.has(p.id)); return l.length ? `<div><h3>${logo(g[t].abbr, 36)}${typo(g[t].name)}</h3>${box(l.filter((p) => p.effect === "helped"), true)}${box(l.filter((p) => p.effect === "hurt"), false)}</div>` : ""; };
  return s.players.length ? `<div class="sec">Who made the difference</div><div class="two">${team(w)}${team(w === "home" ? "away" : "home")}</div>` : "";
}
/** Shooting luck comes from the numbers, never the writer: one shooting luck-adjusted score. Older stories that counted expected makes lose that line here. */
export function storyLast(s: GameStory, g: LiveGame): string {
  const l = [...(g.luck ? [{ head: "Shooting luck", text: luckVerdict(g.luck, { home: g.home.score, away: g.away.score }, { home: g.home.short, away: g.away.short }) }] : []), ...s.last.filter((x) => !COUNTS_LUCK.test(x.text) && !(g.luck && x.head === "Mostly luck" && /\b(?:threes?|3s|free throws?|line)\b/i.test(x.text)))];
  return l.length ? `<div class="sec">One night, or something real?</div><div class="st"><ul>${l.map((x) => `<li><b>${typo(x.head)}:</b> ${typo(x.text)}</li>`).join("")}</ul></div>` : "";
}
export const storySources = (s: GameStory) => (s.sources.length ? `<details class="more"><summary>Sources</summary><div class="inner"><ul class="so">${s.sources.map((x) => `<li>${x.url ? `<a href="${esc(x.url)}" rel="noopener">${typo(x.name)}</a>` : typo(x.name)}, ${day(x.date)}</li>`).join("")}<li>Box score and plays: ESPN. Season numbers: PBPStats.</li></ul></div></details>` : "");

/** A night's finals, each with its one-line answer. `peek` shows explanations that are not live yet. */
export async function nightResults(env: Env, night: string, peek = false): Promise<string> {
  const l = (await findReports(env, { night, limit: 16 }).catch(() => [] as GameReport[])).sort((a, b) => (a.start < b.start ? -1 : 1)); if (!l.length) return "";
  const said = await Promise.all(l.map((r) => readStory(env, r.id, peek)));
  return `<div class="nr">${l.map((r, i) => { const w = winner(r), o = w === "home" ? "away" : "home", v = said[i]?.verdict ?? r.why?.verdict ?? "";
    return `<a href="/game/${esc(r.id)}${peek ? "?story=1" : ""}"><span class="rs">${logo(r[w].abbr, 26)}<b>${typo(r[w].short)} ${r[w].score}</b>${logo(r[o].abbr, 26)}<span>${typo(r[o].short)} ${r[o].score}${r.period > 4 ? " (OT)" : ""}</span></span>${v ? `<span class="rv">${typo(v)}</span>` : ""}</a>`; }).join("")}</div>`;
}
const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
/** Under tonight's games: the last finished night, and the way to earlier ones. Nothing until the explanations are live. */
export async function lastNight(env: Env, before: string, peek = false): Promise<string> {
  const m = await storyMode(env); if (m === "off" || (m === "preview" && !peek)) return "";
  const nights = (await env.DB.prepare("SELECT DISTINCT night FROM game_reports WHERE status = 'ok' AND night < ? ORDER BY night DESC LIMIT 8").bind(before).all<{ night: string }>().catch(() => ({ results: [] as { night: string }[] }))).results.map((x) => x.night); if (!nights.length) return "";
  const q = peek ? "?story=1" : "";
  return `<div class="bh" style="margin-top:28px">Last results · ${longDay(nights[0])}</div>${await nightResults(env, nights[0], peek)}${nights.length > 1 ? `<p class="en">Earlier: ${nights.slice(1).map((n) => `<a href="/games/${n}${q}">${day(n)}</a>`).join(" ")}</p>` : ""}`;
}
export const nightTitle = longDay;

export const STORY_CSS = `
.st{background:var(--card);border:1px solid var(--line);border-top:3px solid var(--acc);padding:4px 14px 4px 12px}.st ol,.st ul{margin:0;padding:0 0 0 20px}.st li{padding:9px 0 9px 2px;font-size:15px;line-height:1.45}.st li+li{border-top:1px solid var(--line)}.st li::marker{color:var(--mut);font-weight:700}
.st ul{list-style:none;padding:0}.shc{font-size:13px;color:var(--mut);margin:-6px 0 0}
.two{display:grid;grid-template-columns:1fr 1fr;gap:18px 20px}.two h3{display:flex;align-items:center;gap:9px;font:700 17px/1.2 Georgia,"Times New Roman",serif;margin:4px 0 0}.lg{flex:none;object-fit:contain}
.hb{margin-top:8px;border:1px solid var(--line);background:var(--card)}.hb p{margin:0;color:#fff;font-weight:700;font-size:13px;padding:4px 10px;background:var(--acc)}.hb p i{font-style:normal;font-size:11px;margin-right:6px}.dn p{background:#a02c1c}.dn strong{color:#a02c1c}
.hb ul{list-style:none;margin:0;padding:0 10px}.hb li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 10px;align-items:baseline;padding:7px 0;font-size:15px}.hb li+li{border-top:1px solid var(--line)}.hb strong{font-size:17px;white-space:nowrap;font-variant-numeric:tabular-nums}.hb small{font-size:12.5px;font-weight:600}.hb li span{grid-column:1/3;font-size:13.5px;line-height:1.35;color:var(--mut)}
.so{margin:0;padding-left:18px;font-size:13.5px}.so li{margin:4px 0}
.nr{border-top:3px solid var(--acc)}.nr a{display:block;background:var(--card);border:1px solid var(--line);border-top:0;padding:11px 12px;color:var(--fg);text-decoration:none}.rs{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font-size:16px}.rs b+.lg{margin-left:8px}.rs span{color:var(--mut)}.rv{display:block;margin-top:5px;font-size:14.5px;line-height:1.4}
.en{font-size:14px;color:var(--mut)}.en a{display:inline-block;padding:10px 6px}
@media(max-width:520px){.two{grid-template-columns:1fr}}`;
