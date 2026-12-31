/** How a written explanation looks on a finished game's page, and the list of a night's results. The numbers come from the saved report; the words from gamestory.ts. */
import { lionHead } from "./lion";
import { heroHead } from "./hometop";
import { nightStories, scoreGrid } from "./nightstories";
import { inShort, plainName, shortName, writtenOut } from "./shortnames";
import type { Env } from "./ingest";
import { esc, opens, teamDot } from "./ui";
import { bothTeams, marks } from "./gamelist";
import { starsThen } from "./stars";
import { tapsOn } from "./taps";
import { ownerOf } from "./house";
import { inksOf, nick, rowLine } from "./rows";
import { findReports, type GameReport } from "./gamereport";
import { COUNTS_LUCK, readStory, storyMode, type GameStory, type StoryPlayer } from "./gamestory";
import type { LiveGame } from "./live";
import { outlooks, type Outlook } from "./picks";
import { bestOf, nth } from "./bestfive";
import { bySurprise, firstSentence, surpriseWords } from "./surprise";
import { luckVerdict, type HA } from "./livewhy";
import { placeMark } from "./charts";
import type { GameMen } from "./gamemen";
import { numberOf } from "./gamereasons";
import { goFace, pageButtons } from "./nametap";
import type { Norms } from "./norms";
import { duo, hasPoster, poster } from "./playerart";

