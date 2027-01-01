/**
 * The list of games on home. Before the first tip the good ones come first, in time order, then the rest (Daston, Dec 30 2026: "when you land on home page in morning you know what the good games are in front of ya that night (in time order), and then the rest"),
 * in the same shape a game keeps once it is on. Every row has each team's stars, in or out.
 * ONE MARK PER GAME (Daston, Dec 28 2026: "There only should be like one marking of whether something is worth watching or not"): Lion's ball, orange = worth watching, empty = not. Our picks arrive orange, one tap turns any game on or off, and
 * a second tap in the same spot takes it back. The group on top reads that one mark (`lit`). A game without it is a normal row, never faded: most games have none, and he didn't want home "to look like a bugged home screen". A name under it says a person tapped it; no name means it is our pick.
 * It stays on the game before, during and after it, in the same spot. A finished game nobody tapped shows none.
 * Our picks come from src/picks.ts, the stars (biggest first, never re-sorted here) from src/stars.ts, and what a tap teaches from src/taps.ts. This file only draws.
 */
import { COMEBACK_JS } from "./comeback";
import { DAYS_JS, heroHead, LINE_JS, momentLine, type Moment } from "./hometop";
import { alsoOf, firstOf, groupsOf, nowOf, type Groups, type Placed } from "./gamenow";
import { normBare } from "../stats/src/links";
import { isHome } from "./house";
import type { HurtTap } from "./hurtcard";
import type { GameRow, LiveGame } from "./live";
import { isOurs, type Today } from "./picks";
import { injuryNews, type Star } from "./stars";
import { lionMark, type Pose } from "./lion";
import { manPage } from "./nametap";
import { onWhite } from "./gameline";
import { heroColors, poster } from "./playerart";
import { inksOf, nick } from "./rows";
import { logoOf } from "./teamlogo";
import { esc, opens, teamDot } from "./ui";
import { CAL_JS } from "./week";
import { tvChips } from "./watch";

const NY = "America/New_York";
/** "7:00". Morning games say AM; everything else on the list is PM. */
export const tipShort = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: NY }).replace(/\s*PM$/, "");

/**
 * A team's stars as faces, the biggest first (his pick "2. Faces", Dec 31 2026, over names, after "Sometimes still the list of players isn't something I'm in love with the formatting of"). In color = playing, gray with a line through = out, a question mark = in doubt, gray too when doubtful.
 * One row beside the team in every list and moment, so nothing wraps and every game has one shape: four faces fit beside the ball at 320 px. The names are there for a screen reader, and a tap says who it is: a face opens his page, and that of one who is out or in doubt his injury, when `tap` knows it
 * (its card has the way to his page). The rest of the row opens the game. `null`: nothing to tap, for a row that is inside a link already.
 */
const starList = (l: Star[], team: string, tap: HurtTap | null = (_, x) => x) => l.map((s) => {
  const pic = poster({ pid: s.pid, team }, 34, true, true), name = esc(s.short), face = s.playing === "out" ? `<s class="fc">${pic}<u>${name} out</u></s>` : s.playing === "playing" ? `<span class="fc">${pic}<u>${name}</u></span>` : `<i class="fc${s.playing === "doubtful" ? " no" : ""}">${pic}<u>${name} ${s.playing === "doubtful" ? "doubtful" : "in doubt"}</u></i>`;
  const hurt = s.playing === "playing" || !tap ? face : tap(s.pid, face); return !tap ? face : hurt === face ? manPage(s.pid, face) : hurt; }).join(" ");
/** The dot beside a team: its own color, the same on every night, whoever it plays. Only over a drawn lead do both dots take the line's colors, where a visitor in nearly the same one wears its second (`inksOf`). */
export const dotColor = (team: string) => { const c = heroColors(team); return onWhite(c.back) < 1.5 ? c.jersey /* the Bucks' cream is lost on white */ : c.back; };
export const dotOf = (g: Pick<GameRow, "home" | "away">, s: "home" | "away", line = false) => teamDot(line ? inksOf(g)[s] : dotColor(g[s].id));
/**
 * What a game's row opens with: the team's logo, large enough to find a game by while scrolling (Daston, Dec 31 2026: "it's so hard to scroll and find a game I know I want to find since its not clear what team is which without reading a ton of words"; his pick "2. Big logo, smaller faces"). It takes the dot's place.
 * Only over a drawn lead does the dot stay, on the corner of the logo so no row gets wider, because it says which side of the line is whose.
 */
export const logoFor = (g: Pick<GameRow, "home" | "away">, s: "home" | "away", line = false) => `${logoOf(g[s].abbr, dotColor(g[s].id))}${line ? dotOf(g, s, true) : ""}`;
/** The whole row opens the game. The link lies over the words and not around them, because a button can't sit inside a link. */
const go = (g: GameRow) => `<a class="rowgo" href="/game/${esc(g.id)}" aria-label="${esc(`${nick(g.away)} at ${nick(g.home)}`)}"></a>`;

