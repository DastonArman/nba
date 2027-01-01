/**
 * One search for the whole app, at /search (Daston, Jan 1 2027: "a better global search feature so I can earch things like Steph or warriors or injuries and get to whatever I want quickly once I open uo the app"; he was after when Steph and Cade
 * are back, without knowing whether their next game was that day). Page's job: type a name and be where you wanted to be, or have the answer before you tap.
 * His picks the same night: "1. Answer on top", drawn as "1. Gray card" (over his poster and over the answer in large letters), and, for the way in, "2. Magnifier in the top corner" (`FIND` in src/ui.ts), which "may not be perfect or perfect long term": "Ask and Search should long term be ripe for being merged, but we not ready for that rn".
 * So this file knows nothing about where it is opened from: `findFacts` is what can be found, `SEARCH_JS` finds and draws it in any element, `searchPage` is only the page around both.
 * Nothing is asked of anyone: everything was saved by other parts of the site, and the phone does the finding, so results are there with each letter. No model, $0.
 */
import { AWARDS, awardHref, readAwards, type Awards } from "./awards";
import type { HurtMan } from "./hurtcard";
import { hurtShort } from "./hurt";
import { savedHurt, type HurtList } from "./hurtlist";
import type { Env } from "./ingest";
import { coachHref, playerHref, teamHref } from "./links";
import { FIND_BOX_CSS, FIND_JS, findBox, plainKey } from "./listfind";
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
import { todaysStars, type Star } from "./stars";
import { logoOf } from "./teamlogo";
import { nav, page } from "./ui";

/* ---------- what can be found ---------- */
/** One thing to find. `k` = the words that find it, `h` = what it opens. */
interface Thing { n: string; k: string; h: string }
export interface FoundPlayer extends Thing { /** his team, its place in `teams` */ t: number; /** his picture: player_id and its address, when he is drawn */ p?: [pid: number, src: string]; /** he is hurt: what and until when, and his team's next game */ hurt?: { line: string; under: string }; /** points, rebounds and assists a game this season, in words */ a?: string; /** what the next game may be for him when nobody lists an injury: in doubt, doubtful or out (`Star.playing`) */ q?: string; /** he plays regular minutes, so his page has his shots and trends */ r?: true }
type Faces = [player: number, state: string][];
export interface FoundTeam extends Thing { full: string; logo: string; /** behind a face, his jersey, its trim */ kit: [string, string, string]; rec: string; /** the next game in words, and its page when it is tonight's */ next: string; go: string; /** the same game with each team's stars, the home team second: `w` when, `on` it has begun. The score is never in here: it would be minutes old (`scores`) */ g?: { id: string; /** tip, in milliseconds */ at: number; w: string; who: string; day: string; on: boolean; two: [team: number, stars: Faces][] } }
export interface FoundCoach extends Thing { t: number; p?: [pid: number, src: string] }
export interface FoundNews extends Thing { who: string[]; t: number; out?: true; /** the line under it */ u: string }
export interface FindFacts { players: FoundPlayer[]; teams: FoundTeam[]; coaches: FoundCoach[]; news: FoundNews[]; pages: (Thing & { u: string; i: Icon; /** an award's favorite */ lead?: { m: number; line: string; under: string } })[]; /** the injury list was read: someone not on it can be said to be off it */ report: boolean }

interface Raw { players: { pid: number; espn: string; name: string; team: string }[]; teams: { id: string; abbr: string; name: string }[]; coaches: { espn: string; name: string; team: string }[]; hurt: HurtList | null; coming: Coming[]; played: Set<string>; ranks: Pick<Rankings, "teams"> | null; news: NewsRow[]; /** ESPN ids, best first */ best: string[]; /** how big a star, by player_id */ stars: Map<number, number>; /** each team's stars tonight, and on a later night of the week */ tonight?: Record<string, Star[]>; later?: Record<string, Star[]>; marks?: { pid: number; pts: number | null; reb: number | null; ast: number | null }[]; awards?: Awards | null }

