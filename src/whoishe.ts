/**
 * Who a player is, for someone who has never heard of him: the words on top of his page (Daston, Dec 31 2026: "Player names should go to their player page so someone can understand who the player is").
 * His picks the same night: one sentence on the poster, then "3. Both, two sentences" (what he does on the court, then why people talk about him), "1. Right under his name" (the injury in a white label),
 * "1. Last season for now" (a man who has barely played), "2. A line, and averages since the trade". Rules, never a model, from what other rows of CLAUDE.md own: his percentiles (`season_marks`), the award
 * favorites (`readAwards`), All-Star and All-NBA teams (`HONORS`), how big a star he is (`todaysStars`), when he is back (`backOn`).
 * The first sentence prefers what the lines under his places don't say already (`told`), a star is called one before anything else, and shooting is judged only when two seasons agree, as in src/insights.ts.
 */
import { nextCheck } from "./newshurt";
import { readAwards } from "./awards";
import { textWidth } from "./charts";
import type { Env } from "./ingest";
import { caught } from "./log";
import { teamNick } from "./rows";
import { HONORS, todaysStars } from "./stars";
import type { MarkKey, SeasonMarks } from "../stats/src/seasonmarks";

export interface Known {
  /** ESPN's G, F or C */ pos: string | null; height: string | null; city: string | null; state: string | null; country: string | null;
  /** the award races he is in, `first` = the favorite */ races: { key: string; now: number; first: boolean }[];
  /** years he was an All-Star or on an All-NBA team, since 2023 */ allstar: number[]; allnba: number[]; /** `Star.power`, 0 when he isn't on a list */ power: number;
  /** his teams by season, oldest first */ clubs: { y: string; nick: string; abbr: string }[];
}
export interface Facts { known: Known; /** the season the page shows: this one, or last while he has barely played */ m: SeasonMarks | null; /** the one before it */ before: SeasonMarks | null; late: boolean; season: string; age: number | null; club: string; moved: boolean; first: boolean; seasons: number; /** titles standing under his places */ told: string[] }

const POS: Record<string, string> = { G: "Guard", F: "Forward", C: "Center", PG: "Guard", SG: "Guard", SF: "Forward", PF: "Forward" };
const STATE: Record<string, string> = Object.fromEntries("AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC Washington, D.C.|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming".split("|").map((x) => [x.slice(0, 2), x.slice(3)]));
/** Cities everybody can place. */
const ALONE = new Set("Atlanta|Boston|Brooklyn|Chicago|Cleveland|Dallas|Denver|Detroit|Houston|Indianapolis|Las Vegas|Los Angeles|Memphis|Miami|Milwaukee|Minneapolis|New Orleans|New York|Oakland|Philadelphia|Phoenix|Sacramento|San Antonio|San Diego|San Francisco|Seattle|Paris|London|Toronto|Montreal|Madrid|Barcelona|Berlin|Athens|Rome|Melbourne|Sydney|Istanbul".split("|"));
const WIDE = 344;
/** Where he was born, as short as the line needs: "Fort Smith, Arkansas", then "Arkansas". */
function places(k: Known): string[] {
  const land = k.country === "USA" ? STATE[k.state ?? ""] ?? "" : k.country ?? "", city = k.city ?? "";
  if (k.country === "USA" && k.state === "DC") return [land];
  return [city && ALONE.has(city) ? city : city && land && city !== land ? `${city}, ${land}` : "", land].filter(Boolean);
}
/** "Guard, 27, 6′4″, from Fort Smith, Arkansas". What isn't known is left out. */
export function factLine(k: Known, age: number | null): string {
  const h = /^(\d)'\s*(\d{1,2})"?$/.exec(k.height ?? ""), start = [POS[k.pos ?? ""] ?? "", age == null ? "" : h ? String(age) : `${age} years old`, h ? `${h[1]}′${h[2]}″` : ""].filter(Boolean).join(", ");
  if (!start) return ""; for (const p of places(k)) { const l = `${start}, from ${p}`; if (textWidth(l, 16, 600) <= WIDE) return l; }
  return start;
}

