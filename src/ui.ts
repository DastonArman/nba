import { USERS } from "./auth";
import { CSP, newNonce } from "./door";
import { APP_CSS, APP_JS, CLOCK } from "./app";
import { CARD_PATH, iconPath, launchLinks, MANIFEST_PATH, NAME, TAB_PATH } from "./appicon";
import { FONT_EXT_PATH, FONT_PATH } from "./font";
import { LION_CSS, lionAsleep } from "./lion";
import { PHONE_JS } from "./phone";
import { LION_ALONE, LION_JS } from "./lionlive";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Someone's plain words, safe for a page and with curly quotes. */
export const typo = (s: string) => esc(s).replace(/(^|[\s(])&#39;/g, "$1‘").replace(/&#39;/g, "’").replace(/(^|[\s(])&quot;/g, "$1“").replace(/&quot;/g, "”");

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "never";

/**
 * Site look: "The line", Daston's pick of Dec 27 2026. White, one typeface, black type at a few clear sizes. The picture on a page is the game's line (gameline.ts).
 * Color means one thing each: a team's color is that team, a word or two on soft gray (--pale) is our own judgment (his pick over yellow, Dec 28 2026), red (--warn) is something broken. Nothing else is colored.
 */
const CSS = `
@font-face{font-family:Wix;src:url(${FONT_EXT_PATH}) format("woff2");font-weight:400 800;font-display:swap;unicode-range:U+0100-02BA,U+1E00-1E9F}
@font-face{font-family:Wix;src:url(${FONT_PATH}) format("woff2");font-weight:400 800;font-display:swap}
:root{color-scheme:light;--bg:#fff;--card:#fff;--fg:#0c1220;--mut:#5b6474;--body:#3a4352;--line:#e8eaee;--pale:#eef1f5;--chip:#eef1f5;--acc:#0c1220;--warn:#b3261e;--dock:63px}
@view-transition{navigation:auto}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}html{-webkit-text-size-adjust:100%}body{overflow-wrap:break-word;text-wrap:pretty;margin:0;background:var(--bg);color:var(--fg);font:16px/1.45 Wix,system-ui,sans-serif}body:has(>.nav){min-height:100lvh}
main{max-width:640px;margin:0 auto;padding:calc(16px + env(safe-area-inset-top)) 18px calc(var(--dock) + 24px + env(safe-area-inset-bottom))}
h1,h2,h3{line-height:1.18;letter-spacing:-.02em;text-wrap:balance}h1{font-size:28px;font-weight:700;letter-spacing:-.03em;margin:0 0 6px}h2{font-size:22px;font-weight:700;margin:32px 0 8px}h3{font-size:18px;font-weight:600;margin:22px 0 6px}
.sub,.meta,footer,.src{color:var(--mut);font-size:16px}.src{font-size:14px;margin-top:24px}
a{color:inherit;text-underline-offset:3px}:focus-visible{outline:3px solid #2f6bff;outline-offset:2px}/* the box is for a keyboard: an iPhone drew it around what was tapped once its card closed (his recording, Dec 30 2026) */.thumb :focus-visible:not(input,textarea,select){outline:0!important}
table{width:100%;border-collapse:collapse;font-size:16px}th{text-align:left;font-weight:400;color:var(--mut);font-size:14px}
td,th{padding:8px 8px 8px 0;border-bottom:1px solid var(--line)}td.n,th.n{text-align:right}td,.n,strong,b{font-variant-numeric:tabular-nums}
form.s{display:flex;gap:8px;margin:18px 0 0}
input[type=text],input[type=password],select,textarea{width:100%;padding:12px 16px;font:inherit;font-size:16px;border:1px solid #c9cfd8;border-radius:14px;background:#fff;color:inherit}
textarea{resize:vertical;min-height:58px}input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--fg);outline-offset:-1px}
button,.btn{min-height:44px;padding:10px 20px;border:0;border-radius:22px;background:var(--fg);color:#fff;font:600 16px/1.4 Wix,system-ui,sans-serif;cursor:pointer;text-decoration:none;display:inline-block;touch-action:manipulation}
button,.btn,.chip,.tag{white-space:nowrap;flex:none}
button.ghost,.btn.ghost{background:var(--pale);color:var(--fg)}button:disabled{opacity:.45;cursor:default}
.t{display:inline-block;width:11px;height:11px;border-radius:50%;flex:none}
.item{padding:14px 0;border-bottom:1px solid var(--line)}.item a.t{font-size:18px;text-decoration:none}.snip{font-size:16px;color:var(--body);margin-top:3px}
blockquote{margin:6px 0 0;padding-left:14px;border-left:2px solid var(--line);color:var(--body)}.claim{padding:14px 0;border-bottom:1px solid var(--line)}.none{color:var(--mut)}
.scroll{overflow-x:auto}.body{white-space:pre-wrap}.warn{color:var(--warn)}footer{margin-top:40px}
.card{min-width:0;margin:14px 0}.who{display:flex;gap:8px;align-items:center;font-size:14px;color:var(--mut);margin-bottom:4px}.stat{font-size:16px;color:var(--mut);min-height:18px}
.shr{min-height:0;margin:-13px -14px -13px auto;padding:13px 14px;background:none;color:var(--mut);line-height:0;border-radius:0}.cp{margin-left:auto;align-self:center;font-size:14px;color:var(--mut)}.cp+.shr{margin-left:0}.shr svg{width:20px;height:20px;display:block}
.tag{color:var(--mut);font-size:14px}.tag:empty,.stat:empty{display:none}.meta .tag{margin-right:4px}
.q{font-size:28px;font-weight:700;line-height:1.2;letter-spacing:-.03em;margin:0 0 14px;text-wrap:balance}
.ans{font-size:18px;line-height:1.48;color:#262f3e}.ans strong,.ans b{color:var(--fg);font-weight:700}.ans h3{font-size:22px;font-weight:700;color:var(--fg);margin:28px 0 8px}.ans .tw{overflow-x:auto;margin:6px 0 14px}.ans table{font-size:16px;width:max-content;min-width:100%}.ans td{max-width:240px;padding-right:14px}.ans th{padding-right:10px}.ans p{margin:0 0 12px}.ans ul,.ans ol{margin:0 0 12px;padding-left:20px}.ans li{margin:9px 0}.ans li::marker{color:var(--mut)}
.chip{display:inline-block;font-size:14px;padding:0 7px;margin:0 2px;border-radius:6px;background:var(--pale);text-decoration:none}
details.srcs{margin-top:16px;font-size:16px}details.srcs summary,.bd summary,details.qs summary{cursor:pointer;color:var(--mut);font-size:16px;min-height:48px;display:flex;align-items:center;justify-content:space-between;list-style:none}summary::-webkit-details-marker{display:none}details.srcs summary:after,.bd summary:after,details.qs summary:after{content:"";flex:none;width:8px;height:8px;border:solid var(--mut);border-width:0 2px 2px 0;transform:rotate(45deg);margin:-4px 5px 0 0}details[open].srcs summary:after,.bd[open] summary:after,details[open].qs summary:after{transform:rotate(225deg);margin-top:4px}details.srcs li{margin:14px 0;list-style:none}details.srcs a.open{display:inline-block;margin-top:4px;padding:8px 0}details.srcs ul{padding-left:0;margin:0}
.acts{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
.row{display:flex;gap:8px;margin-top:10px;align-items:center}.row select{width:auto;padding:8px 12px}.row .sp{flex:1}
/* a player's name or picture that opens his page (src/nametap.ts): it looks like the words it was. :before is the part a thumb can hit */a.toman.toman.toman{all:unset;pointer-events:auto;box-sizing:border-box;position:relative;cursor:pointer;-webkit-tap-highlight-color:transparent}.toman:before{content:"";position:absolute;z-index:1;inset:-5px -3px}.toman>*{position:relative;z-index:2}a.toman.toman.toman:active{opacity:.55}a.toman.toman.toman:focus-visible{outline:3px solid #2f6bff}
/* a row that opens a page and holds something else to tap: the link (.rowgo) lies under that, over everything else */.hasgo{position:relative}.rowgo{position:absolute;inset:0}.hasgo>:not(.rowgo){pointer-events:none}.hasgo :is(a,button,[data-sheet]){pointer-events:auto}.hasgo:has(>.rowgo:active),.hasgo:has(>.rowgo.going){opacity:.55}
.hist a{display:block;text-decoration:none;padding:15px 0;border-bottom:1px solid var(--line)}.hist .t{all:unset;display:block;font-size:18px;font-weight:600;line-height:1.3}.hist .meta{font-size:14px;margin-top:4px}
.pick{display:flex;gap:8px;margin:14px 0}.pick label{flex:1;text-align:center;padding:12px;border-radius:14px;cursor:pointer;background:var(--pale)}.pick input{position:absolute;opacity:0}.pick label:has(input:checked){background:var(--fg);color:#fff;font-weight:600}.pick label:has(:focus-visible){outline:3px solid #2f6bff}
.sg{display:flex;background:var(--pale);border-radius:12px;padding:3px}.sg button{min-height:44px;margin:-3px 0;padding:3px 0;background:none;color:#4b5463;border-radius:0}.sg button{flex:1}.sg button span{display:block;padding:7px 12px;border-radius:9px;font-size:14px}.sg [aria-pressed=true]{color:var(--fg)}.sg [aria-pressed=true] span{background:#fff;box-shadow:0 1px 2px rgba(12,18,32,.18)}
.nav{position:fixed;left:0;right:0;bottom:0;z-index:5;background:#fff;border-top:1px solid var(--line);padding:0 14px env(safe-area-inset-bottom)}.nav>*{max-width:612px;margin:0 auto}
.tabs{display:grid;grid-template-columns:repeat(4,1fr);padding:4px 0 6px}.tabs a{height:52px;display:grid;justify-items:center;align-content:center;gap:2px;color:var(--mut);font-size:14px;line-height:1.2;font-weight:600;text-decoration:none}.tabs a.on{color:var(--fg);font-weight:700}.tabs .tf,.tabs .on .to{display:none}.tabs .on .tf{display:block}
.tn{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:7px;min-height:44px;max-width:100%;font-size:14px;line-height:1.3;color:var(--mut);text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}.tn i{flex:none;display:inline-grid;place-items:center;width:17px;height:17px;border:1.3px solid;border-radius:50%;font-size:14px;line-height:1;font-weight:600;font-style:normal}.tn:active{opacity:.55}.tn:focus-visible{outline:2px solid var(--fg);outline-offset:-2px;border-radius:6px}.me{margin:26px 0 0}.me a{display:inline-block;padding:11px 0;color:var(--mut);font-size:16px}.er,.me a.er{all:unset;box-sizing:border-box;display:flex;justify-content:space-between;align-items:center;width:100%;min-height:52px;border-top:1px solid var(--line);font-size:16px;color:var(--fg);cursor:pointer;-webkit-tap-highlight-color:transparent}.er:after{content:"";flex:none;width:8px;height:8px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:5px}.er:active{opacity:.55}.er:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}.me .er{border-bottom:1px solid var(--line)}
.back{display:inline-grid;place-items:center;width:44px;height:44px;margin:-8px 0 4px -12px;color:var(--fg)}button.back{background:none;padding:0;min-height:0}
[data-row],[data-cols] td{cursor:pointer}/* without it an iPhone sends no tap from plain text */
#sheet{width:100%;max-width:520px;margin:auto auto 0;border:0;padding:10px 20px calc(34px + env(safe-area-inset-bottom));border-radius:20px 20px 0 0;color:var(--fg);max-height:80vh;overscroll-behavior:contain;transform:translateY(100%);transition:transform .32s cubic-bezier(.2,.9,.25,1)}#sheet[open]{transform:none}@starting-style{#sheet[open]{transform:translateY(100%)}}
#sheet::backdrop{background:rgba(12,18,32,0);transition:background .3s}#sheet[open]::backdrop{background:rgba(12,18,32,calc(.42*var(--dim,1)))}#sheet.drag,#sheet.drag::backdrop{transition:none}@starting-style{#sheet[open]::backdrop{background:rgba(12,18,32,0)}}#sheet.bye{transform:translateY(100%);transition:transform .22s ease-in}#sheet.bye::backdrop{background:rgba(12,18,32,0);transition-duration:.22s}
#sheet .grab{all:unset;display:block;width:100%;height:32px;margin:-10px 0 4px;cursor:grab;touch-action:none}#sheet .grab:before{content:"";display:block;width:38px;height:5px;border-radius:9px;background:#c9cfd8;margin:0 auto;position:relative;top:12px}#sheet:focus{outline:0}
#sheet h3{font-size:22px;font-weight:700;margin:0 0 14px}#sheet p{font-size:18px;color:var(--body);margin:0 0 12px;max-width:38ch}.sv{display:flex;gap:36px;margin-bottom:14px}.sv b{display:block;font-size:44px;line-height:1;letter-spacing:-.04em}.sv b small{font-size:22px;letter-spacing:-.02em}.sv span{display:flex;align-items:center;gap:6px;margin-top:6px}
@media(min-width:700px){#sheet{margin:auto;border-radius:20px}}
@media(prefers-reduced-motion:reduce){*,*::before,::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation:none!important;transition:none!important}}
.cin{flex:none;height:40px;line-height:40px;padding:0 18px;border-radius:20px;background:var(--fg);color:#fff;font-size:16px;font-weight:600;text-decoration:none;white-space:nowrap}.cin:active{opacity:.6}.cinr{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:44px;margin-bottom:6px}.cinr h1,#f .cinr label{margin:0}#f .cinr{flex:none;margin-top:-4px;margin-bottom:4px}
.rb{flex:none;display:grid;place-items:center;width:44px;height:44px;min-height:0;padding:0;border-radius:50%;background:var(--pale);color:var(--fg);position:relative;text-decoration:none}.rb:active{opacity:.6}.me1{background:none}:has(>.me1){margin-right:-11px}
${APP_CSS}`;

const icon = (d: string, w = 24, sw = 2.2) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICON = { back: icon('<path d="M15 5l-7 7 7 7"/>', 24, 2.4), find: icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>', 20) };
export const back = (href: string, label: string) => `<a class="back" href="${href}" aria-label="${label}">${ICON.back}</a>`;
/** A team's dot: the only decoration a team name gets. */
export const teamDot = (color: string) => `<i class="t" style="background:${esc(color)}"></i>`;

/** The bar at the bottom of every page: four places. The brief lives in News, past questions in Ask. Stats is where you go with a team, a player or the league already in mind (his words, Dec 28 2026: "its own tab", so "Games tab can then stay about games"; the name is his pick, Dec 29). A new page gets a tab only when it earns one. */
/** The bottom bar's icons (his pick "1. Bolder icons", Dec 31 2026, after "The size of the bottom bar and the icons in the bottom bar seem sub standard"):
 *  each tab holds an outline and a filled one, and the open tab shows the filled one, so the page swap in src/app.ts only has to move the class.
 *  Games is a basketball (his pick "1. Ball" the same day, over a hoop, a scoreboard and the court it was: "The games icon could be improved tho"), black or gray and never Lion's orange. */
const two = (line: string, full: string) => {
  const svg = (k: string, inner: string, fill: string) => `<svg class="${k}" viewBox="0 0 24 24" width="26" height="26" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  return svg("to", line, "none") + svg("tf", full, "currentColor");
};
const BUBBLE = '<path d="M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L5 19.5l1-3.3C4.5 14.900 3.5 13.100 3.5 11c0-3.900 3.800-7 8.500-7z"/>';
const TAB = {
  games: two('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.800M18.400 5.6c-3 3-3 9.8 0 12.800" stroke-width="1.600"/>', '<circle cx="12" cy="12" r="10" stroke="none"/><path d="M2 12h20M12 2v20M5.300 5.300c3.200 3.200 3.200 10.200 0 13.400M18.700 5.300c-3.200 3.200-3.200 10.200 0 13.400" stroke="#fff" stroke-width="1.6" fill="none"/>'),
  news: two('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h4"/>', '<path stroke="none" fill-rule="evenodd" d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm1 5a1 1 0 0 0 0 2h8a1 1 0 0 0 0-2zm0 4a1 1 0 0 0 0 2h8a1 1 0 0 0 0-2zm0 4a1 1 0 0 0 0 2h4a1 1 0 0 0 0-2z"/>'),
  stats: two('<path d="M3.500 20v-7.500H9V4.500h6v5h5.500V20z"/><path d="M9 12.500V20M15 9.500V20"/>', '<path d="M3.500 20v-7.500H9V4.500h6v5h5.500V20z"/><path d="M9 12.500V20.500M15 9.500V20.500" stroke="#fff" stroke-width="1.400" stroke-linecap="butt"/>'),
  ask: two(BUBBLE, BUBBLE),
};
export const nav = (on: "games" | "news" | "stats" | "ask" | "none") => {
  const tab = (href: string, me: boolean, ic: string, name: string) => `<a href="${href}"${me ? ' class="on" aria-current="page"' : ""}>${ic}<span>${name}</span></a>`;
  return `<div class="nav"><nav class="tabs" aria-label="Pages">${tab("/", on === "games", TAB.games, "Games")}${tab("/news", on === "news", TAB.news, "News")}${tab("/stats", on === "stats", TAB.stats, "Stats")}${tab("/ask", on === "ask", TAB.ask, "Ask")}</nav></div>`;
};

/** "Sign in" in the top corner (his pick, Dec 30 2026, after "just finding the sign in button was weird"): on Games, News, Stats, Ask and the welcome, for someone signed out. On Games it stands at the end of the top line. The same tap everywhere: the card, or the Face ID page on a phone that has used Face ID here (`faced` in src/signin.ts, which puts it on the pages). Without a script it is a plain link. */
export const CORNER = `<a class="cin" href="/login">Sign in</a>`;
/** The way to the Account page, for someone signed in: a person, with no gray circle since Dec 31 (the new top of home), in the same corner of the same four pages (Daston, Dec 30 2026, on the row at the bottom of home: "I also need better settings page entry point that is more clear"). Pages always draw this one; for someone signed out src/signin.ts puts `CORNER` in its place. */
export const ME = `<a class="rb me1" href="/account" aria-label="Account">${icon('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>', 22, 2)}</a>`;
/** A main page's heading with the corner beside it. */
export const topLine = (heading: string) => `<div class="cinr">${heading}${ME}</div>`;
/** The slide-up card, one per page, outside anything that refreshes itself. Any button with data-sheet opens the <template> right after it. A tap elsewhere in a `data-row` opens the card of the name in that row, and a tap on a number in a `data-cols` table the one of its heading, so the numbers open too and not only the names (his ask, Dec 30 2026: "Deanna was def trying to tap all numbers and elements"). */
const SHEET = `{const s=document.getElementById("sheet"),body=s.lastElementChild,hand=document.documentElement.classList;let y=null,bye=0;
document.addEventListener("pointerdown",()=>hand.add("thumb"),true);document.addEventListener("keyup",()=>hand.remove("thumb"),true);
// it slides away first and closes after: an iPhone takes a closed dialog off the screen at once, whatever the styles say
const shut=()=>{if(bye||!s.open)return;if(matchMedia("(prefers-reduced-motion:reduce)").matches)return s.close();s.classList.add("bye");bye=setTimeout(()=>s.close(),220)};
s.addEventListener("close",()=>{clearTimeout(bye);bye=0;s.classList.remove("bye")});s.addEventListener("cancel",e=>{e.preventDefault();shut()});
// the page behind stays where it is: a card too short to scroll would hand the drag on to it
s.addEventListener("touchmove",e=>{if(e.touches.length<2&&(s.scrollHeight<=s.clientHeight||e.touches[0].clientY<s.getBoundingClientRect().top))e.preventDefault()},{passive:false});
const from=t=>{if(t.closest("[data-man]"))return null;const b=t.closest("[data-sheet]");if(b||t.closest("a,button,input"))return b;const c=t.closest("[data-cols] td"),r=t.closest("[data-row]");const box=c?[...c.closest("table").rows].find(x=>x.querySelector("[data-sheet]"))?.cells[c.cellIndex]:r,L=[...box?.querySelectorAll("[data-sheet]")??[]];return L.find(x=>x.offsetWidth)??L[0]};
document.addEventListener("click",e=>{const b=from(e.target);if(b){const t=b.nextElementSibling;if(t?.localName!=="template")return;body.replaceChildren(t.content.cloneNode(true));s.setAttribute("aria-label",body.querySelector("h3")?.textContent||"");if(!s.open)s.showModal();s.scrollTop=0}else if(e.target===s)shut()});
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches?.("span[data-sheet]")){e.preventDefault();e.target.click()}});
// the card follows the thumb and the page behind clears with it. Let go past 90 px or with a flick, and it closes
const pull=d=>{s.classList.add("drag");s.style.transform="translateY("+d+"px)";s.style.setProperty("--dim",String(Math.max(0,1-d/s.offsetHeight)))},loose=(d,v)=>{s.classList.remove("drag");s.style.transform="";s.style.removeProperty("--dim");if(d>90||d>20&&v>.45)shut()};
// not only by its handle: from anywhere on it while it is at its top (his recording, Dec 29 2026). Up, sideways, or further down a long card is a scroll as before
let t=null;s.addEventListener("touchstart",e=>{t=e.touches.length===1&&s.scrollTop<=0&&!e.target.closest(".grab,input,textarea")?{x:e.touches[0].clientX,y:e.touches[0].clientY,on:false,d:0,at:e.timeStamp,v:0}:null},{passive:true});
s.addEventListener("touchmove",e=>{if(!t)return;const p=e.touches[0],d=p.clientY-t.y;if(!t.on){if(Math.abs(d)<4&&Math.abs(p.clientX-t.x)<4)return;if(d<=Math.abs(p.clientX-t.x)||s.scrollTop>0||!e.cancelable){t=null;return}t.on=true;t.y=p.clientY;t.at=e.timeStamp;pull(0);e.preventDefault();return}e.preventDefault();const w=e.timeStamp-t.at;if(w>0)t.v=.6*(d-t.d)/w+.4*t.v;t.d=d;t.at=e.timeStamp;pull(Math.max(0,d))},{passive:false});
const end=e=>{if(!t)return;const q=t;t=null;if(q.on)loose(q.d,e.timeStamp-q.at>80?0:q.v)};s.addEventListener("touchend",end);s.addEventListener("touchcancel",()=>{if(t&&t.on)loose(0,0);t=null});
const g=s.firstElementChild;g.addEventListener("click",()=>{if(!s.style.transform)shut()});g.addEventListener("pointerdown",e=>{y=e.clientY;g.setPointerCapture(e.pointerId)});g.addEventListener("pointermove",e=>{if(y!==null&&e.clientY-y>3)pull(e.clientY-y)});
const up=e=>{if(y===null)return;const d=e.clientY-y;y=null;loose(d,0)};g.addEventListener("pointerup",up);g.addEventListener("pointercancel",up)}`;
/** A button and the card it opens. `card` is HTML. */
/**
 * The seven text sizes, in px. Every size on a page is one of these (his pick "1A", Dec 29 2026, after a review counted 21). Text that is fitted to its space (a name on a poster, the number beside a row of the brief, a typed question) takes the largest of these that fits. Drawings (SVG) have their own. scripts/app-test.ts fails on any other size.
 * Choosing between two or four views is always the gray pill, `.sg` here: a group of buttons, each holding a span. A row of dark chips (`.cs` in src/overtime.ts) is only for picking one of many.
 * A row that leads somewhere else at the end of a page is `.er`.
 */
export const TEXT_SIZES = [14, 16, 18, 22, 28, 36, 44];
/** `inline`: words inside a line, as a span. A real button there is a box of its own, and Safari sets the line differently around it. */
/** One short gray line with an "i": the long explanation waits in the slide-up card (his card "All three", Dec 29 2026, after gray paragraphs under every section). The whole line is the button, so a thumb can hit it. */
export const tapNote = (short: string, title: string, rest: string): string => opens("tn", `<span>${esc(short)}</span><i aria-hidden="true">i</i>`, esc(title), `<p>${esc(rest)}</p>`);
export const opens = (cls: string, label: string, title: string, card: string, inline = false) => `<${inline ? 'span role="button" tabindex="0"' : 'button type="button"'} class="${cls}" data-sheet aria-haspopup="dialog">${label}</${inline ? "span" : "button"}><template><h3>${title}</h3>${card}</template>`;

/** Id of the deployed version, set per request. Pages carry it so an open page can tell when a newer one is live. */
export const build = { id: "dev", test: false };

/** What makes a phone open the site full screen from its home screen (src/appicon.ts). */
const homeScreen = () => `<link rel="manifest" href="${MANIFEST_PATH}"><link rel="apple-touch-icon" href="${iconPath(180)}"><link rel="icon" type="image/png" sizes="96x96" href="${TAB_PATH}">${launchLinks()}<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${NAME}">`;
/** What a link to a page looks like when it is texted: her picture, the site's name and `title`. A phone keeps what it saw when the link was sent, so never put a score in it. */
/** A picture of its own beside a texted link, in place of hers: a whole address, 1200 by 630 (a shared answer, src/sharepic.ts). */
export interface LinkPic { src: string; alt: string }
const linkCard = (title: string, about = "", pic: LinkPic = { src: `https://dastonarman.com${CARD_PATH}`, alt: "Lion asleep around a basketball" }) => `<meta property="og:site_name" content="${NAME}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}">${about ? `<meta property="og:description" content="${esc(about)}">` : ""}<meta property="og:image" content="${esc(pic.src)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(pic.alt)}"><meta name="twitter:card" content="summary_large_image">`;
const NAV = /^<div class="nav">.*?<\/nav><\/div>/s;

/** A whole page. Its own styles and script are marked data-page: src/app.ts swaps them, with <main>, when someone moves between pages. The bottom bar sits outside <main> so it never moves. A page without the bar (sign in, a shared answer) stands alone and gets neither. `link` is its title in a text message, when that should say more than the tab does. */
export const page = (title: string, inner: string, extra: { script?: string; css?: string; head?: string; link?: string; about?: string; pic?: LinkPic; status?: number; lion?: boolean } = {}) =>
{
  const bar = NAV.exec(inner)?.[0] ?? "", body = inner.slice(bar.length), sheet = !!bar || body.includes("data-sheet");
  // Lion moves wherever she is drawn (src/lionlive.ts). `lion` is for a page she can arrive on later, as home is
  const cat = extra.lion || body.includes('class="lion'), code = `${cat ? (bar ? LION_JS : LION_ALONE) : ""}${extra.script ?? ""}`;
  const nonce = newNonce(); // only scripts carrying it run (src/door.ts). src/app.ts hands the open page's own to the script of each page it swaps in
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#ffffff"><link rel="preload" href="${FONT_PATH}" as="font" type="font/woff2" crossorigin>${bar ? homeScreen() : ""}<meta name="build" content="${esc(build.id)}"><script nonce="${nonce}">${PHONE_JS}</script><title>${build.test ? "[Test] " : ""}${esc(title)}</title>${linkCard(extra.link ?? title, extra.about, extra.pic)}${extra.head ?? ""}<style>${CSS}</style><style data-page>${extra.css ?? ""}</style></head><body><main>${body}</main>${bar}${CLOCK}${sheet ? `<dialog id="sheet" tabindex="-1"><button class="grab" aria-label="Close"></button><div></div></dialog><script nonce="${nonce}">${SHEET}</script>` : ""}${bar ? `<script nonce="${nonce}">${APP_JS}</script>` : ""}${code ? (bar ? `<script data-page nonce="${nonce}">app.run(({when,every,redo})=>{${code}\n})</script>` : `<script nonce="${nonce}">${code}</script>`) : ""}</body></html>`,
    { status: extra.status ?? 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": CSP(nonce) } },
  );
};

/** A page with nothing on it (no such page, no games that night): the words say what to do next, and Lion is asleep under them. */
/** Where to go from a page with nothing on it: rows to tap, never links inside the sentence. */
export const goRows = (...rows: [href: string, label: string][]) => `<p class="me">${rows.map(([h, l]) => `<a class="er" href="${h}">${l}</a>`).join("")}</p>`;
export const emptyPage = (title: string, inner: string, status = 404) => page(title, inner + lionAsleep(), { css: LION_CSS, status });

export const loginPage = (err = "", open = false, face: { html: string; script: string; css: string } | null = null) =>
  page("Sign in", `<h1>${NAME}</h1><p class="sub">${open ? `For Daston and Deanna. <a href="/">Everyone else can go straight in.</a>` : "Private."}</p>
${face?.html ?? ""}<form method="post" action="/login"><div class="pick">${USERS.map((u, i) => `<label><input type="radio" name="user" value="${u.id}" ${i === 0 ? "checked" : ""}><span>${u.name}</span></label>`).join("")}</div>
<input type="password" name="pw" placeholder="Password"${face ? "" : " autofocus"} required>${face ? `<button class="wd">Sign in</button>` : `<div class="row"><button>Sign in</button></div>`}</form>
${err ? `<p class="warn" role="alert">${esc(err)}</p>` : ""}`, { head: homeScreen(), link: NAME, script: face?.script, css: face?.css });
