/** The confirmed name list in the database: filled from the stats database (NBA players and teams, refreshed daily from ESPN) and src/nameseed.ts, and used to link every mention.
 *  A mention is saved as a key of `names`, as a topic, or as unsure. The database refuses anything else (migrations/0017_names.sql). */
import type { Env } from "./ingest";
import { getSetting, setSetting } from "./jobs";
import { caught } from "./log";
import { findPeople, type Found } from "./namefind";
import { bareOf, buildIndex, certain, holdOut, matchNames, nameKey, nameNorm, OFTEN, SHORT_FIRST, type Match, type Mention, type NameIndex, type NameKind, type NameRow, type Passage } from "./names";
import { ORGS, PEOPLE, SPELLINGS, TOPICS, VOICES } from "./nameseed";

type Q = (sql: string, args?: unknown[]) => Promise<any[]>;
const qOf = (db: D1Database): Q => async (sql, a = []) => (await db.prepare(sql).bind(...a).all<any>()).results;
const chunks = <T>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

// ---------- the list ----------
export interface Wanted { name: string; note: string; kind: NameKind; birth: number | null; role: string | null; active: number; team: string | null; stats: number | null; proof: string }
export interface Saved { key: string; name: string; kind: NameKind; birth_year: number | null; active: number; team: string | null; stats_id: number | null; proof: string }
export interface StatsPlayer { player_id: number; name: string; espn_id: string | null; nba_id: string | null; birth_date: string | null; team_espn_id: string | null; active: number }
export interface StatsTeam { team_id: number; name: string; espn_id: string }

const proofOf = (p: string) => (/^Q\d+$/.test(p) ? "wikidata:" + p : p);
const lines = (s: string) => s.split("\n").filter(Boolean).map((l) => l.split("|"));
/** One episode can credit several people, so those proofs only count together with the name. */
const idOf = (w: { proof: string; name: string; kind: string }) => (/^(item|https|list):/.test(w.proof) ? `${w.proof}|${nameNorm(w.name)}` : w.kind + w.proof);

