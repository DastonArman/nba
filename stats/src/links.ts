/** Link library entities (lowercase free text in position_entities) to stats-registry ids. Deterministic and conservative: an entity is linked only when exactly one registry row fits.
 *  Anything ambiguous, misspelled, a coach/exec, or a surname alone stays unlinked: no guess is better than a wrong stat on a wrong person. */
export interface LinkPlayer { player_id: number; name: string }
export interface LinkTeam { team_id: number; name: string; abbr: string }
export interface Link { entity: string; kind: "player" | "team"; id: number; name: string; method: "name" | "name_no_suffix" | "nickname" | "team_name" | "team_nickname" }

const SUFFIX = /\b(jr|sr|ii|iii|iv|v)\b/g;
/** Same cleanup as the registry's name_norm but keeping suffixes (Jr., III), so "gary payton ii" and "gary payton" stay different people. */
export const normKeep = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.'’`-]/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
export const normBare = (s: string) => normKeep(s).replace(SUFFIX, " ").replace(/\s+/g, " ").trim();

/** Short first names that appear in the library (seen in the data Dec 23). Deliberately NOT mike/chris/will/joe: those collide with coaches and execs sharing a surname with a player. */
export const NICKNAMES: Record<string, string[]> = {
  steph: ["stephen", "stephon"], cam: ["cameron"], ant: ["anthony"], herb: ["herbert"], ron: ["ronald"], norm: ["norman"], nic: ["nicolas", "nicholas"],
  nik: ["nikola", "nikolai"], mitch: ["mitchell"], rob: ["robert"], pat: ["patrick"], wes: ["wesley"], ben: ["benjamin", "bennedict"], max: ["maxime", "maximilian"], andre: ["andrei"],
};
/** Team nicknames people use that are not the last word of the official name. */
export const TEAM_ALIASES: Record<string, string> = { sixers: "76ers", cavs: "cavaliers", mavs: "mavericks", wolves: "timberwolves", blazers: "trail blazers", "los angeles clippers": "la clippers", "la lakers": "los angeles lakers" };

export function buildLinks(entities: string[], players: LinkPlayer[], teams: LinkTeam[]): { links: Link[]; ambiguous: string[] } {
  const keep = new Map<string, LinkPlayer[]>(), bare = new Map<string, LinkPlayer[]>();
  for (const p of players) { const k = normKeep(p.name), b = normBare(p.name); keep.set(k, [...(keep.get(k) ?? []), p]); bare.set(b, [...(bare.get(b) ?? []), p]); }
  const teamKey = new Map<string, LinkTeam[]>();
  const addT = (k: string, t: LinkTeam) => teamKey.set(k, [...(teamKey.get(k) ?? []), t]);
  for (const t of teams) {
    const n = normKeep(t.name); addT(n, t);
    const w = n.split(" "); addT(w[w.length - 1], t); if (w.length > 2) addT(w.slice(-2).join(" "), t); // "thunder", "trail blazers"
    if (n.startsWith("la ")) addT("los angeles " + n.slice(3), t);
    if (n.startsWith("los angeles ")) addT("la " + n.slice(12), t);
  }
  for (const [alias, target] of Object.entries(TEAM_ALIASES)) { const t = teamKey.get(target); if (t?.length === 1 && !teamKey.has(alias)) addT(alias, t[0]); }
  const links: Link[] = [], ambiguous: string[] = [];
  const uniq = <T>(a: T[] | undefined) => (a && a.length === 1 ? a[0] : null);
  for (const e of entities) {
    const k = normKeep(e), b = normBare(e); if (!k) continue;
    const t = teamKey.get(k);
    if (t) { if (t.length === 1) links.push({ entity: e, kind: "team", id: t[0].team_id, name: t[0].name, method: k === normKeep(t[0].name) ? "team_name" : "team_nickname" }); else ambiguous.push(e); continue; }
    const hasSuffix = k !== b;
    // a bare name that several registry rows share once suffixes are ignored ("gary payton" = II or Sr.) is ambiguous even if one row matches exactly
    if (!hasSuffix && (bare.get(b)?.length ?? 0) > 1) { ambiguous.push(e); continue; }
    let p = uniq(keep.get(k)); if (p) { links.push({ entity: e, kind: "player", id: p.player_id, name: p.name, method: "name" }); continue; }
    if (keep.get(k)?.length) { ambiguous.push(e); continue; }
    // no suffix in the registry name but one in the entity (or the reverse): fall back to the bare name only when exactly one registry player carries it
    const bc = bare.get(b);
    if (bc?.length === 1) { links.push({ entity: e, kind: "player", id: bc[0].player_id, name: bc[0].name, method: "name_no_suffix" }); continue; }
    if (bc && bc.length > 1) { ambiguous.push(e); continue; }
    // nickname + surname: "steph curry" -> Stephen Curry. Needs a unique registry player whose first name is on the nickname's list and whose rest of name matches.
    const w = b.split(" "); const full = NICKNAMES[w[0]];
    if (full && w.length >= 2) {
      const rest = w.slice(1).join(" ");
      const c = players.filter(p => { const q = normBare(p.name).split(" "); return full.includes(q[0]) && q.slice(1).join(" ") === rest && (!hasSuffix || normKeep(p.name).endsWith(k.slice(w[0].length))); });
      const u = uniq(c); if (u) links.push({ entity: e, kind: "player", id: u.player_id, name: u.name, method: "nickname" }); else if (c.length > 1) ambiguous.push(e);
    }
  }
  return { links, ambiguous };
}
