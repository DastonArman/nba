/**
 * The top of Games: one line with the site's name, the day and the way to the account, and under it one headline for this moment beside Lion.
 *
 * His picks, Dec 31 2026, over a row of seven days: number 11 of sixteen tops ("small name, the day with an arrow"), "2. The top line turns into days", "C. She jumps", then detail by detail
 * "1A. Day slides under her", "2A. Your day stays put", "3A. Black", "4A. How many + the day". What it answers: "I don't like last night how it shows here", "Like the date picker is a niche
 * tap probably, but it's so prominent on initial landing page", and "it's what makes sense at that exact second that you're opening it up".
 *
 * THE LINE. A tap on the day: the name fades and Last night, Today, Tomorrow and the calendar come out beside it. The day itself never moves, so a second tap in the same spot puts them back;
 * so does a tap anywhere else, or scrolling. The day shown isn't offered again. After a day off the last night with games has its weekday. Everything older or later is on the calendar (src/week.ts).
 * THE HEADLINE takes the place of the first group's heading (`HEADS` in src/gamelist.ts). It has one height always (`.zh`), so nothing under it moves when its words or its day change: two lines, or three in the smaller letters of a small phone and of a very long name.
 * Its words are `momentLine` here, from how many games stand in each group; the night's stories (src/nightstories.ts) and an earlier night (src/gamestoryview.ts) write their own.
 * THE JUMP answers a tap on another day and nothing else: the games are swapped at once, and over a page that is already the new one the old headline slides out and the new one in, under Lion, who
 * crouches, leaps the way the days go and lands in that day's pose. What moves is a copy (`.zo`), gone after 0.7 s; another tap ends it at once. None of it with Reduce Motion on.
 */
import { NAME } from "./appicon";
import { FUR, INK, LION, lion, NOSE, PALE, STRIPE, UNIT, type Pose } from "./lion";
import { esc, FIND, ME } from "./ui";
import { calButton, pastNights, type Week } from "./week";

const at12 = (night: string) => new Date(`${night.slice(0, 4)}-${night.slice(4, 6)}-${night.slice(6)}T12:00:00Z`);
const fmt = (night: string, o: Intl.DateTimeFormatOptions) => at12(night).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
const daysTo = (from: string, night: string) => Math.round((+at12(night) - +at12(from)) / 86400_000);
/** What the line calls a day. The script has the same (`called`), for the days it offers. */
export function dayName(night: string, from: string, begun = false): string {
  const d = daysTo(from, night); return d === 0 ? (begun ? "Tonight" : "Today") : d === -1 ? "Last night" : d === 1 ? "Tomorrow" : fmt(night, { weekday: "short", month: "short", day: "numeric" });
}
/** The same inside a headline: "Four worth watching Wednesday", "No surprises on Nov 21". */
export function dayWord(night: string, from: string): string {
  const d = daysTo(from, night); return d === 0 ? "today" : d === -1 ? "last night" : d === 1 ? "tomorrow" : d > 1 && d < 7 ? fmt(night, { weekday: "long" }) : `on ${fmt(night, { month: "short", day: "numeric" })}`;
}
/** The line on top. `from` = the night home is about, `on` = the one shown, `begun` = its first game has started. Without a saved week there is no day to pick, so it only says the date. */
export function dayLine(w: Week | null, from: string, on: string, begun = false): string {
  if (!w || !w.strip.nights.some((n) => n.night === from)) return `<div class="top dayl"><h1>${NAME}</h1><span>${esc(fmt(on, { weekday: "short", month: "short", day: "numeric" }))}</span>${FIND}${ME}</div>`;
  const eve = pastNights(w, from).at(-1) ?? "";
  return `<div class="top dayl" data-now="${from}" data-eve="${eve}"><h1>${NAME}</h1><button type="button" class="dayw" data-word aria-expanded="false" aria-label="${esc(`${dayName(on, from, begun)}, ${fmt(on, { weekday: "long", month: "long", day: "numeric" })}. Other days`)}"><b>${esc(dayName(on, from, begun))}</b><i></i></button><div class="dayo" role="group" aria-label="Days">${calButton(w, from)}</div>${FIND}${ME}</div>`;
}