/** Under a ball: Daston or Deanna by name, a friend as "You", because nobody else's taps are on their list. */
const nameOf = (who: string) => (isHome(who) ? esc(who[0].toUpperCase() + who.slice(1)) : "You");

type Marked = Partial<Record<string, number>>;
/** The tap that counts: the last one, whoever made it, so Daston and Deanna always see the same list (his pick "Last tap counts", Dec 29 2026). `taps` come oldest first (src/taps.ts). */
const newest = (taps: Marked = {}) => Object.entries(taps).filter(([, t]) => t).at(-1);
/** The same as a number: 1 = watch, -1 = not for us, 0 = nobody tapped, or a visitor is looking. */
const said = (taps: Marked | undefined, who: string | null) => (who ? newest(taps)?.[1] ?? 0 : 0);
/** Whether a game's ball is orange: the last tap, or our pick when nobody has tapped. A visitor sees our picks alone. */
export function lit(pick: boolean, taps: Marked | undefined, who: string | null): boolean { const t = said(taps, who); return t ? t === 1 : pick; }
/** The ball on a finished night's game someone wanted to watch, as a record and not a button. Only for someone signed in: a visitor never sees it, so callers pass no taps for one. */
export function marks(taps: Marked = {}): string {
  const l = newest(taps);
  return l?.[1] === 1 ? `<span class="tap mks"><span class="hit"><i role="img" aria-label="Wanted to watch">${lionMark}</i><em>${nameOf(l[0])}</em></span></span>` : "";
}
/** A visitor's ball. It marks nothing, but a tap says so: Deanna's home screen app wasn't signed in, and "just nothing happened" (Daston, Dec 29 2026). */
const VISITOR_BALL = opens("hit", `<i role="img" aria-label="Worth watching">${lionMark}</i>`, "Worth watching", `<p>An orange ball marks a game worth watching.</p><p>To mark games yourself, <a href="/login">sign in</a> first.</p>`);
/** The ball of a row and what LIST_JS needs to draw and save it. `ours` = orange if nobody taps. `who` = the signed-in person; a visitor gets a ball on our picks that only explains itself, and no names. */
function ball(g: GameRow, ours: boolean, today: Today | null, who: string | null): { cls: string; attrs: string; html: string } {
  if (!who) return ours ? { cls: " lit vm", attrs: "", html: `<span class="tap">${VISITOR_BALL}</span>` } : { cls: "", attrs: "", html: "" };
  const taps = today?.taps.get(g.id) ?? {}, last = newest(taps), other = newest({ ...taps, [who]: 0 }), on = lit(ours, taps, who); // data-v: this person's tap, 0 once the other one has tapped after it; data-x: what is left if theirs is taken back
  return { cls: ` vt${on ? " lit" : ""}${g.state === "post" ? " fin" : ""}`, html: `<span class="tap"><button type="button" data-tap aria-pressed="${on}" aria-label="${esc(`${nick(g.away)} vs ${nick(g.home)}`)}: worth watching"${on ? ' class="hit"' : ""}><i>${lionMark}</i><em></em></button></span>`,
    attrs: ` data-g="${esc(g.id)}" data-p="${ours ? 1 : 0}" data-v="${last?.[0] === who ? last[1] : 0}" data-me="${nameOf(who)}" data-x="${other?.[1] ?? 0}" data-by="${other ? nameOf(other[0]) : ""}"` };
}
/** One team of a game that hasn't started, with its stars beside it. */
export const tipLine = (g: Pick<GameRow, "home" | "away">, s: "home" | "away", stars: Star[], record = "", tap?: HurtTap | null) => `<span class="pt"><span class="w">${logoFor(g, s)}<b>${esc(nick(g[s]))}</b>${record ? `<small>${esc(record)}</small>` : ""}</span><span class="ps">${starList(stars, g[s].id, tap)}</span></span>`;
type Full = Map<string, Pick<LiveGame, "why" | "players">>;
/** A team's stars in a game that has started. The box score beats the injury report: someone with minutes is playing, and someone without any after a quarter isn't. */
export function starsIn(g: GameRow, s: "home" | "away", today: Today | null, full: Full): Star[] {
  const l = today?.stars[g[s].id] ?? [], f = full.get(g.id), box = f?.players.filter((p) => p.side === s && p.min > 0) ?? []; if (!box.length) return l;
  const in_ = new Set(box.map((p) => normBare(p.full))), known = g.state === "post" || (f!.why?.diff.at(-1)?.x ?? 0) >= 720;
  return l.map((m) => (in_.has(normBare(m.name)) ? { ...m, playing: "playing" } : known ? { ...m, playing: "out" } : m));
}
/** ESPN's "10:01 - 4th" as "4th, 10:01". A quarter that just ran out ("0.0 - 1st") reads as its break does: "End 1st", "Half". */
export const clockOf = (g: GameRow) => (g.state === "post" ? g.detail.replace("/", ", ") || "Final" : g.detail.trim().replace(/^0?:?0?0(?:\.0)? - (.+)$/, (_, q: string) => (q === "2nd" ? "Half" : `End ${q}`)).replace(/^(\d+\.\d) - /, "$1 sec - ").replace(/^(.+?) - (.+)$/, "$2, $1").replace(/^halftime$/i, "Half").replace(/^end of /i, "End "));
const score = (g: Pick<GameRow, "home" | "away">, s: "home" | "away") => `<strong${g[s].score < g[s === "home" ? "away" : "home"].score ? ' class="lo"' : ""}>${g[s].score}</strong>`;

