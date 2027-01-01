/**
 * The daily brief (Daston's picks, Dec 23 2026: one big idea with its reasons, then a graph, then three smaller ones and one trade line; a quiet day brings back an
 * older insight with its date). Once a morning GPT-6.1 Terra chooses from the last day's takes, then writes from the actual clips and this morning's stats.
 * Code checks every number, writes the injury line and draws the graph (briefcheck.ts). Off unless jobs_settings brief = "on". Billed to his Cloudflare credits, capped here.
 */
import type { Env } from "./ingest";
import { aiOf } from "./spend";
import { back, emptyPage, esc, nav, page } from "./ui";
import { getSetting } from "./jobs";
import { OFF_DDL, type OffBrief } from "./briefoff";
import type { Lion } from "./newsfront";
import { coverTick, DAILY, lionCss, lionPoster, type Cover } from "./dailylion";
import { sentWindow } from "./kbtools";
import { noReaders } from "./answerwriter";
import { askedOf, isMonday, promptOf, readSaid, renderWeek, WEEK_CSS, WEEK_SYSTEM, weekFacts, weekPage, type WeekPage } from "./briefweek";
import { costOf, readChat, WRITERS } from "./writers";
import { caught } from "./log";
import { checkBrief, hurtInLead, injuryNote, mainGraph, missed, sideText, tidy, type Draft, type Graph, type LeadWho, type Line, type Ref } from "./briefcheck";
import { teamColor } from "./gamelog";
import { CHART_JS, TOUCH_CSS } from "./touch";
import { leagueStrip, SHOT_CSS, shotChart, shotNote, shotsSaid, STRIP_CSS, textWidth } from "./charts";
import { nick } from "./rows";
import { fold } from "./answerpack";
import { gameInClips, gameText } from "./gamenotes";
import { floorsOf, iqRatings, leagueOf, METRIC_KEYS, METRICS, newHere, OFF_COURT, pickText, playerLine, resolve, showName, sortTakes, takesBetween, teamLine, teamOf, TRADE, type League } from "./briefdata";

/** His card, Dec 24 2026: about 80 cents a month, never more than $1.25. */
export const BRIEF_CAP_USD = 1.25;
const MAX_OUT = 6000, WAIT_MS = 120_000, WORST_CALL = costOf("terra", 14_000, MAX_OUT);
/** One choosing call and up to two writing calls. Held before any call, then replaced by the real cost. */
export const WORST_DAY = 3 * WORST_CALL;
const LEAD_MIN = 7, ALSO_MIN = 6, MEMORY_DAYS = 6, DAY_MS = 86400_000;

/* ---------- what the model is told ---------- */
const PICK_SYSTEM = `You choose what goes into a one-minute daily NBA brief for a reader who knows basketball well. Another step writes it. You only choose.

You get numbered takes from the last day's podcasts and newsletters, grouped by subject, then a short list of trade and cap takes. Each has its speaker (Gold is the most trusted, then Expert), show and date.

What makes a good insight
- It explains something about how a team or player is really playing: why it is happening, whether it will last, or why the popular story is wrong. The best one changes what the reader would expect to see next.
- It can be backed up: a number, something seen on film, or two people reaching it separately.
- It is about this season's basketball. Never league business, fines, firings, ownership, shoes, media, expansion, the draft, All-Star or award debates, or a trade.
- A single game's result, a hot night or praise for a star is weak. "X is great" is not an insight.
- Prefer Gold voices, but a sharp point from an unrated speaker beats a dull one from a Gold voice.

What to return
- leads: up to 3 choices for the one big insight, best first, each about a different team. For each, the take numbers that belong to the same point (1 to 5, include a take that disagrees if there is one), the player or team it is about, the point in one plain sentence, and strength 1 to 10. 8 or more means a well-informed fan would tell a friend about it. 5 or less means it should not lead a brief.
- also: up to 6 smaller insights, best first, each about a different team from each other. Same fields.
- trade: the single most useful trade or cap idea from the trade list, with its take numbers. Leave it empty if none is worth a line.
- subject is always the full name of one team or one player.
Be strict. If nothing deserves to lead, return leads with honest low strengths. Do not stretch a weak take into a strong one.

Answer with JSON only: {"leads":[{"takes":[1],"subject":"","point":"","strength":0}],"also":[{"takes":[1],"subject":"","point":"","strength":0}],"trade":{"takes":[1],"subject":"","point":""}}`;

