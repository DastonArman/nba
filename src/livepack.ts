import { fold, FOLD_SQL } from "./answerpack";
/**
 * Evidence pack for the pregame read. Everything Haiku may use is fetched and formatted here, with an id per fact
 * ([T-HOU] team, [I-HOU] injuries, [P3] player, [L5] library take), so the model only synthesizes and the checker
 * can verify every number, name and quote against the ids each line cites.
 * No Worker bindings on purpose: the same code runs in the Worker and, bundled, in offline sample runs.
 */
export type Q = (sql: string, binds?: unknown[]) => Promise<any[]>;
type V = Record<string, number>;
export interface PackSide { espn_id: string; abbr: string; name: string; short: string; record: string }
export interface PackItem { id: string; side: "away" | "home" | null; kind: "team" | "injury" | "player" | "take"; text: string; speaker?: string; quote?: string; name?: string; show?: string; date?: string; link?: string | null }
export interface Pack { items: PackItem[]; stats_as_of: string | null; season: string; prev: string; league_ts: number | null; built_for: string }

const whole = (x: number) => Math.round(x);
const sgn = (x: number) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(whole(x));
const ord = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th");
const mon = (d: string) => (d ? new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "");
const fga = (x: V) => (x.FG2A ?? 0) + (x.FG3A ?? 0);
const tsPct = (x: V) => { const d = 2 * (fga(x) + 0.44 * (x.FTA ?? 0)); return d > 0 ? (100 * (x.Points ?? 0)) / d : null; };
const per75 = (x: V) => (x.OffPoss > 0 ? ((x.Points ?? 0) / x.OffPoss) * 75 : null);
function teamNums(own: V, opp: V) {
  const off = own.OffPoss > 0 ? (own.Points / own.OffPoss) * 100 : NaN, def = own.DefPoss > 0 ? (own.OpponentPoints / own.DefPoss) * 100 : NaN;
  const efg = (x: V) => (fga(x) > 0 ? ((x.FG2M + 1.5 * x.FG3M) / fga(x)) * 100 : NaN);
  const tov = (x: V) => { const d = fga(x) + 0.44 * x.FTA + x.Turnovers; return d > 0 ? (x.Turnovers / d) * 100 : NaN; };
  const ftr = (x: V) => (fga(x) > 0 ? (x.FTA / fga(x)) * 100 : NaN);
  return { net: off - def, off, def, efg: efg(own), tov: tov(own), oreb: (own.OffRebounds / (own.OffRebounds + opp.DefRebounds)) * 100, ftr: ftr(own),
    oefg: efg(opp), otov: tov(opp), dreb: (own.DefRebounds / (own.DefRebounds + opp.OffRebounds)) * 100, oftr: ftr(opp), games: own.GamesPlayed };
}
/** 1 = best. `hb` = higher is better. */
const rankOf = (all: number[], v: number, hb: boolean) => 1 + all.filter((x) => Number.isFinite(x) && (hb ? x > v : x < v)).length;

