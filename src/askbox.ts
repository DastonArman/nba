/**
 * The Ask page before a question is asked: a big place to type on the top half of the screen, names to tap under it ("Writes itself", Daston's pick, Dec 28 2026).
 * Empty, it types out example questions by itself. As you type it finishes your question in gray and offers up to three about the name you typed; a tapped one fills the box, a second tap puts back what was there, and the arrow sends it (his pick, Dec 28 2026).
 * The typing area never changes size and the suggestions sit inside it, above the keyboard, so nothing he is about to tap moves; it stays put while the names scroll under it, so a tapped name always shows its questions. What it knows comes from src/askstart.ts.
 */
import type { AskName, AskStart } from "./askstart";
import { topColor } from "./app";
import { esc } from "./ui";

/** How long an answer usually takes, in seconds: on the two buttons, and over the question while it is answered (src/chatui.ts). His own Quick ones of Dec 2026 took 16 to 32 seconds, Deep ones about 34 in the middle; the buttons said 15 seconds and 1 minute. */
export const USUAL = { quick: 20, deep: 35 };
/** The gray top of Ask, the same under the box and under a question that was sent, so sending one doesn't move it. */
const TOP = "margin:calc(-16px - env(safe-area-inset-top)) -18px 0;padding:calc(20px + env(safe-area-inset-top)) 18px 8px;background:var(--pale);border-radius:0 0 28px 28px", WIDE = "border-radius:28px;margin-top:0;padding-top:22px";
/** How large a question is written, by its length. */
export const SIZE_JS = `const sizeOf=x=>(x.length>110?22:x.length>44?28:36)+"px";`;

export const SEND = `<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>`;

/** Names to tap: tonight's games as pairs, then the players in them, then last night's. */
export function askTaps(s: AskStart | null): string {
  if (!s) return "";
  const by = new Map(s.names.map((n) => [n.n, n])), b = (n: string, small = false) => { const x: AskName | undefined = by.get(n); return x ? `<button type="button" data-n="${esc(n)}" aria-pressed="false"${small ? ` class="s"` : ""} style="color:${esc(x.c)}">${esc(n)}</button>` : ""; };
  const wall = (l: string[], small = false) => (l.length ? `<div class="wall${small ? " w2" : ""}">${l.map((n) => b(n, small)).join("")}</div>` : ""), group = (title: string, inner: string) => (inner ? `<h2>${esc(title)}</h2>${inner}` : "");
  return `<div id="taps">${group(s.day, s.games.map(([x, y]) => `<div class="gm">${b(x)}${b(y)}</div>`).join("") + wall(s.stars, true))}${group(s.lastDay, wall(s.last) + wall(s.lastStars, true))}</div>`;
}
/** The question asked last, first under the box (his pick, Dec 30 2026: the Ask tab always opens the empty box, and this is the way back). The script puts a newer one from this phone in it. */
export const lastRow = (p?: { qid: number; question: string; at?: number }) => `<a id="last" data-at="${p?.at ?? 0}" href="/q/${p?.qid ?? 0}"${p ? "" : " hidden"}><small>Your last question</small><b>${esc(p?.question ?? "")}</b></a>`;
/** The last three different questions asked, each a tap from its saved answer. */
export function pastList(past: { qid: number; question: string }[]): string {
  const seen = new Set<string>(), l = past.filter((p) => { const k = p.question.toLowerCase().replace(/[^\p{L}\d]+/gu, " ").trim(); return !seen.has(k) && seen.add(k); }).slice(0, 3);
  return l.length ? `<div id="past"><h2>Asked lately</h2>${l.map((p) => `<a href="/q/${p.qid}">${esc(p.question)}</a>`).join("")}</div>` : "";
}