const WRITE_SYSTEM = `You write a one-minute daily NBA brief for a reader who knows basketball well. You are the analyst. You state what is going on, why, and whether it will last. You never report on who said what: no "X said", no show names. Name an analyst only if a Gold voice's judgment is itself the point, at most once in the brief.

You get one lead insight, a few smaller ones and sometimes a trade idea. Each comes with the actual words from the shows (clips, numbered C1, C2...) and current stats (numbered S1, S2...). The point given for each was guessed from a short summary and may be wrong or miss the key half. Read the clips and write what they and the stats really support. If the stats contradict the clips, say what is really going on.

The lead
- headline: the finding in one or two short sentences, under 16 words. Name the team or player. Give the part a fan would not guess: the cause, the contradiction, or what happens next. Never a topic or a mild compliment. Flat: "Acuff's passing is his most encouraging sign." Sharp: "Brunson's shots aren't harder this year. He has stopped beating them." Flat: "Miami's Giannis screens more than at the start." Sharp: "Lakers win the turnover battle to survive the league's third-worst defensive rebounding."
- call: one short sentence of judgment, under 14 words: will it last, how sure to be. This is the only opinion line.
- rows: 3 or 4 reasons, strongest first. Each has a tag (1 or 2 plain words, such as "Shot mix", "Glass", "Other side"), bold (the point, under 10 words), rest (the evidence or the why, one or two short sentences, under 24 words), and flag (a judgment of 1 to 3 words such as "likely to slip", "looks real", "still open", or empty when the row is just a fact). If there is a real case against the insight, one row gives it.
- Each row also has num and unit. The page prints num large beside the row, so a reader who only looks at the numbers still gets the story. num: the one number that proves the row, 8 characters or fewer, copied exactly from a clip or a stat line, such as "33.9%", "9th" or "5 of 26". Keep the % with the number, and write a rank as "2nd", never "2 of 30". unit: what it counts and when, 2 to 6 words, such as "from three in December" or "in points allowed". Don't repeat that number in bold or rest: use rest for what it means or what to compare it with. rest must make sense by itself: never "That is the lowest mark" when only num says what "that" is. Leave both empty when no single number proves the row, and never use one number twice.
- The rows must hold the clips' most telling evidence, not only the stat lines: the number that surprised the speakers, what they saw on film, and the cause they gave. Stats back that up, they don't replace it. If you mention a concern, say what it is.
- graph: pick the one from the graph list that shows the insight best. Use null only if none has anything to do with it. title: its takeaway in under 9 words, true of the numbers in the stats.

Each smaller insight, and the trade
- tag: the team's nickname ("Trade idea" for a trade, "Contract" for an extension or a signing). bold: the point, under 10 words. rest: one short sentence with the clips' most telling evidence, under 18 words, such as the number that surprised the speakers. A doubt goes in only if a clip or a stat shows it. flag: as above. For the trade the flag is "done" if the trade or signing has already happened, otherwise "just talk".

Rules
- Plain words. No jargon a casual fan would need explained, or explain it in passing. No filler, no hype, no dashes between clauses.
- Every number comes from a stat line or a clip. If a stat line has the current number, use that one, not the spoken one. A spoken number with no stat line to match needs its limits kept ("over the last 15 games").
- One or two numbers a row, whole numbers unless a decimal matters. Round correctly.
- When you say how good a team is at something, use its rank among the 30: a fan can read "28th at forcing turnovers", not "forces turnovers on 15% of plays". Give the number itself only when its size is the point, such as a change over time or a huge gap. That is the usual way, not a law. The middle (11th to 20th) is average, never a strength or a hole.
- A rank always says what it ranks. "27th in offensive rebounding", never "27th offensively", unless it is the rank for points scored.
- Keep how sure the speaker was, and every limit they put on it. One person's guess is not a fact: write "looks" or "may". If something shows up "in flashes", "at times" or "against bad teams", the line says so.
- Noise or lasting: where shots come from and role settle fast. One player's or team's three-point percentage, opponents' three-point percentage, close games and on/off numbers are slow and lucky.
- Shooting luck limits a point, it does not replace it. Every item leads with what the speakers argued and the cause they gave. Opponents' three-point percentage goes in a headline or in bold only when a clip makes that argument; otherwise it is one short limit at the end of a line, and only if there is room.
- When the point is that something may slip or improve, first say where it stands now, with its rank: "the top-ranked offense".
- Before you call something a rise or a drop, check every comparison you were given, not just the one in the clip. If a number doubled since October but is still far below last season, the reader must be told both. Leaving out the half that changes the meaning is the worst mistake you can make here.
- Clips marked EARLIER are from the two weeks before. They are there to correct or limit the new point: use them when they change its meaning, such as "still well below last season". They are never the news. A number from one carries its date ("as of Dec 18"), unless it is about last season.
- If a clip says things have changed lately ("a lot better the last few weeks"), the line says so. Never give only the season-long picture.
- When the speakers name a tactic, or say almost nobody else does something, that is the part a fan would not know: name it, say in plain words how it works, and say it is rare. When they give a likely cause, such as a player who may be playing hurt, keep it, worded as a "may".
- When you say one thing replaced another, check that the stats show it. Name the area that really shrank the most.
- "Joined during the season" in a stat line: his team's season numbers are mostly from before him, and his own mostly from his old team. Never use them to judge what he changed. Say how few games it has been.
- Copy ranks and numbers exactly from the stat line. "4 of 30" is fourth.
- Injuries: never write that a player is out, questionable or was ruled out, and never name a day or a game he missed. A separate line does that. You may write about how the team plays without him, or how an injury changes his play.
- Never state a win-loss record. The ones in the clips are out of date.
- If any clip, or the guessed point, says terms or a structure are not known yet, never state them as settled: "could start as low as $49 million".
- If a clip says a trade is unlikely or a team isn't listening, say that in the trade line.
- The headline and the first row must make sense to someone who has read nothing else. Say which team.
- Never state a team for a player unless it is given here.
- used: for each item, list the clip and stat numbers it rests on, such as ["C1","S2"].

Answer with JSON only:
{"headline":"","call":"","used":[],"rows":[{"tag":"","num":"","unit":"","bold":"","rest":"","flag":"","used":[]}],"graph":{"id":"","title":""},"also":[{"tag":"","bold":"","rest":"","flag":"","used":[]}],"trade":{"tag":"Trade idea","bold":"","rest":"","flag":"just talk","used":[]}}
Use null for trade when none is given.`;

/* ---------- choosing ---------- */
interface Choice { takes: number[]; subject: string; point: string; strength: number }
export interface Pick { leads: Choice[]; also: Choice[]; trade?: { takes: number[]; subject: string; point: string } | null }
/** One story with the stored takes behind it. day: when it was found. */
export interface Story { subject: string; point: string; strength: number; ids: number[]; day: string }
export interface Plan { quiet: boolean; lead: Story | null; also: Story[]; trade: Story | null; spares: Story[] }