export function wanted(players: StatsPlayer[], teams: StatsTeam[]): Wanted[] {
  const team = new Map(teams.map((t) => [t.espn_id, nameKey(t.name)]));
  const out: Wanted[] = teams.map((t) => ({ name: t.name, note: "", kind: "team", birth: null, role: null, active: 1, team: null, stats: t.team_id, proof: "espn:" + t.espn_id }));
  for (const p of [...players].sort((a, b) => b.active - a.active || a.player_id - b.player_id)) if (p.espn_id || p.nba_id)
    out.push({ name: p.name, note: "", kind: "person", birth: p.birth_date ? +p.birth_date.slice(0, 4) : null, role: "player", active: p.active ? 1 : 0, team: p.active ? team.get(p.team_espn_id ?? "") ?? null : null, stats: p.player_id, proof: p.espn_id ? "espn:" + p.espn_id : "nba:" + p.nba_id });
  for (const [full, y, proof, role] of lines(PEOPLE)) { const m = full.match(/^(.*) \((.*)\)$/); out.push({ name: m ? m[1] : full, note: m ? m[2] : "", kind: "person", birth: +y || null, role: role || null, active: 0, team: null, stats: null, proof: proofOf(proof) }); }
  for (const [kind, name] of lines(ORGS)) out.push({ name, note: "", kind: kind as NameKind, birth: null, role: null, active: 1, team: null, stats: null, proof: "list:" + kind });
  return out;
}
/** What to add and what to change. A key never changes: a second person with the same name gets a key with something that tells them apart. */
export function planList(want: Wanted[], have: Saved[]): { add: (Saved & { role: string | null })[]; change: Saved[]; left: string[] } {
  const keys = new Set(have.map((h) => h.key)), byStats = new Map(have.filter((h) => h.stats_id != null).map((h) => [h.kind + h.stats_id, h])), byId = new Map(have.map((h) => [idOf(h), h])), byNorm = new Map<string, Saved[]>();
  for (const h of have) byNorm.set(nameNorm(h.name), [...(byNorm.get(nameNorm(h.name)) ?? []), h]);
  const add: (Saved & { role: string | null })[] = [], change = new Map<string, Saved>(), left: string[] = [];
  for (const w of want) {
    let h = (w.stats != null ? byStats.get(w.kind + w.stats) : undefined) ?? byId.get(idOf(w));
    // a college player or prospect on the list who has now joined the league: same name, and nothing says they are two people
    if (!h && w.stats != null && w.active) h = byNorm.get(nameNorm(w.name))?.find((x) => x.kind === w.kind && x.stats_id == null && !x.key.includes("(") && !x.proof.startsWith("nba:") && w.birth != null && x.birth_year != null && Math.abs(x.birth_year - w.birth) <= 1);
    if (h) {
      if (w.stats != null && (h.stats_id !== w.stats || h.active !== w.active || h.team !== w.team || (h.birth_year ?? null) !== (w.birth ?? h.birth_year ?? null))) { const n = { ...h, stats_id: w.stats, active: w.active, team: w.team, birth_year: w.birth ?? h.birth_year }; change.set(h.key, n); }
      continue;
    }
    const base = nameKey(w.name); let key = w.note ? `${base} (${w.note})` : base;
    if (keys.has(key)) key = `${base} (${w.birth && !keys.has(`${base} (${w.birth})`) ? w.birth : w.proof.toLowerCase()})`;
    if (keys.has(key)) { left.push(`${w.name} ${w.proof}`); continue; }
    const n = { key, name: w.name, kind: w.kind, birth_year: w.birth, active: w.active, team: w.team, stats_id: w.stats, proof: w.proof, role: w.role };
    keys.add(key); add.push(n); byId.set(idOf(n), n); byNorm.set(nameNorm(w.name), [...(byNorm.get(nameNorm(w.name)) ?? []), n]);
  }
  return { add, change: [...change.values()], left };
}
/** Every spelling and the key it means. A spelling that is somebody's own name in full is still allowed: it was picked by hand ("rob williams" is Robert Williams III). */
export function planSpellings(have: { key: string; name: string; kind: string; active: number }[]): { rows: { spelling: string; key: string }[]; unknown: string[] } {
  const byNorm = new Map<string, string>(), rows = new Map<string, string>(), unknown: string[] = [];
  for (const h of [...have].sort((a, b) => +a.key.includes("(") - +b.key.includes("(") || b.active - a.active)) if (!byNorm.has(nameNorm(h.name))) byNorm.set(nameNorm(h.name), h.key);
  const put = (s: string, name: string) => { const k = byNorm.get(nameNorm(name)); if (k) rows.set(nameNorm(s), k); else unknown.push(name); };
  for (const [, name, alts] of lines(ORGS)) for (const s of (alts ?? "").split(";").filter(Boolean)) put(s, name);
  for (const l of SPELLINGS.split("\n").filter(Boolean)) { const [name, alts] = l.split("="); for (const s of alts.split(";").filter(Boolean)) put(s, name); }
  return { rows: [...rows].map(([spelling, key]) => ({ spelling, key })), unknown: [...new Set(unknown)] };
}

const ADD = `INSERT INTO names (key, name, norm, bare, kind, birth_year, role, active, team, stats_id, proof)
  SELECT value->>'key', value->>'name', value->>'norm', value->>'bare', value->>'kind', value->>'birth_year', value->>'role', value->>'active', value->>'team', value->>'stats_id', value->>'proof' FROM json_each(?) WHERE true ON CONFLICT DO NOTHING`;
/** Bring the list up to date. Safe to run again at any time: it only adds people and updates who plays where. */
export async function syncNames(env: Env): Promise<{ total: number; added: number; changed: number; spellings: number; new_spellings: number; left: string[]; unknown: string[] }> {
  if (!env.STATS_DB) throw new Error("no stats database");
  const kb = qOf(env.DB), st = qOf(env.STATS_DB);
  const [players, teams, have] = await Promise.all([st("SELECT player_id, name, espn_id, nba_id, birth_date, team_espn_id, active FROM players"), st("SELECT team_id, name, espn_id FROM teams"), kb("SELECT key, name, kind, birth_year, active, team, stats_id, proof FROM names")]) as [StatsPlayer[], StatsTeam[], Saved[]];
  if (players.length < 300 || teams.length !== 30) throw new Error(`stats registry looks incomplete (${players.length} players, ${teams.length} teams)`);
  const p = planList(wanted(players, teams), have);
  for (const c of chunks(p.add.map((r) => { const norm = nameNorm(r.name); return { ...r, norm, bare: r.kind === "person" ? bareOf(norm) : norm }; }), 500)) await kb(ADD, [JSON.stringify(c)]);
  for (const c of chunks(p.change, 80)) await env.DB.batch(c.map((r) => env.DB.prepare("UPDATE names SET stats_id = ?, active = ?, team = ?, birth_year = ? WHERE key = ?").bind(r.stats_id, r.active, r.team, r.birth_year, r.key)));
  const all = [...have, ...p.add], nick = teams.flatMap((t) => { const w = nameNorm(t.name).split(" "), k = all.find((x) => x.kind === "team" && x.stats_id === t.team_id)?.key; return k ? [{ spelling: w[w.length - 1], key: k }, ...(w.length > 2 ? [{ spelling: w.slice(-2).join(" "), key: k }] : [])] : []; });
  const s = planSpellings(all), byHand = new Set(s.rows.map((r) => r.spelling)), rows = [...nick.filter((r) => !byHand.has(r.spelling)), ...s.rows];
  let fresh = 0;
  for (const c of chunks(rows, 500)) fresh += (await kb("INSERT INTO name_spellings (spelling, key) SELECT value->>'spelling', value->>'key' FROM json_each(?) WHERE true ON CONFLICT (spelling) DO UPDATE SET key = excluded.key WHERE key <> excluded.key RETURNING spelling", [JSON.stringify(c)])).length;
  ixCache = null;
  return { total: all.length, added: p.add.length, changed: p.change.length, spellings: rows.length, new_spellings: fresh, left: p.left, unknown: s.unknown };
}