/** Common words that also start a player's name: "will", "how", "play". Never read as one unless it is the whole name typed after a first name. */
const COMMON = "the and how why who what when where which will was were are is has have had can could does did do for with without from about than that this they them his her him he she not any all best worst better most more good great bad win wins won lose loses lost play plays playing player players team teams game games season night tonight last this year week today rank ranks change changed changes defense offense shot shots three threes point points mark grant black white green brown young love long hard hall may just been being out back big small new old mid jump post key low high ball".split(" ");
/** Runs inside the page script, after `q`, `form`, `btn` exist and `AS` holds {names, ex, every}. */
export const ASK_JS = `const gh=$("#gh"),fin=$("#fin"),NM=AS.names.map(x=>({...x,k:x.w.split(" ")})),CW=new Set(${JSON.stringify(COMMON)}),still=matchMedia("(prefers-reduced-motion:reduce)").matches;let sel="",pk=null,ei=0,ec=0,ew=0;
const clean=s=>s.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/['’]s\\b/g,"").replace(/[.'’]/g,"").replace(/[^a-z0-9]+/g," ");
// who the words are about. The word being typed may be a start of a name; earlier ones must be whole. A first name before a last name settles which Brown it is
const whoIs=x=>{const t=clean(x),w=t.trim().split(" "),open=!/\\s$/.test(t);for(let i=w.length-1;i>=0;i--){const a=w[i],last=open&&i===w.length-1,part=last&&a.length>2,pre=w[i-1];
 const both=pre&&!CW.has(pre)&&NM.find(n=>{const j=n.k.indexOf(pre);return j>=0&&n.k.some((k,m)=>m!==j&&(k===a||last&&k.startsWith(a)))});if(both)return both;if(a.length<2)continue;
 const hit=NM.filter(n=>n.k.some(k=>k===a||part&&k.startsWith(a)));if(!hit.length||CW.has(a))continue;
 const own=hit.find(n=>clean(n.n).trim()===a)||hit.find(n=>clean(n.n).split(" ").some(k=>k===a||part&&k.startsWith(a)));if(own)return own;if(a.length>3)return hit[0]}return null};
const about=n=>[...(n.q||[]),...AS.every[n.p?"man":"team"].map(t=>t.replaceAll("{n}",n.n))];
// pk = the suggestion that filled the box: the list stays as it was, so a second tap on it puts back what was there
const paint=()=>{const x=q.value;if(pk&&pk.q!==x)pk=null;if(!pk)offer(x);form.style.setProperty("--fs",sizeOf(x));btn.classList.toggle("on",x.trim().length>2);
 fin.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(!!pk&&b.dataset.q===pk.q)));document.querySelectorAll("#taps [data-n]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.n===sel)))};
const offer=x=>{const n=sel?NM.find(m=>m.n===sel):whoIs(x),low=x.toLowerCase(),f=clean(x).trim().split(" ")[0],L=x.length;let l=n&&x.length<90?about(n):[];if(l.includes(x))l=[];
 const end=!sel&&L>2?(l.concat(AS.ex).find(t=>t.toLowerCase().replace(/’/g,"'").startsWith(low.replace(/’/g,"'"))&&t.length>L)||""):"";if(!sel)l.sort((a,b)=>(b===end)-(a===end)||clean(b).startsWith(f+" ")-clean(a).startsWith(f+" "));if(end&&!l.includes(end))l=[end,...l];
 // no gray ending when it would carry the word being typed to the next line, away from what is typed
 gh.innerHTML="";if(!x)gh.textContent=AS.ex[ei].slice(0,still?999:ec);else if(end&&L<=44){const a=document.createElement("span");a.style.visibility="hidden";a.textContent=x;gh.append(a);const n0=a.getClientRects().length;gh.append(end.slice(L));if(a.getClientRects().length!==n0)gh.lastChild.remove()}
 fin.replaceChildren(...l.slice(0,Math.min(3,Math.floor(fin.clientHeight/46))).map(t=>{const b=document.createElement("button");b.type="button";b.dataset.q=t;const i=n?t.indexOf(n.n):-1;if(i<0)b.textContent=t;else{const s=document.createElement("b");s.textContent=n.n;b.append(t.slice(0,i),s,t.slice(i+n.n.length))}return b}))};
q.addEventListener("input",()=>{land();sel="";paint()});
$("#new").addEventListener("mousedown",e=>{if(e.target.closest("#fin,#taps,.ctl"))e.preventDefault()}); // a tap on a name or a suggestion leaves the keyboard as it was
form.addEventListener("click",e=>{const b=e.target.closest("button");land();if(!b)q.focus();else if(b.dataset.q){const t=b.dataset.q;if(pk&&pk.q===t){q.value=pk.was;pk=null}else{pk={q:t,was:pk?pk.was:q.value};q.value=t;gh.textContent=""}paint()}});
$("#taps")?.addEventListener("click",e=>{const b=e.target.closest("[data-n]");if(!b)return;sel=sel===b.dataset.n?"":b.dataset.n;pk=null;q.value=sel;paint();sel?flyName(b):land()});
// the examples write themselves only while the box is empty
if(!still)every(()=>{if(q.value||fresh.hidden)return;const t=AS.ex[ei];if(ec<t.length)ec++;else if(++ew>42){ew=ec=0;ei=(ei+1)%AS.ex.length}gh.textContent=AS.ex[ei].slice(0,ec)},55);
paint();
`;