/** Both teams of a game that has started, home on the bottom: the score, then each team's stars, gray when not playing. Every list of games is made of this, tonight's and an earlier night's (Daston, Dec 29 2026: "I don't like seeing games without knowing the stars info on them"). `line` = the lead is drawn under it. */
export function bothTeams(g: Pick<GameRow, "id" | "state" | "home" | "away">, stars: (s: "home" | "away") => Star[], tap?: HurtTap, line = false): string {
  const team = (s: "home" | "away") => `<span class="pt"><span class="w">${logoFor(g, s, line)}<b>${esc(nick(g[s]))}</b>${score(g, s)}</span><span class="ps">${starList(stars(s), g[s].id, tap)}</span></span>`;
  return `<span class="duo">${team("away")}${team("home")}</span>`;
}
/** Every game in its group, and whether its ball is orange if nobody taps (`sure`). Home and the iPhone widget (src/gamewidget.ts) both read this, so they never sort a night differently. */
export function placeAll(games: GameRow[], today: Today | null, full: Full, who: string | null): { s: Groups<GameRow>; sure: (g: GameRow) => boolean } {
  const place = (g: GameRow): Placed<GameRow> => { const p = today?.picks.get(g.id), dark = tvChips(g).cantWatch, t = said(today?.taps.get(g.id), who), yes = t === 1, win = g.home.score > g.away.score ? "home" : "away";
    const without = g.state === "post" ? starsIn(g, win, today, full).filter((m) => m.playing === "out" && m.power >= 4).slice(0, 2).map((m) => m.short) : [];
    return { g, now: g.state === "pre" ? null : nowOf(g, full.get(g.id)?.why?.diff ?? [], today?.margins.get(g.id) ?? null, without), want: t ? yes : isOurs(g, today?.picks, games.length), yes, no: t === -1, dark, score: p?.score ?? 0 }; };
  // a game on now that nobody tapped has an orange ball exactly while it is under Watch: a close finish lights it
  const s = groupsOf(games.map(place));
  // orange with nobody's tap: once someone has tapped, what our pick alone would say, so taking a tap back doesn't leave a ball that goes out by itself later
  const sure = (g: GameRow) => g.state === "in" && (said(today?.taps.get(g.id), who) ? isOurs(g, today?.picks, games.length) : s.live.some((x) => x.g === g));
  return { s, sure };
}
/** The line over a game: the clock or its tip time, what stands out, and the channel. Home and the iPhone widget print the same three. */
export function lineOf(x: Placed<GameRow>, today: Today | null, full: Full, /** the ball is orange if nobody taps */ ours: boolean): { clock: string; say: string; where: string } {
  const { g, now, dark } = x, pre = g.state === "pre", tv = tvChips(g), stars = [...starsIn(g, "away", today, full), ...starsIn(g, "home", today, full)];
  return { clock: pre ? tipShort(g.start) : clockOf(g), say: (pre ? (today?.ahead ? "" : injuryNews(stars) || today?.news?.get(g.id)) || (ours ? today!.picks.get(g.id)!.news : "") : now?.tag) || "", where: g.state === "post" ? "" : dark ? "Can’t watch in New York" : tv.national ? tv.chips.join(", ") : "" };
}
/** The headings over the groups, by the names HEADS gives them. */
const HEAD_WORDS = { w2: "Watch", on2: "Also on now", on1: "On now", l2: "Also later", l1: "Later", f: "Finished" };
/** The groups of home in the order they stand there: close at the end, watch now, watch later, also on now, also later, finished. */
const partsOf = (s: Groups<GameRow>) => { const also = alsoOf(s), close = s.live.filter((x) => x.now?.hot === 2), live = s.live.filter((x) => x.now?.hot !== 2); return { also, close, parts: [close, live, s.later, also.now, s.also, also.done] }; };
const inTime = (s: Groups<GameRow>) => [...s.live, ...s.later, ...s.odd, ...s.usual, ...s.rest, ...s.also].sort((a, b) => a.g.start.localeCompare(b.g.start) || a.g.id.localeCompare(b.g.id));
/** The same groups for a list that has no headline on top (the iPhone widget): each with its heading, neighbors under one heading put together. */
export function headed(games: GameRow[], today: Today | null, s: Groups<GameRow>): { title: string; games: Placed<GameRow>[] }[] {
  if (games.length && games.every((g) => g.state === "post")) return [{ title: "All games", games: inTime(s) }];
  const { parts } = partsOf(s), morning = games.every((g) => g.state === "pre"), names = HEADS(parts.map((l) => l.length), morning), first = ["Close late", "Watch", "Watch", "On now", morning ? alsoWhen(games, s.also.map((x) => x.g), today) : "Later", "Finished"], out: { title: string; games: Placed<GameRow>[] }[] = [];
  parts.forEach((l, k) => { if (!l.length) return; const h = names[k], title = !out.length ? first[k] : h === "a" ? alsoWhen(games, s.also.map((x) => x.g), today) : HEAD_WORDS[h as keyof typeof HEAD_WORDS] ?? ""; if (!title || title === out.at(-1)?.title) out.at(-1)!.games.push(...l); else out.push({ title, games: [...l] }); });
  return out;
}
/**
 * Before the first tip, and on a later night of the week: Worth watching, then the rest, both in time order. Lion stands over the first group, and sleeps over the whole list when no ball is orange.
 * A GAME CLOSE IN ITS LAST MINUTES GETS BIG: it goes on top under "Close late", twice the size, with one line on how it got there, and Watch follows (his pick "2. The close one gets big", Dec 30 2026, after "what makes sense at that exact second that you're opening it up"). When it ends it is a normal row again. A ball turned off takes it out.
 * Once a game has started: Watch (on now, then later tonight), what else is on now, what else is later, what is finished. His pick "2. Watch, then also on now" of three tighter pages, Dec 29 2026, after "ordering and UI was shit".
 * EVERY GAME HAS ONE SHAPE: a line with the clock or tip time, what stands out and the channel, then the two teams with their stars. The words never repeat the score under them, and Lion is there once.
 * It has to work for someone who never tapped a game, so our picks stand in. What is said about a game, its group and the order come from src/gamenow.ts. No graphs here: they are on each game's page.
 * Once every game is over the night's stories stand on top (src/nightstories.ts) and the games are one plain list.
 * A visitor's groups come from our picks alone: where Daston and Deanna tapped must not show through which games sit under Watch.
 * A TAP ON A BALL MOVES THE GAME AT ONCE (Daston, Dec 30 2026, "Glides", then "2. Set down"): LIST_JS puts it where this function would. So that both say the same, each row carries its two places, `data-on` under Watch and `data-off` among the rest
 * (group x 1000 + its place there), and the page every heading it may need, by name (`data-head`, `HEADS`). After a tap the page never waits for the server to know where a game goes.
 */