// ---------- looking a name up ----------
export interface Known { key: string; name: string; kind: NameKind; stats_id: number | null }
/** Who a full name, nickname or known spelling means, or null. Always null until the library is switched to confirmed names, so callers fall back to searching the text. */
export async function keyFor(q: Q, text: string): Promise<Known | null> {
  const norm = nameNorm(text); if (!norm) return null;
  const w = norm.split(" "), alts = [norm, ...(w.length > 1 ? SHORT_FIRST[w[0]] ?? [] : []).map((f) => [f, ...w.slice(1)].join(" "))];
  let rows: (Known & { active: number; norm: string; spelt: number })[];
  try {
    rows = await q(`SELECT n.key, n.name, n.kind, n.stats_id, n.active, n.norm, EXISTS (SELECT 1 FROM name_spellings s WHERE s.spelling = ?1 AND s.key = n.key) spelt, (SELECT count(who) FROM (SELECT who FROM position_entities LIMIT 1)) live
      FROM names n WHERE n.key IN (SELECT key FROM name_spellings WHERE spelling = ?1) OR n.norm IN (SELECT value FROM json_each(?2)) OR n.bare IN (SELECT value FROM json_each(?2))`, [norm, JSON.stringify(alts)]);
  } catch { return null; }
  const one = <T,>(a: T[]) => (a.length === 1 ? a[0] : null), full = rows.filter((r) => nameNorm(r.name) === norm);
  return one(rows.filter((r) => r.spelt)) ?? one(full.filter((r) => r.active)) ?? (full.length ? one(full) : null) ?? one(rows.filter((r) => r.active)) ?? one(rows);
}
/** The teams a confirmed player was on, season by season, so an old take is read with the right team in mind. "2025-26 New Orleans Pelicans; 2026-27 Brooklyn Nets, New Orleans Pelicans". Null when there is no record. */
export async function teamHistory(env: Env, statsId: number, seasons = 6): Promise<string | null> {
  if (!env.STATS_DB) return null;
  const by = new Map<string, string[]>();
  for (const r of await qOf(env.STATS_DB)("SELECT p.season s, t.name n FROM player_teams p JOIN teams t ON t.team_id = p.team_id WHERE p.player_id = ? ORDER BY p.season, t.name", [statsId])) by.set(r.s, [...(by.get(r.s) ?? []), r.n]);
  return by.size ? [...by].slice(-seasons).map(([s, n]) => `${s} ${n.join(", ")}`).join("; ") : null;
}
/** Has the library been switched to confirmed names? */
export const namesLive = async (env: Env): Promise<boolean> => { try { await env.DB.prepare("SELECT who FROM position_entities LIMIT 0").all(); return true; } catch { return false; } };