const DAY = 86400_000, curly = (s: string) => s.replace(/'/g, "’"), cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s), low = (d: string) => (/^(Tonight|Today|Tomorrow)$/.test(d) ? d.toLowerCase() : d);
/** The codes other scoreboards use where ESPN's differ, and what fans say. */
const ALSO: Record<string, string> = { GS: "gsw dubs", NY: "nyk", SA: "sas", NO: "nop nola", PHX: "pho", BKN: "brk", UTAH: "uta", WSH: "was wiz", PHI: "sixers 76ers philly", CLE: "cavs", DAL: "mavs", MIN: "wolves", POR: "blazers", LAL: "los angeles la", LAC: "los angeles la" };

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

/** The app's own pages. `u` says what is there, `k` the words someone might type for it. */
const PAGES = (hurt: number): FindFacts["pages"] => ([
  ["Everyone who’s hurt", "/hurt", "hurt", hurt ? `${hurt} players, with the latest on each` : "Who is out, and when each could return", "injuries injury injured hurt out return report"],
  ["Team rankings", "/stats/teams", "rank", "All 30, offense and defense", "rankings power best teams standings offense defense net rating"],
  ["Best players", "/stats/players", "best", "Everyone, best first", "best players top epm ranking"],
  ["Awards", "/stats/awards", "award", "Who is favored for each", "awards races odds trophy"],
  ["Tonight’s games", "/", "games", "Every game, and which to watch", "games tonight today schedule scores"],
  ["The Daily Lion", "/brief", "lion", "The NBA in one story, every morning", "daily lion brief morning"],
  ["What happened", "/news/happened", "news", "The news, biggest first", "news trades trade signings rumors stories happened"],
  ["What players said", "/news/said", "said", "Quotes from last night", "quotes said press"],
  ["Next stars", "/stats/next", "next", "The best young players", "young rookies rookie next stars sophomores prospects"],
  ["Best at each skill", "/stats/best", "skill", "Shooting, passing, finishing and more", "best skill shooters shooting passers passing guarding finishing"],
  ["Most changed", "/stats/changed", "changed", "Who is better or worse than last season", "most changed improved better worse"],
  ["With and without", "/stats/with", "pairs", "How players change when a teammate sits", "with and without on off"],
  ["Rim defense", "/stats/rim", "rim", "The centers who protect it best", "rim defense protectors blocks centers"],
  ["Coaches", "/stats/coaches", "coach", "How each coach runs his team", "coaches coach coaching"],
  ["How teams play", "/stats/styles", "style", "Every team’s style", "styles style pace how teams play threes"],
  ["Season in chapters", "/stats/chapters", "season", "Each team’s season so far", "season chapters"],
  ["All-NBA teams", "/award/nba", "medal", "Who makes the three teams", "all nba teams all-nba"], ["All-Stars", "/award/stars", "medal", "Who makes the game", "all star stars all-star"],
  ...AWARDS.map((a) => [a.name, awardHref(a.key), "award", "Who is favored", `${a.key} ${a.name}`]),
] as [string, string, Icon, string, string][]).map(([n, h, i, u, k]) => ({ n, h, i, u, k: plainKey(`${k} ${n}`).replace(/-/g, " ") }));

/** "a 72%", "an 84%": said as it is read. */
const chance = (p: string) => (/^(8|11%|18%)/.test(p) ? `an ${p}` : /^under/.test(p) ? `an ${p}` : `a ${p}`);
const dayOf = (at: string, now: Date) => { const n = nightOf(new Date(at)); return n === nightOf(now) ? "Today" : n === nightOf(new Date(+now - DAY)) ? "Yesterday" : new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }); };

