/**
 * The week ahead on home: which of the next seven nights to keep free, and for which games. His pick "Days on top" (Dec 29 2026): seven days across the top of home, a ball under a night to keep free, a tap shows that night's games in the usual list.
 * The usual picks (src/picks.ts) mark a few games every night, so they can't tell one night from another. A night is worth keeping free when it has a game scoring `KEEP` or more, and only the best `MOST` nights of the seven get a ball.
 * Checked on 66 past nights of this season: 85 marks about 3 nights of 7 with that day's injuries, but 6 of 7 when everyone is healthy, hence the limit. Both are set by hand: an estimate.
 * A game is rated days ahead as it is on the night: the same margin (`paperOf`), stars and learned weights, with each team as `readNow` has it and hurt players as `laterOf` reads their notes. Tonight's own come from `todaysPicks`, so the ball under today never disagrees with the list below it.
 * A tap counts here too: a game someone wants to watch puts a ball under its night, one they turned off takes it away. $0: database reads.
 */
import type { Env } from "./ingest";
import { lit } from "./gamelist";
import { lionMark } from "./lion";
import { nightOf, type GameRow } from "./live";
import { paperOf } from "./livepack";
import { laterNights, seasonNight, weekGames } from "./nextgame";
import { isOurs, pickGames, todaysPicks, type Outlook, type Pick, type Today } from "./picks";
import { todaysStars, type Star } from "./stars";
import { learnedNow, tapsFrom, type Learned } from "./taps";
import { HOME } from "./teamrating";
import { readNow, type TeamsNow } from "./teamsnow";
import { esc } from "./ui";

const dashed = (night: string) => `${night.slice(0, 4)}-${night.slice(4, 6)}-${night.slice(6)}`, ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
export const KEEP = 85, MOST = 4, SHOWN = 7;
/** What the row of days needs: small, because home reads it every 20 seconds. `big` = games worth keeping the night free for. */
export interface Strip { at: string; nights: { night: string; ids: string[]; big: string[] }[]; /** Nights with a finished game saved, newest first: what the calendar opens */ past?: string[]; /** nights with games to come, to the end of the season, the week's own included */ next?: string[] }
/** The nights after today, ready to draw. */
export interface Ahead { at: string; report: string | null; stars: Record<string, Star[]>; nights: { night: string; games: GameRow[]; picks: [string, Pick][] }[] }
const STRIP = "week:strip", AHEAD = "week:ahead", OLD = 3 * 3600_000;

/** A game some days from now. Null when a team's strength isn't known: it is then rated from its record. */
export function outlookAhead(g: GameRow, d: TeamsNow | null, eve: Set<string>): Outlook | null {
  const side = (s: "home" | "away") => { const t = d?.teams.find((x) => x.abbr === g[s].abbr); return t && { rating: t.full, b2b: eve.has(g[s].id), men: t.men.map((m) => ({ name: m.name, avail: m.later ?? m.avail, worth: m.worth, played: 1 })) }; };
  const home = side("home"), away = side("away"); if (!home || !away) return null;
  const p = paperOf(away, home, HOME), of = (s: "home" | "away") => ({ full: p.sides[s].rating, tonight: p.sides[s].rating - p.lost[s] });
  return { margin: p.margin, home: of("home"), away: of("away") };
}
/** Which games of these nights are worth keeping a night free for: the best nights only. */
export function bigGames(nights: { games: GameRow[]; picks: Map<string, Pick> }[]): Set<string> {
  const good = nights.map((n) => n.games.filter((g) => isOurs(g, n.picks, n.games.length) && n.picks.get(g.id)!.score >= KEEP).map((g) => ({ id: g.id, score: n.picks.get(g.id)!.score })));
  return new Set(good.filter((l) => l.length).sort((a, b) => Math.max(...b.map((x) => x.score)) - Math.max(...a.map((x) => x.score))).slice(0, MOST).flat().map((x) => x.id));
}
export const starsLater = (teams: Record<string, Star[]>): Record<string, Star[]> => Object.fromEntries(Object.entries(teams).map(([t, l]) => [t, l.map(({ later, ...s }) => ({ ...s, playing: later ?? s.playing }))]));