export function seasonFor(now: Date): { season: string; prev: string } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "numeric" }).formatToParts(now).map((x) => [x.type, x.value]));
  const start = +p.month >= 8 ? +p.year : +p.year - 1, s = (y: number) => `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  return { season: s(start), prev: s(start - 1) };
}
// Takes about hypotheticals, business or other teams' storylines rarely help a pregame read.
const SKIP_FACET = /protect|draft|mock|expansion|hypothetical|fantasy|trade|redraft|cap_space|cap space|salary|contract|free.?agen|deal|owner|oversight|media|broadcast|conference|alignment|fan|carrying|officiat|award|all.?star|mvp|rookie|tank|lottery|ranking_of_others|business/i;
// Topics that speak to how a team or player is actually playing go first.
const GOOD_FACET = /perform|eval|offen|defen|injur|rotation|coach|schedule|conten|impact|role|approach|season|shoot|rebound|lineup|matchup|usage|efficien|power.?rank|playoff|form|health|minutes|pace|turnover/i;
// Ratings say "Steve Jones Jr.", transcripts say "Steve Jones": compare names without the suffix (same rule as personKey in answerpack.ts).
const NAME = (col: string) => `replace(replace(replace(lower(${col}), ' jr.', ''), ' jr', ''), ' sr.', '')`;
// "Gold for basketball IQ": only the speaker's best tier, so the label stays short.
function ratedLabel(rated: unknown): string {
  if (!rated) return "";
  const xs = String(rated).split(",").map((x) => { const [rt, st] = x.split(" "); return { rt: rt.toLowerCase(), st }; });
  const best = xs.some((x) => x.rt === "gold") ? "gold" : "expert";
  return `, rated ${best === "gold" ? "Gold" : "Expert"} for ${xs.filter((x) => x.rt === best).map((x) => STRENGTH[x.st] ?? x.st).join(" and ")}`;
}
const STRENGTH: Record<string, string> = { iq: "basketball IQ", trade_cap: "trades and cap", insider: "insider news", off_court: "off-court", analytics: "analytics" };

export async function buildPack(qs: Q, qk: Q, g: { away: PackSide; home: PackSide }, now = new Date(), opts: { players?: number; takes?: number; sinceDays?: number } = {}): Promise<Pack> {
  const { season, prev } = seasonFor(now);
  const nPlayers = opts.players ?? 6, nTakes = opts.takes ?? 4, since = new Date(now.getTime() - (opts.sinceDays ?? 21) * 86400_000).toISOString().slice(0, 10);
  const items: PackItem[] = [];
  // ---- teams: ratings + four factors ranked among all 30 (PBPStats) ----
  const tt = await qs("SELECT t.espn_id, l.split, l.vals, s.source_as_of FROM stat_latest l JOIN teams t ON t.team_id = l.entity_id JOIN snapshots s ON s.snapshot_id = l.snapshot_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.season=? AND l.phase='regular' AND l.entity_kind='team'", [season]);
  const own = new Map<string, V>(), opp = new Map<string, V>(); let asOf: string | null = null;
  for (const r of tt) { (r.split === "team" ? own : opp).set(String(r.espn_id), JSON.parse(r.vals)); if (!asOf || r.source_as_of > asOf) asOf = r.source_as_of; }
  const nums = new Map<string, ReturnType<typeof teamNums>>();
  for (const [id, v] of own) { const o = opp.get(id); if (o) nums.set(id, teamNums(v, o)); }
  const col = (k: keyof ReturnType<typeof teamNums>) => [...nums.values()].map((n) => n[k] as number);
  const nT = nums.size;
  for (const s of ["away", "home"] as const) {
    const sd = g[s], n = nums.get(sd.espn_id);
    const r = (k: keyof ReturnType<typeof teamNums>, hb: boolean) => (n ? ord(rankOf(col(k), n[k] as number, hb)) : "n/a");
    items.push({ id: `T-${sd.abbr}`, side: s, kind: "team", text: n
      ? `${sd.name}: record ${sd.record || "n/a"} (ESPN). PBPStats, ${n.games} games, as of ${mon(asOf ?? "")}: net rating ${sgn(n.net)} (${r("net", true)} of ${nT}), offense ${whole(n.off)} (${r("off", true)}), defense ${whole(n.def)} (${r("def", false)}). Offense four factors: eFG ${whole(n.efg)}% (${r("efg", true)}), turnover rate ${whole(n.tov)}% (${r("tov", false)}), offensive rebounding ${whole(n.oreb)}% (${r("oreb", true)}), free throw rate ${whole(n.ftr)}% (${r("ftr", true)}). Defense: opponent eFG ${whole(n.oefg)}% (${r("oefg", false)}), forced turnovers ${whole(n.otov)}% (${r("otov", true)}), defensive rebounding ${whole(n.dreb)}% (${r("dreb", true)}), opponent free throw rate ${whole(n.oftr)}% (${r("oftr", false)}).${n.games < 10 ? " Under 10 games: team ratings are still noisy." : ""}`
      : `${sd.name}: record ${sd.record || "n/a"} (ESPN). No PBPStats team data stored.` });
  }
  // ---- injuries (ESPN, stored by nba-stats) ----
  const hurt = new Map<string, string>();
  for (const s of ["away", "home"] as const) {
    const rows = await qs("SELECT p.name, i.status, i.short_comment, i.last_seen FROM injury_latest i JOIN players p ON p.player_id = i.player_id WHERE p.team_espn_id = ? ORDER BY CASE i.status WHEN 'Out' THEN 0 ELSE 1 END, p.name", [g[s].espn_id]);
    for (const r of rows) hurt.set(String(r.name), String(r.status));
    items.push({ id: `I-${g[s].abbr}`, side: s, kind: "injury", text: rows.length ? `${g[s].abbr} injury report (ESPN, as of ${mon(rows[0].last_seen)}): ` + rows.slice(0, 6).map((r) => `${r.name} ${r.status}`).join("; ") + "." : `${g[s].abbr} injury report (ESPN): nobody listed.` });
  }
  // ---- players: top by minutes on the ESPN roster ----
  const all = await qs("SELECT vals FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND season=? AND phase='regular' AND split='player' AND entity_kind='player'", [season]);
  let lp = 0, ld = 0; for (const r of all) { const v = JSON.parse(r.vals) as V; lp += v.Points ?? 0; ld += 2 * (fga(v) + 0.44 * (v.FTA ?? 0)); }
  const leagueTs = ld > 0 ? (100 * lp) / ld : null;
  let pn = 0; const top: { side: "away" | "home"; name: string }[] = [];
  for (const s of ["away", "home"] as const) {
    const rows = await qs(`SELECT p.player_id, p.name, l.vals,
        (SELECT vals FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND season=? AND phase='regular' AND split='player' AND entity_kind='player' AND entity_id=p.player_id) prev,
        (SELECT vals FROM stat_latest WHERE source='dunksandthrees' AND dataset='epm' AND season=l.season AND entity_kind='player' AND entity_id=p.player_id) epm,
        (SELECT vals FROM stat_latest WHERE source='darko' AND dataset='dpm' AND season=l.season AND entity_kind='player' AND entity_id=p.player_id) dpm
      FROM players p JOIN stat_latest l ON l.entity_id = p.player_id AND l.entity_kind='player' AND l.source='pbpstats' AND l.dataset='totals' AND l.phase='regular' AND l.split='player' AND l.season = ?
      WHERE p.team_espn_id = ?`, [prev, season, g[s].espn_id]);
    const asOfs = await qs("SELECT source, MAX(source_as_of) d FROM snapshots WHERE source IN ('dunksandthrees','darko') AND status='ok' GROUP BY source");
    const dOf = (src: string) => mon(asOfs.find((x) => x.source === src)?.d ?? "");
    const ps = rows.map((r) => ({ r, v: JSON.parse(r.vals) as V })).filter((x) => (x.v.GamesPlayed ?? 0) >= 3).sort((a, b) => b.v.Minutes - a.v.Minutes).slice(0, nPlayers);
    for (const { r, v } of ps) {
      const ts = tsPct(v), p75 = per75(v), pv = r.prev ? (JSON.parse(r.prev) as V) : null, pts = pv ? tsPct(pv) : null, pp75 = pv ? per75(pv) : null;
      const epm = r.epm ? JSON.parse(r.epm).tot : null, dpm = r.dpm ? JSON.parse(r.dpm).dpm : null;
      const rel = (x: number | null) => (x != null && leagueTs != null ? ` (${sgn(x - leagueTs)} vs league)` : "");
      const parts = [`${r.name} (${g[s].abbr}): ${v.GamesPlayed} games, ${whole(v.Minutes / v.GamesPlayed)} min a game, ${whole(v.Minutes)} min total`,
        p75 != null ? `${whole(p75)} points per 75 possessions` : "", ts != null ? `true shooting ${whole(ts)}%${rel(ts)}` : "",
        `${whole((v.Rebounds ?? 0) / v.GamesPlayed)} reb and ${whole((v.Assists ?? 0) / v.GamesPlayed)} ast a game`,
        pv && (pv.GamesPlayed ?? 0) >= 10 ? `last season (${prev}): ${pp75 != null ? whole(pp75) + " per 75" : ""}${pts != null ? `, true shooting ${whole(pts)}%${rel(pts)}` : ""}` : `no full ${prev} season stored`,
        epm != null ? `EPM ${sgn(epm)} (Dunks & Threes, ${dOf("dunksandthrees")})` : "", dpm != null ? `DARKO DPM ${sgn(dpm)} (forward-looking estimate, ${dOf("darko")})` : "",
        v.Minutes < 500 ? "small sample" : "",
        hurt.has(r.name) ? `listed ${hurt.get(r.name)} on the ESPN injury report` : ""].filter(Boolean);
      items.push({ id: `P${++pn}`, side: s, kind: "player", name: r.name, text: parts.join("; ") + "." });
      if (hurt.get(r.name) !== "Out" && top.filter((t) => t.side === s).length < 3) top.push({ side: s, name: r.name });
    }
  }
  // ---- library takes: analyst positions on each team or its top 3 players, best-rated voices first ----
  let ln = 0;
  for (const s of ["away", "home"] as const) {
    const names = [g[s].name, ...top.filter((t) => t.side === s).map((t) => t.name)].map(fold);
    const rows = await qk(`SELECT p.id, p.item_id, p.speaker, p.facet, p.polarity, p.polarity_basis, p.centrality, p.summary, p.said_at, s.name show, i.url,
        (SELECT q.quote FROM position_quotes q WHERE q.position_id = p.id AND q.role = 'thesis' LIMIT 1) quote,
        (SELECT MIN(CASE lower(r.rating) WHEN 'gold' THEN 0 WHEN 'expert' THEN 1 ELSE 2 END) FROM source_ratings r WHERE ${NAME("r.person")} = ${NAME("p.speaker")}) tier,
        (SELECT group_concat(r.rating || ' ' || r.strength, ',') FROM source_ratings r WHERE ${NAME("r.person")} = ${NAME("p.speaker")} AND lower(r.rating) IN ('gold','expert')) rated
      FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id
      WHERE i.ep_status = 'live' AND p.variant = 'main' AND p.status != 'held' AND p.said_at >= ?
        AND +p.id IN (SELECT position_id FROM position_entities WHERE ${FOLD_SQL("lower(entity)")} IN (SELECT value FROM json_each(?)))
      ORDER BY COALESCE(tier, 2), CASE p.centrality WHEN 'headline' THEN 0 WHEN 'segment' THEN 1 ELSE 2 END, CASE p.polarity_basis WHEN 'firm' THEN 0 ELSE 1 END, p.said_at DESC LIMIT 60`, [since, JSON.stringify(names)]);
    const seen = new Set<string>(), perSpeaker = new Map<string, number>(); let took = 0;
    const good = (r: any) => (GOOD_FACET.test(String(r.facet ?? "")) ? 0 : 1);
    const ranked = rows.map((r, i) => ({ r, i })).sort((a, b) => (a.r.tier ?? 2) - (b.r.tier ?? 2) || good(a.r) - good(b.r) || a.i - b.i).map((x) => x.r);
    for (const r of ranked) {
      if (took >= nTakes) break;
      if (!r.speaker || SKIP_FACET.test(String(r.facet ?? "")) || SKIP_FACET.test(String(r.summary ?? ""))) continue;
      const key = `${r.item_id}|${r.speaker}|${r.facet}`, sp = perSpeaker.get(r.speaker) ?? 0;
      if (seen.has(key) || sp >= 2) continue;
      seen.add(key); perSpeaker.set(r.speaker, sp + 1); took++;
      const quote = r.quote ? String(r.quote).replace(/\s+/g, " ").slice(0, 240) : "";
      const stance = `${r.polarity_basis === "firm" ? "" : "leaning "}${r.polarity}`;
      items.push({ id: `L${++ln}`, side: s, kind: "take", speaker: r.speaker, show: r.show, date: mon(r.said_at), quote, link: r.url ?? null,
        text: `${r.speaker}, ${r.show}, ${mon(r.said_at)} (${stance}, topic: ${String(r.facet ?? "").replace(/_/g, " ")}${ratedLabel(r.rated)}): ${r.summary}${quote ? ` Quote: "${quote}"` : ""}` });
    }
  }
  if (!asOf) asOf = (await qs("SELECT MAX(source_as_of) d FROM snapshots WHERE source='pbpstats' AND season=? AND status='ok'", [season]))[0]?.d ?? null;
  return { items, stats_as_of: asOf, season, prev, league_ts: leagueTs == null ? null : whole(leagueTs), built_for: `${g.away.abbr} at ${g.home.abbr}` };
}

export function packText(p: Pack, g: { away: PackSide; home: PackSide }): string {
  const sec = (title: string, f: (i: PackItem) => boolean) => { const xs = p.items.filter(f); return xs.length ? `## ${title}\n${xs.map((i) => `[${i.id}] ${i.text}`).join("\n")}` : ""; };
  return [`Game: ${g.away.name} at ${g.home.name}. Season ${p.season}. League true shooting ${p.league_ts ?? "n/a"}%.`,
    sec("Teams", (i) => i.kind === "team"), sec("Injuries", (i) => i.kind === "injury"),
    sec(`${g.away.abbr} rotation (by minutes)`, (i) => i.kind === "player" && i.side === "away"), sec(`${g.home.abbr} rotation (by minutes)`, (i) => i.kind === "player" && i.side === "home"),
    sec("Library takes (last 3 weeks)", (i) => i.kind === "take")].filter(Boolean).join("\n\n");
}

