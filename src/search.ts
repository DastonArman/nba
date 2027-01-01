/**
 * One search for the whole app, at /search (Daston, Jan 1 2027: "a better global search feature so I can earch things like Steph or warriors or injuries and get to whatever I want quickly once I open uo the app"; he was after when Steph and Cade
 * are back, without knowing whether their next game was that day). Page's job: type a name and be where you wanted to be, or have the answer before you tap.
 * His picks the same night: "1. Answer on top", drawn as "1. Gray card" (over his poster and over the answer in large letters), and, for the way in, "2. Magnifier in the top corner", and after a day of using it "1. Fifth tab" (`nav` in src/ui.ts). The first "may not be perfect or perfect long term": "Ask and Search should long term be ripe for being merged, but we not ready for that rn".
 * So this file knows nothing about where it is opened from: `findFacts` is what can be found, `SEARCH_JS` finds and draws it in any element, `searchPage` is only the page around both.
 * Nothing is asked of anyone: everything was saved by other parts of the site, and the phone does the finding, so results are there with each letter. No model, $0.
 */
import { normName } from "../stats/src/norm";
import { ageOn } from "./answerfacts";
import { HEARD_JS } from "./findmeaning";
import { manNames, PAGE_WORDS, READER_JS, teamNames, type Traits } from "./find";
import { SEARCH_WORDS } from "./app";
import { awardHref, readAwards, type Awards } from "./awards";
import { readBestAt, type BestAt } from "./bestat";
import { firstAt } from "./bestpage";
import type { HurtMan } from "./hurtcard";
import { hurtShort } from "./hurt";
import { savedHurt, type HurtList } from "./hurtlist";
import type { Env } from "./ingest";
import { coachHref, playerHref, teamHref } from "./links";
import { FIND_BOX_CSS, FIND_JS, findBox } from "./listfind";
import { nightOf, seasonOf, slateNow } from "./live";
import { ICONS, type Icon } from "./searchicons";
import { readAhead } from "./week";
import { caught } from "./log";
import { savedNews, type NewsRow } from "./news";
import { backOn, soonest, whenSaid } from "./newshurt";
import { comingGames, nextFor, type Coming, type NextGame } from "./nextgame";
import { artPath, coachPid, hasPoster, JERSEYS_PATH, kitOf } from "./playerart";
import { readRankings, type Rankings } from "./rankings";
import { nick } from "./rows";
import { shortName } from "./shortnames";
import { clockOf } from "./gamelist";
import { readPeople } from "./statspage";
import { FOLLOWED, HONORS, todaysStars, type Star } from "./stars";
import { logoOf } from "./teamlogo";
import { nav, page } from "./ui";

/* ---------- what can be found ---------- */
/** One thing to find. `h` = what it opens, its id too. `a` = the ways to write it (`manNames`, `teamNames`, `PAGE_WORDS` in src/find.ts). */
interface Thing { n: string; a: string[]; h: string }
/** A person: his last and first name, `own` when a shared last name means him */
interface Person extends Thing { l: string; f: string; own?: 1 }
export interface FoundPlayer extends Person { /** how well known, 0 to 1 */ w: number; /** what he is: position, country, height, age, rookie */ d: Traits; /** his team, its place in `teams` */ t: number; /** his picture: player_id and its address, when he is drawn */ p?: [pid: number, src: string]; /** he is hurt: what and until when, and his team's next game */ hurt?: { line: string; under: string }; /** points, rebounds and assists a game this season, in words */ avg?: string; /** just traded and not yet sure to play */ j?: true; /** what the next game may be for him when nobody lists an injury: in doubt, doubtful or out (`Star.playing`) */ q?: string; /** he plays regular minutes, so his page has his shots and trends */ r?: true }
type Faces = [player: number, state: string][];
export interface FoundTeam extends Thing { full: string; logo: string; /** behind a face, his jersey, its trim */ kit: [string, string, string]; rec: string; /** the next game in words, and its page when it is tonight's */ next: string; go: string; /** the same game with each team's stars, the home team second: `w` when, `on` it has begun. The score is never in here: it would be minutes old (`scores`) */ g?: { id: string; /** tip, in milliseconds */ at: number; w: string; who: string; day: string; on: boolean; two: [team: number, stars: Faces][] } }
export interface FoundCoach extends Person { t: number; p?: [pid: number, src: string] }
export interface FoundNews extends Omit<Thing, "a"> { who: string[]; t: number; out?: true; /** the line under it */ u: string }
export interface FindFacts { players: FoundPlayer[]; teams: FoundTeam[]; coaches: FoundCoach[]; news: FoundNews[]; pages: (Thing & { u: string; i: Icon; /** who is first on it: an award's favorite, the best at a skill */ lead?: { m: number; sub: string; line: string; under: string } })[]; /** the injury list was read: someone not on it can be said to be off it */ report: boolean }

