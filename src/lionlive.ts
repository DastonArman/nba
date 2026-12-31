/**
 * Lion moving, and what she does when she is touched (Daston's picks, Dec 28 2026; mocks and his words in the project notes, lion-motion).
 *
 * By herself: she breathes, blinks, and every few seconds flicks her tail, twitches an ear or sniffs the ball; asleep, small z's drift up. About once a visit she has a big stretch.
 * Arriving: the divider draws itself and runs into her outline, then her color comes in (his pick "The line draws her"). Only the first time the site is opened each day, and when a new
 *   group of games appears on a page that is already open. Never on a tap between pages.
 * Touched, as the real Lion would be ("Playful, plus a little sassy, and sometime sweet"; "she will just bite the finger poking her or touching her too long. She also hates being
 *   touched on her butt too much, but loves head scratches!"):
 *   a tap: standing she bats the ball up and catches it, wobbling on her hind feet; sniffing she noses it away; asleep one eye opens. Now and then a slow blink.
 *   two quick taps: one small heart.
 *   held on her head half: she purrs, eyes shut, tail up. Five seconds is enough.
 *   held on her back half, a head scratch that went on too long, or five quick pokes: she snaps at the finger, gives a hard look with her ears back and her tail lashing, and ignores
 *   you for a couple of seconds.
 *
 * Rules: nothing here moves the page (only her picture's own transforms change). Her pose still says what it said: she plays in place and always settles back into it. With Reduce
 * Motion on, none of this runs and she is the still picture from src/lion.ts. A page's updates may replace her picture at any time (home redraws every 20 seconds), so she is found
 * again after every change and never drawn in twice. At her real size (48 px) a move smaller than about 16 of her drawing's units can't be seen, which is why the moves are this big.
 *
 * The drawing's parts are named in `figure` in src/lion.ts; SVG `transform` attributes are used, never CSS, because her picture starts above zero.
 * LION_JS runs inside app.run on a page with the bottom bar; LION_ALONE is the same for a page without it.
 */
import { FUR, INK, LION, MOVES, STRIPE, TAIL, UNIT } from "./lion";

