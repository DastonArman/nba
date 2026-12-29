/** How a written explanation looks on a finished game's page, and the list of a night's results. The numbers come from the saved report; the words from gamestory.ts. */
import { lionHead } from "./lion";
import { inShort, writtenOut } from "./shortnames";
import type { Env } from "./ingest";
import { esc, opens, teamDot } from "./ui";
import { bothTeams, marks } from "./gamelist";
import { starsThen } from "./stars";
import { tapsOn } from "./taps";
import { inksOf, rowLine } from "./rows";
import { findReports, type GameReport } from "./gamereport";
import { COUNTS_LUCK, readStory, storyMode, type GameStory, type StoryPlayer } from "./gamestory";
import type { LiveGame } from "./live";
import { outlooks, type Outlook } from "./picks";
import { bestOf } from "./bestfive";
import { bySurprise, firstSentence, surpriseWords } from "./surprise";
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
/** Each reason is its headline; a tap opens the rest (his pick, Dec 29 2026). */
export const reasonRows = (s: GameStory) => s.reasons.map((x) => opens("hr", `<b>${typo(dot(x.head))}</b>`, typo(dot(x.head)), `<p>${typo(x.text)}</p>`)).join("");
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

/** A night's finals, biggest surprise first (src/surprise.ts), then a quiet list of the games that went about as expected. A night from before margins were saved is a plain list in time order. `head` is the heading, so the order can be named beside it. `peek` shows explanations that are not live yet. */
/** `who` = the person signed in, who sees what each of them marked. Nobody signed in: no marks, no names. */
export async function nightResults(env: Env, night: string, peek = false, head = "", who: string | null = null, /** under tonight's games: its own title, and Lion stays with tonight */ home = false): Promise<string> {
  const l = await findReports(env, { night, limit: 16 }).catch(() => [] as GameReport[]); if (!l.length) return "";
  const [said, saved, taps, best, then] = await Promise.all([Promise.all(l.map(async (r) => [r.id, await readStory(env, r.id, peek)] as const)).then((x) => new Map(x)), outlooks(env.DB, l.map((r) => r.id)).catch((e) => { console.warn("expected margins for a night:", e); return new Map<string, Outlook>(); }),
    who ? tapsOn(env, l.map((r) => r.id)).catch((e) => { console.warn("marks for a night:", e); return new Map() as Awaited<ReturnType<typeof tapsOn>>; }) : new Map() as Awaited<ReturnType<typeof tapsOn>>, bestOf(env, night, l).catch((e) => { console.warn("best performances of a night:", e); return ""; }), starsThen(env, night).catch((e) => { console.warn("stars of a night:", e); return () => []; })]);
  const { big, quiet, rest } = bySurprise(l, new Map([...saved].map(([id, o]) => [id, o.margin]))), ranked = rest.length < l.length, mark = (r: GameReport) => marks(taps.get(r.id)), any = l.some(mark), out = l.some((r) => [...then(r, "home"), ...then(r, "away")].some((m) => m.playing === "out"));
  const href = (r: GameReport) => `/game/${esc(r.id)}${peek ? "?story=1" : ""}`, why = (r: GameReport) => { const st = said.get(r.id); return (st && inShort(st.verdict, r.players.map((p) => p.full))) ?? r.why?.verdict ?? ""; }, ot = (r: GameReport) => (r.period > 4 ? "Overtime." : "");
  // stars beside the score, as in tonight's list, so a game looks the same all night and the next day
  const duo = (g: GameReport) => bothTeams(g, (t) => then(g, t)), last = (g: GameReport) => { const x = `${ot(g) ? "<b>Overtime.</b> " : ""}${typo(firstSentence(why(g)))}`; return x && `<span class="y">${x}</span>`; };
  const top = big.map(({ g, s }) => `<a class="nr1" href="${href(g)}"><span class="sv1"><b>${s.tag}</b><span>${esc(surpriseWords(s, g))}</span>${mark(g)}</span>${duo(g)}${rowLine(g, 58)}${last(g)}</a>`).join("");
  const low = quiet.map(({ g }) => `<a class="nr1 qr" href="${href(g)}">${duo(g)}${ot(g) ? `<span class="y">Overtime</span>` : ""}${mark(g)}</a>`).join("");
  const plain = rest.map((r) => `<a class="nr1" href="${href(r)}">${duo(r)}${rowLine(r, 58)}${last(r)}${mark(r)}</a>`).join("");
  const over = (t: string, pose: "sniff" | "nap") => (home ? `<h2 class="gh">${t}</h2>` : lionHead(t, pose));
  const open = `<div class="hd">${head}</div>${top ? over("Unexpected", "sniff") : ""}`;
  return `${open}${top}${top ? best : ""}${low ? over("Went as expected", "nap") + low : ""}${ranked && plain ? `<h2 class="gh qh">No estimate for these</h2>` : ""}${plain}${top ? "" : best}${ranked || out ? `<p class="src">${[ranked && "Expected means our own estimate before the game. An upset is when the team we expected to win lost.", out && "Crossed out: didn’t play.", ranked && any && "Orange ball: wanted to watch."].filter(Boolean).join(" ")}</p>` : ""}`;
}
const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
/** Under tonight's games until the first tip: the last finished night, and the way to earlier ones. Nothing until the explanations are live. */
export async function lastNight(env: Env, before: string, peek = false, who: string | null = null): Promise<string> {
  const m = await storyMode(env); if (m === "off" || (m === "preview" && !peek)) return "";
  const nights = (await env.DB.prepare("SELECT DISTINCT night FROM game_reports WHERE status = 'ok' AND night < ? ORDER BY night DESC LIMIT 8").bind(before).all<{ night: string }>().catch(() => ({ results: [] as { night: string }[] }))).results.map((x) => x.night); if (!nights.length) return "";
  const q = peek ? "?story=1" : "", was = new Date(Date.parse(`${before}T12:00:00Z`) - 86400_000).toISOString().slice(0, 10); // the last finished night can be days ago
  return `${await nightResults(env, nights[0], peek, `<h2 class="lnh">${nights[0] === was ? "Last night" : longDay(nights[0])}</h2>`, who, true)}${nights.length > 1 ? `<p class="en">Earlier: ${nights.slice(1).map((n) => `<a href="/games/${n}${q}">${day(n)}</a>`).join("")}</p>` : ""}`;
}
export const nightTitle = longDay;