/** Every ten minutes, from what other jobs saved. Reads no site. */
export async function weekTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 10 !== 6) return false;
  const [week, stars, teams] = await Promise.all([weekGames(env, now), todaysStars(env, now), readNow(env, now)]); if (!week || !stars) return false; // the last one stays until it is too old to trust
  const tonight = nightOf(now), i0 = week.nights.findIndex((n) => n.night >= tonight); // finished or not, tonight stays first until 6 AM
  if (i0 < 0) return false;
  const later = starsLater(stars.teams), ids = week.nights.flatMap((n) => n.games.map((g) => g.id)), learned: Learned = await learnedNow(env, ids, tonight);
  const nights = await Promise.all(week.nights.slice(i0).map(async ({ night, games }, i) => {
    if (!i) return { night, games, picks: games.length ? (await todaysPicks(env, games, now, "home")).picks : new Map<string, Pick>() };
    const eve = new Set(week.nights[i0 + i - 1].games.flatMap((g) => [g.home.id, g.away.id])), look = new Map(games.flatMap((g) => { const o = outlookAhead(g, teams, eve); return o ? [[g.id, o] as const] : []; }));
    return { night, games, picks: pickGames(games, later, look, learned) };
  }));
  const past = (await env.DB.prepare("SELECT DISTINCT night FROM game_reports WHERE status = 'ok' AND night < ? ORDER BY night DESC LIMIT 300").bind(dashed(week.nights[i0].night)).all<{ night: string }>().catch((e) => { console.warn("past nights:", e); return { results: [] as { night: string }[] }; })).results.map((x) => x.night.replace(/-/g, ""));
  const last = nights.at(-1)!.night, next = [...nights.slice(1).filter((n) => n.games.length).map((n) => n.night), ...(await laterNights(env, last).catch((e) => { console.warn("the rest of the season:", e); return [] as string[]; }))];
  const big = bigGames(nights.slice(0, SHOWN)), at = now.toISOString();
  const strip: Strip = { at, past, next, nights: nights.map((n) => ({ night: n.night, ids: n.games.map((g) => g.id), big: n.games.filter((g) => big.has(g.id)).map((g) => g.id) })) }, ahead: Ahead = { at, report: stars.report, stars: later, nights: nights.map((n) => ({ ...n, picks: [...n.picks] })) };
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?), (?, ?)").bind(STRIP, JSON.stringify(strip), AHEAD, JSON.stringify(ahead)).run();
  return true;
}
async function read<T extends { at: string }>(env: Env, key: string, now: Date): Promise<T | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(key).first<{ value: string }>(), d = r ? (JSON.parse(r.value) as T) : null;
  return d && +now - Date.parse(d.at) < OLD ? d : null;
}
export interface Week { strip: Strip; taps: Today["taps"] }
/** Null when it stopped being renewed: home then has no row of days, as before. */
export async function readWeek(env: Env, now: Date, owner: string): Promise<Week | null> {
  const [strip, taps] = await Promise.all([read<Strip>(env, STRIP, now), tapsFrom(env, nightOf(now), owner)]); return strip && { strip, taps };
}
export const readAhead = (env: Env, now = new Date()) => read<Ahead>(env, AHEAD, now);
/**
 * A night after the saved week, worked out when it is opened: the same list, rated the same way. Weeks ahead an injury report says little, so whoever is out today is a question mark, only a man done for the season is out, and nobody else is marked.
 * Records are today's, from the week's own games: a night this far away is read once a day.
 */
