/**
 * Moving between pages without a reload, so the site feels like an app (Daston, Dec 27 2026: "Home screen icon, full screen, no page reloads").
 *
 * Every page still works as a normal page: the server sends the same whole page either way. On a tap, this script fetches the next page, puts its <main>, its styles and its title in
 * place of the old ones, and runs its script. The bottom bar and the box in the middle stay where they are. The page you left is kept as it was, so going back is instant and an answer
 * being written on Ask carries on. Anything unexpected (a sign-in page, an error, a newer version of the site) falls back to a normal load.
 *
 * A page's script runs inside app.run(({when, every, redo}) => ...). Because pages now outlive a tap, it must never listen on document or window, or start a repeating timer, by itself:
 *   when(document | window, type, fn)  heard only while the page is showing. "pageshow" and "pagehide" also fire when the page is come back to or left.
 *   every(fn, ms)                      runs only while the page is showing.
 *   redo()                             loads this page again, now or when it is next opened.
 * Listeners on the page's own elements are fine. scripts/app-test.ts fails on a page script that breaks this.
 */
import { WAIT_CSS, WAIT_JS } from "./askwait";
import { LION_CSS, lionAsleep } from "./lion";

/** Pages this can swap in. The rest (sign in, admin, shared answers) load normally. */
export const INSIDE = /^\/(?:games(?:\/[\d-]+)?|game\/\d+(?:\/preview)?|news(?:\/(?:happened|hurt|said))?|hurt|search|trade\/\d+|idea(?:\/[\d-]+)?|brief(?:\/off)?(?:\/[\d-]+)?|stats(?:\/(?:teams|players|awards|with|changed|rim|coaches|chapters|styles|next|best(?:\/(?:shooting|passing|guarding|own-shot|finishing))?))?|award\/\w{3,6}|player\/\d+(?:\/why)?|team\/[a-z]+(?:\/(?:season|why))?|pair\/\d+-\d+|coach\/\d+|ask|history|q\/\d+|privacy|account(?:\/(?:alerts|stars|password|face|devices|friends(?:\/[\w-]{16})?))?)?$/;
/** How long a kept page may stand in for its tab, in minutes. Home refreshes itself, the news is saved every five minutes, and Ask holds a question or an answer.
 * An older one, up to `OLD` times as long, still opens at once and is renewed behind it as soon as nothing is moving. A tab waited 1 to 1.5 s on a thin line before (his recording, Dec 29 2026: "navigating between screens smoothly"). Never Ask or search: that would be a new, empty page over what he typed. */
const KEEP = { "/": 10, "/news": 5, "/ask": 30, "/stats": 30, "/search": 5 }, OLD = 6;
/** Tabs fetched ahead once a page has settled, so the first tap on one waits for nothing. Not home: for a friend's first visit it is the welcome, which is shown once. */
const AHEAD = ["/news", "/stats", "/ask", "/search"];

/**
 * `#clock` is the plain strip behind the iPhone's clock. Without one it can find, iOS 26 and later lays its own blur there, which reached down over the first heading of every page (his screenshots, Dec 28 2026).
 * WebKit looks for it by asking what is a few pixels from the top, in the middle (`fixedContainerEdges` in LocalFrameView.cpp), so it must be a real element: a `:before` answers as `body`, which isn't fixed. Keep it fixed, full width, opaque and more than 10 px tall.
 * It reaches 12 px past the clock because apps that stopped at the clock still got the blur; pages start 16 px past it. It sits under a game's score, which stays at the top itself.
 * On the home screen its lower edge gets the bottom bar's thin line once you scroll, so what goes under it goes under something. It was a soft fade for two days, and smudged every page (Daston, Dec 30 2026: "I don't really like how the top part fades like this on scroll. Feels weird imo"). A page with a colored top has no line: the color is the edge.
 */