export const STORY_CSS = `
.hd{display:flex;justify-content:space-between;align-items:center;gap:12px}.hd h1{margin:0}.hd span{color:var(--mut);font-size:14px;white-space:nowrap}.hd+.nr1,.lh+.nr1,.gh+.nr1{border-top:0}
.nr1{display:block;position:relative;padding:14px 0;border-top:1px solid var(--line);text-decoration:none}.nr1:active{opacity:.55}.nr1 .gl{margin-top:9px}.nr1 .gl svg{border-radius:7px}.nr1 .y{display:block;margin-top:9px;font-size:15px;line-height:1.38;color:var(--body)}.nr1 .y b{color:var(--fg);font-weight:600}.nr1 .sv1{margin-bottom:9px}
.sv1{display:grid;gap:1px;position:relative}.sv1>.mks{position:absolute;right:0;top:-2px}.sv1:has(.mks){padding-right:44px;min-height:52px;align-content:start}.sv1 b{font-size:20px;font-weight:700;letter-spacing:-.02em;line-height:1.2}.sv1 span{font-size:16px;color:var(--body)}
.qh{margin-top:22px;color:var(--mut)}.nr1>.mks{position:absolute;right:0;top:9px}.nr1:has(>.mks) .pt{padding-right:52px}.nr1:has(>.mks){min-height:50px}.qr{padding:11px 0}.qr .y{margin-top:4px}
.st ol,.st ul{margin:0;padding:0;list-style:none}.st li{padding:0 0 15px;font-size:17px;line-height:1.48;color:#262f3e}.st li b{color:var(--fg);font-weight:700}.shc{font-size:15px;color:var(--mut);margin:6px 0 0}
.two{display:grid;gap:22px}.two h3{display:flex;align-items:center;gap:9px;margin:4px 0 0;font-size:17px}
.hb p{margin:12px 0 0;color:var(--mut);font-size:14px}.hb ul{list-style:none;margin:0;padding:0}.hb li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 12px;align-items:baseline;padding:8px 0}.hb li+li{border-top:1px solid var(--line)}.hb b{font-weight:600}.hb strong{font-size:22px;letter-spacing:-.03em;line-height:1.2;white-space:nowrap}.hb small{font-size:15px;font-weight:500;letter-spacing:0}.hb li span{grid-column:1/3;font-size:15px;line-height:1.38;color:var(--body)}
.so{margin:0;padding-left:18px;font-size:15px}.so li{margin:6px 0}
.en{color:var(--mut);margin:14px 0 0}.en a{display:inline-block;padding:11px 8px;color:var(--fg)}
@media(min-width:560px){.two{grid-template-columns:1fr 1fr;gap:18px 32px}}`;
