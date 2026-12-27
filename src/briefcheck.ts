/**
 * Code's half of the daily brief. The model writes sentences; this file checks every number and rank in them against what each line cites, writes the injury line,
 * and draws the graph from the stats database. Each rule here is a mistake the trial made (Dec 18 to 24 2026) or one it nearly made.
 */
import { esc } from "./ui";
import { windowOf } from "./answernow";
import { AREAS, areaOf, lastName, METRICS, namesSomeone, newHere, plainName, resolve, shots, type Hurt, type League, type Metric, type Player, type Team } from "./briefdata";

export interface Line { tag: string; bold: string; rest: string; flag: string; used: string[] }
export interface Draft { headline: string; call: string; used: string[]; rows: Line[]; graph: { id: string; title: string } | null; also: Line[]; trade: Line | null }
/** Something the writer was given. ranks: a team's stat line. sec: which story it belongs to. earlier: the day it was said, for a clip older than the news. */
export interface Ref { text: string; ranks?: Partial<Record<Metric, number>>; sec?: number; earlier?: string }
/** fact: the line may not run. Otherwise it is only worth a second try. */
export interface Problem { where: string; why: string; fact: boolean }

/* ---------- numbers ---------- */
const ORD = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const ORD_RE = new RegExp(`\\b(${ORD.slice(2).join("|")}|\\d+(?:st|nd|rd|th))\\b(?![- ](?:year|chance|round|half|unit|quarter|string|straight|option|season|game|time|overtime|apron))`, "gi");
const ordOf = (w: string) => (/^\d/.test(w) ? parseInt(w) : ORD.indexOf(w.toLowerCase()));
const digits = (s: string) => [...s.matchAll(/(?<![\w.])[-+−]?(\d+(?:\.\d+)?)/g)].map((m) => ({ n: +m[1], d: (m[1].split(".")[1] ?? "").length }));
/** Speech gives numbers as words as often as digits. */
const spoken = (s: string) => [...digits(s).map((x) => x.n), ...(s.toLowerCase().match(/[a-z]+/g) ?? []).flatMap((w) => { const o = ORD.indexOf(w), n = NUM.indexOf(w); return o > 0 ? [o] : n > 0 ? [n] : []; })];
/** Only numbers spoken as a place: "they won by 6" does not back up "sixth". */
const ranksSaid = (s: string) => [...s.matchAll(new RegExp(`\\b(${ORD.slice(1).join("|")}|\\d+(?:st|nd|rd|th))\\b|(?:\\bno\\.|\\bnumber|\\branked|#) ?(\\d+|${NUM.slice(1).join("|")})\\b`, "gi"))].map((m) => (m[1] ? ordOf(m[1]) : /^\d/.test(m[2]) ? +m[2] : NUM.indexOf(m[2].toLowerCase())));
const ALWAYS = [100, 30, 82]; // per 100, of 30 teams, a full season
const near = (n: number, d: number, src: number) => Math.abs(Math.abs(src) - n) <= 0.5 * 10 ** -d + 1e-9;
/** Which end of the floor a rank is about, when the words right around it say so. "27th in offensive rebounding" is about neither. */
function endOf(line: string, from: number, to: number): "off" | "def" | null {
  const END = "(offensively|defensively|offense|defense|(?:offensive|defensive)(?= (?:rating|efficiency|rank)))\\b";
  const m = line.slice(to).match(new RegExp(`^[- ]*(?:best |worst |ranked |in the (?:league|NBA) )?(?:in |on )?(?:the )?${END}`, "i")) ?? line.slice(0, from).match(new RegExp(`${END}\\W+(?:ranks?|is|sits|now ranks|is now)\\W+(?:the )?$`, "i"));
  return m ? (m[1].toLowerCase().startsWith("off") ? "off" : "def") : null;
}
/** What the reasons talk about, most specific first. */
const TOPICS: [RegExp, Metric][] = [[/opponents?['’]?s? (?:three|3)|opponents (?:keep )?(?:miss|hit|mak)/i, "opp3"], [/protect\w* the rim|rim protection|guards? the rim/i, "opprim"], [/forc\w+ (?:more |many )?turnovers|turnovers forced|steals/i, "otov"], [/turnover/i, "tov"], [/offensive (?:rebound|glass|board)|second.chance/i, "orb"], [/(?:defensive )?rebound|defensive glass/i, "drb"], [/margin|outscor/i, "net"], [/from three|three-point (?:shooting|percentage)/i, "threepct"], [/\bthrees\b/i, "threerate"], [/at the rim|\bpaint\b/i, "rimrate"], [/\bdefens\w*\b(?! (?:rebound|glass|board))|points allowed/i, "def"], [/\boffens\w*\b(?! (?:rebound|glass|board|turnover))|\bscor|points scored/i, "off"]];
/** The first stat a phrase is about. Two that start at the same word go to the more specific one. */
function topicAt(s: string): Metric | null {
  let best: { at: number; m: Metric } | null = null;
  for (const [re, m] of TOPICS) { const at = s.search(re); if (at >= 0 && (!best || at < best.at)) best = { at, m }; }
  return best?.m ?? null;
}
const PAST_GAME = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\bruled out\b|\btonight\b|\blast night\b/i;
const RECORD = /\b\d{1,2}[-–]\d{1,2}\b(?![- ]?(?:day|week|month|minute|point|game|year|second|percent|%|foot))/;
const FLASHES = /\bin (?:\w+ )?flashes\b|\bflashes of\b|\bonly flashes\b|\bnot consistently\b/i, HEDGED = /flash|not (?:consistent|always)|at times|sometimes|occasional|now and then|stretches/i;

export function lineProblems(text: string, used: string[], refs: Record<string, Ref>): string[] {
  const out: string[] = [], src = used.map((u) => refs[u]).filter(Boolean); if (!src.length) return ["cites nothing it was given"];
  if (PAST_GAME.test(text)) out.push("names a game or an injury ruling that is already old");
  if (RECORD.test(text)) out.push("gives a win-loss record or a range that may be out of date");
  const ranked = src.filter((r) => r.ranks), clips = src.filter((r) => !r.ranks), said = clips.flatMap((r) => spoken(r.text)), saidRanks = clips.flatMap((r) => ranksSaid(r.text)), ranks = ranked.flatMap((r) => [...r.text.matchAll(/\((\d+) of 30/g)].map((m) => +m[1]));
  const partial = /\b(?:last|past|since|over the|this month)\b/i.test(text);
  for (const m of text.matchAll(ORD_RE)) {
    const n = ordOf(m[1]), end = endOf(text, m.index!, m.index! + m[0].length), low = /^[- ](?:worst|lowest|fewest|last)/i.test(text.slice(m.index! + m[0].length));
    const teams = end && !partial ? (ranked.length ? ranked : Object.values(refs).filter((r) => r.ranks && src.some((s) => s.sec === r.sec))) : [];
    const fits = (r: number | undefined) => r === n || (low && r === 31 - n);
    const what = end ? null : topicAt(text.slice(m.index! + m[0].length).split(/[.;]|, | but | and /)[0]), bound = what && !partial ? ranked.filter((r) => r.ranks![what] !== undefined) : [];
    if (teams.length ? !teams.some((r) => fits(r.ranks![end!])) : !((bound.length ? bound.some((r) => fits(r.ranks![what!])) : ranks.some(fits)) || saidRanks.includes(n))) out.push(`"${m[0]}" is not the rank in ${used.join(", ")}${end ? ` for ${end === "off" ? "offense" : "defense"}` : ""}`);
  }
  const stat = src.flatMap((r) => digits(r.text).map((x) => x.n)), have = [...ALWAYS, ...stat, ...said, ...said.filter((x) => x > 0 && x < 1).map((x) => x * 100)];
  if (/midrange/i.test(text)) for (const r of src) for (const m of r.text.matchAll(/short midrange ([\d.]+)%[^,]*, long midrange ([\d.]+)%/g)) have.push(+m[1] + +m[2]);
  const rest = text.replace(ORD_RE, " ").replace(/\b20\d\d(?:-\d\d)?\b/g, " ").replace(/\b3-point/gi, " ").replace(/76ers/gi, " ");
  for (const x of digits(rest)) if (!have.some((s) => near(x.n, x.d, s))) out.push(`${x.n} is not in ${used.join(", ")}`);
  return out;
}

const DATED = /\b(?:jan|feb|mar|apr|oct|nov|dec)(?:[a-z]*)\b|\bas of\b|\bearlier\b|\blast (?:season|year|week|month)\b/i;
/** A number that only an older clip gives reads as today's unless the line dates it. */
function undated(text: string, used: string[], refs: Record<string, Ref>): string[] {
  const src = used.map((u) => refs[u]).filter(Boolean), nums = (l: Ref[]) => l.flatMap((r) => spoken(r.text)), now = [...ALWAYS, ...nums(src.filter((r) => !r.earlier))], old = nums(src.filter((r) => r.earlier));
  return DATED.test(text) ? [] : digits(text).filter((x) => old.some((s) => near(x.n, x.d, s)) && !now.some((s) => near(x.n, x.d, s))).map((x) => `${x.n} comes from an older clip; give its date`);
}

const HYPE = /\b(?:amazing|insane|unreal|elite|game.?changer|dominant|incredible|special)\b/i, SAID = /\b(?:says?|said|argues?|according to|believes)\b/i;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const textOf = (l: Line) => `${l.bold} ${l.rest}`.trim();
const topUsed = (d: Draft) => [...new Set([...d.used, ...d.rows.flatMap((r) => r.used)])];
export function checkBrief(d: Draft, refs: Record<string, Ref>, L: League): Problem[] {
  const out: Problem[] = [], add = (where: string, l: string[], fact = true) => l.forEach((why) => out.push({ where, why, fact }));
  add("headline", lineProblems(d.headline, topUsed(d), refs));
  if (d.call) add("call", lineProblems(d.call, topUsed(d), refs));
  add("headline", undated(d.headline, topUsed(d), refs), false); if (d.call) add("call", undated(d.call, topUsed(d), refs));
  if (!namesSomeone(L, d.headline)) add("headline", ["does not say which team or player"], false);
  if (words(d.headline) > 18) add("headline", ["is too long"], false);
  if (HYPE.test(d.headline)) add("headline", ["uses hype instead of the finding"], false);
  const line = (where: string, l: Line) => {
    add(where, [...lineProblems(textOf(l), l.used, refs), ...undated(textOf(l), l.used, refs)]);
    // the same clip often backs a second row that needs no hedge, so this asks for another try and never drops a line
    if (l.used.some((u) => refs[u] && !refs[u].ranks && FLASHES.test(refs[u].text)) && !HEDGED.test(textOf(l))) add(where, ["a clip it cites says something comes only in flashes; if this line is about that, say so"], false);
    if (SAID.test(textOf(l))) add(where, ["reports who said it instead of stating it"], false);
  };
  d.rows.forEach((r, i) => line(`rows ${i + 1}`, r)); d.also.forEach((r, i) => line(`also ${i + 1}`, r)); if (d.trade) line("trade", d.trade);
  return out;
}
/** What the lines leave out of the points they were chosen for. Dec 26 2026: a lead on lost lift never said a quarter of his paint shots were being blocked. Only ever asks for a second try. */
export function missed(d: Draft, lead: string, trade: string | undefined, refs: Record<string, Ref>): Problem[] {
  const said = Object.values(refs).filter((r) => r.sec === 0 && !r.ranks && !r.earlier).flatMap((r) => spoken(r.text)), have = digits([d.headline, ...d.rows.map(textOf)].join(" "));
  const key = digits(lead).filter((x) => said.some((s) => near(x.n, x.d, s))), out: Problem[] = [];
  if (key.length && !key.some((k) => have.some((h) => h.n === k.n))) out.push({ where: "rows", why: `leave out the evidence the lead rests on (${key.map((k) => k.n).join(", ")} in the clips); give the most telling one in a row and cite its clip`, fact: false });
  if (d.trade && trade && /unknown|unclear|undecided|not (?:yet )?known/i.test(trade) && !/\b(?:could(?! have)|may|might|unknown|unclear|depends?|if|not known|undecided)\b/i.test(textOf(d.trade))) out.push({ where: "trade", why: "states terms as settled that are not known yet; say so", fact: false });
  return out;
}
const CONTRACT = /\b(?:extension|contract|re-?sign\w*|signing|(?:player|team) option|free agen\w+)\b/i, TRADED = /\b(?:trad(?:e|es|ed|ing)|swap\w*|acquir\w+|mov(?:e|ing)|picks?)\b/i;
/** What may run: lines that fail the fact check are left out. Null when the headline itself fails, because then there is no brief. */
export function tidy(d: Draft, refs: Record<string, Ref>, L: League): Draft | null {
  const bad = new Set(checkBrief(d, refs, L).filter((p) => p.fact).map((p) => p.where)); if (bad.has("headline")) return null;
  const done = /\bdone\b|complete|signed/i.test(d.trade?.flag ?? ""), money = d.trade ? textOf(d.trade) : "", contract = CONTRACT.test(money) && !TRADED.test(money);
  return { ...d, call: bad.has("call") ? "" : d.call, rows: d.rows.filter((_, i) => !bad.has(`rows ${i + 1}`)).slice(0, 4), also: d.also.filter((_, i) => !bad.has(`also ${i + 1}`)).slice(0, 3),
    trade: d.trade && !bad.has("trade") ? { ...d.trade, tag: contract ? "Contract" : done ? "Trade" : "Trade idea", flag: done ? "done" : "just talk" } : null };
}

/* ---------- injuries ---------- */
const PART = /\b((?:left |right )?(?:lower |upper )?(?:ankle|knee|foot|heel|toe|calf|hamstring|quad|groin|hip|back|oblique|rib|shoulder|elbow|wrist|hand|finger|thumb|neck|head|eye|leg|achilles|concussion|illness))\b/i;
const day = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
/** Status, body part and the report's date. Never the game it was about, which has usually been played by the time anyone reads this. */
export function injuryNote(name: string, h: Hurt, now: Date): { bold: string; rest: string } | null {
  const c = h.comment ?? "", at = Date.parse(h.reported ?? "");
  if (/isn't listed|is not listed|not on the injury report|off the injury report|will play|trade pending|\(rest\)|been cleared|is available|is probable/i.test(c)) return null;
  const how = /^out$/i.test(h.status) ? "is listed as out" : /day.to.day/i.test(h.status) ? "is day to day" : `is listed as ${h.status.toLowerCase()}`;
  const part = c.match(/\(([a-z ]{3,40})\)/i)?.[1] ?? c.match(PART)?.[1] ?? "", when = Number.isFinite(at) ? ` from ${day(at)}` : "";
  const src = `per ESPN's report${when}.`, w = /re-?evaluated/i.test(c) && Number.isFinite(at) ? windowOf(c, at, now) : null, dates = w?.match(/that is (?:about )?([^,]+)/)?.[1];
  return { bold: `${name} ${how}`, rest: (part ? `${part[0].toUpperCase()}${part.slice(1)}, ${src}` : `${src[0].toUpperCase()}${src.slice(1)}`) + (dates ? (w!.includes("has passed") ? ` He was due to be checked again around ${dates}, with no newer report.` : ` Due to be checked again around ${dates}.`) : "") };
}

/* ---------- graph ---------- */
export interface Graph { title: string; sub: string; svg: string }
export interface LeadWho { teams: Team[]; players: Player[]; main?: "player" | "team" }
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
const say = (t: Team) => (/^(?:LA|Los Angeles)$/.test(t.city) ? t.nick : t.city);
function strip(L: League, m: Metric, t: Team): string {
  const xs = L.teams.map((x) => x.v[m]), lo = Math.min(...xs), hi = Math.max(...xs), X = (a: number) => 22 + ((a - lo) / (hi - lo || 1)) * 276, av = L.avg[m], u = METRICS[m].pct ? "%" : "", px = X(t.v[m]), an = px < 60 ? "start" : px > 260 ? "end" : "middle";
  const dots = [...L.teams].sort((a, b) => +(a.id === t.id) - +(b.id === t.id)).map((x) => `<circle cx="${X(x.v[m]).toFixed(1)}" cy="50" r="${x.id === t.id ? 6.5 : 4.5}" fill="${x.id === t.id ? "#3b2f26" : "#b9b0a1"}"${x.id === t.id ? "" : ' fill-opacity=".75"'}/>`).join("");
  return `<svg viewBox="0 0 320 92" role="img" aria-label="${esc(`${METRICS[m].sub}: ${t.name} ${t.v[m].toFixed(1)}${u}, ${nth(t.rank[m])} of 30`)}"><line x1="14" x2="306" y1="50" y2="50" stroke="#b9b0a1"/><line x1="${X(av).toFixed(1)}" x2="${X(av).toFixed(1)}" y1="34" y2="64" stroke="#6e655c" stroke-dasharray="3 2"/><text x="${X(av).toFixed(1)}" y="80" text-anchor="middle" class="g">average ${Math.round(av) || 0}${u}</text>${dots}<text x="${(px + (an === "start" ? -8 : an === "end" ? 8 : 0)).toFixed(1)}" y="28" text-anchor="${an}" class="i b">${esc(t.nick)} ${m === "net" && t.v[m] > 0 ? "+" : ""}${t.v[m].toFixed(1)}${u}</text></svg>`;
}
/** Where his shots come from, or how many go in, this season against last. */
function dumbbell(p: Player, makes: boolean): string {
  const rows = AREAS.map(([name, , k]) => { const c = areaOf(p.cur!, k), l = areaOf(p.last!, k), r = (a: { m: number; a: number }, n: number) => (makes ? (a.a >= 15 ? (100 * a.m) / a.a : null) : (100 * a.a) / n); return { name, t: r(c, shots(p.cur)), l: r(l, shots(p.last)) }; }).flatMap((r) => (r.t === null || r.l === null ? [] : [{ name: r.name, t: r.t, l: r.l }]));
  const all = rows.flatMap((r) => [r.t, r.l]), lo = makes ? Math.min(...all) - 4 : 0, hi = Math.max(...all) + 2, X = (v: number) => 140 + ((v - lo) / (hi - lo)) * 138;
  return `<svg viewBox="0 0 320 ${34 + rows.length * 30}" role="img" aria-label="${esc(rows.map((r) => `${r.name}: ${Math.round(r.t)}% this season, ${Math.round(r.l)}% last season`).join("; "))}"><circle cx="146" cy="13" r="5" fill="#3b2f26"/><text x="156" y="17" class="i b">this season</text><circle cx="236" cy="13" r="4.5" fill="#fbfaf7" stroke="#6e655c" stroke-width="1.5"/><text x="246" y="17" class="g">last season</text>${rows.map((r, i) => {
    const y = 44 + i * 30, left = r.t <= r.l, a = X(r.t), b = X(r.l);
    return `<text x="8" y="${y + 4}" class="i">${r.name}</text><line x1="${Math.min(a, b).toFixed(1)}" x2="${Math.max(a, b).toFixed(1)}" y1="${y}" y2="${y}" stroke="#b9b0a1" stroke-width="3"/><circle cx="${b.toFixed(1)}" cy="${y}" r="5" fill="#fbfaf7" stroke="#6e655c" stroke-width="1.5"/><circle cx="${a.toFixed(1)}" cy="${y}" r="5.5" fill="#3b2f26"/><text x="${(a + (left ? -10 : 10)).toFixed(1)}" y="${y + 4}" text-anchor="${left ? "end" : "start"}" class="i b">${Math.round(r.t)}%</text><text x="${(b + (left ? 10 : -10)).toFixed(1)}" y="${y + 4}" text-anchor="${left ? "start" : "end"}" class="g">${Math.round(r.l)}%</text>`;
  }).join("")}</svg>`;
}
/** Four games of shots say nothing about where a player shoots from. */
export const canShoot = (p: Player) => shots(p.cur) >= 150 && shots(p.last) >= 200;
export function mainGraph(L: League, d: Draft, who: LeadWho): Graph | null {
  const make = (kind: string, id: number, title: string): Graph | null => {
    if (kind === "mix" || kind === "makes") {
      const p = who.players.find((x) => x.id === id); if (!p || !canShoot(p)) return null;
      const svg = dumbbell(p, kind === "makes"), have = digits(svg.match(/aria-label="([^"]+)"/)![1]).map((x) => x.n), fine = title && words(title) <= 14 && digits(title).every((x) => have.includes(Math.round(x.n)));
      return { title: fine ? title : kind === "mix" ? `Where ${p.name} shoots from` : `How often ${p.name} scores, by area`, sub: kind === "mix" ? "Share of his shots from each area." : "Share of his shots that go in, by area.", svg };
    }
    const m = kind as Metric, t = who.teams.find((x) => x.id === id); if (!t || !METRICS[m] || (who.main === "player" && newHere(who.players[0], t))) return null;
    const rankOk = [...title.matchAll(ORD_RE)].every((o) => { const n = ordOf(o[1]); return n === t.rank[m] || (/^[- ](?:worst|lowest|fewest)/i.test(title.slice(o.index! + o[0].length)) && n === 31 - t.rank[m]); });
    const numOk = digits(title.replace(ORD_RE, " ").replace(/76ers/gi, " ")).every((x) => [...ALWAYS, t.v[m], L.avg[m]].some((s) => near(x.n, x.d, s)));
    return { title: title && rankOk && numOk && words(title) <= 14 ? title : `${say(t)}: ${nth(t.rank[m])} of 30`, sub: `${METRICS[m].sub}, all 30 teams.${METRICS[m].low ? " Lower is better." : ""}`, svg: strip(L, m, t) };
  };
  const [kind, id] = (d.graph?.id ?? "").split(":"), asked = kind ? make(kind, Number(id), d.graph!.title ?? "") : null; if (asked) return asked;
  const said = [d.headline, ...d.rows.map(textOf)];
  if (who.main === "player") { const p = who.players[0], t = said.join(" "); return !p ? null : /shot mix|midrange|more threes|fewer threes|shots? (?:come|diet|selection)/i.test(t) ? make("mix", p.id, "") : /percent|\bmak(?:es|ing)\b|miss|shooting/i.test(t) ? make("makes", p.id, "") : null; }
  if (who.teams[0]) for (const s of [d.headline, ...d.rows.slice(0, 2).map((r) => r.bold)]) { const m = topicAt(s); if (m) return make(m, who.teams[0].id, ""); }
  return null;
}
/** Players the lead names who are hurt right now, for the line code adds. mine: the lead's own players, who are often called by last name only. */
export function hurtInLead(L: League, d: Draft, mine: Player[] = []): Player[] {
  const t = [d.headline, ...d.rows.map((r) => r.bold)].join(" . "), flat = ` ${plainName(t).replace(/'s?(?= |$)/g, "")} `;
  return [...new Set([...resolve(L, t).players, ...mine.filter((p) => flat.includes(` ${lastName(p.name)} `))])].filter((p) => p.hurt).slice(0, 2);
}
