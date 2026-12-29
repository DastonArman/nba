import type { Env } from "./ingest";

/** Analyst playbook checker: deterministic rules for how an answer uses stats, derived from how Daston's Analytics Gold
 *  analysts (Ben Taylor, Tom Haberstroh; Kostya Medvedovsky as Expert check) treat numbers.
 *  Source page: https://claude.ai/artifact/Fg3eM1wdoRqbeYUZEqU1fH (playbook P1-P10).
 *  No model calls, $0. LLM judges failed calibration (answer-loop), so every check is a rule a test can pin down.
 *  Numbers inside quotation marks are the analyst's own words and are not graded; only the answer's own stat use is.
 *  Results: table playbook_checks, roll-up in kb_report playbook:latest. */

export const PLAYBOOK_DDL = ["CREATE TABLE IF NOT EXISTS playbook_checks (answer_id INTEGER PRIMARY KEY, at INTEGER NOT NULL, applicable INTEGER NOT NULL, passed INTEGER NOT NULL, detail TEXT)"];
export const PLAYBOOK_BAR = 90;

export type CheckId = "PB_MODEL" | "PB_DATE" | "PB_BLEND" | "PB_ONENUM" | "PB_ONOFF" | "PB_SAMPLE" | "PB_SCORING" | "PB_LUCK" | "PB_DEFENSE" | "PB_PLAYOFF" | "PB_SPREAD" | "PB_LABEL" | "PB_PREDICT";
export interface CheckResult { id: CheckId; pass: boolean; detail?: string }
export interface PlaybookResult { stats: boolean; checks: CheckResult[] }

