/**
 * One simple chart for a pack answer, when a chart shows something the words can't. Code picks it and every number comes from the stats database:
 * the model never sees a chart request and can't make up a point. No fitting chart = no chart. Never a pie chart (Daston, Dec 18 2026).
 */
import { shortName } from "./shortnames";
import { TEAMS_FULL, type Plan } from "./answerplan";
import { fold } from "./answerpack";

type Qs = (sql: string, binds?: unknown[]) => Promise<any[]>;
export interface Point { x: string; y: number; hi?: boolean; label?: string }
export interface Chart { form: "line" | "cols" | "rows"; title: string; pts: Point[]; other?: { name: string; pts: Point[] }; name?: string; unit: "" | "%"; dec: number; note?: string; source: string; as_of: string | null }

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const short = (season: string) => season.slice(2);
const SUMS = ["Points", "OffPoss", "OpponentPoints", "DefPoss", "FG3M", "FG3A"].map((k) => `SUM(json_extract(vals,'$.${k}')) ${k}`).join(", ");
const PBP = "source='pbpstats' AND dataset='totals' AND phase='regular' AND split='player' AND entity_kind='player'";
const asOf = async (qs: Qs, source: string, dataset: string): Promise<string | null> => { const r = (await qs("SELECT MAX(source_as_of) d FROM snapshots WHERE source=? AND dataset=? AND status='ok' AND season=(SELECT MAX(season) FROM snapshots WHERE source=? AND dataset=?)", [source, dataset, source, dataset]))[0]; return r?.d ? String(r.d).slice(0, 10) : null; };

const DEF = /\b(defen[cs]e|defensive(?:ly)?|defend(?:ers?|ing)?|stops)\b/i, THREE = /\b(three|threes|3s|3-?pt|three-point|3-?point|from deep)\b/i, SHOTS = /\b(guard(?:ed|ing)?|shot (?:diet|mix|selection))\b/i;

/** A ranking of one group: the league-wide list would put other players under it (guards under "best big men defenders", in the sealed test). */
const GROUP = /\b(bigs?|big m[ae]n|centers?|forwards?|wings?|guards?|point guards?|rookies?|bench|sixth m[ae]n|shooters?|passers?|playmakers?|rebounders?|young|under \d+|(?:east|west)(?:ern)?)\b/i;

export async function chartFor(question: string, plan: Plan, subjects: string[], qs: Qs | null): Promise<Chart | null> {
  if (!qs || plan.kind === "didhe" || plan.kind === "injury") return null;
  const teams = subjects.filter((s) => TEAMS_FULL.includes(s)), players = subjects.filter((s) => !TEAMS_FULL.includes(s));
  if (players.length === 1 && !(teams.length > 1)) return playerChart(question, players[0], qs);
  if (players.length) return null;
  if (teams.length) return teamChart(question, teams, qs);
  if (THREE.test(question)) return leagueThrees(qs);
  if ((plan.kind === "rank" || plan.kind === "catchup") && plan.rank_pool === "players" && plan.rank_by !== "worst" && /\b(best|top)\b/i.test(question) && !DEF.test(question) && !GROUP.test(question)) return bestPlayers(qs);
  return null;
}

async function leagueThrees(qs: Qs): Promise<Chart | null> {
  const rows = await qs(`SELECT season, ${SUMS} FROM stat_latest WHERE ${PBP} GROUP BY season ORDER BY season DESC LIMIT 11`);
  const pts = rows.reverse().filter((r) => n(r.FG3A) > 0).map((r) => ({ x: short(r.season), y: (n(r.FG3M) / n(r.FG3A)) * 100 }));
  return pts.length < 3 ? null : { form: "line", title: "League three-point percentage by season", pts, unit: "%", dec: 1, note: "This season is still in progress.", source: "PBPStats", as_of: await asOf(qs, "pbpstats", "totals") };
}

