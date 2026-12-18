import { normName } from "./norm";
import { pctRank, currentSeasonOf } from "./query";

type V = Record<string, number>;
const r1 = (x: number) => Math.round(x * 10) / 10;
const whole = (x: number) => Math.round(x);
const sgn = (x: number, d = 1) => (x > 0 ? "+" : "") + x.toFixed(d);

/** Per-100 team ratings + pace from raw counts. */
export function ratings(v: V) {
  const off = v.OffPoss > 0 ? (v.Points / v.OffPoss) * 100 : null, def = v.DefPoss > 0 ? (v.OpponentPoints / v.DefPoss) * 100 : null;
  const pace = v.SecondsPlayed > 0 ? (((v.OffPoss + v.DefPoss) / 2) * 2880) / v.SecondsPlayed : null;
  return { off, def, net: off !== null && def !== null ? off - def : null, pace };
}
/** Four factors (percent). Offense uses the team's own table; defense uses the Opponent table (what opponents did against them). */
export function factors(own: V, opp: V) {
  const fga = (x: V) => x.FG2A + x.FG3A, efg = (x: V) => (fga(x) > 0 ? ((x.FG2M + 1.5 * x.FG3M) / fga(x)) * 100 : null);
  const tov = (x: V) => { const d = fga(x) + 0.44 * x.FTA + x.Turnovers; return d > 0 ? (x.Turnovers / d) * 100 : null; };
  const ftr = (x: V) => (fga(x) > 0 ? (x.FTA / fga(x)) * 100 : null);
  const oreb = own.OffRebounds + opp.DefRebounds > 0 ? (own.OffRebounds / (own.OffRebounds + opp.DefRebounds)) * 100 : null;
  const dreb = own.DefRebounds + opp.OffRebounds > 0 ? (own.DefRebounds / (own.DefRebounds + opp.OffRebounds)) * 100 : null;
  return { off: { efg: efg(own), tov: tov(own), oreb, ftr: ftr(own) }, def: { efg: efg(opp), tov: tov(opp), dreb, ftr: ftr(opp) } };
}
/** On/off net rating for a player from his on-court row and the team row (off = team minus on). Null when the row can't be one team's stint. */
export function onOff(p: V, t: V) {
  const onPoss = (p.OffPoss + p.DefPoss) / 2, tPoss = (t.OffPoss + t.DefPoss) / 2;
  if (!(onPoss > 0) || p.OffPoss > t.OffPoss * 1.001 || p.GamesPlayed > t.GamesPlayed || onPoss >= tPoss) return null;
  const onPts = p.PlusMinus + p.OpponentPoints; // team points while on court
  const on = ((onPts - p.OpponentPoints) / onPoss) * 100;
  const offOff = t.OffPoss - p.OffPoss, offDef = t.DefPoss - p.DefPoss; if (offOff <= 0 || offDef <= 0) return null;
  const off = ((t.Points - onPts) / offOff - (t.OpponentPoints - p.OpponentPoints) / offDef) * 100;
  return { on, off, diff: on - off, minutes_on: p.Minutes, minutes_off: (t.SecondsPlayed / 60) * 5 - p.Minutes, on_poss: onPoss };
}

async function findTeam(db: D1Database, name: string) {
  const n = normName(name); const all = (await db.prepare("SELECT team_id,abbr,name FROM teams").all<{ team_id: number; abbr: string; name: string }>()).results;
  const hit = all.filter(t => normName(t.name) === n || t.abbr.toLowerCase() === n || normName(t.name).endsWith(" " + n) || normName(t.name).startsWith(n + " "));
  return hit.length === 1 ? hit[0] : null;
}
const latest = async (db: D1Database, dataset: string, season: string, phase: string, split: string, kind: "player" | "team") =>
  (await db.prepare("SELECT entity_id,vals,snapshot_id FROM stat_latest WHERE source='pbpstats' AND dataset=? AND season=? AND phase=? AND split=? AND entity_kind=?").bind(dataset, season, phase, split, kind).all<{ entity_id: number; vals: string; snapshot_id: number }>()).results
    .map(r => ({ id: r.entity_id, v: JSON.parse(r.vals) as V, snap: r.snapshot_id }));
const snapInfo = (db: D1Database, source: string, dataset: string, season: string, phase: string, split: string) =>
  db.prepare("SELECT source_as_of,fetched_at,url FROM snapshots WHERE source=? AND dataset=? AND season=? AND phase=? AND split=? AND status='ok' ORDER BY snapshot_id DESC LIMIT 1").bind(source, dataset, season, phase, split).first<{ source_as_of: string; fetched_at: string; url: string }>();

