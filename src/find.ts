/**
 * The engine of the site's search: what a few typed words mean (Daston, Jan 1 2027: "Making a great search on the backend and indexing and making it state of the art quality to find what a user needs semantically as well").
 * It reads the whole text at once and splits it into a name ("steph", "golden state"), what is asked about it ("back", "next game", "trends") and words that say nothing ("when is"), and keeps the split that explains the most.
 * That is how "when is cade back", "lakers coach" and "luka vs sga" are understood, and how it knows when it is NOT sure: a word nothing explains, or a name two men share as equals, never puts an answer on top.
 * Rules, never a model, and it runs on the phone, so results are there with each letter. What only its meaning can find ("the tall French guy") is the second half, `/api/find` (src/findmeaning.ts).
 * It draws nothing: that is src/search.ts. scripts/fixtures/find-searches.txt holds real searches and what each should find: add each one that goes wrong there first.
 */
import { CALLED } from "./shortnames";
import { normName } from "../stats/src/norm";

/** What was asked about the name. "back": is he hurt, when does he return. "game": the next one, or the score. "team": who is on it. "said": what experts say. "why": what is going on with him. */
export type Want = "" | "back" | "game" | "team" | "stats" | "news" | "said" | "why";

/** Small letters, no accents, dots or apostrophes, a space for a dash: how a name is stored and how typed words are read. The same as `plain` in the script. */
export const plainWords = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.'’]/g, "").replace(/ı/g, "i").replace(/đ/g, "d").replace(/ł/g, "l").replace(/ø/g, "o").replace(/[^a-z0-9]+/g, " ").trim();

/* ---------- what each thing is called ---------- */
/** Names fans type that are in no roster. Only names one man has. */
const MEN: Record<string, string> = {
  "paul george": "pg13|pg 13|playoff p", "bronny james": "lebrons son|lebron son|lebron james jr",
  "giannis antetokounmpo": "greek freak|the greek freak", "nikola jokic": "joker|the joker", "anthony edwards": "ant man|antman", "lebron james": "king james|bron|lbj", "stephen curry": "chef curry|steph curry", "kevin durant": "slim reaper", "james harden": "the beard|beard", "joel embiid": "the process", "jimmy butler": "jimmy buckets",
  "kawhi leonard": "the claw", "victor wembanyama": "the alien", "tyrese haliburton": "hali", "domantas sabonis": "domas", "michael porter": "mpj", "jaren jackson": "jjj|trip j", "kentavious caldwell pope": "kcp", "luguentz dort": "lu dort", "jalen williams": "jdub|j dub", "brandin podziemski": "podz", "shai gilgeous alexander": "sga|shai", "demar derozan": "deebo",
  "jamal murray": "blue arrow", "trae young": "ice trae", "devin booker": "book|dbook", "damian lillard": "dame dolla", "nickeil alexander walker": "naw", "collin murray boyles": "cmb", "robert williams": "rob williams|timelord", "moritz wagner": "mo wagner", "cameron johnson": "cam johnson", "herbert jones": "herb jones", "sandro mamukelashvili": "mamu", "desmond bane": "dez bane",
};
/** The codes other scoreboards use where ESPN's differ, cities, and what fans say. A city two teams share is given to both. */
const TEAMS: Record<string, string> = {
  GS: "gsw|dubs|golden state|san francisco|sf|bay area", NY: "nyk|new york|knickerbockers", SA: "sas|san antonio", NO: "nop|nola|new orleans|pels", PHX: "pho|phoenix|phx", BKN: "brk|brooklyn", UTAH: "uta|utah|salt lake city", WSH: "was|wiz|washington|dc", PHI: "sixers|76ers|philly|philadelphia|seventy sixers", CLE: "cavs|cavaliers|cleveland", DAL: "mavs|mavericks|dallas", MIN: "minny|wolves|timberwolves|twolves|t wolves|minnesota",
  POR: "blazers|trail blazers|trailblazers|portland|rip city", LAL: "los angeles|la|lake show", LAC: "los angeles|la|clips", OKC: "oklahoma city|oklahoma", MEM: "memphis|grizz|griz", MIL: "milwaukee", ATL: "atlanta", BOS: "boston|cs", CHA: "charlotte", CHI: "chicago", DEN: "denver|nugs", DET: "detroit", HOU: "houston", IND: "indiana|indy|indianapolis", MIA: "miami", ORL: "orlando", SAC: "sacramento|sac", TOR: "toronto|raps",
};
const COACHES: Record<string, string> = { "erik spoelstra": "spo|coach spo", "j b bickerstaff": "jb bickerstaff", "tyronn lue": "ty lue" };
const SUFFIX = / (?:jr|sr|ii|iii|iv|v)$/, uniq = (l: string[]) => [...new Set(l.filter(Boolean))];
/** Every way to write one man, best first: [names that are only his, his last name, his first]. `own`: a shared last name that fans give to him ("Mitchell"). */
export function manNames(full: string, coach = false): { a: string[]; l: string; f: string; own?: 1 } {
  const k = normName(full), all = plainWords(full), bare = all.replace(SUFFIX, ""), f = plainWords(full.trim().split(/\s+/)[0]), l = bare.slice(f.length + 1), called = coach ? undefined : CALLED[k], c = called ? plainWords(called) : "";
  const given = (coach ? COACHES : MEN)[k] ?? "";
  return { a: uniq([bare, all, ...(c && c !== l ? [c, ...(c.includes(" ") || c === f ? [] : [`${c} ${l}`])] : []), ...given.split("|")]), l, f, ...(c && c === l && { own: 1 as const }) };
}
export const teamNames = (abbr: string, nick: string, full: string): string[] => uniq([plainWords(nick), plainWords(full), abbr.toLowerCase(), ...(TEAMS[abbr] ?? "").split("|"), plainWords(full).split(" ").pop()!]);