/* ---------- the model's job ---------- */
export const READ_SCHEMA = {
  type: "object", additionalProperties: false, required: ["season", "storylines", "players"],
  properties: {
    season: { type: "array", items: { type: "object", additionalProperties: false, required: ["side", "text", "refs"], properties: { side: { type: "string", enum: ["away", "home"] }, text: { type: "string" }, refs: { type: "array", items: { type: "string" } } } } },
    storylines: { type: "array", items: { type: "object", additionalProperties: false, required: ["text", "refs"], properties: { text: { type: "string" }, refs: { type: "array", items: { type: "string" } } } } },
    players: { type: "array", items: { type: "object", additionalProperties: false, required: ["ref", "text"], properties: { ref: { type: "string" }, text: { type: "string" } } } },
  },
};

export const READ_SYSTEM = `You write the pregame read for one NBA game: what a sharp friend who follows the league would tell you in 30 seconds before tip. The reader knows basketball well. Every fact you use is in the evidence below, each with an id like [T-HOU], [I-HOU], [P3] or [L5]. Use nothing else: no stats, injuries, trades, history or roster facts from memory. A player is on the team the evidence lists him under, nothing else.

Write JSON:
1. season: one line per team (side "away" or "home"), max 22 words, refs = the ids you used. How the season is going and why, from the team's record, net rating rank and its standout four-factor ranks (best or worst). A rank is the strongest way to say it: "4th-best defense".
2. storylines: 2 or 3 lines, max 28 words each, refs required. Pick what makes tonight interesting, in this order of value:
   a. Who is out or questionable and what it changes (cite [I-..] and the player's [P..]).
   b. A clear matchup edge: one team's top-10 strength against the other's bottom-10 weakness on the same factor (for example offensive rebounding vs defensive rebounding).
   c. What the analysts are saying: use [L..] takes, naming the speaker and show in plain words ("Tim Legler on the ALL NBA Podcast"). Prefer Gold- and Expert-rated voices. When two takes disagree, say both. Report the take, do not stretch it, keep its hedge.
   d. A player clearly up or down from last season.
3. players: one line per [P..] item, max 14 words, ref = that id. How his season is going: scoring per 75 and true shooting vs league, and the change from last season when there is one. Mention EPM or DARKO only by name and source, never averaged, and only as context.

Rules from the analysts this reader trusts:
- Copy every number exactly as the evidence writes it. Never compute new numbers, never convert ranks to percentiles.
- Scoring = points per 75 plus true shooting vs league, not points per game.
- DARKO is a forward-looking talent estimate, not a verdict on this season. EPM and DARKO are separate models: never blend them.
- Under 500 minutes or under 10 games, say it is a small sample. Hot shooting may be luck: do not call it a new level.
- A single number is context, not the verdict.
- Quote a speaker only with words copied exactly from that take's Quote, in double quotes, at most 12 words.
- Plain words, whole numbers, no hype, no filler, no emojis, no em dashes. If the evidence is thin, write fewer lines rather than padding.`;