interface Raw { players: { pid: number; espn: string; name: string; team: string; pos?: string | null; height?: string | null; country?: string | null; born?: string | null; rookie?: number }[]; teams: { id: string; abbr: string; name: string }[]; coaches: { espn: string; name: string; team: string }[]; hurt: HurtList | null; coming: Coming[]; played: Set<string>; ranks: Pick<Rankings, "teams"> | null; news: NewsRow[]; /** ESPN ids, best first */ best: string[]; /** how big a star, by player_id */ stars: Map<number, number>; /** each team's stars tonight, and on a later night of the week */ tonight?: Record<string, Star[]>; later?: Record<string, Star[]>; marks?: { pid: number; pts: number | null; reb: number | null; ast: number | null }[]; awards?: Awards | null; /** who is best at each skill */ skills?: BestAt | null }

const DAY = 86400_000, curly = (s: string) => s.replace(/'/g, "’"), cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s), low = (d: string) => (/^(Tonight|Today|Tomorrow)$/.test(d) ? d.toLowerCase() : d);
/**
 * The answer to "when is he back" in two lines: what is wrong and when he may play, then his team's next game. Whether his team plays tonight is the half he was missing ("when I didn't know their next game was today or kot"),
 * so the next game is always said, except for someone weeks away. Only a date past that game says he will miss it.
 */
export function answerOf(m: HurtMan, team: string, next: NextGame | null, now: Date): { line: string; under: string } {
  const b = backOn(m, now), day = (s: string) => (next && next.day === "Tomorrow" ? s.replace(new RegExp(`\\b${new Date(next.start).toLocaleDateString("en-US", { weekday: "long", timeZone: "America/New_York" })}\\b`), "tomorrow") : s);
  const said = day(whenSaid(b, m.c ?? "")), what = cap(hurtShort(m.c, m.lc, 26)), dated = /\b[A-Z][a-z]{2} \d|^(Early|Mid|Late)|^Next season|^All-Star/.test(b) && !/ from /.test(b), away = soonest(b, now) - 5;
  const verb = (s: string) => `${team} play${s}`, game = !next || / from /.test(b) || (dated && away > 30) ? "" : next.live ? `${verb("ing now")} ${next.who}` : new RegExp(`\\b${low(next.day)}\\b`).test(said) ? `${team} ${next.who}, ${next.at}` : dated && away > (Date.parse(next.start) - +now) / DAY ? `Will miss ${low(next.day)} ${next.who}, ${next.at}` : `${verb("")} ${low(next.day)} ${next.who}, ${next.at}`;
  return { line: [what, said.replace(/\.$/, "")].filter(Boolean).join(". "), under: game };
}

/** The app's own pages (`PAGE_WORDS`, src/find.ts), each with its icon. */
const ICON_OF: Record<string, Icon> = { "/hurt": "hurt", "/stats/teams": "rank", "/stats/players": "best", "/stats/awards": "award", "/": "games", "/brief": "lion", "/news/happened": "news", "/news/said": "said", "/stats/next": "next", "/stats/best": "skill", "/stats/changed": "changed", "/stats/with": "pairs", "/stats/rim": "rim", "/stats/coaches": "coach", "/stats/styles": "style", "/stats/chapters": "season", "/stats/records": "rank", "/award/nba": "medal", "/award/stars": "medal" };
const PAGES = (hurt: number): FindFacts["pages"] => PAGE_WORDS.map(([n, h, u, k]) => ({ n, h, i: ICON_OF[h] ?? (h.startsWith("/award/") ? "award" : h.startsWith("/stats/best/") ? "skill" : "best"), u: h === "/hurt" && hurt ? `${hurt} players, and when each could return` : u, a: k.split("|") }));

/** "a 72%", "an 84%": said as it is read. */
const chance = (p: string) => (/^(8|11%|18%)/.test(p) ? `an ${p}` : /^under/.test(p) ? `an ${p}` : `a ${p}`);
const dayOf = (at: string, now: Date) => { const n = nightOf(new Date(at)); return n === nightOf(now) ? "Today" : n === nightOf(new Date(+now - DAY)) ? "Yesterday" : new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }); };

