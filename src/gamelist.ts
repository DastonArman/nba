/**
 * The list on the Games page of what is still to come (Daston, Dec 27 2026: "look through all the games, and then we pick out the ones we might want to watch", then plan when).
 * His picks: time order, no Must watch or Skip groups, each team's stars in or out.
 * ONE MARK PER GAME (Daston, Dec 28 2026: "There only should be like one marking of whether something is worth watching or not"): Lion's ball, orange = worth watching, empty = not. Our picks arrive orange, one tap turns any game on or off, and
 * a second tap in the same spot takes it back. The count beside Lion, the "Watching:" line and the Watch group all read that one mark (`lit`). A game without it is a normal row, never faded: most games have none, and he didn't want home "to look like a bugged home screen". A name under it says a person tapped it; no name means it is our pick.
 * It stays on the game before, during and after it, in the same spot. A finished game nobody tapped shows none.
 * Our picks come from src/picks.ts, the stars (biggest first, never re-sorted here) from src/stars.ts, and what a tap teaches from src/taps.ts. This file only draws.
 */
import { COMEBACK_JS } from "./comeback";
import { alsoOf, groupsOf, nowOf, type Groups, type Placed } from "./gamenow";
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
    attrs: ` data-g="${esc(g.id)}" data-p="${ours ? 1 : 0}" data-v="${last?.[0] === who ? last[1] : 0}" data-me="${nameOf(who)}" data-x="${other?.[1] ?? 0}" data-by="${other ? nameOf(other[0]) : ""}" data-b="${today?.big?.has(g.id) ? 1 : 0}" data-t="${esc(tipShort(g.start))}" data-n="${esc(nick(g.home))}"` };
}
/** One team of a game that hasn't started, with its stars beside it. */
export const tipLine = (g: Pick<GameRow, "home" | "away">, s: "home" | "away", stars: Star[], record = "", tap?: HurtTap) => `<span class="pt"><span class="w">${teamDot(inksOf(g)[s])}<b>${esc(nick(g[s]))}</b>${record ? `<small>${esc(record)}</small>` : ""}</span><span class="ps">${starList(stars, tap)}</span></span>`;
/** One game that hasn't started: a line for each team, home on the bottom. */
function row(g: GameRow, first: boolean, today: Today | null, who: string | null, night: number): string {
  const ours = isOurs(g, today?.picks, night), news = ours ? today!.picks.get(g.id)!.news : "", tv = tvChips(g);
  const team = (s: "home" | "away") => tipLine(g, s, today?.stars[g[s].id] ?? [], g[s].record, today?.hurt);
  const why = news ? `<small>${esc(news)}</small>` : "", where = tv.cantWatch ? "Can’t watch in New York" : tv.national ? tv.chips.join(", ") : "", t = ball(g, ours, today, who);
  return `<div class="pg${first ? " ft" : ""}${t.cls}"${t.attrs}>${first ? `<time datetime="${esc(g.start)}">${esc(tipShort(g.start))}</time>` : ""}${today?.ahead && !today.opens ? `<div class="gx">${team("away")}${team("home")}</div>` : `<div class="gx hasgo">${go(g)}${team("away")}${team("home")}</div>`}${t.html}${why || where ? `<span class="pw">${why}${where ? `<small>${esc(where)}</small>` : ""}</span>` : ""}</div>`;
}

