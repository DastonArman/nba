/**
 * What is going on with a star: what he does differently, whether it can last, and where the experts split. The poster under his places and the page it opens (`/player/<ESPN id>/why`, src/starwhypage.ts) both come from `starOf`. The team's half is src/teamwhy.ts.
 * The words are written by hand (src/starwhy.data.ts); this fills in his numbers and takes a row, or the whole entry, away once it isn't true, he is traded, a teammate it names has left, or its takes are old. Rules, never a model. $0.
 */
import type { Beside } from "./pairs";
import { FRESH, type Why } from "./teamwhy";
import { STARS, type Star } from "./starwhy.data";
import { shortName } from "./shortnames";
import type { MarkKey, SeasonMarks } from "../stats/src/seasonmarks";

/** `mates`: him beside each big teammate, from src/pairs.ts. `here`: his teammates' player_ids. */
export interface StarIn { pid: number; espn: string; name: string; team: string; now: SeasonMarks | null; was: SeasonMarks | null; mates: Beside[]; here: number[]; /** what a typical regular does, by stat (the season’s middle cut) */ typical: (k: MarkKey) => number | null }
export interface StarWhy { pid: number; espn: string; name: string; team: string; title: string; say: string; nums: Why["nums"]; rows: { title: string; text: string }[]; ask: string; verdict: string; said: Why["said"]; sources: Why["sources"] }

const DAY = 864e5, ROWS = 2, SHARE = new Set(["ts", "fg", "tp", "ft", "self", "rimP", "midP"]), FINE = new Set(["stl", "blk", "tpm", "tov"]);
const besideOf = (t: StarIn, pid: string) => t.mates.find((m) => m.mate.pid === +pid) ?? null;
/** The bare number a condition asks about: `pts`, `pts-`, `p.pts` (percentile), `#epm`, `gain:pts:233`. */
export function numberOf(key: string, t: StarIn): number | null {
  if (key[0] === "#") { const e = t.now?.epm; return e ? { epm: e.tot, off: e.off, def: e.def }[key.slice(1) as "epm" | "off" | "def"]?.place ?? null : null; }
  const [k, stat, pid] = key.split(":"), b = pid ? besideOf(t, pid) : null;
  if (pid) { if (!b) return null; const on = b.me.on[stat as "pts"], off = b.me.off[stat as "pts"]; return k === "share" ? on : k === "alone" ? off : off - on; }
  const pct = key.startsWith("p."), last = key.endsWith("-"), name = key.replace(/^p\./, "").replace(/-$/, ""), m = last ? t.was : t.now; if (!m) return null;
  return name === "gp" ? m.gp : m.s[name as MarkKey]?.[pct ? 1 : 0] ?? null;
}
const shown = (k: string, x: number): string => SHARE.has(k) ? `${Math.round(x)}%` : FINE.has(k) ? x.toFixed(1).replace(/\.0$/, "") : String(Math.round(x));
export const starFact = (key: string, t: StarIn): string | null => { const x = numberOf(key, t); return x == null ? null : shown(key.replace(/-$/, ""), x); };
/** Does everything hold? Anything not known counts as no. */
export const starHolds = (c: string | undefined, t: StarIn): boolean => (c ?? "").split(" ").filter(Boolean).every((x) => { const m = /^(.+?)(<=|>=)([\d.]+)$/.exec(x); if (!m) throw new Error(`Unknown condition ${x}`); const v = numberOf(m[1], t); return v != null && (m[2] === "<=" ? v <= +m[3] : v >= +m[3]); });

export function starOf(t: StarIn, now: Date, all: Record<number, Star> = STARS): StarWhy | null {
  const e = all[t.pid]; if (!e || e.team !== t.team || !t.now?.regular || !starHolds(e.if, t) || (e.men ?? []).some((p) => !t.here.includes(p))) return null;
  let gap = false; const say = (s: string) => s.replace(/\{([^}]+)\}/g, (_, k) => { const v = starFact(k, t); if (v == null) gap = true; return v ?? ""; });
  const mid = e.nums?.typical ? t.typical(e.nums.key as MarkKey) : null, typical = mid == null ? null : shown(e.nums!.key, mid);
  const top = { title: say(e.title), say: say(e.say), verdict: say(e.verdict) }, k = e.nums?.key, nums: Why["nums"] = e.nums ? { cap: e.nums.cap, rows: [e.nums.typical ? ["Average regular", typical!, false] : ["Last season", say(`{${k}-}`), false], [e.nums.typical ? shortName(t.name) : "Now", say(`{${k}}`), true]] } : null; if (gap || (e.nums?.typical && !typical)) return null;
  const rows = e.rows.flatMap((r) => { if (!starHolds(r.if, t)) return []; gap = false; const x = { title: say(r.title), text: say(r.text) }; return gap ? [] : [x]; });
  const said = e.said.filter((x) => now.getTime() - Date.parse(x.day) <= FRESH * DAY); if (!said.length || rows.length < ROWS) return null;
  return { pid: t.pid, espn: t.espn, name: t.name, team: t.team, ...top, nums, rows, ask: e.ask, said: said.map(({ name, why, text }) => ({ name, why, text })), sources: said.map(({ name, show, day }) => ({ name, show, day })) };
}