export function factsFrom(r: Raw, now: Date): FindFacts {
  const at = new Map(r.teams.map((t, i) => [String(t.id), i])), ranked = new Map((r.ranks?.teams ?? []).map((t) => [t.abbr, t])), names = r.teams.map((t) => ranked.get(t.abbr)?.name ?? nick({ short: t.name.replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, "") }));
  const next = r.teams.map((t) => nextFor(r.coming, t.abbr, now, r.played)), hurt = new Map((r.hurt?.men ?? []).map((m) => [m.pid, m])), best = new Map(r.best.map((e, i) => [e, i])), pic = (pid: number): [number, string] | undefined => (hasPoster(pid) ? [pid, artPath(pid)] : undefined);
  const marks = new Map((r.marks ?? []).map((m) => [m.pid, m])), night = (g: NextGame) => nightOf(new Date(g.start)) === nightOf(now), soon = (t: number) => (next[t] ? (night(next[t]!) ? r.tonight : r.later) : undefined);
  const dealt = new Set(r.news.filter((s) => s.trade).flatMap((s) => s.people ?? []));
  // who comes first when a name fits several: the stars, then by how good he is this season; a hurt man keeps his place
  const size = (p: Raw["players"][number]) => (r.stars.get(p.pid) ?? 0) * 50 + (best.has(p.espn) ? Math.max(1, 300 - best.get(p.espn)!) : (hurt.get(p.pid)?.worth ?? 0) * 60);
  // an All-Star of the last years is who people mean, even in a season he misses
  const known = new Set([...FOLLOWED, ...HONORS.flatMap((h) => h.names)]);
  const players = r.players.filter((p) => at.has(String(p.team))).map((p) => ({ p, s: size(p) })).sort((a, b) => b.s - a.s || a.p.name.localeCompare(b.p.name)).map(({ p }, i): FoundPlayer => {
    const t = at.get(String(p.team))!, m = hurt.get(p.pid), tall = /^(\d)'\s*(\d{1,2})/.exec(p.height ?? ""), face = pic(p.pid);
    const x = marks.get(p.pid), said = x && ([["pts", "point"], ["reb", "rebound"], ["ast", "assist"]] as const).flatMap(([k, w]) => (x[k] == null ? [] : [`${Math.round(x[k]!)} ${w}${Math.round(x[k]!) === 1 ? "" : "s"}`])), star = [...(soon(t)?.[String(p.team)] ?? [])].find((z) => z.pid === p.pid);
    return { n: curly(p.name), ...manNames(p.name), d: [p.pos ?? "", p.country ?? "", tall ? +tall[1] * 12 + +tall[2] : 0, p.born ? ageOn(p.born, now) : 0, p.rookie ? 1 : 0], w: +Math.max(Math.exp(-i / 60), known.has(normName(p.name)) ? 0.7 : 0).toFixed(2), h: playerHref(p.espn), t, ...(face && { p: face }), ...(m && { hurt: answerOf(m, names[t], next[t], now) }), ...(said?.length === 3 && { avg: `${said.join(", ")} a game` }), ...(star && star.playing !== "playing" && { q: star.playing, ...(!m && dealt.has(p.name) && { j: true as const }) }), ...(best.has(p.espn) && { r: true as const }) };
  });
  const nth = new Map(players.map((p, i) => [p.h, i])), abbrs = r.teams.map((t) => t.abbr);
  const game = (i: number): FoundTeam["g"] => {
    const g = next[i], c = g && r.coming.find((x) => x.id === g.id), l = soon(i); if (!g || !c) return undefined;
    const two = [c.away, c.home].map((a): [number, Faces] => { const t = abbrs.indexOf(a); return [t, (l?.[String(r.teams[t]?.id)] ?? []).slice(0, 4).flatMap((s): Faces => { const e = r.players.find((p) => p.pid === s.pid), k = e && nth.get(playerHref(e.espn)); return k == null ? [] : [[k, s.playing]]; })]; });
    return two.some(([t]) => t < 0) ? undefined : { id: g.id, at: Date.parse(g.start), w: g.live ? "Playing now" : `${g.day}, ${g.at}`, who: g.who, day: low(g.day), on: g.live, two };
  };
  const teams = r.teams.map((t, i): FoundTeam => ({ n: names[i], full: t.name, a: teamNames(t.abbr, names[i], t.name), h: teamHref(t.abbr), logo: logoOf(t.abbr, ranked.get(t.abbr)?.color ?? "#9aa3b0"), kit: kitOf(t.id), rec: ranked.get(t.abbr)?.record ?? "", next: next[i] ? (next[i]!.live ? `Playing now ${next[i]!.who}` : `${next[i]!.day} ${next[i]!.who}, ${next[i]!.at}`) : "", go: next[i]?.href ?? "", ...(game(i) && { g: game(i) }) }));
  const coaches = r.coaches.filter((c) => at.has(String(c.team))).map((c): FoundCoach => { const face = pic(coachPid(c.espn)); return { n: curly(c.name), ...manNames(c.name, true), h: coachHref(c.espn), t: at.get(String(c.team))!, ...(face && { p: face }) }; });
  const news = r.news.slice(0, 40).map((s): FoundNews => { const to = s.trade ? `/trade/${s.id}` : s.game ? `/game/${s.game}` : s.link ?? "/news/happened"; return { n: curly(s.head ?? s.title), h: to, who: (s.people ?? []).map(curly), t: names.indexOf(s.team ?? ""), u: s.trade ? "What it means for both teams" : dayOf(s.at, now), ...(/^https:/.test(to) && { out: true as const }) }; });
  const byId = new Map(r.players.map((p) => [p.espn, nth.get(playerHref(p.espn))])), pages = PAGES(r.hurt?.men.length ?? 0), share = (x: number) => (x < 0.01 ? "under 1%" : `${Math.round(x * 100)}%`);
  for (const race of r.awards?.races ?? []) { const [one, two] = [...race.men].filter((m) => m.now != null).sort((a, b) => b.now! - a.now!), m = one && byId.get(one.id), g = pages.find((p) => p.h === awardHref(race.key)); if (g && m != null) g.lead = { m, sub: "By betting odds", line: `${curly(one.name)} has ${chance(share(one.now!))} chance`, under: two ? `${shortName(two.name)} is next at ${share(two.now!)}` : "" }; }
  for (const s of r.skills ? firstAt(r.skills, now) : []) { const m = byId.get(s.espn), g = pages.find((p) => p.h === s.href); if (g && m != null) g.lead = { m, sub: g.u, line: curly(s.line), under: s.under }; }
  { const m = byId.get(r.best[0] ?? ""), g = pages.find((p) => p.h === "/stats/players"); if (g && m != null) g.lead = { m, sub: "In order of EPM", line: `${players[m].n} is first`, under: players[m].avg ?? "" }; }
  return { players, teams, coaches, news, pages, report: !!r.hurt && +now - Date.parse(r.hurt.seen) < 12 * 3600_000 };
}