/** Code decides what runs. ledBy: who led in the past week. old: good insights from the past week that never ran. */
export function planOf(L: League, p: Pick, ids: number[], ledBy: string[], old: Story[], day: string): Plan {
  const story = (c: { takes: number[]; subject: string; point: string; strength?: number }): Story => ({ subject: String(c.subject ?? ""), point: String(c.point ?? ""), strength: Number(c.strength) || 0, ids: [...new Set((c.takes ?? []).map((n) => ids[Number(n)]).filter(Boolean))], day });
  const team = (s: Story) => teamOf(L, s.subject)?.id ?? 0, led = new Set(ledBy.map((s) => teamOf(L, s)?.id)), good = (s: Story) => s.ids.length > 0 && team(s) > 0;
  const leads = (p.leads ?? []).map(story).filter(good), rest = (p.also ?? []).map(story).filter(good), lead = leads.find((s) => s.strength >= LEAD_MIN && !led.has(team(s))) ?? null;
  const also: Story[] = [], used = new Set(lead ? [team(lead)] : []);
  if (lead) for (const s of [...leads.filter((x) => x !== lead), ...rest].sort((a, b) => b.strength - a.strength)) if (also.length < 3 && s.strength >= ALSO_MIN && !used.has(team(s))) { also.push(s); used.add(team(s)); }
  const spares = [...leads, ...rest].filter((s) => s.strength >= ALSO_MIN && s !== lead && !also.includes(s));
  const trade = lead && p.trade?.takes?.length ? story(p.trade) : null;
  if (lead) return { quiet: false, lead, also, trade: trade?.ids.length ? trade : null, spares };
  const back = [...old].sort((a, b) => b.strength - a.strength || b.day.localeCompare(a.day)).find((s) => good(s) && !led.has(team(s))) ?? null;
  return { quiet: !!back, lead: back, also: [], trade: null, spares };
}

/* ---------- what the writer reads ---------- */
interface Source { show: string; date: string }
interface Clip { id: number; speaker: string; said: string; show: string; seg: number; quote: string; text: string }
/** Words that carry the point, cut to five letters so "screener" meets "screens". */
const stems = (s: string) => new Set((fold(s).match(/[a-z]{5,}/g) ?? []).map((w) => w.slice(0, 5)));
/**
 * What the shows said about the lead's point in the two weeks before. Dec 25 2026: the first brief called Giannis' screening new; a Dec 18 piece already in the library
 * had it far below last season's. The day's clips alone can't show that.
 */
export async function earlier(env: Env, st: Story, day: string, most = 3): Promise<Clip[]> {
  const names = stems(st.subject), point = [...stems(st.point)].filter((w) => !names.has(w)); if (!point.length) return [];
  const rows = (await env.DB.prepare(`SELECT p.id, p.speaker, p.facet, substr(p.said_at,1,10) said, s.name show, q.segment_id seg, q.quote, g.text
    FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id JOIN position_quotes q ON q.position_id = p.id JOIN segments g ON g.id = q.segment_id
    WHERE p.id IN (SELECT position_id FROM position_entities WHERE entity IN (?1, ?2) AND role = 'primary') AND p.said_at >= ?3 AND p.said_at < ?4 AND p.variant = 'main' AND p.status != 'held' AND i.ep_status = 'live'
      AND p.speech_act = 'genuine' AND p.centrality != 'passing' AND q.segment_id NOT IN (SELECT segment_id FROM position_quotes WHERE position_id IN (SELECT value FROM json_each(?5)))
    GROUP BY q.segment_id`).bind(st.subject.toLowerCase(), fold(st.subject), agoDay(day, 14), day, JSON.stringify(st.ids)).all<Clip & { facet: string }>()).results.filter((r) => !OFF_COURT.test(r.facet) && !TRADE.test(r.facet));
  const has = rows.map((r) => stems(r.text)), worth = new Map(point.map((w) => [w, Math.log((rows.length + 2) / (1 + has.filter((h) => h.has(w)).length))])); // a word few takes use says more
  const all = [...worth.values()].reduce((a, b) => a + b, 0), shared = (h: Set<string>) => point.reduce((a, w) => a + (h.has(w) ? worth.get(w)! : 0), 0) / all; // the piece that set this shares 18%, off-topic ones 9% or less
  return rows.map((r, i) => ({ r, share: shared(has[i]), score: shared(has[i]) * (/\d/.test(r.text) ? 1.5 : 1) })).filter((x) => x.share >= 0.1).sort((a, b) => b.score - a.score).slice(0, most).map((x) => x.r);
}
interface Facts { text: string; refs: Record<string, Ref>; sources: Record<string, Source>; who: LeadWho }
async function factsFor(env: Env, L: League, plan: Plan, day: string): Promise<Facts> {
  const refs: Record<string, Ref> = {}, sources: Record<string, Source> = {}, out: string[] = [], iq = await iqRatings(env); let c = 0, s = 0, who: LeadWho = { teams: [], players: [] }; const statOf = new Map<string, string>();
  const stories: [string, Story, number, number, number][] = [["LEAD", plan.lead!, 5, 3, 3], ...plan.also.map((x) => ["SMALLER", x, 3, 2, 2] as [string, Story, number, number, number]), ...(plan.trade ? [["TRADE", plan.trade, 3, 2, 1] as [string, Story, number, number, number]] : [])];
  for (const [sec, [label, st, maxClips, maxTeams, maxPlayers]] of stories.entries()) {
    const rows = (await env.DB.prepare(`SELECT p.id, p.speaker, substr(p.said_at,1,10) said, s.name show, q.segment_id seg, q.quote, g.text,
        (SELECT group_concat(entity, ' | ') FROM position_entities WHERE position_id = p.id AND role = 'primary') ents
      FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id JOIN position_quotes q ON q.position_id = p.id JOIN segments g ON g.id = q.segment_id
      WHERE p.id IN (SELECT value FROM json_each(?)) ORDER BY CASE q.role WHEN 'thesis' THEN 0 ELSE 1 END, q.segment_id`).bind(JSON.stringify(st.ids)).all<any>()).results;
    const lines: string[] = [], seen = new Set<number>(), had = new Map<number, number>();
    const clip = (r: Clip, old: boolean) => {
      const id = `C${++c}`, level = iq(r.speaker), text = sentWindow(String(r.text), String(r.quote), 1300, 900);
      refs[id] = { text, sec, ...(old ? { earlier: r.said } : {}) }; sources[id] = { show: showName(r.show), date: r.said };
      lines.push(`${id} (${old ? "EARLIER, " : ""}${r.speaker}${level === "Gold" || level === "Expert" ? `, ${level}` : ""}, ${r.said}): ${text}`);
    };
    for (const r of rows.sort((a, b) => st.ids.indexOf(a.id) - st.ids.indexOf(b.id))) {
      if (seen.has(r.seg) || (had.get(r.id) ?? 0) >= 2 || lines.length >= maxClips) continue; // one long turn often backs several takes
      seen.add(r.seg); had.set(r.id, (had.get(r.id) ?? 0) + 1);
      clip(r, false);
    }
    if (label === "LEAD") for (const r of await earlier(env, st, day)) clip(r, true);
    const own = resolve(L, st.subject), near = resolve(L, `${st.subject} . ${rows.map((r) => r.ents).join(" . ")}`), named = resolve(L, st.point);
    const uniq = <T extends { id: number }>(l: T[], n: number) => [...new Map(l.map((x) => [x.id, x])).values()].slice(0, n);
    const players = uniq([...own.players, ...named.players, ...near.players], maxPlayers), teams = uniq([...own.teams, ...own.players.flatMap((p) => (p.team ? [p.team] : [])), ...near.teams], maxTeams);
    if (label === "LEAD") who = { teams, players, main: own.teams.length ? "team" : "player" };
    const stats = [...players.map((p) => ["p" + p.id, playerLine(p), undefined] as const), ...teams.map((t) => ["t" + t.id, teamLine(L, t), t.rank] as const)].map(([k, text, ranks]) => {
      const id = statOf.get(k); if (id) return `${id} is above.`;
      const n = `S${++s}`; statOf.set(k, n); refs[n] = { text, ranks, sec }; return `${n} ${text}`;
    });
    // a take about one game gets that game's saved report, so the brief can't tell it differently from the game page
    const game = teams[0] && label !== "TRADE" ? await gameInClips(env, teams[0].espn, rows.map((r) => ({ said: r.said, text: String(r.text) }))).catch(() => null) : null;
    if (game && !statOf.has("g" + game.id)) { const n = `S${++s}`, text = `One game, not the season. ${gameText(game)}`; statOf.set("g" + game.id, n); refs[n] = { text, sec }; stats.push(`${n} ${text}`); }
    out.push(`# ${label}: ${st.subject}\nGuessed point: ${st.point}\n${lines.join("\n\n")}\n\nStats\n${stats.join("\n")}`);
  }
  await floorsOf(env, who.players).catch(caught("brief: no shot maps")); // without them the lead still runs, with another graph
  const graphs = [...who.players.flatMap((p) => (p.floor ? [`shots:${p.id} = where ${p.name} shoots from and his points per shot there, this season, as percentiles among all players; code writes its title. Shots he was fouled on count here, so never put these shares beside the other ones. ${shotsSaid(p.floor.map)}`] : [])), ...who.teams.filter((t) => who.main !== "player" || !newHere(who.players[0], t)).flatMap((t) => METRIC_KEYS.map((m) => `${m}:${t.id} = ${METRICS[m].sub}, all 30 teams, ${t.name} marked`))];
  return { text: `${out.join("\n\n\n")}\n\n\n# GRAPH LIST (for the lead)\n${graphs.join("\n")}`, refs, sources, who };
}