async function playerChart(question: string, name: string, qs: Qs): Promise<Chart | null> {
  const last = shortName(name), ids = (await qs("SELECT player_id, name FROM players WHERE active=1")).filter((p) => fold(p.name) === fold(name));
  if (ids.length !== 1) return null;
  const rows = (await qs(`SELECT season, vals FROM stat_latest WHERE ${PBP} AND entity_id=? ORDER BY season DESC LIMIT 10`, [ids[0].player_id])).reverse().map((r) => ({ s: String(r.season), v: JSON.parse(r.vals) as Record<string, number> })).filter((r) => n(r.v.GamesPlayed) >= 5);
  if (rows.length < 2) return null; // one season has no trend
  const base = { source: "PBPStats", as_of: await asOf(qs, "pbpstats", "totals") }, form = rows.length > 5 ? "line" as const : "cols" as const;
  if (SHOTS.test(question)) {
    const zone = (v: Record<string, number>) => { const t = n(v.FG2A) + n(v.FG3A); return [["At the rim", n(v.AtRimFGA)], ["Short twos", n(v.ShortMidRangeFGA)], ["Long twos", n(v.LongMidRangeFGA)], ["Threes", n(v.FG3A)]].map(([x, y]) => ({ x: String(x), y: t ? (Number(y) / t) * 100 : 0 })); };
    const now = rows[rows.length - 1], was = rows[rows.length - 2];
    return { form: "rows", title: `Where ${last}'s shots come from`, name: short(now.s), pts: zone(now.v).map((p) => ({ ...p, hi: true })), other: { name: short(was.s), pts: zone(was.v) }, unit: "%", dec: 0, ...base };
  }
  if (DEF.test(question)) {
    const lg = new Map((await qs(`SELECT season, ${SUMS} FROM stat_latest WHERE ${PBP} AND season IN (SELECT value FROM json_each(?)) GROUP BY season`, [JSON.stringify(rows.map((r) => r.s))])).map((r) => [String(r.season), (n(r.OpponentPoints) / n(r.DefPoss)) * 100])); // the same count on both sides: every possession is in here once per player on the floor
    const ok = rows.filter((r) => n(r.v.DefPoss) > 0 && lg.has(r.s));
    return ok.length < 2 ? null : { form: "line", title: `Points allowed per 100 possessions with ${last} on the court`, name: `With ${last}`, pts: ok.map((r) => ({ x: short(r.s), y: (n(r.v.OpponentPoints) / n(r.v.DefPoss)) * 100 })), other: { name: "League average", pts: ok.map((r) => ({ x: short(r.s), y: lg.get(r.s)! })) }, unit: "", dec: 0, note: "Lower is better. His teammates shape this number too.", ...base };
  }
  if (THREE.test(question)) return { form, title: `${last}'s three-point percentage by season`, pts: rows.filter((r) => n(r.v.FG3A) > 0).map((r) => ({ x: short(r.s), y: (n(r.v.FG3M) / n(r.v.FG3A)) * 100 })), unit: "%", dec: 0, ...base };
  return { form, title: `${last}'s points per game by season`, pts: rows.map((r) => ({ x: short(r.s), y: n(r.v.Points) / n(r.v.GamesPlayed) })), unit: "", dec: 0, ...base };
}

async function teamChart(question: string, teams: string[], qs: Qs): Promise<Chart | null> {
  const def = DEF.test(question), off = !def && /\b(offen[cs]e|offensive|scoring)\b/i.test(question);
  const rows = await qs("SELECT t.name, t.abbr, l.vals FROM stat_latest l JOIN teams t ON t.team_id=l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.phase='regular' AND l.split='team' AND l.entity_kind='team' AND l.season=(SELECT MAX(season) FROM stat_latest WHERE source='pbpstats' AND dataset='team_totals')");
  const all = rows.map((r) => { const v = JSON.parse(r.vals), o = (n(v.Points) / n(v.OffPoss)) * 100, d = (n(v.OpponentPoints) / n(v.DefPoss)) * 100; return { x: String(r.abbr), y: def ? d : off ? o : o - d, hi: teams.includes(r.name) }; }).filter((p) => Number.isFinite(p.y)).sort((a, b) => (def ? a.y - b.y : b.y - a.y));
  if (all.length < 25 || !all.some((p) => p.hi)) return null;
  const pts = all.map((p, i) => ({ ...p, label: p.hi ? `${p.x}, ${ordinal(i + 1)}` : undefined })), at = await asOf(qs, "pbpstats", "team_totals");
  if (def || off) { const mid = pts.reduce((a, p) => a + p.y, 0) / pts.length; for (const p of pts) p.y -= mid; } // a bar from zero would hide every difference
  return { form: "cols", title: def ? "Points allowed per 100 possessions, compared with league average" : off ? "Points scored per 100 possessions, compared with league average" : "Points better or worse than opponents per 100 possessions", pts, unit: "", dec: 0, note: `All 30 teams this season, best to worst.${def ? " Lower is better." : ""}`, source: "PBPStats", as_of: at };
}

