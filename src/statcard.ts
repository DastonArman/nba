/**
 * The card a stat opens on a player's or a team's page: his number and where it stands, what it means in plain words, and a line from a poor number to one of the best with him on it.
 * Daston, Dec 30 2026, passing on Deanna's words: "can we do more explaining of what metrics and numbers mean if she taps on them (things like wtf Off EPM means...)". The words are src/statnames.ts; the numbers are handed in, and nothing is worked out here but a place on the line.
 */
import { percentColor, textWidth } from "./charts";
import { METRIC, type Named, unsplit } from "./statnames";
import { esc, opens } from "./ui";

/** A line with the best end always on the right, so for turnovers `best` is the smaller number. */
export interface Scale { v: number; worst: number; mid: number; best: number; /** over his dot */ who: string; midText: string; bestText: string; /** 0 to 100, for the dot's color */ p: number }
export interface Shown { val: string; /** what the number counts */ unit?: string; /** his place or percentile, ready drawn */ mark?: string; /** after the mark: "of 256 players" */ of?: string; scale?: Scale | null; /** small print */ more?: string }

const at = (s: Scale, x: number) => Math.max(0, Math.min(100, ((x - s.worst) / (s.best - s.worst)) * 100));
/** Words hang on their spot by the same share of their own width, so they never leave the line. */
const hang = (x: number) => `left:${x.toFixed(1)}%;transform:translateX(-${x.toFixed(1)}%)`;
export function scaleLine(s: Scale | null | undefined): string {
  if (!s || ![s.v, s.worst, s.mid, s.best].every(Number.isFinite) || s.best === s.worst) return "";
  const me = at(s, s.v), mid = at(s, s.mid), w = (t: string) => Math.ceil(textWidth(t, 14)); // the middle word gives way when the two would touch
  return `<div class="scl"><i class="l"></i><i class="m" style="left:${mid.toFixed(1)}%"></i><i class="d" style="left:${me.toFixed(1)}%;background:${percentColor(s.p)}"></i><b style="${hang(me)}">${esc(s.who)}</b><span style="left:min(calc(${mid.toFixed(1)}% - ${Math.round((mid / 100) * w(s.midText))}px),calc(100% - ${w(s.midText) + w(s.bestText) + 14}px))">${esc(s.midText)}</span><span class="r">${esc(s.bestText)}</span></div>`;
}
/** Safe HTML for the slide-up card. */
export const statCard = (means: string, s: Shown): string => `<div class="cv"><b>${esc(s.val)}</b>${s.unit ? `<small>${esc(s.unit)}</small>` : ""}${s.mark ? `<span>${s.mark}${s.of ? ` ${esc(s.of)}` : ""}</span>` : ""}</div><p>${esc(means)}</p>${scaleLine(s.scale)}${s.more ? `<p class="sm">${esc(s.more)}</p>` : ""}`;
/** A whole row as the button: the name and its mark. */
export const rowTap = (x: Named, mark: string, card: string): string => opens("nmb", `<span>${unsplit(esc(x[0]))}</span>${mark}`, esc(x[0]), card);

/** The small print of a percentile. The page doesn't explain it any more ("This part weird we put so often on pages", Dec 30 2026). */
export const percentSaid = (nth: string, p: number): string => `${nth} percentile: better than ${p}% of players with regular minutes.`;

/** What an EPM of this size means for his team, in a sentence. */
export function epmSaid(k: "epm" | "oepm" | "depm", v: number): string {
  const n = Math.abs(Math.round(v)), pts = `${n} ${k === "epm" ? "" : (v > 0) === (k === "oepm") ? "more " : "fewer "}point${n === 1 ? "" : "s"}`, than = "than with an average player in his place";
  if (!n) return `If he played a whole game, ${k === "epm" ? "his team would do" : k === "oepm" ? "his team would score" : "opponents would score"} about as ${k === "epm" ? "well as" : "much as"} with an average player in his place.`;
  return `If he played a whole game, ${k === "epm" ? `his team would be about ${pts} ${v > 0 ? "better" : "worse"}` : `${k === "oepm" ? "his team" : "opponents"} would score about ${pts}`} ${than}.`;
}
/** Where the league's EPM runs from and to: the lowest, and the highest with his name. */
export type EpmEnds = [low: number, best: number, who: string][];
export const epmCard = (k: "epm" | "oepm" | "depm", v: number, val: string, mark: string, of: number, day: string, who: string, end: EpmEnds[number] | undefined, p: number, written: (v: number) => string): string =>
  statCard(epmSaid(k, v), { val, mark, of: `of ${of} players`, scale: end ? { v, worst: end[0], mid: 0, best: end[1], who, midText: "Average 0", bestText: end[2] === who ? `Best ${written(end[1])}` : `Best: ${end[2]} ${written(end[1])}`, p } : null,
    more: `${METRIC[k][0]} is short for ${k === "epm" ? "" : k === "oepm" ? "offensive " : "defensive "}Estimated Plus-Minus, from Dunks & Threes${day ? `, ${day}` : ""}. It counts what he does himself and how his team does with him on the floor. Ranked among players with regular minutes.` });

export const CARD_CSS = `#sheet .cv{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin:0 0 12px}#sheet .cv>b{font-size:44px;line-height:1;letter-spacing:-.04em}#sheet .cv>small{font-size:16px;color:var(--mut)}#sheet .cv>span{font-size:16px;color:var(--mut);white-space:nowrap}#sheet .cv .pl{color:var(--fg);font-size:18px;margin-right:4px}#sheet .sm{font-size:14px;line-height:1.45;color:var(--mut);max-width:none;margin:0}
.scl{position:relative;height:72px;margin:20px 0 14px}.scl>*{position:absolute;white-space:nowrap}.scl .l{left:0;right:0;top:30px;height:6px;border-radius:3px;background:#e4e8ee}.scl .m{top:24px;width:2px;height:18px;margin-left:-1px;background:var(--mut)}.scl .d{top:23px;width:20px;height:20px;margin-left:-10px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(12,18,32,.3),0 0 0 3px #fff}.scl b,.scl span{font-size:14px;line-height:18px}.scl b{top:0}.scl span{top:50px;color:var(--mut)}.scl .r{right:0}
.two .nmb{justify-content:space-between;gap:8px;min-height:48px}.two .nmb>span{min-width:0}`;