/** Before the first tip: how much of a night it is, in one look. She stands when a ball is orange and sleeps when none is. Someone who can tap gets both, one hidden, so LIST_JS can change the count at once. */
export function nightHead(games: GameRow[], today: Today | null, who: string | null): string {
  if (!today?.picks.size) return "";
  const n = games.filter((g) => lit(isOurs(g, today.picks, games.length), today.taps.get(g.id), who)).length, up = lionHead(n < games.length ? `${n} of ${games.length} worth watching` : n === 1 ? "Worth watching" : "All worth watching", "watch"), nap = lionHead("Nothing big today", "nap");
  return who ? `<div class="nh"><div data-h="1"${n ? "" : " hidden"}>${up}</div><div data-h="0"${n ? " hidden" : ""}>${nap}</div></div>` : n ? up : nap;
}
/** `bar` = the line above the bottom bar naming the games you want. Once games are on, the Watch group does that job. */
export function comingUp(games: GameRow[], today: Today | null, who: string | null, bar = true, night = games.length): string {
  const l = [...games].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id)); if (!l.length) return "";
  return `<div class="up">${l.map((g, i) => row(g, !i || l[i - 1].start !== g.start, today, who, night)).join("")}${who && bar ? `<p class="yp" id="yp" aria-live="polite"></p>` : ""}</div>`;
}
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
/** Every game in its group, and whether its ball is orange if nobody taps (`sure`). Home and the iPhone widget (src/gamewidget.ts) both read this, so they never sort a night differently. `keep` is explained at `onNow`. */
export function placeAll(games: GameRow[], today: Today | null, full: Full, who: string | null, keep: string | null = null): { s: Groups<GameRow>; sure: (g: GameRow) => boolean } {
  const kept = new Map((keep ?? "").split(",").filter((k) => /^\d{6,12}:[0-3]$/.test(k)).map((k) => [k.split(":")[0], +k.slice(-1)]));
  const place = (g: GameRow): Placed<GameRow> => { const k = kept.get(g.id), p = today?.picks.get(g.id), dark = tvChips(g).cantWatch, t = said(today?.taps.get(g.id), who), yes = t === 1, win = g.home.score > g.away.score ? "home" : "away";
    const without = g.state === "post" ? starsIn(g, win, today, full).filter((m) => m.playing === "out" && m.power >= 4).slice(0, 2).map((m) => m.short) : [];
    return { g, now: g.state === "pre" ? null : nowOf(g, full.get(g.id)?.why?.diff ?? [], today?.margins.get(g.id) ?? null, without), held: g.state === "in" && k !== undefined && k > 1 ? k === 3 : undefined, want: g.state === "pre" && k !== undefined && k < 2 ? k === 1 : t ? yes : isOurs(g, today?.picks, games.length), yes, no: t === -1, dark, score: p?.score ?? 0 }; };
  // a game on now that nobody tapped has an orange ball exactly while it is under Watch: a close finish lights it
  const s = groupsOf(games.map(place));
  // orange with nobody's tap: once someone has tapped, what our pick alone would say, so taking a tap back doesn't leave a ball that goes out by itself later
  const sure = (g: GameRow) => g.state === "in" && (said(today?.taps.get(g.id), who) ? isOurs(g, today?.picks, games.length) : s.live.some((x) => x.g === g));
  return { s, sure };
}
/**
 * Home once a game has started: Watch (on now, then later tonight), what else is on now, what else is later, what is finished. His pick "2. Watch, then also on now" of three tighter pages, Dec 29 2026, after "ordering and UI was shit".
 * EVERY GAME HAS ONE SHAPE: a line with the clock or tip time, what stands out and the channel, then the two teams with their stars. The words never repeat the score under them, and Lion is there once.
 * It has to work for someone who never tapped a game, so our picks stand in. What is said about a game, its group and the order come from src/gamenow.ts. No graphs here: they are on each game's page.
 * Once every game is over it is about surprises again: Unexpected, then Went as expected, as Last night has it.
 * A visitor's groups come from our picks alone: where Daston and Deanna tapped must not show through which games sit under Watch.
 * `keep` = games tapped during this visit ("id:1,id:0", or 3 and 2 for a game already on): each stays in the group it was tapped in (1 and 3 = under Watch), so the next refresh doesn't move it from under a thumb.
 * It moves once the page is opened again, or once the reader is back at the top with that row out of sight below (LIST_JS): he marked Spurs-Grizzlies, scrolled up to look for it and it wasn't there (Dec 29 2026).
 */