export async function farAhead(env: Env, a: Ahead, night: string, now = new Date()): Promise<Ahead | null> {
  if (night <= a.nights.at(-1)!.night) return null;
  const [n, stars, teams] = await Promise.all([seasonNight(env, night), todaysStars(env, now), readNow(env, now)]); if (!n?.games.length) return null;
  const record = new Map(a.nights.flatMap((x) => x.games.flatMap((g) => [g.home, g.away].map((t) => [t.id, t.record] as const)))), games = n.games.map((g) => ({ ...g, home: { ...g.home, record: record.get(g.home.id) ?? g.home.record }, away: { ...g.away, record: record.get(g.away.id) ?? g.away.record } }));
  const far = starsFar(stars?.teams ?? {}), men: TeamsNow | null = teams && { ...teams, teams: teams.teams.map((t) => ({ ...t, men: t.men.map((m) => ({ ...m, later: m.gone ? "out" as const : (m.later ?? m.avail) === "out" ? "questionable" as const : "probable" as const })) })) };
  const look = new Map(games.flatMap((g) => { const o = outlookAhead(g, men, n.eve); return o ? [[g.id, o] as const] : []; })), picks = pickGames(games, far, look, await learnedNow(env, games.map((g) => g.id), nightOf(now)));
  return { at: now.toISOString(), report: stars?.report ?? null, stars: far, nights: [{ night, games, picks: [...picks] }] };
}
export const starsFar = (teams: Record<string, Star[]>): Record<string, Star[]> => Object.fromEntries(Object.entries(teams).map(([t, l]) => [t, l.map(({ later, ...s }) => ({ ...s, playing: s.gone ? "out" as const : (later ?? s.playing) === "out" ? "maybe" as const : "playing" as const }))]));
/** One later night as the list wants it. */
export function aheadOf(a: Ahead, w: Week, night: string): { games: GameRow[]; today: Today } | null {
  const n = a.nights.find((x) => x.night === night); if (!n) return null;
  return { games: n.games, today: { picks: new Map(n.picks), stars: a.stars, report: a.report, taps: w.taps, margins: new Map(), big: bigOf(w), ahead: true } };
}
/** Whether a night has its own place in the row of days. */
export const inRow = (w: Week, from: string, night: string) => w.strip.nights.filter((n) => n.night >= from).slice(0, SHOWN).some((n) => n.night === night);
export const bigOf = (w: Week) => new Set(w.strip.nights.flatMap((n) => n.big));

const at12 = (night: string) => new Date(`${dashed(night)}T12:00:00Z`);
const day = (night: string, o: Intl.DateTimeFormatOptions) => at12(night).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
/** The nights gone by this season with games, oldest first, up to the one before `from`. A month without any (the summer) ends the list. */
export function pastNights(w: Week | null, from: string): string[] {
  const had = [...new Set([...(w?.strip.past ?? []), ...(w?.strip.nights ?? []).filter((n) => n.ids.length).map((n) => n.night)])].filter((n) => n < from).sort().reverse(), out: string[] = []; // just after 6 AM last night is still among the nights ahead
  for (const n of had) { if (+at12(out.at(-1) ?? from) - +at12(n) > 30 * 86400_000) break; out.push(n); }
  return out.reverse();
}
/**
 * The row of days: today and the six after it, and one night before them, the last one with games. Older nights are only on the calendar (Daston, Dec 30 2026: "I also don't want people scrolling beyond like 1 night ago", "I wanna enforce a simple ish UI at the top", "98% of people want just today's games").
 * It rests with half of that night showing, so it is plain that it slides; LIST_JS (src/gamelist.ts) puts it there, and until it has run that night is left out. `from` = the night home is about, `on` = the one shown, which an older night isn't in the row. LIST_JS also redraws the ball under a day at once after a tap.
 */