export const LION_JS = `{const root=document.querySelector("main");if(root&&!matchMedia("(prefers-reduced-motion:reduce)").matches){
const L=${JSON.stringify(Object.fromEntries(Object.entries(LION).map(([k, d]) => [k, { tail: d.tail, shape: d.shape, start: d.start, close: d.close, face: d.face, ball: d.ball, eye: d.eye }])))},M=${JSON.stringify(MOVES)};
const nums=d=>d.match(/-?\\d+(?:\\.\\d+)?/g).map(Number),mix=(a,b,t)=>{if(!t)return a;const q=nums(b);let i=0;return a.replace(/-?\\d+(?:\\.\\d+)?/g,n=>(+n+(q[i++]-n)*t).toFixed(1))};
const tw=(ms,fn,ease=x=>x)=>new Promise(done=>{const t0=performance.now(),f=n=>{const t=Math.min(1,(n-t0)/ms);fn(ease(t));t<1?requestAnimationFrame(f):done()};requestAnimationFrame(f)}),wait=ms=>new Promise(r=>setTimeout(r,ms));
const out=t=>1-Math.pow(1-t,3),inout=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,spring=t=>1-Math.exp(-6*t)*Math.cos(11*t),arc=t=>4*t*(1-t);
class Cat{
constructor(el,alt){this.el=el;this.alt=alt;this.pose=el.dataset.pose;this.c=L[this.pose];this.m=M[this.pose];this.nap=this.pose==="nap";
// drawn big (a day with no games) her z's stay beside her head, clear of the words above her
this.zs=+el.dataset.h>100?[440,-150,60]:this.nap?[...this.m.z,150]:0;
// everything that can change, at rest
this.s={sx:1,sy:1,k:0,ox:0,breath:0,tail:0,up:0,ear:0,eye:1,mood:0,arm:0,bx:0,by:0,br:0,open:0,heart:0,hy:0,zt:-1};
const q=x=>el.querySelector(x),qa=x=>[...el.querySelectorAll(x)];
this.p={all:q(".la"),body:qa(".lbd"),face:q(".lfc"),fur:q(".lfur"),ln:q(".lln"),tl:qa(".lt"),tip:q(".ltp"),ball:q(".lbl"),eye:q(".ley"),hp:q(".lhp"),arm:q(".larm"),fc:q(".lfp"),lid:q(".lld"),heart:q(".lhr"),f:qa(".lf"),dv:q(".ldv"),dv2:q(".ldv2"),z:qa(".lzz"),touch:q(".ltc")};
this.back=this.m.ears.reduce((d,e)=>d.replace(e[0],e[1]),this.nap?this.c.face:this.c.shape);this.napLine=this.nap?this.p.ln.getAttribute("d").split("C")[0]:"";
if(this.p.touch)this.touch()}
draw(){if(root.querySelector(".fly"))return;/* she holds still while a game is carried to its group (motion.carry). Redrawing her used to repaint the whole page each time, so she also has a layer of her own (will-change in LION_CSS) */const s=this.s,p=this.p,c=this.c,m=this.m,nap=this.nap,b=nap?.06:.012,sy=s.sy*(nap?1:1+b*s.breath),ox=s.ox||m.foot;
p.all.setAttribute("transform","translate("+ox+" 0) skewX("+s.k+") scale("+s.sx+" "+sy+") translate("+-ox+" 0)");
if(p.dv2)p.dv2.setAttribute("opacity",Math.abs(s.sx-1)>.004?1:0);
const td=mix(mix(c.tail,m.flick,s.tail),m.up,s.up);p.tl.forEach(t=>t.setAttribute("d",td));
if(nap){p.body.forEach(g=>g.setAttribute("transform","translate(0 -10) scale(1 "+(1+b*s.breath)+") translate(0 10)"));p.face.setAttribute("transform","translate(0 "+-4*s.breath+")");p.fc.setAttribute("d",mix(c.face,this.back,s.ear));
const n=nums(td);p.tip.setAttribute("cx",n[n.length-2]);p.tip.setAttribute("cy",n[n.length-1]);p.lid.setAttribute("opacity",s.open>.05?0:1);const e=m.eye2;p.eye.setAttribute("transform","translate("+e[0]+" "+e[1]+") scale(1 "+s.open+") translate("+-e[0]+" "+-e[1]+")");
p.z.forEach((z,i)=>{const t=s.zt<0?-1:(s.zt+i*.5)%1;z.setAttribute("opacity",t<0?0:t<.2?t*5:t>.7?Math.max(0,(1-t)/.3):1);z.setAttribute("x",this.zs[0]-14*t-i*40);z.setAttribute("y",this.zs[1]-this.zs[2]*t)})}
else{const sh=mix(c.shape,this.back,s.ear);p.fur.setAttribute("d",c.start+sh+c.close+"Z");p.ln.setAttribute("d",c.start+sh);
p.ball.setAttribute("transform","translate("+(c.ball[0]+s.bx)+" "+(c.ball[1]+s.by)+") rotate("+(c.ball[2]+s.br)+")");
p.eye.setAttribute("transform","translate("+c.eye[0]+" "+c.eye[1]+") scale(1 "+(s.mood?0:s.eye)+") translate("+-c.eye[0]+" "+-c.eye[1]+")");p.hp.setAttribute("opacity",s.mood?1:0);p.hp.setAttribute("d",s.mood>1?m.cross:m.happy);
if(p.arm)p.arm.setAttribute("transform","rotate("+s.arm+" "+m.shoulder[0]+" "+m.shoulder[1]+")")}
p.heart.setAttribute("opacity",s.heart);p.heart.setAttribute("transform","translate("+m.heart[0]+" "+(m.heart[1]+s.hy)+") scale("+(.6+.4*Math.min(1,s.heart*2))+")")}
set(k,a,b,ms,ease){return tw(ms,t=>{this.s[k]=a+(b-a)*t;this.draw()},ease)}
// by herself. Called about 60 times a second while she is on screen
tick(now){if(this.held)return;const s=this.s;s.breath=(1-Math.cos(now/(this.nap?4200:3600)*2*Math.PI))/2;s.zt=this.nap&&!this.busy?now/4200%1:-1;this.draw();if(this.busy)return;
if(!this.next)this.next=now+1500+Math.random()*3000;if(now<this.next)return;this.next=now+3500+Math.random()*4500;
this.small(["blink","flick","ears",this.pose==="sniff"?"sniff":"flick"][Math.floor(Math.random()*4)])}
async small(what){if(this.busy)return;this.busy=true;
if(what==="blink"&&!this.nap)await this.blink(90);
else if(what==="ears"||what==="blink"){await this.set("ear",0,1,80,out);await this.set("ear",1,0,140);if(Math.random()<.5){await this.set("ear",0,1,80,out);await this.set("ear",1,0,160)}}
else if(what==="flick"){await this.set("tail",0,1,170,out);await this.set("tail",1,0,260,inout);await this.set("tail",0,.7,150,out);await this.set("tail",.7,0,380,inout)}
else for(let i=0;i<2;i++){await this.set("k",0,-2.6,110,out);await this.set("k",-2.6,0,170,inout)}
this.busy=false}
async blink(ms){await this.set("eye",1,.08,ms);await wait(ms<200?40:320);await this.set("eye",.08,1,ms*1.3)}
// arriving: the divider draws itself and runs into her outline, then her color comes in
async drawOn(){this.busy=true;const p=this.p,row=this.el.parentNode.classList.contains("lh")?this.el.parentNode:null,len=p.ln.getTotalLength();
p.f.forEach(g=>g.setAttribute("opacity",0));if(!this.nap)p.dv.setAttribute("opacity",0);p.ln.style.strokeDasharray=len;p.ln.style.strokeDashoffset=len;
if(row){row.classList.remove("go");row.classList.add("draw");void row.offsetWidth;row.classList.add("go");await wait(330)}
await tw(this.nap?420:620,t=>{p.ln.style.strokeDashoffset=len*(1-t)},inout);p.dv.removeAttribute("opacity");
await tw(260,t=>p.f.forEach(g=>g.setAttribute("opacity",t)));p.ln.style.strokeDasharray="";p.ln.style.strokeDashoffset="";p.f.forEach(g=>g.removeAttribute("opacity"));if(row)row.classList.remove("draw","go");this.busy=false}
touch(){const t=this.p.touch;t.classList.add("on");let down=0,x0=0,y0=0,timer=0,last=0,zone="head";
const start=()=>{if(!this.held&&!this.sulk&&down)this.pet(zone)};
t.addEventListener("pointerdown",e=>{down=performance.now();x0=e.clientX;y0=e.clientY;
// her head half or her back half: standing, her head is on top; otherwise it is on the right
const b=this.p.all.getBoundingClientRect();zone=(this.pose==="watch"?(y0-b.top)/b.height<.5:(x0-b.left)/b.width>.5)?"head":"rear";
try{t.setPointerCapture(e.pointerId)}catch(x){}clearTimeout(timer);timer=setTimeout(start,280)});
t.addEventListener("pointermove",e=>{if(down&&!this.held&&Math.hypot(e.clientX-x0,e.clientY-y0)>12)start()});
const up=()=>{if(!down)return;clearTimeout(timer);const was=this.held;down=0;if(was)return this.letGo();if(this.sulk)return;const now=performance.now();
if(now-last<340){last=0;this.love()}else{last=now;this.pokes=(this.pokes||[]).filter(x=>now-x<4500);this.pokes.push(now);if(this.pokes.length>=5){this.pokes=[];this.snap()}else this.tap()}};
t.addEventListener("pointerup",up);t.addEventListener("pointercancel",()=>{clearTimeout(timer);down=0;if(this.held)this.letGo()});t.addEventListener("contextmenu",e=>e.preventDefault())}
// one tap
async tap(){if(this.busy)return;this.busy=true;const s=this.s;
if(this.pose==="watch"){await Promise.all([this.set("arm",0,-15,110,out),this.set("sy",1,1.035,110,out)]);this.set("arm",-15,0,300,inout);this.set("sy",1.035,1,520,spring);
// she wobbles on her hind feet as she reaches, as in his videos of her up for a treat
await tw(560,t=>{s.by=-105*arc(t);s.br=230*t;s.k=1.7*Math.sin(t*2*Math.PI);this.draw()});s.k=0;await tw(190,t=>{s.by=-16*arc(t);this.draw()});s.br=0;if(Math.random()<.34){await wait(250);await this.blink(260)}}
else if(this.pose==="sniff"){await this.set("k",0,-3.8,130,out);this.set("k",-3.8,0,520,spring);await tw(300,t=>{s.bx=40*t;s.br=46*t;this.draw()},out);await wait(260);await tw(620,t=>{s.bx=40*(1-t);s.br=46*(1-t);this.draw()},inout);if(Math.random()<.34)await this.blink(260)}
else{await this.set("ear",0,1,80,out);await this.set("ear",1,0,150);await this.set("open",0,1,160,out);this.set("tail",0,1,200,out).then(()=>this.set("tail",1,0,420,inout));await wait(1100);await this.set("open",1,0,420,inout)}
this.busy=false}
// she has had enough: she snaps at the finger, then a hard look, ears back, tail lashing, and she ignores you for a couple of seconds
async snap(){if(this.sulk)return;this.sulk=true;this.busy=true;this.held=false;clearTimeout(this.fed);const s=this.s,nap=this.nap,up=this.pose==="watch";
s.mood=nap?0:2;s.open=nap?1:0;s.up=0;s.breath=0;this.draw();this.set("ear",s.ear,1,90,out);
await tw(80,t=>{s.sx=1+.1*t;s.sy=1-.07*t;this.draw()},out);tw(380,t=>{s.sx=1.1-.1*t;s.sy=.93+.07*t;this.draw()},spring);
// standing, the ball goes up out of reach
if(up)tw(220,t=>{s.by=-46*t;s.bx=14*t;s.arm=-9*t;this.draw()},out);
for(let i=0;i<4;i++){await this.set("tail",0,1,120,out);await this.set("tail",1,0,150,inout)}await wait(1500);
if(up)tw(420,t=>{s.by=-46*(1-t);s.bx=14*(1-t);s.arm=-9*(1-t);this.draw()},inout);
await this.set("ear",1,0,300,inout);if(nap)await this.set("open",1,0,400,inout);s.mood=0;s.sx=1;s.sy=1;this.draw();this.busy=false;this.sulk=false}
// held or stroked. Her head: she loves it. Her back end: a warning, then the snap
pet(zone){this.held=true;const s=this.s,nap=this.nap,t0=performance.now(),live=()=>this.held&&this.el.isConnected;
if(zone==="rear"){s.mood=nap?0:2;this.set("ear",0,1,120,out);const lash=n=>{if(!live())return;s.tail=.5+.5*Math.sin((n-t0)/55);this.draw();requestAnimationFrame(lash)};requestAnimationFrame(lash);this.fed=setTimeout(()=>this.held&&this.snap(),1300);return}
s.mood=nap?0:1;this.draw();tw(260,t=>{s.up=t;s.sy=1+(nap?.05:.03)*t;this.draw()},out);
const purr=n=>{if(!live())return;s.breath=.5+.5*Math.sin((n-t0)/(nap?75:60));this.draw();requestAnimationFrame(purr)};requestAnimationFrame(purr);this.fed=setTimeout(()=>this.held&&this.snap(),5000)}
async letGo(){this.held=false;clearTimeout(this.fed);const s=this.s,a=s.sy,u=s.up;this.busy=true;if(s.ear)this.set("ear",s.ear,0,300,inout);s.tail=0;
await tw(520,t=>{s.sy=a+(1-a)*t;s.up=u*(1-Math.min(1,t));this.draw()},spring);await wait(500);s.mood=0;this.draw();this.busy=false}
// two quick taps: one small heart
async love(){const s=this.s;if(s.heart)return;if(!this.nap&&!this.sulk)s.mood=1;await tw(900,t=>{s.heart=t<.15?t/.15:t>.6?1-(t-.6)/.4:1;s.hy=-90*out(t);this.draw()});s.heart=0;s.hy=0;await wait(200);if(!this.sulk&&!this.held)s.mood=0;this.draw()}
// the big stretch (his pick): as long as she can get, held with a shiver, then she settles. Sniffing, she lets go of the sniff and reaches out long under the ball, both front paws forward
async stretch(){if(this.busy||this.held)return;this.busy=true;const s=this.s;
if(this.alt){const a=this.alt,as=a.s;as.mood=1;as.ox=115;const put=t=>{as.sx=.8+.2*t;as.sy=1.14-.14*t;as.up=t;a.draw()};put(0);await this.set("k",0,2.5,150,out);
await tw(130,t=>{this.el.style.opacity=1-t;a.el.style.opacity=t});s.k=0;this.draw();await tw(520,put,out);await tw(900,t=>put(1+.02*Math.sin(t*50)));
await tw(140,t=>{as.ear=t;a.draw()});await tw(180,t=>{as.ear=1-t;a.draw()});await tw(380,t=>put(1-t),inout);await tw(130,t=>{this.el.style.opacity=t;a.el.style.opacity=1-t});this.el.style.opacity="";a.el.style.opacity=0;this.busy=false;return this.small("flick")}
const to=t=>{if(this.nap){s.sy=1+.17*t;s.ear=t;s.tail=t}else{s.sy=1+.3*t;s.sx=1-.05*t;s.arm=-8*t;s.up=.6*t}this.draw()};if(!this.nap)s.mood=1;
await tw(620,to,inout);await tw(700,t=>to(1+.012*Math.sin(t*60)));await tw(700,t=>to(1-t),spring);to(0);s.mood=0;this.draw();this.busy=false;if(!this.nap)this.small("flick")}}

// which of her are on this page, found again whenever the page changes under her
const cats=new Map(),shown=el=>el.getClientRects().length>0;let had=null,big=0,raf=0,first;
try{const k=new Date().toDateString();first=localStorage.lionDay!==k;localStorage.lionDay=k}catch(e){first=false}
const io=new IntersectionObserver(es=>es.forEach(e=>{const c=cats.get(e.target);if(c)c.on=e.isIntersecting}),{threshold:.3});
const find=()=>{for(const el of cats.keys())if(!el.isConnected){io.unobserve(el);cats.delete(el)}
const now=[...root.querySelectorAll("svg.lion:not(.alt)")],poses=new Set(now.filter(shown).map(x=>x.dataset.pose));let i=0;
for(const el of now){if(cats.has(el))continue;const a=el.nextElementSibling,c=new Cat(el,a&&a.classList.contains("alt")?new Cat(a):null);cats.set(el,c);io.observe(el);
// the line draws her the first time the site is opened each day, and when her group of games is new on a page already open
if(shown(el)&&(had?!had.has(c.pose):first)&&!(Date.now()-document.getElementById("live")?.dataset.hop<300)/* she jumps there instead: src/hometop.ts */){const n=i++;c.busy=true;c.el.style.visibility="hidden";setTimeout(()=>{c.el.style.visibility="";c.drawOn().then(()=>{if(!n&&!big++)setTimeout(()=>c.stretch(),700)})},n*140)}}
had=poses};
new MutationObserver(find).observe(root,{childList:true,subtree:true});find();
// one stretch by herself in a visit, if she didn't have one on arriving
const later=performance.now()+25000+Math.random()*25000;
const loop=n=>{raf=0;if(!root.isConnected||document.hidden)return;for(const c of cats.values())if(c.on&&c.el.isConnected)c.tick(n);
if(!big&&n>later){const c=[...cats.values()].find(x=>x.on&&!x.busy&&!x.held&&shown(x.el));if(c){big++;c.stretch()}}raf=requestAnimationFrame(loop)},go=()=>{if(!raf)raf=requestAnimationFrame(loop)};
when(window,"pageshow",go);when(document,"visibilitychange",go);go()}}`;

