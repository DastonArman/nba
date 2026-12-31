/**
 * The reasons on a game's page, right under the graphs: one row each, all of one shape. A face or a jersey says who it is about before anything is read, then what happened,
 * one gray line, and its number on the right with what it counts under it (his pick "1. Faces", Dec 29 2026, after "just looks like a lot of text of a hundred varying sizes and shapes and weights";
 * the stats table that stood here is on the Teams and Players tabs, his words: "I like the main team page as the synthesized info and then other tabs for when you want more intentional look").
 * A team's reason shows the man who did about a third of it, or the two who did most (`Led` in src/livewhy.ts; his picks, Dec 30 2026, in place of an empty jersey: "that generic image sucks to see imo"), and the gray line says what they did.
 * One man stands alone once on a page: at his second reason the next man joins him. The other team's number is in the card. The jersey is left only for a man without a drawing and a report saved before this.
 * A tap on a face opens his page, a tap anywhere else in the row its card, which has a button to his page too (Dec 31 2026).
 * It works out nothing: the rows are `WhyRow` from src/livewhy.ts. A number gets a color when it is unusual, and only a color that agrees with its row: a team's from src/norms.ts, a player's when he is
 * far above his usual (`farAbove`). None before halftime, like every number in a game.
 */
import type { LiveGame } from "./live";
import type { Why, WhyRow } from "./livewhy";
import { edgeMark } from "./charts";
import type { GameMen } from "./gamemen";
import { gameNumbers } from "./gamesheet";
import { goFace, pageButtons } from "./nametap";
import { played, standing, type Norms } from "./norms";
import { duo, hasPoster, poster } from "./playerart";
import { esc, opens, typo } from "./ui";

export function numberOf(r: Pick<WhyRow, "num" | "far" | "norm" | "of">, g: LiveGame, norms: Norms | null): string {
  const n = esc(r.num!); if (r.far) return edgeMark(n, played(g) >= 0.5 ? 100 : null);
  if (!r.norm || !r.of || !g.teams) return n;
  const x = gameNumbers(g, r.of)[r.norm.k], worth = { three: 3, ft: 1, rim: 2, rest: 2, twos: 2, to: 1, orb: 1 }[r.norm.k], v = x === null ? null : typeof x === "number" ? x : worth * x.m, p = v === null ? null : standing(norms, g, r.norm.k, v);
  return edgeMark(n, p !== null && p > 50 === r.norm.good ? p : null);
}
/** A shooting line or a man's name never breaks over two lines. */
const whole = (h: string, names: string[] = []) => names.filter((n) => n.includes(" ")).reduce((x, n) => x.replaceAll(typo(n), `<span class="nb">${typo(n)}</span>`), h.replace(/mid-range|\d+ of \d+/g, (x) => `<span class="nb">${x}</span>`));
/** Split by which way they push: why the leader leads, then why it's close. Fouls push neither way yet. */
export function reasonList(w: Why, g: LiveGame, men: GameMen = {}, norms: Norms | null = null): string {
  let was = ""; const alone = new Set(w.rows.flatMap((r) => (r.of ? [] : r.key.split(":")[1] ?? []))), pid = (id: string) => men[id]?.pid ?? null;
  return w.rows.map((r) => {
    const h = r.tag === "Fouls" ? "Foul trouble" : w.heads[r.side], top = h === was ? "" : `<div class="sec">${typo(h)}</div>`; was = h;
    const id = r.of ? "" : r.key.split(":")[1] ?? "", side = r.of ?? g.players.find((p) => p.id === id)?.side ?? r.side, say = typo(r.say || r.fact), call = r.call ? r.call[0].toUpperCase() + r.call.slice(1) : "", l = r.led, one = l?.one && (!l.two || (!alone.has(l.ids[0]) && hasPoster(pid(l.ids[0])))) ? l.one : undefined, two = one ? undefined : l?.two; if (one) alone.add(l!.ids[0]);
    const drawn = (one ? [l!.ids[0]] : two ? l!.ids : [id]).map(pid).filter((x) => hasPoster(x)); // a man without a drawing leaves the other one alone; the line names both
    const men1 = one ?? (call ? two?.replace(/^(\d+ of \d+) from (.+)$/, `$2 ${g.state === "in" ? "are" : "went"} $1`) : two); // what the team usually makes stands first, or it reads as the two men's
    const under = (r.of ? [call, men1 ?? r.under] : [r.under, call]).filter(Boolean).join(". ");
    const who = (one ? [l!.ids[0]] : two ? l!.ids : [id]).flatMap((x) => g.players.find((p) => p.id === x) ?? []); // the men in the picture
    const row = `${drawn.length > 1 ? duo(drawn[0], drawn[1], g[side].id, goFace) : goFace(drawn[0], poster({ pid: drawn[0], team: g[side].id }, 48, true, true))}<span><b>${say.replace(/mid-range/g, `<span class="nb">mid-range</span>`)}</b>${under ? `<small>${whole(typo(under), r.led?.ids.flatMap((x) => g.players.find((p) => p.id === x)?.name ?? []))}</small>` : ""}</span>${r.num ? `<strong>${numberOf(r, g, norms)}<small>${esc(r.unit ?? "")}</small></strong>` : ""}`;
    return `${top}${opens("hr rr", row, say, `<p>${r.say ? `<b>${esc(r.fact)}</b> ` : ""}${esc(r.sub)}${call ? ` ${r.of ? "These shooters usually make" : "He usually makes"} ${r.call!.replace("usually ", "")}.` : ""}</p>${pageButtons(who)}`)}`;
  }).join("");
}