/* ---------- the checker: drops any line the evidence does not support ---------- */
const NUM = /[−+-]?\d+(?:\.\d+)?/g;
const numsIn = (s: string) => new Set((s.replace(/,(?=\d{3})/g, "").match(NUM) ?? []).map((x) => x.replace(/^[−+-]/, "")));
export interface Checked { season: { side: "away" | "home"; text: string; refs: string[] }[]; storylines: { text: string; refs: string[] }[]; players: { ref: string; name: string; text: string }[]; dropped: { where: string; text: string; why: string }[] }
export function checkRead(out: any, p: Pack): Checked {
  const byId = new Map(p.items.map((i) => [i.id, i]));
  const dropped: Checked["dropped"] = [];
  const ok = (where: string, text: string, refs: string[]): boolean => {
    const why = (() => {
      if (!text.trim()) return "empty";
      if (!refs.length) return "no evidence cited";
      const bad = refs.filter((r) => !byId.has(r)); if (bad.length) return `unknown ref ${bad.join(",")}`;
      const cited = refs.map((r) => byId.get(r)!), pool = cited.map((c) => c.text).join(" ");
      const have = numsIn(pool), extra = [...numsIn(text)].filter((n) => !have.has(n)); if (extra.length) return `number not in cited evidence: ${extra.join(",")}`;
      for (const c of cited) if (c.kind === "take" && c.speaker && !text.toLowerCase().includes(c.speaker.split(" ").pop()!.toLowerCase())) return `cites ${c.id} without naming ${c.speaker}`;
      for (const m of text.matchAll(/["“]([^"”]{4,})["”]/g)) { const qt = m[1].toLowerCase().replace(/\s+/g, " ").replace(/[.,;:!?]+$/, "").trim(); if (!cited.some((c) => c.kind === "take" && (c.quote ?? "").toLowerCase().includes(qt))) return "quote not found in cited take"; }
      return "";
    })();
    if (why) dropped.push({ where, text, why });
    return !why;
  };
  const season = (out?.season ?? []).filter((x: any) => (x.side === "away" || x.side === "home") && ok("season", String(x.text ?? ""), (x.refs ?? []).map(String))).map((x: any) => ({ side: x.side, text: String(x.text), refs: x.refs.map(String) }));
  const storylines = (out?.storylines ?? []).filter((x: any) => ok("storyline", String(x.text ?? ""), (x.refs ?? []).map(String))).map((x: any) => ({ text: String(x.text), refs: x.refs.map(String) })).slice(0, 3);
  const players = (out?.players ?? []).filter((x: any) => byId.get(String(x.ref))?.kind === "player" && ok("player", String(x.text ?? ""), [String(x.ref)])).map((x: any) => ({ ref: String(x.ref), name: byId.get(String(x.ref))!.name!, text: String(x.text) }));
  return { season, storylines, players, dropped };
}