/* ---------- the calls ---------- */
export class Spent { usd = 0; }
export async function ask(env: Env, system: string, user: string, spent: Spent, maxOut = MAX_OUT, worst = WORST_CALL): Promise<any> {
  const ai = aiOf(env); if (!ai) throw new Error("no AI binding");
  let t: ReturnType<typeof setTimeout> | undefined, r;
  try {
    r = readChat(await Promise.race([ai.run(WRITERS.terra.model, { messages: [{ role: "system", content: system }, { role: "user", content: noReaders(user) }], max_completion_tokens: maxOut, ...WRITERS.terra.extra }, { gateway: { id: "default" } }), new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("timed out")), WAIT_MS); })]));
  } catch (e) { spent.usd += worst; throw e; } finally { if (t) clearTimeout(t); } // a lost call may still be billed
  spent.usd += costOf("terra", r.inTok, r.outTok);
  const a = r.text.indexOf("{"), b = r.text.lastIndexOf("}"); if (r.stop !== "stop" || a < 0 || b < a) throw new Error(`terra stopped: ${r.stop}, ${r.text.length} characters`);
  return JSON.parse(r.text.slice(a, b + 1));
}
export const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");
/** The model's JSON in the shape the rest expects, whatever it left out. */
function draftOf(j: any): Draft {
  const used = (u: unknown) => (Array.isArray(u) ? u.map(String) : []), line = (l: any): Line => ({ tag: str(l?.tag), bold: str(l?.bold).replace(/\.$/, ""), rest: str(l?.rest), flag: str(l?.flag), used: used(l?.used), ...(str(l?.num) ? { num: str(l.num), unit: str(l?.unit) } : {}) }), lines = (l: unknown) => (Array.isArray(l) ? l.map(line).filter((x) => x.bold) : []);
  return { headline: str(j?.headline), call: str(j?.call), used: used(j?.used), rows: lines(j?.rows), graph: str(j?.graph?.id) ? { id: str(j.graph.id), title: str(j.graph.title) } : null, also: lines(j?.also), trade: str(j?.trade?.bold) ? line(j.trade) : null };
}

/* ---------- storage ---------- */
export interface Brief { headline: string; call: string; rows: Line[]; graph: Graph | null; also: Line[]; trade: Line | null; quietFrom: string | null; sources: Source[]; asOf: string; /** whose poster it opens with, added after it is written (src/dailylion.ts) */ cover?: Cover; /** Monday's look back at the week (src/briefweek.ts), in place of the rows */ week?: WeekPage }
const DDL = "CREATE TABLE IF NOT EXISTS briefs (day TEXT PRIMARY KEY, status TEXT NOT NULL, at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, usd REAL NOT NULL DEFAULT 0, cutoff TEXT, plan TEXT, draft TEXT, brief TEXT, error TEXT)";
interface Row { day: string; status: string; at: number; attempts: number; usd: number; cutoff: string | null; plan: string | null; brief: string | null; /** the off-court page only */ stories?: string | null }
export const et = (d: Date) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute }; };
const agoDay = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) - n * DAY_MS).toISOString().slice(0, 10);