const typo = (s: string) => esc(s).replace(/&#39;/g, "’").replace(/(^|[\s(])&quot;/g, "$1“").replace(/&quot;/g, "”");
const dot = (s: string) => (/[.?!]["”]?$/.test(s) ? s : `${s}.`);
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const winner = (g: Pick<LiveGame, "home" | "away">): HA => (g.home.score > g.away.score ? "home" : "away");

/** "ranks 8 of 30" reads like made shots: in a sentence about rank it is 8th of 30. */
export const rankWords = (t: string) => t.split(/(?<=[.!?])(?=\s)/).map((s) => (/\brank/i.test(s) ? s.replace(/\b(\d+) of 30\b/g, (_, n: string) => `${nth(+n)} of 30`) : s)).join("");
/** The saved story with every player called what the rest of the page calls him. The saved words stay as they were checked. */
export function storyNames(s: GameStory, g: Pick<LiveGame, "players">): GameStory {
  const words = [s.verdict, ...[...s.reasons, ...s.last].flatMap((x) => [x.head, x.line ?? "", x.text]), ...s.players.map((p) => p.detail)], all = [...g.players.map((p) => p.full), ...words.flatMap(writtenOut)], say = (t: string) => inShort(rankWords(t), all), both = <T extends { head: string; text: string }>(x: T): T => ({ ...x, head: say(x.head), text: say(x.text), ...("line" in x ? { line: say(String(x.line ?? "")) } : {}) });
  return { ...s, verdict: say(s.verdict), reasons: s.reasons.map(both), last: s.last.map(both), players: s.players.map((p) => ({ ...p, detail: say(p.detail) })), shade: s.shade && { ...s.shade, caption: say(s.shade.caption) } };
}
/** One man's number needs that man in the head: "Brown and Maxey kept pace" beside "36 points" is nobody's 36, and "Kings starters struggled" beside "in his 30 min" doesn't say whose (Dec 31 2026). `all` = everyone in the game: the picture may hold only one of the two. */
export function ownsNumber(x: { head: string; unit?: string }, all: { full: string }[]): boolean {
  if (!/^(?:points?|assists?|rebounds?|shots|in his \d+ min)$/.test(x.unit ?? "")) return true;
  const head = ` ${x.head.replace(/['’]s?(?![\p{L}])/gu, "").replace(/[^\p{L}\d.'’-]+/gu, " ")} `; // whole words: "Love" is not in "Lovely"
  const named = all.flatMap((p) => [shortName(p.full), plainName(p.full).split(" ").pop()!]).filter((n) => head.includes(` ${n} `));
  return named.length > 0 && !named.some((a) => named.some((b) => head.includes(` ${a} and ${b} `))); // "Aldama gave Flagg room" is still about Aldama
}
/**
 * The next morning's reasons, in the very shape they had at night (`reasonList` in src/gamereasons.ts; his pick "1. Same rows as at night", Dec 30 2026): the winner's, then the other team's under its own heading
 * ("2. Everything stays", the same night). What happened and the gray line are the writer's, the number is ours, and a tap opens his explanation.
 */
export function storyRows(s: GameStory, g: LiveGame, men: GameMen, norms: Norms | null): string {
  let was = ""; const pid = (id: string) => men[id]?.pid ?? null;
  return s.reasons.map((x) => {
    const side = x.side!, h = g.why?.heads[side] ?? "", top = h && h !== was ? `<div class="sec">${esc(h)}</div>` : ""; was = h;
    const who = (x.men ?? []).flatMap((id) => g.players.find((p) => p.id === id) ?? []), team = g[who[0]?.side ?? side].id, drawn = who.map((p) => pid(p.id)).filter((q) => hasPoster(q));
    const far = !!g.why?.rows.some((r) => r.far && r.num === x.num && who.some((p) => r.key.endsWith(`:${p.id}`)));
    const row = `${drawn.length > 1 ? duo(drawn[0], drawn[1], team, goFace) : goFace(drawn[0], poster({ pid: drawn[0], team }, 48, true, true))}<span><b>${typo(x.head)}</b>${x.line ? `<small>${typo(x.line)}</small>` : ""}</span>${x.num && ownsNumber(x, g.players) ? `<strong>${numberOf({ num: x.num, norm: x.norm, of: x.of, far }, g, norms)}<small>${esc(x.unit ?? "")}</small></strong>` : ""}`;
    return `${top}${opens("hr rr", row, typo(x.head), `<p>${typo(x.text)}</p>${pageButtons(who)}`)}`;
  }).join("");
}
/** "What will carry over": the same rows, with the team's place this season, and under them the day those places are from. Shooting luck is in its box above. */
export function carryOver(s: GameStory): string {
  if (!s.last.length) return "";
  return `<div class="sec">What will carry over</div>${s.last.map((x) => opens("hr rr", `<span><b>${typo(x.head)}</b></span>${x.place ? `<strong>${placeMark(x.place)}<small>${esc(x.unit ?? "")}</small></strong>` : ""}`, typo(x.head), `<p>${typo(x.text)}</p>`)).join("")}${s.asOf && s.last.some((x) => x.place) ? `<p class="sn">Places out of 30 this season, as of ${day(s.asOf.slice(0, 10))}.</p>` : ""}`;
}
/** Each reason is its headline; a tap opens the rest (his pick, Dec 29 2026). Only for a story of version 1. */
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
export const storySources = (s: GameStory) => (s.sources.length ? opens("hr fold", "Sources", "Sources", `<ul class="so">${s.sources.map((x) => `<li>${x.url ? `<a href="${esc(x.url)}" rel="noopener">${typo(x.name)}</a>` : typo(x.name)}, ${day(x.date)}</li>`).join("")}<li>Box score and plays: ESPN. Season numbers: PBPStats.</li></ul>`) : "");

/** A night's finals, biggest surprise first (src/surprise.ts), then the rest: Close games and Other games, never "Went as expected" (Daston, Dec 31 2026, on Rockets 105, Warriors 106 under it: "that is expected in a way, sure"). A night from before margins were saved is a plain list in time order. `head` is the heading, so the order can be named beside it. `peek` shows explanations that are not live yet. */
/** `who` = the person signed in, who sees what each of them marked. Nobody signed in: no marks, no names. */
export async function nightResults(env: Env, night: string, peek = false, head = "", who: string | null = null, /** on home, opened from the line on top: "last night", "on Nov 21". Its headline is the night's biggest story, and no group repeats it */ day = ""): Promise<string> {
  const l = await findReports(env, { night, limit: 16 }).catch(() => [] as GameReport[]); if (!l.length) return "";
  const [said, saved, taps, best, then] = await Promise.all([Promise.all(l.map(async (r) => [r.id, await readStory(env, r.id, peek)] as const)).then((x) => new Map(x)), outlooks(env.DB, l.map((r) => r.id)).catch((e) => { console.warn("expected margins for a night:", e); return new Map<string, Outlook>(); }),
    who ? tapsOn(env, l.map((r) => r.id), ownerOf(who)).catch((e) => { console.warn("marks for a night:", e); return new Map() as Awaited<ReturnType<typeof tapsOn>>; }) : new Map() as Awaited<ReturnType<typeof tapsOn>>, bestOf(env, night, l).catch((e) => { console.warn("best performances of a night:", e); return ""; }), starsThen(env, night).catch((e) => { console.warn("stars of a night:", e); return () => []; })]);
  const { big, quiet, rest } = bySurprise(l, new Map([...saved].map(([id, o]) => [id, o.margin]))), ranked = rest.length < l.length, mark = (r: GameReport) => marks(taps.get(r.id));
  const href = (r: GameReport) => `/game/${esc(r.id)}${peek ? "?story=1" : ""}`, why = (r: GameReport) => { const st = said.get(r.id); return (st && inShort(st.verdict, r.players.map((p) => p.full))) ?? r.why?.verdict ?? ""; }, ot = (r: GameReport) => (r.period > 4 ? "Overtime." : "");
  // stars beside the score, as in tonight's list, so a game looks the same all night and the next day
  const duo = (g: GameReport, line = false) => bothTeams(g, (t) => then(g, t), undefined, line), last = (g: GameReport) => { const x = `${ot(g) ? "<b>Overtime.</b> " : ""}${typo(firstSentence(why(g)))}`; return x && `<span class="y">${x}</span>`; };
  const row = (g: GameReport, inside: string, cls = "") => `<div class="nr1 hasgo${cls}"><a class="rowgo" href="${href(g)}" aria-label="${esc(`${nick(g.away)} at ${nick(g.home)}`)}"></a>${inside}</div>`; // the names on it open the players (src/nametap.ts)
  const top = big.map(({ g, s }) => row(g, `<span class="sv1"><b>${s.tag}</b><span>${esc(surpriseWords(s, g))}</span>${mark(g)}</span>${duo(g, true)}${rowLine(g, 58)}${last(g)}`)).join("");
  const gap = (g: GameReport) => Math.abs(g.home.score - g.away.score), tight = (g: GameReport) => g.period > 4 || gap(g) <= CLOSE, calm = (l: { g: GameReport }[]) => l.map(({ g }) => row(g, `${duo(g)}${ot(g) ? `<span class="y">Overtime</span>` : ""}${mark(g)}`, " qr")).join(""), near = quiet.filter((x) => tight(x.g)).sort((a, b) => gap(a.g) - gap(b.g)), far = quiet.filter((x) => !tight(x.g));
  const plain = rest.map((r) => row(r, `${duo(r, true)}${rowLine(r, 58)}${last(r)}${mark(r)}`)).join("");
  const over = (t: string, pose: "sniff" | "nap") => (day ? `<h2 class="gh">${t}</h2>` : lionHead(t, pose));
  const low = `${near.length ? `<h2 class="gh cg">Close games</h2>${calm(near)}` : ""}${far.length ? (top || near.length ? over("Other games", "nap") : day ? "" : over("All games", "nap")) + calm(far) : ""}`;
  const first = day ? nightStories(l, new Map([...saved].map(([id, o]) => [id, o.margin])))[0] : undefined;
  if (day) return `${first ? heroHead(esc(first.short), "sniff") : ranked ? heroHead(`No surprises ${day}`, "nap") : heroHead(`${l.length === 1 ? "One game" : `${l.length} games`} ${day}`)}${top}${top ? best : ""}${low}${ranked && plain ? `<h2 class="gh qh">No estimate for these</h2>` : ""}${plain}${top ? "" : best}`;
  const open = `<div class="hd">${head}</div>${top ? over("Unexpected", "sniff") : ""}`;
  return `${open}${top}${top ? best : ""}${low}${ranked && plain ? `<h2 class="gh qh">No estimate for these</h2>` : ""}${plain}${top ? "" : best}`;
}
/** A game decided by this much or in overtime was close: the league's own line for clutch time. */
const CLOSE = 5;
const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
/** Under tonight's games until the first tip: the last finished night's best performances, and its scores whenever they aren't on top already (STORIES_CSS in src/nightstories.ts hides these then). The night in full, with everyone's stars, opens from the line on top (src/hometop.ts). Nothing until the explanations are live. */
export async function lastNight(env: Env, before: string, peek = false): Promise<string> {
  const m = await storyMode(env); if (m === "off" || (m === "preview" && !peek)) return "";
  const night = (await env.DB.prepare("SELECT MAX(night) night FROM game_reports WHERE status = 'ok' AND night < ?").bind(before).first<{ night: string | null }>().catch(() => null))?.night, l = night ? await findReports(env, { night, limit: 16 }).catch(() => [] as GameReport[]) : []; if (!night || !l.length) return "";
  const was = new Date(Date.parse(`${before}T12:00:00Z`) - 86400_000).toISOString().slice(0, 10); // the last finished night can be days ago
  const best = await bestOf(env, night, l).catch((e) => { console.warn("best performances of a night:", e); return ""; }), title = `<h2 class="lnh">${night === was ? "Last night" : longDay(night)}</h2>`;
  return best ? `${title}<div class="mgs">${scoreGrid(l)}</div>${best}` : `<div class="mgs">${title}${scoreGrid(l)}</div>`;
}
export const nightTitle = longDay;

export const STORY_CSS = `.sn{margin:8px 0 0;font-size:14px;color:var(--mut)}.rr strong>.pl{display:table;box-sizing:border-box;min-width:46px;margin:0 0 3px auto;border-radius:7px;padding:5px 7px;font-size:16px;font-weight:700;line-height:1;text-align:center}.rr strong>.pl:not([style]){min-width:0;padding:5px 0}
.hd{display:flex;justify-content:space-between;align-items:center;gap:12px}.hd h1{margin:0}.hd span{color:var(--mut);font-size:14px;white-space:nowrap}.hd+.nr1,.lh+.nr1,.gh+.nr1{border-top:0}
.nr1{display:block;position:relative;padding:14px 0;border-top:1px solid var(--line);text-decoration:none}.nr1 .gl{margin-top:9px}.nr1 .gl svg{border-radius:7px}.nr1 .y{display:block;margin-top:9px;font-size:16px;line-height:1.38;color:var(--body)}.nr1 .y b{color:var(--fg);font-weight:600}.nr1 .sv1{margin-bottom:9px}
.sv1{display:grid;gap:1px;position:relative}.sv1>.mks{position:absolute;right:0;top:-2px}.sv1:has(.mks){padding-right:44px;min-height:52px;align-content:start}.sv1 b{font-size:22px;font-weight:700;letter-spacing:-.02em;line-height:1.2}.sv1 span{font-size:16px;color:var(--body)}
.cg{min-height:0;margin-bottom:8px;padding-bottom:3px;border-bottom:1.9px solid var(--fg)}.qh{margin-top:22px;color:var(--mut)}.nr1>.mks{position:absolute;right:0;top:9px}.nr1:has(>.mks) .pt{padding-right:44px}.nr1:has(>.mks){min-height:50px}.qr{padding:11px 0}.qr .y{margin-top:4px}
.st ol,.st ul{margin:0;padding:0;list-style:none}.st li{padding:0 0 15px;font-size:18px;line-height:1.48;color:#262f3e}.st li b{color:var(--fg);font-weight:700}.shc{font-size:16px;color:var(--mut);margin:6px 0 0}
.two{display:grid;gap:22px}.two h3{display:flex;align-items:center;gap:9px;margin:4px 0 0;font-size:18px}
.hb p{margin:12px 0 0;color:var(--mut);font-size:14px}.hb ul{list-style:none;margin:0;padding:0}.hb li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 12px;align-items:baseline;padding:8px 0}.hb li+li{border-top:1px solid var(--line)}.hb b{font-weight:600}.hb strong{font-size:22px;letter-spacing:-.03em;line-height:1.2;white-space:nowrap}.hb small{font-size:16px;font-weight:500;letter-spacing:0}.hb li span{grid-column:1/3;font-size:16px;line-height:1.38;color:var(--body)}
.so{margin:0;padding-left:18px;font-size:16px}.so li{margin:6px 0}
@media(min-width:560px){.two{grid-template-columns:1fr 1fr;gap:18px 32px}}`;
