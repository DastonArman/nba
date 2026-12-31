/**
 * The three tabs under the score of a game's page, the space for the headline, and the look of both, of the table of places (src/gamesheet.ts) and of the reasons (src/gamereasons.ts).
 * Kept apart from the table because src/live.ts needs these while it is still loading: import nothing here that leads back to it.
 */
import { esc } from "./ui";

/** The three tabs, always in this order. Which one is open is `data-part` on #live, which no refresh touches. */
export const TABS = [["game", "Game"], ["teams", "Teams"], ["players", "Players"]] as const;
export type Tab = (typeof TABS)[number][0];
export const tabBar = () => `<div class="tb">${TABS.map(([k, n], i) => `<button type="button" data-tab-to="${k}" aria-pressed="${!i}">${n}</button>`).join("")}</div>`;
export const tabPart = (k: Tab, html: string) => `<div class="gt" data-p="${k}">${html || `<p class="none">Nothing here yet.</p>`}</div>`;

/** Longer headlines are set smaller so they fit the same space. The longest of 26 written verdicts (Dec 29 2026) opens with 150 letters; most have 80 to 110. */
export const headSpace = (/** plain text */ head: string, whole: (h: string) => string = (h) => h) => `<div class="hl"><p class="vd${head.length > 66 ? " l1" : ""}${head.length > 90 ? " l2" : ""}${head.length > 125 ? " l3" : ""}"><span>${whole(esc(head))}</span></p></div>`;
export const SHEET_CSS = `
.hdr{position:sticky;top:env(safe-area-inset-top);z-index:4;background:#fff;margin:-16px -18px 0;border-bottom:1px solid var(--line)}.gm{--bar:108px}.hdr .sc{position:static;margin:0}
.tb{display:grid;grid-template-columns:repeat(3,1fr)}.tb button{min-height:46px;padding:0;border-radius:0;background:none;color:var(--mut);font-size:16px}.tb [aria-pressed=true]{color:var(--fg);box-shadow:inset 0 -3px 0 var(--fg)}
#live:not([data-part]) .gt:not([data-p=game]),#live[data-part=game] .gt:not([data-p=game]),#live[data-part=teams] .gt:not([data-p=teams]),#live[data-part=players] .gt:not([data-p=players]),#live[data-part=teams] #box,#live[data-part=players] #box{display:none}
.gt .sec{font-size:18px;letter-spacing:-.015em;margin:32px 0 6px}.gt>.sec:first-child{margin-top:20px}.gt .src{text-wrap:pretty}.gt>.none{color:var(--mut);margin:24px 0}
.hl{display:flex;flex-direction:column;min-height:104px;padding-top:4px}.hl .vd{flex:1;display:grid;align-content:center;font-size:22px;line-height:1.24;letter-spacing:-.025em}.hl .vd.l2{font-size:18px;line-height:1.22}.hl .vd.l3{font-size:18px;line-height:1.2}
.gt>.cap:first-child{margin-top:20px}.cap{margin:4px 0 6px;text-align:center;font-size:14px;color:var(--mut)}
.s3{table-layout:fixed}.s3 td,.s3 th{border:0;border-top:1px solid var(--line);padding:4px 0;height:48px;text-align:center;vertical-align:middle}.s3 tr:first-child>*{border-top:0}.s3 th{width:36%;color:var(--body);font-size:16px;line-height:1.25}.s3 .nmb{all:unset;box-sizing:border-box;display:grid;place-items:center;width:100%;min-height:44px;font-size:16px;cursor:pointer;color:var(--body)}.s3 .nmb:active{opacity:.55}.s3 .nmb:focus-visible{outline:2px solid var(--fg)}
.s3 td{font-size:22px;line-height:1.15;letter-spacing:-.02em;color:var(--mut)}.s3 td.up{color:var(--fg);font-weight:700}.s3 small{display:block;font-size:14px;font-weight:400;letter-spacing:0;color:var(--mut)}
.s3 .pl{color:var(--fg);display:inline-block;box-sizing:border-box;min-width:46px;border:0;border-radius:7px;padding:5px 7px;font-size:16px;font-weight:700;line-height:1;letter-spacing:0}
.gt>.gc{margin-top:8px}.gc+.nk,.gc+.cap,.gc+.s3,.shc+*{margin-top:22px}.gt>.dk{font-size:18px;line-height:1.42;color:var(--body);margin:9px 0 0}.gt>.dk b{color:var(--fg);font-weight:600}.gt>.nt{font-size:16px;color:var(--mut);margin:9px 0 0}
.hr{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;min-height:56px;padding:10px 0;border-top:1px solid var(--line);font-size:18px;line-height:1.35}button.hr{cursor:pointer;touch-action:manipulation}button.hr:active{opacity:.55}button.hr:focus-visible{outline:2px solid var(--fg)}.sec+.hr,.sec+.dk+.hr{border-top:0}.hr b{display:block;font-weight:600}.hr small{display:block;font-size:16px;line-height:1.42;color:var(--body);margin-top:2px}.hr em,#sheet h3 em{font-style:normal;font-size:14px;letter-spacing:0;background:var(--pale);color:var(--fg);font-weight:600;padding:1px 6px;border-radius:4px;margin-left:7px;white-space:nowrap}
button.hr:after{content:"";flex:none;width:8px;height:8px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:4px}.hr.rr{gap:12px;padding:8px 0;min-height:56px;font-size:16px;line-height:1.3}.rr>span{flex:1;min-width:0}.rr>span>*{text-wrap:balance}.rr small{font-size:14px;line-height:1.35;color:var(--mut);margin:0}.rr strong{font-weight:700;white-space:nowrap;text-align:right}.rr strong small{font-weight:400}.rr .cx.cx{font-size:16px;padding:3px 7px;margin-bottom:2px}.rr svg{flex:none}.rr>.pl2{position:relative;flex:0 0 48px;width:48px;height:48px}.pl2 svg{position:absolute;left:0;top:0}.pl2 svg+svg{left:auto;top:auto;right:0;bottom:0}button.rr:after{display:none}.hr.fold{font-size:16px}.fold{margin-top:26px;border-bottom:1px solid var(--line);font-weight:600}.fold+template+details.more{border-top:0}.fold+template+.fold{margin-top:0;border-top:0}/* the way to ESPN closes the page: right under a fold it is the next row of one list, on the same line */.gt+.er{margin-top:32px;border-bottom:1px solid var(--line)}.gt+.er+.src{margin-top:16px}#live:not([data-part=teams],[data-part=players]) .gm:has(>[data-p=game]>.fold+template:last-child)>.gt+.er{margin-top:-1px}
@media(max-width:350px){.hl{min-height:112px}.hl .vd{font-size:22px}.hl .vd.l1{font-size:18px;line-height:1.22}.hl .vd.l2{font-size:18px;line-height:1.2}.hl .vd.l3{font-size:16px;line-height:1.18}}`;