/** Stories for the day: the last day's takes, chosen once and saved, so a second try never pays for choosing again. */
async function choose(env: Env, L: League, day: string, from: Date, to: Date, spent: Spent): Promise<Plan> {
  const before = (await env.DB.prepare("SELECT day, plan FROM briefs WHERE day >= ? AND day < ? AND status IN ('ok','empty') AND plan IS NOT NULL ORDER BY day").bind(agoDay(day, MEMORY_DAYS), day).all<{ day: string; plan: string }>()).results.map((r) => JSON.parse(r.plan) as Plan);
  const ran = new Set(before.flatMap((p) => [p.lead, ...p.also].filter((s): s is Story => !!s).map((s) => s.ids.join())));
  const old = before.flatMap((p) => p.spares).filter((s) => !ran.has(s.ids.join())), led = before.flatMap((p) => (p.lead ? [p.lead.subject] : []));
  const list = pickText(sortTakes(await takesBetween(env, from, to)));
  const picked: Pick = list.ids.length > 1 ? await ask(env, PICK_SYSTEM, list.text, spent) : { leads: [], also: [] };
  return planOf(L, picked, list.ids, led, old, day);
}
/** The team's color, from its latest saved game. Without one the chart uses near-black. */
const colorOf = (env: Env, espn: string): Promise<string | null> => teamColor(async (sql, b) => (await env.DB.prepare(sql).bind(...(b ?? [])).all<Row>()).results, espn);
async function write(env: Env, L: League, plan: Plan, day: string, now: Date, spent: Spent): Promise<{ brief: Brief; draft: Draft; notes: string[] }> {
  const f = await factsFor(env, L, plan, day); if (!Object.keys(f.sources).length) throw new Error("no clips for the lead");
  const check = (x: Draft) => [...checkBrief(x, f.refs, L), ...missed(x, plan.lead!.point, plan.trade?.point, f.refs)];
  let d = draftOf(await ask(env, WRITE_SYSTEM, f.text, spent)), bad = check(d);
  if (bad.length) {
    const again = `${f.text}\n\n\n# YOUR LAST DRAFT\n${JSON.stringify(d)}\n\n# FIX THESE, CHANGE NOTHING ELSE\n${bad.map((p) => `- ${p.where}: ${p.why}`).join("\n")}`;
    const d2 = await ask(env, WRITE_SYSTEM, again, spent).then(draftOf).catch(() => null), bad2 = d2 && check(d2), facts = (l: typeof bad) => l.filter((p) => p.fact).length;
    if (d2?.headline && bad2 && facts(bad2) <= facts(bad)) { d = d2; bad = bad2; }
  }
  const t = tidy(d, f.refs, L); if (!t) throw new Error(`headline failed the check: ${bad.filter((p) => p.where === "headline").map((p) => p.why).join("; ")}`);
  const hurt: Line[] = hurtInLead(L, t, f.who.players).flatMap((p) => { const n = injuryNote(p.name, p.hurt!, now); return n ? [{ tag: "Injury", ...n, flag: "", used: [] }] : []; });
  const rows = [...t.rows, ...hurt]; if (!t.rows.length || rows.length < 2) throw new Error("too few reasons passed the check");
  const cited = new Set([...t.used, ...[...t.rows, ...t.also, ...(t.trade ? [t.trade] : [])].flatMap((l) => l.used)]);
  const sources = [...new Map(Object.entries(f.sources).filter(([id]) => cited.has(id)).map(([, s]) => [`${s.show}|${s.date}`, s])).values()];
  const graph = mainGraph(L, t, f.who); if (graph?.strip) graph.strip.color = await colorOf(env, graph.team!);
  return { draft: d, notes: bad.map((p) => `${p.where}: ${p.why}`), brief: { headline: t.headline, call: t.call, rows, graph, also: plan.quiet ? [] : t.also, trade: plan.quiet ? null : t.trade, quietFrom: plan.quiet ? plan.lead!.day : null, sources, asOf: L.asOf } };
}

/** Monday's look back (src/briefweek.ts), or null when the week has too little for it. Without an answer from the model its rows keep the rules' own words. */
export async function lookBack(env: Env, day: string, now: Date, asOf: string, spent: Spent, /** filled with what was asked and answered */ seen?: object): Promise<{ brief: Brief; notes: string[] } | null> {
  const f = await weekFacts(env, day, now).catch(caught("the week's look back")); if (!f || !weekPage(f, [], new Map(), asOf)) return null;
  const asked = await askedOf(env, f), said = asked.length ? await ask(env, WEEK_SYSTEM, promptOf(asked), spent).then(readSaid, (e) => { console.warn("the week's look back has no written lines:", e); return new Map(); }) : new Map();
  if (seen) Object.assign(seen, { asked, said: [...said] });
  return weekPage(f, asked, said, asOf);
}
/** A past week looked back at again, to read what the writer makes of it: `jobs_settings` `brief_week_try` holds the days still to do ("2026-12-21 2026-12-28"), one each five minutes and one call each. The answer goes to `kb_report` key `week:try:DAY`, never to the page. */
async function tryWeek(env: Env, days: string): Promise<void> {
  const [day, ...rest] = days.split(/\s+/).filter(Boolean); await env.DB.prepare("UPDATE jobs_settings SET value = ? WHERE key = 'brief_week_try'").bind(rest.join(" ")).run(); // off the list first, so no day is ever paid for twice
  if (!/^\d{4}-\d\d-\d\d$/.test(day ?? "")) return;
  const spent = new Spent(), seen = {}, got = await lookBack(env, day, new Date(`${day}T11:40:00Z`), day, spent, seen).catch((e) => ({ error: String(e) }));
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(`week:try:${day}`, JSON.stringify({ usd: spent.usd, got, ...seen })).run();
}

