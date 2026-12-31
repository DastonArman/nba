/**
 * Step 1 of a pack answer: sort the question into one of six kinds and name what to look up.
 * One small Haiku call returns the whole plan; planFallback covers a failed call so a question never dies here.
 */
import type { Fresh } from "./freshnews";
import { inText } from "./shortnames";
/** "fresh" is never the planner's choice: freshnews.ts sets it when the question is about news that just broke. */
export type Kind = "checkin" | "why" | "rank" | "catchup" | "didhe" | "injury" | "other" | "fresh";
/** "deal" goes with "fresh": trades and cap, insider news and basketball IQ all count. */
export type Topic = "iq" | "trade_cap" | "insider" | "off_court" | "analytics" | "deal";
export interface Plan { kind: Kind; topic: Topic; players: string[]; teams: string[]; people: string[]; staff?: string[]; parts?: string[]; terms?: string[]; deep?: boolean; /** Finds more: transcript spellings of names, word forms, more one-line takes. */ wide?: boolean; /** The spoken words are searched for a player with few notes too. */ byPlayer?: boolean; /** Every search uses the fast ranking. */ quick?: boolean; /** Before and after: is a team better without him, or than last year. */ change?: boolean; /** One person and no subject: look up where he moved and his bigger takes. */ own?: boolean; /** Off-court talk about the player or team is looked up too (offcourt.ts). */ offcourt?: boolean; /** Reaches further (jobs_settings chat_reach): a team question reads takes on its players, a search holds 3 hits a show at most, and more searches are written after the first results are read. */ reach?: boolean; /** Quick: one round of searches, never a second (his card, Dec 30 2026: Quick took 28 s). */ once?: boolean; /** Passages behind the last answer, when a reply asks about that answer. */ keep?: number[]; /** The three fixes from the review of saved answers (jobs_settings chat_sharper; his card "All three, backup first", Dec 31 2026): the backup writer reads the chosen passages, big news about them stands on top, a video known by its title is no point of its own. */ sharper?: boolean; /** The news a fresh question is about. */ fresh?: Fresh; queries: string[]; focus: string[]; days: number; rank_by: "best" | "worst" | null; rank_pool: "players" | "teams" | "contracts" | "rookies" | "injuries" | "topics" | null }

export const TEAMS_FULL = ["Atlanta Hawks", "Boston Celtics", "Brooklyn Nets", "Charlotte Hornets", "Chicago Bulls", "Cleveland Cavaliers", "Dallas Mavericks", "Denver Nuggets", "Detroit Pistons", "Golden State Warriors", "Houston Rockets", "Indiana Pacers", "Los Angeles Clippers", "Los Angeles Lakers", "Memphis Grizzlies", "Miami Heat", "Milwaukee Bucks", "Minnesota Timberwolves", "New Orleans Pelicans", "New York Knicks", "Oklahoma City Thunder", "Orlando Magic", "Philadelphia 76ers", "Phoenix Suns", "Portland Trail Blazers", "Sacramento Kings", "San Antonio Spurs", "Toronto Raptors", "Utah Jazz", "Washington Wizards"];
const NICK: Record<string, string> = { cavs: "Cleveland Cavaliers", mavs: "Dallas Mavericks", wolves: "Minnesota Timberwolves", sixers: "Philadelphia 76ers", blazers: "Portland Trail Blazers", okc: "Oklahoma City Thunder", dubs: "Golden State Warriors", pels: "New Orleans Pelicans", griz: "Memphis Grizzlies", nugs: "Denver Nuggets" };
/** Team names said in a question, by full name, last word or common nickname. */
export function teamsIn(q: string): string[] {
  const low = ` ${q.toLowerCase().replace(/[^a-z0-9 ]+/g, " ")} `, out: string[] = [];
  for (const t of TEAMS_FULL) if (low.includes(` ${t.toLowerCase().split(" ").pop()} `)) out.push(t);
  for (const [n, t] of Object.entries(NICK)) if (low.includes(` ${n} `) && !out.includes(t)) out.push(t);
  return out;
}

const strs = { type: "array", items: { type: "string" } };
export const PLAN_SCHEMA = { type: "object", additionalProperties: false, required: ["kind", "topic", "players", "teams", "people", "queries", "focus", "days", "rank_by", "rank_pool"], properties: {
  kind: { type: "string", enum: ["checkin", "why", "rank", "catchup", "didhe", "injury", "other"] }, topic: { type: "string", enum: ["iq", "trade_cap", "insider", "off_court", "analytics"] },
  players: strs, teams: strs, people: strs, queries: strs, focus: strs, days: { type: "integer" },
  rank_by: { type: "string", enum: ["best", "worst", "none"] }, rank_pool: { type: "string", enum: ["players", "teams", "contracts", "rookies", "injuries", "topics", "none"] } } };