/** The site's own pages: [name, address, what is there, the ways to ask for it]. The order of words, "the", "best" and plurals don't matter; each way has to be matched whole to be sure. */
export const PAGE_WORDS: [name: string, href: string, under: string, ways: string][] = [
  ["Injuries", "/hurt", "Who is out, and when each could return", "injury|injured|hurt|out|injury report|injury list|who is out|who is hurt|who is hurt tonight|who is out tonight|injury news|injury update|out tonight|injured player|hurt player|questionable|return date|who can play tonight|who cant play|who is not playing|broken|sidelined|dnp|missing time|when is everyone back|il"],
  ["Team rankings", "/stats/teams", "All 30, offense and defense", "standing|nba standing|ranking|team ranking|power ranking|best team|top team|worst team|net rating|title odds|championship odds|contender|who will win the title|team stats|best record|east standing|west standing|who will win it all|who will win the championship|title favorite|finals favorite|best offense|best defense|worst defense|worst offense|playoff picture|playoff race|seed|seeding|tier list|ladder|first place|last place|tanking|lottery|strength of schedule"],
  ["Best players", "/stats/players", "Everyone, in order of EPM", "best player|top player|player ranking|epm|epm ranking|top 10 player|top 100 player|player stats|mvp ladder|league leader|stat leader|worst player|darko|who is the best|goat right now|best in the world|best player alive|top 5|top 5 player|top 10|top 20 player|top 50 player|player tier|raptor|lebron metric|advanced stat|impact|scoring leader|leading scorer|point leader|ppg leader|rebound leader|stat"],
  ["Awards", "/stats/awards", "Who is favored for each", "award|award odds|award race|trophy|award favorite"],
  ["Tonight’s games", "/", "Every game, and which to watch", "game|games tonight|game today|tonight|today|schedule|score|scoreboard|live game|live score|what game are on|home|final score|last night|tonight score|what to watch|calendar|what should i watch|what to watch tonight|who is playing tonight|who play tonight|game on tonight|good game tonight|matchup|matchup tonight|upcoming game|tv schedule|what channel|last night game|last night score|yesterday score|result|recap"],
  ["The Daily Lion", "/brief", "The morning’s read", "daily lion|brief|morning brief|daily brief|morning read|lion|read|daily read|newsletter|today read"],
  ["What happened", "/news/happened", "The news, biggest first", "news|latest news|nba news|trade|trades|trade news|trade rumor|rumor|signing|what happened|headline|transaction|free agent|breaking news|buyout|who got traded|trade deadline|who got signed|who got fired|signed|waiver|waived|suspension|drama|gossip|woj|shams|scoop|latest|whats new|whats happening"],
  ["What players said", "/news/said", "Quotes from last night", "quote|player quote|what player said|press conference|interview|presser|what did they say|locker room|postgame interview|comment|trash talk|beef"],
  ["Next stars", "/stats/next", "The best young players", "next star|young star|young player|best young player|future star|prospect|rookie|best rookie|rookie ranking|sophomore|best sophomore|rising star|up and coming|future superstar|best first year player|best young talent|youth|who is next|next superstar|draft class|rookie class|second year player|up and comer|potential|ceiling"],
  ["Best at each skill", "/stats/best", "Shooting, passing, finishing and more", "skill|best at each skill|best skill"],
  ["Best shooters", "/stats/best/shooting", "Who shoots threes best", "shooter|best shooter|best shooting|shooting|three point shooter|3 point shooter|best three point shooter|best 3 point shooter|sniper|who shoots best|three point leader|best from three|true shooting|ts|efficiency|free throw shooter|who cant miss|long range|long range shooter|deep three|3pt|3pt leader|3 point percentage|most threes|who make the most threes|catch and shoot|best free throw shooter"],
  ["Best passers", "/stats/best/passing", "Who sets up teammates best", "passer|best passer|passing|playmaker|best playmaker|playmaking|assist|assist leader|best point guard|unselfish player|best vision|who pass the best|dime|set up teammate|floor general|best ball handler"],
  ["Best at guarding the ball", "/stats/best/guarding", "Who experts trust on the ball", "defender|best defender|perimeter defender|on ball defender|lockdown defender|guarding|best perimeter defense|stopper|best on ball defender|who guard the best|nobody can get past|perimeter defense|lockdown|best defensive guard|best wing defender|clamp|steal leader|steal"],
  ["Best at getting his own shot", "/stats/best/own-shot", "Who scores without help", "isolation|iso|iso scorer|isolation scorer|shot creator|self created|best scorer|own shot|getting his own shot|bucket getter|off the dribble|one on one|1 on 1|best one on one player|hardest shot|tough shot maker|shot maker|midrange|mid range|best mid range shooter|pull up|step back|unguardable"],
  ["Best at finishing at the rim", "/stats/best/finishing", "Who scores most at the basket", "finisher|finishing|finish at the rim|rim finisher|dunker|layup|slasher|who finish at the rim|lob threat|dunk|best dunker|layup leader|who get to the rim|driver|driving|athletic finisher|paint scorer"],
  ["Most changed", "/stats/changed", "Who is better or worse than last season", "most changed|breakout|breakout player|who got better|who got worse|better than last year|worse than last year|who improved|decline|regressed|who got way better|who got way worse|fell off|fell off a cliff|washed|who is washed|biggest jump|biggest leap|surprise player|career year|leveling up|disappointment|disappointing player|most disappointing player"],
  ["With and without", "/stats/with", "How players change when a teammate sits", "with and without|on off|onoff|without|teammate|on off stats|when he sits|without him|who make teammate better|makes others better|duo|best duo|pair"],
  ["Rim defense", "/stats/rim", "The centers who protect it best", "rim defense|rim protector|rim protection|shot blocker|block|block leader|blocked shot|who block the most shot|best center|defensive center|big man defense|paint defense|swat|who swat the most|shot blocking|best shot blocker|who protect the rim|bpg|big man|best big man"],
  ["Coaches", "/stats/coaches", "How each coach runs his team", "coach|best coach|coaching|head coach|lineup decision|challenge|who call the play|substitution|rotation|best rotation|play calling|after timeout|ato|timeout|new coach|fired coach"],
  ["How teams play", "/stats/styles", "Every team’s style", "style|team style|play style|style of play|pace|fast team|slow team|fastest team|how team play|three heavy team|offensive style|defensive style|which team run the most|who run the most|team that run|transition team|run and gun|team that shoot a lot of threes|who shoot the most threes|post up team|identity|scheme|small ball"],
  ["Misleading records", "/stats/records", "Whose record is better or worse than the team", "misleading record|paper tiger|fraud|fraud team|biggest fraud|who is a fraud|frauds|overrated team|underrated team|lucky team|luckiest team|unlucky team|unluckiest team|record luck|expected record|expected wins|expected win loss|pythagorean|pythagorean record|luck adjusted record|close game record|record in close game|fake good|who is for real|better than their record|worse than their record|team to watch out for|sleeper team"],
  ["Season in chapters", "/stats/chapters", "Each team’s season so far", "chapter|season in chapters|season so far|season story|win streak|losing streak|streak|hot team|cold team|hottest team|coldest team|who is on a run|who is rolling|turning point|momentum"],
  ["All-NBA teams", "/award/nba", "Who makes the three teams", "all nba|all nba team|first team all nba|all nba odds"],
  ["All-Stars", "/award/stars", "Who makes the game", "all star|all star game|all star team|all star odds|all star voting|all star starter|who make the all star team|all star reserve|fan vote|all star vote"],
  ["MVP", "/award/mvp", "Who is favored", "mvp|mvp odds|mvp race|mvp favorite|most valuable player|who is winning mvp|who will win mvp"],
  ["Rookie of the Year", "/award/roy", "Who is favored", "rookie of the year|roty|roy|rookie of the year odds|roy odds|roy race"],
  ["Defensive Player of the Year", "/award/dpoy", "Who is favored", "defensive player of the year|dpoy|dpoy odds|dpoy race"],
  ["Most Improved", "/award/mip", "Who is favored", "most improved|most improved player|mip|mip odds|most improved race"],
  ["Sixth Man", "/award/6moy", "Who is favored", "sixth man|sixth man of the year|6th man|6th man of the year|6moy|bench player|best bench player|off the bench|best off the bench|who score off the bench|bench scorer|best bench"],
  ["Coach of the Year", "/award/coy", "Who is favored", "coach of the year|coy|coy odds"],
  ["Clutch Player", "/award/clutch", "Who is favored", "clutch|clutch player|clutch player of the year|most clutch|best closer|last second shot|buzzer beater|late game|crunch time|who close game|game winner|closer"],
  ["Ask", "/ask", "Any question, answered from the shows", "ask|question|ask a question|my questions|history"],
  ["Account", "/account", "Sign in, friends and where you’re signed in", "account|setting|settings|profile|log out|logout|sign out|password|change password|friends|invite|face id|sign in|login|change my password|my account|friend"],
  ["Alerts", "/account/alerts", "What may ring your phone", "alert|notification|push notification|phone alert|turn off notification|turn on notification|turn off alert|mute|ring"],
];