/** Cron hook. The stats refresh ends about 5:30 AM ET; the brief is meant to be up by 7. */
export const START = 6 * 60 + 35, STATS_WAIT = 8 * 60 + 30, END = 11 * 60, RETRY_S = 600;
export async function briefTick(env: Env, now = new Date()): Promise<void> {
  const { day, min } = et(now); if (min % 5) return;
  if (min < START || min >= END) { const again = await getSetting(env, "brief_week_try"); return /^\d{4}-/.test(again) ? tryWeek(env, again) : undefined; }
  if ((await getSetting(env, "brief")) !== "on") return;
  await env.DB.prepare(DDL).run(); await env.DB.prepare(OFF_DDL).run(); // one monthly limit covers both briefs
  const t = Math.floor(now.getTime() / 1000), have = await env.DB.prepare("SELECT status, plan, usd FROM briefs WHERE day = ?").bind(day).first<Row>();
  if (have?.status === "ok" || have?.status === "empty") return;
  if (min < STATS_WAIT) { // yesterday's numbers are worth waiting out for a while
    const s = await env.STATS_DB?.prepare("SELECT MAX(source_as_of) a FROM snapshots WHERE source = 'pbpstats' AND dataset = 'team_totals' AND status = 'ok'").first<{ a: string }>(); if ((s?.a ?? "") < day) return;
  }
  // the hold goes on in one statement with the monthly check, so two runs can never both pass it
  const hold = have?.plan ? 2 * WORST_CALL : WORST_DAY, last = await env.DB.prepare("SELECT cutoff FROM briefs WHERE day < ? AND status IN ('ok','empty') AND cutoff IS NOT NULL ORDER BY day DESC LIMIT 1").bind(day).first<{ cutoff: string }>();
  await env.DB.prepare("INSERT OR IGNORE INTO briefs (day, status, at) VALUES (?, 'new', 0)").bind(day).run();
  const got = await env.DB.prepare(`UPDATE briefs SET status = 'running', at = ?1, attempts = attempts + 1, usd = usd + ?2 WHERE day = ?3 AND attempts < 2 AND status IN ('new','failed','running') AND at <= ?1 - ${RETRY_S}
    AND (SELECT COALESCE(SUM(usd),0) FROM briefs WHERE day >= ?4) + (SELECT COALESCE(SUM(usd),0) FROM briefs_off WHERE day >= ?4) + ?2 <= ?5`).bind(t, hold, day, `${day.slice(0, 7)}-01`, BRIEF_CAP_USD).run();
  if (!got.meta.changes) return;
  const spent = new Spent(), save = (sql: string, ...b: unknown[]) => env.DB.prepare(`UPDATE briefs SET usd = MAX(0, usd - ? + ?), ${sql} WHERE day = ?`).bind(hold, spent.usd, ...b, day).run();
  try {
    const L = await leagueOf(env, now), look = isMonday(day) && !have?.plan && (await getSetting(env, "brief_week")) === "on" ? await lookBack(env, day, now, L.asOf, spent) : null;
    if (look) { await save("status = 'ok', brief = ?, error = ?", JSON.stringify(look.brief), look.notes.length ? look.notes.join(" | ").slice(0, 1500) : null); return; } // no plan and no cutoff, so Tuesday chooses from both days
    let plan = have?.plan ? (JSON.parse(have.plan) as Plan) : null;
    if (!plan) {
      const from = Math.min(now.getTime() - DAY_MS, Math.max(now.getTime() - 2 * DAY_MS, Date.parse(last?.cutoff ?? "") || Infinity)); // no gap after a late or missed day
      plan = await choose(env, L, day, new Date(from), now, spent);
      await env.DB.prepare("UPDATE briefs SET plan = ?, cutoff = ? WHERE day = ?").bind(JSON.stringify(plan), now.toISOString(), day).run();
    }
    if (!plan.lead) { await save("status = 'empty', error = NULL"); return; }
    const w = await write(env, L, plan, day, now, spent);
    await save("status = 'ok', brief = ?, draft = ?, error = ?", JSON.stringify(w.brief), JSON.stringify(w.draft), w.notes.length ? w.notes.join(" | ").slice(0, 1500) : null);
    await coverTick(env).catch(caught("daily lion poster")); // the next News tick tries again
  } catch (e) { console.error("daily brief failed:", e); await save("status = 'failed', error = ?", String((e as Error).message ?? e).slice(0, 500)); }
}

/* ---------- pages ---------- */
const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const typo = (s: string) => esc(s).replace(/&#39;/g, "’").replace(/(^|[\s(])&quot;/g, "$1“").replace(/&quot;/g, "”");
const dot = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);
/**
 * The brief's rows, "Side by side" (his pick, Dec 28 2026): a number and what it counts on the left, the point on the right. A row with no number of its own has its tag there.
 * The number shrinks a little when it is long, so it never runs into the point.
 */