export function factsFrom(r: Raw, now: Date): FindFacts {
  const at = new Map(r.teams.map((t, i) => [String(t.id), i])), ranked = new Map((r.ranks?.teams ?? []).map((t) => [t.abbr, t])), names = r.teams.map((t) => ranked.get(t.abbr)?.name ?? nick({ short: t.name.replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, "") }));
  const next = r.teams.map((t) => nextFor(r.coming, t.abbr, now, r.played)), hurt = new Map((r.hurt?.men ?? []).map((m) => [m.pid, m])), best = new Map(r.best.map((e, i) => [e, i])), pic = (pid: number): [number, string] | undefined => (hasPoster(pid) ? [pid, artPath(pid)] : undefined);
  const marks = new Map((r.marks ?? []).map((m) => [m.pid, m])), night = (g: NextGame) => nightOf(new Date(g.start)) === nightOf(now), soon = (t: number) => (next[t] ? (night(next[t]!) ? r.tonight : r.later) : undefined);
  // who comes first when a name fits several: the stars, then by how good he is this season; a hurt man keeps his place
  const size = (p: Raw["players"][number]) => (r.stars.get(p.pid) ?? 0) * 50 + (best.has(p.espn) ? Math.max(1, 300 - best.get(p.espn)!) : (hurt.get(p.pid)?.worth ?? 0) * 60);
  const players = r.players.filter((p) => at.has(String(p.team))).map((p) => ({ p, s: size(p) })).sort((a, b) => b.s - a.s || a.p.name.localeCompare(b.p.name)).map(({ p }): FoundPlayer => {
    const t = at.get(String(p.team))!, m = hurt.get(p.pid), s = shortName(p.name), face = pic(p.pid);
    const x = marks.get(p.pid), said = x && ([["pts", "point"], ["reb", "rebound"], ["ast", "assist"]] as const).flatMap(([k, w]) => (x[k] == null ? [] : [`${Math.round(x[k]!)} ${w}${Math.round(x[k]!) === 1 ? "" : "s"}`])), star = [...(soon(t)?.[String(p.team)] ?? [])].find((z) => z.pid === p.pid);
    return { n: curly(p.name), k: plainKey(s === p.name ? p.name : `${s} ${p.name}`).replace(/-/g, " "), h: playerHref(p.espn), t, ...(face && { p: face }), ...(m && { hurt: answerOf(m, names[t], next[t], now) }), ...(said?.length === 3 && { a: `${said.join(", ")} a game` }), ...(star && star.playing !== "playing" && { q: star.playing }), ...(best.has(p.espn) && { r: true as const }) };
  });
  const nth = new Map(players.map((p, i) => [p.h, i])), abbrs = r.teams.map((t) => t.abbr);
  const game = (i: number): FoundTeam["g"] => {
    const g = next[i], c = g && r.coming.find((x) => x.id === g.id), l = soon(i); if (!g || !c) return undefined;
    const two = [c.away, c.home].map((a): [number, Faces] => { const t = abbrs.indexOf(a); return [t, (l?.[String(r.teams[t]?.id)] ?? []).slice(0, 4).flatMap((s): Faces => { const e = r.players.find((p) => p.pid === s.pid), k = e && nth.get(playerHref(e.espn)); return k == null ? [] : [[k, s.playing]]; })]; });
    return two.some(([t]) => t < 0) ? undefined : { id: g.id, at: Date.parse(g.start), w: g.live ? "Playing now" : `${g.day}, ${g.at}`, who: g.who, day: low(g.day), on: g.live, two };
  };
  const teams = r.teams.map((t, i): FoundTeam => ({ n: names[i], full: t.name, k: plainKey(`${names[i]} ${t.name} ${t.abbr} ${ALSO[t.abbr] ?? ""}`).trim(), h: teamHref(t.abbr), logo: logoOf(t.abbr, ranked.get(t.abbr)?.color ?? "#9aa3b0"), kit: kitOf(t.id), rec: ranked.get(t.abbr)?.record ?? "", next: next[i] ? (next[i]!.live ? `Playing now ${next[i]!.who}` : `${next[i]!.day} ${next[i]!.who}, ${next[i]!.at}`) : "", go: next[i]?.href ?? "", ...(game(i) && { g: game(i) }) }));
  const coaches = r.coaches.filter((c) => at.has(String(c.team))).map((c): FoundCoach => { const face = pic(coachPid(c.espn)); return { n: curly(c.name), k: plainKey(c.name).replace(/-/g, " "), h: coachHref(c.espn), t: at.get(String(c.team))!, ...(face && { p: face }) }; });
  const news = r.news.slice(0, 40).map((s): FoundNews => { const to = s.trade ? `/trade/${s.id}` : s.game ? `/game/${s.game}` : s.link ?? "/news/happened"; return { n: curly(s.head ?? s.title), k: plainKey(s.head ?? s.title).replace(/-/g, " "), h: to, who: (s.people ?? []).map(curly), t: names.indexOf(s.team ?? ""), u: s.trade ? "What it means for both teams" : dayOf(s.at, now), ...(/^https:/.test(to) && { out: true as const }) }; });
  const byId = new Map(r.players.map((p) => [p.espn, nth.get(playerHref(p.espn))])), pages = PAGES(r.hurt?.men.length ?? 0), share = (x: number) => (x < 0.01 ? "under 1%" : `${Math.round(x * 100)}%`);
  for (const race of r.awards?.races ?? []) { const [one, two] = [...race.men].filter((m) => m.now != null).sort((a, b) => b.now! - a.now!), m = one && byId.get(one.id), g = pages.find((p) => p.h === awardHref(race.key)); if (g && m != null) g.lead = { m, line: `${shortName(one.name)} has ${chance(share(one.now!))} chance`, under: `${two ? `${shortName(two.name)} is next at ${share(two.now!)}, by` : "By"} betting odds` }; }
  return { players, teams, coaches, news, pages, report: !!r.hurt && +now - Date.parse(r.hurt.seen) < 12 * 3600_000 };
}