/** The headline beside Lion, on the line that turns into her. Without a pose there is nothing to say with one, so only the line is there. `more` = attributes for the headline. */
export const heroHead = (text: string, pose?: Pose, more = ""): string => `<div class="lh zh${text.length > 40 ? " long" : ""}" style="--cw:${pose ? ((LION[pose].w * 48) / UNIT).toFixed(1) : 0}px;--fl:9.8px"><h2 class="gh"${more}>${text}</h2>${pose ? lion(pose, 48) : ""}</div>`;

/** What a moment's headline is made from besides the number of games in each group. `m` = no game has started, `p` = our picks could be read, `k` = surprises so far, -1 when nothing can be judged. */
export interface Moment { m: 0 | 1; day: string; p: 0 | 1; k: number }
/**
 * What there is to watch, in one sentence, and her pose. `n` = games in each group: close at the end, Watch, Watch later, also on now, also later, finished. `close` = the two teams of a close game.
 * `LINE_JS` is the same for the page after a ball is tapped; scripts/hometop-test.ts holds the two together.
 */
export function momentLine(n: number[], { m, day, p, k }: Moment, close: string): [string, Pose | ""] {
  const W = (x: number) => WORDS[x] ?? String(x), g = (x: number) => (x === 1 ? "game" : "games");
  if (m) return n[2] ? [`${W(n[2])} worth watching ${day}`, "watch"] : p ? [`No must-watch games ${day}`, "nap"] : [`${W(n[4])} ${g(n[4])} ${day}`, ""];
  if (n[0]) return [n[0] === 1 ? `${close} are close late` : `${W(n[0])} games are close late`, "watch"];
  if (n[1]) return [`${W(n[1])} to watch now${n[2] ? `, ${W(n[2]).toLowerCase()} later` : ""}`, "watch"];
  if (n[2]) return [`${W(n[2])} to watch later tonight`, "watch"];
  if (k >= 0) return k ? [`${W(k)} ${k === 1 ? "surprise" : "surprises"} so far`, "sniff"] : ["No surprises so far", "nap"];
  return n[3] ? [`${W(n[3])} ${g(n[3])} on now`, ""] : [`${W(n[4])} ${g(n[4])} later tonight`, ""];
}
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen"];
export const LINE_JS = `(n,{m,day,p,k},close)=>{const L=${JSON.stringify(WORDS)},W=x=>L[x]??String(x),g=x=>x===1?"game":"games";
if(m)return n[2]?[W(n[2])+" worth watching "+day,"watch"]:p?["No must-watch games "+day,"nap"]:[W(n[4])+" "+g(n[4])+" "+day,""];
if(n[0])return[n[0]===1?close+" are close late":W(n[0])+" games are close late","watch"];
if(n[1])return[W(n[1])+" to watch now"+(n[2]?", "+W(n[2]).toLowerCase()+" later":""),"watch"];
if(n[2])return[W(n[2])+" to watch later tonight","watch"];
if(k>=0)return k?[W(k)+" "+(k===1?"surprise":"surprises")+" so far","sniff"]:["No surprises so far","nap"];
return n[3]?[W(n[3])+" "+g(n[3])+" on now",""]:[W(n[4])+" "+g(n[4])+" later tonight",""]}`;