// ---------- linking mentions ----------
let ixCache: { at: number; db: D1Database; ix: NameIndex } | null = null;
const tableAt = async (env: Env, name: string) => !!(await env.DB.prepare("SELECT 1 x FROM sqlite_master WHERE type = 'table' AND name = ?").bind(name).first());
/** Each current player's teams by season, from the stats database (player_teams). */
async function seasonTeams(env: Env, names: any[]): Promise<NameIndex["seasons"]> {
  const out: NameIndex["seasons"] = new Map(), byId = (kind: string) => new Map(names.filter((n) => n.kind === kind && n.stats_id != null).map((n) => [n.stats_id as number, n.key as string])), who = byId("person"), team = byId("team");
  for (const r of await qOf(env.STATS_DB!)("SELECT t.player_id p, t.team_id t, t.season s FROM player_teams t JOIN players p ON p.player_id = t.player_id WHERE p.active = 1")) {
    const k = who.get(r.p), t = team.get(r.t); if (!k || !t) continue;
    const by = out.get(k) ?? new Map<number, Set<string>>(), y = +String(r.s).slice(0, 4); by.set(y, (by.get(y) ?? new Set<string>()).add(t)); out.set(k, by);
  }
  return out;
}
export async function nameIndex(env: Env): Promise<NameIndex> {
  if (ixCache && ixCache.db === env.DB && Date.now() - ixCache.at < 600_000) return ixCache.ix;
  const q = qOf(env.DB), live = await namesLive(env);
  const [names, sp, often, off] = await Promise.all([q("SELECT key, name, kind, active, team, stats_id FROM names"), q("SELECT spelling, key FROM name_spellings"),
    q(`SELECT e.${live ? "heard" : "entity"} t, json_group_array(DISTINCT p.item_id) items FROM position_entities e JOIN positions p ON p.id = e.position_id GROUP BY 1`), getSetting(env, "names_exact_only")]);
  if (names.length < 1000) throw new Error(`the name list looks incomplete (${names.length} names)`);
  const ix = buildIndex(names as NameRow[], sp as { spelling: string; key: string }[], TOPICS.split(";")), heard = new Map<string, Set<number>>();
  for (const r of often) { const k = nameNorm(r.t), s = heard.get(k) ?? new Set<number>(); for (const i of JSON.parse(r.items)) s.add(i); heard.set(k, s); }
  for (const [k, s] of heard) if (s.size >= OFTEN) ix.frequent.add(k);
  ix.exactOnly = off === "1";
  if ((await getSetting(env, "names_dated")) === "on") ix.seasons = await seasonTeams(env, names);
  ixCache = { at: Date.now(), db: env.DB, ix };
  return ix;
}
/** "Locked On Rockets" -> the Rockets' key; null for a show about the whole league. */
export function teamOfShow(show: string, ix: NameIndex): string | null {
  const w = nameNorm(show).split(" "), hit = new Set<string>();
  for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= w.length; i++) { const t = w.slice(i, i + n).join(" "), k = ix.spell.get(t) ?? ix.byNorm.get(t)?.[0]?.key, r = k ? ix.byKey.get(k) : undefined; if (r?.kind === "team") hit.add(r.key); }
  return hit.size === 1 ? [...hit][0] : null;
}

export interface Heard { position_id: number; heard: string; raw: string | null; role: string; inferred?: number }
const RANK: Record<string, number> = { primary: 0, compared: 1, context: 2 };
export const rowOf = (h: Heard, m: Match) => ({ position_id: h.position_id, heard: h.heard, raw: h.raw, role: h.role, inferred: h.inferred ?? 0, who: "who" in m ? m.who : null, topic: "tag" in m ? 1 : 0, how: "who" in m ? m.how : "tag" in m ? "topic" : m.why });
/** Two mentions of one person in a take become one row: the main role wins. Any other refusal by the database is an error, never skipped. */
const saveRows = (env: Env, table: string, rows: ReturnType<typeof rowOf>[]): D1PreparedStatement[] => chunks([...rows].sort((a, b) => RANK[a.role] - RANK[b.role]), 400).map((c) => env.DB.prepare(`INSERT INTO ${table} (position_id, who, topic, heard, role, inferred, raw_mention, how)
  SELECT value->>'position_id', value->>'who', value->>'topic', value->>'heard', value->>'role', value->>'inferred', value->>'raw', value->>'how' FROM json_each(?) WHERE true ON CONFLICT DO NOTHING`).bind(JSON.stringify(c)));

