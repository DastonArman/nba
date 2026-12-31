/**
 * How Ask moves, from a tapped name to the next question (his picks on moving mocks, Dec 30 2026, one for each moment): "1. The name flies up", "2. Arrow becomes step one", "5. The ring fills", "6. One big quote", "8. The list folds up", "10. Word by word", "12. Short answer large", "14. Question steps down".
 * NOTHING HERE MAY MAKE THE ANSWER LATER (his words the same night, on 10: "But don't go word by word too slowly, I hate when it's too slow or artificially slow"). Words are on the page the moment they arrive and only fade in, `FADE` ms each and `SPREAD` ms from the first to the last of a clump; when the answer is finished everything stands there at once. Never add a pace that text has to wait for.
 * So what leaves fades as a copy lying over the page (`gone`), while the page under it is already the new one, and a tap in the middle of any of it works.
 * All of it is off with Reduce Motion and while the page is hidden (`calm`). The steps, ring and words themselves are drawn by `view` in src/chatui.ts, the box by src/askbox.ts.
 */
import { SEND } from "./askbox";

const FADE = 240, SPREAD = 140;
/** How long each step usually takes, in seconds, reading to writing: how fast its ring fills. They add up to a little under USUAL in src/askbox.ts. The ring stops just short of full, because only the next step says this one is done. */
const STEP_SEC = { quick: [2, 5.5, 3, 4], deep: [2, 10, 4, 5] };

export const ASK_MOTION_CSS = `.card{position:relative}.gone{position:absolute!important;z-index:1;margin:0!important;pointer-events:none}.gone,.gone *{animation:none!important}.flying{position:fixed;z-index:5;margin:0;pointer-events:none;transform-origin:0 0;letter-spacing:-.03em}
.flying.go{width:50px;height:50px;border-radius:25px;display:grid;place-items:center;background:var(--fg);color:#fff;transform-origin:50% 50%}
.ans .w{animation:w ${FADE}ms backwards}@keyframes w{from{opacity:0}}.run .ans+.stat{background:#fff}
.sw{position:relative;margin-top:6px}.sw .steps{margin:0}.sw .ln{position:absolute;left:0;right:0;top:0;height:25%;display:flex;flex-direction:column;justify-content:flex-end;pointer-events:none;transition:transform .48s cubic-bezier(.32,.72,0,1) .1s}.ln b{display:block;flex:none;height:2px;margin-bottom:-2px;background:var(--fg);box-shadow:none;transform-origin:0 0}
.steps i{position:relative;transition:background .2s,border-color .2s}.steps .tk path{stroke-dasharray:22;stroke-dashoffset:22}.steps .ok .tk path{stroke-dashoffset:0;transition:stroke-dashoffset .26s ease-out .1s}.steps .ok span,.steps .now span{animation:w .26s backwards}
.steps .rg{position:absolute;left:-2px;top:-2px;transform:rotate(-90deg);opacity:0}.rg circle{stroke-dasharray:63;stroke-dashoffset:5}.steps .now .rg{opacity:1}.now .rg circle{animation:ring var(--s,5s) cubic-bezier(.3,.5,.4,1) var(--d,0s) both}@keyframes ring{from{stroke-dashoffset:63}}
.fin .acts>*,.fin>.srcw,.fin~.reply{animation:up .32s cubic-bezier(.32,.72,0,1) backwards}.fin .acts>*{animation-delay:.05s}.fin~.reply{animation-delay:.1s}@keyframes up{from{opacity:0;transform:translateY(10px)}}
#new.bye{display:block!important;position:absolute;z-index:1;pointer-events:none}main:has(>.bye){position:relative}.bye #f{background:none}.bye #f>:not(#fin,.ctl),.bye #go{visibility:hidden}`;