export async function findFacts(env: Env, now = new Date()): Promise<FindFacts> {
  const S = env.STATS_DB!, off = <T,>(name: string, v: T) => (e: unknown): T => { caught(`search ${name}`)(e); return v; }, since = nightOf(new Date(+now - 2 * DAY));
  // without its names there is nothing to search; any other part may be missing
  const [rows, hurt, coming, done, ranks, news, people, stars, ahead, awards, marks, skills] = await Promise.all([
    S.batch<any>([S.prepare("SELECT player_id pid, espn_id espn, name, team_espn_id team, position pos, height, birth_country country, birth_date born, NOT EXISTS (SELECT 1 FROM season_marks m WHERE m.player_id = players.player_id AND m.season < ?) rookie FROM players WHERE active = 1 AND team_espn_id IS NOT NULL AND espn_id IS NOT NULL").bind(seasonOf(now)), S.prepare("SELECT espn_id id, abbr, name FROM teams ORDER BY name"), S.prepare("SELECT espn_id espn, name, team_espn_id team FROM coaches c WHERE last_seen = (SELECT MAX(last_seen) FROM coaches x WHERE x.team_espn_id = c.team_espn_id)")]),
    savedHurt(env).catch(off("injuries", null)), comingGames(env, now).catch(off("next games", [])), env.DB.prepare("SELECT event_id id FROM game_reports WHERE status = 'ok' AND night >= ?").bind(`${since.slice(0, 4)}-${since.slice(4, 6)}-${since.slice(6)}`).all<{ id: string }>().then((x) => x.results).catch(off("finished games", [] as { id: string }[])),
    readRankings(env, now).catch(off("records", null)), savedNews(env).catch(off("news", null)), readPeople(env, now).catch(off("best players", null)), todaysStars(env, now).catch(off("stars", null)),
    readAhead(env, now).catch(off("stars later", null)), readAwards(env, now).catch(off("awards", null)), S.prepare(`SELECT player_id pid, ${["pts", "reb", "ast"].map((k) => `json_extract(data,'$.s.${k}[0]') ${k}`).join()} FROM season_marks WHERE season = ? AND player_id > 0`).bind(seasonOf(now)).all<NonNullable<Raw["marks"]>[number]>().then((x) => x.results).catch(off("averages", [])),
    readBestAt(env, now).catch(off("best at each skill", null)),
  ]);
  const [players, teams, coaches] = rows.map((x) => x.results) as [Raw["players"], Raw["teams"], Raw["coaches"]], text = <T extends object>(l: T[], ...k: (keyof T)[]) => l.map((x) => ({ ...x, ...Object.fromEntries(k.map((y) => [y, String(x[y])])) }));
  return factsFrom({ players: text(players, "espn", "team"), teams: text(teams, "id"), coaches: text(coaches, "espn", "team"), hurt, coming, played: new Set(done.map((x) => String(x.id))), ranks, news: news?.rows ?? [], best: (people?.best ?? []).map((b) => b.espn), stars: new Map(Object.values(stars?.teams ?? {}).flat().filter((s) => !s.fill).map((s) => [s.pid, s.power])), tonight: stars?.teams, later: ahead?.stars, awards, marks, skills }, now);
}