/** The names of one freshly extracted passage, ready to save. The rest of the episode counts as evidence too. */
export async function saveMentions(env: Env, itemId: number, ms: Heard[]): Promise<D1PreparedStatement[]> {
  if (!ms.length) return [];
  const ix = await nameIndex(env), show = await env.DB.prepare("SELECT s.name, i.published_at day FROM items i JOIN sources s ON s.id = i.source_id WHERE i.id = ?").bind(itemId).first<{ name: string; day: string }>();
  const item = new Set((await qOf(env.DB)("SELECT DISTINCT e.who FROM position_entities e JOIN positions p ON p.id = e.position_id WHERE p.item_id = ? AND e.how IN ('exact','spelling')", [itemId])).map((r) => r.who as string));
  const r = matchNames(ms.map((m) => ({ text: m.heard, raw: m.raw })), { item, showTeam: teamOfShow(show?.name ?? "", ix), on: show?.day }, ix);
  return saveRows(env, "position_entities", ms.map((m, i) => rowOf(m, r[i])));
}

interface Row extends Heard { block: number; item: number; show: string; day: string | null; who?: string | null }
/** Whole episodes at once: passages with their evidence. */
function passages(rows: Row[], ix: NameIndex): (Passage & { rows: Row[] })[] {
  const by = new Map<number, Row[]>(), items = new Map<number, Set<string>>();
  for (const r of rows) by.set(r.block, [...(by.get(r.block) ?? []), r]);
  const ms = (rs: Row[]): Mention[] => rs.map((r) => ({ text: r.heard, raw: r.raw }));
  for (const rs of by.values()) { const s = items.get(rs[0].item) ?? new Set<string>(); for (const k of certain(ms(rs), ix)) s.add(k); items.set(rs[0].item, s); }
  return [...by.values()].map((rs) => ({ rows: rs, ms: ms(rs), item: items.get(rs[0].item)!, showTeam: teamOfShow(rs[0].show, ix), on: rs[0].day }));
}
const READ = (table: string, cols: string) => `SELECT e.position_id, ${cols}, e.role, e.inferred, p.block_id block, p.item_id item, p.said_at day, s.name show FROM ${table} e JOIN positions p ON p.id = e.position_id JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id`;
const OLD = "e.entity heard, e.raw_mention raw", NEW = "e.heard, e.raw_mention raw, e.who";

/** Link a few more episodes from the old table into the new one. Works before the switch (filling the copy) and after it (picking up anything saved in between). */
export async function relinkSome(env: Env, items = 25): Promise<{ left: number; done: number }> {
  const live = await namesLive(env), from = live ? "position_entities_old" : "position_entities", to = live ? "position_entities" : "position_entities_next";
  if (!(await tableAt(env, from))) return { left: 0, done: 0 };
  const q = qOf(env.DB), todo = (await q(`SELECT DISTINCT p.item_id id FROM positions p WHERE EXISTS (SELECT 1 FROM ${from} o WHERE o.position_id = p.id) AND NOT EXISTS (SELECT 1 FROM ${to} n WHERE n.position_id = p.id)`)).map((r) => r.id as number);
  if (!todo.length) return { left: 0, done: 0 };
  const ix = await nameIndex(env), now = todo.slice(0, items), rows = (await q(`${READ(from, OLD)} WHERE p.item_id IN (SELECT value FROM json_each(?))`, [JSON.stringify(now)])) as Row[];
  const out = passages(rows, ix).flatMap((p) => { const r = matchNames(p.ms, p, ix); return p.rows.map((x, i) => rowOf(x, r[i])); });
  for (const s of saveRows(env, to, out)) await s.run();
  return { left: todo.length - now.length, done: now.length };
}
/** Before the switch: is the copy complete, and is it better? Every number is compared with the old links. */
export async function relinkReport(env: Env) {
  const live = await namesLive(env), T = live ? "position_entities" : "position_entities_next", O = live ? "position_entities_old" : "position_entities", q = qOf(env.DB), one = async (sql: string) => (await q(sql))[0]?.n as number;
  const [mentions, copied, missing, lostMain, how, moved] = await Promise.all([
    one(`SELECT COUNT(*) n FROM ${O}`), one(`SELECT COUNT(*) n FROM ${T}`),
    one(`SELECT COUNT(DISTINCT position_id) n FROM ${O} o WHERE NOT EXISTS (SELECT 1 FROM ${T} n WHERE n.position_id = o.position_id)`),
    one(`SELECT COUNT(DISTINCT position_id) n FROM ${O} o WHERE role = 'primary' AND NOT EXISTS (SELECT 1 FROM ${T} n WHERE n.position_id = o.position_id AND n.role = 'primary')`),
    q(`SELECT CASE WHEN who IS NULL AND topic = 0 THEN 'unsure' ELSE how END h, COUNT(*) n FROM ${T} GROUP BY 1 ORDER BY 2 DESC`),
    q(`SELECT heard, who, how, COUNT(*) n FROM ${T} WHERE who IS NOT NULL AND who <> heard GROUP BY 1, 2, 3 ORDER BY n DESC LIMIT 60`)]);
  const n = Object.fromEntries(how.map((r) => [r.h, r.n])) as Record<string, number>, names = copied - (n.topic ?? 0);
  return { at: new Date().toISOString(), mentions, copied, missing, lost_main_subject: lostMain, linked_share: Math.round((1000 * (names - (n.unsure ?? 0))) / Math.max(1, names)) / 10, how: n, moved: moved.map((r) => `${r.heard} > ${r.who} (${r.how}) ${r.n}`) };
}