export function gameGroups(games: GameRow[], today: Today | null, full: Full, who: string | null, /** last night's stories stand on top with Lion, so she isn't here too */ looksBack = false, /** "today", "tomorrow", "Wednesday": the night this list is for */ day = "today", /** something wrong with the injury news, under the headline */ note = ""): string {
  const { s, sure } = placeAll(games, today, full, who), { also, close, parts } = partsOf(s), watch = s.live.length + s.later.length > 0, link = !today?.ahead || today.opens, over = games.every((g) => g.state === "post"), morning = games.every((g) => g.state === "pre"); // a later night's games have no page yet
  // where each game goes: 0 close at the end, 1 Watch and on now, 2 Watch later, 3 also on now, 4 also later, 5 finished. The order inside each is that of groupsOf and alsoOf
  const every = inTime(s), kind = (x: Placed<GameRow>) => (x.now?.odd ? 0 : x.now?.odd === false ? 1 : 2);
  const spot = (x: Placed<GameRow>): [number, number] => { const i = every.indexOf(x), rank = firstOf(x) * 300 + kind(x) * 100 + i; return x.g.state === "pre" ? [2000 + i, 4000 + i] : x.g.state === "in" ? [(x.now?.hot === 2 ? 0 : 1000) + i, 3000 + rank] : [5000 + rank, 5000 + rank]; };
  const head = (h: string, t: string) => `<h2 class="gh" data-head="${h}">${t}</h2>`;
  const card = (wa: boolean, big = false) => (x: Placed<GameRow>) => { const { g, now } = x, [on, off] = spot(x);
    const pre = g.state === "pre", ours = pre ? isOurs(g, today?.picks, games.length) : sure(g), t = ball(g, ours, today, who), { clock, say, where } = lineOf(x, today, full, ours);
    const stars = (t: "home" | "away") => starsIn(g, t, today, full), team = (t: "home" | "away") => tipLine(g, t, stars(t), g[t].record, today?.hurt);
    const top = `<span class="tl">${pre ? `<time datetime="${esc(g.start)}">${esc(clock)}</time>` : `<b>${esc(clock)}</b>`}${say ? ` <em${now?.hot === 2 ? ' class="cl"' : ""}>${esc(say)}</em>` : ""}${where ? ` <span class="ch">${esc(where)}</span>` : ""}</span>`;
    return `<div class="ongame${pre ? " pre" : ""}${wa ? " wa" : ""}${big ? " big" : ""}${t.cls}"${t.attrs}${who && !over ? ` data-on="${on}" data-off="${off}"` : ""}><div class="wc${link ? " hasgo" : ""}">${link ? go(g) : ""}${top}${pre ? `<span class="duo">${team("away")}${team("home")}</span>` : bothTeams(g, stars, today?.hurt)}${now?.path ? `<span class="ln">${esc(now.path)}</span>` : ""}</div>${t.html}</div>`; };
  const list = (l: Placed<GameRow>[], wa = false, big = false) => l.map(card(wa, big)).join("");
  // the night's stories stand over this (src/nightstories.ts, his pick "3. Three stories on top", Dec 31 2026), so the games are one plain list in the order they started
  if (over) return `<h2 class="gh">All games</h2>${list(every)}`;
  // the headline says what there is to watch, or how the rest is going, and stands where the first group's heading would (src/hometop.ts)
  const judged = every.filter((x) => x.g.state !== "pre" && typeof x.now?.odd === "boolean"), facts: Moment = { m: morning ? 1 : 0, day, p: today?.picks.size ? 1 : 0, k: judged.length ? judged.filter((x) => x.now!.odd).length : -1 };
  const heads: Record<string, string> = morning ? { a: head("a", alsoWhen(games, s.also.map((x) => x.g), today)) }
    : Object.fromEntries(Object.entries(HEAD_WORDS).map(([h, t]) => [h, head(h, t)]));
  const live = parts[1], n = parts.map((l) => l.length), names = HEADS(n, morning), part = (k: number, l: Placed<GameRow>[], wa = false) => (l.length ? (names[k] ? heads[names[k]] : "") + list(l, wa, !k) : "");
  const [text, pose] = momentLine(n, facts, close.length ? `${nick(close[0].g.away)} and ${nick(close[0].g.home)}` : ""), data = ` data-line="${esc(JSON.stringify(facts))}"`, poses: Pose[] = morning ? ["watch", "nap"] : facts.k < 0 ? ["watch"] : ["watch", facts.k ? "sniff" : "nap"];
  return `${looksBack ? `<h2 class="gh"${data}>${esc(text)}</h2>` : heroHead(esc(text), pose || undefined, data)}${note}${part(0, close, true)}${part(1, live, true)}${part(2, s.later, true)}${part(3, also.now)}${part(4, s.also)}${part(5, also.done)}${who ? `<template data-heads>${Object.values(heads).join("")}${looksBack ? "" : poses.map((p) => heroHead("", p)).join("")}</template>` : ""}`;
}
/** Which heading stands over each group, from how many games are in each. The first group has none: the headline on top speaks for it. `HEADS_JS` is the same for the page after a tap; scripts/gamenow-test.ts holds the two together. */
export const HEADS_JS = `(n,m)=>{const w=n[0]&&n[1]?"w2":"",h=m?["","","","","a",""]:["",w,n[1]?"":n[0]?"w2":"",n[0]||n[1]?"on2":n[2]?"on2":"",n[2]?"l2":"l1","f"];h[n.findIndex(c=>c)]="";return h}`;
export function HEADS(n: number[], morning: boolean): string[] { const w = n[0] && n[1] ? "w2" : "", h = morning ? ["", "", "", "", "a", ""] : ["", w, n[1] ? "" : n[0] ? "w2" : "", n[0] || n[1] ? "on2" : n[2] ? "on2" : "", n[2] ? "l2" : "l1", "f"]; h[n.findIndex((c) => c)] = ""; return h; }
/** "Also tonight", "Also Thursday" on a later night, "Also today" when one of them is in the afternoon. */
function alsoWhen(all: GameRow[], rest: GameRow[], today: Today | null): string {
  const l = rest.length ? rest : all;
  if (today?.ahead) return `Also ${new Date(Date.parse(l[0].start) - 6 * 3600_000).toLocaleDateString("en-US", { weekday: "long", timeZone: NY })}`; // a day ends at 6 AM
  return l.some((g) => +new Date(g.start).toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: NY }) < 17) ? "Also today" : "Also tonight";
}
/** Said on the page only when something is wrong: no stars to show, or an injury report too old to trust. There is no list of what the marks mean (Daston, Dec 29 2026, on the one there was: "This is horrid slop"): a mark that needs explaining gets changed instead. */
export function injuryNote(today: Today | null, now: number): string {
  const at = today?.report ? Date.parse(today.report) : NaN;
  return !today || !Object.keys(today.stars).length ? `<p class="none">No injury news yet, so no stars shown.</p>` : now - at > 3 * 3600_000 ? `<p class="none">Injury news is from ${new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: NY })}.</p>` : "";
}