const isStar = (f: Facts): boolean => { const k = f.known, won = [...k.allstar, ...k.allnba].some((y) => y >= 2024); return (won && k.power >= 2.5) || k.power >= 3.9 || (k.power >= 3 && (f.m?.s.pts?.[1] ?? 0) >= 85 && (f.late || (f.before?.s.pts?.[1] ?? 0) >= 85)); };
/** What he does, most telling first: a verb and what goes with it. Two of one `fam` never stand together; `same` = a line under his places that says it too. */
export function does(f: Facts): { fam: string; w: number; say: string }[] {
  const m = f.m; if (!m) return [];
  const p = (k: MarkKey) => m.s[k]?.[1] ?? -1, was = (k: MarkKey) => (f.before?.regular ? f.before.s[k]?.[1] ?? null : null), out: { fam: string; w: number; say: string }[] = [], big = f.known.pos === "C" || (p("blk") >= 85 && p("dreb") >= 85);
  const add = (fam: string, w: number, say: string, same?: RegExp) => out.push({ fam, w: w - (same && f.told.some((t) => same.test(t)) ? 20 : 0), say }), ran = f.told.some((t) => /offense runs|Runs the offense|carrying the offense/.test(t));
  const P = p("pts"), many = p("tpm") >= 95, anywhere = P >= 85 && ((p("rimP") >= 50 && p("midP") >= 50 && p("tp") >= 50) || (p("rimA") >= 45 && p("tpa") >= 45 && p("ts") >= 65));
  if (many && !(anywhere && p("tpm") < 99)) add("three", 97, "makes more threes than almost anyone", /threes all night/);
  if (anywhere && !out.length) add("score", P + 6, "scores from anywhere");
  else if (P >= 80) { if (p("rimA") >= 85) add("score", P + 3, big ? "scores near the basket" : "scores at the rim", /at the basket/); else if (p("tpa") >= 80 && p("tp") >= 50 && !many) add("score", P + 3, "scores on threes", /threes all night/); else if (p("self") >= 85) add("score", P + 3, "creates his own shots", /own shots/); else add("score", P, P >= 90 ? "scores a lot" : "scores", /scor/i); }
  else if (P >= 50 && p("self") >= 85) add("score", 74, "creates his own shots", /own shots/);
  else if (p("rimA") >= 80 && !big) add("score", 72, "gets to the rim", /at the basket/);
  if (many || anywhere || out.some((x) => x.say === "scores on threes")) {} else if (p("tpa") >= 80) add("three", p("tpa") - 4, "shoots a lot of threes", /threes/); else if (p("tpa") >= 45 && p("tp") >= 75 && (was("tp") ?? 0) >= 75) add("three", 84, "makes his threes", /leave him open/);
  if (p("load") >= 90 && p("ast") >= 70 && !ran) add("pass", p("load") - 2, "runs the offense"); else if (p("ast") >= 80) add("pass", p("ast") - 2, "sets up his teammates", /setting up|passer|passes/);
  if (p("reb") >= 85) add("reb", p("reb") - 6, "rebounds well", /rebound|extra shots/); else if (p("oreb") >= 85) add("reb", p("oreb") - 8, "gets offensive rebounds", /extra shots/);
  if (big && p("blk") >= 85) add("def", p("blk") - 1, "protects the rim", /rim|Blocks/); else if (m.epm && m.epm.def.place <= m.epm.of / 8) add("def", 90, "defends well", /defense|both ends/); else if (p("stl") >= 88) add("def", p("stl") - 5, "gets a lot of steals", /ball away|Steals/); else if (p("blk") >= 88) add("def", p("blk") - 6, "blocks shots", /[Bb]locks/);
  if (p("fta") >= 88) add("line", p("fta") - 12, "gets to the free throw line", /free throw/);
  // the lesser things, only ever beside a bigger one
  if (out.length) { const own = new Set(out.map((x) => x.fam)), less = (fam: string, k: MarkKey, say: string) => { if (p(k) >= 68 && !own.has(fam)) { own.add(fam); out.push({ fam, w: p(k) - 45, say }); } };
    less("score", "self", "creates his own shots"); less("pass", "ast", "passes well"); less("reb", "reb", "rebounds well"); if (!out.some((x) => /threes/.test(x.say))) less("three", "tpa", "shoots threes"); if (m.epm && m.epm.def.place <= m.epm.of / 4 && !f.told.some((t) => /defense|both ends/.test(t))) less("def", "min", "defends well"); less("def", "stl", "gets steals"); }
  return out.sort((a, b) => b.w - a.w);
}
const ORDER = ["score", "three", "line", "pass", "reb", "def"], cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** The first sentence: two things at most, scoring first. */
export function whatHeDoes(f: Facts): string {
  const m = f.m, star = isStar(f), all = does(f), a = all[0], b = a && all.find((x) => x.fam !== a.fam), two = [a, b].filter((x) => !!x).sort((x, y) => ORDER.indexOf(x!.fam) - ORDER.indexOf(y!.fam)).map((x) => x!.say);
  const p = (k: MarkKey) => m?.s[k]?.[1] ?? null, misses = (p("pts") ?? 0) >= 50 && (p("ts") ?? 99) <= 12 && f.before?.regular && (f.before.s.ts?.[1] ?? 99) <= 30 && !f.told.some((t) => /shots to score|misses/i.test(t));
  if (star) return two.length ? `A star who ${two.join(" and ")}.` : "A star.";
  if (two.length) return misses ? `${cap(two[0])}, but misses a lot.` : `${cap(two.join(" and "))}.`;
  if (!m) return "";
  // nobody's best, so what he mostly does, and then how much he plays
  if (m.epm && m.epm.def.place <= m.epm.of / 4 && !f.told.some((t) => /defense|both ends/.test(t))) return "Defends well.";
  if ((p("tpa") ?? 0) >= 60) return "Mostly shoots threes."; if ((p("rimA") ?? 0) >= 60) return "Scores close to the basket."; if (m.epm && m.epm.off.place - m.epm.def.place >= 60 && !f.told.some((t) => /defense/.test(t))) return "Does his best work on defense.";
  const min = Math.round(m.s.min?.[0] ?? 0); return !min ? "" : min < 8 || m.gp < 5 ? "Rarely plays." : min >= 28 ? `Plays ${min} minutes a night and does a bit of everything.` : `A role player, ${min} minutes a night.`;
}