export async function findFacts(env: Env, now = new Date()): Promise<FindFacts> {
  const S = env.STATS_DB!, off = <T,>(name: string, v: T) => (e: unknown): T => { caught(`search ${name}`)(e); return v; }, since = nightOf(new Date(+now - 2 * DAY));
  // without its names there is nothing to search; any other part may be missing
  const [rows, hurt, coming, done, ranks, news, people, stars, ahead, awards, marks] = await Promise.all([
    S.batch<any>([S.prepare("SELECT player_id pid, espn_id espn, name, team_espn_id team FROM players WHERE active = 1 AND team_espn_id IS NOT NULL AND espn_id IS NOT NULL"), S.prepare("SELECT espn_id id, abbr, name FROM teams ORDER BY name"), S.prepare("SELECT espn_id espn, name, team_espn_id team FROM coaches c WHERE last_seen = (SELECT MAX(last_seen) FROM coaches x WHERE x.team_espn_id = c.team_espn_id)")]),
    savedHurt(env).catch(off("injuries", null)), comingGames(env, now).catch(off("next games", [])), env.DB.prepare("SELECT event_id id FROM game_reports WHERE status = 'ok' AND night >= ?").bind(`${since.slice(0, 4)}-${since.slice(4, 6)}-${since.slice(6)}`).all<{ id: string }>().then((x) => x.results).catch(off("finished games", [] as { id: string }[])),
    readRankings(env, now).catch(off("records", null)), savedNews(env).catch(off("news", null)), readPeople(env, now).catch(off("best players", null)), todaysStars(env, now).catch(off("stars", null)),
    readAhead(env, now).catch(off("stars later", null)), readAwards(env, now).catch(off("awards", null)), S.prepare(`SELECT player_id pid, ${["pts", "reb", "ast"].map((k) => `json_extract(data,'$.s.${k}[0]') ${k}`).join()} FROM season_marks WHERE season = ? AND player_id > 0`).bind(seasonOf(now)).all<NonNullable<Raw["marks"]>[number]>().then((x) => x.results).catch(off("averages", [])),
  ]);
  const [players, teams, coaches] = rows.map((x) => x.results) as [Raw["players"], Raw["teams"], Raw["coaches"]], text = <T extends object>(l: T[], ...k: (keyof T)[]) => l.map((x) => ({ ...x, ...Object.fromEntries(k.map((y) => [y, String(x[y])])) }));
  return factsFrom({ players: text(players, "espn", "team"), teams: text(teams, "id"), coaches: text(coaches, "espn", "team"), hurt, coming, played: new Set(done.map((x) => String(x.id))), ranks, news: news?.rows ?? [], best: (people?.best ?? []).map((b) => b.espn), stars: new Map(Object.values(stars?.teams ?? {}).flat().filter((s) => !s.fill).map((s) => [s.pid, s.power])), tonight: stars?.teams, later: ahead?.stars, awards, marks }, now);
}

/** The games on right now, for the page that is open: {game: [when, visitors' score, home score]}. Asked for by the phone, so the page never waits for ESPN and never holds an old score. */
export async function scores(fetcher: typeof fetch = fetch, now = new Date()): Promise<Response> {
  const l = await slateNow(fetcher, now).then((x) => x.games, (e) => (console.warn("search scores:", e), []));
  return Response.json(Object.fromEntries(l.filter((g) => g.state !== "pre").map((g) => [g.id, [clockOf(g).replace(/^Half$/, "Halftime"), g.away.score, g.home.score]])), { headers: { "cache-control": "no-store" } });
}