/** The games on right now, for the page that is open: {game: [when, visitors' score, home score]}. Asked for by the phone, so the page never waits for ESPN and never holds an old score. */
export async function scores(fetcher: typeof fetch = fetch, now = new Date()): Promise<Response> {
  const l = await slateNow(fetcher, now).then((x) => x.games, (e) => (console.warn("search scores:", e), []));
  return Response.json(Object.fromEntries(l.filter((g) => g.state !== "pre").map((g) => [g.id, [clockOf(g).replace(/^Half$/, "Halftime"), g.away.score, g.home.score]])), { headers: { "cache-control": "no-store" } });
}

/* ---------- finding and drawing it, on the phone ---------- */
/** `found(text)` is what fits, best first; `drawn(text)` the HTML for it. Kept apart from any page and any box, so both can move. */
export const SEARCH_JS = `${READER_JS}${String.raw`const finder=D=>{const P=D.players,T=D.teams,C=D.coaches,G=D.pages,E=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
P.forEach(x=>x.y="p");T.forEach(x=>x.y="t");C.forEach(x=>x.y="c");G.forEach(x=>x.y="g");D.news.forEach(x=>x.y="n");const all=[...T,...P,...C,...G],by=new Map(all.map(x=>[x.h,x]));
const found=reader(D).found;
const now=new Date(),away=now.toLocaleString("en-US",{timeZone:"America/New_York"})!==now.toLocaleString("en-US"),Z=s=>E(away?s.replace(/(, \d{1,2}:\d\d)$/,"$1 ET"):s);
const face=(x,z)=>{const t=T[x.t],p=x.p;return'<svg class="fa" viewBox="5 2 90 90" width="'+z+'" height="'+z+'" style="background:'+t.kit[0]+'" aria-hidden="true"><g data-j="'+(p?p[0]:0)+'" data-c="'+t.kit[1]+","+t.kit[2]+'"'+(p?"":' transform="translate(9 11) scale(.82)"')+"></g>"+(p?'<image href="'+p[1]+'" width="100" height="100"/>':"")+"</svg>"};
const IC=${JSON.stringify(ICONS)},icon=k=>'<i class="si"><svg viewBox="0 0 256 256" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="'+IC[k]+'"/></svg></i>';
const row=(h,pic,b,by,small,more="")=>'<a class="sr" href="'+E(h)+'"'+more+">"+pic+"<span><b>"+E(b)+(by?"<i>"+E(by)+"</i>":"")+"</b>"+(small?"<small>"+small+"</small>":"")+"</span></a>",keep=x=>' data-keep="'+E(x.h)+'"';
// one line: who he is, and what is wrong with him when something is. Under his own team's name the team isn't said again
const line=(x,own)=>x.y==="p"?row(x.h,face(x,44),x.n,own?"":T[x.t].n,x.hurt?Z(x.hurt.line):own?x.j?"Just traded":"":Z(plays(x)),keep(x)):x.y==="t"?row(x.h,x.logo,x.n,"",E(x.rec),keep(x)):x.y==="c"?row(x.h,face(x,44),x.n,"",E(T[x.t].n+" coach"),keep(x)):x.y==="n"?row(x.h,icon("news"),x.n,"",E(x.u),x.out?' target="_blank" rel="noopener"':""):row(x.h,icon(x.i),x.n,"",E(x.u),keep(x));
const DO={maybe:"Could play",doubtful:"Probably won’t play",out:"Won’t play"},plays=x=>{const g=T[x.t].g;return g?g.on?"Playing now "+g.who:(DO[x.q]||"Plays")+" "+g.who+" "+g.day+", "+g.w.split(", ").pop():""};
// the two lines of an answer: the one that matters, then the rest
const two=x=>x.y==="t"?[x.next,x.rec]:x.y==="c"?[T[x.t].next,T[x.t].n+" coach"]:x.y==="g"?x.lead?[x.lead.line,x.lead.under]:["",x.u]:x.hurt?[x.hurt.line,x.hurt.under]:[plays(x)||x.avg||"",plays(x)?x.avg||"":""];
const pic=(x,z)=>x.y==="t"?x.logo:x.y==="g"?face(P[x.lead.m],z):face(x,z),who=(s,c)=>'<span class="ph '+({out:"no",doubtful:"no mb",maybe:"mb"}[s[1]]||"")+'">'+face(P[s[0]],36)+'<u>'+E(P[s[0]].n)+({out:" out",doubtful:" doubtful",maybe:" in doubt"}[s[1]]||"")+"</u></span>";
// a team's next game as on Games: both teams, the home team below, with their stars, and the score once it is on
const game=(g,go)=>{const l=F.live&&F.live[g.id],side=i=>{const[t,m]=g.two[i];return'<span class="tm">'+T[t].logo+"<span>"+E(T[t].n)+"</span>"+(l?"<b>"+E(l[i+1])+"</b>":'<span class="ps">'+m.map(who).join("")+"</span>")+"</span>"},h="<em>"+Z(l?l[0]:g.w)+"</em>"+side(0)+side(1);return go?'<a class="gm" href="'+E(go)+'">'+h+"</a>":'<span class="gm">'+h+"</span>"};
const top=x=>{if(x.y==="n"||x.y==="g"&&!x.lead)return line(x);const[big,under]=two(x),t=x.y==="t"&&x.g;
return'<div class="st"><a href="'+x.h+'"'+keep(x)+'><span class="sh">'+pic(x,64)+"<span><b>"+E(x.n)+(/^.award/.test(x.h)?" race":"")+"</b><small>"+E(x.y==="t"?x.rec:x.y==="c"?under:x.y==="g"?x.lead.sub:T[x.t].n+(x.j?", just traded":""))+"</small></span><u></u></span>"+(t?"":(big?"<p>"+Z(big)+"</p>":"")+(under&&x.y!=="c"&&x.y!=="t"?"<p>"+Z(under)+"</p>":""))+"</a>"+(t?game(x.g,x.go):"")+"</div>"};
// several at once: one card, a row for each (his pick)
const both=l=>'<div class="st duo">'+l.map(x=>{const[big,under]=two(x);return'<a href="'+x.h+'"'+keep(x)+">"+(x.y==="g"&&!x.lead?icon(x.i):pic(x,56))+"<span><b>"+E(x.n)+(x.y==="p"?" <i>"+E(T[x.t].n)+"</i>":"")+"</b>"+(big?"<strong>"+Z(big)+"</strong>":"")+(under?"<small>"+Z(under)+"</small>":"")+"</span><u></u></a>"}).join("")+"</div>";
const head=(s,x)=>x?"<h2>"+s+"</h2>"+x:"",list=(a,own)=>a.map(x=>line(x,own)).join(""),ask=q=>'<div class="ak">'+row("/ask#ask="+encodeURIComponent(q.trim()),icon("ask"),"Ask about “"+q.trim()+"”")+"</div>";
const drawn=(text,last=[])=>{const r=found(text);if(!r){const l=last.map(h=>by.get(h)).filter(Boolean);return head("You opened",list(l.slice(0,4)))+head("Go to",list(G.slice(0,l.length?4:7)))}
const f=r.tops[0],one=r.tops.length===1;if(!f&&!r.news.length&&!r.rest.length)return'<p class="sub">No player, team or page called “'+E(text.trim())+"”.</p>"+ask(text);let own="",news=head(f?f.y==="p"?"New about him":"News":"",list(r.news))||list(r.news);
if(f&&f.y==="t"&&one){const men=P.filter(p=>T[p.t]===f),bad=men.filter(p=>p.hurt).slice(0,5);own=head("Hurt",list(bad,true))+news+head(bad.length?"Rest of the team":"The team",list(men.filter(p=>!p.hurt).slice(0,6),true));news=""}
if(f&&f.h==="/hurt")own=head("The biggest names",list(P.filter(p=>p.hurt&&!/^Rest\b/.test(p.hurt.line)).slice(0,8)));
if(f&&f.y==="p"&&one){own=news+(f.r?head("On his page",row(f.h+"#trends",icon("trend"),"Trends","","His career and this season’s games",keep(f))+row(f.h+"#where",icon("shots"),"Where he shoots from","","Spots and how well",keep(f))):"");news=""}
if(f&&/^.award/.test(f.h)&&one)own=line(G.find(x=>x.h==="/stats/awards"));
const rest=r.rest.filter(x=>!(f&&f.lead&&x.h==="/stats/awards")).slice(0,f?f.y==="t"?2:7:12);return(one?top(f):f?both(r.tops):"")+own+(f&&f.y==="p"?head("Other matches",list(rest)):own?head("More",list(rest)):list(rest))+news+ask(text)};
// what the shows said comes a moment later, so it goes under everything and nothing moves
const said=l=>head("What the shows said",l.map(x=>row(x.h,icon("said"),x.n,"",E(x.u))).join(""));const F={found,drawn,said,live:null};return F};`}`;

