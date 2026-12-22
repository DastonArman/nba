/**
 * Groups the research by subject instead of by date and speaker. A dated list of who said what made the writer hand in a book report;
 * Daston wants the analysis itself (Dec 22 2026). Word rules, no model call: rough on purpose, and the note tells the writer so.
 */
import type { AnswerPack, Passage } from "./answerpack";

const THEMES: [string, RegExp][] = [
  ["How they defend", /\b(defen[sc]\w*|rim protect\w*|switch\w*|drop coverage|on.ball|help side|blow.?bys?|points allowed|steals?|blocks?|screen navigation|guarding|stops)\b/gi],
  ["Offense and shot creation", /\b(offen[sc]\w*|pick.and.roll|isolation|iso|playmak\w*|passing|assists?|turnovers?|spacing|creat\w+|drives?|driving|half.?court|transition|ball.?handl\w*|usage)\b/gi],
  ["Shooting and luck", /\b(three.point\w*|threes?|3s|shooting|shooters?|percent\w*|true shooting|luck\w*|unsustainable|sustainable|regress\w*|small sample|catch.and.shoot|free throws?|wide open)\b/gi],
  ["Lineups, roles and fit", /\b(lineups?|starting (?:five|lineup|group)|starters?|starting|bench|rotation\w*|minutes|fit|role|two.big|small.ball|depth|closing)\b/gi],
  ["Health and availability", /\b(injur\w*|hurt|out for|healthy|health|surgery|ankle|knee|hamstring|achilles|return\w*|missed|sprain\w*|torn|tore|rehab|back spasms|soreness|season.ending)\b/gi],
  ["Effort, chemistry and leadership", /\b(effort|chemistry|locker room|leader\w*|teammates|frustrat\w*|attitude|friction|body language|toughness|physical\w*|identity|culture|aloof\w*|trust)\b/gi],
  ["Coaching and tactics", /\b(coach\w*|scheme\w*|adjust\w*|game.?plan|tactic\w*|timeout|play.?call\w*|zone|system)\b/gi],
  ["Trades, contracts and roster moves", /\b(trad\w+|contract\w*|extension|apron|cap|tax|picks?|front office|deadline|free agen\w*|sign(?:ed|ing)|waive\w*|suitors?|asset\w*)\b/gi],
  ["Results, standings and outlook", /\b(record|seed|standings|win total|contend\w*|contention|championship|title|playoffs?|play.in|finals|losing streak|win streak|lost|wins?|won|ceiling|schedule|net rating|favorites?)\b/gi],
];
const OTHER = "Everything else";

/** The subject a passage talks about most: how often its words come up, and how many different ones. */
export function themeOf(p: Pick<Passage, "text" | "gist">): string {
  const s = `${p.gist ?? ""} ${p.text}`; let best = OTHER, top = 1.2;
  for (const [name, re] of THEMES) {
    const hits = s.match(re) ?? [], score = Math.sqrt(hits.length) * (1 + 0.3 * new Set(hits.map((h) => h.toLowerCase())).size);
    if (score > top) { top = score; best = name; }
  }
  return best;
}

export const GROUPED = "How the evidence is grouped";
/** Reorders the passages by subject, newest first inside each, and adds a note with the ranges. A ranking is about the players and a "did he say" is about the person, so those keep date order. */
export function byTheme(pack: AnswerPack): AnswerPack {
  if (pack.plan.kind === "rank" || pack.plan.kind === "didhe" || pack.plan.kind === "injury" || !pack.passages.length) return pack;
  const groups = new Map<string, Passage[]>([...THEMES.map(([n]) => n), OTHER].map((n) => [n, []]));
  for (const p of pack.passages) groups.get(themeOf(p))!.push(p);
  const passages: Passage[] = [], lines: string[] = [];
  for (const [name, ps] of groups) {
    if (!ps.length) continue;
    lines.push(`${name}: [${passages.length + 1}] to [${passages.length + ps.length}]`);
    passages.push(...ps.sort((a, b) => b.date.localeCompare(a.date) || a.item - b.item || a.idx - b.idx));
  }
  const text = `The passages above are grouped by subject, newest first inside each group:\n${lines.join("\n")}\nThe grouping is rough: a passage can bear on more than one point, so look across groups. Build each point from everything that bears on it, joined with the stats below.`;
  return { ...pack, passages, notes: [{ title: GROUPED, text }, ...pack.notes] };
}
