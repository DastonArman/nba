/**
 * What is going on with a team: why it is up or down, will that last, and where the experts split. The poster on the team's page and the page it opens (`/team/<abbr>/why`, src/teamwhypage.ts) both come from `whyOf`.
 * Daston, Dec 31 2026: podcasts exist because fans have questions, so the site should answer them, "a Daston in your pocket". His picks the same day: "Yes, teams then stars", "2. A poster that opens its own page", "2. The answer and its number", "1. One poster, then rows", "Build now, I write all 30".
 * The words are written by hand (src/teamwhy.data.ts); every number in them is filled in here, from the same season numbers as the rest of the team's page. $0, no model.
 * IT TAKES ITSELF OFF: a row when its number no longer holds, the whole entry when what the title says no longer holds, when fewer than two rows are left, when a man in it has left the team, or when no expert's take is under `FRESH` days old. The team's page then shows its rule-made lines and newest chapter again.
 */
import { WHY, type Entry, type If, type Who } from "./teamwhy.data";
import type { TeamKey, TeamMarks } from "../stats/src/seasonmarks";

export const FRESH = 45;
const DAY = 86400e3, ROWS = 2;
export interface WhyMan { pid: number; espn: string; out: boolean; /** where his shooting stands among regulars, 0 to 99 */ ts: number | null; pts: number }
/** What `whyOf` needs to know about a team, all of it already on its page. */
export interface WhyIn { abbr: string; id: string; now: TeamMarks | null; was: TeamMarks | null; place: number | null; byRecord: number | null; men: WhyMan[]; games: { night: string; us: number; them: number; /** the Cup final, which is in no record */ cup?: boolean; lines: { has(espn: string): boolean } }[] }
export interface Face { pid: number; team: string }
export interface Why {
  abbr: string; id: string; up: boolean; pid: number; title: string; say: string; nums: { cap: string; rows: [string, string, boolean][] } | null; rows: { face: Face; title: string; text: string }[];
  ask: string; verdict: string; said: { name: string; why: string; text: string }[]; need: string; sources: { name: string; show: string; day: string }[];
}
type Game = WhyIn["games"][number];
const rec = (g: Game[]) => { const l = g.filter((x) => !x.cup), w = l.filter((x) => x.us > x.them).length; return { w, l: l.length - w, text: `${w}-${l.length - w}` }; };
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

/** What stands in for `{key}`, or null when it isn't known. */
export function fact(key: string, t: WhyIn): string | null {
  const [k, arg = ""] = key.split(":"), ids = arg.split(",").map((p) => t.men.find((m) => m.pid === +p)?.espn), rank = (n: number | null | undefined) => (n ? `#${n}` : null), known = ids.every(Boolean), on = (g: Game) => ids.every((e) => g.lines.has(e!));
  if (k === "place") return rank(t.place); if (k === "byRecord") return rank(t.byRecord);
  if (k === "since") { const r = rec(t.games.filter((g) => g.night >= `${arg < "07" ? +t.games[0].night.slice(0, 4) + 1 : t.games[0].night.slice(0, 4)}-${arg}`)); return r.w + r.l ? r.text : null; }
  if (["with", "without", "played", "together", "pts"].includes(k)) {
    if (!known) return null; if (k === "pts") { const m = t.men.find((x) => x.pid === +arg)!; return m.pts ? String(Math.round(m.pts)) : null; }
    const G = t.games.filter((g) => on(g) === (k !== "without")); if (k === "played" || k === "together") return String(G.length); return rec(G).w + rec(G).l ? rec(G).text : null;
  }
  return rank((k.endsWith("-") ? t.was : t.now)?.s[k.replace(/-$/, "") as TeamKey]?.[1]);
}
/** Does everything in the condition hold? Anything not known counts as no. */
export function holds(c: If | undefined, t: WhyIn): boolean {
  return (c ?? "").split(" ").filter(Boolean).every((x) => {
    const m = /^(.+?)(<=|>=)(\d+)$/.exec(x), man = (p: string) => t.men.find((q) => q.pid === +p);
    if (m) {
      const [, k, op, n] = m, p = k.startsWith("ts:") ? man(k.slice(3))?.ts ?? null : k === "gap" ? (t.place && t.byRecord ? t.place - t.byRecord : null) : +(fact(k, t) ?? "").slice(1) || null;
      return p != null && (op === "<=" ? p <= +n : p >= +n);
    }
    const [k, arg = ""] = x.split(":");
    if (k === "out") return !!man(arg)?.out;
    if (k === "few") { const n = fact(`together:${arg}`, t); return n != null && +n <= t.games.length / 3; }
    if (k === "flat") { const d = t.games.filter((g) => !g.cup).map((g) => g.us - g.them), w = d.filter((v) => v > 0), l = d.filter((v) => v < 0); return w.length > 4 && l.length > 4 && mean(w) + 2 <= -mean(l); }
    throw new Error(`Unknown condition ${x}`);
  });
}
const pidOf = (w: Who) => (typeof w === "number" ? w : w[0]);
/** Every man the words are about who has to be on the team for them to stay true. */
export const menOf = (e: Entry): number[] => [...new Set([e.pid, ...(e.men ?? []), ...e.rows.flatMap((r) => (typeof r.who === "number" ? [r.who] : []))])];
/** Everything a team's entry says, numbers filled in, or null when it isn't true or fresh anymore. */
export function whyOf(t: WhyIn, now: Date, all: Record<string, Entry> = WHY): Why | null {
  const e = all[t.abbr]; if (!e || !t.games.length || !holds(e.if, t) || menOf(e).some((p) => !t.men.some((m) => m.pid === p))) return null;
  let gap = false; const say = (s: string) => s.replace(/\{([^}]+)\}/g, (_, k) => { const v = fact(k, t); if (v == null) gap = true; return v ?? ""; }), whole = <T>(f: () => T): T | null => { gap = false; const v = f(); return gap ? null : v; };
  const fresh = (x: { day: string }) => now.getTime() - Date.parse(x.day) <= FRESH * DAY, said = e.said.filter(fresh), rows = e.rows.flatMap((r) => (holds(r.if, t) ? whole(() => [{ face: { pid: pidOf(r.who), team: typeof r.who === "number" ? t.id : r.who[1] }, title: say(r.title), text: say(r.text) }]) ?? [] : []));
  if (!said.length || rows.length < ROWS) return null;
  const n = e.nums, lines = !n ? null : whole(() => ("key" in n ? ([["Last season", say(`{${n.key}-}`), false], ["Now", say(`{${n.key}}`), true]] as [string, string, boolean][]) : n.rows.map(([l, v], i): [string, string, boolean] => [l, say(v), n.bold === "both" || i === 1])));
  const top = whole(() => ({ title: say(e.title), say: say(e.say), verdict: say(e.verdict) })); if (!top || (n && !lines)) return null;
  const need = e.need && fresh(e.need) ? whole(() => say(e.need!.text)) : null, from = [...said, ...(e.need && need ? [e.need] : [])];
  return { abbr: t.abbr, id: t.id, up: e.up, pid: e.pid, ...top, nums: n && lines ? { cap: n.cap, rows: lines } : null, rows, ask: e.up ? "Will it last?" : "Can they turn it around?", said: said.map(({ name, why, text }) => ({ name, why, text })), need: need ?? "",
    sources: from.map(({ name, show, day }) => ({ name, show, day })).filter((x, i, l) => l.findIndex((y) => y.name === x.name && y.show === x.show && y.day === x.day) === i) };
}