/** The jerseys are one file for all men, kept by the phone for good: a face is there at once and its shirt the moment the file is. */
const PAGE_JS = `{${FIND_JS}${HEARD_JS}const el=document.getElementById("sq"),out=document.getElementById("so"),D=JSON.parse(document.getElementById("sd").textContent),F=finder(D),KEY="nbaFound",last=()=>{try{return JSON.parse(localStorage.getItem(KEY))||[]}catch(x){return[]}};let J=null;const HS=document.getElementById("sh");
const dress=()=>{if(J)for(const g of out.querySelectorAll("g[data-j]:empty")){const j=J[g.dataset.j],c=g.dataset.c.split(",");if(j)g.innerHTML='<path d="'+j[0]+'" fill="'+c[0]+'"/><path d="'+j[1]+'" fill="'+c[1]+'"/>'}},draw=()=>{out.innerHTML=F.drawn(el.value,last());dress();if(HS){const r=el.value.trim()&&F.found(el.value),k=el.value;if(HS.dataset.q!==k){HS.dataset.q=k;HS.innerHTML="";heard(r?k:"",r?r.tops.map(x=>x.n):[],l=>{if(el.value===k)HS.innerHTML=F.said(l)})}}};
const pen=document.getElementById("pen");if(pen)el.value=pen.value;/* typed while this page was on its way */else if(window.sqWas&&Date.now()-sqWas[0]<1000)el.value=sqWas[1];/* this page renewed itself, the signal being back */when(window,"pagehide",()=>{window.sqWas=[Date.now(),el.value]});draw();box(el,draw);el.closest("main").addEventListener("opened",()=>{scrollTo(0,0);el.focus({preventScroll:true})});/* a second tap on the tab starts over */el.closest("main").addEventListener("again",e=>{e.preventDefault();el.value="";el.dispatchEvent(new Event("input"));scrollTo(0,0);el.focus({preventScroll:true})});fetch(${JSON.stringify(JERSEYS_PATH)}).then(r=>r.ok?r.json():null).then(j=>{J=j;dress()}).catch(()=>{});
out.addEventListener("click",e=>{const a=e.target.closest("[data-keep]");if(a)try{localStorage.setItem(KEY,JSON.stringify([a.dataset.keep,...last().filter(h=>h!==a.dataset.keep)].slice(0,4)))}catch(x){}});
when(window,"pageshow",()=>{if(!el.value)draw()});
// scores, only while a game is on and this page is the one being looked at
const on=D.teams.flatMap(t=>t.g?[t.g.at]:[]),score=()=>{if(document.hidden||!on.some(t=>t<=Date.now()))return;fetch("/api/live/scores").then(r=>r.ok?r.json():null).then(l=>{if(l&&JSON.stringify(l)!==JSON.stringify(F.live)){F.live=l;if(el.value&&out.querySelector(".gm"))draw()}}).catch(()=>{})};score();every(score,20000);
// a scroll puts the keyboard away, so the results have the whole screen
out.addEventListener("touchmove",()=>{if(document.activeElement===el)el.blur()},{passive:true});
if(pen||!el.value)el.focus({preventScroll:true})}`;

