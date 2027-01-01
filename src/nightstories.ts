/**
 * The night in at most three stories, once its last game is over: who came back, who surprised everyone, who had the night (Daston's pick "3. Three stories on top", Dec 31 2026,
 * over the same list with a line of story on each row). The only home of which stories those are and of their words, for tonight and for the morning after.
 *
 * Rules, never a model. A story is one of three things, and each is judged by the code that already judges it elsewhere: a comeback, a lead taken in the last minute or a big night by a
 * winner (`bigFact` in src/livewhy.ts, the headline of that game's page), or a result far from what we expected (`surpriseOf` in src/surprise.ts). A man with HUGE points in a loss counts
 * too. A game tells one story, the bigger one. Fewer than three is right on a quiet night: never fill it up. Never our expected margin, only how far off it was.
 */
import { facesOf, gameScore, HUGE, type Faces } from "./bestfive";
import { findReports } from "./gamereport";
import type { Env } from "./ingest";
import { logoFor } from "./gamelist";
import { nightOf, seasonOf, type LiveGame, type PlayerLine } from "./live";
import { heroHead } from "./hometop";
import { bigFact } from "./livewhy";
import { cutout, hasPoster, heroColors, poster, standing } from "./playerart";
import { nick } from "./rows";
import { outlooks } from "./picks";
import { surpriseOf } from "./surprise";
import { esc, typo } from "./ui";

type G = Pick<LiveGame, "id" | "start" | "state" | "period" | "home" | "away" | "why" | "players">;
type S = "home" | "away";
export interface NightStory { game: string; /** whose story it is */ side: S; /** ESPN id of the man in the picture */ man: string | null; head: string; line: string; /** the headline on a tile */ short: string; /** the headline of that game's own page: what the tile said, with its detail */ page: string; /** how big, only for the order */ size: number }
export const MOST_STORIES = 3;
/** Raise when a rule or its words change, so the saved morning is worked out again. */
const STORIES_V = 4;

const other = (s: S): S => (s === "home" ? "away" : "home");
/** His line without his points, which the headline has. */
const rest = (p: PlayerLine, triple: boolean) => [p.reb >= 8 || triple ? `${p.reb} rebounds` : "", p.ast >= 8 || triple ? `${p.ast} assists` : ""].filter(Boolean).join(" and ");

/** The stories one game has, the biggest first. `margin` = home minus away as saved before tip, or none. */
export function storiesIn(g: G, margin: number | undefined): NightStory[] {
  const m = g.home.score - g.away.score; if (g.state !== "post" || !m) return [];
  const W: S = m > 0 ? "home" : "away", by = Math.abs(m), name = (s: S) => nick(g[s]), out: NightStory[] = [], f = bigFact(g);
  // the picture: whoever did most for that team tonight, among the men with at least half of its top scorer's points: 12 points, 11 rebounds and 8 assists had a hair more than a teammate's 32 (Hawks at Nuggets, Dec 17 2026). Half, not more, or Derrick White's 15 that sealed a win give way
  const best = (s: S) => g.players.filter((p) => p.side === s && p.min > 0).filter((p, _, all) => p.pts >= 0.5 * Math.max(...all.map((q) => q.pts))).sort((a, b) => gameScore(b) - gameScore(a))[0]?.id ?? null, add = (side: S, size: number, head: string, line: string, page: string, short = head, man = best(side)) => out.push({ game: g.id, side, man, head, line, short, page, size });
  if (f && (f.back || f.late)) {
    const with_ = f.star ? ` ${f.star.name} scored ${f.star.pts}.` : "", star = f.star ? ` behind ${f.star.name}’s ${f.star.pts} points` : "";
    if (f.back) add(W, f.back + (f.late ? 8 : 0), `${name(W)} came back from ${f.back} down`, `${f.late ? `They took the lead ${f.late} and beat` : "They beat"} the ${name(other(W))} by ${by}.${with_}`, `${name(W)} came back from ${f.back} down${f.late ? ` and took the lead ${f.late}` : ` to win by ${by}`}${star}`, `${name(W)} won from ${f.back} down`);
    else add(W, 15, `${name(W)} won it ${f.late}`.replace(/ in overtime$/, " in OT"), `They beat the ${name(other(W))} by ${by}${g.period > 4 ? " in overtime" : ""}.${with_}`, `${name(W)} won it ${f.late}${star}`);
  }
  const star = f?.star ? g.players.find((p) => p.side === W && p.name === f.star!.name && p.pts === f.star!.pts) : undefined, lost = g.players.filter((p) => p.side !== W && p.pts >= HUGE).sort((a, b) => b.pts - a.pts)[0], man = star ?? lost;
  if (man) {
    const triple = man.reb >= 10 && man.ast >= 10, also = rest(man, triple), res = man.side === W ? `The ${name(W)} beat the ${name(other(W))} by ${by}.` : `The ${name(man.side)} still lost to the ${name(W)} by ${by}.`;
    add(man.side, man.pts - 20 + (triple ? 12 : 0) - (man.side === W ? 0 : 5), triple ? `${man.name} had a ${man.pts}-point triple-double` : `${man.name} scored ${man.pts}`, `${also ? `${also[0].toUpperCase()}${also.slice(1)}. ` : ""}${res}`, `${man.name} ${triple ? `had a ${man.pts}-point triple-double` : `scored ${man.pts}`} ${man.side === W ? "as" : "but"} the ${name(man.side)} ${man.side === W ? "won" : "lost"} by ${by}`, triple ? `${man.name}’s ${man.pts}-point triple-double` : undefined, man.id);
  }
  const s = margin === undefined ? null : surpriseOf(margin, g);
  if (s?.big) {
    const them = `the ${name(other(s.better))}`;
    if (/pset/.test(s.tag)) add(W, s.gap + 5, `${name(W)} upset ${them}`, `They won by ${by}, ${s.gap} points better than expected.`, `${name(W)} upset ${them} by ${by}, ${s.gap} points better than expected`);
    else if (s.tag === "Blowout") add(s.better, s.gap, `${name(W)} won by ${by}`, `${s.gap} points better than expected against ${them}.`, `${name(W)} won by ${by}, ${s.gap} points better than expected`);
    else add(s.better, s.gap - 5, `${name(s.better)} lost by only ${by}`, `${s.gap} points better than expected against ${them}.`, `${name(s.better)} lost by only ${by}, ${s.gap} points better than expected`);
  }
  return out.sort((a, b) => b.size - a.size);
}
/** The one story of a finished game, or none. The tile on home and the headline of the game's own page (`headline` in src/live.ts) both come from here, so a tap lands on what the tile said (Daston, Dec 31 2026: "I just don't want the poster disconnected from how the postgame page reads or emphasizes"). */
export const storyOf = (g: G, margin: number | undefined): NightStory | null => storiesIn(g, margin)[0] ?? null;
/** The night's stories, biggest first, one a game. */
export function nightStories(games: G[], expected: Map<string, number>): NightStory[] {
  return games.flatMap((g) => storyOf(g, expected.get(g.id)) ?? []).sort((a, b) => b.size - a.size || (a.game < b.game ? -1 : 1)).slice(0, MOST_STORIES);
}