const PRIZE: Record<string, string> = { MVP: "MVP", ROY: "Rookie of the Year", DPOY: "Defensive Player of the Year", MIP: "Most Improved Player", "6MOY": "Sixth Man of the Year" };
const ALLSTARS_FROM = Math.min(...HONORS.filter((h) => h.what === "allstar").map((h) => h.year));
/** The second sentence: the biggest true reason people know him, or how long he has been around. Empty after a trade, whose own line says what is new, unless there is a real reason. */
export function whyKnown(f: Facts): string {
  const k = f.known, last = +f.season.slice(0, 4), when = f.late ? `in ${last}` : "last season", run = (y: number[]) => { let s = last; while (y.includes(s - 1)) s--; return y.includes(last) ? s : 0; };
  const races = k.races.filter((r) => PRIZE[r.key]), best = races.filter((r) => r.first && r.now >= 0.3);
  if (best.length) return `The favorite for ${best.slice(0, 2).map((r) => PRIZE[r.key]).join(" and ")}.`;
  const near = races.find((r) => r.now >= 0.15); if (near) return `In the running for ${PRIZE[near.key]}.`;
  if (k.allnba.includes(last)) return `Voted one of the league’s 15 best ${when}.`;
  // our lists begin in 2023, and "since 2023" is wrong for a man who was one long before it (Curry, Giannis: seen on the live site)
  const s = run(k.allstar), years = last - s + 1; if (s) return s === ALLSTARS_FROM ? `An All-Star the last ${["", "", "two", "three", "four", "five", "six", "seven", "eight", "nine"][years] ?? years} years.` : s < last ? `An All-Star every year since ${s}.` : `An All-Star ${when}.`;
  if (f.first) return "In his first NBA season.";
  if (f.moved) return "";
  const old = k.clubs.filter((c) => c.y < f.season), prev = old[old.length - 1], here = (y: string) => old.some((c) => c.y === y && c.nick === f.club);
  if (prev && !here(prev.y)) return `Came over from the ${prev.nick} this season.`;
  if (k.allstar.length) return `${k.allstar.length > 1 || k.allstar[0] === ALLSTARS_FROM ? "Last an" : "An"} All-Star in ${Math.max(...k.allstar)}.`;
  let from = f.season; for (const y of [...new Set(old.map((c) => c.y))].sort().reverse()) { if (!here(y)) break; from = y; }
  const since = +from.slice(0, 4) + (old.some((c) => c.y === from && c.nick !== f.club) ? 1 : 0); // came partway through that season
  if (last - since >= 4) return `With the ${f.club} since ${since}.`;
  const n = f.seasons, ord = n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"); return n > 1 ? `In his ${ord} season.` : "";
}
/** Both, in three lines of the poster: when they are longer, his second award goes, then the second thing he does. */
export function whoIsHe(f: Facts): string {
  const why = whyKnown(f), one = why.replace(/^(The favorite for .+?) and .+\.$/, "$1."), what = whatHeDoes(f), less = what.replace(/^(.+) and .+\.$/, "$1."), join = (...x: string[]) => x.filter(Boolean).join(" "), fits = (t: string) => textWidth(t, 18, 700) <= 2.6 * WIDE;
  return [join(what, why), join(what, one), join(less, why)].find(fits) ?? join(less, one);
}