/* ---------- reading what was typed, on the phone ---------- */
/** Words that ask but don't say about what. */
const SAYS_NOTHING = "when is are was were will be been being the a an of for and or how who whos what whats whens where does do did has have had his he him her their they it its my me i im we our you to in on at with from by as this that these there so just about any some s show tell give find see looking look nba player players team teams basketball right now currently season year please can could should would if doing like get go vs versus against v x";
/** What is asked about a name, the first that is there wins. Beside no name these words are pages. */
const ASKED: [Want, string][] = [
  ["why", "why|wrong|whats up|what is up|going on|happened to|happening with|deal with|struggling|slump|bad|good|better|worse|overrated|underrated"],
  ["said", "experts|expert|analysts|say|says|said|saying|think|thinks|thoughts|opinion|opinions|talk|talking|people|podcast|podcasts|quotes|quote"],
  ["back", "back|hurt|injury|injuries|injured|inj|out|return|returns|returning|returned|healthy|health|status|questionable|doubtful|probable|available|knee|ankle|foot|hamstring|calf|groin|hip|shoulder|wrist|hand|finger|elbow|quad|achilles|concussion|oblique|surgery|illness|sick|sit|sitting|rest|resting|date|timeline|miss|missing"],
  ["news", "news|latest|update|updates|trade|trades|traded|trading|rumor|rumors|signed|signing|waived|buyout|contract|extension|deal|fired|retire|retirement|suspended|fined|headlines"],
  ["stats", "stats|stat|numbers|averages|average|averaging|points|ppg|rebounds|assists|rpg|apg|per game|shooting|percentage|efficiency|epm|darko|trend|trends|trending|career|shot chart|shots|threes|blocks|steals|minutes|usage|rank|ranking|strengths|weaknesses|defense|offense|log"],
  ["game", "game|games|score|scores|win|won|lose|lost|beat|play|plays|playing|next|tonight|today|tomorrow|yesterday|last night|schedule|live|watch|channel|tv|final|result|results|box score"],
  ["team", "roster|lineup|lineups|starters|starting|starting five|starting lineup|rotation|depth chart|bench|record|standing|standings|squad"],
];
/** What someone is rather than what he is called: "serbian center", "rookie on dallas", "tall french guy on the spurs". From ESPN's rosters, so nothing about a man is typed in. */
export type Traits = [pos: string, country: string, inches: number, age: number, rookie: 0 | 1];
const FROM: Record<string, string> = {
  France: "french|france", Canada: "canadian|canada", Australia: "australian|australia|aussie", Spain: "spanish|spain", Germany: "german|germany", Nigeria: "nigerian|nigeria", Senegal: "senegalese|senegal", England: "english|england|british", Bahamas: "bahamian|bahamas", "Bosnia & Herzegovina": "bosnian|bosnia", Switzerland: "swiss|switzerland", Cameroon: "cameroonian|cameroon",
  Russia: "russian|russia", Serbia: "serbian|serbia|serb", "Dominican Republic": "dominican|dominican republic", Netherlands: "dutch|netherlands|holland", Georgia: "georgian", Italy: "italian|italy", Lithuania: "lithuanian|lithuania", Belgium: "belgian|belgium", Israel: "israeli|israel", Estonia: "estonian|estonia", Portugal: "portuguese|portugal", Croatia: "croatian|croatia", Nicaragua: "nicaraguan|nicaragua",
  Guinea: "guinean|guinea", Latvia: "latvian|latvia", Brazil: "brazilian|brazil", "New Zealand": "new zealand|new zealander|kiwi", "Türkiye": "turkish|turkey|turkiye|turk", Congo: "congolese|congo", "Democratic Republic of Congo": "congolese|congo", Japan: "japanese|japan", Slovenia: "slovenian|slovenia|slovene", Mexico: "mexican|mexico", Greece: "greek|greece", Sweden: "swedish|sweden|swede", Jamaica: "jamaican|jamaica",
  "South Sudan": "south sudanese|south sudan|sudanese", "Czech Republic": "czech|czech republic|czechia", Austria: "austrian|austria", Finland: "finnish|finland", Ukraine: "ukrainian|ukraine", Poland: "polish|poland", Argentina: "argentinian|argentine|argentina", China: "chinese|china", Montenegro: "montenegrin|montenegro",
};
/** The same for everything else that can be said of a man: [what it is, its words]. */
const KINDS: [string, string][] = [["C", "center|centers|big man|big men|big|bigs|5"], ["G", "guard|guards|point guard|point guards|pg|shooting guard|sg|combo guard"], ["F", "forward|forwards|power forward|pf|small forward|sf|wing|wings"], ["tall", "tall|tallest|seven footer|seven footers|7 footer|7 footers|giant|giants"], ["short", "short|shortest|small|smallest|little"], ["rookie", "rookie|rookies|first year"], ["young", "young|youngest|teenager|teenagers"], ["old", "old|oldest|veteran|veterans|vet|vets"], ["mates", "teammate|teammates"]];
const COACH = "coach coaches coached coaching headcoach";