/** A story with what its picture needs, ready to draw. */
interface Drawn extends NightStory { pid: number | null; team: string }
const draw = (l: NightStory[], games: G[], faces: Faces): Drawn[] => { const by = new Map(games.map((g) => [g.id, g])); return l.map((s) => { const pid = s.man ? faces[s.man] : undefined; return { ...s, pid: hasPoster(pid) ? pid! : null, team: by.get(s.game)![s.side].id }; }); };
const face = (s: Drawn, size: number) => poster({ pid: s.pid, team: s.team }, size, true, true), say = (t: string) => typo(t).replace(/(?<=\d|triple)-(?=\w)/g, "\u2011"); // "39-point" and "triple-double" never break at the hyphen, a long name may
const row = (s: Drawn) => `<a class="s3" href="/game/${esc(s.game)}">${face(s, 72)}<span><b>${say(s.head)}</b><small>${typo(s.line)}</small></span></a>`;
/** One story as a block of the team's color with the player standing in it (his pick "1. Color tiles", Dec 31 2026, over the number first, one big and two small, and full-screen stories; at night too since "1. Same tiles" the same evening, over a line under each and wide blocks, after "Should we harmonize last night and tonight's stories to be the same?"). All of it is one link to the game and it presses in under a thumb ("the color tiles must be tappable"). */
const tile = (s: Drawn) => { const c = heroColors(s.team); return `<a href="/game/${esc(s.game)}" style="background:${c.back};color:${c.ink}"><b>${say(s.short).replace("triple\u2011", "triple-")}</b>${standing(s.pid, c.jersey, 132) || cutout({ pid: null }, c.jersey, 120)}</a>`; };
/** The stories under their heading, the same at night and in the morning. One alone gets a face and its line, because a tile would fill the page. */
const drawAll = (l: Drawn[]) => (l.length === 1 ? row(l[0]) : `<div class="t3">${l.map(tile).join("")}</div>`);

/** On top of home once every game is over. A night with games and no story says so; "" when a game's facts are missing, because silence beats a wrong "quiet". */
export function storiesTonight(games: G[], all: number, expected: Map<string, number>, faces: Faces): string {
  const l = draw(nightStories(games, expected), games, faces);
  if (!l.length) return games.length === all && games.every((g) => g.why?.diff.length && expected.has(g.id)) ? heroHead("Nothing unexpected tonight", "nap") : "";
  return `${heroHead(l.length > 1 ? "Tonight’s biggest stories" : "Tonight’s biggest story", "sniff")}${drawAll(l)}`;
}

/* ---------- the morning after ---------- */
/** What a score needs once its night is over. */
export type Final = Pick<LiveGame, "id" | "start" | "home" | "away">;
const by = (g: Final) => Math.abs(g.home.score - g.away.score);
/**
 * Every score of a night, two side by side, the closest game first (his pick "1. Scores under the story", Dec 31 2026, over one row to tap and over last night's full list above today's, after "I was having a harder time than I thought to
 * go catch up on last night's games"). The one list of games without faces beside the teams, said on the card he tapped: the same games with faces are Last night in the line on top. Each score opens its game.
 */