/** The poster and the numbered moments of a finished game (src/finalgame.ts). */
export const FINAL_CSS = `
.fp{position:relative;overflow:hidden;height:236px;border-radius:18px;margin:16px 0 26px}.fp div{position:relative;z-index:2;padding:18px 0 0 18px;width:60%;pointer-events:none}.fp div a{pointer-events:auto}.fp b{display:block;font-size:28px;line-height:1.1;letter-spacing:-.035em;font-weight:700;text-wrap:balance}.fp p{margin:8px 0 0;font-size:16px;line-height:1.3;font-weight:500;text-wrap:pretty}.fp i{position:absolute;right:-28px;bottom:-8px;line-height:0;z-index:1}.fp .turn{transform:scaleX(-1)}
.bt .no{display:inline-block;margin:0 6px 0 0;padding:0;width:20px;height:20px;border-radius:50%;color:#fff;font-size:14px;font-weight:700;line-height:20px;text-align:center;vertical-align:1px}.bt strong .lo{color:var(--mut);font-weight:400}
.mk{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;color:#fff;font-size:14px;font-weight:700;line-height:22px;text-align:center;box-shadow:0 0 0 2px #fff;pointer-events:none}.mk.st{width:2px;margin:0 0 0 -1px;border-radius:0;box-shadow:none}.mk.pt{width:8px;height:8px;margin:-4px 0 0 -4px}
@media(max-width:350px){.fp b{font-size:22px}.fp p{font-size:14px;max-width:122px}.fp div{width:56%}.fp i{right:-44px}}`;

/** Inside POLL's block, after \`el\`. A tab always opens at its top, so the same thing is always under the same thumb. The ask box is on the Game tab: the Ask button in the bottom bar (\`jump\` in src/app.ts) opens that tab first, and going back returns to the one before. */
export const TABS_JS = `const tabNow=()=>el.dataset.part||"game",press=(k,now)=>el.querySelectorAll("[data-"+k+"-to]").forEach(b=>b.setAttribute("aria-pressed",b.dataset[k+"To"]===now)),tabs=()=>{press("tab",tabNow());press("men",el.dataset.men||"men")};let tabWas="game";
el.addEventListener("click",e=>{const b=e.target.closest("[data-tab-to]");if(!b)return;el.dataset.part=b.dataset.tabTo;tabs();scrollTo(0,0)});
el.addEventListener("reach",()=>{tabWas=tabNow();el.dataset.part="game";tabs()});el.addEventListener("leave",()=>{el.dataset.part=tabWas;tabs()});`;
