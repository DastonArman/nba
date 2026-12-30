/**
 * The reasons on a game's page, right under the graphs: one row each, all of one shape. A face or a jersey says who it is about before anything is read, then what happened,
 * one gray line, and its number on the right with what it counts under it (his pick "1. Faces", Dec 29 2026, after "just looks like a lot of text of a hundred varying sizes and shapes and weights";
 * the stats table that stood here is on the Teams and Players tabs, his words: "I like the main team page as the synthesized info and then other tabs for when you want more intentional look").
 * It works out nothing: the rows are `WhyRow` from src/livewhy.ts. A number gets a color when it is unusual, and only a color that agrees with its row: a team's from src/norms.ts, a player's when he is
 * far above his usual (`farAbove`). None before halftime, like every number in a game.
 */
import type { Env } from "./ingest";
import type { LiveGame } from "./live";
import type { Why, WhyRow } from "./livewhy";
import { edgeMark } from "./charts";
import { gameNumbers } from "./gamesheet";
import { played, standing, type Norms } from "./norms";
import { poster } from "./playerart";
import { esc, opens, typo } from "./ui";

/** player_id by ESPN id, for the pictures. */
export type GameFaces = Record<string, number>;
export async function gameFaces(env: Env, g: Pick<LiveGame, "players">): Promise<GameFaces> {
  if (!env.STATS_DB || !g.players.length) return {};
  const r = await env.STATS_DB.prepare("SELECT espn_id id, player_id pid FROM players WHERE espn_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(g.players.map((p) => p.id))).all<{ id: string; pid: number }>();
  return Object.fromEntries(r.results.map((p) => [String(p.id), p.pid]));
}

function numberOf(r: WhyRow, g: LiveGame, norms: Norms | null): string {
  const n = esc(r.num!); if (r.far) return edgeMark(n, played(g) >= 0.5 ? 100 : null);
  if (!r.norm || !r.of || !g.teams) return n;
  const x = gameNumbers(g, r.of)[r.norm.k], worth = { three: 3, ft: 1, rim: 2, rest: 2, twos: 2, to: 1, orb: 1 }[r.norm.k], v = x === null ? null : typeof x === "number" ? x : worth * x.m, p = v === null ? null : standing(norms, g, r.norm.k, v);
  return edgeMark(n, p !== null && p > 50 === r.norm.good ? p : null);
}
/** Split by which way they push: why the leader leads, then why it's close. Fouls push neither way yet. */
export function reasonList(w: Why, g: LiveGame, faces: GameFaces = {}, norms: Norms | null = null): string {
  let was = "";
  return w.rows.map((r) => {
    const h = r.tag === "Fouls" ? "Foul trouble" : w.heads[r.side], top = h === was ? "" : `<div class="sec">${esc(h)}</div>`; was = h;
    const id = r.of ? "" : r.key.split(":")[1] ?? "", side = r.of ?? g.players.find((p) => p.id === id)?.side ?? r.side, say = typo(r.say || r.fact), call = r.call ? r.call[0].toUpperCase() + r.call.slice(1) : "", under = [r.under, call].filter(Boolean).join(". ");
    const row = `${poster({ pid: faces[id] ?? null, team: g[side].id }, 40, true, true)}<span><b>${say.replace(/mid-range/g, `<span class="nb">mid-range</span>`)}</b>${under ? `<small>${typo(under)}</small>` : ""}</span>${r.num ? `<strong>${numberOf(r, g, norms)}<small>${esc(r.unit ?? "")}</small></strong>` : ""}`;
    return `${top}${opens("hr rr", row, say, `<p>${r.say ? `<b>${esc(r.fact)}</b> ` : ""}${esc(r.sub)}${call ? ` ${typo(call)}.` : ""}</p>`)}`;
  }).join("");
}