/* ---------- finding and drawing it, on the phone ---------- */
/** Words of a question around the name: "when is cade back" is a search for Cade. */
const SKIP = "when is are was will be back the a an of for and how who what whats whens game games next tonight today playing play return returning injury injuries injured hurt out does do his he news update status s";
/** `found(text)` is what fits, best first; `drawn(text)` the HTML for it. Kept apart from any page and any box, so both can move. */
export const SEARCH_JS = String.raw`const finder=D=>{const P=D.players,T=D.teams,C=D.coaches,G=D.pages,plain=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.'’]/g,""),E=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
P.forEach(x=>x.y="p");T.forEach(x=>x.y="t");C.forEach(x=>x.y="c");G.forEach(x=>x.y="g");D.news.forEach(x=>x.y="n");const all=[...T,...P,...C,...G],by=new Map(all.map(x=>[x.h,x]));
const SKIP=new Set("${SKIP}".split(" ")),has=(x,w)=>(" "+x.k).includes(" "+w),whole=(x,w)=>(" "+x.k+" ").includes(" "+w+" ");
// one letter wrong, missing, extra or swapped: only asked when nothing fits as typed
const near=(a,b)=>{if(Math.abs(a.length-b.length)>1)return false;let i=0;while(i<a.length&&a[i]===b[i])i++;const x=a.slice(i),y=b.slice(i);return x.slice(1)===y.slice(1)||x===y.slice(1)||x.slice(1)===y||x.length>1&&x[0]===y[1]&&x[1]===y[0]&&x.slice(2)===y.slice(2)},close=(x,w)=>w.length>3&&x.k.split(" ").some(k=>k.length>3&&(near(k,w)||near(k.slice(0,w.length),w)));
const pick=(ws,fits)=>{const q=ws.join(" "),l=ws[ws.length-1],of=A=>{const m=A.filter(x=>ws.every(w=>fits(x,w)));return[...m.filter(x=>whole(x,q)),...m.filter(x=>!whole(x,q)&&whole(x,l)),...m.filter(x=>!whole(x,q)&&!whole(x,l))]};return{t:of(T),p:of(P),c:of(C),g:of(G)}};
const first=(r,q)=>{const t=r.t[0],p=r.p[0];return t&&(whole(t,q)||!p||!whole(p,q)&&t.k.startsWith(q))?t:p||t||r.c[0]||r.g[0]};
const found=text=>{const typed=plain(text).split(/[^a-z0-9]+/).filter(Boolean);if(!typed.length)return null;const some=typed.filter(w=>!SKIP.has(w)),ws=some.length?some:typed,q=ws.join(" ");let tops=[],r;
for(const fits of[has,close]){r=pick(ws,fits);if(!some.length)r.t=r.p=r.c=[];const full=fits===has&&some.length<typed.length&&G.find(x=>whole(x,typed.join(" ")));if(full)r.g=[full,...r.g.filter(x=>x!==full)];const f=full||first(r,q);if(f){tops=[f];break}
if(some.length>1){const each=some.map(w=>first(pick([w],fits),w)).filter(Boolean).filter(x=>x.y==="p"||x.y==="t");if(each.length===some.length){tops=[...new Set(each)].slice(0,3);r={t:[],p:[],c:[],g:[]};break}}}
const f=tops[0],rest=[...(f&&f.y==="t"?[...r.t,...r.p]:[...r.p,...r.t]),...r.c,...r.g].filter(x=>!tops.includes(x)),news=D.news.filter(x=>f?f.y==="p"?x.who.includes(f.n):f.y==="t"?T[x.t]===f:false:some.length&&some.every(w=>has(x,w))).slice(0,2);return{tops,rest,news}};
const now=new Date(),away=now.toLocaleString("en-US",{timeZone:"America/New_York"})!==now.toLocaleString("en-US"),Z=s=>E(away?s.replace(/(, \d{1,2}:\d\d)$/,"$1 ET"):s);
const face=(x,z)=>{const t=T[x.t],p=x.p;return'<svg class="fa" viewBox="5 2 90 90" width="'+z+'" height="'+z+'" style="background:'+t.kit[0]+'" aria-hidden="true"><g data-j="'+(p?p[0]:0)+'" data-c="'+t.kit[1]+","+t.kit[2]+'"'+(p?"":' transform="translate(9 11) scale(.82)"')+"></g>"+(p?'<image href="'+p[1]+'" width="100" height="100"/>':"")+"</svg>"};
const IC=${JSON.stringify(ICONS)},icon=k=>'<i class="si"><svg viewBox="0 0 256 256" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="'+IC[k]+'"/></svg></i>';
const row=(h,pic,b,by,small,more="")=>'<a class="sr" href="'+E(h)+'"'+more+">"+pic+"<span><b>"+E(b)+(by?"<i>"+E(by)+"</i>":"")+"</b>"+(small?"<small>"+small+"</small>":"")+"</span></a>",keep=x=>' data-keep="'+E(x.h)+'"';
// one line: who he is, and what is wrong with him when something is. Under his own team's name the team isn't said again
const line=(x,own)=>x.y==="p"?row(x.h,face(x,44),x.n,x.hurt&&!own?T[x.t].n:"",x.hurt?Z(x.hurt.line):own?"":E(T[x.t].n),keep(x)):x.y==="t"?row(x.h,x.logo,x.n,"",E(x.rec),keep(x)):x.y==="c"?row(x.h,face(x,44),x.n,"",E(T[x.t].n+" coach"),keep(x)):x.y==="n"?row(x.h,icon("news"),x.n,"",E(x.u),x.out?' target="_blank" rel="noopener"':""):row(x.h,icon(x.i),x.n,"",E(x.u),keep(x));
const DO={maybe:"Could play",doubtful:"Probably won’t play",out:"Won’t play"},plays=x=>{const g=T[x.t].g;return g?g.on?"Playing now "+g.who:(DO[x.q]||"Plays")+" "+g.who+" "+g.day+", "+g.w.split(", ").pop():""};
// the two lines of an answer: the one that matters, then the rest
const two=x=>x.y==="t"?[x.next,x.rec]:x.y==="c"?[T[x.t].next,T[x.t].n+" coach"]:x.y==="g"?x.lead?[x.lead.line,x.lead.under]:["",x.u]:x.hurt?[x.hurt.line,x.hurt.under]:[plays(x)||x.a||"",plays(x)?x.a||"":""];
const pic=(x,z)=>x.y==="t"?x.logo:x.y==="g"?face(P[x.lead.m],z):face(x,z),who=(s,c)=>'<span class="ph '+({out:"x",doubtful:"x q",maybe:"q"}[s[1]]||"")+'">'+face(P[s[0]],36)+'<u>'+E(P[s[0]].n)+({out:" out",doubtful:" doubtful",maybe:" in doubt"}[s[1]]||"")+"</u></span>";
// a team's next game as on Games: both teams, the home team below, with their stars, and the score once it is on
const game=(g,go)=>{const l=F.live&&F.live[g.id],side=i=>{const[t,m]=g.two[i];return'<span class="tm">'+T[t].logo+"<span>"+E(T[t].n)+"</span>"+(l?"<b>"+E(l[i+1])+"</b>":'<span class="ps">'+m.map(who).join("")+"</span>")+"</span>"},h="<em>"+Z(l?l[0]:g.w)+"</em>"+side(0)+side(1);return go?'<a class="gm" href="'+E(go)+'">'+h+"</a>":'<span class="gm">'+h+"</span>"};
const top=x=>{if(x.y==="g"&&!x.lead)return line(x);const[big,under]=two(x),t=x.y==="t"&&x.g;
return'<div class="st"><a href="'+x.h+'"'+keep(x)+'><span class="sh">'+pic(x,64)+"<span><b>"+E(x.n)+(x.y==="g"?" race":"")+"</b><small>"+E(x.y==="t"?x.rec:x.y==="c"?under:x.y==="g"?P[x.lead.m].n+" leads":T[x.t].n)+"</small></span><u></u></span>"+(t?"":(big?"<p>"+Z(big)+"</p>":"")+(under&&x.y!=="c"&&x.y!=="t"?"<p>"+Z(under)+"</p>":""))+"</a>"+(t?game(x.g,x.go):"")+"</div>"};
// several at once: one card, a row for each (his pick)
const both=l=>'<div class="st duo">'+l.map(x=>{const[big,under]=two(x);return'<a href="'+x.h+'"'+keep(x)+">"+(x.y==="g"&&!x.lead?icon(x.i):pic(x,56))+"<span><b>"+E(x.n)+(x.y==="p"?" <i>"+E(T[x.t].n)+"</i>":"")+"</b>"+(big?"<strong>"+Z(big)+"</strong>":"")+(under?"<small>"+Z(under)+"</small>":"")+"</span><u></u></a>"}).join("")+"</div>";
const head=(s,x)=>x?"<h2>"+s+"</h2>"+x:"",list=(a,own)=>a.map(x=>line(x,own)).join(""),ask=q=>'<div class="ak">'+row("/ask#ask="+encodeURIComponent(q.trim()),icon("ask"),"Ask about “"+q.trim()+"”")+"</div>";
const drawn=(text,last=[])=>{const r=found(text);if(!r){const l=last.map(h=>by.get(h)).filter(Boolean);return head("You opened",list(l.slice(0,4)))+head("Go to",list(G.slice(0,l.length?4:7)))}
const f=r.tops[0],one=r.tops.length===1;if(!f&&!r.news.length)return'<p class="sub">Nothing called “'+E(text.trim())+"” here.</p>"+ask(text);let own="",news=head(f?f.y==="p"?"New about him":"News":"",list(r.news))||list(r.news);
if(f&&f.y==="t"&&one){const men=P.filter(p=>T[p.t]===f),bad=men.filter(p=>p.hurt).slice(0,5);own=head("Hurt",list(bad,true))+news+head(bad.length?"Rest of the team":"The team",list(men.filter(p=>!p.hurt).slice(0,6),true));news=""}
if(f&&f.h==="/hurt")own=head("The biggest names",list(P.filter(p=>p.hurt&&!/^Rest\b/.test(p.hurt.line)).slice(0,8)));
if(f&&f.y==="p"&&one){own=news+(f.r&&r.rest.filter(x=>x.y!=="c"&&x.y!=="g").length<3/* more than that: still typing */?head("On his page",row(f.h+"#trends",icon("trend"),"Trends","","His career and this season’s games",keep(f))+row(f.h+"#shots",icon("shots"),"Where he shoots from","","Spots and how well",keep(f))):"");news=""}
if(f&&f.lead&&one)own=line(G.find(x=>x.h==="/stats/awards"));
const rest=r.rest.filter(x=>!(f&&f.lead&&x.h==="/stats/awards")).slice(0,f&&f.y==="t"?2:7);return(one?top(f):f?both(r.tops):"")+own+(own&&rest.length?head(f.y==="p"?"Other matches":"More",list(rest)):list(rest))+news+ask(text)};const F={found,drawn,live:null};return F};`;