export const TYPE_CSS = `#f{--fs:36px;position:sticky;z-index:2;top:0;display:flex;flex-direction:column;height:max(336px,calc(53svh - 8px));max-height:560px;${TOP};cursor:text}
#f label{flex:none;font-size:22px;font-weight:700;letter-spacing:-.02em;margin-bottom:8px}.tx{position:relative;flex:none;height:120px}
#q,#gh{position:absolute;inset:0;width:100%;height:100%;min-height:0;margin:0;padding:0;border:0;border-radius:0;background:none;resize:none;font:700 var(--fs)/1.18 Wix,system-ui,sans-serif;letter-spacing:-.03em;white-space:pre-wrap;overflow-wrap:break-word}#q{overflow-y:auto;scrollbar-width:none}#q:focus{outline:0}#gh{color:#737e8f;overflow:hidden;pointer-events:none}
#fin{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden}#fin button{flex:none;width:100%;min-height:46px;padding:8px 0;border-radius:0;border-top:1px solid #d3d9e2;background:none;color:var(--mut);font-size:18px;font-weight:600;line-height:1.3;letter-spacing:-.01em;text-align:left;overflow:hidden;text-overflow:ellipsis}#fin b,#fin [aria-pressed=true]{color:var(--fg)}
.ctl{flex:none;display:flex;align-items:center;gap:8px;padding-top:6px}#modes{flex:1;min-width:0;max-width:300px;background:#dfe3ea}#modes button{flex:1;min-width:0}#modes button span{padding:7px 6px;white-space:nowrap}#modes small{font-size:inherit}#modes:has(>:nth-child(3)) small{display:none}
#go{margin-left:auto;width:50px;height:50px;padding:0;border-radius:25px;display:grid;place-items:center;background:#c3cad5}#go.on{background:var(--fg)}
#taps button,#past a{scroll-margin:max(350px,56svh) 0 80px}#new h2{font-size:16px;font-weight:400;letter-spacing:0;color:var(--mut);margin:20px 0 0}.wall{margin:4px 0}.gm{display:flex;border-bottom:1px solid var(--line)}.gm button{flex:1}
#taps button{min-height:44px;padding:2px 15px 2px 0;border-radius:0;background:none;font-size:28px;font-weight:800;line-height:1.2;letter-spacing:-.04em;text-align:left}#taps .s{font-size:22px;letter-spacing:-.025em}#taps [aria-pressed=true]{text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:5px}
#past{margin-top:26px}#past a{display:block;padding:12px 0;border-bottom:1px solid var(--line);font-size:18px;line-height:1.3;color:var(--body);text-decoration:none}#new>.sub{margin:22px 0 0}
@media(max-height:480px){#f{position:relative}}@media(max-width:350px){#modes small{display:none}#taps button{font-size:28px}#taps .s{font-size:18px}}@media(min-width:677px){#f{${WIDE}}}
#last{display:block;padding:16px 0 14px;border-bottom:1px solid var(--line);color:inherit;text-decoration:none}#last small{display:block;font-size:14px;color:var(--mut)}#last b{display:block;font-size:18px;line-height:1.3;font-weight:600}`;
/** A question that was sent, at the top of its page: where and how it was typed. */
export const ASKED_CSS = `${topColor("var(--top,#eef1f5)")}.card:first-child>.qh{${TOP};padding-bottom:20px}.card:first-child>.qh .q{font:700 var(--fs,28px)/1.18 Wix,system-ui,sans-serif;white-space:pre-wrap;text-wrap:wrap;margin:0}.qh .who{font-size:16px;gap:0 7px;white-space:nowrap}.qh .who b{color:var(--fg);font-weight:600}.qh .kd:empty{display:none}.qh .at{overflow:hidden;text-overflow:ellipsis}.qh .tag{font-size:inherit}.card:first-child>.qh .who{height:44px;margin:-4px 0 4px}.qh .back{flex:none;margin:0 -4px 0 -12px}.qh~.ans{margin-top:18px}
@media(min-width:677px){#clock{background:var(--bg)}.card:first-child>.qh{${WIDE}}}`;