/**
 * The ball and the name under it, on home and on an earlier night. IT STANDS HALFWAY BETWEEN THE TWO TEAMS (Daston, Dec 31 2026: "isn't centered and is looking a little lost given all the played circles, we shouldn't let this decay it's really key").
 * `.tap` is exactly as tall as the two team lines, so the ball follows when those change; in a big row it stands beside the clock. scripts/look-check.mjs measures both. `--b` = how large it is: a little larger than a face, so it is the largest circle in the row (his pick "1. Bigger ball", Dec 31 2026, over a button around it and square faces).
 */
export const MARK_CSS = `.tap{--b:38px;position:absolute;right:-9px;width:56px;height:calc(2*var(--r))}.tap button,.tap>span{position:relative;width:100%;height:100%;padding:0 14px 0 0;display:grid;place-items:center end}.tap i,.tap .mb{display:block;width:var(--b);height:var(--b)}.tap :not(.hit)>i circle{fill:#fff;stroke:#8b94a3;stroke-width:5.5}.tap :not(.hit)>i path{stroke:#8b94a3}
.tap em{position:absolute;right:33px;top:calc(50% + var(--b)/2);transform:translateX(50%);font-style:normal;font-size:14px;line-height:16px;font-weight:600;letter-spacing:-.03em;color:var(--fg);white-space:nowrap}`;
/** A team's line with its logo and its stars' faces, on home and on an earlier night. The logo leads and the faces give it the room: `--lg` = the logo, `--r` = a line's height, `--f` = a face, a little less where four of them and the ball leave no room for that. */
export const LOGO_CSS = `.lgo{flex:none;display:block;width:var(--lg);height:var(--lg)}.lgo img{display:block;width:100%;height:100%}.lgo:empty{box-sizing:border-box;border:calc(var(--lg)/3.6) solid #fff;border-radius:50%;background:var(--c)}`;
export const DUO_CSS = `${LOGO_CSS}.duo,.ongame,.dm{display:block;--lg:36px;--r:44px;--f:min(28px,calc((100vw - 262px)/4))}.dm{position:relative}.dm>.tap{top:0}.dm:has(>.tap) .pt{padding-right:44px}.pt{display:flex;align-items:center;min-height:var(--r)}.pt .w{flex:none;width:152px;font-size:16px;gap:6px}.pt .w small{font-size:14px}.pt .lgo{margin-left:-2px}.lgo+.t{position:relative;width:0;height:0;margin-right:-6px}.lgo+.t:before{content:"";position:absolute;right:3px;top:calc(var(--lg)/2 - 11px);width:11px;height:11px;border-radius:50%;background:inherit;box-shadow:0 0 0 2px #fff}.ps{flex:1;min-width:0;display:flex;gap:6px;margin-left:11px}
.fc{position:relative;display:block;width:var(--f);height:var(--f);text-decoration:none;font-style:normal}.fc svg{display:block;width:100%;height:100%}.fc u{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
:is(s,.no).fc svg{filter:grayscale(1);opacity:.5}s.fc:after{content:"";position:absolute;left:6%;right:6%;top:calc(50% - 1px);height:2px;border-radius:2px;background:#4a5362;transform:rotate(-45deg)}
i.fc:after{content:"?";position:absolute;right:-3px;bottom:-2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 0 0 1px var(--line);font-size:14px;line-height:16px;font-weight:700;text-align:center;color:var(--fg)}
@media(max-width:380px){.ps{gap:5px}}@media(max-width:350px){.duo,.ongame,.dm{--lg:27px;--r:30px;--f:20px}.pt .w{width:138px;gap:4px}.ps{gap:3px;margin-left:7px}i.fc:after{right:-5px;bottom:-5px}}`;
export const LIST_CSS = `#live:has([data-begun])~.last{display:none}.lnh{font-size:28px;letter-spacing:-.03em;margin:44px 0 2px}
${MARK_CSS}${DUO_CSS}.tap button{min-height:0;background:none;color:var(--mut);border-radius:12px}
.fin .tap button:not(.hit,.was){visibility:hidden}
/* only when a tap couldn't be saved: over the page, so nothing moves */
.yp{position:fixed;left:0;right:0;bottom:calc(var(--dock) + env(safe-area-inset-bottom));z-index:4;margin:0;padding:11px 18px;background:#fff;border-top:1px solid var(--line);font-size:16px;line-height:1.4;font-weight:600}.yp:empty{display:none}
/* every heading sits on the line Watch has, with or without Lion (Daston, Dec 29 2026: "I don't like lack of horizontal line separating visually like the main Lion one for Watch") */
#days h2.gh:not(.lh>*,.bf>*){min-height:0;margin:30px 0 8px;padding-bottom:3px;line-height:1.5;border-bottom:1.9px solid var(--fg)}
.ongame{position:relative;border-top:1px solid var(--line)}.gh+.ongame,.lh+.ongame{border-top-color:transparent}/* never 0: a row must not change height as it moves */.ongame .tap{bottom:11px}.wc{padding:10px 0 11px}
/* the clock in black, then what stands out and the channel in gray with a dot before each (his pick "1. Dots", Dec 31 2026, after "The line of text starting with End seems cramped and not clearly separated"); a channel never breaks in two */
.tl{display:block;margin-bottom:6px;font-size:14px;line-height:1.4;color:var(--mut)}.tl :is(b,time){font-weight:700;color:var(--fg)}.tl em{font-style:normal;color:var(--body)}.tl .ch{display:inline-block;white-space:nowrap}.tl :is(em,.ch):before{content:"·";margin:0 5px 0 2px;font-weight:700;color:var(--mut)}:is(.vt,.vm) .wc .pt{padding-right:44px}
.ln{display:none}.big .ln{display:block;margin-top:6px;font-size:16px;line-height:1.35;color:var(--body);text-wrap:pretty}.big .cl{display:none}
.ongame.big .duo{--f:40px;--lg:46px}.ongame.big .duo .pt{display:block;padding-right:0}.ongame.big .duo .w{width:100%;font-size:22px;gap:8px}.big .w strong{font-size:36px;letter-spacing:-.04em;line-height:1.15}.big .ps{gap:8px;margin:2px 0 10px 52px}.big .tl{margin-bottom:12px;font-size:16px}.ongame.big .tap{top:0;bottom:auto;height:42px}.big:is(.vt,.vm) .tl{padding-right:52px}.big:has(.tap em:not(:empty)) .tl{padding-right:100px}.ongame.big .tap em{right:56px;top:50%;transform:translateY(-50%)}
[data-state]:not([data-begun]) .tl time{font-size:16px}.far time:after{content:" ET"}
.none{margin:18px 0 0;font-size:16px;color:var(--body)}`;