/**
 * `#over` is what shows when a page with a colored top is pulled down: the same color, all the way to the strip, instead of a white band (his recording, Dec 28 2026). It lies behind the page, which is solid then, so it is only seen in the gap.
 * A page with a colored top gives its color to both with `topColor`. When such a page is loaded in full it does not fade in: during that fade the strip is only a picture, and the iPhone put white behind the clock (his recording, Dec 28 2026). `when` = only while something on the page is showing.
 */
export const CLOCK = `<div id="clock" aria-hidden="true"></div><div id="over" aria-hidden="true"></div>`;
export const topColor = (color: string, when = "") => `${when}#clock,${when}#over{background:${color}}${when}#clock:after{display:none}@media(display-mode:standalone) and (max-width:640px){${when}#over{display:block}${when}main{background:var(--bg)}}@view-transition{navigation:none}`;
/**
 * A row looks pressed only after a tenth of a second, or every scroll that starts on one blinks (his recording, Dec 29 2026). A slow scroll, or a thumb that rests first, still blinked
 * (his recording, Dec 30), so once the finger moves nothing looks pressed until the next touch (`.moving` on the page, set below). What was tapped stays pressed by `.going` until its page is there, a quarter of a second at most: see `go`.
 */
export const APP_CSS = `main:focus{outline:0}#nosig{margin:0 -18px 14px;padding:10px 18px;background:var(--pale);font-size:16px}#nosig:has(+#live .gm){margin-bottom:0}#nosig+#live .gm>:is(.hdr,.sc){margin-top:0}.nav{view-transition-name:nav}.tabs a,.back{touch-action:manipulation;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}.tabs a:active,.back:active{opacity:.5}main a.going{opacity:.55}html.moving main :is(a,button,.hasgo):is(:active,:has(:active)):not(.going){opacity:1!important;transition:none!important}:is(main a:not(.back),main button):active{transition:opacity 0s .1s,background-color 0s .1s}
#clock{position:fixed;z-index:3;top:0;left:0;right:0;height:env(safe-area-inset-top);background:var(--bg)}@media(display-mode:standalone){#clock{height:calc(env(safe-area-inset-top) + 12px)}@supports(animation-timeline:scroll()){#clock:after{content:"";position:absolute;left:0;right:0;top:100%;height:1px;background:var(--line);pointer-events:none;animation:soft linear both;animation-timeline:scroll(root);animation-range:0 16px}}}@keyframes soft{from{opacity:0}}#over{display:none;position:fixed;z-index:-1;top:0;left:0;right:0;height:50vh}
#load{position:fixed;z-index:7;top:env(safe-area-inset-top);left:0;right:0;height:3px;overflow:hidden;opacity:0;pointer-events:none}#load.on{opacity:1;transition:opacity .1s .25s}#load:before{content:"";display:block;width:40%;height:100%;background:var(--fg);border-radius:2px}#load.on:before{animation:ld 1s ease-in-out infinite}@keyframes ld{from{transform:translateX(-100%)}to{transform:translateX(250%)}}
#oops{position:fixed;z-index:7;left:16px;right:16px;bottom:calc(var(--dock) + 12px + env(safe-area-inset-bottom));max-width:480px;margin:auto;padding:13px 18px;border-radius:14px;background:var(--fg);color:#fff;font-size:16px;text-align:center}#oops[hidden]{display:none}
::view-transition{pointer-events:none}[data-go]::view-transition-group(nav){animation:none}
[data-go]::view-transition-old(root),[data-go]::view-transition-new(root){mix-blend-mode:normal;animation:.4s cubic-bezier(.32,.72,0,1) both}
[data-go=in]::view-transition-old(root){animation-name:off-l}[data-go=in]::view-transition-new(root){animation-name:on-r}[data-go=out]::view-transition-old(root){animation-name:off-r;z-index:1}[data-go=out]::view-transition-new(root){animation-name:on-l}
@keyframes on-r{from{transform:translateX(100%)}}@keyframes off-l{to{transform:translateX(-30%);filter:brightness(.88)}}@keyframes on-l{from{transform:translateX(-30%);filter:brightness(.88)}}@keyframes off-r{to{transform:translateX(100%)}}
${WAIT_CSS}`;

