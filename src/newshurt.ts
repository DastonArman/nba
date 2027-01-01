/**
 * "Who's hurt" on the News page (his pick "Sorted", Dec 29 2026): each hurt player in the news, when he is back, and his team's record without him.
 * Half of an ordinary night's stories are injuries, and all a fan asks of them is who is back when. The injury report answers that, so no model is asked.
 */
import { plain } from "./bigstories";
import { onlyTraded } from "./hurt";
import type { TeamsNow } from "./teamsnow";

/** One line of the injury report (`injury_latest`), with who he is. */
export interface HurtNote { pid: number; espn: string; name: string; abbr: string; team: string; status: string; c: string | null; lc: string | null; ra: string | null; /** the night of his team's last finished game, 2026-12-31: once tonight's is over, "Out tonight" says nothing about when he is back */ done?: string }
export interface HurtRow { pid: number; espn: string; name: string; team: string; back: string; /** what is wrong with him, `hurtShort`; missing or "" when the report doesn't say */ what?: string; /** points a game he is worth, from the injury list: the tile shows the three biggest */ worth?: number; /** the story it came from, when there is one */ story?: number }

const DAY = 86400_000, DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], N = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const num = (s: string) => (/^\d+$/.test(s) ? +s : N.indexOf(s.toLowerCase())), NUM = `(\\d+|${N.slice(1).join("|")})`, cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** A calendar day in New York, counted in days, so that two of them can be compared. */
const dayOf = (t: number) => Math.floor(Date.parse(`${new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York" })} UTC`) / DAY);
const say = (d: number) => new Date(d * DAY).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** The last day "early", "mid" or "late" in a month can mean (the 10th, the 20th, its last day), for the first such month that ends no more than 20 days before the report: a note of Dec 30 on "early January" means the coming one. */
const monthEnd = (name: string, part: string, from: number): number => { const mo = MONTH_NAMES.indexOf(name.toLowerCase()), y = new Date(from * DAY).getUTCFullYear(), end = (yr: number) => Math.floor((part === "early" ? Date.UTC(yr, mo, 10) : part === "mid" ? Date.UTC(yr, mo, 20) : Date.UTC(yr, mo + 1, 0)) / DAY); return [y - 1, y, y + 1].map(end).find((e) => e >= from - 20)!; };
const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** When he is back, in a few words, from the newest note. Never a guess: with nothing to go on it says there is no date. */
export function backOn(n: Pick<HurtNote, "c" | "lc" | "ra" | "done"> & { status?: string }, now: Date): string {
  const c = plain(n.c ?? ""), all = `${c} ${plain(n.lc ?? "")}`, none = "No date yet", ra = n.ra ? Date.parse(n.ra) : NaN, today = dayOf(+now), tonight = dayOf(+now - 6 * 3600_000), over = !!n.done && Date.parse(`${n.done}T00:00Z`) / DAY === tonight, from = Number.isFinite(ra) ? dayOf(ra) : today; // the coming evening is "tonight" from 6 AM, as on home: at 1 AM it is still its weekday
  if (/season-ending|(?:out|miss) (?:for )?the (?:rest|remainder) of the (?:\S+ )?(?:season|campaign)|out for the season/i.test(all) || /\bmiss the (?:entire |whole )?(?:20\d\d-\d\d )?season\b/i.test(c)) return "Next season";
  const month = /\b(?:(early|mid|late)(?:-| )?(?:to-(mid|late)(?:-| ))?)(January|February|March|April|May|June|July|August|September|October|November|December)\b/i.exec(c); if (month && monthEnd(month[3], (month[2] ?? month[1]).toLowerCase(), from) >= today) return cap(`${month[1].toLowerCase()}${month[2] ? ` to ${month[2].toLowerCase()}` : ""} ${cap(month[3])}`); // a month that is over says nothing about when he is back, like any date that has passed
  // the weekday of a game ("Friday's game", "won't play Tuesday against"), not of a surgery or an announcement; one that has passed says nothing about when he is back
  const sure = /\b(questionable|doubtful|probable)\b/i.exec(c)?.[1].toLowerCase();
  for (const game of c.matchAll(new RegExp(`\\b(${DAYS.join("|")})(?:'s\\b|(?= (?:night |evening )?(?:against|versus|vs|at|in|to face)\\b))`, "gi"))) {
    // the named weekday on or after the report; one more than four days off is the game just played
    const ahead = (DAYS.indexOf(game[1].toLowerCase()) - new Date(from * DAY).getUTCDay() + 7) % 7, d = from + (ahead <= 4 ? ahead : ahead - 7), when = d === tonight ? "tonight" : cap(game[1].toLowerCase());
    if (over && d === tonight) continue; // Franz Wagner, Dec 31 2026: still "Out tonight" after the Magic had played
    // "a possibility that he could return for Saturday's game" (Curry, Dec 31 2026: the list said "Not Saturday")
    const hope = /\b(?:could|might|may|chance|possibility|hop(?:es|ing|eful)|aim(?:s|ing)|target(?:s|ing))\b(?! (?:not|miss|sit)\b)(?:(?!\b(?:not|miss|out)\b)[^.])*\b(?:return|play|suit up|debut|be back|come back|get back)\b[^.]*$/i.test(c.slice(0, game.index));
    if (d >= today && hope && !sure) return `Maybe ${when}`;
    if (d >= today) return sure === "questionable" ? `Maybe ${when}` : sure === "probable" ? `Likely ${when}` : sure === "doubtful" ? `Doubtful ${when}` : `Out ${when}`;
  }
  if (/\ball-star break\b/i.test(c)) return "All-Star break or later"; // without "break" it read like a rank
  const w = new RegExp(`${NUM}(?:\\s*(?:-to-|-|to)\\s*${NUM})?\\s+(?:more |additional )?(day|week|month)s?\\b`, "i").exec(c);
  if (w) {
    const unit = { day: 1, week: 7, month: 30 }[w[3].toLowerCase() as "day" | "week" | "month"], a = from + num(w[1]) * unit, b = w[2] ? from + num(w[2]) * unit : a, check = /re-?evaluat|re-?examin|updat|checked|at least|or longer/i.test(c);
    return b < today ? none : check || !w[2] ? `${say(a < today ? b : a)} or later` : `${say(a)} to ${say(b).replace(say(a).split(" ")[0] + " ", "")}`;
  }
  const long = /\b(?:miss|out|sidelined)\b[^.]*?\b(?:(?:several|a few|multiple) )?["“]?(weeks|months)\b/i.exec(c)?.[1].toLowerCase(); // "several weeks" means little without the day it was said
  if (long && today - from < (long === "weeks" ? 28 : 120)) return `${cap(long)} from ${say(from)}`;
  return /day-to-day/i.test(all) || sure ? "Day to day" : /week-to-week/i.test(c) ? "Week to week" : n.status === "Day-To-Day" ? "Day to day" : none;
}
/** The day of his next checkup when that is all the note names ("will be re-evaluated in one week"): nobody has said he plays then, and a fresh reader took "Jan 9 or later" for a return date (Jan 1 2027). "" when the date is about playing. */
export function nextCheck(b: string, note: string | null | undefined): string {
  return /^[A-Z][a-z]{2} \d+ or later$/.test(b) && /re-?evaluat|re-?examin|\bupdat|\bchecked\b/i.test(note ?? "") && !/\bat least\b|\bor longer\b|\bexpected to (?:miss|return|be out)\b|\bwill miss\b/i.test(note ?? "") ? b.slice(0, -9) : "";
}
/** What `backOn` says as a short sentence, on his card. "Back" is never a label beside it: under "Knee" it reads as the body part (Daston, Dec 31 2026: "confusing between the body part and generally when a player is healthy again"; he found "Not tonight" weird too). `note` = the report, which says whether he is aiming for it. */
export function whenSaid(b: string, note = ""): string {
  const d = /^(Out|Maybe|Likely|Doubtful) (.+)$/.exec(b); if (d) return d[1] === "Out" ? `Out ${d[2]}. No return date yet.` : d[1] === "Maybe" ? `Could play ${d[2]}.` : d[1] === "Likely" ? `Likely to play ${d[2]}.` : `Probably won’t play ${d[2]}.`;
  if (b === "No date yet") return "No return date yet."; if (b === "Next season") return "Out for the season."; if (/^All-Star/.test(b)) return "Out until at least the All-Star break."; if (/^(Day|Week) to /.test(b)) return `${b}.`;
  const long = /^(Weeks|Months) from (.+)$/.exec(b); if (long) return `Out for ${long[1].toLowerCase()}, as of ${long[2]}.`; const check = nextCheck(b, note); if (check) return `No return date yet. Next update ${check}.`; if (/ or later$/.test(b)) return `Out until at least ${b.slice(0, -9)}.`;
  return `${/\b(aim|hop|target)/i.test(note) ? "Aiming to" : "Could"} return ${/^[A-Z][a-z]{2} \d/.test(b) ? b.replace(/^(.*) to /, "between $1 and ") : `in ${b[0].toLowerCase()}${b.slice(1)}`}.`;
}
const MOST = 8, FRESH = 3 * DAY, REGULAR = 1, STAR = 2.5;
/** Something other than an injury keeps him out. */
const OTHER = /\b(personal|illness|suspen\w+|rest(?:ing)? purposes|for rest|conditioning)\b/i;
/**
 * Who is in it: a player from one of the page's injury stories (every one a story is about alone; the regulars of a story about several), then the best players whose
 * line in the injury report is newer than three days and who have missed a game. `worth` is points a night, from `readNow`. Best players first when there are too many.
 */
export function pickHurt(all: HurtNote[], stories: { id: number; pids: number[] }[], teams: TeamsNow | null, now: Date): { n: HurtNote; story?: number }[] {
  const notes = all.filter((n) => !onlyTraded(n.c, n.lc)), men = new Map((teams?.teams ?? []).flatMap((t) => t.men.map((m) => [`${m.name}|${m.from ?? t.abbr}`, m] as const))), worth = (n: HurtNote) => men.get(`${n.name}|${n.abbr}`)?.worth ?? 0, by = new Map(notes.map((n) => [n.pid, n])), got = new Map<number, { n: HurtNote; story?: number }>();
  for (const s of stories) for (const pid of s.pids) { const n = by.get(pid); if (n && !got.has(pid) && !OTHER.test(n.c ?? "") && (s.pids.length === 1 || worth(n) >= REGULAR)) got.set(pid, { n, story: s.id }); }
  const rank = (a: { n: HurtNote }, b: { n: HurtNote }) => worth(b.n) - worth(a.n), news = [...got.values()].sort(rank);
  const rest = notes.filter((n) => !got.has(n.pid) && n.ra && +now - Date.parse(n.ra) < FRESH && worth(n) >= STAR && (men.get(`${n.name}|${n.abbr}`)?.missed ?? 0) > 0 && !OTHER.test(n.c ?? "")).map((n) => ({ n })).sort(rank);
  return [...news, ...rest].slice(0, MOST);
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Soonest first, so the first name is the one who may play tonight. */
export function soonest(back: string, now: Date): number {
  if (/tonight/.test(back)) return /^Out/.test(back) ? 2 : 0; if (/^(Maybe|Likely|Doubtful)/.test(back)) return 1; if (back === "Day to day") return 3; if (/^Out /.test(back)) return 4; if (back === "Week to week") return 14; if (back === "Next season") return 999; if (/ from /.test(back)) return /^Months/.test(back) ? 120 : 30; if (/^All-Star/.test(back)) return 5 + Math.max(0, (Date.UTC(now.getUTCFullYear() + (now.getUTCMonth() > 5 ? 1 : 0), 1, 21) - +now) / DAY);
  const m = new RegExp(`\\b(${MONTHS.join("|")})[a-z]*\\b(?: (\\d+))?`).exec(back); if (!m) return 500;
  const mo = MONTHS.indexOf(m[1]), d = m[2] ? +m[2] : /^Early/.test(back) ? 5 : /^Mid/.test(back) ? 15 : 25, y = now.getUTCFullYear() + (mo < now.getUTCMonth() - 5 ? 1 : 0);
  return 5 + Math.max(0, (Date.UTC(y, mo, d) - +now) / DAY);
}