/** The same for a page without the bottom bar, which has no app.run around its script. Such a page is left by a full load, so nothing outlives it. */
export const LION_ALONE = `{const when=(t,e,f)=>t.addEventListener(e,f);${LION_JS}}`;

/**
 * Her tail, waiting with you (his pick, Dec 28 2026: "Yes, her tail waits"). While an answer is on its way, a line runs under the status and her tail
 * stands up from behind it, swaying. It stays while the words are landing (his pick over dropping at the first word), smaller (`sm`) so it fits in the one status line under them and
 * never covers a word. When the answer is finished it drops behind the line and the line goes. It says one thing: we are working on it.
 * `lionTail(stat, h)` puts it under the status line `stat` and returns the function that drops it. It sits in no room of its own, so nothing moves when it comes or goes.
 * With Reduce Motion on it stands still, and comes and goes without sliding.
 */
export const TAIL_CSS = `.ltw{display:block;position:relative;height:0;pointer-events:none}.ltw span{position:absolute;right:26px;bottom:0;overflow:hidden;line-height:0;transform-origin:50% 100%;transition:transform .3s}.ltw.sm span{transform:scale(.66)}.ltw svg{display:block;transform:translateY(100%);transition:transform .4s cubic-bezier(.3,1.3,.5,1)}.ltw.up svg{transform:none}.ltw.off svg{transition:transform .3s ease-in}
.ltl{box-shadow:0 1.9px 0 var(--fg)}@media(prefers-reduced-motion:reduce){.ltw svg,.ltw span{transition:none}}`;
const SWAY = ["M0 30C-4 -50 -34 -100 -14 -146C-2 -170 24 -164 20 -138", "M0 30C4 -50 36 -98 24 -148C16 -174 -10 -172 -8 -146"];
export const TAIL_JS = `const lionTail=(stat,h)=>{const still=matchMedia("(prefers-reduced-motion:reduce)").matches,s=h/${UNIT},w=document.createElement("span"),A=${JSON.stringify(SWAY[0])},B=${JSON.stringify(SWAY[1])};
const p=x=>'<path d="'+A+'" '+x+'>'+(still?"":'<animate attributeName="d" dur="1.5s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".45 0 .55 1;.45 0 .55 1" values="'+A+";"+B+";"+A+'"/>')+"</path>";
w.className="ltw";w.setAttribute("aria-hidden","true");w.innerHTML='<span><svg viewBox="-60 -200 120 200" width="'+(120*s).toFixed(1)+'" height="'+(200*s).toFixed(1)+'" fill="none" stroke-linecap="round">'+p('stroke="${INK}" stroke-width="'+(${TAIL}+3/s).toFixed(1)+'"')+p('stroke="${FUR}" stroke-width="${TAIL}"')+p('stroke="${STRIPE}" stroke-width="${TAIL}" stroke-dasharray="14 24" stroke-dashoffset="-24" stroke-linecap="butt"')+"</svg></span>";
stat.after(w);stat.classList.add("ltl");w.style.top=-(parseFloat(getComputedStyle(stat).marginBottom)||0)+"px";requestAnimationFrame(()=>requestAnimationFrame(()=>w.classList.add("up")));let gone=false;
return{el:w,drop:()=>{if(gone)return;gone=true;w.classList.add("off");w.classList.remove("up");setTimeout(()=>{w.remove();stat.classList.remove("ltl")},still?0:300)}}};
`;