const CSS = `${FIND_BOX_CSS}.sb .fd:focus-within{outline:0}#so{margin-top:10px}#so h2,#sh h2{font-size:14px;font-weight:400;letter-spacing:0;color:var(--mut);margin:16px 0 2px}#so .sub{margin:16px 0}
.sr{display:flex;align-items:center;gap:12px;min-height:60px;padding:7px 0;border-bottom:1px solid var(--line);color:var(--fg);text-decoration:none;box-sizing:border-box}.sr>span:last-child{flex:1;min-width:0}.sr b{display:block;font-weight:600;line-height:1.25}.sr b i{font-style:normal;font-weight:400;font-size:14px;color:var(--mut);margin-left:8px}.sr small{display:block;font-size:14px;line-height:1.35;color:var(--mut);margin-top:1px}.si{flex:none;width:44px;height:44px;border-radius:50%;background:var(--pale);display:grid;place-items:center}.ak{margin-top:14px}.ak .sr{border:0}.fa{flex:none;border-radius:50%}
.lgo{flex:none;display:block;width:44px;height:44px}.lgo img{display:block;width:100%;height:100%}.lgo:empty{box-sizing:border-box;border:8px solid #fff;border-radius:22px;background:var(--c)}
.st{background:var(--pale);border-radius:18px;padding:14px 16px;margin-bottom:6px}.st>a{display:block;color:var(--fg);text-decoration:none}.sh .lgo{width:64px;height:64px}.st .lgo:empty{border-color:var(--pale);border-radius:50%}.sh{display:flex;align-items:center;gap:14px}.sh>span:not(.lgo){flex:1;min-width:0}.sh b{display:block;font-size:22px;line-height:1.15;font-weight:700;letter-spacing:-.02em}.sh small{display:block;margin-top:2px;font-size:14px;color:var(--mut)}.sh u{flex:none;width:9px;height:9px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:3px}
.st p{margin:10px 0 0;font-size:18px;line-height:1.3;font-weight:600;color:var(--fg);text-wrap:balance}.st p+p{margin-top:3px;font-size:16px;font-weight:400;color:var(--body)}
.gm{display:block;margin-top:12px;border-top:1px solid #d9dee7;padding-top:10px}.gm em{display:block;font-style:normal;font-weight:600}.tm{display:flex;align-items:center;gap:10px;height:44px;font-size:18px;font-weight:600}.tm+.tm{margin-top:2px}.tm>span:nth-child(2){flex:1;min-width:0;white-space:nowrap}.tm .lgo{width:32px;height:32px}.tm .lgo:empty{border-width:6px}.tm b{font-size:22px;font-weight:700}.ps{display:flex;gap:6px}.ph{position:relative;display:block;height:var(--f)}.ph .fa{display:block;width:var(--f);height:var(--f)}.gm{--f:min(36px,calc((100vw - 210px)/4))}.ph u{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.ph.no svg{filter:grayscale(1);opacity:.6}.ph.no:after{content:"";position:absolute;left:3px;right:3px;top:calc(var(--f)/2 - 1px);height:2px;background:var(--fg);transform:rotate(-45deg)}.ph.mb:before{content:"?";position:absolute;z-index:1;right:-3px;bottom:-3px;width:16px;height:16px;border-radius:50%;background:#fff;font-size:14px;line-height:16px;font-weight:700;text-align:center}
.duo{padding:4px 16px}.duo a{display:flex;align-items:center;gap:12px;padding:12px 0}.duo a+a{border-top:1px solid #d9dee7}.duo a>span:not(.lgo){flex:1;min-width:0}.duo .lgo{width:56px;height:56px}.duo b{display:block;font-size:18px;font-weight:700;line-height:1.2}.duo b i{font-style:normal;font-weight:400;font-size:14px;color:var(--mut);margin-left:5px}@media(max-width:350px){.duo b i{display:block;margin:1px 0 0}}.duo strong{display:block;font-weight:600;line-height:1.3;margin-top:3px}.duo small{display:block;font-size:14px;color:var(--mut);margin-top:2px}.duo u{flex:none;width:9px;height:9px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:3px}
:is(.sr,.st>a):active{opacity:.55}:is(.sr,.st>a):focus-visible{outline:2px solid var(--fg);outline-offset:2px}`;

/** `shows` = also what the shows said, which opens episodes: signed-in people only */
export const searchHtml = (d: FindFacts, shows = true): Response => page("Search", `${nav("search")}<div class="sb">${findBox("sq", SEARCH_WORDS, "Search players, teams and everything else")}</div><div id="so" aria-live="polite"></div>${shows ? '<div id="sh"></div>' : ""}<script type="application/json" id="sd">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>`, { css: CSS, script: `${SEARCH_JS}${PAGE_JS}`, about: "Every player, team and page" });
export const searchPage = async (env: Env, shows = true, now = new Date()): Promise<Response> => searchHtml(await findFacts(env, now), shows);