/** For every page that shows an answer: the pieces `view` moves with. */
export const ASK_MOTION_JS = String.raw`const calm=()=>matchMedia("(prefers-reduced-motion:reduce)").matches||document.hidden,SOFT="cubic-bezier(.32,.72,0,1)",STEPSEC=${JSON.stringify(STEP_SEC)};
const comeIn=(e,from,ms,o)=>e&&e.animate([from,{...("opacity"in from?{opacity:1}:{}),...(from.transform?{transform:"none"}:{})}],{duration:ms,easing:SOFT,fill:"backwards",...o});
// what leaves: laid over the page exactly where it was, faded, and taken away. r = where it stood, home = what it is laid in
const gone=(e,r,home,ms,to)=>{const h=home.getBoundingClientRect();e.classList.add("gone");e.setAttribute("aria-hidden","true");e.style.cssText+=";left:"+(r.left-h.left)+"px;top:"+(r.top-h.top)+"px;width:"+r.width+"px";home.append(e);e.animate([{opacity:1},{opacity:0,...to}],{duration:ms,fill:"forwards"});setTimeout(()=>e.remove(),ms)};
const eachWord=(el,f)=>{const T=document.createTreeWalker(el,5,x=>x.nodeType===3?1:x.matches(".cht")?2:3),L=[];while(T.nextNode())L.push(T.currentNode);let n=0;for(const x of L){const m=x.data.match(/\S+\s*/g);if(!m)continue;if(f)f(x,m,n);n+=m.length}return n};
// a = {n: words already shown, b: when each newer one came}. The page is drawn anew for every piece of text, so a word half way through its fade goes on from there
const fadeWords=(el,a)=>{const now=performance.now(),all=eachWord(el);if(all>a.n){const k=all-a.n,gap=Math.min(12,${SPREAD}/k);for(let i=0;i<k;i++)a.b.push([a.n+i,now+i*gap]);a.n=all}a.b=a.b.filter(x=>now-x[1]<${FADE});if(!a.b.length)return;
 const at=new Map(a.b),low=a.b[0][0];eachWord(el,(x,m,n)=>{if(n+m.length<=low)return;const f=document.createDocumentFragment(),head=x.data.match(/^\s*/)[0];if(head)f.append(head);m.forEach((t,i)=>{const b=at.get(n+i);if(b===undefined)return f.append(t);const s=document.createElement("span");s.className="w";s.style.animationDelay=(b-now).toFixed(0)+"ms";s.textContent=t;f.append(s)});x.replaceWith(f)})};
`;