const ALL_IN_ONE = /\b(?:EPM|estimated plus[- ]minus|DARKO|DPM|LEBRON|RAPTOR|BPM|box plus[- ]minus|RAPM|PIPM|VORP|win shares)\b/gi;
const ALL1 = new RegExp(ALL_IN_ONE.source, "i");
const METRIC = /\b(?:EPM|DARKO|DPM|LEBRON|RAPTOR|BPM|RAPM|PIPM|on[- /]off|plus[- ]minus|\+\/-|net rating|offensive rating|defensive rating|true shooting|TS%?|eFG%?|usage(?: rate)?|per 100|per 75|points per (?:game|possession|100|75)|ppg|3P%|three[- ]point percentage|3-point percentage|FG%|field goal percentage|free throw percentage|FT%|win shares|VORP|from three|from deep|from 3|on (?:open |wide[- ]open )?threes)(?!\w)/i;
const NUM = /[+-]?\d+(?:\.\d+)?%?/;
const SOURCE = /\b(?:Dunks (?:&|and) Threes|DunksAndThrees|DARKO|Thinking Basketball|TB|Backpicks|Basketball[- ]Reference|B-?Ref|NBA\.com|ESPN|PBPStats|pbpstats|Cleaning the Glass|stats data|outside the library|query_stats|nbarapm|NBA RAPM|StatMuse|Basketball Index|Synergy|Second Spectrum|Sportradar|web sources?)\b/i;
const DATE = /\b(?:as of|through|thru|snapshot|updated)\b|\b20\d\d-\d\d-\d\d\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.? \d{1,2}\b/i;
const SAMPLE = /\b(?:\d[\d,]*\s*(?:minutes|min|games|possessions|poss|attempts|shots|tries)|small sample|sample|so far|early|noisy|noise|stabiliz\w*|through \d+|in \d+ games|\d+[- ]for[- ]\d+|\d+ of (?:his |its |their )?\d+)\b/i;
const NOISE = /\b(?:noisy|noise|small sample|sample|muddy|stabiliz\w*|minutes|games|possessions)\b/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Answer text with quoted spans blanked out (curly pairs, then straight pairs), so an analyst's own numbers are not graded. */
export function stripQuotes(answer: string): string {
  let s = answer.replace(/“[^”]*”/g, (m) => " ".repeat(m.length));
  const idx = [...s.matchAll(/"/g)].map((m) => m.index ?? 0);
  for (let i = 0; i + 1 < idx.length; i += 2) { const a = idx[i], b = idx[i + 1]; if (b - a < 1500) s = s.slice(0, a) + " ".repeat(b - a + 1) + s.slice(b + 1); }
  return s;
}
export const sentences = (s: string): string[] => s.split(/(?<=[.!?;])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
/** A sentence uses a stat when it names a metric and carries a number (years like 2026 and dates are not stat numbers). */
export function isStatSentence(s: string): boolean {
  if (!METRIC.test(s)) return false;
  const nums = (s.replace(/\b(?:19|20)\d\d(?:-\d\d)?\b/g, " ").replace(new RegExp(`\\b(?:${MONTHS.join("|")})[a-z]*\\.? \\d{1,2}\\b`, "gi"), " ").match(new RegExp(NUM, "g")) ?? []);
  return nums.length > 0;
}
const near = (ss: string[], i: number, re: RegExp) => re.test(ss[i]) || (i + 1 < ss.length && re.test(ss[i + 1])) || (i > 0 && re.test(ss[i - 1]));

/** Grade one answer. `date` = answer date YYYY-MM-DD (for early-season sample rules); `statSources` = distinct sources query_stats returned, when known. */
export function lintAnswer(answer: string, opts: { date?: string; statSources?: string[]; speakers?: string[]; /** written on the site */ site?: boolean } = {}): PlaybookResult {
  const own = stripQuotes(answer), ss = sentences(own), stat = ss.map(isStatSentence);
  if (!stat.some(Boolean)) return { stats: false, checks: [] };
  const checks: CheckResult[] = [];
  const add = (id: CheckId, pass: boolean, detail?: string) => checks.push(pass ? { id, pass } : { id, pass, detail: detail?.slice(0, 160) });
  const statSs = ss.filter((_, i) => stat[i]);
  const allInOne = [...new Set((own.match(ALL_IN_ONE) ?? []).map((m) => m.toUpperCase().replace(/ESTIMATED PLUS[- ]MINUS/, "EPM").replace(/BOX PLUS[- ]MINUS/, "BPM").replace("DPM", "DARKO")))];

  // P1 model named: BPM and RAPM need whose model; plain "plus-minus" impact numbers need a model name.
  const bpm = statSs.find((s) => /\b(?:BPM|box plus[- ]minus)\b/i.test(s));
  if (bpm) add("PB_MODEL", /\b(?:Thinking Basketball|TB|Backpicks|Basketball[- ]Reference|B-?Ref|DARKO)\b/i.test(own), `BPM without whose model: ${bpm}`);
  const rapm = statSs.find((s) => /\bRAPM\b/i.test(s));
  if (rapm && !bpm) add("PB_MODEL", /\b(?:nbarapm|NBA RAPM|\d-year|multi-year|three-year|five-year|Thinking Basketball|model)\b/i.test(own), `RAPM without model or window: ${rapm}`);
  // P1 date: a stat the answer states itself needs an as-of date somewhere in the answer.
  add("PB_DATE", DATE.test(own), `no as-of date for: ${statSs[0]}`);
  // P1 never blend models.
  const blend = /\b(?:average|averaging|blend(?:ed|ing)?|combin(?:ed|ing)|mean|composite)\b[^.]{0,40}\b(?:EPM|DARKO|LEBRON|RAPTOR|BPM|RAPM)\b[^.]{0,30}\b(?:and|with|\+)\b[^.]{0,20}\b(?:EPM|DARKO|LEBRON|RAPTOR|BPM|RAPM)\b/i.exec(own);
  add("PB_BLEND", !blend, blend?.[0]);
  // P2 one number is context, not the verdict: an answer built on a single all-in-one metric with nothing else fails.
  if (allInOne.length === 1) {
    const other = statSs.some((s) => !new RegExp(`\\b${allInOne[0]}\\b`, "i").test(s)) || /[“"][^”"]{12,}[”"]/.test(answer);
    add("PB_ONENUM", other, `only ${allInOne[0]} and no other stat or quote`);
  }
  // P3 on/off never alone: needs minutes/games or a noise note in the same or next sentence.
  ss.forEach((s, i) => { if (stat[i] && /\b(?:on[- /]off|plus[- ]minus|\+\/-|net rating (?:with|when) \w+ (?:on|plays)|(?:with|when) \w+ (?:on the (?:court|floor)|plays))\b/i.test(s) && !ALL1.test(s)) add("PB_ONOFF", near(ss, i, NOISE), s); });
  // P4 shooting percentages need a sample marker.
  ss.forEach((s, i) => { if (stat[i] && /\b(?:3P%|three[- ]point percentage|3-point percentage|FG%|field goal percentage|from three|from deep|mid-range|free throw percentage|FT%|shooting \d+(?:\.\d+)?%|\d+(?:\.\d+)?% (?:from|on|shooting))/i.test(s)) add("PB_SAMPLE", near(ss, i, SAMPLE), s); });
  // P5 scoring as volume plus relative efficiency: points per game alone fails.
  // (Gemini review: scope to the answer's own evaluation; a PPG figure relayed from an analyst is not forced into per-75.)
  const ppgOwn = statSs.some((s) => /\b(?:points per game|ppg|\d+(?:\.\d+)? points a game)\b/i.test(s) && !/\b(?:said|says|noted|cited|argued)\b/i.test(s));
  if (ppgOwn) add("PB_SCORING", /\b(?:true shooting|TS%?|efficien\w*|per 75|per 100|eFG)\b/i.test(own), "points per game without efficiency");
  // P6 hot shooting gets a luck/regression note.
  const hot = ss.find((s, i) => stat[i] && /\b(?:4[3-9]|[5-9]\d)(?:\.\d+)?%\s*(?:from three|from 3|from deep|on (?:open |wide[- ]open )?threes|3P)/i.test(s));
  if (hot) add("PB_LUCK", /\b(?:luck|lucky|regress\w*|unsustainable|variance|noise|noisy|sample|stabiliz\w*|hot streak|won't last)\b/i.test(own), hot);
  // P7 individual defensive impact numbers carry team context or a muddiness caveat.
  ss.forEach((s, i) => { if (stat[i] && /\b(?:defensive (?:EPM|DARKO|DPM|RAPM|BPM|plus[- ]minus|rating (?:with|when))|D-?EPM|D-?RAPM|DBPM)\b/i.test(s)) add("PB_DEFENSE", /\b(?:team(?:'s)? defen\w*|scheme|teammates|context|muddy|noisy|noise|sample)\b/i.test(own), s); });
  // P8 playoff splits are labeled small-sample and anchored to the regular season.
  ss.forEach((s, i) => { if (stat[i] && /\b(?:playoffs?|postseason)\b/i.test(s)) add("PB_PLAYOFF", near(ss, i, SAMPLE) || /\bregular season\b/i.test(own), s); });
  // P9 show the spread when the stats tool returned several sources.
  if (opts.statSources && new Set(opts.statSources).size >= 2 && allInOne.length) add("PB_SPREAD", allInOne.length >= 2, `query_stats returned ${opts.statSources.join(", ")} but the answer shows ${allInOne.join(", ")}`);
  // P11 predictive vs descriptive (Gemini review): DARKO and predictive EPM estimate true talent going forward; they are not a season-award verdict.
  const pred = statSs.find((x) => /\b(?:DARKO|DPM|predictive EPM)\b/i.test(x) && /\b(?:MVP|best season|season so far|deserves? (?:the )?award|all-NBA|won the year)\b/i.test(x));
  if (pred) add("PB_PREDICT", false, `predictive metric used as a season verdict: ${pred}`);
  // On the site a number's source is one tap away and never in the text (Daston: no source pills), so this rule is only for answers in the Claude app.
  // P10 the answer's own stats carry a source label: a stats source, or (for a number relayed from the library) the analyst who said it.
  const names = [...new Set((opts.speakers ?? []).flatMap((n) => [n, n.split(" ").slice(-1)[0]]).filter((n) => n.length >= 4))];
  const attributed = (x: string) => /\b(?:said|says|noted|cited|argued)\b/i.test(x) || /\bper [A-Z]/.test(x) || names.some((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(x));
  const unlabeled = statSs.find((x) => !attributed(x));
  if (!opts.site) add("PB_LABEL", SOURCE.test(own) || !unlabeled, `no stats source named for: ${unlabeled}`);
  return { stats: true, checks };
}

/** Score unchecked logged answers. Nightly, $0. */
export async function playbookCheck(env: Env, max = 100): Promise<{ checked: number }> {
  for (const d of PLAYBOOK_DDL) await env.DB.prepare(d).run();
  const rows = (await env.DB.prepare("SELECT a.id, a.at, a.answer, EXISTS (SELECT 1 FROM chat_runs r WHERE r.usage_answer_id = a.id) site FROM usage_answers a WHERE NOT EXISTS (SELECT 1 FROM playbook_checks c WHERE c.answer_id = a.id) ORDER BY a.id LIMIT ?").bind(max).all<{ id: number; at: number; answer: string; site: number }>()).results;
  const speakers = rows.length ? (await env.DB.prepare("SELECT DISTINCT speaker FROM segments WHERE speaker IS NOT NULL AND speaker NOT LIKE 'Guest %' LIMIT 400").all<{ speaker: string }>()).results.map((x) => x.speaker) : [];
  for (const r of rows) {
    const res = lintAnswer(String(r.answer), { date: new Date(r.at * 1000).toISOString().slice(0, 10), speakers, site: !!r.site });
    await env.DB.prepare("INSERT OR REPLACE INTO playbook_checks (answer_id, at, applicable, passed, detail) VALUES (?,?,?,?,?)").bind(r.id, Math.floor(Date.now() / 1000), res.checks.length, res.checks.filter((c) => c.pass).length, JSON.stringify(res).slice(0, 4000)).run();
  }
  return { checked: rows.length };
}

/** Roll-up written to kb_report playbook:latest. */
export async function playbookSummary(env: Env, since: number): Promise<Record<string, unknown>> {
  for (const d of PLAYBOOK_DDL) await env.DB.prepare(d).run();
  const rows = (await env.DB.prepare("SELECT answer_id, applicable, passed, detail FROM playbook_checks WHERE at >= ? ORDER BY answer_id DESC LIMIT 500").bind(since).all<any>()).results;
  const by: Record<string, { n: number; pass: number }> = {}; const fails: any[] = []; let statAnswers = 0, n = 0, pass = 0;
  for (const r of rows) {
    if (!r.applicable) continue; statAnswers++; n += r.applicable; pass += r.passed;
    let d: PlaybookResult; try { d = JSON.parse(r.detail); } catch { continue; }
    for (const c of d.checks) { (by[c.id] ??= { n: 0, pass: 0 }).n++; if (c.pass) by[c.id].pass++; else if (fails.length < 10) fails.push({ answer_id: r.answer_id, id: c.id, detail: c.detail }); }
  }
  return { answers_scored: rows.length, stat_answers: statAnswers, checks: n, pass_rate: n ? Math.round((100 * pass) / n) : null, bar: PLAYBOOK_BAR, by_rule: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, `${v.pass}/${v.n}`])), failing: fails };
}

/** Nightly after the quote checker: score new answers, then refresh the 7-day roll-up. */
export async function playbookTick(env: Env): Promise<void> {
  const now = new Date(); if (now.getUTCHours() < 7) return;
  const day = now.toISOString().slice(0, 10);
  const cur = await env.DB.prepare("SELECT value FROM kb_report WHERE key='playbook:last'").first<{ value: string }>().catch(() => null);
  if (cur?.value === day) return;
  await playbookCheck(env);
  const sum = await playbookSummary(env, Math.floor(Date.now() / 1000) - 7 * 86400);
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('playbook:latest', ?)").bind(JSON.stringify({ at: now.toISOString(), ...sum })).run();
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('playbook:last', ?)").bind(day).run();
}