/* ---------- the jump: one leap from the side, legs and all (the drawing from the mock he picked) ---------- */
const LW = 15.2, BODY = "M70 -140C64 -196 96 -232 150 -234C204 -236 246 -224 288 -236C318 -246 336 -292 364 -340L388 -402Q410 -376 418 -344L436 -382Q444 -350 440 -322C450 -308 458 -292 463 -274C464 -256 452 -240 434 -240C416 -236 400 -238 388 -238C374 -226 366 -206 358 -184C348 -152 330 -138 298 -132C240 -122 200 -124 160 -122C120 -108 80 -112 70 -140Z";
const limbs = (cls: string, n: number) => `<g class="${cls}">${"<path/>".repeat(n)}</g>`;
export const LEAP = `<svg data-k="leap" viewBox="0 -392 496 470" width="62" height="58.75" fill="none" stroke="${INK}" stroke-width="${LW}" stroke-linecap="round" stroke-linejoin="round">${limbs("zfar", 4)}<g class="ztl"><path stroke-width="50"/><path stroke="${FUR}" stroke-width="26"/><path stroke="${STRIPE}" stroke-width="26" stroke-dasharray="14 24" stroke-dashoffset="-24" stroke-linecap="butt"/></g>${limbs("zin", 2)}<path d="${BODY}" fill="${FUR}" stroke="none"/><path d="M388 -238C374 -226 366 -206 358 -184C348 -152 330 -138 298 -132L250 -126C300 -150 320 -190 350 -228ZM463 -274C464 -256 452 -240 434 -240L410 -238C410 -254 424 -270 446 -276Z" fill="${PALE}" stroke="none"/><path d="M126 -226Q134 -208 130 -188M172 -228Q182 -210 178 -188M220 -224Q230 -206 226 -186M268 -226Q278 -208 276 -188" stroke="${STRIPE}" stroke-width="19"/><path d="${BODY}"/>${limbs("zfr", 2)}<circle cx="428" cy="-294" r="13" fill="${INK}" stroke="none"/><circle cx="461" cy="-268" r="9" fill="${NOSE}" stroke="none"/></svg>`;

