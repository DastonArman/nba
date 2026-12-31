/**
 * The week ahead on home. His pick "Days on top" (Dec 29 2026): seven days across the top of home, a tap shows that night's games in the usual list, the usual picks orange.
 * The days carry no mark for a good night (Daston, Dec 30 2026: "If I wanted to know if there were good games on a day, I would tap on that day and look").
 * A game is rated days ahead as it is on the night: the same margin (`paperOf`), stars and learned weights, with each team as `readNow` has it and hurt players as `laterOf` reads their notes. Tonight's own come from `todaysPicks`.
 * A tap counts here too: it is kept for that night. $0: database reads.
 */
import type { Env } from "./ingest";
import { nightOf, type GameRow } from "./live";
import { paperOf } from "./livepack";
import { laterNights, seasonNight, weekGames } from "./nextgame";
import { pickGames, todaysPicks, type Outlook, type Pick, type Today } from "./picks";
import { todaysStars, type Star } from "./stars";
import { learnedNow, tapsFrom, type Learned } from "./taps";
import { HOME } from "./teamrating";
import { readNow, type TeamsNow } from "./teamsnow";
import { esc } from "./ui";

const dashed = (night: string) => `${night.slice(0, 4)}-${night.slice(4, 6)}-${night.slice(6)}`, ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
/** What the top line needs: small, because home reads it every 20 seconds. */
export interface Strip { at: string; nights: { night: string; ids: string[] }[]; /** Nights with a finished game saved, newest first: what the calendar opens */ past?: string[]; /** nights with games to come, to the end of the season, the week's own included */ next?: string[] }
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
  const at = now.toISOString();
  const strip: Strip = { at, past, next, nights: nights.map((n) => ({ night: n.night, ids: n.games.map((g) => g.id) })) }, ahead: Ahead = { at, report: stars.report, stars: later, nights: nights.map((n) => ({ ...n, picks: [...n.picks] })) };
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?), (?, ?)").bind(STRIP, JSON.stringify(strip), AHEAD, JSON.stringify(ahead)).run();
  return true;
}
async function read<T extends { at: string }>(env: Env, key: string, now: Date): Promise<T | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(key).first<{ value: string }>(), d = r ? (JSON.parse(r.value) as T) : null;
  return d && +now - Date.parse(d.at) < OLD ? d : null;
}
export interface Week { strip: Strip; taps: Today["taps"] }
/** Null when it stopped being renewed: home then shows a plain date. */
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
  return { games: n.games, today: { picks: new Map(n.picks), stars: a.stars, report: a.report, taps: w.taps, margins: new Map(), ahead: true } };
}
const at12 = (night: string) => new Date(`${dashed(night)}T12:00:00Z`);
const day = (night: string, o: Intl.DateTimeFormatOptions) => at12(night).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
/** The nights gone by this season with games, oldest first, up to the one before `from`. A month without any (the summer) ends the list. */
export function pastNights(w: Week | null, from: string): string[] {
  const had = [...new Set([...(w?.strip.past ?? []), ...(w?.strip.nights ?? []).filter((n) => n.ids.length).map((n) => n.night)])].filter((n) => n < from).sort().reverse(), out: string[] = []; // just after 6 AM last night is still among the nights ahead
  for (const n of had) { if (+at12(out.at(-1) ?? from) - +at12(n) > 30 * 86400_000) break; out.push(n); }
  return out.reverse();
}
const CAL = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 2.8v4M16 2.8v4"/></svg>`;
/** The calendar on the line that opens (src/hometop.ts): any night of the season, gone by or to come, in two taps. It drops down from its button like the list of teams (his pick for that one, Dec 31 2026) and is drawn when it is opened (CAL_JS), from the nights it carries. Older nights are only here (Daston, Dec 30 2026: "I also don't want people scrolling beyond like 1 night ago", "98% of people want just today's games"). */
export const calButton = (w: Week | null, from: string) => `<button type="button" class="rb" data-cal="${[...pastNights(w, from), ...(w?.strip.next ?? []).filter((n) => n > from)].join()}" data-sheet="m" aria-expanded="false" aria-label="Pick a date">${CAL}</button><template></template>`;
/** Inside LIST_JS, after DAYS_JS. */
export const CAL_JS = `const calendar=past=>{const now=nowDay(),by=new Set([...past.split(",").filter(Boolean),now]),k=[...by].sort(),cur=day(),end=+k.at(-1).slice(0,6);let h='<h3 class="vh">Pick a date</h3><div class="cw" aria-hidden="true">'+[..."SMTWTFS"].map(x=>"<span>"+x+"</span>").join("")+"</div>";
for(let y=+k[0].slice(0,4),m=+k[0].slice(4,6);y*100+m<=end;m===12?(y++,m=1):m++){const first=new Date(y,m-1,1);h+="<h4>"+first.toLocaleDateString("en-US",{month:"long",year:"numeric"})+'</h4><div class="cm">'+"<s></s>".repeat(first.getDay());for(let i=1,n=new Date(y,m,0).getDate();i<=n;i++){const d=String((y*100+m)*100+i);h+='<button type="button" data-day="'+d+'"'+(by.has(d)?"":" disabled")+(d===now?' class="td"':"")+(d===cur?' aria-current="true"':"")+' aria-label="'+first.toLocaleDateString("en-US",{month:"long"})+" "+i+'">'+i+"</button>"}h+="</div>"}return h};`;
export const WEEK_CSS = `.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}@media(max-width:350px){.cm .td{margin:0}}
.cw,.cm{display:grid;grid-template-columns:repeat(7,1fr);text-align:center}.cw{position:sticky;top:0;z-index:1;background:var(--bg);padding-top:12px;font-size:14px;color:var(--mut);padding-bottom:6px;border-bottom:1px solid var(--line)}#tb.menu>div:has(.cw){padding:0 12px 12px}.menu h4{font-size:18px;font-weight:700;margin:18px 0 4px 12px}.cm button{height:44px;min-height:0;padding:0;border-radius:0;background:none;color:var(--fg);font-size:18px;font-weight:500}.cm button:disabled{opacity:1;color:#a9b1bd;font-weight:400}.cm [aria-current]{font-weight:700;background:radial-gradient(circle,var(--pale) 20px,transparent 20.5px)}.cm .td{align-self:center;height:42px;margin:0 2px;border-radius:12px;background:var(--fg);color:#fff;font-weight:700;line-height:19px}.cm .td:after{content:"Today";display:block;font-size:14px;line-height:16px;font-weight:600;letter-spacing:-.02em}`;