/** The jerseys are one file for all men, kept by the phone for good: a face is there at once and its shirt the moment the file is. */
const PAGE_JS = `{${FIND_JS}const el=document.getElementById("sq"),out=document.getElementById("so"),D=JSON.parse(document.getElementById("sd").textContent),F=finder(D),KEY="nbaFound",last=()=>{try{return JSON.parse(localStorage.getItem(KEY))||[]}catch(x){return[]}};let J=null;
const dress=()=>{if(J)for(const g of out.querySelectorAll("g[data-j]:empty")){const j=J[g.dataset.j],c=g.dataset.c.split(",");if(j)g.innerHTML='<path d="'+j[0]+'" fill="'+c[0]+'"/><path d="'+j[1]+'" fill="'+c[1]+'"/>'}},draw=()=>{out.innerHTML=F.drawn(el.value,last());dress()};
const pen=document.getElementById("pen");if(pen)el.value=pen.value;/* typed while this page was on its way */draw();box(el,draw);el.closest("main").addEventListener("opened",()=>el.focus({preventScroll:true}));fetch(${JSON.stringify(JERSEYS_PATH)}).then(r=>r.ok?r.json():null).then(j=>{J=j;dress()}).catch(()=>{});
out.addEventListener("click",e=>{const a=e.target.closest("[data-keep]");if(a)try{localStorage.setItem(KEY,JSON.stringify([a.dataset.keep,...last().filter(h=>h!==a.dataset.keep)].slice(0,4)))}catch(x){}});
when(window,"pageshow",()=>{if(!el.value)draw()});
// scores, only while a game is on and this page is the one being looked at
const on=D.teams.flatMap(t=>t.g?[t.g.at]:[]),score=()=>{if(document.hidden||!on.some(t=>t<=Date.now()))return;fetch("/api/live/scores").then(r=>r.ok?r.json():null).then(l=>{if(l&&JSON.stringify(l)!==JSON.stringify(F.live)){F.live=l;if(el.value&&out.querySelector(".gm"))draw()}}).catch(()=>{})};score();every(score,20000);
// a scroll puts the keyboard away, so the results have the whole screen
out.addEventListener("touchmove",()=>{if(document.activeElement===el)el.blur()},{passive:true});
if(pen||!el.value)el.focus({preventScroll:true})}`;