/** `hop(was, dir)`: `was` = `heroNow()` from before the games were swapped, `dir` = 1 for a later day. `hopEnd()` stops one at once. Inside LIST_JS: `L` = #live. */
const HOP_JS = `const calm=()=>matchMedia("(prefers-reduced-motion:reduce)").matches,WID={watch:55,sniff:72.5,nap:57.5,leap:62},MID={watch:22,sniff:19,nap:29,leap:31};let hopEnd=()=>{};
const twin=s=>{const c=s.cloneNode(true);c.removeAttribute("class");c.removeAttribute("style");return c},heroNow=()=>{const h=L.querySelector(".zh"),s=h?.querySelector(".lion:not(.alt)"),t=h?.querySelector("h2");return h&&{t:t.textContent,w:t.offsetWidth,f:getComputedStyle(t).fontSize,s:s&&twin(s),p:s?.dataset.pose}};
const hop=(was,dir)=>{const h=L.querySelector(".zh");if(!h||!was||calm())return;const w=h.clientWidth,title=h.querySelector("h2"),real=h.querySelector(".lion:not(.alt)"),leaps=!!(real&&was.s),to=real?.dataset.pose,from=was.p,o=document.createElement("div");o.className="zo";o.setAttribute("aria-hidden","true");
o.innerHTML='<div class="zw"><p></p><p></p></div>'+(leaps?'<svg class="zl" viewBox="0 0 '+w+' 14"><path/></svg><div class="zc">'+${JSON.stringify(LEAP)}+"</div>":"");const[a,b]=o.querySelectorAll("p"),cat=o.querySelector(".zc"),pics={};a.textContent=was.t;a.style.width=was.w+"px";a.style.fontSize=was.f;b.textContent=title.textContent;b.style.width=title.offsetWidth+"px";b.style.fontSize=getComputedStyle(title).fontSize;
if(leaps){pics.leap=cat.firstChild;pics["a"+from]=cat.appendChild(was.s);pics["b"+to]=cat.appendChild(twin(real))}h.append(o);h.classList.add("hop");h.classList.toggle("hopc",leaps);
let on=true;const done=()=>{on=false;hopEnd=()=>{};o.remove();h.classList.remove("hop","hopc")};hopEnd=done;
const run=(ms,f)=>new Promise(r=>{const t0=performance.now(),go=t=>{if(!on)return;if(!h.isConnected)return done();const k=Math.min(1,Math.max(0,(t-t0)/ms));f(k);k<1?requestAnimationFrame(go):r()};go(t0)}),ease=k=>k<.5?2*k*k:1-(2-2*k)**2/2;
const words=run(420,k=>{const u=ease(k);a.style.transform="translate3d("+-dir*u*w+"px,0,0)";b.style.transform="translate3d("+dir*(1-u)*w+"px,0,0)"});if(!leaps)return words.then(done);
const mix=(p,q,k)=>p+(q-p)*k,seg=(l,k)=>{const n=l.length-1,i=Math.min(n-1,Math.floor(k*n)),q=k*n-i,u=q*q*(3-2*q);return l[i].map((v,j)=>mix(v,l[i+1][j],u))};
const limb=(hx,hy,dx,dy,side)=>{const d=Math.min(Math.hypot(dx,dy),156),a=Math.atan2(dy,dx),q=Math.acos(d/160)*side,f=x=>x.toFixed(0);return"M"+hx+" "+hy+"Q"+f(hx+80*Math.cos(a+q))+" "+f(hy+80*Math.sin(a+q))+" "+f(hx+Math.cos(a)*d)+" "+f(hy+Math.sin(a)*d)+"l"+f(12*Math.cos(a-.9*side))+" "+f(12*Math.sin(a-.9*side))};
// k 0 to 1 through the air: hind legs push off behind her, gather under her and reach for the floor again
const air=k=>{const hind=seg([[-112,104],[-96,92],[-10,96],[44,138]],k),fore=seg([[104,46],[128,34],[116,84],[58,146]],k),set=(q,i,d,c,s)=>{const e=pics.leap.querySelectorAll(q+" path")[i];e.setAttribute("d",d);e.setAttribute("stroke",c);e.setAttribute("stroke-width",s)},A=limb(118,-160,...hind,-1),Z=limb(318,-168,...fore,1),A2=limb(148,-156,hind[0]+26,hind[1]-6,-1),Z2=limb(296,-160,fore[0]+20,fore[1]-14,1);
set(".zfar",0,A2,"${INK}",61);set(".zfar",1,Z2,"${INK}",61);set(".zfar",2,A2,"${STRIPE}",34);set(".zfar",3,Z2,"${STRIPE}",34);set(".zin",0,A,"${INK}",67);set(".zin",1,Z,"${INK}",67);set(".zfr",0,A,"${FUR}",40);set(".zfr",1,Z,"${FUR}",40);
const s=seg([[-40,-60,-70,-40],[-60,-20,-100,30],[-40,-70,-50,-130],[-10,-90,-10,-170]],k);pics.leap.querySelectorAll(".ztl path").forEach(e=>e.setAttribute("d","M80 -186Q"+(80+s[0])+" "+(-186+s[1])+" "+(80+s[2])+" "+(-186+s[3])))};
let cur=from,face=1;const pose=(k,p)=>{cur=p;for(const i in pics)pics[i].style.display=i===k?"block":"none"},spot=p=>w-WID[p]+MID[p],path=o.querySelector(".zl path");
const place=(x,y,turn,sx,sy)=>{cat.style.transformOrigin=MID[cur]+"px 49px";cat.style.transform="translate3d("+(x-MID[cur])+"px,"+-y+"px,0) rotate("+turn+"deg) scale("+sx*face+","+sy+")"};
// the line gives a little where she takes off and lands
const line=(x,d)=>{path.setAttribute("d","M0 7H"+(x-30)+"C"+(x-15)+" 7 "+(x-15)+" "+(7+d)+" "+x+" "+(7+d)+"S"+(x+15)+" 7 "+(x+30)+" 7H"+Math.max(w,x+30))},x0=spot(from),x1=spot(to);
pose("a"+from,from);place(x0,0,0,1,1);line(x0,0);
return run(80,k=>{const u=ease(k);place(x0,0,0,1+.12*u,1-.24*u);line(x0,2.5*u)}).then(()=>{face=dir;pose("leap","leap");return run(330,k=>{air(k);place(mix(x0,x1,k)+dir*10*Math.sin(k*3.14)-(dir>0?6:0),136*k*(1-k)+3,dir*(-20+38*ease(k)),1,1);line(x0,Math.max(0,2.5*(1-k*6)))})})
.then(()=>{face=1;pose("b"+to,to);return run(260,k=>{const s=Math.exp(-4.2*k)*Math.cos(k*9.4);place(x1,0,0,1+.14*s,1-.22*s);line(x1,3.4*s)})}).then(done)};`;