export function weekStrip(w: Week | null, from: string, on: string, who: string | null): string {
  const l = w?.strip.nights.filter((n) => n.night >= from).slice(0, SHOWN) ?? []; if (l.length < 2 || l[0].night !== from) return "";
  const words = (n: string) => `<span aria-hidden="true">${n === from ? "Today" : esc(day(n, { weekday: "short" }))}</span><b aria-hidden="true">${esc(day(n, n.endsWith("01") ? { month: "short", day: "numeric" } : { day: "numeric" }))}</b><span class="vh">${esc(day(n, { weekday: "long", month: "long", day: "numeric" }))}</span>`, here = (n: string) => (n === on ? ' aria-current="true"' : "");
  const eve = pastNights(w, from).at(-1), before = eve ? `<button type="button" data-day="${eve}"${here(eve)} class="p">${words(eve)}</button>` : "";
  return `<div class="ds" role="group" aria-label="Days">${before}${l.map((n) => { const big = new Set(n.big), free = n.ids.some((id) => lit(big.has(id), w!.taps.get(id), who));
    return `<button type="button" data-day="${n.night}"${here(n.night)}${free ? ' class="k"' : ""}${n.night === from ? " data-now" : ""}>${words(n.night)}<i>${lionMark}<span class="vh">Worth keeping free</span></i></button>`; }).join("")}</div>`;
}
const CAL = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 2.8v4M16 2.8v4"/></svg>`;
/** The calendar beside the name of the site: any night of the season, gone by or to come, in two taps. Its card is drawn when it is opened (CAL_JS), from the nights it carries and the row of days. */
export const calButton = (w: Week | null, from: string) => `<button type="button" class="rb" data-cal="${[...pastNights(w, from), ...(w?.strip.next ?? []).filter((n) => n > from)].join()}" data-sheet aria-haspopup="dialog" aria-label="Pick a date">${CAL}</button><template></template>`;
/** Inside LIST_JS: `L` = #live. */
export const CAL_JS = `const calendar=past=>{const by=new Map([...past.split(",").filter(Boolean).map(d=>[d,null]),...[...L.querySelectorAll(".ds button")].map(b=>[b.dataset.day,b])]),k=[...by.keys()].sort(),cur=day(),end=+k.at(-1).slice(0,6);let h='<h3 class="vh">Pick a date</h3><div class="cw" aria-hidden="true">'+[..."SMTWTFS"].map(x=>"<span>"+x+"</span>").join("")+"</div>";
for(let y=+k[0].slice(0,4),m=+k[0].slice(4,6);y*100+m<=end;m===12?(y++,m=1):m++){const first=new Date(y,m-1,1);h+="<h4>"+first.toLocaleDateString("en-US",{month:"long",year:"numeric"})+'</h4><div class="cm">'+"<s></s>".repeat(first.getDay());for(let i=1,n=new Date(y,m,0).getDate();i<=n;i++){const d=String((y*100+m)*100+i),b=by.get(d);h+='<button type="button" data-day="'+d+'"'+(by.has(d)?"":" disabled")+(b?.dataset.now===undefined?"":' class="td"')+(d===cur?' aria-current="true"':"")+' aria-label="'+first.toLocaleDateString("en-US",{month:"long"})+" "+i+'">'+i+"</button>"}h+="</div>"}return h};`;
export const WEEK_CSS = `.ds{position:relative;display:flex;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;margin:2px -18px 0;padding-left:6.667%}.ds::-webkit-scrollbar{display:none}.ds.go{padding-left:0}.ds:not(.go) .p{display:none}.ds button{flex:0 0 13.3333%;min-width:0;position:relative;min-height:72px;padding:6px 0 4px;background:none;color:var(--mut);border-radius:14px;display:grid;justify-items:center;align-content:start;gap:0;font-size:14px;line-height:1.35;font-weight:500}.ds b{font-size:18px;line-height:1.3;color:var(--fg);font-weight:600;white-space:nowrap}.ds i{height:20px;display:grid;place-items:center;visibility:hidden}.ds .k i{visibility:visible}.ds svg{width:16px;height:16px}.ds [aria-current]{background:var(--pale);color:var(--fg)}.ds [aria-current] b{font-weight:800}.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}#live:has([data-ahead])~.last{display:none}@media(max-width:350px){.corner span{display:none}.ds b{font-size:16px;line-height:1.46}}
.corner{display:flex;align-items:center;gap:8px}#name .corner{pointer-events:auto}#days[data-ask] .me1:after{content:"";position:absolute;right:1px;top:1px;width:11px;height:11px;border-radius:50%;background:var(--fg);border:2px solid var(--bg);box-sizing:content-box}
.dl{margin-top:14px;min-height:44px}.dl h2{margin:0}.dl button{flex:none;min-height:44px;padding:0 0 0 12px;background:none;color:var(--fg);font-size:16px;font-weight:600}
#sheet:has(.cw) .grab{position:sticky;top:-10px;z-index:1;background:var(--bg)}.cw,.cm{display:grid;grid-template-columns:repeat(7,1fr);text-align:center}.cw{position:sticky;top:20px;z-index:1;background:var(--bg);font-size:14px;color:var(--mut);padding-bottom:6px;border-bottom:1px solid var(--line)}#sheet h4{font-size:18px;font-weight:700;margin:18px 0 4px 12px}.cm button{height:44px;min-height:0;padding:0;border-radius:0;background:none;color:var(--fg);font-size:18px;font-weight:500}.cm button:disabled{opacity:1;color:#a9b1bd;font-weight:400}.cm .td{font-weight:800}.cm [aria-current]{color:#fff;font-weight:700;background:radial-gradient(circle,var(--fg) 20px,transparent 20.5px)}`;