export function onNow(games: GameRow[], today: Today | null, full: Full, who: string | null, keep: string | null = null): string {
  const { s, sure } = placeAll(games, today, full, who, keep), also = alsoOf(s), watch = s.live.length + s.later.length > 0;
  const head = (t: string, pose?: Pose) => (pose ? lionHead(t, pose) : `<h2 class="gh">${t}</h2>`);
  const card = (wa: boolean) => ({ g, now, dark }: Placed<GameRow>) => {
    const pre = g.state === "pre", ours = pre ? isOurs(g, today?.picks, games.length) : sure(g), t = ball(g, ours, today, who), tv = tvChips(g), where = g.state === "post" ? "" : dark ? "Can’t watch in New York" : tv.national ? tv.chips.join(", ") : "";
    const say = pre ? (ours ? today!.picks.get(g.id)!.news : "") : now?.tag, stars = (x: "home" | "away") => starsIn(g, x, today, full), team = (x: "home" | "away") => tipLine(g, x, stars(x), g[x].record, today?.hurt);
    const top = `<span class="tl">${pre ? `<time datetime="${esc(g.start)}">${esc(tipShort(g.start))}</time>` : `<b>${esc(clockOf(g))}</b>`}${say ? ` <em>${esc(say)}</em>` : ""}${where ? ` ${esc(where)}` : ""}</span>`;
    return `<div class="ongame${pre ? " pre" : ""}${wa ? " wa" : ""}${t.cls}"${t.attrs}><div class="wc hasgo">${go(g)}${top}${pre ? `<span class="duo">${team("away")}${team("home")}</span>` : bothTeams(g, stars, today?.hurt)}</div>${t.html}</div>`; };
  const group = (t: string, l: Placed<GameRow>[], pose?: Pose, wa = false) => (l.length ? head(t, pose) + l.map(card(wa)).join("") : "");
  if (games.every((g) => g.state === "post")) return `${group("Unexpected", s.odd, "sniff")}${!s.odd.length && s.usual.length ? `<p class="none">Nothing unexpected.</p>` : ""}${group("Went as expected", s.usual, "nap")}${group(s.odd.length || s.usual.length ? "Other games" : "Finished", s.rest)}`;
  // with nothing to watch she says how the rest is going instead, and without anything to judge by she isn't there
  const pose = watch || !also.now.some((x) => x.now?.odd !== null) ? undefined : also.now.some((x) => x.now?.odd) ? "sniff" : "nap";
  return `${group("Watch", [...s.live, ...s.later], "watch", true)}${group(s.live.length ? "Also on now" : "On now", also.now, pose)}${group(s.later.length ? "Also later" : "Later", s.also)}${group("Finished", also.done)}`;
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
.pg{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;border-top:1px solid transparent;padding-bottom:7px}.pg.ft{border-top-color:var(--line)}.pg time{grid-column:1/-1;font-size:16px;font-weight:600;line-height:1.5;padding-top:9px}.pg>.gx{min-width:0;padding:7px 0 0}
.pw{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:4px;font-size:14px;line-height:1.4}.pw small{font-size:14px;color:var(--mut)}
${MARK_CSS}${DUO_CSS}.tap button{min-height:0;background:none;color:var(--mut);border-radius:12px}
.fin .tap button:not(.hit,.was){visibility:hidden}
.yp{box-sizing:border-box;height:46px;display:flex;flex-direction:column;justify-content:center;overflow:hidden;position:sticky;bottom:calc(var(--dock) + env(safe-area-inset-bottom));z-index:4;margin:0 -18px;padding:0 18px;background:#fff;border-top:1px solid var(--line);font-size:16px;line-height:1.4;color:var(--mut)}.yp>*{white-space:nowrap;overflow-x:auto;scrollbar-width:none}.yp>.more{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 40px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 40px),transparent)}.yp b{color:var(--fg);font-weight:600}
/* every heading sits on the line Watch has, with or without Lion (Daston, Dec 29 2026: "I don't like lack of horizontal line separating visually like the main Lion one for Watch") */
#days h2.gh:not(.lh>*,.bf>*){min-height:0;margin:30px 0 8px;padding-bottom:3px;line-height:1.5;border-bottom:1.9px solid var(--fg)}
.ongame{position:relative;border-top:1px solid var(--line)}.gh+.ongame,.lh+.ongame{border-top:0}.ongame .tap{position:absolute;right:0;top:14px}.wc{padding:10px 0 11px}
.tl{display:block;margin-bottom:3px;font-size:14px;line-height:1.4;color:var(--mut)}.tl :is(b,time,em){font-style:normal;font-weight:600;color:var(--fg);margin-right:4px}:is(.vt,.vm) .tl{padding-right:52px}:is(.vt,.vm) .wc .pt{padding-right:44px}
@media(min-width:351px){.ongame .duo .pt{grid-template-columns:126px minmax(0,1fr);gap:10px}}
.far time:after{content:" ET"}
.gh+.up>.pg.ft:first-child,.nh+.up>.pg.ft:first-child,.lh+.up>.pg.ft:first-child{border-top-color:transparent}.none{margin:18px 0 0;font-size:16px;color:var(--body)}`;

/** The taps and the line of wanted games. A tap must not move or cover anything, so the same spot always undoes it (Daston, Dec 27 2026): the line rides above the bottom bar at one fixed height, empty or not (it names the games and when they start, never how long two overlap, which he found not worth showing), and scripts/tap-check.mjs taps every game to prove it. The list replaces itself every 20 seconds, so all of it is put back after each refresh. When the list moves on to the next day on a page left open, last night under it is read again. Only where a game ends up is sent, a moment after the last tap. */
export const LIST_JS = `{${COMEBACK_JS}const D=document.getElementById("days"),S=D.querySelector(".last"),L=document.getElementById("live"),mine={},wait={},was={},cells={},nights={};let failed=false;L.dataset.keep="";
// times are New York's: say so only on a phone that is somewhere else
D.classList.toggle("far",(d=>d.toLocaleString("en-US")!==d.toLocaleString("en-US",{timeZone:"America/New_York"}))(new Date()));
// orange or not without this person's own tap (the other one's, then our pick), and with it: the same rule as lit() above
const rest=({x,p})=>x==="0"?p==="1":x==="1",lit=r=>r.dataset.v==="0"?rest(r.dataset):r.dataset.v==="1";
const show=()=>{const ahead=!!L.querySelector("[data-ahead]"),nt=L.firstElementChild?.dataset.night;if(!ahead)delete L.dataset.day;if(nt&&!ahead&&nt!==S.dataset.b){S.dataset.b=nt;fetch("/"+location.search,{cache:"no-store"}).then(r=>r.ok?r.text():Promise.reject()).then(t=>{S.innerHTML=new DOMParser().parseFromString(t,"text/html").querySelector(".last").innerHTML;back.fit()}).catch(()=>{S.dataset.b="0"})}
const w=[],all=D.querySelectorAll(".vt");all.forEach(r=>{const p=mine[r.dataset.g];if(p&&p.till>Date.now())r.dataset.v=p.v;const {v,x,me,by,g}=r.dataset,on=lit(r),b=r.querySelector("[data-tap]");
// one that was orange during this visit stays, so the same spot can be tapped again on a finished game
if(on)was[g]=1;r.classList.toggle("lit",on);b.setAttribute("aria-pressed",String(on));b.classList.toggle("hit",on);b.classList.toggle("was",!!was[g]);b.lastElementChild.textContent=!on?"":v==="1"?me:v==="0"&&x==="1"?by:"";if(on)w.push({t:r.dataset.t,n:r.dataset.n})});
// the ball under this day, and under others tapped a moment ago that the server may not know yet
const ds=[...L.querySelectorAll(".ds button")],cur=ds.find(b=>b.hasAttribute("aria-current")),rows=[...all];if(cur&&rows.length){const on=rows.some(({dataset:{v,x,b}})=>v!=="0"?v==="1":x!=="0"?x==="1":b==="1"),till=Math.max(...rows.map(r=>mine[r.dataset.g]?.till||0));if(till>Date.now())cells[cur.dataset.day]={on,till:Math.min(till,Date.now()+3e4)};else delete cells[cur.dataset.day];cur.classList.toggle("k",on)}ds.forEach(b=>{const c=cells[b.dataset.day];if(c&&c.till>Date.now())b.classList.toggle("k",c.on)});
const nh=D.querySelector(".nh");if(nh){const n=w.length,N=all.length;nh.querySelectorAll("[data-h]").forEach(h=>{h.hidden=(h.dataset.h==="1")!==n>0});if(n)nh.querySelector('[data-h="1"] h2').textContent=n<N?n+" of "+N+" worth watching":n===1?"Worth watching":"All worth watching"}
const y=document.getElementById("yp");if(!y)return;if(L.querySelector("[data-past]")){y.textContent="";return}const say=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;y.append(e);const m=()=>e.classList.toggle("more",e.scrollWidth-e.clientWidth-e.scrollLeft>2);m();e.onscroll=m};y.textContent="";
if(failed)return say("span","Couldn’t save that tap. Try again.");if(!w.length)return say("span","Tap a ball to mark a game to watch.");
say("b","Watching: "+w.map(x=>x.n+" "+x.t).join(", "));};
${CAL_JS}
const post=(g,o)=>fetch("/api/taps",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:g,tap:mine[g].v}),...o});
const send=async(g,was)=>{const v=mine[g].v;try{const r=await post(g);if(r.status===401){location.href="/";return}if(!r.ok)throw 0;if(mine[g].v===v)mine[g].till=Date.now()+3e4}catch(e){if(mine[g].v!==v)return;mine[g]={v:was,till:Date.now()+3e4};failed=true;show()}};
D.addEventListener("click",e=>{const b=e.target.closest("[data-tap]");if(!b)return;const r=b.closest(".vt"),g=r.dataset.g,v=+r.dataset.v,to=!lit(r),n=rest(r.dataset)===to?0:to?1:-1,was=wait[g]?wait[g].was:v;failed=false;mine[g]={v:n,till:Infinity};if(!L.dataset.keep.includes(g)&&L.querySelector(".ongame")&&!r.matches(".fin"))L.dataset.keep+=(L.dataset.keep?",":"")+g+":"+((r.matches(".ongame:not(.pre)")?2:0)+(r.matches(".wa")?1:0));if(wait[g])clearTimeout(wait[g].id);wait[g]={was,id:setTimeout(()=>{delete wait[g];if(mine[g].v===was)mine[g].till=0;else send(g,was)},900)};show();if(to)motion.bounce(b.querySelector(".mb"))});
// a tap on a day: that night's list, already here since the page loaded, then the newest from the server. The row of days itself is never redrawn, so the same thumb can go on to the next one
const day=()=>L.dataset.day||L.querySelector(".ds [data-now]")?.dataset.day||"";
const pick=d=>{const ds=L.querySelector(".ds"),was=day(),to=ds?.querySelector('[data-day="'+d+'"]');if(!ds||d===was||!to&&d>was&&!L.dataset.day)return;nights[was]=L.innerHTML;ds.querySelector("[aria-current]")?.removeAttribute("aria-current");to?.setAttribute("aria-current","true");L.dataset.day=to?.dataset.now===undefined?d:"";failed=false;if(nights[d]){L.innerHTML=nights[d];L.querySelector(".ds")?.replaceWith(ds)}else if(!to||to.matches(".p")){const f=L.firstElementChild,l=[...f.children],h=document.createElement("div");l.slice(l.indexOf(ds)+1).forEach(x=>x.remove());f.dataset.ahead=f.dataset.past="";f.dataset.night=d;delete f.dataset.begun;h.className="hd dl";h.innerHTML="<h2></h2>";h.firstElementChild.textContent=new Date(d.slice(0,4),d.slice(4,6)-1,+d.slice(6)).toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"});f.append(h)/* the results are on their way */}L.dispatchEvent(new Event("day"))};
D.addEventListener("click",e=>{const c=e.target.closest("[data-cal]");if(c){c.nextElementSibling.innerHTML=calendar(c.dataset.cal);requestAnimationFrame(()=>{const s=document.getElementById("sheet"),m=s.querySelector(".cm [aria-current]")?.closest(".cm").previousElementSibling;if(m)s.scrollTop=m.offsetTop-s.querySelector(".cw").offsetHeight-32})}
const b=e.target.closest("[data-day]");if(b&&b!==L){pick(b.dataset.day);if(!b.closest(".ds"))see(true)/* a tap in the row itself moves nothing */}});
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
when(window,"pagehide",()=>{for(const g in wait){clearTimeout(wait[g].id);if(mine[g].v!==wait[g].was)post(g,{keepalive:true}).catch(()=>{});mine[g].till=Date.now()+3e4;delete wait[g]}L.dataset.keep=""});
// back at the top, with a marked game out of sight below: it goes where it belongs now. Nothing on the screen but the Watch group changes, and only once the tap is saved
let up=0;const settle=()=>{clearTimeout(up);if(scrollY>40||!L.dataset.keep)return;const l=L.dataset.keep.split(","),far=k=>{const r=L.querySelector('.vt[data-g="'+k.split(":")[0]+'"]');return!r||r.getBoundingClientRect().top>innerHeight},busy=k=>{const g=k.split(":")[0];return!!wait[g]||mine[g]?.till===Infinity},go=l.filter(k=>far(k)&&!busy(k));
if(l.some(k=>far(k)&&busy(k)))up=setTimeout(settle,500);if(go.length){L.dataset.keep=l.filter(k=>!go.includes(k)).join(",");L.dispatchEvent(new Event("day"))}};when(window,"scroll",()=>{clearTimeout(up);if(L.dataset.keep)up=setTimeout(settle,500)});
// back after a while: home is about tonight again
let left=0;when(document,"visibilitychange",()=>{if(document.hidden){L.dataset.keep="";left=Date.now()}else if(L.dataset.day&&left&&Date.now()-left>18e5)home()});
new MutationObserver(()=>{see();show();back.fit()}).observe(L,{childList:true});see();show();back.fit()}`;
