/**
 * A player's name or picture opens his page, everywhere (his ask, Dec 31 2026: "I want that generally applied throughout the app btw. Player names should go to their player page so someone can understand who the player is").
 * The one home of it. `linkNames` goes over a finished page once, in src/index.ts, and turns every player's name that isn't inside something to tap already into a link, so a new page or a sentence a model wrote has it without doing anything.
 * What it leaves alone: a name inside a link or a button (a story tile opens its game, an injured man's name his injury card, both Daston's picks), drawings, and a man's name on his own page.
 * A name inside a bigger thing to tap is made by hand, with `manPage` or `goFace`: the row's own link then lies under it (`.rowgo`, src/ui.ts).
 *
 * Full names of players on a roster are always linked. So is a nickname that is only his ("Steph", "KD"). A last name ("Flagg") only when that man is on the page already, by his full name or a link to him: "Barnes" alone could be another Barnes.
 * No underline and no color: "I don't want it to be too noisy with those dashed line underlines everywhere" (Dec 29 2026).
 */
import { coachHref, playerHref } from "./links";
import { inText, startsSentence, plainName, shortNames } from "./shortnames";
import { esc } from "./ui";

/** Coaches are in the same list with a "c" before ESPN's id, by their full names only: "Brown" alone is too many people. */
const hrefOf = (id: string) => (id[0] === "c" ? coachHref(id.slice(1)) : playerHref(id));
export interface Man { /** ESPN's id, the one in his page's address */ espn: string; pid: number; name: string }
interface List { by: Map<string, string>; pid: Map<number, string>; name: Map<string, string>; full: RegExp | null; /** "Steph", "KD": names that say who on their own */ nick: Map<string, string>; /** coaches' last names by their id here */ last: Map<string, string> }
/** The same text without accents, letter for letter, so a place in one is the same place in the other: ESPN writes Sengun, an answer Şengün. */
const flat = (s: string) => s.replace(/[^\x00-\x7f]/g, (c) => { const b = c === "ı" ? "i" : c === "ł" ? "l" : c === "đ" ? "d" : c === "ø" ? "o" : c.normalize("NFD")[0]; return /[a-z]/i.test(b) ? b : c; });
const MARK = /['’]|&#39;/g, key = (s: string) => flat(s).replace(MARK, "'"), src = (s: string) => flat(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(MARK, "(?:['’]|&#39;)");
const match = (names: string[]) => (names.length ? new RegExp(`(?<![\\p{L}\\d’'-]|&#39;)(?:${[...names].sort((a, b) => b.length - a.length).map(src).join("|")})(?![\\p{L}\\d-])`, "gu") : null);

let list: List | null = null, read = 0;
/** Two men with one name: neither is linked, because the name can't say which. */
export function setMen(men: Man[], coaches: { id: string; name: string }[] = []): void {
  const by = new Map<string, string>(), twice = new Set<string>();
  for (const m of men) for (const n of new Set([m.name, plainName(m.name), ...[inText(m.name).nick].filter(Boolean).map((n) => `${n} ${plainName(m.name).split(" ").slice(1).join(" ")}` /* Steph Curry */)].map(key))) { if (by.has(n) && by.get(n) !== m.espn) twice.add(n); by.set(n, m.espn); }
  // "J.B. Bickerstaff" is written with and without the dots; a coach who shares his name with a player leaves both as plain text
  for (const c of coaches) { const [a, ...b] = c.name.split(" "), two = a.replace(/\./g, ""); for (const n of new Set([c.name, plainName(c.name), ...(/^[A-Z]{2}$/.test(two) ? [two, `${two[0]}.${two[1]}.`, `${two[0]}. ${two[1]}.`].map((x) => [x, ...b].join(" ")) : [])].map(key))) { if (by.has(n) && by.get(n) !== `c${c.id}`) twice.add(n); by.set(n, `c${c.id}`); } }
  twice.forEach((n) => by.delete(n));
  const nick = new Map<string, string>(); for (const m of men) { const n = key(inText(m.name).nick); if (n && !by.has(n) && !twice.has(key(m.name))) nick.set(n, m.espn); }
  list = { by, nick, last: new Map(coaches.map((c) => [`c${c.id}`, key(inText(c.name).last)])), pid: new Map(men.map((m) => [m.pid, m.espn])), name: new Map(men.map((m) => [m.espn, m.name])), full: match([...by.keys(), ...nick.keys()]) };
}
const OLD_MS = 10 * 60_000;
/** Reads the rosters' names, kept for ten minutes, so a page waits for them once and not every time. Without them names are plain text and every page still opens. */
export async function loadMen(env: { STATS_DB?: D1Database }, now = Date.now()): Promise<void> {
  if (!env.STATS_DB || (list && now - read < OLD_MS)) return;
  read = now; // a failure is tried again in ten minutes when there is a list, at once when there is none
  try {
    const [{ results: r }, co] = await Promise.all([env.STATS_DB.prepare("SELECT espn_id espn, player_id pid, name FROM players WHERE active = 1 AND team_espn_id IS NOT NULL AND espn_id IS NOT NULL").all<Man>(),
      env.STATS_DB.prepare("SELECT espn_id id, name FROM coaches c WHERE last_seen = (SELECT MAX(last_seen) FROM coaches x WHERE x.team_espn_id = c.team_espn_id)").all<{ id: string; name: string }>().catch((e) => { console.warn("coaches to tap:", e); return { results: [] }; })]);
    if (r.length) setMen(r.map((m) => ({ ...m, espn: String(m.espn) })), co.results.map((c) => ({ ...c, id: String(c.id) })));
  }
  catch (e) { console.warn("names to tap:", e); }
}

const espnOf = (pid: number | null | undefined) => (pid == null ? undefined : list?.pid.get(pid));
/** `label` (HTML) as a link to his page, by player_id; as it was when he has none. For a name or a picture that lies over a row's own link. */
export const manPage = (pid: number | null | undefined, label: string): string => { const id = espnOf(pid); return id ? `<a class="toman" href="${playerHref(id)}">${label}</a>` : label; };
/** His picture inside a button or a link: a tap on it opens his page, the rest of the row does what it did (`data-man`, src/app.ts and the card in src/ui.ts). A link can't sit in there, so give the card behind such a row a button to his page. */
export const goFace = (pid: number | null | undefined, svg: string): string => { const id = espnOf(pid); return id ? svg.replace(/^<svg /, `<svg data-man="${playerHref(id)}" `) : svg; };
/** One man for `pageButtons`, by player_id: a list of one, or of none when he has no page. */
export const manOf = (pid: number | null | undefined): { id: string; name: string }[] => { const id = espnOf(pid); return id ? [{ id, name: list!.name.get(id)! }] : []; };
/** The buttons to their pages at the end of a card, by ESPN id. */
export const pageButtons = (men: { id: string; name: string }[]): string => (men.length ? `<div class="na">${men.map((m) => `<a class="btn ghost" href="${playerHref(m.id)}">${esc(m.name)}’s page</a>`).join("")}</div>` : "");

/** Nothing inside these gets a link of its own. */
const SHUT = new Set(["a", "button", "summary", "svg", "script", "style", "select", "textarea", "label", "title"]), VOID = new Set(["br", "img", "input", "hr", "meta", "link", "source", "wbr", "col"]);
const TAG = /<(\/?)([a-z][a-z0-9-]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/gi;
/** The text of `html` that may hold a link, piece by piece. */
function overText(html: string, fn: (text: string) => string): string {
  let out = "", at = 0, shut = 0; const open: [string, boolean][] = [], text = (s: string) => (shut || !s ? s : fn(s));
  for (const m of html.matchAll(TAG)) {
    const name = m[2].toLowerCase(); if (shut && open.at(-1)?.[0] === "script" && name !== "script") continue;
    out += text(html.slice(at, m.index)) + m[0]; at = m.index + m[0].length;
    if (m[1]) { let i = open.length - 1; while (i >= 0 && open[i][0] !== name) i--; if (i >= 0) for (const x of open.splice(i)) if (x[1]) shut--; }
    else if (!VOID.has(name) && !m[3].endsWith("/")) { const s = SHUT.has(name) || /\brole="button"|\bdata-names="off"/.test(m[3]); open.push([name, s]); if (s) shut++; }
  }
  return out + text(html.slice(at));
}
/** Every player's name in `html` as a link to his page. `me` = the man whose page it is. */
export function linkNames(html: string, me = ""): string {
  const l = list; if (!l?.full) return html;
  const here = new Set([...html.matchAll(/\/player\/(\d+)"/g)].map((m) => m[1])), go = (id: string, w: string) => (id === me ? w : `<a class="toman" href="${hrefOf(id)}">${w}</a>`);
  const other = (after: string, id: string) => { const m = /^\s+(\p{Lu}[\p{L}’'-]+)/u.exec(after); return !!m && !key(l.name.get(id)!).includes(key(m[1])); }; // "Luka Samanic"
  overText(html, (t) => { for (const m of flat(t).matchAll(l.full!)) { if (l.nick.has(key(m[0])) && other(t.slice(m.index + m[0].length), l.nick.get(key(m[0]))!)) continue; const k = key(m[0]); here.add(l.by.get(k) ?? l.nick.get(k)!); } return t; });
  const men = [...here].flatMap((id) => (l.name.has(id) ? [[id, l.name.get(id)!] as const] : [])), called = shortNames(men.map((m) => m[1])), short = new Map(l.nick), twice = new Set<string>();
  for (const [id, n] of men) { const s = key(inText(n).last); if (!s || l.by.has(s)) continue; if (short.has(s) && short.get(s) !== id) twice.add(s); short.set(s, id); } // "Curry", once the page is about him
  for (const id of here) if (l.last.has(id)) twice.add(l.last.get(id)!); // beside Mike Brown, "Brown" may not be Jaylen
  twice.forEach((s) => short.delete(s));
  for (const [id, n] of men) { const s = key(called.get(n)!); if (!l.by.has(s) && !twice.has(s)) short.set(s, id); }
  const re = match([...l.by.keys(), ...short.keys()])!;
  const one = (t: string, at: number, w: string) => {
    const k = key(w), full = l.by.get(k); if (full) return go(full, w);
    const before = t.slice(0, at); return (/\p{Lu}[\p{L}.'’-]*\s+$/u.test(before) && !startsSentence(before)) || /^\s+(?:Jr|Sr|I{2,3}|IV)\b/.test(t.slice(at + w.length)) || (l.nick.has(k) && other(t.slice(at + w.length), l.nick.get(k)!)) ? w : go(short.get(k)!, w); // "Matt Barnes" isn't Scottie
  };
  return overText(html, (t) => { let out = "", at = 0; for (const m of flat(t).matchAll(re)) { const end = m.index + m[0].length; out += t.slice(at, m.index) + one(t, m.index, t.slice(m.index, end)); at = end; } return out + t.slice(at); });
}

/** The players named in an answer, for the page that draws it on the phone (`tapNames` in src/chatui.ts): each name as written, and whose page it opens. */
/** `q` (the question) and `pid` (the man who stands on top) also say who it is about: an answer to "What has changed for Steph?" says only "Curry". */
export function namesIn(text: string, q = "", pid: number | null = null): Record<string, string> {
  const out: Record<string, string> = {}, plain = `<p>${esc(q)}</p>${manPage(pid, "")}<p>${esc(text.replace(/⟦[\d,]*⟧?/g, "").replace(/\*+/g, ""))}</p>`;
  for (const m of linkNames(plain).matchAll(/<a class="toman" href="\/(player\/|coach\/)(\d+)">([^<]+)<\/a>/g)) out[m[3].replace(/&#39;/g, "'")] = m[1] === "coach/" ? `c${m[2]}` : m[2];
  return out;
}

/** Pages whose names are links: everything about basketball. Not Ask (it draws its answers on the phone: `namesIn`), signing in or the account. */
const PAGES = /^\/(?:games(?:\/[\d-]+)?|game\/\d+|news(?:\/\w+)?|hurt|idea(?:\/[\d-]+)?|trade\/\d+|brief(?:\/.*)?|stats(?:\/\w+)?|award\/\w+|player\/\d+|team\/\w+|pair\/[\d-]+|coach\/\d+|item\/.+)?$/, PARTS = /^\/api\/live\/(?:board|week|game\/\d+)$/;
export const hasNames = (path: string) => PAGES.test(path) || PARTS.test(path);
/** The answer with its names linked. Only what is inside <main> on a whole page. */
export async function withNames(r: Response, path: string): Promise<Response> {
  const type = r.headers.get("content-type") ?? ""; if (!list || r.status !== 200 || !hasNames(path) || !/text\/html|json/.test(type)) return r;
  const body = await r.text(), own = /^\/(player|coach)\/(\d+)$/.exec(path), me = own ? (own[1] === "coach" ? "c" : "") + own[2] : undefined, a = body.indexOf("<main>"), b = body.lastIndexOf("</main>");
  const done = type.includes("json") ? JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(body) as Record<string, unknown>).map(([k, v]) => [k, typeof v === "string" ? linkNames(v) : v]))) : a >= 0 && b > a ? body.slice(0, a) + linkNames(body.slice(a, b), me) + body.slice(b) : linkNames(body, me);
  return new Response(done, r);
}
