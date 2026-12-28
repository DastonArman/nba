/**
 * Our own drawings of players: a calm cut-paper poster, head and shoulders, in the colors of the team he is on today (Daston's pick "Posters", Dec 28 2026, over signature moves and
 * comic faces; his ask: "stylized branding of players... We should develop our own similar"). The only home of a player's picture: anything that shows one calls `poster`.
 * A picture holds no team: its background and jersey are clear, and the two colors are drawn behind it from `team`, so a trade needs no new drawing. Pass the team from `players.team_espn_id`.
 * No picture, no stand-in: `poster` gives "" and the row has to look finished without one. Never a league or team logo, a number, a grin or a frown: the same picture stands beside an injury.
 * A new player: look at his current ESPN photo (never copy or trace one), draw him with the words in the project notes (player-art), then run scripts/playerart.py.
 */
import { ART } from "./playerart.data";

/** Raise it when a picture changes: phones keep each one for a year. */
const ART_V = 1, PATH = /^\/f\/player-(\d+)-(\d+)\.webp$/;
export const artPath = (pid: number) => `/f/player-${pid}-${ART_V}.webp`;

/** [behind him, his jersey] by ESPN team id. Picked by eye from each team's own colors: light enough behind black hair, and the two far enough apart. No white jersey: on a white page it eats the bottom of the circle. */
export const POSTER_COLORS: Record<string, [back: string, jersey: string]> = {
  1: ["#bdce34", "#c8102e"], 2: ["#228f54", "#111111"], 3: ["#c8a45c", "#0c2340"], 4: ["#ca2d47", "#111111"], 5: ["#dfb04e", "#860038"], 6: ["#b8c4ca", "#0053bc"],
  7: ["#deb644", "#0e2240"], 8: ["#c82d44", "#1d42ba"], 9: ["#dfb84c", "#1d428a"], 10: ["#c4ced4", "#ce1141"], 11: ["#dfb04e", "#002d62"], 12: ["#72acde", "#c8102e"],
  13: ["#deae46", "#552583"], 14: ["#da9a3a", "#98002e"], 15: ["#eee1c6", "#00471b"], 16: ["#77b529", "#0c2340"], 17: ["#c9ccd1", "#111111"], 18: ["#da8641", "#006bb6"],
  19: ["#4395d3", "#101820"], 20: ["#d52f58", "#003f7d"], 21: ["#d36632", "#1d1160"], 22: ["#d54548", "#111111"], 23: ["#c3c8cd", "#5a2d81"], 24: ["#c4ced4", "#111111"],
  25: ["#dd7457", "#007ac1"], 26: ["#79a3dc", "#4e008e"], 27: ["#cf2c45", "#002b5c"], 28: ["#cfb587", "#ce1141"], 29: ["#8fb0dc", "#12173f"], 30: ["#30b4bf", "#1d1160"],
};
/** Someone without a team: no team's color. */
const NO_TEAM: [string, string] = ["#dfe4ea", "#5b6472"];

/** How many players have one. */
export const POSTERS = Object.keys(ART).length;
export const hasPoster = (pid: number | null | undefined) => pid != null && Object.hasOwn(ART, pid);
/** His picture, `size` pixels square, or "" when he has none. `round` cuts it to a circle. `close` moves in on the face, for a small picture that has to be recognized. A screen reader skips it: his name is always beside it. */
export function poster(p: { pid: number | null | undefined; team: string | number | null | undefined }, size: number, round = true, close = false): string {
  if (!hasPoster(p.pid)) return "";
  const [back, jersey] = POSTER_COLORS[String(p.team ?? "")] ?? NO_TEAM;
  return `<svg class="pl" viewBox="${close ? "10 7 80 80" : "0 0 100 100"}" width="${size}" height="${size}" style="background:${back};border-radius:${round ? "50%" : "0"};flex:none;padding:0;border-top:0" aria-hidden="true"><path d="${ART[p.pid!][0]}" fill="${jersey}"/><image href="${artPath(p.pid!)}" width="100" height="100"/></svg>`;
}
/** The picture itself, open without a login like the icon: it says nothing about who is looking. */
export function artFile(path: string): Response | null {
  const m = PATH.exec(path), pid = Number(m?.[1]); if (!m || Number(m[2]) !== ART_V || !hasPoster(pid)) return null;
  return new Response(Uint8Array.from(atob(ART[pid][1]), (c) => c.charCodeAt(0)), { headers: { "content-type": "image/webp", "cache-control": "public, max-age=31536000, immutable" } });
}