export const scoreGrid = (l: Final[]) => `<div class="mg">${[...l].sort((a, b) => by(a) - by(b) || a.start.localeCompare(b.start) || a.id.localeCompare(b.id)).map((g) => `<a href="/game/${esc(g.id)}">${(["away", "home"] as const).map((s) => `<span${g[s].score > g[other(s)].score ? ' class="w1"' : ""}>${logoFor(g, s)}<b>${esc(nick(g[s]))}</b><i>${g[s].score}</i></span>`).join("")}</a>`).join("")}</div>`;
const KEY = "night:stories", dash = (ymd: string) => ymd.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3"), before = (now: Date) => new Date(Date.parse(`${dash(nightOf(now))}T12:00:00Z`) - 86400_000).toISOString().slice(0, 10);
/** Cron, every five minutes: last night's stories, worked out again when one of its games was added or corrected, so home reads one small row. */
export async function nightStoriesTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 5 !== 4) return false;
  const night = before(now), r = await env.DB.prepare("SELECT COUNT(*) n, MAX(saved_at) at FROM game_reports WHERE status='ok' AND season=? AND night=?").bind(seasonOf(now), night).first<{ n: number; at: number | null }>(); if (!r?.n) return false;
  const sig = `${STORIES_V}:${night}:${r.n}:${r.at}`; if ((await env.DB.prepare("SELECT json_extract(value,'$.sig') sig FROM kb_report WHERE key = ?").bind(KEY).first<{ sig: string }>())?.sig === sig) return false;
  const games = await findReports(env, { night, limit: 16 }), [saved, faces] = await Promise.all([outlooks(env.DB, games.map((g) => g.id)), facesOf(env)]);
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ sig, night, l: draw(nightStories(games, new Map([...saved].map(([id, o]) => [id, o.margin]))), games, faces), scores: games.map((g): Final => ({ id: g.id, start: g.start, home: g.home, away: g.away })) })).run();
  return true;
}
/** Until when the morning looks back: by late afternoon the evening is what matters. */
const TILL = 16;
/** The same stories as at night, side by side over today's games (his pick "1. Three faces", the same night), and every score under them. A night without a story is its scores alone, with Lion asleep. From 6 AM to 4 PM in New York, and only for the night just gone. */
export async function storiesMorning(env: Env, now = new Date()): Promise<string> {
  const h = +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(now); if (h < 6 || h >= TILL) return "";
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), d = r && (JSON.parse(r.value) as { night: string; l: Drawn[]; scores?: Final[] }); if (!d || d.night !== before(now)) return "";
  const all = d.scores?.length ? scoreGrid(d.scores) : "", title = "Last night’s scores"; if (!d.l.length) return all && `${heroHead(title, "nap")}${all}`;
  return `${heroHead(d.l.length > 1 ? "Last night’s biggest stories" : "Last night’s biggest story", "sniff")}${drawAll(d.l)}${all && `<h2 class="gh">${title}</h2>${all}`}`;
}
export const STORIES_CSS = `/* the scores are on the page once: over today's games in the morning, under them from late afternoon until the first tip */
.mg{--lg:24px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:28px;margin-bottom:10px}#live:has(.mg)~.last .mgs{display:none}.mg a{display:block;padding:9px 0;border-top:1px solid var(--line);text-decoration:none;color:var(--body);touch-action:manipulation}.mg a:active{opacity:.55}.mg a:nth-child(-n+2){border-top:0}.mg span{display:flex;align-items:center;gap:8px;font-size:16px;line-height:24px}.mg b{flex:1;min-width:0;font-weight:500}.mg span>i:last-child{font-style:normal;font-variant-numeric:tabular-nums}@media(max-width:350px){.mg{--lg:20px;column-gap:20px}.mg span{gap:6px;font-size:14px}}.mg .w1{color:var(--fg)}.mg .w1 :is(b,i){font-weight:700}
.s3{display:grid;grid-template-columns:72px minmax(0,1fr);gap:14px;align-items:center;padding:13px 0;border-top:1px solid var(--line);text-decoration:none;color:inherit}.s3:active{opacity:.55}.lh+.s3{border-top-color:transparent}.s3 b{display:block;font-size:22px;line-height:1.18;letter-spacing:-.02em;text-wrap:balance}.s3 small{display:block;margin-top:3px;font-size:16px;line-height:1.35;color:var(--body)}
.t3{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:7px;margin:12px 0 8px}.t3 a{position:relative;display:block;overflow:hidden;height:196px;padding:12px 7px 12px 9px;border-radius:16px;text-decoration:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .18s}.t3 a:active{transform:scale(.96);filter:brightness(.93);opacity:1}.t3 b{position:relative;z-index:1;display:block;font-size:16px;line-height:1.2;font-weight:700;letter-spacing:-.035em;text-wrap:balance}.t3 svg{position:absolute;left:50%;bottom:-6px;transform:translateX(-50%)}
@media(max-width:380px){.t3 b{font-size:14px}}@media(prefers-reduced-motion:reduce){.t3 a{transition:none}.t3 a:active{transform:none}}`;
