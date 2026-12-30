/**
 * The list of games on home. Before the first tip the good ones come first, in time order, then the rest (Daston, Dec 30 2026: "when you land on home page in morning you know what the good games are in front of ya that night (in time order), and then the rest"),
 * in the same shape a game keeps once it is on. Every row has each team's stars, in or out.
 * ONE MARK PER GAME (Daston, Dec 28 2026: "There only should be like one marking of whether something is worth watching or not"): Lion's ball, orange = worth watching, empty = not. Our picks arrive orange, one tap turns any game on or off, and
 * a second tap in the same spot takes it back. The group on top reads that one mark (`lit`). A game without it is a normal row, never faded: most games have none, and he didn't want home "to look like a bugged home screen". A name under it says a person tapped it; no name means it is our pick.
 * It stays on the game before, during and after it, in the same spot. A finished game nobody tapped shows none.
 * Our picks come from src/picks.ts, the stars (biggest first, never re-sorted here) from src/stars.ts, and what a tap teaches from src/taps.ts. This file only draws.
 */
import { COMEBACK_JS } from "./comeback";
import { alsoOf, firstOf, groupsOf, nowOf, type Groups, type Placed } from "./gamenow";
import { normBare } from "../stats/src/links";
import { isHome } from "./house";
import type { HurtTap } from "./hurtcard";
import type { GameRow, LiveGame } from "./live";
import { isOurs, type Today } from "./picks";
import type { Star } from "./stars";
import { lionHead, lionMark, type Pose } from "./lion";
import { inksOf, nick } from "./rows";
import { esc, opens, teamDot } from "./ui";
import { CAL_JS } from "./week";
import { tvChips } from "./watch";

const NY = "America/New_York";
/** "7:00". Morning games say AM; everything else on the list is PM. */
export const tipShort = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: NY }).replace(/\s*PM$/, "");

/** A star who is out or in doubt is a button to his injury, when `tap` knows it. */
const starList = (l: Star[], tap: HurtTap = (_, x) => x) => l.map((s) => (s.playing === "out" ? tap(s.pid, `<s>${esc(s.short)}<u> out</u></s>`) : s.playing === "playing" ? `<span>${esc(s.short)}</span>` : tap(s.pid, `<i>${esc(s.short)}${s.playing === "doubtful" ? " doubtful" : "?"}</i>`))).join(", ");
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
    attrs: ` data-g="${esc(g.id)}" data-p="${ours ? 1 : 0}" data-v="${last?.[0] === who ? last[1] : 0}" data-me="${nameOf(who)}" data-x="${other?.[1] ?? 0}" data-by="${other ? nameOf(other[0]) : ""}" data-b="${today?.big?.has(g.id) ? 1 : 0}"` };
}
/** One team of a game that hasn't started, with its stars beside it. */
export const tipLine = (g: Pick<GameRow, "home" | "away">, s: "home" | "away", stars: Star[], record = "", tap?: HurtTap) => `<span class="pt"><span class="w">${teamDot(inksOf(g)[s])}<b>${esc(nick(g[s]))}</b>${record ? `<small>${esc(record)}</small>` : ""}</span><span class="ps">${starList(stars, tap)}</span></span>`;
type Full = Map<string, Pick<LiveGame, "why" | "players">>;
/** A team's stars in a game that has started. The box score beats the injury report: someone with minutes is playing, and someone without any after a quarter isn't. */
export function starsIn(g: GameRow, s: "home" | "away", today: Today | null, full: Full): Star[] {
  const l = today?.stars[g[s].id] ?? [], f = full.get(g.id), box = f?.players.filter((p) => p.side === s && p.min > 0) ?? []; if (!box.length) return l;
  const in_ = new Set(box.map((p) => normBare(p.full))), known = g.state === "post" || (f!.why?.diff.at(-1)?.x ?? 0) >= 720;
  return l.map((m) => (in_.has(normBare(m.name)) ? { ...m, playing: "playing" } : known ? { ...m, playing: "out" } : m));
}
/** ESPN's "10:01 - 4th" as "4th, 10:01". A quarter that just ran out ("0.0 - 1st") reads as its break does: "End 1st", "Half". */
export const clockOf = (g: GameRow) => (g.state === "post" ? g.detail.replace("/", ", ") || "Final" : g.detail.trim().replace(/^0?:?0?0(?:\.0)? - (.+)$/, (_, q: string) => (q === "2nd" ? "Half" : `End ${q}`)).replace(/^(.+?) - (.+)$/, "$2, $1").replace(/^halftime$/i, "Half").replace(/^end of /i, "End "));
const score = (g: Pick<GameRow, "home" | "away">, s: "home" | "away") => `<strong${g[s].score < g[s === "home" ? "away" : "home"].score ? ' class="lo"' : ""}>${g[s].score}</strong>`;