const SIDE = 86, big = (n: string) => { const fit = (27 * SIDE) / (textWidth(n, 27, 700) * 1.04); return fit >= 22 ? 22 : 18; }; // the largest of the site's sizes that fits (TEXT_SIZES in src/ui.ts)
type Side = Omit<Line, "used"> & { more?: string };
const sides = (l: Side[]) => l.map((r) => (r.num ? { ...r, ...sideText(r.num, r.unit) } : r)).map((r) => `<div class="sd">${r.num ? `<div class="sk"><b style="font-size:${big(r.num)}px">${typo(r.num)}</b>${typo(r.unit ?? "")}</div>` : `<div class="sk">${typo(nick({ short: r.tag }))}</div>`}<div class="sb"><b>${typo(dot(r.bold))}</b>${r.rest ? ` ${typo(r.rest)}` : ""}${r.flag ? ` <em>${typo(r.flag)}</em>` : ""}${r.more ? `<small>${typo(r.more)}</small>` : ""}</div></div>`).join("");
export const SIDE_CSS = `.sd{display:grid;grid-template-columns:${SIDE}px minmax(0,1fr);gap:14px;padding:16px 0;border-top:1px solid var(--line)}.sk{font-size:14px;line-height:1.25;color:var(--mut);padding-top:3px}.sk b{display:block;line-height:1.05;font-weight:800;letter-spacing:-.045em;color:var(--fg);margin:-3px 0 4px;white-space:nowrap}
.sb{font-size:16px;line-height:1.4;color:var(--body)}.sb b{color:var(--fg);font-weight:700}.sb em{font-style:normal;font-size:14px;font-weight:600;background:var(--pale);color:var(--fg);padding:2px 7px;border-radius:5px;white-space:nowrap}.sb small{display:block;font-size:16px;color:var(--mut);margin-top:4px}`;
/** The day's big story off the court, on a page of its own. It was one of two briefs with an "On the court / Off the court" switch until he said regular people would be "VERY confused" by that (Dec 29 2026). */
export function renderOff(b: OffBrief, day: string): string {
  const also = b.also.map((l) => ({ ...l, flag: "", more: l.court ? `On the court: ${dot(l.court)}` : "" }));
  return `<div class="bh"><b>${longDay(day)}</b><span>1 min read</span></div>
<h1>${typo(b.headline)}</h1>${b.call ? `<p class="bc">${typo(b.call)}</p>` : ""}${sides(b.rows.map((l) => ({ ...l, flag: "" })))}
${also.length ? `<h2>Also happened</h2>${sides(also)}` : ""}
<details class="bd"><summary>Sources</summary><ul>${b.sources.map((s) => `<li>${s.url && /^https:/.test(s.url) ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${typo(s.title)}</a>` : typo(s.title)}<br>${typo(s.show)}, ${shortDay(s.date)}</li>`).join("")}</ul></details>`;
}
/** Its poster, then the reasons, the chart and the smaller ideas. */
export function renderBrief(b: Brief, day: string, note = ""): string {
  if (b.week) return `${renderWeek(b, b.week, note)}<details class="bd"><summary>Sources</summary><p>${b.sources.map((s) => `${typo(s.show)}, ${shortDay(s.date)}`).join(". ")}${b.sources.length ? ". " : ""}Scores and box scores: ESPN, through ${shortDay(b.week.to)}. Shooting luck: our estimate.</p></details></div>`;
  return `${lionPoster(b.cover, longDay(day), typo(b.headline), "/news")}<div class="brief">${note}${called(b)}${sides(b.rows)}