/** Try the unsure ones again, after the list has grown. */
export async function retryUnsure(env: Env): Promise<{ tried: number; linked: number }> {
  const q = qOf(env.DB), ix = await nameIndex(env), ids = (await q("SELECT DISTINCT p.item_id id FROM position_entities e JOIN positions p ON p.id = e.position_id WHERE e.who IS NULL AND e.topic = 0")).map((r) => r.id as number);
  let tried = 0, linked = 0;
  for (const c of chunks(ids, 40)) {
    const rows = (await q(`${READ("position_entities", NEW).replace("SELECT ", "SELECT e.topic, ")} WHERE p.item_id IN (SELECT value FROM json_each(?))`, [JSON.stringify(c)])) as (Row & { topic: number })[], up: D1PreparedStatement[] = [];
    for (const p of passages(rows, ix)) { const r = matchNames(p.ms, p, ix); p.rows.forEach((x, i) => {
      const m = r[i]; if (x.who || (x as Row & { topic: number }).topic) return; tried++;
      // already named in the same take: the unsure copy stays as it is
      if (!("who" in m) || p.rows.some((y) => y.position_id === x.position_id && y.who === m.who)) return;
      linked++; up.push(env.DB.prepare("UPDATE OR IGNORE position_entities SET who = ?, how = ? WHERE position_id = ? AND heard = ? AND who IS NULL AND topic = 0").bind(m.who, m.how, x.position_id, x.heard));
    }); }
    for (const b of chunks(up, 80)) await env.DB.batch(b);
  }
  return { tried, linked };
}