/**
 * `reader(all)` gives `found(text)`: { tops, sure, want, rest, news }. `tops` is what goes on a card and is empty when it isn't sure. `all`: { players, teams, coaches, pages, news }, each thing with `a` (ways to write it), players and coaches with `l`, `f`, `own` and `t` (his team's place in `teams`), players with `w` (how well known, 0 to 1).
 * Each word of the text belongs to one piece: a name, what is asked, or nothing. A piece is worth the letters it explains times how well it fits.
 */
export const READER_JS = String.raw`const reader=D=>{
const plain=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.'’]/g,"").replace(/ı/g,"i").replace(/đ/g,"d").replace(/ł/g,"l").replace(/ø/g,"o").replace(/[^a-z0-9]+/g," ").trim(),set=s=>new Set(s.split(" "));
const IDLE=set(${JSON.stringify(SAYS_NOTHING)}),COACH=set(${JSON.stringify(COACH)}),TRAIT=new Map([...Object.entries(${JSON.stringify(FROM)}).flatMap(([c,l])=>l.split("|").map(w=>[w,c])).reduce((m,[w,c])=>m.set(w,[...(m.get(w)||["from"]),c]),new Map()),...${JSON.stringify(KINDS)}.flatMap(([k,l])=>l.split("|").map(w=>[w,[k]]))]),GUY=set("guy guys man men dude one ones star stars kid kids big european international foreign"),ASKED=${JSON.stringify(ASKED)}.map(([w,l],i)=>[w,i,new Set(l.split("|"))]);
// a plural and its single are one word to a page or a story, and so are "waived" and "waive"
const stem=w=>{if(w.length>4)w=w.replace(/ies?$/,"y").replace(/(s|x|ch|sh)es$/,"$1");if(w.length>3)w=w.replace(/([^s])s$/,"$1");return w.length>4?w.replace(/(...)ment$/,"$1").replace(/(..)ing$/,"$1").replace(/ed?$/,""):w};
const heard=new Map(),sound=w=>{let h=heard.get(w);if(h===undefined)heard.set(w,h=sounded(w));return h},sounded=w=>{for(const[a,b]of[[/ph/g,"f"],[/ck/g,"k"],[/kn/g,"n"],[/sch/g,"sh"],[/ch\b|cz|tch/g,"k"],[/gh/g,""],[/x/g,"ks"],[/q/g,"k"],[/z/g,"s"],[/c(?=[eiy])/g,"s"],[/c/g,"k"],[/y/g,"i"],[/v/g,"f"],[/d/g,"t"],[/j/g,"g"],[/(.)\1+/g,"$1"]])w=w.replace(a,b);return w[0]+w.slice(1).replace(/[aeiouhw]/g,"")};
// letters wrong, missing, extra or swapped between two words; stops counting past the limit
const off=(a,b,max)=>{if(Math.abs(a.length-b.length)>max)return 99;let p=[],q=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const r=[i];let low=i;for(let j=1;j<=b.length;j++){let v=Math.min(q[j]+1,r[j-1]+1,q[j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,p[j-2]+1);r.push(v);if(v<low)low=v}if(low>max)return 99;p=q;q=r}return q[b.length]};
// how well a typed word is the word of a name: 1 as written, less for its beginning or a slip. The last word may still be on its way
const fits=new Map(),fit=(w,n,last)=>{const k=w+(last?"+":" ")+n;let v=fits.get(k);if(v===undefined){if(fits.size>6e4)fits.clear();fits.set(k,v=fitted(w,n,last))}return v},fitted=(w,n,last)=>{if(w===n)return 1;if(last&&w.length>1&&n.startsWith(w))return.8+.15*w.length/n.length;if(w.length<4||n.length<4)return 0;const L=Math.min(w.length,n.length),max=L<6?1:L<9?2:3,d=off(w,n,max);if(d>max)return last&&w.length>5&&off(w,n.slice(0,w.length),1)<2?.72:0;const same=sound(w)===sound(n);if(w[0]!==n[0]&&!same&&d>1)return 0;if(d===max&&max>1&&!same&&d/L>.28)return 0;return Math.max(.6,1-d/L*(same?.7:1.1))};
const all=[...D.teams.map(x=>[x,"t"]),...D.players.map(x=>[x,"p"]),...D.coaches.map(x=>[x,"c"])].map(([x,y])=>({x,y,a:x.a.map(s=>s.split(" ")),l:x.l?x.l.split(" "):null,f:x.f,w:y==="t"?.9:y==="c"?.35:x.w||0}));
const count=(k)=>{const m=new Map();for(const e of all)if(e[k]){const s=String(e[k]).replace(/,/g," ");m.set(s,(m.get(s)||0)+1)}return m},lasts=count("l"),firsts=count("f");
const near=(w,n,end)=>{const v=fit(w,n,end);if(v)return v;if(w.length<2)return 0;const a=sound(w),b=sound(n);if(a===b)return.78;if(w[0]===n[0]&&(n.startsWith(w)||w.startsWith(n)))return.74;const d=off(a,b,1);return a[0]===b[0]&&d<2?(Math.min(a.length,b.length)>3?.7:.62):0};
// every thing a stretch of words could name, best first: [how well, thing, kind of match]
const named=(ws,end)=>{const out=[],glued=ws.join(""),like=(b,cap)=>{
// "stephcurry", "de rozan": the space in another place
if(b.length!==ws.length)return glued.length>5&&b.length<4&&glued[0]===b[0][0]?fit(glued,b.join(""),end)*.98*cap:0;let s=1,tight=0;for(let i=0;i<ws.length;i++){let v=fit(ws[i],b[i],end&&i===ws.length-1);if(!v&&b.length>1&&ws[i].length>1&&off(ws[i],b[i],1)<2){v=.75;tight++}if(!v)return 0;s=Math.min(s,v)}
// a slip in a name of three letters counts only beside a word that is right
return tight>1||tight&&!ws.some((w,i)=>w===b[i])?0:s*cap};
for(const e of all){let s=0,how="",up=0;const put=(v,h)=>{if(v>s){s=v;how=h}};for(const b of e.a){put(like(b,1),"a");if(s===1)break}
if(s<1&&e.l){const L=e.l.join(" ");put(like(e.l,e.x.own?.99:lasts.get(L)>1?.8:.97),"l");if(s===.8&&how==="l"&&lasts.get(L)>1)up=.16;if(ws.length===1){put(like([e.f],firsts.get(e.f)>1||lasts.has(e.f)?.74:.9),"f");if(e.l.length>1)put(like(e.l.slice(0,1),.93),"l")}
if(ws.length===2&&ws[0].length===1&&e.f[0]===ws[0]&&e.l.length===1)put(fit(ws[1],e.l[0],end)*.9,"l")}
// "kobe white", "trey young": the last name right and the first as it sounds, or the other way around
if(s<.9&&e.l&&ws.length===e.l.length+1){const a=near(ws[0],e.f,false),z=Math.min(...e.l.map((w,i)=>near(ws[i+1],w,end&&i===e.l.length-1)));if(a&&z&&a+z>1.5)put(z<.74?Math.min(.72,.5*a+.5*z):.5*a+.5*z-.02,"a")}
if(s)out.push({s,e,how,v:s+up+(s===1?.3:0)+.22*e.w})}return out.sort((a,b)=>b.v-a.v||b.e.w-a.e.w)};
const ways=D.pages.map(x=>({x,raw:new Set([plain(x.n),...x.a].map(s=>s.split(" ").map(stem).join(" "))),a:[plain(x.n),...x.a].map(s=>Object.assign(s.split(" ").filter(w=>!IDLE.has(w)).map(stem),{k:/\bteams?\b/.test(s)?1:/\bplayers?\b/.test(s)?2:0}))}));
// pages whose words these are. Whole = every word of one way to ask, and nothing else
const paged=ws=>{const q=[...new Set(ws.filter(w=>!IDLE.has(w)).map(stem))],end=ws[ws.length-1];const full=ws.map(stem).join(" "),kind=s=>/\bteams?\b/.test(s)?1:/\bplayers?\b/.test(s)?2:0,mine=kind(ws.join(" "));return ways.map(({x,a,raw})=>{let s=raw.has(full)?1.01:0;for(const b of a){if(!b.length)continue;const n=q.reduce((t,w,i)=>t+(b.includes(w)?1:i===q.length-1&&end.length>2?Math.max(0,...b.map(v=>v.startsWith(end)?end.length*2>v.length+2?.97:.8:0)):0),0);if(n)s=Math.max(s,2*n/(q.length+b.length)-(mine===b.k?0:mine&&b.k?.2:.03))}return{s,x}}).filter(r=>r.s>.45).sort((a,b)=>b.s-a.s)};
const asks=(ws)=>{const t=ws.join(" ");for(const[w,i,l]of ASKED)if(l.has(t))return[w,i];return null};
const SURE=.8,GAP=.12;
// the first is the one meant when it fits well and nobody fits nearly as well. A name two share goes to the far better known one only when the other is hardly known
const clear=l=>{const[a,b]=l;if(!a||a.s<(a.how==="f"?.72:SURE-.06))return false;const r=l.find(c=>c!==a&&c.e.x!==a.e.x);if(!r)return true;if(a.how==="l"&&a.e.w<.3&&l.some(c=>c.s>.7&&c.e.w>.6))return false;if(a.s>=.97&&r.s<.97)return true;if(a.s-r.s>.17)return true;return a.v-r.v>GAP&&a.e.w>.55&&r.e.w<.3};
const read=ws=>{const n=ws.length,best=Array(n+1).fill(null);best[0]={v:0,p:[]};
const add=(j,c)=>{if(!best[j]||c.v>best[j].v)best[j]=c};
for(let i=0;i<n;i++){const b=best[i];if(!b)continue;
for(let k=1;k<=Math.min(5,n-i);k++){const s=ws.slice(i,i+k),t=s.join(""),len=t.length+k;
if(k===1){if(IDLE.has(s[0]))add(i+1,{v:b.v+len*.5,p:[...b.p,{k:"idle",ws:s}]});else if(COACH.has(s[0]))add(i+1,{v:b.v+len*.8,p:[...b.p,{k:"coach",ws:s}]});add(i+1,{v:b.v-len*.3,p:[...b.p,{k:"none",ws:s}]})}
const tr=TRAIT.get(s.join(" "));if(tr)add(i+k,{v:b.v+len*.84,p:[...b.p,{k:"is",t:tr,ws:s}]});
const a=asks(s);if(a)add(i+k,{v:b.v+len*.82,p:[...b.p,{k:"ask",w:a,ws:s}]});
if(k<5&&!(k===1&&(IDLE.has(s[0])||a&&n>1))){const l=named(s,i+k===n);if(l.length&&(l[0].s>.58))add(i+k,{v:b.v+len*(l[0].s*(k>1?1.05:1)-(l[0].s<1&&k===1&&s[0].length<4?.3:0)),p:[...b.p,{k:"name",l,ws:s}]})}}}
return best[n].p};
const text=new Map(D.news.map(x=>[x,new Set(plain(x.n).split(" ").map(stem))]));
const found=typed=>{const ws=plain(typed).split(" ").filter(Boolean).slice(0,14);if(!ws.length)return null;
const parts=read(ws);
// "luca doncic": two halves of one man are one name
for(let i=parts.length-1;i>0;i--){const a=parts[i-1],b=parts[i];if(a.k!=="name"||b.k!=="name")continue;const l=b.l.filter(c=>a.l.some(o=>o.e===c.e)).map(c=>({...c,s:Math.max(c.s,a.l.find(o=>o.e===c.e).s),how:"a"}));if(l.length)parts.splice(i-1,2,{k:"name",l,ws:[...a.ws,...b.ws]})}
const names=parts.filter(p=>p.k==="name"),none=parts.filter(p=>p.k==="none"),asked=parts.filter(p=>p.k==="ask").sort((a,b)=>a.w[1]-b.w[1])[0],coach=parts.some(p=>p.k==="coach"),busy=ws.filter(w=>!IDLE.has(w)),G=paged(ws);
// who fits everything said of him, the best known first
let is=parts.filter(p=>p.k==="is").map(p=>p.t);if(is.length)for(const p of[...names]){const t=TRAIT.get(p.ws.join(" "));if(t&&p.ws[0]!=="wing"){is.push(t);names.splice(names.indexOf(p),1)}}
const club=names.map(p=>p.l[0]).filter(c=>c.s>.9).map(c=>c.e),on=club.filter(e=>e.y==="t").map(e=>D.teams.indexOf(e.x)),man=club.find(e=>e.y==="p"),mates=is.some(t=>t[0]==="mates"),from=is.some(t=>t[0]==="from"),told2=is.length+on.length;
const TEST={from:(d,t)=>t.includes(d[1]),C:d=>d[0]==="C",G:d=>d[0]==="G",F:d=>/F$/.test(d[0]),tall:d=>d[2]>82,short:d=>d[2]>0&&d[2]<75,rookie:d=>d[4],young:d=>d[3]>0&&d[3]<22,old:d=>d[3]>33,mates:()=>true};
const fits_=!is.length||mates&&!man?[]:D.players.filter(x=>x.d&&(!on.length||mates&&man||on.includes(x.t))&&is.every(t=>TEST[t[0]](x.d,t))&&(!mates||x.t===man.x.t&&x!==man.x)),size=is.some(t=>t[0]==="tall")?1:is.some(t=>t[0]==="short")?-1:0,age=is.some(t=>t[0]==="old")?1:is.some(t=>t[0]==="young")&&0,men=fits_.sort((a,b)=>told2<2&&size?size*(b.d[2]-a.d[2]):told2<2&&age?b.d[3]-a.d[3]:b.w-a.w).slice(0,8);
let want=asked?asked.w[0]:"",tops=[],sure=false,rest=[];const push=l=>{for(const x of l)if(x&&!rest.includes(x)&&!tops.includes(x))rest.push(x)};
const exact=G[0]&&G[0].s>=.96&&!(G[1]&&G[1].s>=G[0].s)?G[0].x:null,joined=ws.some(w=>/^(vs?|versus|and|or|with|without|for|at)$/.test(w)),strong=names.length>0&&names.every(p=>clear(p.l)&&(names.length<2||joined||p.l[0].s>=.93)),aName=names.length===1&&names[0].l[0].s>=.97;
const stories=qs=>{const q=qs.map(stem);return q.length?D.news.filter(x=>q.every(w=>text.get(x).has(w)||w.length>5&&x.n.toLowerCase().replace(/ /g,"").includes(w))):[]},told=stories(busy);
// the site's own page, when all the words are its words and they aren't somebody's name as it is written
if(exact&&!(aName&&busy.length===names[0].ws.length)){tops=[exact];sure=true;want=""}
else if(strong&&!none.length&&!is.length){tops=[...new Set(names.map(p=>p.l[0].e.x))].slice(0,3);sure=true;
if(coach){const c=tops.map(x=>D.teams.includes(x)?D.coaches.find(c=>D.teams[c.t]===x):x).filter(Boolean);push(tops);tops=[...new Set(c)]}
if(want==="back"||want==="game"){const man=tops.every(x=>D.players.includes(x));if(want==="game"&&man&&ws.some(w=>/^play/.test(w)))want="back"}
// "ad trade": the story that is about exactly this
if(want==="news"&&tops.length===1){const s=D.news.find(x=>/^\/trade\//.test(x.h)&&asked.ws.some(w=>/^trad/.test(w))&&x.who.includes(tops[0].n));if(s){push(tops);tops=[s]}else if(told.length===1){push(tops);tops=[...told]}}}
// "jalen": every Jalen first, then a Jaylen, who sounds the same, and no Jaren
const whole=p=>{const w=p.ws[0];if(p.ws.length>1||w.length<4)return p.l;const is=c=>[c.e.f,...(c.e.l||[]),...c.e.a.flat()].filter(Boolean),a=p.l.filter(c=>is(c).includes(w));if(!a.length)return p.l;return[...a,...p.l.filter(c=>!a.includes(c)&&is(c).some(n=>n.startsWith(w)||sound(n)===sound(w)))]};
// not sure: everyone it could be, the best known first. A word nothing explains keeps every name below what fits the whole text
// beside a name as it is written, one that only looks like it is noise: "cade" isn't Wade
const near=names.map(p=>none.length||p.l[0].s>=.97?{...p,l:p.l.filter(c=>c.s>.78||c.how==="f"&&c.s>.73)}:p).map(p=>({...p,l:whole(p)})).flatMap((p,i)=>p.l.slice(0,names.length>1?3:12).map((c,j)=>[c,i,j])).sort((a,b)=>names.length>1?a[2]-b[2]||(b[0].how==="l"&&b[0].s>.9)-(a[0].how==="l"&&a[0].s>.9)||a[1]-b[1]:0).map(c=>c[0].e.x);
const f=tops[0];if(!sure&&told.length)push(told);if(!sure&&(from||told2>1))push(men);if(!sure&&G.length&&(none.length||!names.length)&&!(from||told2>1))push(G.slice(0,4).map(g=>g.x));if(!(sure&&f===exact))push(near);if(sure&&f===exact)push(near.filter(x=>names.some(p=>p.l.some(c=>c.e.x===x&&c.s>.9))));if(!sure)push(men);if(sure||!men.length||!(from||told2>1))push(G.slice(0,3).map(g=>g.x));
const about=x=>tops.some(t=>t===x||D.players.includes(t)?x.who.includes(t.n):D.teams.includes(t)&&D.teams[x.t]===t),news=(sure?D.news.filter(x=>!tops.includes(x)&&about(x)):told.filter(x=>!rest.includes(x))).slice(0,3);
return{tops,sure,want:sure?want:"",rest,news}};
return{found,read:t=>read(plain(t).split(" "))}};`;
