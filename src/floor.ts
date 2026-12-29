/**
 * One finished game, team by team, split by which five were on the floor: possessions, points for and against, seconds, and what each of the five did.
 * It is what "Luka without Reaves" is added up from (src/pairs.ts). Pure: a saved play list in, two teams' rows out.
 *
 * Who was on the floor comes from the same corrected substitutions as the rotation chart (`unlogged` in src/livewhy.ts). Free throws belong to the five who were on when the foul was called.
 * What came after a game was decided is left out (`decidedAt`), like in the rankings: bench units playing out a blowout say nothing about two stars.
 * Technical free throws belong to no possession. Checked Dec 29 2026 on 4,144 games: 0.3% of possessions don't have five a side and are dropped; points agree with the final score within about 1 a game.
 */
import { decidedAt } from "./decided";
import { parsePlays, unlogged, type Ev, type HA, type Kind } from "./livewhy";
import type { GamePlays, Play } from "../stats/src/plays";

/** Raise when a game is read differently: every saved game is then read again. */
export const FLOOR_V = 1;
/** What one man did, in this order. `mid` is every two that isn't at the rim. */
export const DID = ["tpa", "tpm", "rima", "rimm", "mida", "midm", "fta", "ftm", "to", "oreb", "ast"] as const;
export type Did = number[];
/** Five men (ESPN ids, sorted), seconds together, possessions and points at each end, and what each did, in the same order as the ids. */
export interface Stretch { five: string[]; sec: number; n: number; pts: number; dn: number; dpts: number; did: Did[] }
export interface FloorTeam { team: string; rows: Stretch[] }

interface Watch { /** a new quarter */ quarter?: () => void; /** seconds pass with these men on, both teams together */ pass?: (sec: number, on: Set<string>) => void; /** everything that isn't a substitution, until the game was decided */ play: (e: Ev, on: Set<string>, raw: Play | undefined) => void }
/** Goes through a finished game with the men on the floor at each moment. The one place that works out who was on: src/rim.ts uses it too. */
export function walk(g: GamePlays, w: Watch): Map<string, HA> {
  const home = g.teams.find((t) => t.home)!.id, raw = new Map(g.plays.map((p) => [p.id, p]));
  const evs = parsePlays({ plays: g.plays.map((p) => ({ id: p.id, type: { text: p.type }, team: { id: p.team }, period: { number: p.period }, clock: { displayValue: p.clock }, homeScore: p.home, awayScore: p.away, scoringPlay: p.scoring, scoreValue: p.pts, shootingPlay: p.shot, pointsAttempted: p.att, participants: p.who.map((id) => ({ athlete: { id } })), coordinate: p.x == null ? undefined : { x: p.x, y: p.y }, text: p.text })) }, home);
  const stop = decidedAt(evs, new Set(g.players.filter((p) => p.starter).map((p) => p.id)))?.t ?? Infinity, sideOf = new Map<string, HA>(g.players.map((p) => [p.id, p.team === home ? "home" : "away"]));
  for (const q of [...new Set(evs.map((e) => e.period))]) {
    const start = q <= 4 ? (q - 1) * 720 : 2880 + (q - 5) * 300, end = start + (q <= 4 ? 720 : 300), list = unlogged(evs.filter((e) => e.period === q), start);
    // a change logged between two free throws waits for the last one: the shots belong to the men who were on for the foul
    const lastFt = new Map(list.flatMap((e, i) => (e.k === "ft" ? [[e.t, i] as const] : [])));
    const own = list.map((e, i) => ({ e, at: e.sub && lastFt.has(e.t) ? Math.max(i, lastFt.get(e.t)! + 0.5) : i })).sort((a, b) => a.at - b.at).map((x) => x.e), on = new Set<string>(), came = new Set<string>();
    for (const e of own) { if (e.sub) { if (!came.has(e.sub[1])) on.add(e.sub[1]); came.add(e.sub[0]); came.add(e.sub[1]); } else if (e.who && e.k !== "other" && sideOf.has(e.who) && !came.has(e.who)) { on.add(e.who); came.add(e.who); } }
    let t = start; const clock = (to: number) => { const d = Math.min(to, stop, end) - t; if (d > 0) { w.pass?.(d, on); t += d; } };
    w.quarter?.();
    for (const e of own) {
      if (e.t >= stop) break;
      if (e.sub) { clock(e.t); on.delete(e.sub[1]); on.add(e.sub[0]); } else w.play(e, on, raw.get(e.id));
    }
    clock(end);
  }
  return sideOf;
}