/** Before teams by season are used: what they would change. Writes nothing but the report. */
export async function datedReport(env: Env) {
  const q = qOf(env.DB), old = { ...(await nameIndex(env)), seasons: new Map() }, ix = { ...old, seasons: await seasonTeams(env, await q("SELECT key, kind, stats_id FROM names WHERE stats_id IS NOT NULL")) }, n = { same: 0, now_linked: 0, now_unsure: 0, other_person: 0 }, what = new Map<string, number>();
  const ids = (await q("SELECT DISTINCT p.item_id id FROM position_entities e JOIN positions p ON p.id = e.position_id WHERE e.topic = 0 AND (e.who IS NULL OR e.how IN ('sound','surname'))")).map((r) => r.id as number);
  for (const c of chunks(ids, 40)) for (const p of passages((await q(`${READ("position_entities", NEW)} WHERE p.item_id IN (SELECT value FROM json_each(?))`, [JSON.stringify(c)])) as Row[], ix)) {
    const a = matchNames(p.ms, p, old), b = matchNames(p.ms, p, ix); a.forEach((x, i) => {
      const was = "who" in x ? x.who : null, is = "who" in b[i] ? (b[i] as { who: string }).who : null; if (was === is) { n.same++; return; }
      n[!was ? "now_linked" : !is ? "now_unsure" : "other_person"]++; const k = `${p.ms[i].text}: ${was ?? "unsure"} > ${is ?? "unsure"} (${String(p.on).slice(0, 7)}, item ${p.rows[0].item})`; what.set(k, (what.get(k) ?? 0) + 1); });
  }
  const week = (await q(`${READ("position_entities", NEW)} WHERE p.said_at >= ? AND p.variant = 'main'`, [new Date(Date.now() - 8 * 86400_000).toISOString().slice(0, 10)])) as Row[], h = [old, ix].map((x) => { const r = holdOut(passages(week, x), x); return { n: r.n, wrong: r.wrong, guessed: r.guessed, worst: r.worst.slice(0, 4) }; });
  return { at: new Date().toISOString(), players: ix.seasons.size, ...n, holdout_before: h[0], holdout_after: h[1], what: [...what].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} x${v}`) };
}

/** Nobody is named: a role label on a show, or a source the speaker kept anonymous. */
const ROLE = /^(guest [a-z]$|(unknown|emergency pod|scouts)$)|news read|^(nba|knicks|rockets|warriors|lakers|clipper|celtics|toronto|patreon|eastern conference|western conference|competition) (people|fans|voters|players|teams|executives|scouts|front|committee|broadcast|guests)/i;
/** Who a speaker label or a credited source is. Exact names and known spellings only: there is no passage to back up a guess. */
export function voiceOf(label: string, part: string, ix: NameIndex): { who: string | null; how: string } {
  const hand = VOICES[label]; if (hand && part === "speaker") { const k = ix.byNorm.get(nameNorm(hand))?.[0]?.key; if (k) return { who: k, how: "by hand" }; }
  // the writer, not the old player with his name: only a voice on a show is matched to somebody marked as a writer or host
  const marked = part === "speaker" ? (ix.byNorm.get(nameNorm(label)) ?? []).filter((p) => /\((writer|host)\)$/.test(p.key)) : []; if (marked.length === 1) return { who: marked[0].key, how: "exact" };
  if (/^[a-z]/.test(label) || ROLE.test(label)) return { who: null, how: "unnamed" };
  const [m] = matchNames([{ text: label, raw: label }], { item: new Set() }, ix);
  return "who" in m ? { who: m.who, how: m.how } : { who: null, how: "tag" in m ? "not a name" : m.why };
}
export async function linkVoices(env: Env): Promise<{ total: number; linked: number; unnamed: number; unsure: string[] }> {
  const ix = await nameIndex(env), all = (await qOf(env.DB)("SELECT label, part, who, how FROM voices")) as { label: string; part: string; who: string | null; how: string }[], up: D1PreparedStatement[] = [];
  for (const v of all) { const r = voiceOf(v.label, v.part, ix); if (r.who === v.who && r.how === v.how) continue; Object.assign(v, r); up.push(env.DB.prepare("UPDATE voices SET who = ?, how = ? WHERE label = ? AND part = ?").bind(r.who, r.how, v.label, v.part)); }
  for (const c of chunks(up, 80)) await env.DB.batch(c);
  return { total: all.length, linked: all.filter((v) => v.who).length, unnamed: all.filter((v) => v.how === "unnamed").length, unsure: all.filter((v) => !v.who && v.how !== "unnamed").map((v) => `${v.label} (${v.part})`) };
}
/** Of these labels, the ones nobody has confirmed. Empty until the table exists. */
export async function unconfirmed(env: Env, labels: (string | null)[]): Promise<Set<string>> {
  try { return new Set((await qOf(env.DB)("SELECT part || ':' || label k FROM voices WHERE who IS NULL AND label IN (SELECT value FROM json_each(?))", [JSON.stringify([...new Set(labels.filter(Boolean))])])).map((r) => r.k as string)); } catch { return new Set(); }
}

export interface NamesCheck { at: string; n: number; wrong_share: number; guessed_share: number; problems: string[]; worst: [string, number][]; often: string[] }
/** Daily: the hold-out test on the last week, retired players who are suddenly everywhere, and names heard often that are on nobody's list. */
export async function checkNames(env: Env, now = new Date()): Promise<NamesCheck> {
  const q = qOf(env.DB), ix = await nameIndex(env), day = (n: number) => new Date(now.getTime() - n * 86400_000).toISOString().slice(0, 10);
  const rows = (await q(`${READ("position_entities", NEW)} WHERE p.said_at >= ? AND p.variant = 'main'`, [day(8)])) as Row[], h = holdOut(passages(rows, { ...ix, exactOnly: false }), { ...ix, exactOnly: false }), problems: string[] = [];
  const share = (x: number) => (h.n ? x / h.n : 0);
  if (h.n >= 300 && share(h.wrong) > 0.01) problems.push(`with the right person taken off the list, ${(100 * share(h.wrong)).toFixed(1)}% of names went to somebody else (limit 1%): ${h.worst.slice(0, 3).map((w) => w[0]).join("; ")}`);
  const pause = h.n >= 300 && share(h.guessed) > 0.01, was = await getSetting(env, "names_exact_only");
  if (pause !== (was === "1") && h.n >= 300) { await setSetting(env, "names_exact_only", pause ? "1" : "0"); ixCache = null; }
  if (pause) problems.push("linking by sound is paused until this passes");
  // "Troy Murphy" (retired 2012) was Trey Murphy III 98 times
  const spike = await q(`SELECT e.who, SUM(p.said_at >= ?1) recent, COUNT(DISTINCT CASE WHEN p.said_at < ?1 THEN p.item_id END) before FROM position_entities e JOIN positions p ON p.id = e.position_id JOIN names n ON n.key = e.who
    WHERE n.kind = 'person' AND n.active = 0 AND n.role IN ('player','P') AND p.variant = 'main' GROUP BY e.who HAVING recent >= 10 AND before <= 1`, [day(8)]);
  for (const s of spike) problems.push(`retired player ${s.who} suddenly has ${s.recent} mentions: probably somebody else`);
  const often = (await q("SELECT e.heard, COUNT(DISTINCT p.item_id) n FROM position_entities e JOIN positions p ON p.id = e.position_id WHERE e.who IS NULL AND e.topic = 0 AND instr(e.heard, ' ') GROUP BY 1 HAVING n >= ?1 ORDER BY n DESC LIMIT 20", [OFTEN])).map((r) => `${r.heard} ${r.n}`);
  return { at: now.toISOString(), n: h.n, wrong_share: share(h.wrong), guessed_share: share(h.guessed), problems, worst: h.worst, often };
}

// ---------- schedule ----------
const report = (env: Env, key: string, v: unknown) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(key, JSON.stringify(v)).run();
/** Once a week (Mondays, or the next day the job runs): look for people nobody typed in, and add the ones with proof. A failed search is tried again the next day. */
async function weeklyFind(env: Env, now: Date): Promise<number> {
  if ((await getSetting(env, "names_find")) !== "on") return 0;
  const last = await getSetting(env, "names_find_day"), days = last ? (now.getTime() - Date.parse(last)) / 86400_000 : 99; if (days < 6.5) return 0;
  try {
    const r = await findPeople(env, now); await addFound(env, r.add); await report(env, "names:found", r); await setSetting(env, "names_find_day", now.toISOString().slice(0, 10)); return r.add.length;
  } catch (e) { caught("weekly name search")(e); return 0; }
}
export async function addFound(env: Env, add: Found[]): Promise<void> {
  for (const c of chunks(add.map((f) => { const norm = nameNorm(f.name); return { key: nameKey(f.name), name: f.name, norm, bare: bareOf(norm), kind: "person", birth_year: f.birth, role: f.role, active: 0, team: null, stats_id: null, proof: f.proof }; }), 500)) await env.DB.prepare(ADD).bind(JSON.stringify(c)).run();
  ixCache = null;
}
/** Every minute, driven by jobs_settings names_job: "fill" makes the list and links the copy, then moves itself to "ready"; "on" is the daily upkeep after the switch. Anything else does nothing. */
export async function namesTick(env: Env, now = new Date()): Promise<void> {
  const job = await getSetting(env, "names_job");
  if (job === "fill") {
    if (!(await env.DB.prepare("SELECT 1 x FROM names LIMIT 1").first())) { await report(env, "names:list", await syncNames(env)); return; }
    for (const t0 = Date.now(); Date.now() - t0 < 40_000;) { const r = await relinkSome(env); if (r.left) continue; await report(env, "names:relink", await relinkReport(env)); await setSetting(env, "names_job", "ready"); return; }
    return;
  }
  if (job === "on") { // two one-off trials, asked for by hand: each writes a report and changes nothing else
    if ((await getSetting(env, "names_dated")) === "try") { await setSetting(env, "names_dated", "tried"); await report(env, "names:dated", await datedReport(env)); return; }
    if ((await getSetting(env, "names_find")) === "try") { await setSetting(env, "names_find", "tried"); await report(env, "names:found", await findPeople(env, now)); return; }
  }
  if (job !== "on" || now.getUTCHours() < 8 || !(await namesLive(env))) return;
  const day = now.toISOString().slice(0, 10); if ((await getSetting(env, "names_day")) === day) return;
  await setSetting(env, "names_day", day);
  const list = await syncNames(env), found = await weeklyFind(env, now), late = await relinkSome(env, 200), again = found || list.added || list.new_spellings || (await getSetting(env, "names_retry")) === "1" ? await retryUnsure(env) : null;
  await setSetting(env, "names_retry", "0");
  const voices = (await tableAt(env, "voices")) ? await linkVoices(env) : null;
  await report(env, "names:list", { at: now.toISOString(), ...list, found, late, again, voices }); await report(env, "names:check", await checkNames(env, now));
}