export async function queryTeam(db: D1Database, o: { team: string; season?: string; phase?: "regular" | "playoffs"; topOnOff?: number }, now = new Date()) {
  const t = await findTeam(db, o.team); if (!t) return { ok: false as const, error: "no team matches that name" };
  const season = o.season ?? currentSeasonOf(now), phase = o.phase ?? "regular";
  const [own, opp] = [await latest(db, "team_totals", season, phase, "team", "team"), await latest(db, "team_totals", season, phase, "opponent", "team")];
  const me = own.find(r => r.id === t.team_id), op = opp.find(r => r.id === t.team_id);
  if (!me || !op) return { ok: false as const, error: `no team data stored for ${t.abbr} ${season} ${phase}` };
  const info = await snapInfo(db, "pbpstats", "team_totals", season, phase, "team");
  const R = ratings(me.v), all = own.map(r => ratings(r.v));
  const rk = (k: "off" | "def" | "net" | "pace", hb: boolean) => { const xs = all.map(a => a[k]).filter((x): x is number => x !== null); const v = R[k]; return v === null ? null : pctRank(xs, v, hb); };
  const F = factors(me.v, op.v);
  const allF = own.map(r => factors(r.v, opp.find(x => x.id === r.id)?.v ?? r.v));
  const frk = (side: "off" | "def", k: string, hb: boolean) => { const xs = allF.map(f => (f as any)[side][k]).filter((x: any): x is number => typeof x === "number"); const v = (F as any)[side][k]; return v == null ? null : pctRank(xs, v, hb); };
  const fac = (side: "off" | "def", k: string, label: string, hb: boolean) => { const v = (F as any)[side][k] as number | null; return { label, value: v === null ? null : r1(v), display: v === null ? "n/a" : whole(v) + "%", pct_rank: frk(side, k, hb) }; };
  const games = me.v.GamesPlayed;
  const team = { source: "PBPStats", as_of: info?.source_as_of ?? null, url: info?.url ?? null, season, phase, games,
    ratings: [
      { label: "Net rating", value: R.net === null ? null : r1(R.net), display: R.net === null ? "n/a" : sgn(R.net), pct_rank: rk("net", true) },
      { label: "Offensive rating", value: R.off === null ? null : r1(R.off), display: R.off === null ? "n/a" : String(whole(R.off)), pct_rank: rk("off", true) },
      { label: "Defensive rating", value: R.def === null ? null : r1(R.def), display: R.def === null ? "n/a" : String(whole(R.def)), pct_rank: rk("def", false) },
      { label: "Pace (poss per 48)", value: R.pace === null ? null : r1(R.pace), display: R.pace === null ? "n/a" : String(whole(R.pace)), pct_rank: rk("pace", true) }],
    four_factors: { offense: [fac("off", "efg", "eFG%", true), fac("off", "tov", "TOV%", false), fac("off", "oreb", "OREB%", true), fac("off", "ftr", "FT rate", true)],
      defense: [fac("def", "efg", "Opp eFG%", false), fac("def", "tov", "Opp TOV% (forced)", true), fac("def", "dreb", "DREB%", true), fac("def", "ftr", "Opp FT rate", false)] },
    noise: games < 10 ? `Only ${games} games: team net rating needs about 10 games to mean much.` : "Team net rating is meaningful after about 10 games; four factors settle slower (eFG% and TOV% noisiest early)." };
  // on/off: players on the ESPN roster of this team, top N by minutes; traded players whose row can't be one stint are skipped, not guessed
  const roster = (await db.prepare("SELECT p.player_id,p.name FROM players p JOIN teams t ON t.espn_id=p.team_espn_id WHERE t.team_id=?").bind(t.team_id).all<{ player_id: number; name: string }>()).results;
  const pr = await latest(db, "totals", season, phase, "player", "player"); const byId = new Map(pr.map(r => [r.id, r.v]));
  const oo = roster.map(p => ({ p, v: byId.get(p.player_id) })).filter((x): x is { p: typeof roster[0]; v: V } => !!x.v).sort((a, b) => b.v.Minutes - a.v.Minutes)
    .map(x => ({ name: x.p.name, o: onOff(x.v, me.v) })).filter(x => x.o).slice(0, o.topOnOff ?? 5)
    .map(x => ({ player: x.name, on_net: r1(x.o!.on), off_net: r1(x.o!.off), diff: r1(x.o!.diff), minutes_on: whole(x.o!.minutes_on), minutes_off: whole(x.o!.minutes_off),
      display: `${sgn(x.o!.on, 0)} on (${whole(x.o!.minutes_on)} min), ${sgn(x.o!.off, 0)} off (${whole(x.o!.minutes_off)} min)`,
      noise: "On/off is team-context and lineup-driven; always read it with the minutes." }));
  const li = (await db.prepare("SELECT lineup_key,names,vals FROM lineup_latest WHERE team_id=? AND season=? AND phase=?").bind(t.team_id, season, phase).all<{ lineup_key: string; names: string; vals: string }>()).results
    .map(l => ({ names: l.names, v: JSON.parse(l.vals) as V })).filter(l => l.v.OffPoss >= 100).sort((a, b) => b.v.OffPoss - a.v.OffPoss).slice(0, 5)
    .map(l => { const r = ratings(l.v); return { lineup: l.names, possessions: whole(l.v.OffPoss), minutes: whole(l.v.Minutes ?? 0), net: r.net === null ? null : r1(r.net), display: `${r.net === null ? "n/a" : sgn(r.net, 0)} net in ${whole(l.v.OffPoss)} poss`, noise: "Lineup net ratings are small-sample: 100-300 possessions is noise-heavy." }; });
  return { ok: true as const, team: { name: t.name, abbr: t.abbr }, ...team, on_off: oo, lineups: li };
}