const AT: Partial<Record<Kind, number>> = { three: 0, rim: 2, mid: 4, ft: 6 };
export function floorOf(g: GamePlays): { teams: FloorTeam[]; /** possessions without five a side */ bad: number; all: number } {
  const home = g.teams.find((t) => t.home)!.id, away = g.teams.find((t) => !t.home)!.id, sideOf = new Map<string, HA>(g.players.map((p) => [p.id, p.team === home ? "home" : "away"]));
  const passer = new Map(g.plays.filter((p) => p.scoring && p.who[1] && /assist/i.test(p.text)).map((p) => [p.id, p.who[1]]));
  const rows = { home: new Map<string, Stretch>(), away: new Map<string, Stretch>() };
  const row = (s: HA, on: Set<string>): Stretch | null => {
    const five = [...on].filter((x) => sideOf.get(x) === s).sort(); if (five.length !== 5) return null;
    const k = five.join(); let r = rows[s].get(k); if (!r) rows[s].set(k, (r = { five, sec: 0, n: 0, pts: 0, dn: 0, dpts: 0, did: five.map(() => DID.map(() => 0)) })); return r;
  };
  type On = { side: HA; us: Stretch | null; them: Stretch | null }; let cur = null as On | null, bad = 0, all = 0;
  walk(g, {
    quarter: () => { cur = null; }, pass: (sec, on) => { for (const s of ["home", "away"] as const) { const r = row(s, on); if (r) r.sec += sec; } },
    play: (e, on, raw) => {
      if (e.k === "dreb") { cur = null; return; }
      if (!e.side || /technical/i.test(raw?.type ?? "") || !(e.k in AT || e.k === "to" || e.k === "oreb")) return;
      if ((cur as On | null)?.side !== e.side) { const us = row(e.side, on), them = row(e.side === "home" ? "away" : "home", on); all++; if (us && them) { us.n++; them.dn++; cur = { side: e.side, us, them }; } else { bad++; cur = { side: e.side, us: null, them: null }; } }
      const { us, them } = cur!; if (us && them) {
        us.pts += e.pts; them.dpts += e.pts;
        const i = us.five.indexOf(e.who), a = passer.has(e.id) ? us.five.indexOf(passer.get(e.id)!) : -1;
        if (i >= 0) { const d = us.did[i], z = AT[e.k]; if (z !== undefined) { d[z]++; if (e.made) d[z + 1]++; } else d[e.k === "to" ? 8 : 9]++; }
        if (a >= 0) us.did[a][10]++;
      }
      if (e.k === "to") cur = null;
    },
  });
  return { teams: [{ team: home, rows: [...rows.home.values()] }, { team: away, rows: [...rows.away.values()] }], bad, all };
}
/** Saved small: the men once, then each five as places in that list. */
export const packFloor = (r: Stretch[]): string => { const p = [...new Set(r.flatMap((x) => x.five))]; return JSON.stringify({ p, r: r.map((x) => [x.five.map((i) => p.indexOf(i)), x.sec, x.n, x.pts, x.dn, x.dpts, x.did]) }); };
export function unpackFloor(s: string): Stretch[] { const { p, r } = JSON.parse(s) as { p: string[]; r: [number[], number, number, number, number, number, Did[]][] }; return r.map(([f, sec, n, pts, dn, dpts, did]) => ({ five: f.map((i) => p[i]), sec, n, pts, dn, dpts, did })); }