/** Both teams of a game that has started, home on the bottom: the score, then each team's stars, crossed out when not playing. Every list of games is made of this, tonight's and an earlier night's (Daston, Dec 29 2026: "I don't like seeing games without knowing the stars info on them"). */
export function bothTeams(g: Pick<GameRow, "id" | "state" | "home" | "away">, stars: (s: "home" | "away") => Star[], tap?: HurtTap): string {
  const ink = inksOf(g), team = (s: "home" | "away") => `<span class="pt"><span class="w">${teamDot(ink[s])}<b>${esc(nick(g[s]))}</b>${score(g, s)}</span><span class="ps">${starList(stars(s), tap)}</span></span>`;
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
/**
 * Before the first tip, and on a later night of the week: Worth watching, then the rest, both in time order. Lion stands over the first group, and sleeps over the whole list when no ball is orange.
 * Once a game has started: Watch (on now, then later tonight), what else is on now, what else is later, what is finished. His pick "2. Watch, then also on now" of three tighter pages, Dec 29 2026, after "ordering and UI was shit".
 * EVERY GAME HAS ONE SHAPE: a line with the clock or tip time, what stands out and the channel, then the two teams with their stars. The words never repeat the score under them, and Lion is there once.
 * It has to work for someone who never tapped a game, so our picks stand in. What is said about a game, its group and the order come from src/gamenow.ts. No graphs here: they are on each game's page.
 * Once every game is over it is about surprises again: Unexpected, then Went as expected, as Last night has it.
 * A visitor's groups come from our picks alone: where Daston and Deanna tapped must not show through which games sit under Watch.
 * A TAP ON A BALL MOVES THE GAME AT ONCE (Daston, Dec 30 2026, "Glides", then "2. Set down"): LIST_JS puts it where this function would. So that both say the same, each row carries its two places, `data-on` under Watch and `data-off` among the rest
 * (group x 1000 + its place there), and the page every heading it may need, by name (`data-head`, `HEADS`). After a tap the page never waits for the server to know where a game goes.
 */
export function gameGroups(games: GameRow[], today: Today | null, full: Full, who: string | null): string {
  const { s, sure } = placeAll(games, today, full, who), also = alsoOf(s), watch = s.live.length + s.later.length > 0, link = !today?.ahead || today.opens, over = games.every((g) => g.state === "post"), morning = games.every((g) => g.state === "pre"); // a later night's games have no page yet
  // where each game goes: 0 Watch and on now, 1 Watch later, 2 also on now, 3 also later, 4 finished. The order inside each is that of groupsOf and alsoOf
  const every = [...s.live, ...s.later, ...s.odd, ...s.usual, ...s.rest, ...s.also].sort((a, b) => a.g.start.localeCompare(b.g.start) || a.g.id.localeCompare(b.g.id)), kind = (x: Placed<GameRow>) => (x.now?.odd ? 0 : x.now?.odd === false ? 1 : 2);
  const spot = (x: Placed<GameRow>): [number, number] => { const i = every.indexOf(x), rank = firstOf(x) * 300 + kind(x) * 100 + i; return x.g.state === "pre" ? [1000 + i, 3000 + i] : x.g.state === "in" ? [i, 2000 + rank] : [4000 + rank, 4000 + rank]; };
  const head = (h: string, t: string, pose?: Pose) => (pose ? lionHead(t, pose).replace(">", ` data-head="${h}">`) : `<h2 class="gh" data-head="${h}">${t}</h2>`);
  const card = (wa: boolean) => (x: Placed<GameRow>) => { const { g, now, dark } = x, [on, off] = spot(x);
    const pre = g.state === "pre", ours = pre ? isOurs(g, today?.picks, games.length) : sure(g), t = ball(g, ours, today, who), tv = tvChips(g), where = g.state === "post" ? "" : dark ? "Can’t watch in New York" : tv.national ? tv.chips.join(", ") : "";
    const say = pre ? (ours ? today!.picks.get(g.id)!.news : "") : now?.tag, stars = (t: "home" | "away") => starsIn(g, t, today, full), team = (t: "home" | "away") => tipLine(g, t, stars(t), g[t].record, today?.hurt);
    const top = `<span class="tl">${pre ? `<time datetime="${esc(g.start)}">${esc(tipShort(g.start))}</time>` : `<b>${esc(clockOf(g))}</b>`}${say ? ` <em>${esc(say)}</em>` : ""}${where ? ` ${esc(where)}` : ""}</span>`;
    return `<div class="ongame${pre ? " pre" : ""}${wa ? " wa" : ""}${t.cls}"${t.attrs}${who && !over ? ` data-on="${on}" data-off="${off}"` : ""}><div class="wc${link ? " hasgo" : ""}">${link ? go(g) : ""}${top}${pre ? `<span class="duo">${team("away")}${team("home")}</span>` : bothTeams(g, stars, today?.hurt)}</div>${t.html}</div>`; };
  const list = (l: Placed<GameRow>[], wa = false) => l.map(card(wa)).join(""), group = (t: string, l: Placed<GameRow>[], pose?: Pose) => (l.length ? (pose ? lionHead(t, pose) : `<h2 class="gh">${t}</h2>`) + list(l) : "");
  if (over) return `${group("Unexpected", s.odd, "sniff")}${!s.odd.length && s.usual.length ? `<p class="none">Nothing unexpected.</p>` : ""}${group("Went as expected", s.usual, "nap")}${group(s.odd.length || s.usual.length ? "Other games" : "Finished", s.rest)}`;
  // with nothing to watch Lion says how the rest is going instead, and without anything to judge by she isn't there
  const on = every.filter((x) => x.g.state === "in"), pose: Pose | undefined = on.some((x) => x.now?.odd) ? "sniff" : on.some((x) => x.now?.odd === false) ? "nap" : undefined;
  const heads: Record<string, string> = morning ? { w: head("w", "Worth watching", "watch"), n: today?.picks.size ? head("n", "Nothing big today", "nap") : "", a: head("a", alsoWhen(games, s.also.map((x) => x.g), today)) }
    : { w: head("w", "Watch", "watch"), on2: head("on2", "Also on now"), on1: head("on1", "On now"), on0: head("on0", "On now", pose), l2: head("l2", "Also later"), l1: head("l1", "Later"), f: head("f", "Finished") };
  const names = HEADS([s.live.length, s.later.length, also.now.length, s.also.length, also.done.length], morning), part = (k: number, l: Placed<GameRow>[], wa = false) => (l.length ? (names[k] ? heads[names[k]] : "") + list(l, wa) : "");
  return `${part(0, s.live, true)}${part(1, s.later, true)}${part(2, also.now)}${part(3, s.also)}${part(4, also.done)}${who ? `<template data-heads>${Object.values(heads).join("")}</template>` : ""}`;
}
/** Which heading stands over each group, from how many games are in each. `HEADS_JS` is the same for the page after a tap; scripts/gamenow-test.ts holds the two together. */
export const HEADS_JS = `(n,m)=>m?["","w","",n[1]?"a":"n",""]:["w",n[0]?"":"w",n[0]?"on2":n[1]?"on1":"on0",n[1]?"l2":"l1","f"]`;
export function HEADS(n: number[], morning: boolean): string[] { return morning ? ["", "w", "", n[1] ? "a" : "n", ""] : ["w", n[0] ? "" : "w", n[0] ? "on2" : n[1] ? "on1" : "on0", n[1] ? "l2" : "l1", "f"]; }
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

/** The ball and the name under it, on home and on an earlier night. */
export const MARK_CSS = `.tap{display:flex;margin-right:-9px}.tap button,.tap>span{position:relative;width:52px;height:56px;padding:0 0 14px;display:grid;place-items:center}.tap i{display:grid;place-items:center;width:36px;height:36px}.mb{display:block}.tap :not(.hit)>i circle{fill:#fff;stroke:#8b94a3;stroke-width:6}.tap :not(.hit)>i path{stroke:#8b94a3}
.tap em{position:absolute;left:50%;bottom:1px;transform:translateX(-50%);font-style:normal;font-size:14px;line-height:16px;font-weight:600;letter-spacing:-.03em;color:var(--fg);white-space:nowrap}`;
/** A team's line with its stars beside it, on home and on an earlier night. */
export const DUO_CSS = `.pt{display:grid;grid-template-columns:126px minmax(0,1fr);gap:6px;align-items:baseline}.pt .w{font-size:16px;gap:5px}.pt .w small{font-size:14px}.ps{font-size:14px;line-height:1.35;letter-spacing:-.015em}.ps i{font-style:normal;color:var(--body)}.ps s{color:var(--mut)}.ps i,.ps s,.ps span{white-space:nowrap}.ps u{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.duo{display:block}.duo .pt{grid-template-columns:134px minmax(0,1fr);gap:12px}.duo .w{gap:6px}
@media(max-width:350px){.pt,.duo .pt{grid-template-columns:1fr;gap:0}.ps{padding-left:17px}.duo .w{width:134px}}`;
export const LIST_CSS = `#live:has([data-begun])~.last{display:none}.lnh{font-size:28px;letter-spacing:-.03em;margin:44px 0 2px}
${MARK_CSS}${DUO_CSS}.tap button{min-height:0;background:none;color:var(--mut);border-radius:12px}
.fin .tap button:not(.hit,.was){visibility:hidden}
/* only when a tap couldn't be saved: over the page, so nothing moves */
.yp{position:fixed;left:0;right:0;bottom:calc(var(--dock) + env(safe-area-inset-bottom));z-index:4;margin:0;padding:11px 18px;background:#fff;border-top:1px solid var(--line);font-size:16px;line-height:1.4;font-weight:600}.yp:empty{display:none}
/* every heading sits on the line Watch has, with or without Lion (Daston, Dec 29 2026: "I don't like lack of horizontal line separating visually like the main Lion one for Watch") */
#days h2.gh:not(.lh>*,.bf>*){min-height:0;margin:30px 0 8px;padding-bottom:3px;line-height:1.5;border-bottom:1.9px solid var(--fg)}
.ongame{position:relative;border-top:1px solid var(--line)}.gh+.ongame,.lh+.ongame{border-top-color:transparent}/* never 0: a row must not change height as it moves */.ongame .tap{position:absolute;right:0;top:14px}.wc{padding:10px 0 11px}
.tl{display:block;margin-bottom:3px;font-size:14px;line-height:1.4;color:var(--mut)}.tl :is(b,time,em){font-style:normal;font-weight:600;color:var(--fg);margin-right:4px}:is(.vt,.vm) .tl{padding-right:52px}:is(.vt,.vm) .wc .pt{padding-right:44px}
@media(min-width:351px){.ongame .duo .pt{grid-template-columns:126px minmax(0,1fr);gap:10px}}
[data-state]:not([data-begun]) .tl time{font-size:16px}.far time:after{content:" ET"}
.none{margin:18px 0 0;font-size:16px;color:var(--body)}`;

/** The taps. A tap moves its game to its group at once, and a second one in the same spot takes that back. The list replaces itself every 20 seconds, so all of it is put back after each refresh. When the list moves on to the next day on a page left open, last night under it is read again. Only where a game ends up is sent, a moment after the last tap. */
export const LIST_JS = `{${COMEBACK_JS}const D=document.getElementById("days"),S=D.querySelector(".last"),L=document.getElementById("live"),mine={},wait={},was={},cells={},nights={};let failed=false;
// times are New York's: say so only on a phone that is somewhere else
D.classList.toggle("far",(d=>d.toLocaleString("en-US")!==d.toLocaleString("en-US",{timeZone:"America/New_York"}))(new Date()));
// orange or not without this person's own tap (the other one's, then our pick), and with it: the same rule as lit() above
const rest=({x,p})=>x==="0"?p==="1":x==="1",lit=r=>r.dataset.v==="0"?rest(r.dataset):r.dataset.v==="1";
// Where every game stands follows its ball: under Watch or among the rest, at the place the server wrote on it, with the headings that go with that. m is the game just tapped, the only one that is moved then
const key=r=>+(lit(r)?r.dataset.on:r.dataset.off),heads=${HEADS_JS},sort=m=>{const f=L.firstElementChild,all=f?[...f.querySelectorAll(":scope>.vt[data-on]")]:[],T=f?.querySelector(":scope>template[data-heads]");if(!all.length||!T)return;const l=[...all].sort((a,b)=>key(a)-key(b)),next=e=>{do e=e.nextElementSibling;while(e.matches("[data-head]"));return e};
if(m?.dataset.on){const i=l.indexOf(m),to=l[i+1]||T;if(next(m)!==to)to.before(m)}for(let i=l.length-1;i>=0;i--){const to=l[i+1]||T;if(next(l[i])!==to)to.before(l[i])}
const n=[0,0,0,0,0],first=[];l.forEach(r=>{const k=Math.floor(key(r)/1000);n[k]++||(first[k]=r);r.classList.toggle("wa",k<2)});const names=heads(n,!f.hasAttribute("data-begun")),used=new Set();n.forEach((c,k)=>{if(!c||!names[k])return;const q=":scope>[data-head="+names[k]+"]",h=f.querySelector(q)||[...T.content.children].find(x=>x.dataset.head===names[k])?.cloneNode(true);if(h){used.add(h);if(first[k].previousElementSibling!==h)first[k].before(h)}});f.querySelectorAll(":scope>[data-head]").forEach(h=>{if(!used.has(h))h.remove()})};
const show=m=>{const ahead=!!L.querySelector("[data-ahead]"),nt=L.firstElementChild?.dataset.night;if(!ahead)delete L.dataset.day;if(nt&&!ahead&&nt!==S.dataset.b){S.dataset.b=nt;fetch("/"+location.search,{cache:"no-store"}).then(r=>r.ok?r.text():Promise.reject()).then(t=>{S.innerHTML=new DOMParser().parseFromString(t,"text/html").querySelector(".last").innerHTML;back.fit()}).catch(()=>{S.dataset.b="0"})}
const all=D.querySelectorAll(".vt");all.forEach(r=>{const p=mine[r.dataset.g];if(p&&p.till>Date.now())r.dataset.v=p.v;const {v,x,me,by,g}=r.dataset,on=lit(r),b=r.querySelector("[data-tap]");
// one that was orange during this visit stays, so the same spot can be tapped again on a finished game
if(on)was[g]=1;r.classList.toggle("lit",on);b.setAttribute("aria-pressed",String(on));b.classList.toggle("hit",on);b.classList.toggle("was",!!was[g]);b.lastElementChild.textContent=!on?"":v==="1"?me:v==="0"&&x==="1"?by:""});sort(m);
// the ball under this day, and under others tapped a moment ago that the server may not know yet
const ds=[...L.querySelectorAll(".ds button")],cur=ds.find(b=>b.hasAttribute("aria-current")),rows=[...all];if(cur&&rows.length){const on=rows.some(({dataset:{v,x,b}})=>v!=="0"?v==="1":x!=="0"?x==="1":b==="1"),till=Math.max(...rows.map(r=>mine[r.dataset.g]?.till||0));if(till>Date.now())cells[cur.dataset.day]={on,till:Math.min(till,Date.now()+3e4)};else delete cells[cur.dataset.day];cur.classList.toggle("k",on)}ds.forEach(b=>{const c=cells[b.dataset.day];if(c&&c.till>Date.now())b.classList.toggle("k",c.on)});
const y=document.getElementById("yp");if(y)y.textContent=failed?"Couldn’t save that tap. Try again.":""};
${CAL_JS}
const post=(g,o)=>fetch("/api/taps",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:g,tap:mine[g].v}),...o});
const send=async(g,was)=>{const v=mine[g].v;try{const r=await post(g);if(r.status===401){location.href="/";return}if(!r.ok)throw 0;if(mine[g].v===v)mine[g].till=Date.now()+3e4}catch(e){if(mine[g].v!==v)return;mine[g]={v:was,till:Date.now()+3e4};failed=true;setTimeout(()=>{failed=false;show()},6e3);show()}};
// a tap: the ball changes and the game is carried to its place (motion.carry). A second tap in the same spot right after takes the first one back, whatever has moved under the thumb by then: another game's ball, a heading, or a link that would have opened a game
let last=null;const flip=r=>{const g=r.dataset.g,v=+r.dataset.v,to=!lit(r),n=rest(r.dataset)===to?0:to?1:-1,was=wait[g]?wait[g].was:v;failed=false;mine[g]={v:n,till:Infinity};if(wait[g])clearTimeout(wait[g].id);wait[g]={was,id:setTimeout(()=>{delete wait[g];if(mine[g].v===was)mine[g].till=0;else send(g,was)},900)};motion.carry(r,()=>[...L.firstElementChild.children,S],()=>show(r),to)};
D.addEventListener("click",e=>{const b=e.target.closest("[data-tap]"),r=b&&b.closest(".vt"),l=last;if(l&&l.r!==r&&l.r.isConnected&&e.detail&&Date.now()-l.at<700&&Math.hypot(e.clientX-l.x,e.clientY-l.y)<26){e.preventDefault();e.stopPropagation();last=null;flip(l.r)}else if(b){flip(r);last={r,at:Date.now(),x:e.clientX,y:e.clientY}}},true);
// a tap on a day: that night's list, already here since the page loaded, then the newest from the server. The row of days itself is never redrawn, so the same thumb can go on to the next one
const day=()=>L.dataset.day||L.querySelector(".ds [data-now]")?.dataset.day||"";
const pick=d=>{const ds=L.querySelector(".ds"),was=day(),to=ds?.querySelector('[data-day="'+d+'"]');if(!ds||d===was)return;motion.still(L);nights[was]=L.innerHTML;ds.querySelector("[aria-current]")?.removeAttribute("aria-current");to?.setAttribute("aria-current","true");L.dataset.day=to?.dataset.now===undefined?d:"";failed=false;if(nights[d]){L.innerHTML=nights[d];L.querySelector(".ds")?.replaceWith(ds)}else if(!to||to.matches(".p")){const f=L.firstElementChild,l=[...f.children],h=document.createElement("div");l.slice(l.indexOf(ds)+1).forEach(x=>x.remove());f.dataset.ahead="";if(d<ds.querySelector("[data-now]").dataset.day)f.dataset.past="";f.dataset.night=d;delete f.dataset.begun;h.className="hd dl";h.innerHTML="<h2></h2>";h.firstElementChild.textContent=new Date(d.slice(0,4),d.slice(4,6)-1,+d.slice(6)).toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"});f.append(h)/* the results are on their way */}L.dispatchEvent(new Event("day"))};
D.addEventListener("click",e=>{const c=e.target.closest("[data-cal]");if(c){c.nextElementSibling.innerHTML=calendar(c.dataset.cal);requestAnimationFrame(()=>{const s=document.getElementById("sheet"),m=s.querySelector(".cm [aria-current]")?.closest(".cm").previousElementSibling;if(m)s.scrollTop=m.offsetTop-s.querySelector(".cw").offsetHeight-32})}
const b=e.target.closest("[data-day]");if(b&&b!==L)pick(b.dataset.day)/* the row stays where it is: today is in view at either end */});
// a day tapped on the calendar: the card goes, the page is at its top and the row of days slides to it
when(document,"click",e=>{const b=e.target.closest?.("#sheet .cm button");if(!b)return;document.querySelector("#sheet .grab").click();pick(b.dataset.day);scrollTo(0,0);see(true)});
// where the row of days stands: at rest today comes first, with half of last night beside it. It stays where the thumb left it when the page renews itself, and when someone comes back to it
let sx=null;const see=slide=>{const s=L.querySelector(".ds");if(!s||!s.offsetWidth)return;s.classList.add("go");const n=s.querySelector("[data-now]"),w=n.offsetWidth;if(slide){sx=s.querySelector(".p[aria-current]")?0:n.offsetLeft-w/2;s.scrollTo({left:sx,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"instant":"smooth"})}else s.scrollLeft=sx??n.offsetLeft-w/2};
L.addEventListener("scroll",e=>{if(e.target.matches?.(".ds.go")&&e.target.isConnected)sx=e.target.scrollLeft},true);when(window,"pageshow",()=>see());when(window,"resize",()=>{sx=null;see()});
// opening the tab again is about tonight; going back to it finds the night that was left
const home=()=>{const n=L.querySelector(".ds [data-now]");if(n&&L.dataset.day){pick(n.dataset.day);see(true)}};L.closest("main").addEventListener("opened",home);
const more=()=>fetch("/api/live/week",{cache:"no-store"}).then(r=>r.ok?r.json():{}).then(j=>{Object.assign(nights,j)}).catch(()=>{});
// last night is the one most looked at: here before it is asked for
const eve=()=>{const d=L.querySelector(".ds .p")?.dataset.day;if(d)fetch("/api/live/board?day="+d,{cache:"no-store"}).then(r=>r.ok?r.text():"").then(h=>{if(h.includes("data-past"))nights[d]=h}).catch(()=>{})};if(L.querySelector(".ds")){more();eve()}
// back with an account: the ball that asked for it is marked as theirs, once its row is on the page (it may be on a later day)
if(D.querySelector("[data-tap]")||L.querySelector(".ds"))try{const h=JSON.parse(localStorage.getItem("nbaBall")||"null");if(h&&h.g&&typeof signIn==="undefined"){localStorage.removeItem("nbaBall");if(Date.now()-h.at<9e5){const end=Date.now()+8e3,mark=()=>{const r=D.querySelector('.vt[data-g="'+h.g+'"]');if(!r){if(Date.now()<end)setTimeout(mark,200);return}if(r.dataset.v==="0"){mine[h.g]={v:1,till:Infinity};send(h.g,0);show();motion.bounce(r.querySelector(".mb"))}};if(h.day)pick(h.day);mark()}}}catch(e){}
when(window,"pagehide",()=>{for(const g in wait){clearTimeout(wait[g].id);if(mine[g].v!==wait[g].was)post(g,{keepalive:true}).catch(()=>{});mine[g].till=Date.now()+3e4;delete wait[g]}});
// back after a while: home is about tonight again
let left=0;when(document,"visibilitychange",()=>{if(document.hidden)left=Date.now();else if(L.dataset.day&&left&&Date.now()-left>18e5)home()});
new MutationObserver(()=>{see();show();back.fit()}).observe(L,{childList:true});see();show();back.fit()}`;