const CSS = `${FIND_BOX_CSS}.sb{display:flex;align-items:center;gap:12px}.sb .fd{flex:1;min-width:0}.sb .fd:focus-within{outline:0}.sb>a{flex:none;height:48px;line-height:48px;font-weight:600;color:var(--fg);text-decoration:none}.sb>a:active{opacity:.55}#so{margin-top:10px}#so h2{font-size:14px;font-weight:400;letter-spacing:0;color:var(--mut);margin:16px 0 2px}#so .sub{margin:16px 0}
.sr{display:flex;align-items:center;gap:12px;min-height:60px;padding:7px 0;border-bottom:1px solid var(--line);color:var(--fg);text-decoration:none;box-sizing:border-box}.sr>span:last-child{flex:1;min-width:0}.sr b{display:block;font-weight:600;line-height:1.25}.sr b i{font-style:normal;font-weight:400;font-size:14px;color:var(--mut);margin-left:8px}.sr small{display:block;font-size:14px;line-height:1.35;color:var(--mut);margin-top:1px}.si{flex:none;width:44px;height:44px;border-radius:50%;background:var(--pale);display:grid;place-items:center}.ak{margin-top:14px}.ak .sr{border:0}.fa{flex:none;border-radius:50%}
.lgo{flex:none;display:block;width:44px;height:44px}.lgo img{display:block;width:100%;height:100%}.lgo:empty{box-sizing:border-box;border:8px solid #fff;border-radius:22px;background:var(--c)}
.st{background:var(--pale);border-radius:18px;padding:14px 16px;margin-bottom:6px}.st>a{display:block;color:var(--fg);text-decoration:none}.sh .lgo{width:64px;height:64px}.st .lgo:empty{border-color:var(--pale);border-radius:50%}.sh{display:flex;align-items:center;gap:14px}.sh>span:not(.lgo){flex:1;min-width:0}.sh b{display:block;font-size:22px;line-height:1.15;font-weight:700;letter-spacing:-.02em}.sh small{display:block;margin-top:2px;font-size:14px;color:var(--mut)}.sh u{flex:none;width:9px;height:9px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:3px}
.st p{margin:10px 0 0;font-size:18px;line-height:1.3;font-weight:600;color:var(--fg);text-wrap:balance}.st p+p{margin-top:3px;font-size:16px;font-weight:400;color:var(--body)}
.gm{display:block;margin-top:12px;border-top:1px solid #d9dee7;padding-top:10px}.gm em{display:block;font-style:normal;font-weight:600}.tm{display:flex;align-items:center;gap:10px;height:44px;font-size:18px;font-weight:600}.tm+.tm{margin-top:2px}.tm>span:nth-child(2){flex:1;min-width:0;white-space:nowrap}.tm .lgo{width:32px;height:32px}.tm .lgo:empty{border-width:6px}.tm b{font-size:22px;font-weight:700}.ps{display:flex;gap:6px}.ph{position:relative;display:block}.ph .fa{display:block;width:var(--f);height:var(--f)}.gm{--f:min(36px,calc((100vw - 210px)/4))}.ph u{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.ph.x svg{filter:grayscale(1);opacity:.6}.ph.x:after{content:"";position:absolute;left:3px;right:3px;top:calc(var(--f)/2 - 1px);height:2px;background:var(--fg);transform:rotate(-45deg)}.ph.q:before{content:"?";position:absolute;z-index:1;right:-3px;bottom:-3px;width:16px;height:16px;border-radius:50%;background:#fff;font-size:14px;line-height:16px;font-weight:700;text-align:center}
.duo{padding:4px 16px}.duo a{display:flex;align-items:center;gap:12px;padding:12px 0}.duo a+a{border-top:1px solid #d9dee7}.duo a>span:not(.lgo){flex:1;min-width:0}.duo .lgo{width:56px;height:56px}.duo b{display:block;font-size:18px;font-weight:700;line-height:1.2}.duo b i{font-style:normal;font-weight:400;font-size:14px;color:var(--mut);margin-left:5px}@media(max-width:350px){.duo b i{display:block;margin:1px 0 0}}.duo strong{display:block;font-weight:600;line-height:1.3;margin-top:3px}.duo small{display:block;font-size:14px;color:var(--mut);margin-top:2px}.duo u{flex:none;width:9px;height:9px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:3px}
:is(.sr,.st>a):active{opacity:.55}:is(.sr,.st>a,.sb>a):focus-visible{outline:2px solid var(--fg);outline-offset:2px}`;

export const searchHtml = (d: FindFacts): Response => page("Search", `${nav("none")}<div class="sb">${findBox("sq", "Search anything", "Search players, teams and everything else")}<a href="/" data-quit>Cancel</a></div><div id="so" aria-live="polite"></div><script type="application/json" id="sd">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>`, { css: CSS, script: `${SEARCH_JS}${PAGE_JS}`, about: "Every player, team and page" });
export const searchPage = async (env: Env, now = new Date()): Promise<Response> => searchHtml(await findFacts(env, now));