/** The line that opens, and going to another day. Inside LIST_JS: `D` = #days, `L` = #live, `nights` = the lists already here, `CAL_JS` after it. The name that comes back (src/comeback.ts) holds a copy of the line, which opens the same way. */
export const DAYS_JS = `${HOP_JS}
const nowDay=()=>L.querySelector(".dayl")?.dataset.now||"",day=()=>L.dataset.day||nowDay(),dt=n=>new Date(+n.slice(0,4),n.slice(4,6)-1,+n.slice(6),12),plus=(n,i)=>{const d=dt(n);d.setDate(d.getDate()+i);return String((d.getFullYear()*100+d.getMonth()+1)*100+d.getDate())};let nowWord="Today";
const long=n=>dt(n).toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"}),called=(n,short)=>{const c=nowDay();return n===c?nowWord:n===plus(c,-1)?"Last night":n===plus(c,1)?"Tomorrow":dt(n).toLocaleDateString("en-US",short?{weekday:"short"}:{weekday:"short",month:"short",day:"numeric"})};
let box=null,y0=0;const lineIn=b=>b?.querySelector(".dayl[data-now]"),fill=t=>{const c=t.dataset.now,e=t.dataset.eve,m=plus(c,1),on=day(),o=t.querySelector(".dayo");o.querySelectorAll("[data-day]").forEach(x=>x.remove());o.insertAdjacentHTML("afterbegin",[e,c,m].filter(n=>n&&n!==on&&!(n===m&&on!==c&&on!==e)).map(n=>'<button type="button" data-day="'+n+'">'+called(n,1)+"</button>").join(""));
o.style.right=t.clientWidth-t.querySelector(".dayw").offsetLeft+"px";/* no room beside a wide Sign in: the calendar has tomorrow too */if([...o.children].reduce((n,x)=>n+x.offsetWidth,8)>o.clientWidth)o.querySelector('[data-day="'+m+'"]')?.remove()};
const wide=(b,on)=>{const t=lineIn(b);if(!t)return;if(on){fill(t);void t.offsetWidth}t.classList.toggle("open",on);t.querySelector(".dayw").setAttribute("aria-expanded",on)},shut=()=>{if(box)wide(box,false);box=null;window.tap?.shut()};
// a tap beside the open line only closes it. First of all listeners here, so that tap opens no game and marks none
D.addEventListener("click",e=>{const w=e.target.closest("[data-word]");if(w){const b=L.contains(w)?L:w.closest("#name");if(box)shut();else{box=b;y0=scrollY;wide(b,true)}}else if(!box||e.target.closest(".dayl"))return;else shut();e.preventDefault();e.stopImmediatePropagation()},true);
when(document,"click",e=>{if(box&&!D.contains(e.target)&&!e.target.closest?.("#tb"))shut()});when(document,"keydown",e=>{if(e.key==="Escape"&&box){const t=lineIn(box).querySelector(".dayw");shut();t.focus({preventScroll:true})}});when(window,"scroll",()=>{if(box&&Math.abs(scrollY-y0)>30)shut()});when(window,"resize",()=>{if(box)wide(box,true)});
// a night weeks away isn't on the phone yet (Jan 14, his recording of Dec 31 2026: a second of empty page under a sleeping Lion): it is asked for when the finger goes down, and the page changes as the calendar is gone, with the games in it
const asked={},ask=d=>nights[d]?Promise.resolve():(asked[d]??=fetch("/api/live/board?day="+d,{cache:"no-store"}).then(r=>r.ok?r.text():"").then(h=>{if(h.includes('data-night="'+d+'"'))nights[d]??=h}).catch(()=>{}).finally(()=>{delete asked[d]}));
let want="",soon=0;const later=d=>{if(nights[d])return pick(d);const was=day();want=d;Promise.race([ask(d),new Promise(r=>setTimeout(r,WAIT))]).then(()=>{if(want===d&&day()===was&&L.isConnected)pick(d);if(want===d)want=""})},WAIT=450;
when(document,"pointerdown",e=>{const b=e.target.closest?.("#tb .cm button:not(:disabled)");clearTimeout(soon);if(b)soon=setTimeout(()=>ask(b.dataset.day),50)});for(const k of ["pointercancel","touchmove"])when(document,k,()=>clearTimeout(soon));
// slower than that: the day and its date stand there, and she stays as she was. Never asleep: that says nothing is on
const EMPTY=${JSON.stringify(heroHead("", "watch"))},empty=d=>{const f=L.firstElementChild,z=f.querySelector(".zh"),keep=z&&z.querySelector(".lion")?.dataset.pose!=="nap"?z.cloneNode(true):null;[...f.children].forEach(x=>{if(!x.matches(".dayl"))x.remove()});f.dataset.ahead="";if(d<nowDay())f.dataset.past="";else delete f.dataset.past;f.dataset.night=d;delete f.dataset.begun;if(keep)f.append(keep);else f.insertAdjacentHTML("beforeend",EMPTY);const h=f.querySelector(".zh h2");h.removeAttribute("data-line");h.textContent=long(d)};
// another day: its list, already here since the page loaded, then the newest from the server. \`still\` = nobody tapped, so nothing jumps
const pick=(d,still)=>{const t=lineIn(L),was=day(),c=nowDay();if(!t||!d||d===was)return shut();want="";const open=!!box,held=t.contains(document.activeElement);motion.still(L);hopEnd();shut();const o=still?null:heroNow();nights[was]=L.innerHTML;L.dataset.hop=Date.now();L.dataset.day=d===c?"":d;failed=false;if(nights[d])L.innerHTML=nights[d];else empty(d);
const n=lineIn(L),w=n.querySelector(".dayw");w.firstChild.textContent=called(d);w.setAttribute("aria-label",called(d)+", "+long(d)+". Other days");if(!still)scrollTo({top:0,behavior:"instant"});if(open&&!still){wide(L,true);void n.offsetWidth;wide(L,false)}if(held)w.focus({preventScroll:true});
if(o){hop(o,d>was?1:-1);if(!calm()){L.classList.add("znew");setTimeout(()=>L.classList.remove("znew"),200)}}L.dispatchEvent(new Event("day"))};
// after the page renewed itself
const lineAgain=()=>{if(lineIn(L)&&!L.querySelector("[data-ahead]"))nowWord=lineIn(L).querySelector("b").textContent;if(box&&lineIn(box))wide(box,true);else box=null};`;