/** The white label under a hurt man's name: what it is, then when he is back in the words of the report, as sure as the report is. `back` = `backOn`. */
export function hurtLabel(word: string, part: string, back: string, note: string): [string, string] {
  const of = part ? `, ${part}` : "", say = (b: string, t: string): [string, string] => (textWidth(b + ".", 16, 700) + textWidth(` ${t}`, 16, 600) <= 326 ? [b, t] : [b, ""]), low = back && back[0].toLowerCase() + back.slice(1);
  if (back === "Next season") return [`Out for the season${of}`, ""];
  const head = `${word}${of}`, w = /^(Maybe|Likely|Doubtful|Out) (.+)$/.exec(back);
  if (w) return w[1] === "Out" ? (word === "Out" ? say(head, "No return date yet") : [head, ""]) : w[1] === "Doubtful" ? [head, ""] : say(head, `${w[1] === "Maybe" ? "Could" : "Should"} play ${w[2]}`);
  if (word !== "Out" || !back) return [head, ""];
  if (back === "No date yet") return say(head, "No return date yet");
  if (/^(Early|Mid|Late)\b/.test(back)) return say(head, `${/\b(aim|hop|target)/i.test(note) ? "Aiming for" : /\b(could|may|might|possib)/i.test(note) ? "Could return" : "Should return"} ${low}`);
  if (/^All-Star/.test(back)) return say(head, "Not before the All-Star break");
  const check = nextCheck(back, note); if (check) return say(head, `Next update ${check}`); // nobody has said he plays then
  if (/ or later$/.test(back)) return say(head, `Not before ${back.replace(/ or later$/, "")}`);
  if (/^[A-Z][a-z]{2} \d/.test(back)) return say(head, `Could return ${back}`);
  return say(head, back);
}

/** What the two sentences need and his page doesn't hold already. A part that can't be read is left out, never the page. */
export async function knownOf(env: Env, pid: number, now: Date): Promise<Known> {
  const S = env.STATS_DB!, [p, home, clubs, awards, stars] = await Promise.all([
    S.prepare("SELECT name_norm n, position pos FROM players WHERE player_id = ?").bind(pid).first<{ n: string; pos: string | null }>(),
    S.prepare("SELECT height, birth_city city, birth_state state, birth_country country FROM players WHERE player_id = ?").bind(pid).first<Pick<Known, "height" | "city" | "state" | "country">>().catch(caught("player page height")),
    S.prepare("SELECT pt.season y, t.name club, t.abbr FROM player_teams pt JOIN teams t ON t.team_id = pt.team_id WHERE pt.player_id = ? ORDER BY pt.season, pt.minutes").bind(pid).all<{ y: string; club: string; abbr: string }>().then((r) => r.results).catch(caught("player page teams")),
    readAwards(env, now).catch(caught("player page awards")), todaysStars(env, now).catch(caught("player page stars"))]);
  const won = (what: "allstar" | "allnba") => HONORS.filter((h) => h.what === what && h.names.includes(p?.n ?? "")).map((h) => h.year);
  return { pos: p?.pos ?? null, height: home?.height ?? null, city: home?.city ?? null, state: home?.state ?? null, country: home?.country ?? null, allstar: won("allstar"), allnba: won("allnba"),
    power: Object.values(stars?.teams ?? {}).flat().find((s) => s.pid === pid)?.power ?? 0, clubs: (clubs ?? []).map((c) => ({ y: c.y, abbr: c.abbr, nick: teamNick(c.club) })),
    races: (awards?.races ?? []).flatMap((r) => { const i = r.men.findIndex((m) => m.pid === pid); return i < 0 ? [] : [{ key: r.key, now: r.men[i].now ?? 0, first: i === 0 }]; }) };
}
