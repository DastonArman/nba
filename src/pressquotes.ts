/**
 * What players said, drawn as a press conference: his words on a wall in his team's color, himself behind the table with three mics, his name and what it was about on the table.
 * Daston's pick "Short press conference", Dec 29 2026, over a drawn speech bubble, one table for everyone and chat bubbles; his ask: "make a UI that makes it more clear these are quotes".
 * It only draws: the quotes are src/pquotes.ts's, the colors and the picture src/playerart.ts's. Words on every team's wall pass 4.5 to 1 (scripts/pages-test.ts).
 * It stands anywhere a list can, so moving the section needs no change here.
 */
import { cutout, heroColors } from "./playerart";
import { manPage } from "./nametap";
import type { PlayerQuote } from "./pquotes";
import { esc, typo } from "./ui";

/** A quote, and its speaker's id and team. Without them (two players with one name) he is a plain gray jersey. */
export type Quoted = PlayerQuote & { face?: { pid: number; team: string | null } };

const mic = (x: number, y: number, turn: number, band: string) => `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M0 0V26" stroke="#3a4352" stroke-width="2.5"/><rect x="-5" y="-10" width="10" height="15" rx="5" fill="#0c1220"/><rect x="-5" y="1" width="10" height="5.5" fill="${band}"/></g>`;
export const mics = (band: string) => `<svg class="mc" width="64" height="34" viewBox="0 0 64 34" aria-hidden="true">${mic(16, 14, 14, band)}${mic(32, 17, 0, "#fff")}${mic(48, 14, -14, band)}</svg>`;

/** His words open the article they came from; his picture and his name open his page. */
export const pressQuotes = (q: Quoted[]): string => `<ul class="pq">${q.map((x) => {
  const c = heroColors(x.face?.team);
  return `<li class="hasgo"><a class="rowgo" target="_blank" rel="noopener" href="${esc(x.url)}" aria-label="The article"></a><span class="pw" style="background:${c.back};color:${c.ink}"><q>${typo(x.text)}</q><span class="pm">${manPage(x.face?.pid, cutout(x.face ?? { pid: null }, c.jersey, 108))}${mics(c.back)}</span></span><span class="pt"><b>${manPage(x.face?.pid, esc(x.who))}</b><span>${typo(x.about)}</span></span></li>`;
}).join("")}</ul>`;

export const PRESS_CSS = `.pq{list-style:none;margin:0;padding:0}.pq li+li{margin-top:14px}.pq li{border-radius:18px;overflow:hidden}.pm .mc{pointer-events:none}
.pw{display:grid;grid-template-columns:minmax(0,1fr) 104px;gap:6px;align-items:end;padding-left:16px}.pw q{quotes:"“" "”";align-self:center;padding:14px 0;font-size:18px;font-weight:600;line-height:1.34;letter-spacing:-.01em;text-wrap:pretty}.pm{position:relative;display:block;height:108px;margin:12px 0 0 -4px}.pm svg{display:block}.pm .mc{position:absolute;left:50%;bottom:0;margin-left:-32px}
.pt{display:block;background:#262f3e;color:#fff;padding:9px 16px 11px;font-size:16px;line-height:1.3}.pt b{font-weight:600}.pt span{display:block;font-size:14px;color:#cfd5de;text-wrap:pretty}`;