export const HOMETOP_CSS = `.dayl{position:relative;gap:8px;height:44px;min-height:44px;margin-bottom:0}.dayl h1,#name .dayl>b{flex:1;margin:0;font-size:18px;line-height:1.3;font-weight:700;letter-spacing:-.02em;white-space:nowrap;transition:opacity .14s,transform .2s}.dayl button{min-height:0;height:44px;margin:0;background:none;border-radius:0;color:var(--fg);-webkit-tap-highlight-color:transparent}
.dayw{flex:none;position:relative;z-index:2;display:flex;align-items:center;padding:0 8px 0 4px;font-size:16px;white-space:nowrap}.dayw b{font-weight:600}.dayw i{width:7px;height:7px;border:solid var(--mut);border-width:0 2px 2px 0;transform:rotate(45deg);margin:0 3px 4px 8px;transition:transform .2s,margin .2s}.open .dayw i{transform:rotate(225deg);margin-bottom:-3px}
.dayl .mag{z-index:1;margin:0 -4px 0 -10px}.dayl .mag:last-child{margin-right:0}.dayl .me1{z-index:1;margin-left:-8px}#days[data-ask] .me1:after{content:"";position:absolute;right:8px;top:7px;width:9px;height:9px;border-radius:50%;background:var(--fg);border:2px solid var(--bg);box-sizing:content-box}
.dayo{position:absolute;left:0;top:0;bottom:0;padding-right:2px;display:flex;align-items:center;justify-content:space-between;pointer-events:none;visibility:hidden;transition:visibility 0s .16s}.dayl .dayo button{position:relative;flex:none;padding:0;font-size:16px;font-weight:500;color:var(--mut);white-space:nowrap;opacity:0;transform:translateX(26px);transition:opacity .13s,transform .2s cubic-bezier(.2,.7,.2,1)}.dayl .dayo .rb{width:38px}.dayo [data-day]:after{content:"";position:absolute;inset:0 -7px}
.open .dayo{visibility:visible;pointer-events:auto;transition:none}.dayl.open .dayo button{opacity:1;transform:none}.dayl.open h1,#name .dayl.open>b{opacity:0;transform:translateX(-10px)}#name :is(.dayw,.mag,.me1,.cin,.open .dayo){pointer-events:auto}#live:has([data-ahead])~.last{display:none}
.zh{height:100px;margin-top:6px}.lh.zh h2.gh,.zw p{display:block;position:absolute;left:0;bottom:22px;width:calc(100% - var(--cw) - 12px);margin:0;color:var(--fg);font-size:28px;line-height:1.12;font-weight:700;letter-spacing:-.03em;text-wrap:balance}.zh h2.gh:last-child{width:100%}.zh+.none{margin-top:12px}
.zo{position:absolute;inset:0;pointer-events:none}.zw{position:absolute;left:-18px;right:0;top:-10px;bottom:14px;overflow:hidden;-webkit-mask:linear-gradient(90deg,#000 calc(100% - 70px),#0000 calc(100% - 46px));mask:linear-gradient(90deg,#000 calc(100% - 70px),#0000 calc(100% - 46px))}.zw p{left:18px;bottom:8px}.zl{position:absolute;left:0;bottom:2.8px;width:100%;height:14px;overflow:visible}.zl path{fill:none;stroke:${INK};stroke-width:1.9px}.zc{position:absolute;left:0;bottom:0;will-change:transform}.zc svg{display:none;overflow:visible}.zc :is(.ldv,.ldv2,.ltc){display:none}
.hop>h2{visibility:hidden}.hopc>.lion{visibility:hidden}.hopc:before{opacity:0}.znew .zh~*{animation:znew .18s}@keyframes znew{from{opacity:.2}}
.lh.zh.long h2.gh{font-size:22px}@media(max-width:389px){.lh.zh h2.gh,.zw p{font-size:22px}}
@media(max-width:385px){.dayl .dayo button{font-size:14px}.dayl .dayo .rb{width:26px}}@media(max-width:350px){.dayw{font-size:14px}.dayw i{margin-left:5px}.dayl .cin{padding:0 11px;height:36px;line-height:36px;font-size:14px}}
@media(prefers-reduced-motion:reduce){.dayl *{transition:none!important}}`;