/** For the Ask page alone, after `form`, `q`, `btn`, `fresh` and `main` exist. */
export const ASK_PAGE_MOTION_JS = String.raw`const flying=(html,cls,r)=>{const e=document.createElement(cls==="go"?"div":"p");e.className="flying "+cls;e.setAttribute("aria-hidden","true");e.innerHTML=html;e.style.left=r.left+"px";e.style.top=r.top+"px";document.body.append(e);return e};
// 1: a tapped name lifts from the list into the box, in its team's color until it is nearly there. The box holds it already, unseen
let air=null;const land=()=>{if(!air)return;const e=air;air=null;e.remove();q.style.color=""};
const flyName=b=>{land();if(calm())return;const r=b.getBoundingClientRect(),t=q.getBoundingClientRect(),c=getComputedStyle(b),px=parseFloat(form.style.getPropertyValue("--fs"))||36,e=flying("","",t),y=r.top+r.height/2;e.textContent=b.textContent;e.style.font="700 "+px+"px/1.18 Wix,system-ui,sans-serif";e.style.whiteSpace="nowrap";
 if(e.offsetWidth>t.width)return e.remove();const k=parseFloat(c.fontSize)/px;air=e;q.style.color="transparent";e.animate([{transform:"translate("+(r.left-t.left)+"px,"+(y-t.top-e.offsetHeight*k/2)+"px) scale("+k+")",color:c.color},{color:c.color,offset:.6},{transform:"none",color:"#0c1220"}],{duration:380,easing:SOFT,fill:"both"});setTimeout(()=>{if(air===e)land()},380);
 fin.querySelectorAll("button").forEach((x,i)=>comeIn(x,{opacity:0,transform:"translateY(12px)"},300,{delay:120+i*50}))};
// 2: the names and buttons fade where they were, the arrow shrinks into the first circle, and the steps follow it. from = where things stood before the page changed
let byeEnd=null;const endBye=()=>{if(!byeEnd)return;clearTimeout(byeEnd);byeEnd=null;fresh.classList.remove("bye");fresh.style.cssText="";paint()};
const stood=()=>calm()||scrollY>1?null:{go:btn.getBoundingClientRect(),all:fresh.getBoundingClientRect()};
const sent=(c,from)=>{const m=main.getBoundingClientRect(),i=$(".steps i",c);fresh.style.cssText="left:"+(from.all.left-m.left)+"px;top:"+(from.all.top-m.top)+"px;width:"+from.all.width+"px";fresh.classList.add("bye");fresh.animate([{opacity:1},{opacity:0}],{duration:180,fill:"forwards",id:"bye"});byeEnd=setTimeout(()=>{fresh.getAnimations().forEach(a=>a.id==="bye"&&a.cancel());endBye()},180);if(!i)return;
 const t=i.getBoundingClientRect(),x=t.left+t.width/2,y=t.top+t.height/2,e=flying(${JSON.stringify(SEND)},"go",{left:x-25,top:y-25}),d=440;e.animate([{transform:"translate("+(from.go.left+25-x)+"px,"+(from.go.top+25-y)+"px)"},{transform:"scale(.44)"}],{duration:d,easing:SOFT,fill:"both"});e.firstChild.animate([{opacity:1},{opacity:0,offset:.5},{opacity:0}],{duration:d,fill:"both"});i.animate([{opacity:0},{opacity:0,offset:.98},{opacity:1}],{duration:d});setTimeout(()=>e.remove(),d);
 c.querySelectorAll(".steps li").forEach((li,k)=>comeIn(k?li:$("span",li),{opacity:0,transform:"translateY(8px)"},300,{delay:140+k*50}));comeIn($(".ln b",c),{transform:"scaleX(0)"},380,{delay:140});comeIn($(".ln .ltw",c),{opacity:0},200,{delay:240});comeIn($(".who",c),{opacity:0},260,{delay:60});comeIn($(".lv",c),{opacity:0},260,{delay:300})};
// 14: the gray box opens again, and the question goes down to its row under it. c = the answer that was read here
const asked=c=>{if(!c||!c._done||calm())return null;const s=$(".q",c),r=s.getBoundingClientRect();return{q:c._q,c:getComputedStyle($(".qh",c)).backgroundColor,h:$(".qh",c).getBoundingClientRect(),r,px:getComputedStyle(s).fontSize,a:$(".ans",c),ar:$(".ans",c).getBoundingClientRect()}};
const stepDown=o=>{const row=$("#last"),b=$("b",row),full=form.offsetHeight,h=Math.max(0,Math.min(full,o.h.bottom)),d=460;gone(o.a,o.ar,main,140);form.animate([{height:h+"px",marginBottom:full-h+"px",backgroundColor:o.c},{height:full+"px",marginBottom:"0px",backgroundColor:getComputedStyle(form).backgroundColor}],{duration:d,easing:SOFT});
 for(const x of form.children)comeIn(x,{opacity:0},260,{delay:x.matches(".ctl,.tx")?200:60});for(const x of fresh.children)if(x!==form&&x!==row)comeIn(x,{opacity:0,transform:"translateY(14px)"},320,{delay:120});
 if(row.hidden||b.textContent!==o.q||o.r.bottom<0)return;const t=b.getBoundingClientRect(),e=flying("","",o.r),k=parseFloat(getComputedStyle(b).fontSize)/parseFloat(o.px);e.textContent=o.q;e.style.font="700 "+o.px+"/1.18 Wix,system-ui,sans-serif";e.style.width=o.r.width+"px";
 e.animate([{transform:"none"},{opacity:1,offset:.8},{transform:"translate("+(t.left-o.r.left)+"px,"+(t.top-o.r.top)+"px) scale("+k+")",opacity:0}],{duration:d,easing:SOFT,fill:"both"});setTimeout(()=>e.remove(),d);b.animate([{opacity:0},{opacity:0,offset:.6},{opacity:1}],{duration:d+60});comeIn($("small",row),{opacity:0},260,{delay:260})};
`;
