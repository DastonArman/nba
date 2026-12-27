/** How a written explanation looks on a finished game's page, and the list of a night's results. The numbers come from the saved report; the words from gamestory.ts. */
import { inShort, writtenOut } from "./shortnames";
import type { Env } from "./ingest";
import { esc, teamDot } from "./ui";
import { inksOf, resultRow } from "./rows";
import { findReports, type GameReport } from "./gamereport";
import { COUNTS_LUCK, readStory, storyMode, type GameStory, type StoryPlayer } from "./gamestory";
import type { LiveGame } from "./live";
import { luckVerdict, type HA } from "./livewhy";

const typo = (s: string) => esc(s).replace(/&#39;/g, "’").replace(/(^|[\s(])&quot;/g, "$1“").replace(/&quot;/g, "”");
const dot = (s: string) => (/[.?!]["”]?$/.test(s) ? s : `${s}.`);
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const winner = (g: Pick<LiveGame, "home" | "away">): HA => (g.home.score > g.away.score ? "home" : "away");

/** The saved story with every player called what the rest of the page calls him. The saved words stay as they were checked. */
export function storyNames(s: GameStory, g: Pick<LiveGame, "players">): GameStory {
  const words = [s.verdict, ...[...s.reasons, ...s.last].flatMap((x) => [x.head, x.text]), ...s.players.map((p) => p.detail)], all = [...g.players.map((p) => p.full), ...words.flatMap(writtenOut)], say = (t: string) => inShort(t, all), both = <T extends { head: string; text: string }>(x: T): T => ({ ...x, head: say(x.head), text: say(x.text) });
  return { ...s, verdict: say(s.verdict), reasons: s.reasons.map(both), last: s.last.map(both), players: s.players.map((p) => ({ ...p, detail: say(p.detail) })), shade: s.shade && { ...s.shade, caption: say(s.shade.caption) } };
}
export const storyReasons = (s: GameStory) => `<div class="sec">How it was won</div><div class="st"><ol>${s.reasons.map((x) => `<li><b>${typo(dot(x.head))}</b> ${typo(x.text)}</li>`).join("")}</ol></div>`;
const UNIT: Record<string, [string, string]> = { pts: ["point", "points"], reb: ["rebound", "rebounds"], ast: ["assist", "assists"], TO: ["turnover", "turnovers"], "3s": ["threes", "threes"], FT: ["free throws", "free throws"], "": ["shots", "shots"] };
/** A player's big number with what it counts in plain words, so nobody has to know the shorthand. Read from the saved short form ("+10", "2 of 13", "6 TO"), so stories already written say it too. */
export function plainKey(p: StoryPlayer, g: Pick<LiveGame, "home" | "away">, name: string): { big: string; unit: string; line: string } {
  const us = g[p.side].short, them = g[p.side === "home" ? "away" : "home"].short, pm = /^[+-]?\d+$/.test(p.key) ? Number(p.key) : null;
  if (pm !== null) return { big: `${name.length + us.length > 26 ? g[p.side].abbr : us} ${p.key.replace("-", "\u2212")}`, unit: "", line: pm > 0 ? `Outscored the ${them} by ${pm} while ${name} played.` : pm < 0 ? `The ${them} outscored them by ${-pm} while ${name} played.` : `The score was even while ${name} played.` };
  const [, n, u] = /^(\d+(?: of \d+)?)\s*(.*)$/.exec(p.key) ?? [], w = UNIT[u ?? "?"]; return w ? { big: n, unit: w[n === "1" ? 0 : 1], line: "" } : { big: p.key, unit: "", line: "" };
}
export function storyPlayers(s: GameStory, g: LiveGame): string {
  const name = new Map(g.players.map((p) => [p.id, p.name])), w = winner(g), ink = inksOf(g);
  const box = (l: StoryPlayer[], up: boolean) => (l.length ? `<div class="hb ${up ? "up" : "dn"}"><p>${up ? "Helped" : "Hurt"}</p><ul>${l.map((p) => { const n = name.get(p.id) ?? "", k = plainKey(p, g, n), d = [k.line, p.detail].filter(Boolean).join(" "); return `<li><b>${typo(n)}</b><strong>${typo(k.big)}${k.unit ? ` <small>${k.unit}</small>` : ""}</strong>${d ? `<span>${typo(d)}</span>` : ""}</li>`; }).join("")}</ul></div>` : "");
  const team = (t: HA) => { const l = s.players.filter((p) => p.side === t && name.has(p.id)); return l.length ? `<div><h3>${teamDot(ink[t])}${typo(g[t].name)}</h3>${box(l.filter((p) => p.effect === "helped"), true)}${box(l.filter((p) => p.effect === "hurt"), false)}</div>` : ""; };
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
  return l.map((r, i) => resultRow(r, `/game/${esc(r.id)}${peek ? "?story=1" : ""}`, typo((said[i] && inShort(said[i]!.verdict, r.players.map((p) => p.full))) ?? r.why?.verdict ?? ""), r.period > 4 ? "Overtime." : "")).join("");
}
const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
/** Under tonight's games: the last finished night, and the way to earlier ones. Nothing until the explanations are live. */
export async function lastNight(env: Env, before: string, peek = false): Promise<string> {
  const m = await storyMode(env); if (m === "off" || (m === "preview" && !peek)) return "";
  const nights = (await env.DB.prepare("SELECT DISTINCT night FROM game_reports WHERE status = 'ok' AND night < ? ORDER BY night DESC LIMIT 8").bind(before).all<{ night: string }>().catch(() => ({ results: [] as { night: string }[] }))).results.map((x) => x.night); if (!nights.length) return "";
  const q = peek ? "?story=1" : "";
  return `<h2 class="gh">${longDay(nights[0])}</h2>${await nightResults(env, nights[0], peek)}${nights.length > 1 ? `<p class="en">Earlier: ${nights.slice(1).map((n) => `<a href="/games/${n}${q}">${day(n)}</a>`).join("")}</p>` : ""}`;
}
export const nightTitle = longDay;

export const STORY_CSS = `
.st ol,.st ul{margin:0;padding:0;list-style:none}.st li{padding:0 0 15px;font-size:17px;line-height:1.48;color:#262f3e}.st li b{color:var(--fg);font-weight:700}.shc{font-size:15px;color:var(--mut);margin:6px 0 0}
.two{display:grid;gap:22px}.two h3{display:flex;align-items:center;gap:9px;margin:4px 0 0;font-size:17px}
.hb p{margin:12px 0 0;color:var(--mut);font-size:14px}.hb ul{list-style:none;margin:0;padding:0}.hb li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 12px;align-items:baseline;padding:8px 0}.hb li+li{border-top:1px solid var(--line)}.hb b{font-weight:600}.hb strong{font-size:22px;letter-spacing:-.03em;line-height:1.2;white-space:nowrap}.hb small{font-size:15px;font-weight:500;letter-spacing:0}.hb li span{grid-column:1/3;font-size:15px;line-height:1.38;color:var(--body)}
.so{margin:0;padding-left:18px;font-size:15px}.so li{margin:6px 0}
.en{color:var(--mut);margin:14px 0 0}.en a{display:inline-block;padding:11px 8px;color:var(--fg)}
@media(min-width:560px){.two{grid-template-columns:1fr 1fr;gap:18px 32px}}`;
