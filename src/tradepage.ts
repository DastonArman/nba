/**
 * What a big trade means, on a page of its own opened from News (his cards, Dec 31 2026: "Yes, start with mocks", "2. A poster for each team", "1. Side by side", "1. What they said before", "Yes, build it now").
 * HIS WORDS: "Still make sure it's cohesive holistic narrative tho even if you show two team posters". So one question runs through the page, and the headline, both posters, the reasons, the experts and what is next all answer it.
 * Only trades that happened, never ideas for one. A model writes the words from the saved reports, the experts' saved takes and our own numbers; code checks every number and name, fills in every number that stands
 * beside a row, says who said what and on which day, and draws the page (src/tradeview.ts). A row that fails is dropped, and a page without a reason and a risk for both teams isn't shown.
 * Written up to three times: when it breaks (with what experts had said about such a move before it), once at least three of them have talked about it, and two days in. At most $3 a month (his card).
 * Switch: jobs_settings `trade_pages` = `on`, or `check` = written, and only someone signed in can open the page, with nothing on News leading to it.
 * CAREFUL: our ratings had the Warriors 9th at full strength before and after the Davis trade, so the page never says our numbers make a team better. What experts expect is theirs, by name.
 */
import type { Env } from "./ingest";
import { personKey, ratingsFrom, tierOf } from "./answerpack";
import { bigStories, type BigStory } from "./bigstories";
import { readBreaks } from "./breaks";
import { ask, et, Spent, str } from "./brief";
import { lineProblems, type Problem } from "./briefcheck";
import { nicknames } from "./gamestory";
import { lastName, leagueOf, METRICS, plainName, playerLine, resolve, showName, type League, type Metric, type Player, type Team } from "./briefdata";
import { offFacts, strangers, type OffRef, type OffSource } from "./briefoff";
import { DEAL } from "./hurt";
import { getSetting } from "./jobs";
import { cleanSpeaker, saidSummary } from "./kbnames";
import { seasonOf } from "./live";
import { unconfirmed } from "./namelist";
import { BIG } from "./newsfront";
import { comingGames } from "./nextgame";
import { once } from "./once";
import { hasPoster } from "./playerart";
import { shortName } from "./shortnames";
import { todaysStars } from "./stars";
import { METRIC, TEAM } from "./statnames";
import { placesNow, readNow } from "./teamsnow";
import { costOf } from "./writers";
import type { SeasonMarks } from "../stats/src/seasonmarks";

/* ---------- what is saved, and drawn ---------- */
export interface Man { pid: number; name: string; /** ESPN's id of the team whose color he stands on: the one he is on after the trade */ team: string }
export type Who = ({ k: "man" } & Man) | { k: "pick"; year: string } | { k: "team"; team: string };
export interface Row { who: Who; head: string; text: string; num?: string; unit?: string; /** what a tap on the number says */ means?: string }
export interface Side { team: string; nick: string; when: string; poster: string; star: Man; gain: Row[]; risk: Row[] }
export interface Said { name: string; show: string; day: string; yes: "yes" | "no" | "mixed"; text: string }
export interface Move { team: string; nick: string; men: Man[]; picks: { year: string; what: string }[] }
export interface TradePage { headline: string; question: string; moves: Move[]; sides: Side[]; verdict: string; talk: { nick: string; said: Said[] }[]; /** everything the experts say here is from before the deal */ before: boolean; next: { text: string; until: string | null }[]; /** everyone named, for the names we use */ names: string[]; agreed: string; asOf: string; sources: OffSource[] }

/* ---------- what the writer reads ---------- */
interface Num { num: string; unit: string; means: string }
interface Take { id: number; speaker: string; show: string; day: string; after: boolean; summary: string }
export interface TradeFacts { text: string; refs: Record<string, OffRef>; sources: Record<string, OffSource>; nums: Record<string, Num>; takes: Record<string, Take>; /** who may stand beside a row, by plain name */ people: Map<string, Player>; must: Player[]; teams: Team[]; stars: Player[]; agreed: string; today: string; /** experts who have talked about it since */ heard: number }
const DAY = 86400_000, dayOf = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const YOUNG = 24, SINCE_MOST = 46, EACH = 5, BEFORE_MOST = 12, BEFORE_DAYS = 45;
/** What a team's place counts, said after its name. Only a place near either end is worth standing beside a sentence. */
const PLACE: Partial<Record<Metric, [what: string, means: string]>> = {
  off: ["on offense", TEAM.off[1]], def: ["on defense", TEAM.def[1]], threepct: ["in 3P%", TEAM.tp[1]], rimrate: ["in shots at the rim", TEAM.rim[1]], orb: ["in off. rebounds", TEAM.oreb[1]], drb: ["in def. rebounds", TEAM.dreb[1]],
  tov: ["at avoiding turnovers", TEAM.tov[1]], otov: ["in turnovers forced", TEAM.otov[1]], opprimpct: ["in defending the rim", TEAM.orimpct[1]],
};
const extreme = (place: number, of: number) => place <= of * 0.27 || place > of * 0.73;
const TRADED = /\b(?:trad(?:e|es|ed|ing)|deal|package|swap|acquir\w+|pick|return|haul)\b/i;