export const PLAN_SYSTEM = `You plan the research for one NBA question. A search engine then looks through podcast transcripts and newsletters. You do not answer the question.

kind:
- checkin: how is one player doing, or what is happening with him.
- why: why a team, a player's change or a situation is the way it is. Also "what happened to X", "what is wrong with X", "what is going on with X", "are they falling apart", when X is a team.
- rank: an ordered list of players, teams or contracts. Comparing two or three named ones is "other".
- catchup: a recap, what did I miss, the story of a team or of the league, when nothing in the question asks for a cause.
- didhe: what a named commentator thinks or said, whether anyone said something, whether anyone changed their mind.
- injury: the injury itself is the question: what is the latest on a hurt player or a team's hurt players, how bad it is, when someone comes back. Not how a team plays without him.
- other: trades, comparisons, rules, tactics, league trends, anything else.
topic, the expertise that matters most: iq (how players and teams play), trade_cap (trades, contracts, cap), insider (reported news, injury status), off_court (business, league policy, personalities), analytics (what the numbers mean).
players: NBA players the question is about, as written in the question, corrected to a full name only when you are sure. teams: full team names. people: media voices named in the question (hosts, analysts), spelled as the question spells them, never swapped for someone else, never players.
queries: 3 or 4 different searches, 4 to 10 words each, phrased the way a host would say it out loud. Cover different angles: the cause, the most recent change, the opposite view. Do not guess facts, trades or injuries.
focus: up to 6 single lowercase words that a passage on exactly this question would contain, not names.
days: how far back matters: 0 for the whole season, 30 for "last month", 7 for "this week".
rank_by and rank_pool: only for rank and league-wide catchup questions, otherwise "none".`;
/** The deeper answers (jobs_settings chat_depth = 1) also look up a coach by name and keep every part of the question. */
export const DEEP_PLAN_SCHEMA = { ...PLAN_SCHEMA, required: [...PLAN_SCHEMA.required, "staff", "parts", "terms"], properties: { ...PLAN_SCHEMA.properties, staff: strs, parts: strs, terms: strs } };
export const DEEP_PLAN_SYSTEM = `${PLAN_SYSTEM}

staff: coaches and front office people the question names, by full name ("redick" is JJ Redick), never players or media.
parts: when the question asks more than one thing, each thing it asks as its own short question, in its order, at most 5, adding nothing it does not ask. One thing asked: an empty list.
terms: the subject words of this question, 1 to 6 single words or two-word phrases in lower case. Every one-line note in the library is searched for them, so give each word an analyst would really use for this subject and its close variants ("zone"; "apron", "luxury tax"; "trade", "deadline"; "double", "physical", "guarding" for how a big star is defended). No names, and no words that fit any question, like "good", "team", "season" or "play". A general question about how someone or a team is doing: an empty list.`;

/** The planner's own call comes first. This catches the plain cases it files as a check-in: "injury outlook on Edwards", "when is he back". */
export const asksInjury = (q: string) => !/\b(why|affect|impact|without|trade|replac|best|worst|rank|top \d+)/i.test(q) && (/\binjur|\bhurt\b|\bsurger|\brehab|\bsidelined\b|\btimetable\b/i.test(q) || /\b(when|how (?:long|soon|close))\b.*\b(back|return\w*|out|play again|playing again)\b/i.test(q));
/**
 * "Is lakers better or worse without labron" (his question, Dec 25 2026): the talk that compares the two teams was mostly said in September, when the move was fresh, and nothing showed last season's record.
 * "Better than Sabonis" compares two players, so "than" alone does not count.
 */