async function bestPlayers(qs: Qs): Promise<Chart | null> {
  const rows = await qs("SELECT p.name, json_extract(l.vals,'$.tot') v FROM stat_latest l JOIN players p ON p.player_id=l.entity_id WHERE l.source='dunksandthrees' AND l.dataset='epm' AND l.entity_kind='player' AND l.season=(SELECT MAX(season) FROM stat_latest WHERE source='dunksandthrees') AND json_extract(l.vals,'$.p_mp_48')>=20 ORDER BY v DESC LIMIT 12");
  return rows.length < 8 ? null : { form: "rows", title: "Points added per 100 possessions, by one model (EPM)", pts: rows.map((r) => ({ x: r.name, y: n(r.v), hi: true })), unit: "", dec: 1, note: "One model's view this season. It is not the ranking above.", source: "Dunks & Threes", as_of: await asOf(qs, "dunksandthrees", "epm") };
}
const ordinal = (i: number) => `${i}${i % 100 > 10 && i % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][i % 10] ?? "th"}`;

/** What the chart shows, for the writer, so the words never contradict it ("no past seasons to compare" above a ten-season chart did happen). */
export function chartNote(c: Chart): { title: string; text: string } {
  const f = (p: Point) => `${p.x} ${p.y.toFixed(c.dec)}${c.unit}`, hi = c.pts.filter((p) => p.hi && p.label);
  const main = hi.length ? hi.map((p) => `${p.label}: ${p.y.toFixed(1)}${c.unit}`).join("; ") : c.pts.map(f).join(", ");
  return { title: "Chart shown under your answer", text: `${c.title}. ${c.name ? `${c.name}: ` : ""}${main}.${c.other ? ` ${c.other.name}: ${c.other.pts.map(f).join(", ")}.` : ""}${c.note ? ` ${c.note}` : ""} Source: ${c.source}. The reader sees it, so use what it shows if it matters, don't list its numbers, and never say this comparison is missing.` };
}