/** `timed(url, ms)` keeps how long a page took to open; the times are sent together when the app is put away (src/phone.ts). */
const TIMES_JS = `const times=[],timed=(u,ms)=>{if(ms<2e4&&times.length<40)times.push([u.split("?")[0],Math.round(ms)])},sendTimes=()=>{if(times.length)navigator.sendBeacon?.("/api/phone",JSON.stringify({times:times.splice(0)}))};`;

/** `data-off` = tried again by itself, as soon as there is a signal. */
export const NO_LOAD_WORDS = `<h1>Couldn’t load this page</h1><p class="sub" data-off>Check your signal.</p><p><button type="button">Try again</button></p>`;
/** What going back shows with no signal. It is sent with every page, because it can't be fetched then. */
const NO_LOAD = `<title>Couldn’t load</title><style data-page>${LION_CSS}</style><main>${NO_LOAD_WORDS}${lionAsleep()}</main>`;
/** The words over a page from before the signal went, the same whether it was saved (src/offline.ts) or is still open. */
export const SEEN_AT = `const seenAt=(p,at)=>{const d=new Date(at),n=new Date(),y=new Date();y.setDate(n.getDate()-1);const t=d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}),on=x=>d.toDateString()===x.toDateString();return"No signal. "+(p.startsWith("/news")?"News":"Scores")+" as of "+(on(n)||n-d<216e5?"":on(y)?"yesterday, ":d.toLocaleDateString("en-US",{month:"short",day:"numeric"})+", ")+t+"."};`;
export const APP_JS = `const app=(()=>{const D=document,H=history,INSIDE=${INSIDE},KEEP=${JSON.stringify(KEEP)},bar=D.querySelector(".nav"),mine=D.querySelector("meta[name=build]").content,nonce=D.currentScript.nonce;${SEEN_AT}
const at=u=>{const x=new URL(u,location.href);return(x.pathname==="/games"?"/":x.pathname)+x.search},id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const view=(d,u)=>({url:at(u),main:d.querySelector("main"),css:d.querySelector("style[data-page]"),title:d.title,on:[...d.querySelectorAll(".tabs a")].findIndex(a=>a.className==="on"),keys:new Set(),hooks:[],timers:[],y:0,left:0,code:null});
${TIMES_JS}let cur=view(D,location.href),seq=0,ctrl=null,mineBack=false,hid=0,away=0;const kept=[cur],ready={};
const mark=i=>[...bar.querySelectorAll("a")].forEach((a,j)=>{a.className=i===j?"on":"";i===j?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current")});
const drop=v=>{v.hooks.forEach(h=>h.t.removeEventListener(h.type,h.g));v.timers.forEach(clearInterval);const i=kept.indexOf(v);if(i>=0)kept.splice(i,1)};
const fire=(v,type)=>v.hooks.forEach(h=>{if(h.t===window&&h.type===type)h.fn(new Event(type))});
const run=fn=>{const v=cur;fn({when:(t,type,fn)=>{const g=e=>{if(v===cur)fn(e)};t.addEventListener(type,g);v.hooks.push({t,type,fn,g})},every:(fn,ms)=>v.timers.push(setInterval(()=>{if(v===cur)fn()},ms)),redo:()=>{if(v===cur)go(v.url,{how:"replace",fresh:true,y:scrollY,quiet:true});else drop(v)}})};
const ui=(()=>{const l=D.createElement("div");l.id="load";D.body.append(l);const o=D.createElement("div");o.id="oops";o.hidden=true;o.setAttribute("role","status");D.body.append(o);return{on:x=>l.classList.toggle("on",x),oops:t=>{o.textContent=t;o.hidden=false;clearTimeout(o.t);o.t=setTimeout(()=>{o.hidden=true},4000)}}})();
${WAIT_JS}
const get=(u,signal,form)=>fetch(u,{cache:"no-store",signal,headers:{accept:"text/html"},...(form&&{method:"POST",body:form})}).then(async r=>({url:r.url,ok:r.ok&&(form||!r.redirected)&&(r.headers.get("content-type")||"").includes("html"),saved:+r.headers.get("x-saved"),nonce:(/'nonce-([^']+)/.exec(r.headers.get("content-security-policy"))||[])[1],html:await r.text()}));
// going back, the browser scrolls the page still showing to where the next one was. This undoes it before anything is drawn
const hold=()=>{const y=scrollY;requestAnimationFrame(()=>scrollTo(0,y))};
// An iPhone reads the color behind its clock from the page, but not while a page slides in: a player's page came in under a white strip that turned half a second later (his recording, Dec 28 2026). So the strip takes the next page's color first, and the slide starts a moment after. A tap in that moment finishes the change at once
const K=D.getElementById("clock"),shade=()=>getComputedStyle(K).backgroundColor,topOf=v=>(/(?:^|})\\s*#clock,#over\\{background:(#[0-9a-f]+)/i.exec(v.css.textContent)||[])[1]||"var(--bg)";let due=null;const flush=()=>{if(due)due()};
// puts a page in place of the one showing. A page seen before comes back as it was left
const show=(v,o)=>{flush();const u=new URL(o.to||v.url,location.href),k=o.key||(o.how==="replace"&&H.state&&H.state.k)||id();
if(o.how==="push"){cur.main.querySelector(".going")?.classList.remove("going");H.pushState({k,prev:cur.url},"",u)}else if(o.how==="replace")H.replaceState({...(o.quiet&&H.state),k,prev:H.state&&H.state.prev},"",u);
const swap=()=>{K.style.background="";const old=cur;if(old!==v){fire(old,"pagehide");old.left=Date.now();old.y=scrollY;D.getElementById("sheet")?.close();window.tap?.clear();old.main.replaceWith(v.main);old.css.replaceWith(v.css);if(o.how!=="push")old.keys.delete(k)}
v.keys.add(k);cur=v;const i=kept.indexOf(v);if(i>=0)kept.splice(i,1);kept.push(v);if(o.fresh&&old!==v&&old.url===v.url)drop(old);while(kept.length>8)drop(kept[0]);
D.title=v.title;mark(v.on);lost=null;const spotOf=o.how==="push"&&u.hash.length>1&&v.main.querySelector("#"+CSS.escape(u.hash.slice(1)));if(spotOf)spotOf.scrollIntoView();else scrollTo(0,o.y??v.y);if(!o.quiet&&D.activeElement?.id!=="pen"){v.main.tabIndex=-1;v.main.focus({preventScroll:true})}
if(v.code!==null){const s=D.createElement("script");s.nonce=nonce;s.textContent=v.code;v.code=null;D.body.append(s);s.remove()}else fire(v,"pageshow");wait.turn();if(o.tap)requestAnimationFrame(()=>{if(o.away===away&&!D.getElementById("nosig"))timed(v.url,performance.now()-o.tap)})};
const calm=!o.dir||!D.startViewTransition||matchMedia("(prefers-reduced-motion:reduce)").matches;if(calm)return swap();
const slide=()=>{D.documentElement.dataset.go=o.dir;if(o.how==="pop")hold();const t=D.startViewTransition(swap);t.ready.catch(()=>{});t.finished.catch(()=>{}).finally(()=>{if(D.documentElement.go===t)delete D.documentElement.dataset.go});D.documentElement.go=t};
if(!K.offsetHeight)return slide();const was=shade();K.style.background=topOf(v);if(shade()===was)return slide();if(o.how==="pop")hold();const w=setTimeout(()=>{due=null;slide()},100);due=()=>{clearTimeout(w);due=null;swap()}};
const built=(d,u,r)=>{const v=view(d,u);if(v.on<0)v.on=cur.on;/* a player, a team, a pair: the tab he came from stays lit */v.code=[...d.querySelectorAll("script[data-page]")].find(s=>s.getAttribute("nonce")===r.nonce)?.textContent??"";/* only the page's own script: the server says which in the header, where text on the page can't reach */return v};
const go=async(to,o)=>{const u=new URL(to,location.href),n=++seq;if(ctrl)ctrl.abort();const full=()=>{o.how==="pop"?location.reload():o.how==="replace"?location.replace(u):location.assign(u)};
let r;const c=ctrl=new AbortController(),timer=setTimeout(()=>c.abort(),20000);if(!o.quiet)ui.on(true);
const q=at(u),got=ready[q];delete ready[q];try{if(got&&!o.quiet&&!o.fresh&&Date.now()<got.till)r=await got.p.catch(()=>null);if(!r||!r.ok||r.saved)r=await get(u,c.signal)}catch(e){r=null}clearTimeout(timer);if(n!==seq)return;ui.on(false);
if(!r){if(o.quiet)return;mark(cur.on);if(o.how!=="pop")return ui.oops("Couldn’t load that. Try again.");
const d=new DOMParser().parseFromString(${JSON.stringify(NO_LOAD)},"text/html"),v=view(d,u);v.on=cur.on;v.main.querySelector("button").onclick=()=>go(v.url,{how:"replace",fresh:true});return show(v,{...o,fresh:true})}
if(o.quiet&&r.saved)return line(cur.main,r.saved);// still no signal: what is on the page stays
if(o.still){while(n===seq&&(Date.now()-moved<1200||D.querySelector("dialog[open],#tb,.tfo")||cur.main.contains(D.activeElement)&&D.activeElement.matches("input,textarea")))await new Promise(k=>setTimeout(k,300));if(n!==seq)return;const l=cur.main.querySelector("#nosig");o.y=Math.max(0,scrollY-(l?l.offsetHeight+14:0))}
if(!r.ok)return full();const d=new DOMParser().parseFromString(r.html,"text/html");if(!d.querySelector(".nav")||d.querySelector("meta[name=build]")?.content!==mine)return full();
const v=built(d,u,r);
// The phone keeps a picture of the page being left, for the swipe back, and takes it of what it last put on the screen. A row still pressed then, or let go
// only a frame or two before, was gray in it for half a second after coming back (his recordings, Dec 31 2026). So a row lets go a quarter of a second after
// the tap at the latest, when the line on top takes over (open, below), and a page never changes sooner than 70 ms after it let go: only a page that is there
// within a third of a second of the tap waits, and no longer than that
if(o.how==="push"&&o.tap){const g=cur.main.querySelector(".going");if(g)g.classList.remove("going");const left=(g?performance.now():o.tap+250)+70-performance.now();if(left>0){await new Promise(k=>setTimeout(k,left));if(n!==seq)return}}
show(v,{...o,to:u,fresh:o.fresh||cur.url===v.url})};
// No signal (src/offline.ts): the line over a page that is older than it looks, put there or, with no time, taken away. What is being read stays where it is
let moved=0;const line=(m,at)=>{const l=m.querySelector("#nosig");if(!at===!l)return;const here=m===cur.main&&scrollY>0,k=l?l.nextElementSibling:m.firstElementChild,y=here?k.getBoundingClientRect().top:0;if(l)l.remove();else{const e=D.createElement("p");e.id="nosig";e.setAttribute("role","status");e.textContent=seenAt(cur.url,at);m.prepend(e)}
if(here)scrollBy(0,k.getBoundingClientRect().top-y);dispatchEvent(new Event("resize"))};
// home and a game ask for their scores by themselves and take the line away (POLL in src/live.ts). Any other page is loaded again as soon as that works, never under a moving thumb, an open card or another page on its way
const retry=()=>{if(!D.hidden&&cur.main.querySelector("#nosig,[data-off]")&&!cur.main.querySelector("#live")&&!D.querySelector("dialog[open],#tb,.tfo,#load.on"))go(cur.url,{how:"replace",fresh:true,quiet:true,still:true})};
setInterval(retry,15000);addEventListener("online",retry);addEventListener("scroll",()=>{moved=Date.now()},{passive:true});D.addEventListener("visibilitychange",retry);
if("serviceWorker"in navigator)addEventListener("load",()=>{const S=navigator.serviceWorker,first=!S.controller;S.register("/sw.js",{updateViaCache:"none"}).then(()=>S.ready).then(r=>r.active.postMessage({seen:cur.url,build:mine,files:first?performance.getEntriesByType("resource").map(x=>new URL(x.name)).filter(x=>x.origin===location.origin&&x.pathname.startsWith("/f/")).map(x=>x.pathname):[]})).catch(()=>{})});
const tab=u=>kept.findLast(v=>v.url===u&&v!==cur&&KEEP[u]&&Date.now()-v.left<KEEP[u]*(u==="/ask"||u==="/search"?1:${OLD})*6e4);
const ahead=()=>{if(!D.hidden&&navigator.onLine!==false)for(const u of ${JSON.stringify(AHEAD)}){if(cur.url===u||tab(u)||ready[u]&&Date.now()<ready[u].till)continue;const p=get(u);p.catch(()=>{});ready[u]={till:Date.now()+KEEP[u]*6e4,p}}};if(bar)addEventListener("load",()=>setTimeout(ahead,1500));
// going to a place: a tab comes back the way it was left, everything else is fetched
const open=(href,dir,a)=>{const u=new URL(href,location.href),url=at(u);if(url===cur.url)return go(u,{how:"replace",fresh:true});const v=!u.hash&&tab(url);if(v){++seq;if(ctrl)ctrl.abort();ui.on(false);const old=Date.now()-v.left>KEEP[url]*6e4;show(v,{how:"push",dir});v.main.dispatchEvent(new Event("opened"));/* a search box empties: src/listfind.ts, and so does Ask: src/chatui.ts */wait.turn();if(old)go(url,{how:"replace",fresh:true,quiet:true,still:true});return}// what was tapped stays pressed until its page is there
if(a){a.classList.add("going");setTimeout(()=>a.classList.remove("going"),250)}// until its page is there, a quarter of a second at most: then the line on top says it is on its way; tap: not counted when the app was put away in between, or when there was no signal
go(u,{how:"push",dir,tap:performance.now(),away})};
const linkOf=e=>{const a=e.target.closest?.("a[href]");if(!a||a.target||a.hasAttribute("download")||a.origin!==location.origin||!INSIDE.test(a.pathname))return null;return a};
const inBar=a=>a.closest(".nav")||a.classList.contains("back")||"pen"in a.dataset;
// an iPhone brings up its keyboard only during a tap, and search may still be on its way then: a box nobody sees takes the keyboard at once and hands it, with what was typed, to the real one (src/search.ts)
const pen=()=>{const i=D.createElement("input");i.id="pen";i.setAttribute("aria-label","Search");i.style.cssText="position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px";i.onblur=()=>i.remove();D.body.append(i);i.focus({preventScroll:true});setTimeout(()=>i.remove(),4000)};
// "auto", though the scrolling is done here: with "manual" an iPhone shows a white page under a swipe back whenever the two pages are scrolled differently (WebKit's ViewGestureControllerIOS drops its picture of the page)
H.scrollRestoration="auto";const s=H.state;if(s&&s.k){cur.keys.add(s.k);let y=0;try{y=+sessionStorage.getItem("y:"+s.k)||0}catch(e){}if(y)addEventListener("DOMContentLoaded",()=>scrollTo(0,y))}else{const k=id();cur.keys.add(k);H.replaceState({k,prev:null},"");// back from signing in with Google: where the page was (src/signin.ts)
try{const b=JSON.parse(sessionStorage.getItem("back")||"null");sessionStorage.removeItem("back");if(b&&b.y&&b.p===location.pathname&&Date.now()-b.at<9e5)addEventListener("DOMContentLoaded",()=>scrollTo(0,b.y))}catch(e){}}
// a page that holds the thing a tab is for (the ask box on a live game) marks it data-tab: the tab jumps there, and a second tap goes back to where you were. On a tab that isn't open, "reach" asks the page to open it first and "leave" to go back (src/gametabs.ts)
// It gets room to land under the score and to answer in, and only then: otherwise that room is an empty half screen at the end of the page
const here=u=>u!==cur.url&&cur.main.querySelector('[data-tab="'+u+'"]');const jump=b=>{const tell=t=>b.dispatchEvent(new Event(t,{bubbles:true}));const from=scrollY;const hid=!b.offsetHeight;if(hid)tell("reach");b.classList.add("room");const y=Math.min(D.documentElement.scrollHeight-innerHeight,Math.round(b.getBoundingClientRect().top+scrollY-(parseFloat(getComputedStyle(b).scrollMarginTop)||0)));if(cur.from!=null&&Math.abs(scrollY-y)<4){if(cur.hid)tell("leave");scrollTo(0,cur.from);cur.from=null;b.classList.remove("room")}else{cur.from=from;cur.hid=hid;scrollTo(0,y)}};
// only the bar and the back arrow load ahead of the tap: opening a game starts work on the server, so a thumb that is only scrolling must not
D.addEventListener("pointerdown",e=>{const a=linkOf(e);if(!a||!inBar(a)||at(a.href)===cur.url||here(at(a.href))||tab(at(a.href)))return;const u=at(a.href);if(ready[u]&&Date.now()<ready[u].till)return;const p=get(a.href);p.catch(()=>{});ready[u]={till:Date.now()+8000,p}},{passive:true});
// a finger that moves is scrolling: nothing under it looks pressed any more. The phone keeps a row pressed a moment after the finger is gone, so this lasts until the next touch
let tx=0,ty=0;const still=D.documentElement.classList;D.addEventListener("touchstart",e=>{tx=e.touches[0].clientX;ty=e.touches[0].clientY;still.remove("moving")},{passive:true});D.addEventListener("touchmove",e=>{const t=e.touches[0];if(!still.contains("moving")&&Math.abs(t.clientX-tx)+Math.abs(t.clientY-ty)>3)still.add("moving")},{passive:true});
D.addEventListener("click",e=>{flush();if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;/* a face inside a row: his page, and the row does nothing (src/nametap.ts) */const f=e.target.closest?.("[data-man]");if(f){e.preventDefault();return open(new URL(f.dataset.man,location.href).href,"in",f.closest("a,button"))}const a=linkOf(e);if(!a)return;e.preventDefault();const url=at(a.href);
if(a.closest(".nav")){const b=here(url);if(b)return jump(b);if(url===cur.url&&!cur.main.dispatchEvent(new Event("again",{cancelable:true})))return;/* Ask had a question on it and is empty now */if(url===cur.url&&scrollY>0)return scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"instant":"smooth"});mark([...bar.querySelectorAll("a")].indexOf(a));return open(a.href)}
if(a.classList.contains("back")){if(H.state&&H.state.prev&&(H.state.prev===url||"any"in a.dataset)){mineBack=true;return H.back()}return open(a.href,"out",a)}/* search comes up in place and goes the same way, with no slide */if("pen"in a.dataset){pen();return open(a.href,"",a)}if("quit"in a.dataset&&H.state&&H.state.prev)return H.back();open(a.href,"in",a)});
// A change to a friend or a sign-in: the answer takes this page's place, or goes back to the list it was opened from, so a swipe back never shows what was just changed (his recording, Dec 29 2026: a stopped link was there again). Forms with a password or a sign-out in them load in full
const change=async(f,b)=>{if(f.sent)return;f.sent=true;const n=++seq;if(ctrl)ctrl.abort();ui.on(true);let r=null;try{r=await get(f.action,null,new URLSearchParams(new FormData(f,b)))}catch(e){}f.sent=false;if(n!==seq)return;ui.on(false);if(!r)return ui.oops("That didn’t go through. Try again.");
const u=new URL(r.url),d=new DOMParser().parseFromString(r.html,"text/html"),to=at(u);if(!r.ok||!INSIDE.test(u.pathname)||!d.querySelector(".nav")||d.querySelector("meta[name=build]")?.content!==mine)return location.replace(u);
kept.filter(v=>v!==cur&&v.url.startsWith("/account")).forEach(drop);if(to!==cur.url&&H.state?.prev===to){mineBack=true;return H.back()}const same=to===cur.url;show(built(d,u,r),{how:"replace",fresh:true,to:u,y:same?scrollY:0})};
D.addEventListener("submit",e=>{const f=e.target,u=new URL(f.action,location.href);if(!e.defaultPrevented&&f.method==="post"&&u.origin===location.origin&&/^\\/account\\/(friends(\\/(link|[\\w-]{16}))?|devices)$/.test(u.pathname)){e.preventDefault();return change(f,e.submitter)}if(e.defaultPrevented||f.method!=="get"||u.origin!==location.origin||!INSIDE.test(u.pathname))return;e.preventDefault();u.search=new URLSearchParams(new FormData(f));D.activeElement?.blur();if(u.pathname===location.pathname)return go(u,{how:"replace",fresh:true});/* a search on the page it is on: one step back still leaves the page */open(u.href)});
addEventListener("popstate",e=>{flush();const url=at(location.href),k=e.state&&e.state.k,dir=mineBack?"out":"";mineBack=false;if(!k){H.replaceState({k:[...cur.keys][0],prev:null},"");if(url===cur.url)return}
const v=kept.find(v=>v.keys.has(k)&&v.url===url);if(v){++seq;if(ctrl)ctrl.abort();ui.on(false);if(v!==cur)show(v,{how:"pop",key:k,dir})}else{hold();go(location.href,{how:"pop",key:k,dir})}});
// Coming back from another app leaves the page where the thumb left it. While an app is away an iPhone draws its page at other sizes, and a page made shorter is pushed to its end and stays there (his words, Dec 30 2026: "It auto scrolled me to bottom when I re opened the app"). So the place from before is kept, and used again once the page is as wide and as long as it was, unless a finger, a key or another page came first. The welcome has its own (src/welcome.ts), because its length follows the screen's
const spot=()=>{const e=D.scrollingElement;return{y:scrollY,w:e.clientWidth,l:e.scrollHeight}};let last=spot(),lost=null,till=0;const lose=()=>{if(!lost)lost=last;till=Date.now()+2000};
const put=()=>{if(!lost||D.hidden)return;if(Date.now()>till){lost=null;return}const n=spot();if(n.w===lost.w&&n.l===lost.l&&Math.abs(n.y-lost.y)>1)scrollTo({top:lost.y,behavior:"instant"})};
addEventListener("scroll",()=>{if(lost)put();if(!lost)last=spot()},{passive:true});addEventListener("resize",e=>{if(!e.isTrusted)return;/* the one from line() */lose();put();requestAnimationFrame(put)});D.addEventListener("visibilitychange",()=>{if(D.hidden){if(!lost)last=spot();lose()}else if(lost){till=Date.now()+2000;put();requestAnimationFrame(put)}});for(const k of["pointerdown","touchstart","wheel","keyup"])addEventListener(k,()=>{lost=null},{passive:true,capture:true});
const keep=()=>{try{sessionStorage.setItem("y:"+(H.state&&H.state.k),String(Math.round(scrollY)))}catch(e){}};addEventListener("pagehide",keep);
// an app left in the background for a while opens on what is true now, without anyone refreshing it
D.addEventListener("visibilitychange",()=>{if(D.hidden){hid=Date.now();away++;keep();sendTimes();return}if(hid&&Date.now()-hid>6e5&&/^\\/(news|brief(\\/off)?)?$/.test(cur.url)&&!D.querySelector("dialog[open],#tb,.tfo"))go(cur.url,{how:"replace",fresh:true,quiet:true,y:scrollY});hid=0});
/** true while a kept page holds words someone typed or an answer being written: a reload would lose them */
const busy=()=>kept.some(v=>[...v.main.querySelectorAll("textarea,#box input,#box .one")].some(t=>t.value||t.className==="one")||[...v.main.querySelectorAll(".stat:not(.warn)")].some(s=>s.textContent));
return{run,busy,line,wait:wait.add,turn:wait.turn}})();`;