/** The taps. A tap moves its game to its group at once, and a second one in the same spot takes that back. The list replaces itself every 20 seconds, so all of it is put back after each refresh. When the list moves on to the next day on a page left open, last night under it is read again. Only where a game ends up is sent, a moment after the last tap. */
export const LIST_JS = `{${COMEBACK_JS}const D=document.getElementById("days"),S=D.querySelector(".last"),L=document.getElementById("live"),mine={},wait={},was={},nights={};let failed=false;
${DAYS_JS}
// times are New York's: say so only on a phone that is somewhere else
D.classList.toggle("far",(d=>d.toLocaleString("en-US")!==d.toLocaleString("en-US",{timeZone:"America/New_York"}))(new Date()));
// orange or not without this person's own tap (the other one's, then our pick), and with it: the same rule as lit() above
const rest=({x,p})=>x==="0"?p==="1":x==="1",lit=r=>r.dataset.v==="0"?rest(r.dataset):r.dataset.v==="1";
// Where every game stands follows its ball: under Watch or among the rest, at the place the server wrote on it, with the headings that go with that. m is the game just tapped, the only one that is moved then
const key=r=>+(lit(r)?r.dataset.on:r.dataset.off),heads=${HEADS_JS},line=${LINE_JS},sort=m=>{const f=L.firstElementChild,all=f?[...f.querySelectorAll(":scope>.vt[data-on]")]:[],T=f?.querySelector(":scope>template[data-heads]");if(!all.length||!T)return;const l=[...all].sort((a,b)=>key(a)-key(b)),next=e=>{do e=e.nextElementSibling;while(e.matches("[data-head]"));return e};
if(m?.dataset.on){const i=l.indexOf(m),to=l[i+1]||T;if(next(m)!==to)to.before(m)}for(let i=l.length-1;i>=0;i--){const to=l[i+1]||T;if(next(l[i])!==to)to.before(l[i])}
const n=[0,0,0,0,0,0],first=[];l.forEach(r=>{const k=Math.floor(key(r)/1000);n[k]++||(first[k]=r);r.classList.toggle("wa",k<3);r.classList.toggle("big",!k)});const names=heads(n,!f.hasAttribute("data-begun")),used=new Set();const H=f.querySelector("[data-line]"),z=H?.closest(".zh");if(H){const two=first[0]?[...first[0].querySelectorAll(".duo .w b")].map(x=>x.textContent).join(" and "):"",[t,p]=line(n,JSON.parse(H.dataset.line),two),was=z?.querySelector(".lion")?.dataset.pose||"";if(H.textContent!==t)H.textContent=t;if(z&&p!==was){const e=p&&[...T.content.children].find(x=>x.querySelector?.('[data-pose="'+p+'"]'));z.querySelectorAll(".lion").forEach(x=>x.remove());z.setAttribute("style",e?e.getAttribute("style"):"--cw:0px;--fl:9.8px");if(e)z.append(...[...e.querySelectorAll(".lion")].map(x=>x.cloneNode(true)))}}n.forEach((c,k)=>{if(!c||!names[k])return;const q=":scope>[data-head="+names[k]+"]",h=f.querySelector(q)||[...T.content.children].find(x=>x.dataset.head===names[k])?.cloneNode(true);if(h){used.add(h);if(first[k].previousElementSibling!==h)first[k].before(h)}});f.querySelectorAll(":scope>[data-head]").forEach(h=>{if(!used.has(h))h.remove()})};
const show=m=>{const ahead=!!L.querySelector("[data-ahead]"),nt=L.firstElementChild?.dataset.night;if(!ahead)delete L.dataset.day;if(nt&&!ahead&&nt!==S.dataset.b){S.dataset.b=nt;fetch("/"+location.search,{cache:"no-store"}).then(r=>r.ok?r.text():Promise.reject()).then(t=>{S.innerHTML=new DOMParser().parseFromString(t,"text/html").querySelector(".last").innerHTML;back.fit()}).catch(()=>{S.dataset.b="0"})}
const all=D.querySelectorAll(".vt");all.forEach(r=>{const p=mine[r.dataset.g];if(p&&p.till>Date.now())r.dataset.v=p.v;const {v,x,me,by,g}=r.dataset,on=lit(r),b=r.querySelector("[data-tap]");
// one that was orange during this visit stays, so the same spot can be tapped again on a finished game
if(on)was[g]=1;r.classList.toggle("lit",on);b.setAttribute("aria-pressed",String(on));b.classList.toggle("hit",on);b.classList.toggle("was",!!was[g]);b.lastElementChild.textContent=!on?"":v==="1"?me:v==="0"&&x==="1"?by:""});sort(m);
const y=document.getElementById("yp");if(y)y.textContent=failed?"Couldn’t save that tap. Try again.":""};
${CAL_JS}
const post=(g,o)=>fetch("/api/taps",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:g,tap:mine[g].v}),...o});
const send=async(g,was)=>{const v=mine[g].v;try{const r=await post(g);if(r.status===401){location.href="/";return}if(!r.ok)throw 0;if(mine[g].v===v)mine[g].till=Date.now()+3e4}catch(e){if(mine[g].v!==v)return;mine[g]={v:was,till:Date.now()+3e4};failed=true;setTimeout(()=>{failed=false;show()},6e3);show()}};
// a tap: the ball changes and the game is carried to its place (motion.carry). A second tap in the same spot right after takes the first one back, whatever has moved under the thumb by then: another game's ball, a heading, or a link that would have opened a game
let last=null;const flip=r=>{const g=r.dataset.g,v=+r.dataset.v,to=!lit(r),n=rest(r.dataset)===to?0:to?1:-1,was=wait[g]?wait[g].was:v;failed=false;mine[g]={v:n,till:Infinity};if(wait[g])clearTimeout(wait[g].id);wait[g]={was,id:setTimeout(()=>{delete wait[g];if(mine[g].v===was)mine[g].till=0;else send(g,was)},900)};motion.carry(r,()=>[...L.firstElementChild.children,S],()=>show(r),to)};
D.addEventListener("click",e=>{const b=e.target.closest("[data-tap]"),r=b&&b.closest(".vt"),l=last;if(l&&l.r!==r&&l.r.isConnected&&e.detail&&Date.now()-l.at<700&&Math.hypot(e.clientX-l.x,e.clientY-l.y)<26){e.preventDefault();e.stopPropagation();last=null;flip(l.r)}else if(b){flip(r);last={r,at:Date.now(),x:e.clientX,y:e.clientY}}},true);
D.addEventListener("click",e=>{const c=e.target.closest("[data-cal]");if(c){c.nextElementSibling.innerHTML=calendar(c.dataset.cal);requestAnimationFrame(()=>{const s=document.querySelector("#tb>div"),m=s?.querySelector(".cm [aria-current]")?.closest(".cm").previousElementSibling;if(m)s.scrollTop=m.offsetTop-s.querySelector(".cw").offsetHeight-8})}
const b=e.target.closest(".dayo [data-day]");if(b)pick(b.dataset.day)});
// a day tapped on the calendar: it goes, and the page is at its top with that day
when(document,"click",e=>{const b=e.target.closest?.("#tb .cm button");if(!b)return;shut();later(b.dataset.day)});
// opening the tab again is about tonight; going back to it finds the night that was left
const home=()=>{if(L.dataset.day)pick(nowDay(),true)};L.closest("main").addEventListener("opened",home);
const more=()=>fetch("/api/live/week",{cache:"no-store"}).then(r=>r.ok?r.json():{}).then(j=>{Object.assign(nights,j)}).catch(()=>{});
// last night is the one most looked at: here before it is asked for
const eve=()=>{const d=L.querySelector(".dayl")?.dataset.eve;if(d)fetch("/api/live/board?day="+d,{cache:"no-store"}).then(r=>r.ok?r.text():"").then(h=>{if(h.includes("data-past"))nights[d]=h}).catch(()=>{})};if(nowDay()){more();eve()}
// back with an account: the ball that asked for it is marked as theirs, once its row is on the page (it may be on a later day)
if(D.querySelector("[data-tap]")||nowDay())try{const h=JSON.parse(localStorage.getItem("nbaBall")||"null");if(h&&h.g&&typeof signIn==="undefined"){localStorage.removeItem("nbaBall");if(Date.now()-h.at<9e5){const end=Date.now()+8e3,mark=()=>{const r=D.querySelector('.vt[data-g="'+h.g+'"]');if(!r){if(Date.now()<end)setTimeout(mark,200);return}if(r.dataset.v==="0"){mine[h.g]={v:1,till:Infinity};send(h.g,0);show();motion.bounce(r.querySelector(".mb"))}};if(h.day)pick(h.day,true);mark()}}}catch(e){}
when(window,"pagehide",()=>{for(const g in wait){clearTimeout(wait[g].id);if(mine[g].v!==wait[g].was)post(g,{keepalive:true}).catch(()=>{});mine[g].till=Date.now()+3e4;delete wait[g]}});
// back after a while: home is about tonight again
let left=0;when(document,"visibilitychange",()=>{if(document.hidden)left=Date.now();else if(L.dataset.day&&left&&Date.now()-left>18e5)home()});
new MutationObserver(()=>{show();back.fit();lineAgain()}).observe(L,{childList:true});show();back.fit();lineAgain()}`;