export interface Raw { id: number; speaker: string; show: string; day: string; at: string; facet: string; c: string; summary: string; who: string; /** the episode */ item: number }
/** The takes the writer gets: rated voices first, whoever talked about the deal itself before whoever talked about one man in it, and no voice more than five times. */
export function chooseTakes(rows: Raw[], tier: (speaker: string) => number, most = SINCE_MOST): Take[] {
  const seen = new Set<string>(), per = new Map<string, number>(), out: Take[] = [];
  const score = (r: Raw) => tier(r.speaker) * 2 + (TRADED.test(`${r.facet.replace(/_/g, " ")} ${r.summary}`) ? 3 : 0) + (r.c === "headline" ? 1 : 0) + Math.min(3, JSON.parse(r.who).length) * 0.4;
  for (const r of [...rows].sort((a, b) => score(b) - score(a) || a.id - b.id)) {
    const k = personKey(r.speaker), same = `${k}|${plainName(r.summary).slice(0, 60)}`; if (!k || /^guest\b|news read/i.test(r.speaker) || seen.has(same) || (per.get(k) ?? 0) >= EACH) continue;
    seen.add(same); per.set(k, (per.get(k) ?? 0) + 1); out.push({ id: r.id, speaker: cleanSpeaker(r.speaker)!, show: showName(r.show), day: r.day, after: false, summary: r.summary }); if (out.length >= most) break;
  }
  return out;
}
const THE_DEAL = /\b(?:the|this) (?:[\p{L}'’.-]+ ){0,3}trade\b/iu;
/**
 * Said before or after. An episode can carry an hour that was set before it was recorded: Thinking Basketball's on the Davis trade is stamped five hours before the trade.
 * So one from the same day counts as after when it talks about "the trade" at least twice between the sides that made it.
 */
export function splitTakes(rows: Raw[], agreed: string, pair: (r: Raw) => boolean): { since: Raw[]; early: Raw[] } {
  const d = et(new Date(agreed)).day, sure = new Map<number, number>(); for (const r of rows) if (r.at < agreed && et(new Date(r.at)).day === d && THE_DEAL.test(r.summary) && pair(r)) sure.set(r.item, (sure.get(r.item) ?? 0) + 1);
  const after = (r: Raw) => r.at >= agreed || (sure.get(r.item) ?? 0) >= 2;
  return { since: rows.filter(after), early: rows.filter((r) => !after(r) && pair(r) && et(new Date(r.at)).day < d) };
}
async function takesOn(env: Env, men: Player[], teams: Team[], agreed: string, now: Date): Promise<Take[]> {
  const ids = JSON.stringify(men.map((p) => p.id));
  const rows = (await env.DB.prepare(`WITH men AS (SELECT key FROM names WHERE kind = 'person' AND stats_id IN (SELECT value FROM json_each(?1))) SELECT p.id, p.item_id item, p.speaker, s.name show, substr(i.published_at,1,10) day, i.published_at at, p.facet, p.centrality c, ${saidSummary()} summary,
      (SELECT json_group_array(DISTINCT e.who) FROM position_entities e WHERE e.position_id = p.id AND (e.who IN (SELECT key FROM men) OR e.who IN (SELECT value FROM json_each(?3)))) who
    FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id
    WHERE p.variant = 'main' AND p.status != 'held' AND i.ep_status = 'live' AND p.speech_act = 'genuine' AND p.centrality != 'passing' AND i.published_at >= ?2 AND p.id IN (SELECT position_id FROM position_entities WHERE who IN (SELECT key FROM men))`)
    .bind(ids, new Date(Date.parse(agreed) - BEFORE_DAYS * DAY).toISOString(), JSON.stringify(teams.map((t) => t.name.toLowerCase()))).all<Raw>()).results;
  const [ratings, unsure, from, keys] = await Promise.all([env.DB.prepare("SELECT person, strength, rating FROM source_ratings").all<any>(), unconfirmed(env, rows.map((r) => r.speaker)),
    env.STATS_DB!.prepare("SELECT pt.player_id id, lower(t.name) team, pt.games FROM player_teams pt JOIN teams t ON t.team_id = pt.team_id WHERE pt.season = ? AND pt.player_id IN (SELECT value FROM json_each(?)) ORDER BY pt.games").bind(seasonOf(now), ids).all<{ id: number; team: string }>(),
    env.DB.prepare("SELECT key, stats_id id FROM names WHERE kind = 'person' AND stats_id IN (SELECT value FROM json_each(?))").bind(ids).all<{ key: string; id: number }>()]);
  const R = ratingsFrom(ratings.results), known = rows.filter((r) => !unsure.has(`speaker:${r.speaker}`)), tier = (s: string) => tierOf(R, s, "deal").tier;
  // before the deal, only talk about this very move counts: a man with the team he went to, or two men who changed places
  const origin = new Map(from.results.map((r) => [keys.results.find((k) => k.id === r.id)?.key ?? "", r.team])), full = teams.map((t) => t.name.toLowerCase());
  const pair = (r: Raw) => { const w = JSON.parse(r.who) as string[], own = w.map((k) => origin.get(k)).filter(Boolean) as string[]; return w.some((k) => full.includes(k) && own.some((o) => o !== k)) || new Set(own).size > 1; };
  const { since, early } = splitTakes(known, agreed, pair);
  return [...chooseTakes(since.filter((r) => r.at <= now.toISOString()), tier).map((t) => ({ ...t, after: true })), ...chooseTakes(early, tier, BEFORE_MOST)];
}

/** "Davis" in a take is the Davis of this trade, so a line that cites it may write his full name. */
const namesHim = (text: string, name: string) => ` ${plainName(text).replace(/'s?(?= |$)/g, "")} `.includes(` ${lastName(name)} `);
/** Who is in it: named in the headline and the first words of the report, on a roster. Null when the report doesn't say it in a way code can read. */
export function dealOf(L: League, st: Pick<BigStory, "title" | "what">): { men: Player[]; teams: Team[] } | null {
  const r = resolve(L, `${st.title} . ${st.what ?? ""}`); return r.players.length && r.teams.length >= 2 ? { men: r.players, teams: r.teams.slice(0, 3) } : null;
}
export async function tradeFacts(env: Env, st: BigStory, now = new Date()): Promise<TradeFacts | null> {
  const L = await leagueOf(env, now), deal = dealOf(L, st); if (!deal) return null;
  const today = et(now).day, two = deal.teams, season = seasonOf(now);
  // the first report and the newest ones: a day later they say more, and what is official
  const ids = [...new Set([st.itemIds[0], ...st.itemIds.slice(-3)])];
  const [news, stars, now30, breaks, coming, takes, marks, born, letters] = await Promise.all([offFacts(env, L, [{ ...st, itemIds: ids }]), todaysStars(env, now), readNow(env, now), readBreaks(env, season), comingGames(env, now), takesOn(env, deal.men, two, st.firstAt, now),
    env.STATS_DB!.prepare("SELECT player_id id, data FROM season_marks WHERE season = ? AND player_id > 0").bind(season).all<{ id: number; data: string }>(),
    env.STATS_DB!.prepare("SELECT player_id id, birth_date b FROM players WHERE active = 1 AND birth_date IS NOT NULL").all<{ id: number; b: string }>(),
    env.STATS_DB!.prepare("SELECT espn_id id, abbr FROM teams").all<{ id: string; abbr: string }>()]), abbrOf = new Map(letters.results.map((r) => [String(r.id), r.abbr]));
  const at = new Map(L.players.map((p) => [p.id, p])), mine = two.flatMap((t) => (stars?.teams[t.espn] ?? []).map((s) => at.get(s.pid)).filter((p): p is Player => !!p)).filter((p) => !deal.men.includes(p));
  // whoever a team is building around may be no star yet: AJ Dybantsa was on neither list when the Wizards traded Davis for a pick in 2032
  const b = new Map(born.results.map((r) => [r.id, r.b])), kid = (p: Player) => (b.get(p.id) ?? "") > `${+today.slice(0, 4) - YOUNG}${today.slice(4)}`;
  for (const t of two) mine.push(...L.players.filter((p) => p.team?.id === t.id && p.cur && kid(p) && !mine.includes(p) && !deal.men.includes(p)).sort((x, y) => (y.cur!.Minutes ?? 0) - (x.cur!.Minutes ?? 0)).slice(0, 2));
  const { refs, sources } = news, nums: Record<string, Num> = {}, out: string[] = [], add = (k: string, text: string) => { refs[k] = { text }; return `${k} ${text}`; }; let n = 0;
  const M = new Map(marks.results.map((r) => [r.id, JSON.parse(r.data) as SeasonMarks])), people = [...deal.men, ...mine];
  out.push(`# THE DEAL, agreed ${dayOf(et(new Date(st.firstAt)).day)}. Today is ${dayOf(today)}, ${today.slice(0, 4)}.\nIn it, by the first report: ${deal.men.map((p) => p.name).join(", ")}. Teams: ${two.map((t) => `${t.name} ("${t.nick}")`).join(", ")}.\n\n${news.text}`);
  const lines = people.map((p) => {
    const m = M.get(p.id), e = m?.epm, s = (k: string) => (m?.s as any)?.[k]?.[1] as number | undefined, tops = [["scoring", s("pts")], ["TS%", s("ts")], ["finishing at the rim", s("rimP")], ["rebounding", s("reb")], ["assists", s("ast")], ["blocks", s("blk")], ["offensive load", s("load")]].filter((x): x is [string, number] => x[1] !== undefined);
    return add(`P${++n}`, `${kid(p) ? "(young, someone they may build around) " : ""}${playerLine(p).replace(/ A separate line will say so\./, "")}${m?.regular && tops.length ? ` Among regulars, higher than this percent of players in ${tops.map(([w, v]) => `${w} ${v}`).join(", ")}.` : ""}${e ? ` EPM: ${e.tot.place} of ${e.of} overall, ${e.off.place} of ${e.of} on offense, ${e.def.place} of ${e.of} on defense.` : ""}${p.hurt?.comment ? ` Injury report (${(p.hurt.reported ?? "").slice(0, 10)}): ${p.hurt.comment}` : ""}`);
  });
  out.push(`# THE MEN IN IT, THEN BOTH TEAMS' STARS\n${lines.join("\n")}`);
  // the years picks come due, and how old everyone is then: worked out here, never by the writer
  const years = [...new Set(Object.entries(refs).filter(([k]) => k[0] === "N").flatMap(([, r]) => r.text.match(/\b20[23]\d\b/g) ?? []))].filter((y) => +y > +today.slice(0, 4)).sort(); n = 0;
  if (years.length) out.push(`# AGES IN JUNE OF THOSE YEARS\n${years.map((y) => add(`A${++n}`, `${y}: ${people.flatMap((p) => { const x = b.get(p.id); return x ? [`${p.name} ${+y - +x.slice(0, 4) - (x.slice(5) > "06-25" ? 1 : 0)}`] : []; }).join(", ")}`)).join("\n")}`);
  n = 0; const K = (num: string, unit: string, means: string, plain: string) => { const k = `K${++n}`; nums[k] = { num, unit, means }; refs[k] = { text: `${plain} ${num.slice(1)}` }; return `${k} ${num} ${unit}`; }, ks: string[] = [];
  for (const t of two) {
    for (const [m, [what, means]] of Object.entries(PLACE) as [Metric, [string, string]][]) if (extreme(t.rank[m], 30)) ks.push(K(`#${t.rank[m]}`, `${t.nick} ${what}`, `${means} Out of 30 teams, this season, before the trade.`, `${METRICS[m].name}, ${t.name}, place of 30:`));
    const abbr = abbrOf.get(t.espn) ?? "", f = breaks?.teams[abbr]?.fast, p = now30 && placesNow(now30, abbr);
    if (f && extreme(f.def, 30)) ks.push(K(`#${f.def}`, `${t.nick} in fast break defense`, "Points they give up on fast breaks, by our own count from the play by play. Out of 30 teams, this season.", `Fast break points allowed, ${t.name}, place of 30:`));
    if (f && extreme(f.off, 30)) ks.push(K(`#${f.off}`, `${t.nick} on fast breaks`, "Points they score on fast breaks, by our own count from the play by play. Out of 30 teams, this season.", `Fast break points, ${t.name}, place of 30:`));
    if (p) { const k = K(`#${p.full}`, p.now > p.full + 2 ? `${t.nick} overall if healthy, #${p.now} today` : `${t.nick} overall if healthy`, "Where our rating of all 30 teams puts them with everyone in, the men they just got included, and with the players they have today.", `Our rating of the team with everyone in, ${t.name}, place of 30:`); refs[k.split(" ")[0]].text += `, and ${p.now} with the players it has today`; ks.push(`${k} (our own estimate)`); }
  }
  for (const p of people) { const e = M.get(p.id)?.epm; if (!e) continue; for (const [w, end, x, [, means]] of [["Off. EPM", "on offense", e.off, METRIC.oepm], ["Def. EPM", "on defense", e.def, METRIC.depm]] as const) if (extreme(x.place, e.of)) ks.push(K(`#${x.place}`, `${shortName(p.name)} ${end}, of ${e.of} players`, `By ${w}. ${means}`, `${w}, ${p.name}, place of ${e.of}:`)); }
  out.push(`# NUMBERS THAT CAN STAND BESIDE A ROW (code prints them, you name the key)\n${ks.join("\n")}`);
  n = 0; const games = two.flatMap((t) => { const g = coming.filter((x) => x.home === abbrOf.get(t.espn) || x.away === abbrOf.get(t.espn)).sort((a, c) => a.start.localeCompare(c.start)).slice(0, 3); return g.length ? [add(`G${++n}`, `${t.nick}, next games: ${g.map((x) => `${et(new Date(x.start)).day} (${dayOf(et(new Date(x.start)).day)}) ${x.home === abbrOf.get(t.espn) ? "vs" : "at"} the ${x.home === abbrOf.get(t.espn) ? x.awayNick : x.homeNick}`).join(", ")}.`)] : []; });
  if (games.length) out.push(`# NEXT GAMES\n${games.join("\n")}`);
  n = 0; const T: Record<string, Take> = {}, said = (l: Take[]) => l.map((t) => { const k = `V${++n}`; T[k] = t; const l = add(k, `${t.speaker} (${t.show}, ${dayOf(t.day)}): ${t.summary}`); refs[k].text += ` ${people.filter((p) => namesHim(t.summary, p.name)).map((p) => p.name).join(" ")}`; return l; }).join("\n"), since = takes.filter((t) => t.after), early = takes.filter((t) => !t.after);
  out.push(`# WHAT EXPERTS SAID SINCE THE DEAL\n${since.length ? said(since) : "Nothing yet."}`); if (early.length) out.push(`# WHAT THEY SAID ABOUT A MOVE LIKE IT BEFORE IT HAPPENED (they didn't know)\n${said(early)}`);
  return { text: out.join("\n\n\n"), refs, sources, nums, takes: T, people: new Map(people.map((p) => [plainName(p.name), p])), must: deal.men, teams: two, stars: mine, agreed: st.firstAt, today, heard: new Set(since.map((t) => personKey(t.speaker))).size };
}

/* ---------- the writer ---------- */
const SYSTEM = `You explain one NBA trade that has happened, for a fan who follows the league a little. You write like a sharp friend who has listened to every podcast about it. The reader has 30 seconds.

ONE STORY. First find the one question the whole trade comes down to, the thing the two teams see differently. Example for another trade: "how soon will this young team be good?". The headline, both posters, every row, the verdict and what is next must all bear on that question. Read top to bottom, it is one argument: what each team wants, what it costs them, whether experts think it was worth it.

THE BAR FOR A ROW: a reason a TV broadcast or a quick search would not give, with what shows it, told so a newer fan gets it. "They get a star" is not a reason. "Only one team takes fewer shots at the rim, and he makes 75% of his" is. Not everything is good: say the real risk plainly.

Answer with JSON only:
{"headline":"", "question":"", "used":[],
 "moves":[{"who":"full player name","to":"team nickname"}], "picks":[{"year":"2032","what":"1st round","to":"team nickname"}],
 "sides":[{"team":"nickname","when":"","poster":"","star":"full player name","used":[],
   "gain":[{"who":"","head":"","text":"","num":"K1 or empty","used":[]}], "risk":[same shape]}],
 "verdict":{"say":"","used":[]},
 "takes":[{"team":"nickname","take":"V3","yes":"yes|no|mixed","text":""}],
 "next":[{"text":"","until":"YYYY-MM-DD or empty","used":[]}]}

- headline: both teams by nickname, what each is really doing, under 10 words, with verbs a fan would say out loud.
- question: one sentence under 16 words: "They see one thing differently: ..." and then the thing, as a question about basketball or time ("how soon will he be great?", "how much is left in this group?"). Never "is he worth it?": that is the last part of the page. Ask it about whoever the rows below keep coming back to (often the older star the team is built around), because the rows have to answer it.
- moves: every player who changes teams, and only them. picks: every draft pick that moves. what: "1st round", "2nd round" or "pick swap".
- sides: exactly the two teams that matter most, the one that got the best player first. when: the moment it is playing for, one or two words ("now", "2032", "next summer"). For a team whose biggest gain is a pick, the pick's year. poster: what it hopes to see happen, under 8 words, as an answer to the question, no team name in it: "One more run before he turns 40", never a label like "future value". star: who stands on its poster. Take the best player it got. For a team that got only picks or players it may not keep, take its own young star; then the poster's words name him, and one gain row says who he is and why the timing suits him (his age by then, not his numbers now). He has to be there at that moment: never someone whose contract ends sooner, or an extra player from the deal.
- gain: 2 or 3 rows, risk: 1 to 3 rows for each side. For the team that got picks, the most important row is the pick: whose it is and why it could be high or low by then. The other team's row about that pick says something else: what they can no longer do, or who thinks it is too much. Never the same fact on both sides. who: the full name of a player from THE MEN list, or "pick 2032" for a pick. A row about a whole team still gets a man: the one its text is most about, such as the star who is hurt. head: the point, under 9 words, using the names. text: why, one or two short sentences, under 26 words. The text adds to the head and never repeats it. A different face for each row of a side. The first gain row is the strongest reason, the first risk row the strongest doubt. Every row is about something this trade CHANGES for that team, and its head says what, so that the head alone makes sense: "Curry gets a big man who scores", never "Curry still gives them a chance" (true without the trade) or "attacks a neglected area" (which?).
- the biggest worry about a team that wants to win now is often its health: if its stars are old or have missed games, one risk row names them and says so.
- the best player who moved: somewhere on the page say how old he is and what his contract means, if the reports say it. It is often why one team sold and what the other one risks. A row that would fit any trade ("he adds options", "the present depends on health") isn't good enough: say who, how much, and what then.
- num: a key from NUMBERS, only when that number proves the head of that row. A rank on offense doesn't belong beside a head about defense, and an EPM rank doesn't belong beside a text about threes. Never write the same number in the text. Use each key once. Most rows have none, two or three on the page is right.
- verdict.say: does it look worth it? One or two short sentences, under 22 words, that say where experts agree and where they split. The reasons stand right under it beside each expert, so leave them out: "Both like it for the Reds. They split on the Blues."
- takes: 2 to 4 experts, each one view of one team's side, the clearest yes and the clearest no. If they are split on a team, show both. If any expert has talked since the deal, use only those. text: his reason in your own words, under 20 words, never a quote. It stands beside his picture, so start with the reason and leave him out: "A real playoff chance is worth one pick", never "Joe Park thinks a real playoff chance is worth it".
- next: 1 to 3 things that will show who was right, soonest first, each a full sentence that is clear alone: a first game, a return from injury, a decision with a date. A game in which nobody in this trade plays or comes back is not one. Say it as a fan would: "Davis can play his first Warriors game once the trade is official". Not something a row already said. until: the day after which the line is no longer news, or empty. Write a day as "Jan 2", never as a weekday, "tonight" or "tomorrow".

Rules
- Use only what you are given. Never add a fact, a name, a number or a cause from memory. used: the keys (N, S, P, A, K, G, V) each piece rests on. Every number and name in a line has to be in what it cites.
- What a report calls "reportedly" or "considering" stays that way: "is reportedly considering retirement". A reporter or analyst who isn't among the takes is introduced: "reporter Shams Charania". A man plays "for" a team and stays "with" it.
- What an expert expects is his view. State it as fact only if it is one. If a row rests on one person's view, name him: "Danny Leroux doubts it". If he says what a TEAM thinks, that is the team's hope and not his own view: "The Warriors believe". Two people with the same last name always get their full names.
- Never say our numbers make a team better or worse because of the trade. Our rating "if healthy" is only an estimate of the team as it is.
- Name a player who wasn't in the trade so a newer fan knows who he is ("AJ Dybantsa, their young star").
- Players by full name the first time in a row, without "III" or "Jr." in head and text, teams by nickname, and a team is "they": "the Wizards, who rank 26th". "First-round pick" in words, never "a first" or "unprotected 1st". Explain "unprotected" by what it means or leave it out.
- One or two numbers in a row's text at most, and say what they count. Whole numbers: 75%, not 75.4%. Never a win-loss record.
- Words a newer fan knows. Not "timeline", "framework", "package", "surrender", "burden", "moved" for traded, "switch", "coverages", "spacing", "assignments", "return", "asset", "apron" or "player option": say "he can guard centers and guards", "nobody has to guard him out there", "he can leave next summer".
- Two rows never pull against each other. If a man helped little in one way and is hard to replace in another, say both ways in plain words.
- A count names everyone it counts: "three older stars" needs all three names. "Experts mostly agree" needs two of them among the takes for that team; with one, name him.
- Every player in the trade is in at least one row, if only to say why he matters little. A scout or executive without a name gets the outlet that spoke to him. A claim about money says how: a man who retires is no longer on the books.
- Plain short sentences. No dashes, no hype, no "game changer", no hot, cold or due.`;

/** What one side sounds like, on an invented trade, so the writer copies the tone and nothing else. */
const EXAMPLE = `

A SIDE THAT READS RIGHT, from a trade that never happened (never use its names or facts):
{"team":"Reds","when":"next spring","poster":"A closer beside Sam Hill","star":"Tom Lake",
 "gain":[{"who":"Tom Lake","head":"Tom Lake makes the shots they keep missing","text":"Sam Hill gets two men on him late in games. Lake makes 44% of his threes, so leaving him open costs three points."},
  {"who":"Sam Hill","head":"Sam Hill gets to rest","text":"The team falls apart when he sits. Lake has run a second unit for four years."}],
 "risk":[{"who":"Tom Lake","head":"Tom Lake is easy to attack on defense","text":"Joe Park thinks good teams will go at him every time down the floor in the playoffs."},
  {"who":"pick 2030","head":"It costs their 2030 first-round pick","text":"Hill will be 36 by then. If this team is old and bad, that pick could be very high."}]}`;
interface DRow { who: string; head: string; text: string; num: string; used: string[] }
export interface TradeDraft { headline: string; question: string; used: string[]; moves: { who: string; to: string }[]; picks: { year: string; what: string; to: string }[]; sides: { team: string; when: string; poster: string; star: string; used: string[]; gain: DRow[]; risk: DRow[] }[]; verdict: { say: string; used: string[] }; takes: { team: string; take: string; yes: string; text: string }[]; next: { text: string; until: string; used: string[] }[] }
const list = (x: unknown): any[] => (Array.isArray(x) ? x : []), keys = (x: unknown) => list(x).map(String);
export function draftOf(j: any): TradeDraft {
  const rows = (x: unknown): DRow[] => list(x).map((r) => ({ who: str(r?.who), head: str(r?.head).replace(/\.$/, ""), text: str(r?.text), num: str(r?.num), used: keys(r?.used) })).filter((r) => r.head);
  return { headline: str(j?.headline).replace(/\.$/, ""), question: str(j?.question), used: keys(j?.used), moves: list(j?.moves).map((m) => ({ who: str(m?.who), to: str(m?.to) })), picks: list(j?.picks).map((p) => ({ year: String(p?.year ?? ""), what: str(p?.what), to: str(p?.to) })),
    sides: list(j?.sides).map((s) => ({ team: str(s?.team), when: str(s?.when), poster: str(s?.poster).replace(/\.$/, ""), star: str(s?.star), used: keys(s?.used), gain: rows(s?.gain), risk: rows(s?.risk) })),
    verdict: { say: str(j?.verdict?.say), used: keys(j?.verdict?.used) }, takes: list(j?.takes).map((t) => ({ team: str(t?.team), take: str(t?.take), yes: str(t?.yes), text: str(t?.text) })), next: list(j?.next).map((x) => ({ text: str(x?.text), until: str(x?.until), used: keys(x?.used) })).filter((x) => x.text) };
}

/** One name per team on the page: "Golden State" becomes "the Warriors". */
export function oneName(d: TradeDraft, f: TradeFacts): TradeDraft {
  const [away, home] = f.teams.map((t) => ({ name: t.name, short: t.nick })), n = (t: string) => (away && home ? nicknames(t, { away, home } as unknown as Parameters<typeof nicknames>[1]) : t), rows = (l: DRow[]) => l.map((r) => ({ ...r, head: n(r.head), text: n(r.text) }));
  return { ...d, headline: n(d.headline), question: n(d.question), verdict: { ...d.verdict, say: n(d.verdict.say) }, sides: d.sides.map((s) => ({ ...s, poster: n(s.poster), gain: rows(s.gain), risk: rows(s.risk) })), takes: d.takes.map((t) => ({ ...t, text: n(t.text) })), next: d.next.map((x) => ({ ...x, text: n(x.text) })) };
}

/* ---------- the checks ---------- */
const HYPE = /\b(?:game.?changer|insane|unreal|incredible|blockbuster|massive|hot|red-hot|ice.cold)\b/i, WHEN = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|tonight|tomorrow|yesterday|last night|this week)\b/i, DASH = /[–—]| - /;
const JARGON = /\b(?:switch(?:es|ing|able)?|coverages?|spacing|assignments?|assets?|aprons?|player option|time ?lines?|framework|packages?|surrender\w*|burdens?|rim protect\w+|pick and rolls?)\b/i;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const teamBy = (f: TradeFacts, nick: string) => f.teams.find((t) => plainName(t.nick) === plainName(nick) || plainName(t.name) === plainName(nick));
const manBy = (f: TradeFacts, name: string) => f.people.get(plainName(name));
export function whoOf(f: TradeFacts, who: string, to: Map<number, string>): Who | null {
  const y = /^pick\s*(20\d\d)?/i.exec(who); if (y) return { k: "pick", year: y[1] ?? "" };
  const p = manBy(f, who); if (p) return { k: "man", pid: p.id, name: p.name, team: to.get(p.id) ?? p.team?.espn ?? "" };
  const t = teamBy(f, who); return t ? { k: "team", team: t.espn } : null;
}
export function checkTrade(d: TradeDraft, f: TradeFacts): Problem[] {
  const out: Problem[] = [], add = (where: string, why: string, fact = true) => out.push({ where, why, fact });
  const every = [...new Set([...d.used, ...d.sides.flatMap((s) => [...s.used, ...s.gain.flatMap((r) => r.used), ...s.risk.flatMap((r) => r.used)])])], all = Object.values(f.refs).map((r) => r.text).join(" ");
  const line = (where: string, text: string, used: string[], most: number) => {
    lineProblems(text, used, f.refs).forEach((w) => add(where, w)); strangers(text, used, f.refs).filter((w) => !f.teams.some((t) => t.nick.split(" ").includes(w))).forEach((w) => add(where, `"${w}" is not in ${used.join(", ") || "anything it cites"}`));
    if (words(text) > most) add(where, `is too long, ${most} words at most`, false); if (HYPE.test(text)) add(where, `has a word of hype: "${HYPE.exec(text)![0]}"`, false); if (DASH.test(text)) add(where, "has a dash", false); if (/\d\.\d+%/.test(text)) add(where, "has a decimal; write a whole percent", false); if (JARGON.test(text)) add(where, `has "${JARGON.exec(text)![0]}", which a newer fan doesn't know; say it plainly`, false); if (WHEN.test(text)) add(where, "names a weekday or a day that will be over tomorrow; write the date");
  };
  if (d.sides.length !== 2 || new Set(d.sides.map((s) => teamBy(f, s.team)?.id ?? s.team)).size !== 2 || d.sides.some((s) => !teamBy(f, s.team))) add("sides", `must be two of these teams: ${f.teams.map((t) => t.nick).join(", ")}`);
  // who goes where: everyone the report opens with, each to a team in the deal that isn't the one he came from
  for (const p of f.must) if (!d.moves.some((m) => manBy(f, m.who)?.id === p.id)) add("moves", `${p.name} is missing`);
  for (const m of d.moves) { const p = manBy(f, m.who), t = teamBy(f, m.to); if (!p || !f.must.includes(p)) add("moves", `${m.who} is not one of the men in the deal`); else if (!t) add("moves", `${m.to} is not a team in the deal`); else if (p.joined === 0 ? p.team?.id !== t.id : p.cur && p.team?.id === t.id) add("moves", `${p.name} doesn't go to the ${t.nick}`); }
  for (const p of d.picks) if (!/^20\d\d$/.test(p.year) || !all.includes(p.year) || !teamBy(f, p.to) || !/^(?:1st round|2nd round|pick swap)$/.test(p.what)) add("picks", `"${p.year} ${p.what} to ${p.to}" is not a pick in the reports`);
  line("headline", d.headline, every, 11); line("question", d.question, every, 18); if (!d.headline) add("headline", "is missing");
  const used = new Set<string>();
  for (const s of d.sides) {
    const at = teamBy(f, s.team)?.nick ?? s.team; line(`${at} poster`, `${s.poster}. ${s.when}`, [...new Set([...s.used, ...every])], 11);
    const star = manBy(f, s.star); if (!star) add(`${at} star`, `"${s.star}" is not one of THE MEN`); else if (!hasPoster(star.id)) add(`${at} star`, `${star.name} has no picture; take someone else`, false); else { const to = d.moves.find((m) => manBy(f, m.who)?.id === star.id)?.to; if (to ? teamBy(f, to)?.nick !== at : star.team?.nick !== at) add(`${at} star`, `${star.name} isn't on the ${at} after the trade`); }
    if (star && !f.must.includes(star)) { const named = (x: string) => namesHim(x, star.name); if (!named(s.poster)) add(`${at} poster`, `${star.name} stands on it and wasn't in the trade, so its words must name him`, false); if (!s.gain.some((r) => named(`${r.head} ${r.text}`))) add(`${at} gain`, `one row must say who ${star.name} is and why the timing suits him`, false); }
    for (const k of ["gain", "risk"] as const) if (new Set(s[k].map((r) => plainName(r.who))).size < s[k].length) add(`${at} ${k}`, "has the same face twice; take a different one for each row", false);
    for (const k of ["gain", "risk"] as const) {
      if (!s[k].length || s[k].length > 3) add(`${at} ${k}`, "needs one to three rows");
      s[k].forEach((r, i) => { const w = `${at} ${k} ${i + 1}`; line(w, `${r.head}. ${r.text}`, r.used, 38); if (!whoOf(f, r.who, new Map())) add(w, `"${r.who}" can't stand beside a row: a player from THE MEN, a team, or "pick 2032"`); if (r.num && (!f.nums[r.num] || used.has(r.num))) add(w, `${r.num} is not a number you were given, or is used twice`); used.add(r.num); if (teamBy(f, r.who)) add(w, "stands beside a team; name the player it is most about", false); });
    }
  }
  const voices = [...new Set(Object.values(f.takes).map((t) => t.speaker))], prose: [string, string][] = [["verdict", d.verdict.say], ...d.sides.flatMap((s) => [...s.gain, ...s.risk].map((r): [string, string] => [`the row "${r.head}"`, r.text]))];
  for (const v of voices) { const twin = voices.find((o) => o !== v && lastName(o) === lastName(v)); if (twin) for (const [w, x] of prose) if (namesHim(x, v) && !voices.some((o) => lastName(o) === lastName(v) && plainName(x).includes(plainName(o)))) add(w, `"${v.split(" ").pop()}" could be ${v} or ${twin}; write the full name`, false); }
  const anyone = Object.values(f.takes).some((t) => t.after); line("verdict", d.verdict.say, [...new Set([...d.verdict.used, ...d.takes.map((t) => t.take).filter((t) => f.takes[t])])], 26);
  if (Object.keys(f.takes).length && !d.takes.length) add("takes", "are missing");
  for (const s of d.sides) { const y = /^20\d\d$/.exec(s.when)?.[0], t = teamBy(f, s.team), got = d.picks.filter((k) => teamBy(f, k.to) === t); if (y && t && got.length && s.gain[0] && /^pick/i.test(s.gain[0].who) && !got.some((k) => k.year === y)) add(`${s.team} when`, `says ${y}, but its biggest gain is the ${got[0].year} pick`, false); }
  d.takes.forEach((t, i) => { const w = `take ${i + 1}`, v = f.takes[t.take]; if (!v) return add(w, `${t.take} is not a take`); if (anyone && !v.after) add(w, "is from before the deal, and experts have talked since"); if (!teamBy(f, t.team)) add(w, `${t.team} is not a team in the deal`); if (!/^(?:yes|no|mixed)$/.test(t.yes)) add(w, "needs yes, no or mixed"); if (d.takes.findIndex((x) => f.takes[x.take]?.speaker === v.speaker && x.team === t.team) !== i) add(w, `${v.speaker} is there twice`); line(w, t.text, [t.take], 24); if (namesHim(t.text, v.speaker)) add(w, `names ${v.speaker}, who already stands beside it; start with his reason`, false); });
  d.next.forEach((x, i) => { const w = `next ${i + 1}`; line(w, x.text, x.used, 30); if (x.until && !/^\d{4}-\d\d-\d\d$/.test(x.until)) add(w, "until is not a date"); });
  return out;
}

/** The page from a checked draft: whatever failed on a fact is left out, and without a gain and a risk for both teams there is no page. */
export function pageOf(d: TradeDraft, f: TradeFacts, now: Date): TradePage | null {
  const bad = new Set(checkTrade(d, f).filter((p) => p.fact).map((p) => p.where)); if (["sides", "moves", "picks", "headline"].some((k) => bad.has(k))) return null;
  const to = new Map(d.moves.map((m) => [manBy(f, m.who)!.id, teamBy(f, m.to)!.espn])), man = (p: Player): Man => ({ pid: p.id, name: p.name, team: to.get(p.id) ?? p.team?.espn ?? "" });
  const sides = d.sides.map((s): Side => {
    const t = teamBy(f, s.team)!, rows = (k: "gain" | "risk") => s[k].filter((_, i) => !bad.has(`${t.nick} ${k} ${i + 1}`)).slice(0, 3).map((r): Row => ({ who: whoOf(f, r.who, to)!, head: r.head, text: r.text, ...(f.nums[r.num] ?? {}) }));
    /* never an empty circle: a row about a team shows the man it names, best one without a row of his own */
    const beside = [...s.gain, ...s.risk].map((r) => manBy(f, r.who)?.id), faced = (l: Row[]) => l.map((r) => { if (r.who.k !== "team") return r; const named = [...f.people.values()].filter((p) => hasPoster(p.id) && namesHim(`${r.head} ${r.text}`, p.name)), p = named.find((x) => !beside.includes(x.id)) ?? named[0] ?? f.stars.find((x) => x.team?.id === t.id && hasPoster(x.id)); if (p) beside.push(p.id); return p ? { ...r, who: { k: "man" as const, ...man(p) } } : r; });
    const star = !bad.has(`${t.nick} star`) && manBy(f, s.star), own = [...f.must.filter((p) => to.get(p.id) === t.espn), ...f.stars.filter((p) => p.team?.id === t.id)].find((p) => hasPoster(p.id));
    return { team: t.espn, nick: t.nick, when: s.when, poster: bad.has(`${t.nick} poster`) ? "" : s.poster, star: man(star && hasPoster(star.id) ? star : own ?? f.must[0]), gain: faced(rows("gain")), risk: faced(rows("risk")) };
  });
  if (sides.some((s) => !s.gain.length || !s.risk.length || !s.poster)) return null;
  const place = (t: Team) => { const i = sides.findIndex((s) => s.team === t.espn); return i < 0 ? 9 : i; };
  const good = d.takes.filter((_, i) => !bad.has(`take ${i + 1}`)), talk = sides.map((s) => ({ nick: s.nick, said: good.filter((t) => teamBy(f, t.team)!.espn === s.team).map((t): Said => { const v = f.takes[t.take]; return { name: v.speaker, show: v.show, day: v.day, yes: t.yes as Said["yes"], text: t.text }; }) })).filter((x) => x.said.length);
  const kept = [...d.used, ...d.sides.flatMap((s) => [...s.gain, ...s.risk].flatMap((r) => r.used)), ...d.next.flatMap((x) => x.used)];
  const articles = [...new Set(kept.filter((k) => f.sources[k]))].map((k) => f.sources[k]), shows = [...new Set([...kept, ...d.verdict.used, ...d.takes.map((t) => t.take)].filter((k) => f.takes[k]))].map((k) => { const t = f.takes[k]; return { title: t.speaker, show: t.show, date: t.day, url: null }; });
  return { headline: d.headline, question: bad.has("question") ? "" : d.question, sides, verdict: bad.has("verdict") ? "" : d.verdict.say, talk, before: !Object.values(f.takes).some((t) => t.after), next: d.next.filter((_, i) => !bad.has(`next ${i + 1}`)).slice(0, 3).map((x) => ({ text: x.text, until: x.until || null })),
    moves: [...f.teams].sort((a, b) => place(a) - place(b)).map((t) => ({ team: t.espn, nick: t.nick, men: f.must.filter((p) => to.get(p.id) === t.espn).map(man), picks: d.picks.filter((p) => teamBy(f, p.to)!.id === t.id).map(({ year, what }) => ({ year, what })) })).filter((m) => m.men.length || m.picks.length),
    names: [...f.people.values()].map((p) => p.name), agreed: f.agreed, asOf: now.toISOString(), sources: [...new Map([...articles, ...shows].map((s) => [`${s.title}|${s.show}|${s.date}`, s])).values()] };
}
const FULL = SYSTEM + EXAMPLE;
export const tradePrompt = (f: TradeFacts) => ({ system: FULL, user: f.text });
type Asker = (system: string, user: string) => Promise<any>;
export async function writeTrade(f: TradeFacts, call: Asker, now = new Date()): Promise<{ page: TradePage; draft: TradeDraft; notes: string[] }> {
  let d = oneName(draftOf(await call(FULL, f.text)), f), bad = checkTrade(d, f);
  if (bad.length) {
    const d2 = await call(FULL, `${f.text}\n\n\n# YOUR LAST DRAFT\n${JSON.stringify(d)}\n\n# FIX THESE, CHANGE NOTHING ELSE\n${bad.map((p) => `- ${p.where}: ${p.why}`).join("\n")}`).then((j) => oneName(draftOf(j), f)).catch((e) => { console.warn("trade page second try:", e); return null; });
    const bad2 = d2 && checkTrade(d2, f), facts = (l: Problem[]) => l.filter((p) => p.fact).length; if (d2?.headline && bad2 && (facts(bad2) < facts(bad) || (facts(bad2) === facts(bad) && bad2.length <= bad.length))) { d = d2; bad = bad2; }
  }
  const page = pageOf(d, f, now), notes = bad.map((p) => `${p.where}: ${p.why}`); if (!page) throw new Error(`failed the check: ${notes.join("; ").slice(0, 600)}`);
  return { page, draft: d, notes };
}

/* ---------- storage and the cron ---------- */
/** Dollars a month, his card of Dec 31 2026. The table's `usd` holds the most a run can cost until the real cost is known. */
export const TRADE_CAP_USD = 3;
const MAX_OUT = 7000, WORST_CALL = costOf("terra", 32_000, MAX_OUT);
export const WORST_TRADE = 2 * WORST_CALL;
export const TRADE_DDL = "CREATE TABLE IF NOT EXISTS trade_pages (story_id INTEGER NOT NULL, stage INTEGER NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, month TEXT NOT NULL, usd REAL NOT NULL DEFAULT 0, draft TEXT, page TEXT, error TEXT, PRIMARY KEY (story_id, stage))";
const table = (env: Env) => once(env.DB, "trade_pages", () => env.DB.prepare(TRADE_DDL).run());
const LOOK = 10 * DAY, SETTLE = 30 * 60_000, RETRY_S = 1800, ENOUGH = 3, TWO_DAYS = 2 * DAY;
/** 1 = it just broke, 2 = experts have talked about it, 3 = two days in, when most of them have. */
export const stageOf = (heard: number, age: number): 1 | 2 | 3 => (heard >= ENOUGH && age >= TWO_DAYS ? 3 : heard >= ENOUGH ? 2 : 1);
export async function tradeTick(env: Env, now = new Date(), find = bigStories, gather = tradeFacts, call?: Asker): Promise<string | null> {
  if (now.getUTCMinutes() % 10 !== 4 || !env.STATS_DB || !["on", "check"].includes(await getSetting(env, "trade_pages"))) return null;
  const deals = (await find(env, new Date(+now - LOOK), now, BIG)).filter((s) => s.kind === "trade" && s.happened && s.itemIds.length && +now - Date.parse(s.firstAt) >= SETTLE); if (!deals.length) return null;
  await table(env);
  const had = (await env.DB.prepare("SELECT story_id id, stage, status, tries, at FROM trade_pages WHERE story_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(deals.map((s) => s.id))).all<{ id: number; stage: number; status: string; tries: number; at: number }>()).results, t = Math.floor(+now / 1000);
  for (const st of deals) {
    const age = +now - Date.parse(st.firstAt), mine = had.filter((r) => r.id === st.id), done = Math.max(0, ...mine.filter((r) => r.status === "ok").map((r) => r.stage)); if (done === 3 || mine.some((r) => r.status === "running" && r.at > t - RETRY_S)) continue;
    // reading the facts is free and still not done for nothing: after the first page it waits for something that could change it
    if (done && done === stageOf(ENOUGH, age)) continue;
    const f = await gather(env, st, now); if (!f) { console.warn("trade page: could not read who is in", st.id); continue; }
    const stage = stageOf(f.heard, age); if (stage <= done || (mine.find((r) => r.stage === stage)?.tries ?? 0) >= 2 || mine.some((r) => r.stage === stage && r.at > t - RETRY_S)) continue;
    const month = et(now).day.slice(0, 7);
    await env.DB.prepare("INSERT OR IGNORE INTO trade_pages (story_id, stage, status, at, month) VALUES (?, ?, 'new', 0, ?)").bind(st.id, stage, month).run();
    const got = await env.DB.prepare("UPDATE trade_pages SET status = 'running', at = ?1, tries = tries + 1, month = ?2, usd = usd + ?3 WHERE story_id = ?4 AND stage = ?5 AND tries < 2 AND at <= ?1 - ?6 AND status != 'ok' AND (SELECT COALESCE(SUM(usd), 0) FROM trade_pages WHERE month = ?2) + ?3 <= ?7").bind(t, month, WORST_TRADE, st.id, stage, RETRY_S, TRADE_CAP_USD).run();
    if (!got.meta.changes) { console.warn("trade page: the month's money is used up, or another run has it"); continue; }
    const spent = new Spent(), save = (sql: string, ...b: unknown[]) => env.DB.prepare(`UPDATE trade_pages SET usd = MAX(0, usd - ? + ?), ${sql} WHERE story_id = ? AND stage = ?`).bind(WORST_TRADE, spent.usd, ...b, st.id, stage).run();
    try { const w = await writeTrade(f, call ?? ((s, u) => ask(env, s, u, spent, MAX_OUT, WORST_CALL)), now); await save("status = 'ok', page = ?, draft = ?, error = ?", JSON.stringify(w.page), JSON.stringify(w.draft), w.notes.join(" | ").slice(0, 1500) || null); }
    catch (e) { console.error("trade page failed:", e); await save("status = 'failed', error = ?", String((e as Error).message ?? e).slice(0, 800)); }
    return `${st.id}:${stage}`; // one a run
  }
  return null;
}
/** The newest page of a trade. `visitor`: only once the switch is on. */
export async function savedTrade(env: Env, id: number, visitor: boolean): Promise<TradePage | null> {
  const on = await getSetting(env, "trade_pages"); if (on !== "on" && (on !== "check" || visitor)) return null;
  await table(env); const r = await env.DB.prepare("SELECT page FROM trade_pages WHERE story_id = ? AND status = 'ok' ORDER BY stage DESC LIMIT 1").bind(id).first<{ page: string }>(); return r ? JSON.parse(r.page) : null;
}
/** Which stories on News open a page of their own. None until the switch is on. */
export async function tradesOn(env: Env, ids: number[]): Promise<Set<number>> {
  if (!ids.length || (await getSetting(env, "trade_pages")) !== "on") return new Set();
  await table(env); return new Set((await env.DB.prepare("SELECT DISTINCT story_id id FROM trade_pages WHERE status = 'ok' AND story_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<{ id: number }>()).results.map((r) => r.id));
}
/** Is it still only agreed? ESPN's note on a man in it says "trade pending" until the league has the call. */
export async function stillPending(env: Env, p: TradePage): Promise<boolean> {
  const men = p.moves.flatMap((m) => m.men), r = (await env.STATS_DB!.prepare("SELECT p.player_id id, p.team_espn_id team, i.short_comment c, i.long_comment lc FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.player_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(men.map((m) => m.pid))).all<{ id: number; team: string | null; c: string | null; lc: string | null }>()).results;
  return r.some((x) => PENDING.test(`${x.c ?? ""} ${x.lc ?? ""}`) || (DEAL.test(x.c ?? "") && String(x.team) !== men.find((m) => m.pid === x.id)?.team));
}
const PENDING = /\btrade pending\b|\bhas(?:n't| not) (?:yet )?(?:been|become) (?:finalized|official)|\bonce the (?:trade|deal) is (?:official|finalized)|\bpending trade\b/i;