${b.graph ? `<p class="bg">${typo(b.graph.title)}</p><p class="bs">${b.graph.shots ? shotNote(b.graph.sub) : typo(b.graph.sub)}</p>${b.graph.strip ? leagueStrip(b.graph.strip) : b.graph.shots ? shotChart(b.graph.shots) : `<div class="bv">${b.graph.svg}</div>`}` : ""}
${ideas(b).length ? `<h2>${ideas(b).length > 1 ? "Smaller ideas" : "One smaller idea"}</h2>${sides(ideas(b))}` : ""}
<details class="bd"><summary>Sources</summary><p>${b.sources.map((s) => `${typo(s.show)}, ${shortDay(s.date)}`).join(". ")}. Stats: PBPStats. Injuries: ESPN. Stats as of ${shortDay(b.asOf)}.</p></details></div>`;
}
const ideas = (b: Brief): Line[] => [...b.also, ...(b.trade ? [b.trade] : [])];
/** The judgment under the headline, and on a quiet day which day the idea is from. */
const called = (b: Brief) => `${b.call ? `<p class="bc">${typo(b.call)}</p>` : ""}${b.quietFrom ? `<p class="bq">Nothing strong today, so this idea is from ${longDay(b.quietFrom)}.</p>` : ""}`;
const load = async (env: Env, sql: string, ...b: unknown[]) => { try { return (await env.DB.prepare(sql).bind(...b).all<Row>()).results; } catch { return []; } }; // no table until the first run
/** The off-court brief's rows, newest first. None while it is switched off, so its box, switch and page go with one setting. */
const offRows = async (env: Env, day?: string) => ((await getSetting(env, "brief_off")) !== "on" ? [] : load(env, `SELECT day, status, at, stories, brief FROM briefs_off WHERE status IN ('ok','empty')${day ? " AND day = ?" : ""} ORDER BY day DESC LIMIT 14`, ...(day ? [day] : [])));
const others = (rows: Row[], one: string, path: string, day: string | undefined) => { const more = rows.filter((r) => r.day !== one).slice(0, 6); return more.length ? `<h2>${day ? "Other days" : "Earlier"}</h2><div class="be">${more.map((r) => `<a href="${path}${r.day}"><i>${shortDay(r.day)}</i>${typo(JSON.parse(r.brief!).headline)}</a>`).join("")}</div>` : ""; };
async function offPage(env: Env, day: string | undefined, now: Date): Promise<Response> {
  const all = await offRows(env), rows = all.filter((r) => r.status === "ok"), today = readerNow(now), asked = day ? all.find((r) => r.day === day) ?? (await offRows(env, day))[0] : undefined, one = day ? (asked?.status === "ok" ? asked : undefined) : rows[0];
  if (!one) return page("The big story", `${nav("news")}${back("/news/happened", "What happened")}<div class="brief"><h1>${asked ? "No big story that day" : day ? "Nothing for that day" : "No big story yet"}</h1><p class="sub">There is only one when something big happens off the court. <a href="/brief">Read ${DAILY}</a></p>${others(rows, "", "/brief/off/", day)}</div>`, { css: BRIEF_CSS });
  const old = !day && one.day !== today.day ? `<p class="bq">${today.min < 9 * 60 ? "Nothing yet today." : "Nothing big today."} This is the latest one.</p>` : "";
  return page(`The big story, ${longDay(one.day)}`, `${nav("news")}${back("/news/happened", "What happened")}<div class="brief">${old}${renderOff(JSON.parse(one.brief!), one.day)}${others(rows, one.day, "/brief/off/", day)}</div>`, { css: BRIEF_CSS });
}
export async function briefPage(env: Env, day: string | undefined, now = new Date(), off = false): Promise<Response> {
  if (off) return offPage(env, day, now);
  const rows = await load(env, "SELECT day, brief FROM briefs WHERE status = 'ok' ORDER BY day DESC LIMIT 8"), today = readerNow(now);
  const one = day ? rows.find((r) => r.day === day) ?? (await load(env, "SELECT day, brief FROM briefs WHERE status = 'ok' AND day = ?", day))[0] : rows[0];
  if (!one) return emptyPage(DAILY, `${nav("news")}${back("/news", "News")}<h1>${day ? `No ${DAILY.slice(4)} for that day` : `No ${DAILY.slice(4)} yet`}</h1><p class="sub">A new one comes each morning around 7 AM ET.</p>`, 200);
  const old = !day && one.day !== today.day ? `<p class="bq">${today.min < 9 * 60 ? "Today’s isn’t ready yet." : "There is none today."} This is the latest one.</p>` : "", b = JSON.parse(one.brief!) as Brief;
  return page(`${DAILY}, ${longDay(one.day)}`, `${nav("news")}${renderBrief(b, one.day, old)}<div class="brief">${others(rows, one.day, "/brief/", day)}</div>`, { css: BRIEF_CSS + (b.week ? WEEK_CSS : "") + lionCss(b.cover) + STRIP_CSS + SHOT_CSS + TOUCH_CSS, link: `${DAILY}: ${b.headline}`, script: b.graph?.strip || b.graph?.shots ? `${CHART_JS}touchCharts(document)` : undefined });
}
/** The clock for someone reading. Until the hour the next brief is written it is still the evening before (min runs past 1440), so nothing turns at midnight (Daston, Dec 29 2026: "we night owls lol"). */
const readerNow = (now: Date) => { const n = et(now); return n.min < START ? { day: new Date(Date.parse(`${n.day}T12:00:00Z`) - 86400_000).toISOString().slice(0, 10), min: n.min + 1440 } : n; };
/**
 * What News shows of the brief. `lion`: the words and the player for its tile (src/newsfront.ts), which stays first and full size all day and all night, until the next one is written; it opens the whole thing. It shrank to one line at
 * 5 PM for one night, and he said "The brief seems really deprioritized when to me it's a core component I want to read" (Dec 29 2026). `big`: the day's story off the court, when there is one with a page of its own (`id`: the same
 * story's row). `missed`: the two mornings before, one line each, hidden until the page sees that the last visit was before it was written (src/news.ts).
 */
export async function briefNews(env: Env, now = new Date()): Promise<{ lion: Lion | null; missed: string; big: { id: number | null; at: number; href: string; head: string; why: string } | null }> {
  const { day } = readerNow(now), [on, offs, old] = await Promise.all([load(env, "SELECT day, brief FROM briefs WHERE status = 'ok' AND day = ?", day), offRows(env, day), load(env, "SELECT day, at, brief FROM briefs WHERE status = 'ok' AND day < ? AND day >= ? ORDER BY day DESC", day, agoDay(day, 2))]);
  // until today's is written, yesterday's stays, with its own day on it
  const cur = on[0] ?? (old[0]?.day === agoDay(day, 1) ? old[0] : null), weekday = (x: string) => new Date(`${x}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  const missed = old.filter((r) => r !== cur).map((r) => { const x = JSON.parse(r.brief!) as Brief; return x.quietFrom ? "" : `<a class="mb" hidden data-at="${r.at * 1000}" href="/brief/${r.day}"><span>${weekday(r.day)}’s ${DAILY.slice(4)}, which you missed</span><b>${typo(x.headline)}</b></a>`; }).join("");
  const b = cur ? (JSON.parse(cur.brief!) as Brief) : null, off = offs[0]?.status === "ok" ? offs[0] : null, o = off ? (JSON.parse(off.brief!) as OffBrief) : null;
  return {
    lion: b ? { day: cur!.day, head: b.headline, cover: b.cover, ...(cur!.day === day ? {} : { from: weekday(cur!.day) }) } : null, missed,
    big: o ? { id: (JSON.parse(off!.stories ?? "[]") as { id: number }[])[0]?.id ?? null, at: off!.at * 1000, href: `/brief/off/${off!.day}`, head: o.headline.replace(/\.$/, ""), why: o.call } : null,
  };
}
export const MISSED_CSS = `.mb{display:block;text-decoration:none}.mb span{display:block;font-size:14px;color:var(--mut)}.mb b{display:block;font-size:18px;line-height:1.24;letter-spacing:-.015em;margin-top:1px;text-wrap:pretty}`;
/** The saved graphs were drawn in the old brown colors, so their fills are re-colored here instead of redrawn. */
export const BRIEF_CSS = `${SIDE_CSS}.bh{display:flex;justify-content:space-between;color:var(--mut);font-size:16px}.bh b{font-weight:400}.bq{color:var(--mut);margin:0 0 14px}.brief h1{margin:8px 0 9px}.bc{font-size:18px;line-height:1.42;color:var(--body);margin:0 0 20px}
.bg{font-size:22px;font-weight:700;letter-spacing:-.02em;line-height:1.2;margin:30px 0 0}.bs{color:var(--mut);font-size:16px;margin:3px 0 10px}.bv svg{display:block;width:100%;max-width:480px;margin:0 auto}.bv text{font:500 14px Wix,system-ui,sans-serif}.bv .g{fill:#5b6474}.bv .i{fill:#0c1220}.bv .b{font-weight:700}
.bv [fill="#3b2f26"]{fill:#0c1220}.bv [fill="#fbfaf7"]{fill:#fff}.bv [fill="#b9b0a1"]{fill:#aab2bf}.bv [stroke="#6e655c"]{stroke:#5b6474}.bv [stroke="#b9b0a1"]{stroke:#aab2bf}.bv [stroke="#3b2f26"]{stroke:#0c1220}
.bd ul{list-style:none;margin:0;padding:0}.bd li{margin:0 0 14px}.bd li a{display:inline-block;padding:4px 0;color:var(--fg)}
.bd{margin-top:18px;font-size:16px;color:var(--mut)}.bd p{margin:0}
.be a{display:flex;gap:14px;padding:14px 0;border-top:1px solid var(--line);text-decoration:none;line-height:1.35}.be i{flex:none;width:54px;font-style:normal;color:var(--mut);font-size:16px}`;