// ---------- drawing ----------
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const niceDate = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : null);
/** Plain SVG. Colors come from the page: --acc for the subject, --mut for everything else. */
export function chartSvg(c: Chart): string {
  const f = (y: number, sign = false) => `${sign && Number(y.toFixed(c.dec)) > 0 ? "+" : ""}${y.toFixed(c.dec).replace(/^-(0(\.0+)?)$/, "$1")}${c.unit}`, W = 420, A = "var(--acc,#b5541c)", M = "var(--mut,#75695a)";
  const t = (x: number, y: number, s: string, o = "") => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="12" fill="${M}" ${o}>${esc(s)}</text>`;
  let H = 170, g = "";
  if (c.form === "rows") {
    const pad = c.pts.some((p) => p.x.length > 14) ? 150 : 100, rh = c.other ? 40 : 25, max = Math.max(...c.pts.map((p) => p.y), ...(c.other?.pts.map((p) => p.y) ?? []), 1e-9), w = (y: number) => Math.max(1, (Math.max(0, y) / max) * (W - pad - 44)); H = c.pts.length * rh + 4;
    c.pts.forEach((p, i) => {
      const y = i * rh + 4, o = c.other?.pts[i]; g += t(pad - 8, y + (o ? 21 : 14), p.x, 'text-anchor="end"');
      g += `<rect x="${pad}" y="${y}" width="${w(p.y).toFixed(1)}" height="15" rx="2" fill="${A}"/>${t(pad + w(p.y) + 5, y + 12, f(p.y), 'font-weight="600"')}`;
      if (o) g += `<rect x="${pad}" y="${y + 17}" width="${w(o.y).toFixed(1)}" height="13" rx="2" fill="${M}" opacity=".4"/>${t(pad + w(o.y) + 5, y + 28, f(o.y))}`;
    });
  } else if (c.form === "cols") {
    const lo = Math.min(0, ...c.pts.map((p) => p.y)), hi = Math.max(0, ...c.pts.map((p) => p.y)), top = 30, bot = c.pts.length > 12 ? 24 : 26, Y = (v: number) => top + ((hi - v) / (hi - lo || 1)) * (H - top - bot), step = W / c.pts.length, bw = Math.min(46, step * 0.72), many = c.pts.length > 12;
    const neigh = (i: number, low = false) => { const ys = c.pts.slice(Math.max(0, i - 5), i + 6).map((p) => p.y); return low ? Math.min(0, ...ys) : Math.max(0, ...ys); }; // the label is about ten bars wide
    c.pts.forEach((p, i) => {
      const x = i * step + step / 2, a = Y(Math.max(0, p.y)), b = Y(Math.min(0, p.y)), on = p.hi || !many; g += `<rect x="${(x - bw / 2).toFixed(1)}" y="${a.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, b - a).toFixed(1)}" rx="1.5" fill="${on ? A : M}"${on ? "" : ' opacity=".35"'}/>`;
      if (!many) g += t(x, a - 5, f(p.y), 'text-anchor="middle" font-weight="600"') + t(x, H - 8, p.x, 'text-anchor="middle"');
      else if (p.hi) { const s = `${p.label ?? p.x}: ${f(p.y, true)}`, anc = x < 70 ? "start" : x > W - 70 ? "end" : "middle"; g += t(anc === "start" ? x - bw / 2 : anc === "end" ? x + bw / 2 : x, p.y >= 0 ? Math.min(a, Y(neigh(i))) - 6 : Math.min(H - 8, Math.max(b, Y(neigh(i, true))) + 15), s, `text-anchor="${anc}" font-weight="700" style="fill:${A}"`); }
    });
    if (lo < 0) g += `<line x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="${M}" stroke-width="1" opacity=".6"/>`;
  } else {
    const ys = [...c.pts, ...(c.other?.pts ?? [])].map((p) => p.y), lo = Math.min(...ys), hi = Math.max(...ys), top = 26, bot = 44, L = 24, R = W - 28, X = (i: number) => L + (i / Math.max(1, c.pts.length - 1)) * (R - L), Y = (v: number) => top + ((hi - v) / (hi - lo || 1)) * (H - top - bot);
    const path = (p: Point[]) => p.map((q, i) => `${X(i).toFixed(1)},${Y(q.y).toFixed(1)}`).join(" ");
    if (c.other) g += `<polyline fill="none" stroke="${M}" stroke-width="2" stroke-dasharray="4 4" opacity=".7" points="${path(c.other.pts)}"/>`;
    g += `<polyline fill="none" stroke="${A}" stroke-width="2.5" stroke-linejoin="round" points="${path(c.pts)}"/>`;
    const e = c.pts.length - 1, own = c.pts.map((p) => p.y), show = c.other ? new Set([0, e]) : new Set([0, e, own.indexOf(Math.max(...own)), own.indexOf(Math.min(...own))]);
    c.pts.forEach((p, i) => { const near = c.pts[i === 0 ? 1 : i - 1]?.y ?? p.y, under = c.other ? p.y < c.other.pts[i].y : p.y < near; g += `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3" fill="${A}"/>`; if (show.has(i)) g += t(X(i), Y(p.y) + (under ? 16 : -8), f(p.y), `text-anchor="middle" font-weight="700" style="fill:${A}"`); if (i === 0 || i === e || c.pts.length <= 6 || (i % 2 === 0 && i < e - 1)) g += t(X(i), H - 6, p.x, 'text-anchor="middle"'); });
    if (c.other) for (const i of [0, e]) { const under = c.pts[i].y < c.other.pts[i].y; g += t(X(i), Y(c.other.pts[i].y) + (under ? -8 : 16), f(c.other.pts[i].y), 'text-anchor="middle"'); }
  }
  const key = c.other && c.name ? `<div class="chk"><span style="color:${A}">■</span> ${esc(c.name)} &nbsp; <span style="opacity:.6">■</span> ${esc(c.other.name)}</div>` : "";
  const d = niceDate(c.as_of), alt = `${c.title}: ${c.pts.map((p) => `${p.x} ${f(p.y)}`).join(", ")}`;
  return `<figure class="ch"><figcaption>${esc(c.title)}</figcaption>${key}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(alt)}">${g}</svg><div class="chn">${c.note ? `${esc(c.note)} ` : ""}${esc(c.source)}${d ? `, through ${d}` : ""}.</div></figure>`;
}
export const CHART_CSS = `.ch{margin:18px 0 6px;max-width:460px}.ch figcaption{font-weight:650;font-size:15px;margin-bottom:6px}.ch svg{display:block;width:100%;height:auto;overflow:visible;font-family:inherit}.chk,.chn{font-size:13px;color:var(--mut,#75695a)}.chk{margin-bottom:6px}.chn{margin-top:6px}`;