export const comparesPast = (q: string) => /\blast (?:year|season)\b|\b(?:better|worse|improved?|different)\b.*\b(?:with|without|since|after|before)\b|\b(?:with|without|since|after|losing|lost|trading)\b.*\b(?:better|worse|improved?|different)\b/i.test(q);
const arr = (v: unknown, n: number) => (Array.isArray(v) ? [...new Set(v.map((x) => String(x).trim()).filter(Boolean))].slice(0, n) : []);
/** Only voices the question itself names. The planner once turned Vecenie into Jonathan Givony, and the answer then said Vecenie was not in the library (Dec 22 2026). */
export function peopleIn(people: string[], question: string): string[] {
  const kept = named(people, question); if (kept.length || !people.length) return kept;
  const m = question.match(/\b(?:do|does|did|has|is|was)\s+((?:[A-Z][\w.'’-]+\s?){1,3})\s*(?:really |actually |still |ever )?(?:think|say|said|believe|feel|like|want|change|worried|high|low|wrong|right)/);
  return m ? [m[1].trim()] : [];
}
/** The names the question really says, allowing for a small misspelling. */
export function named(people: string[], question: string): string[] {
  const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’]s\b/g, "").replace(/[^a-z ]+/g, " ").split(" ").filter((w) => w.length > 2), asked = plain(question);
  const near = (a: string, b: string) => a === b || (a.length > 4 && b.length > 4 && a[0] === b[0] && Math.abs(a.length - b.length) < 3 && [...new Set(a)].filter((c) => b.includes(c)).length >= new Set(a).size - 1);
  return people.filter((x) => plain(x).some((w) => asked.some((q) => near(w, q))));
}
/** A player the question never names, on a team it does name, has to be on that team today by the stats database, or the plan loses him (the rule: never place a player on a team from memory). "Who is person with mask on Lakers today" was planned as LeBron James, a Sixer by then (Dec 23 2026), and every search looked for him. `teamOf`: full name, lowercase, to his team's full name today; a man it doesn't know is left alone. */
export function offRoster(plan: Plan, question: string, teamOf: Map<string, string>): { plan: Plan; dropped: [string, string][] } {
  const asked = teamsIn(question), low = ` ${question.toLowerCase().replace(/[^a-z0-9 ]+/g, " ")} `, dropped: [string, string][] = [];
  if (!asked.length) return { plan, dropped };
  for (const who of guessed(plan.players, question)) { const team = teamOf.get(who.toLowerCase()); if (team && !asked.includes(team)) dropped.push([who, team]); }
  if (!dropped.length) return { plan, dropped };
  const gone = dropped.map(([n]) => n), words = new Set(gone.flatMap((n) => n.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !low.includes(` ${w} `)))), strip = (t: string) => t.split(/\s+/).filter((w) => !words.has(w.toLowerCase().replace(/['’]s$/, "").replace(/[^a-z]+/g, ""))).join(" ");
  const queries = [...new Set(plan.queries.map(strip).filter((t) => t.split(" ").length > 1))];
  return { plan: { ...plan, players: plan.players.filter((n) => !gone.includes(n)), queries: queries.length ? queries : [question.slice(0, 120)], focus: plan.focus.filter((w) => !words.has(w)) }, dropped };
}
/** The players of a plan that the question itself doesn't say, by name or by a nickname only he has. */
export const guessed = (players: string[], question: string): string[] => { const low = ` ${question.toLowerCase().replace(/[^a-z0-9 ]+/g, " ")} `; return players.filter((n) => !named([n], question).length && !(inText(n).nick && low.includes(` ${inText(n).nick.toLowerCase()} `))); };
/** The team the asker follows counts only when they say "my team" or "we": told about it on "best big men defenders", the planner searched for Rockets big men (Dec 24 2026). */
export const teamFor = (question: string, team: string | null): string | null => (team && /\b(?:my (?:team|guys|squad)|we|us|our|ours)\b/i.test(question.replace(/\bU\.?S\b\.?/g, "").replace(/\b(?:(?:do|did|should|can|could|would) we (?:really |actually |even )?(?:know|think|expect|believe|make|trust|be|buy|read|take|watch|follow|look|keep|pay|care|worry|tune)|we (?:should|could|can|need to|have to|ought to) (?:really |all |be |keep |start )*(?:watch|follow|look|pay|care|tune|know|keep an eye|keep tabs)\w*|we(?:'ve| have) (?:heard|seen|learned)|(?:tell|give|show) us)\b/gi, "")) ? team : null);
/** Does the question itself ask whether something is real or will last? */
export const asksLasting = (q: string) => /\b(?:sustain\w*|for real|legit\w*|fluke\w*|luck\w*|keep (?:it|this|that) up|hold up|will (?:it|this|that) last|too good|hot (?:start|streak)|regress\w*|small sample|contender|believe in|buy(?:ing)?|real\b)/i.test(q);
export function cleanPlan(p: any, question: string, reach = false): Plan {
  const kinds: Kind[] = ["checkin", "why", "rank", "catchup", "didhe", "injury", "other"], topics: Topic[] = ["iq", "trade_cap", "insider", "off_court", "analytics"];
  const teams = arr(p?.teams, 3).map((t) => TEAMS_FULL.find((x) => x.toLowerCase() === t.toLowerCase()) ?? teamsIn(t)[0]).filter(Boolean) as string[];
  const queries = arr(p?.queries, 4).map((q) => q.slice(0, 120)), q = question.toLowerCase(), players = arr(p?.players, 3);
  let kind: Kind = kinds.includes(p?.kind) ? p.kind : "other", topic: Topic = topics.includes(p?.topic) ? p.topic : "iq", days = Math.min(Math.max(Math.floor(Number(p?.days) || 0), 0), 120);
  if (["checkin", "other", "catchup"].includes(kind) && (players.length || teamsIn(question).length) && asksInjury(question)) kind = "injury";
  if (kind === "injury" && !players.length && !teams.length && !teamsIn(question).length) return cleanPlan({ ...p, kind: "catchup", rank_pool: "injuries" }, question, reach);
  // "Lakers or Sixers, who is better" is a comparison: as a ranked list it got two short items, and the search went league-wide (Dec 25 2026)
  const versus = kind === "rank" && Math.max(players.length, teams.length) > 1 && /\b(?:or|vs|versus|than|between|better|worse|compar\w+)\b/.test(q) && !/\b(?:top \d+|rank\w*|list|order|players|guys)\b/.test(q);
  if (versus) kind = "other";
  if (kind === "injury") topic = "insider";
  // "What is wrong with him" is about how he plays unless the question itself says otherwise
  if (["checkin", "why", "rank", "catchup"].includes(kind) && !/\bstats?\b|numbers|analytic|metric|percent|injur|hurt|trade|contract|extension|cap\b|owner|report|rumor/.test(q)) topic = "iq";
  // the season story needs the whole season unless the question names a window
  if (!/\b(today|tonight|yesterday|weeks?|months?|days?|lately|recently|right now|since|december|november|october)\b/.test(q) || kind === "injury") days = 0;
  if (kind === "checkin" && !players.length) kind = teamsIn(question).length ? "catchup" : "other";
  // whether it will last is what his best analysts are for, so it always gets its own search (Daston, Dec 22 2026)
  const about = players[0] ?? teams[0] ?? teamsIn(question)[0], lasts = kind === "injury" ? [`${about} injury update expected return timetable`] : (kind === "why" || kind === "checkin") && about && (!reach || asksLasting(question)) ? [`${about} sustainable or shooting luck and small sample`] : []; // on every why question it took one search in five, also for a benching and a lost game (Dec 29 2026)
  const names = new Set([...players, ...teams, ...arr(p?.staff, 2)].join(" ").toLowerCase().split(/[^a-z]+/));
  return { kind, topic, players, teams: kind === "checkin" || (kind === "injury" && players.length) ? [] : [...new Set([...teams, ...teamsIn(question)])].slice(0, 3), people: peopleIn(arr(p?.people, 2), question), staff: named(arr(p?.staff, 2), question), parts: arr(p?.parts, 5).length > 1 ? arr(p?.parts, 5).map((x) => x.slice(0, 160)) : [], terms: arr(p?.terms, 6).map((x) => x.toLowerCase().replace(/[%_]/g, "").trim()).filter((x) => x.length > 2),
    queries: [...(queries.length ? queries : [question.slice(0, 200)]), ...lasts], focus: arr(p?.focus, 6).map((x) => x.toLowerCase()).filter((x) => /^[a-z-]{3,}$/.test(x) && !names.has(x)), days,
    rank_by: versus ? null : p?.rank_by === "best" || p?.rank_by === "worst" ? p.rank_by : null, rank_pool: !versus && ["players", "teams", "contracts", "rookies", "injuries", "topics"].includes(p?.rank_pool) ? p.rank_pool : null };
}
export function planFallback(question: string): Plan {
  const q = question.toLowerCase();
  const kind = /\b(top \d+|rank|best|worst|most improved)\b/.test(q) ? "rank" : /\b(catch me up|recap|did i miss|story of|last (week|month))\b/.test(q) ? "catchup" : /\b(did (he|she|anyone|they)|really say|think of|think about|changed? their mind)\b/.test(q) ? "didhe" : asksInjury(question) ? "injury" : /^(why|what('s| is) (wrong|going on)|what happened)/.test(q) ? "why" : /^how (has|is|have)/.test(q) ? "checkin" : "other";
  return cleanPlan({ kind, topic: /trade|contract|cap\b/.test(q) ? "trade_cap" : "iq", queries: [question], rank_pool: kind === "rank" ? "players" : null, days: /month/.test(q) ? 30 : /week/.test(q) ? 7 : 0 }, question);
}
