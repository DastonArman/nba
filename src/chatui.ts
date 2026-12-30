import { enough, FRIEND_CSS, friendList, type FriendRow } from "./friendask";
import { ASK_JS, askTaps, pastList, SEND, TYPE_CSS } from "./askbox";
import { EVERYONE, PLAIN, type AskStart } from "./askstart";
import { USERS } from "./auth";
import { isVisitor } from "./house";
import { bareSource } from "./shortquotes";
import { cleanShow, cleanSrc, friendlyError, type RunRow } from "./chat";
import type { SharedRun } from "./share";
import { noCard, type ShareCard } from "./sharecard";
import { picVersion, shareColors } from "./sharepic";
import { standing } from "./playerart";
import { topColor } from "./app";
import { NAME, iconPath } from "./appicon";
import { back, esc, ICON, nav, page, topLine, typo } from "./ui";
import { chartSvg, CHART_CSS } from "./answerchart";
import { CHART_JS } from "./touch";
import { FIND_BOX_CSS, findBox, FIND_JS } from "./listfind";
import { TAIL_CSS, TAIL_JS } from "./lionlive";

/** The chart is saved as numbers with the run, and drawn again here. */
const chartOf = (j?: string | null): string => { try { return j ? chartSvg(JSON.parse(j)) : ""; } catch { return ""; } };

const whoName = (id: string) => (USERS.find((u) => u.id === id)?.name ?? "You");
/** Sources as shown to whoever asked: visitors get show, speaker and date, never the quote or the link. */
const sourcesOf = (r: RunRow) => (r.sources ? JSON.parse(r.sources).map(cleanSrc) : []).map((s: object) => (isVisitor(r.user_id) ? bareSource(s) : s));
const when = (t: number) => new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
/** Go deeper answers saved before Dec 27 2026 were written by Sonnet and keep their tag. */
const modelName = (m: string) => (m.includes("sonnet") ? "Sonnet" : "");

/** `person(key, card)`, used wherever a visitor can ask. The card holds a .stat line. */
export const PERSON_JS = String.raw`// A visitor's first question of the day: Cloudflare's check, which almost always passes without a tap. True = passed and remembered on this device.
async function person(key,d){
 const T=()=>window.turnstile,el=document.createElement("div");d.querySelector(".stat").after(el);d.querySelector(".stat").textContent="Checking that you're a person";
 try{if(!T())await new Promise((ok,no)=>{const s=document.createElement("script");s.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";s.onload=ok;s.onerror=no;document.head.appendChild(s)});
  const token=await new Promise((ok,no)=>{T().render(el,{sitekey:key,action:"ask",appearance:"interaction-only",callback:ok,"error-callback":()=>no(0)});setTimeout(()=>no(0),60000)});
  return(await fetch("/api/visitor/check",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({token})})).ok
 }catch(e){return false}finally{el.remove()}}
`;

/** Client script: renders marked answers (⟦n⟧ = source chips), streams /api/chat, handles Go deeper. Plain DOM, no libraries. */
const JS = String.raw`
const $=(s,r=document)=>r.querySelector(s);
const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const short=d=>{const m=String(d||"").match(/^(\d{4})-(\d\d)-(\d\d)/);return m?MON[+m[2]-1]+" "+(+m[3]):""};
const last=n=>String(n||"").trim().split(/\s+/).slice(-1)[0];
function chip(s){const l=[s.show,s.speaker?last(s.speaker):"",short(s.date)].filter(Boolean).join(" · ")||"source";
 return s.link?'<a class="chip" target="_blank" rel="noopener" href="'+E(s.link)+'" title="'+E(s.quote||"")+'">'+E(l)+'</a>':'<span class="chip" title="'+E(s.quote||"")+'">'+E(l)+'</span>'}
function md(text,S){
 let t=E(text);
 t=t.replace(/⟦[\d,]+⟧/g,"").replace(/⟦[\d,]*$/,"").replace(/[ \t]+([.,;:!?])/g,"$1").replace(/[ \t]{2,}/g," ");
 // while an answer is still arriving a line can end inside bold: draw it bold to the end of the line, never as raw ** marks
 const inl=x=>x.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\*{1,2}$/,"").replace(/\*\*(?=\S)([^*]+)$/,"<strong>$1</strong>").replace(/(^|[^*])\*(?!\s)(.+?)\*/g,"$1<em>$2</em>").replace(/(^|\s)\*(?=[^\s*])([^*]+)$/,"$1<em>$2</em>");
 const out=[],L=t.split("\n");let ul=false;const end=()=>{if(ul){out.push("</"+ul+">");ul=false}};
 for(let i=0;i<L.length;i++){const l=L[i].trim();
  const b=l.match(/^(?:[-*•]|(\d+)\.)\s+(.*)$/),h=l.match(/^#{1,4}\s+(.*)$/);
  if(l.startsWith("|")&&L[i+1]&&/^\s*\|[\s:|-]+\|\s*$/.test(L[i+1])){end();
   const row=r=>r.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim());const hd=row(l);i+=2;const rows=[];
   while(i<L.length&&L[i].trim().startsWith("|")){rows.push(row(L[i]));i++}i--;
   out.push('<div class="tw"><table><tr>'+hd.map(c=>"<th>"+inl(c)+"</th>").join("")+"</tr>"+rows.map(r=>"<tr>"+r.map(c=>"<td>"+inl(c)+"</td>").join("")+"</tr>").join("")+"</table></div>");continue}
  if(h){end();out.push("<h3>"+inl(h[1])+"</h3>")}
  else if(b){const k=b[1]?"ol":"ul";if(ul!==k){end();out.push(k==="ol"?'<ol start="'+b[1]+'">':"<ul>");ul=k}out.push("<li>"+inl(b[2])+"</li>")}
  else if(!l&&ul==="ol"&&/^\s*\d+\.\s/.test(L[i+1]||""))continue;
  else{end();if(l)out.push("<p>"+inl(l)+"</p>")}}
 end();return out.join("")}
const clock=l=>{const m=String(l||"").match(/[?&]t=(\d+)/);if(!m)return"";const x=+m[1],h=Math.floor(x/3600),mi=Math.floor(x%3600/60),se=x%60;return (h?h+":"+String(mi).padStart(2,"0"):mi)+":"+String(se).padStart(2,"0")};
// A story found on the web is our own summary, never a quote, and only a podcast is listened to (his recording, Dec 30 2026: "NBC Sports · NBC Sports", quotation marks around our words, "Listen" on an article)
const saidIn=q=>/^Found on the web\. /.test(q)?'<p class="wb">'+E(q.replace(/^Found on the web\. /,""))+'</p>':'<blockquote>“'+E(q)+'”</blockquote>';
function srcList(S){const a=Object.values(S).sort((x,y)=>x.n-y.n);if(!a.length)return"";
 return '<details class="srcs"><summary>Sources ('+a.length+')</summary><ul>'+a.map(s=>'<li><b>'+E(s.speaker||"Unknown")+'</b>'+(s.show&&s.show!==s.speaker?' · '+E(s.show):'')+' · '+E(short(s.date))+(s.episode?' · '+E(s.episode):'')+(s.quote?saidIn(s.quote):'')+(s.link?'<a class="open" target="_blank" rel="noopener" href="'+E(s.link)+'">'+(clock(s.link)?'Listen at '+clock(s.link):'Open')+'</a>':'')+'</li>').join("")+'</ul></details>'}
${CHART_JS}
const cht=(d,h)=>{const c=$(".cht",d);if(c._h===h)return;c._h=h;c.innerHTML=h;touchCharts(c)};
function card(r){const d=document.createElement("div");d.className="card";
 d.innerHTML='<div class="who"><span class="tag"></span><span class="by"></span><span class="at"></span></div><div class="q"></div><div class="stat"></div><div class="ans"></div><div class="cht"></div><div class="srcw"></div><div class="acts"></div>';
 d._q=r.question||"";$(".q",d).textContent=r.label||d._q;$(".tag",d).textContent=r.model||"";if(r.model==="Sonnet")$(".tag",d).classList.add("d2");
 $(".by",d).textContent=r.who||"";$(".at",d).textContent=r.when||"";d._S={};d._t=r.answer||"";
 d._sources=function(l){(l||[]).forEach(s=>d._S[s.n]=s)};d._sources(r.sources);
 d.paint=()=>{$(".ans",d).innerHTML=md(d._t,d._S)};d.paint();if(r.sources&&r.sources.length)$(".srcw",d).innerHTML=srcList(d._S);
 if(r.chart)cht(d,r.chart);if(r.error)$(".stat",d).textContent=r.error;
 return d}
// One small button per finished answer: the phone's or Mac's own share sheet, or a copied link where a browser has none.
// The link is fetched up front, because Safari only opens the sheet straight from the tap.
async function shareBtn(d,id){
 let url;try{const r=await fetch("/api/share/"+id,{cache:"no-store"});if(!r.ok)return;url=new URL((await r.json()).path,location.origin).href}catch(e){return}
 if($(".shr",d))return;
 const b=document.createElement("button");b.type="button";b.className="shr";b.title="Share";b.setAttribute("aria-label","Share this answer");
 b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M8 10H5v11h14V10h-3"/></svg>';
 const copy=async()=>{let m="Link copied";try{await navigator.clipboard.writeText(url)}catch(e){m="Couldn't copy the link"}
  if($(".cp",d))return;const n=document.createElement("span");n.className="cp";n.setAttribute("role","status");n.textContent=m;b.before(n);setTimeout(()=>n.remove(),2000)};
 b.onclick=async()=>{const s={title:d._q,url};
  if(!navigator.share)return copy();
  try{await navigator.share(s)}catch(e){if(e.name!=="AbortError")copy()}};
 $(d.matches(".conv .card~.card")?".acts":".who",d).appendChild(b)}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// One view of a running answer. Both ways of receiving events (the Durable Object feed and the old single stream) feed it.
function view(d,onDone,t0){
 const stat=$(".stat",d);let step="Thinking",done=false,paint=0,tl=null;t0=t0||Date.now();
 // While it waits, the status is always two lines with room for what was found under it. Once words arrive it moves below them. So nothing above or below jumps.
 const put=()=>{const on=d._t?$(".ans",d):$(".q",d);if(stat.previousElementSibling!==on){on.after(stat);if(tl)stat.after(tl.el)}};d.classList.add("run");
 // her tail waits with you until the answer is finished, smaller once words are landing so it never covers them (src/lionlive.ts)
 const drop=()=>{if(tl){tl.drop();tl=null}};
 let quick=d._payload?d._payload.mode==="quick":undefined; // reopened, it is known once the first event says so
 // Opened again it starts on what it last said here, not on "Thinking" until the first event is back
 const KEPT="nbaStep";if(!d._payload)try{const k=JSON.parse(sessionStorage.getItem(KEPT)||"null");if(k&&k.rid===d.dataset.rid){step=k.step;quick=k.quick}}catch(e){}
 const keep=()=>{if(d.dataset.rid)try{sessionStorage.setItem(KEPT,JSON.stringify({rid:d.dataset.rid,step,quick}))}catch(e){}};
 const show=()=>{if(done)return;if(d._t&&tl)tl.el.classList.add("sm");const s=Math.max(0,Math.round((Date.now()-t0)/1000));put();stat.textContent=d._t?step+" · "+s+"s":step+"\n"+s+"s"+(quick===undefined?"":quick?(s<25?" (usually about 15s)":" (still going)"):s<45?" (usually 30–60s)":s<100?" (a deep one — still going)":"")};
 const tick=setInterval(show,1000);show();
 const nug=(L)=>{if(!L||!L.length||!d._nug)return;const N=d._nug,was=N.L;N.L=L;if(was)return;/* the clock picks the line, so coming back carries on instead of starting over */const say=()=>{N.el.textContent="Found so far: "+N.L[Math.floor(Math.max(0,Date.now()-t0)/3000)%N.L.length]};say();N.t=setInterval(say,3000)};
 const nugOff=()=>{if(d._nug){clearInterval(d._nug.t);d._nug.el.remove();d._nug=null}};
 const stop=()=>{done=true;drop();clearInterval(tick);nugOff();d.classList.remove("run")};
 if(!d._t){const el=document.createElement("div");el.className="nug";el.setAttribute("aria-live","off");stat.after(el);d._nug={el,L:null,t:0};tl=lionTail(stat,60)}
 const v={get done(){return done},step:s=>{step=s;show()},stop,
  err(m){stop();stat.textContent=m;stat.classList.add("warn")},
  ev(e){if(done)return;
   if(e.t==="snap"){if(e.quick!==undefined)quick=e.quick;d._t=e.text||"";if(d._t)nugOff();d._S={};(e.srcs||[]).forEach(s=>d._S[s.n]=s);cht(d,e.chart||"");step=e.step||step;if(e.t0&&e.now)t0=Date.now()-(e.now-e.t0);if(e.nuggets&&e.nuggets.length&&!e.text)nug(e.nuggets);
    if(e.run){$(".tag",d).textContent=e.run.model;$(".by",d).textContent=e.run.who;if(e.run.model==="Sonnet")$(".tag",d).classList.add("d2")}
    d.paint();show();keep();if(e.final)v.ev(e.final)}
   else if(e.t==="start"){d._run=e;$(".tag",d).textContent=e.model;$(".by",d).textContent=e.who}
   else if(e.t==="status"){step=e.d;show();keep()}
   else if(e.t==="nuggets")nug(e.d);
   else if(e.t==="src")d._S[e.s.n]=e.s;
   else if(e.t==="text"){nugOff();const first=!d._t;d._t+=e.d;step="Writing";if(first)show();if(!paint)paint=requestAnimationFrame(()=>{paint=0;d.paint()})}
   else if(e.t==="fix"){nugOff();d._t=e.d;d.paint();show()} // the whole answer at once: it takes the place of the wait, as the first words do
   else if(e.t==="chart")cht(d,e.d);
   else if(e.t==="error"){v.err(e.d);if(e.code==="cap")document.querySelectorAll("[data-deeper]").forEach(b=>b.remove());if(e.code==="interrupted")retryBtn(d)}
   else if(e.t==="done"){stop();stat.textContent="";d.paint();$(".srcw",d).innerHTML=srcList(d._S);d._done=e;if(onDone)onDone(e)}}};
 return v}
function retryBtn(d){const b=document.createElement("button");b.className="ghost";b.textContent="Retry";b.onclick=()=>{b.remove();$(".stat",d).classList.remove("warn");ask(d._payload,d,d._onDone)};$(".acts",d).appendChild(b)}
// Attach to a question's Durable Object and keep re-attaching until it ends. Every attach starts with a snapshot, so a dropped
// connection, a reload or a second phone all end up in the same place.
async function attach(rid,v){
 let fails=0,ctrl=null;
 const wake=()=>{if(document.visibilityState==="visible"&&ctrl)ctrl.abort()};
 document.addEventListener("visibilitychange",wake);window.addEventListener("online",wake);
 try{while(!v.done){
  ctrl=new AbortController();let timer;
  try{
   const res=await fetch("/api/chat/events?rid="+rid,{cache:"no-store",signal:ctrl.signal});
   if(res.status===401){location.href="/";return}
   if(res.status===404){v.err("That question isn't running any more. Look in Past questions.");return}
   if(!res.ok||!res.body)throw 0;
   const rd=res.body.getReader(),dec=new TextDecoder();let buf="";
   const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>ctrl.abort(),25000)};arm();
   for(;;){const {value,done}=await rd.read();if(done)break;arm();fails=0;buf+=dec.decode(value,{stream:true});let i;
    while((i=buf.indexOf("\n\n"))>=0){const ch=buf.slice(0,i);buf=buf.slice(i+2);const ln=ch.split("\n").find(x=>x.startsWith("data:"));if(!ln)continue;
     let e;try{e=JSON.parse(ln.slice(5))}catch{continue}v.ev(e)}}
  }catch(e){}
  clearTimeout(timer);
  if(v.done)return;
  fails++;if(fails>8){v.err("Lost the connection. Look in Past questions in a minute.");return}
  if(fails===1)continue; // coming back from another app: the next try is there before anyone could read "Reconnecting"
  v.step("Reconnecting");await sleep(Math.min(500*fails,4000))}
 }finally{document.removeEventListener("visibilitychange",wake);window.removeEventListener("online",wake)}}
// lets go of the question Ask would open on, unless it has become a newer one's place: two can be on their way at once
const letGo=rid=>{try{const j=JSON.parse(localStorage.getItem("nbaRun")||"null");if(j&&(!rid||j.rid===rid))localStorage.removeItem("nbaRun")}catch(e){}};
function resumeRun(box,after){try{const j=JSON.parse(localStorage.getItem("nbaRun")||"null");
 if(!j||Date.now()-j.at>900000){localStorage.removeItem("nbaRun");return}
 const c=card({question:j.q,model:"",who:j.who});c.dataset.rid=j.rid;box.prepend(c);const v=view(c,ev=>{letGo(j.rid);if(after)after(c,ev)});
 attach(j.rid,v).finally(()=>{if(v.done)letGo(j.rid)})}catch(e){}}
${TAIL_JS}${PERSON_JS}async function ask(payload,d,onDone){
 d._payload=payload;d._onDone=onDone;d._t="";d._S={};$(".acts",d).innerHTML="";cht(d,"");const stat=$(".stat",d);stat.classList.remove("warn");
 const rid=crypto.randomUUID();payload=Object.assign({},payload,{rid});
 const v=view(d,onDone);
 let res;try{res=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)})}catch(e){v.err("Couldn't reach the site. Check your signal.");retryBtn(d);return}
 if(res.status===401){location.href="/";return}
 if(!res.ok){let j={};try{j=await res.json()}catch(e){}
  if(j.check&&!payload.checked){v.step("Checking that you're a person");v.stop();if(await person(j.check,d))return ask(Object.assign({},d._payload,{checked:1}),d,onDone)}
  return v.err(j.error||"Something went wrong.")}
 if((res.headers.get("content-type")||"").includes("json")){ // Durable Object transport
  // Ask opens on nbaRun; a reply makes no sense there without its conversation. Either is in the bar on every other page (src/askwait.ts)
  d.dataset.rid=rid;app.wait(rid,payload.qid,payload.question||d._q);
  if(!d._off&&!payload.qid)try{localStorage.setItem("nbaRun",JSON.stringify({rid,q:payload.question||d._q,who:$(".by",d).textContent,at:Date.now()}))}catch(e){}
  await attach(rid,v);if(v.done&&!d._done)letGo(rid);return}
 // old single-stream transport (chat_transport not "do"): same events, plus fetching the saved answer if the stream drops
 if(!res.body)return v.err("Something went wrong.");
 let id=0,rec=null;
 const recover=()=>{if(v.done||!id||rec)return rec;v.step("Reconnecting");
  rec=(async()=>{for(let n=0;n<90&&!v.done;n++){
   try{const r=await fetch("/api/chat/run/"+id,{cache:"no-store"});if(r.status===401){location.href="/";return}
    if(r.ok){const j=await r.json();
     if(j.status==="done"){d._t=j.answer;d._S={};j.sources.forEach(s=>d._S[s.n]=s);if(j.chart)cht(d,j.chart);v.ev({t:"done",id,qid:payload.qid||id,recovered:true});return}
     if(j.status==="error"){v.err(j.error||"Couldn't answer that just now.");return}
     v.step("Still working")}}catch(e){}
   await sleep(2000)}
   if(!v.done)v.err("Taking longer than usual. Look in Past questions.")})().finally(()=>{rec=null});return rec};
 const vis=()=>{if(document.visibilityState==="visible"&&!v.done&&id)recover()};
 document.addEventListener("visibilitychange",vis);window.addEventListener("online",vis);
 try{const rd=res.body.getReader(),dec=new TextDecoder();let buf="",pend=null;
  try{for(;;){if(v.done)break;pend=pend||rd.read();
   const got=await Promise.race([pend,new Promise(r=>setTimeout(()=>r("stall"),25000))]);
   if(got==="stall"){if(id)recover();continue}
   pend=null;if(v.done)break;const {value,done}=got;if(done)break;buf+=dec.decode(value,{stream:true});let i;
   while((i=buf.indexOf("\n\n"))>=0){const ch=buf.slice(0,i);buf=buf.slice(i+2);const ln=ch.split("\n").find(x=>x.startsWith("data:"));if(!ln)continue;
    let e;try{e=JSON.parse(ln.slice(5))}catch{continue}if(e.t==="start")id=e.id;v.ev(e)}}}catch(e){}
  if(!v.done&&id)await recover();else if(!v.done)v.err("Connection lost. Ask again.")}
 finally{document.removeEventListener("visibilitychange",vis);window.removeEventListener("online",vis);v.stop()}}
function deeperBtn(d,qid,box,ok){if(!ok)return;const b=document.createElement("button");b.className="ghost";b.textContent="Go deeper";b.setAttribute("data-deeper","1");
 b.onclick=()=>{b.remove();const c=card({question:d._q,label:"Go deeper",model:"",who:$(".by",d).textContent});box.insertBefore(c,$(".reply",box));ask({question:d._q,deeper:true,qid},c)};
 $(".acts",d).appendChild(b)}
// Replies: a question and everything after it sit in one .conv (one box on the page), with one reply field at its end.
// Enter starts a new line in both question boxes: only the button sends.
function convOf(c){let g=c.parentNode;if(!g.classList.contains("conv")){g=document.createElement("div");g.className="conv";c.replaceWith(g);g.appendChild(c)}return g}
function replyBox(conv,qid,who,done){let f=$(".reply",conv);if(!f){f=document.createElement("form");f.className="askbox reply";
  f.innerHTML='<textarea rows="1" maxlength="500" aria-label="Reply to this answer" placeholder="Ask a follow-up"></textarea><button aria-label="Send">'+${JSON.stringify(SEND)}+'</button>';
  const t=$("textarea",f),b=$("button",f);
  t.addEventListener("input",()=>{t.style.height="auto";t.style.height=Math.min(t.scrollHeight,160)+"px"});
  f.onsubmit=e=>{e.preventDefault();const text=t.value.replace(/\s+/g," ").trim();if(b.disabled||text.length<3)return;b.disabled=true;t.value="";t.style.height="auto";t.blur();
   const c=card({question:text,model:"",who});conv.insertBefore(c,f);c.scrollIntoView({behavior:"smooth",block:"start"});
   ask({question:text,qid},c,ev=>{if(done)done(c,ev)}).finally(()=>{b.disabled=false;if(!c._done&&!t.value)t.value=text})}}
 conv.appendChild(f)}
`;

export function askPage(user: { id: string; name: string; team: string }, budget: { deeper_ok: boolean; haiku_ok: boolean; follow?: boolean; /** why asking is closed, in words */ closed?: string }, modes = false, start: AskStart | null = null, past: { qid: number; question: string }[] = [], /** finished answers, for a friend with no account */ done: FriendRow[] = []) {
  const fr = enough(done); if (fr) modes = false;
  const script = JS + "const MODES=" + (modes ? "true" : "false") + ",AS=" + JSON.stringify({ names: start?.names ?? [], ex: start?.ex ?? PLAIN, every: EVERYONE }).replace(/</g, "\\u003c") + ";" + String.raw`
const form=$("#f"),box=$("#out"),q=$("#q"),btn=$("#go"),fresh=$("#new"),again=$("#again");
// one thing at a time: the question box steps aside for its answer, and comes back if there is none
const busy=on=>{fresh.hidden=on;again.hidden=!on};
let mode="quick";try{mode=localStorage.getItem("nbaMode")==="deep"?"deep":"quick"}catch(e){}
const mb=[...document.querySelectorAll("#modes button")];if(!mb.some(b=>b.dataset.m===mode))mode="quick";const showMode=()=>mb.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.m===mode)));mb.forEach(b=>b.onclick=()=>{mode=b.dataset.m;try{localStorage.setItem("nbaMode",mode)}catch(e){}showMode()});showMode();
const deeperOk=${budget.deeper_ok},replies=${!!budget.follow && budget.haiku_ok};
const after=(c,ev)=>{shareBtn(c,ev.id);const g=replies?convOf(c):box;deeperBtn(c,replies?ev.id:ev.qid,g,deeperOk&&!ev.deep);if(replies)replyBox(g,ev.qid,${JSON.stringify(user.name)},after);if(replies&&c.previousElementSibling)return;const a=document.createElement("a");a.className="btn ghost";a.href="/q/"+ev.qid;a.textContent="Open";$(".acts",c).appendChild(a)};
form.onsubmit=e=>{e.preventDefault();const text=q.value.replace(/\s+/g," ").trim();if(text.length<3||btn.disabled)return;
 // no account yet: the question is kept on the phone and the card asks for one (src/signin.ts)
 if(typeof signIn!=="undefined"){try{localStorage.setItem("nbaAsk",JSON.stringify({q:text,mode,at:Date.now()}))}catch(e){}q.blur();return signIn("ask")}btn.disabled=true;q.blur();busy(true);scrollTo(0,0);
 const c=card({question:text,model:"",who:${JSON.stringify(user.name)}});box.prepend(c);
 ask(MODES?{question:text,mode}:{question:text},c,ev=>after(c,ev)).finally(()=>{btn.disabled=false;if(c._done)q.value="";else busy(false);paint()})};
${ASK_JS}const fromHash=()=>{const h=location.hash;if(!h.startsWith("#ask"))return;history.replaceState(history.state,"","/ask");if(h.startsWith("#ask="))try{q.value=decodeURIComponent(h.slice(5)).slice(0,500)}catch(e){}busy(false);paint();q.focus()};fromHash();when(window,"hashchange",fromHash);
// one tap gives an empty box, finished or not (his recording, Dec 29 2026: the first tap only brought the same wait back, the second lost it). An answer still being written goes on by itself and is under Past questions
again.firstElementChild.addEventListener("click",()=>{for(const c of box.querySelectorAll(".card"))c._off=1;letGo()});
resumeRun(box,after);if(box.children.length&&!q.value)busy(true);
// back with an account: the question that asked for it is answered at once, or only filled in when that was a while ago (someone who had to be let in first)
if(typeof signIn==="undefined"&&!q.value&&!box.children.length)try{const h=JSON.parse(localStorage.getItem("nbaAsk")||"null");localStorage.removeItem("nbaAsk");if(h&&h.q){q.value=String(h.q).slice(0,500);const m=mb.find(b=>b.dataset.m===h.mode);if(m)m.click();paint();if(Date.now()-h.at<9e5)form.requestSubmit()}}catch(e){}`;
  const shut = !!budget.closed || !budget.haiku_ok;
  return page("Ask", `${nav("ask")}<div id="out"></div><p id="again" hidden><a class="btn ghost" href="/ask">Ask something else</a></p><div id="new"${fr ? ` class="fr"` : ""}>
<form id="f">${topLine(`<label for="q">Ask anything</label>`)}<div class="tx"><div id="gh" aria-hidden="true"></div><textarea id="q" maxlength="500" autocomplete="off"></textarea></div><div id="fin"></div>
<div class="ctl">${modes ? `<div id="modes" class="sg" role="group" aria-label="How deep"><button type="button" data-m="quick" aria-pressed="true"><span>Quick<small>, 15 sec</small></span></button><button type="button" data-m="deep" aria-pressed="false"><span>Deep<small>, 1 min</small></span></button></div>` : ""}<button id="go" aria-label="Ask"${shut ? " disabled" : ""}>${SEND}</button></div></form>
${shut ? `<p class="warn">${esc(budget.closed || "The budget for questions is used up for now.")}</p>` : fr ? "" : askTaps(start)}${fr ? friendList(done) : ""}${pastList(past)}
<p class="sub">Answers come from NBA podcasts, newsletters and stats.</p></div><p class="me"><a class="er" href="/history">Past questions</a></p>`, { script, css: ASK_CSS + CHART_CSS + (fr ? FRIEND_CSS : "") });
}
const ASKBOX_CSS = `.nug{margin-top:10px;color:var(--mut);font-size:16px;min-height:44px;line-height:22px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}${TAIL_CSS}.run .stat{padding-right:64px;white-space:pre;overflow:hidden;text-overflow:ellipsis;line-height:22px}.run .ans:not(:empty){min-height:76px}
.reply{display:flex;align-items:flex-end;gap:6px;margin-top:22px;background:var(--pale);border-radius:26px;padding:4px}.reply textarea{border:0;background:none;min-height:44px;resize:none;padding:10px 8px 10px 16px;overflow-y:auto}.reply textarea:focus{outline:0}.reply:has(textarea:placeholder-shown) button{background:#c3cad5}details.srcs .wb{margin:4px 0}.reply:focus-within{box-shadow:0 0 0 2px var(--fg)}.reply button{flex:none;width:44px;height:44px;min-height:44px;padding:0;border-radius:50%;display:grid;place-items:center}
.conv .card{margin:0}.conv .card~.card{margin-top:34px;padding-top:24px;border-top:1px solid var(--line)}.conv .at:empty{display:none}.conv .card~.card .q{font-size:22px}.acts .shr{margin-right:-14px}`;
const ASK_CSS = `#out>.conv{margin:14px 0}#again{margin:26px 0 0}[hidden]{display:none!important}
${ASKBOX_CSS}${TYPE_CSS}`;

/** Snippets are cut from the markdown answer: drop the markup so "**" and "- " never show. */
export const plain = (md: string) => md.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`#>]+/g, "").replace(/(^|\s)[-•]\s+/g, "$1").replace(/\s+/g, " ").trim();
/** The start of an answer, for a list: no list numbers, and never half a word. */
export const taste = (md: string): string => { const s = plain(md.replace(/^\s*\d+[.)](?:\s+|$)/gm, "")); if (s.length <= 100 && /[.!?]["”)]?$/.test(s)) return s; const cut = s.slice(0, 100), end = cut.search(/[.!?]["”)]?(?= [^.!?]*$)/); return end > 40 ? cut.slice(0, end + 1) : `${cut.replace(/[\s,;:]*\S*$/, "")}…`; };
export function historyPage(rows: { qid: number; user_id: string; question: string; at: number; model: string; snip: string | null; status: string }[], q: string, next: number | null, sub = "Everything either of you has asked.") {
  return page("Past questions", `${nav("ask")}${back("/ask", "Ask")}<h1>Past questions</h1><p class="sub">${sub}</p>
<form id="hs" method="get" action="/history">${findBox("hq", "Search questions", "Search your questions", ` name="q" value="${esc(q)}"`)}</form>
<div class="hist">${rows.length ? rows.map((r) => `<a href="/q/${r.qid}"><div class="t">${esc(r.question)}</div>${r.snip ? `<div class="snip">${esc(taste(r.snip))}</div>` : ""}<div class="meta">${isVisitor(r.user_id) ? "" : `<span class="tag">${esc(whoName(r.user_id))}</span> `}${when(r.at)}${r.status === "error" ? " · failed" : r.status === "running" ? " · being answered now" : ""}</div></a>`).join("") : `<p class="sub">${q ? `Nothing matches “${esc(q)}”.` : `No questions yet. <a href="/ask">Ask the first one.</a>`}</p>`}</div>
${next ? `<p><a class="btn ghost" href="/history?${q ? `q=${encodeURIComponent(q)}&` : ""}before=${next}">Older</a></p>` : ""}`, { css: `${FIND_BOX_CSS}#hs{margin:14px 0 4px}`, script: `{${FIND_JS}const f=document.getElementById("hs"),q=f.elements.q,was=q.value;let shown=was;box(q,()=>{if(!q.value&&shown){shown="";f.requestSubmit()}})}` });
}

export function runJson(r: RunRow) {
  return { status: r.status === "ok" ? "done" : r.status, answer: r.answer ?? "", sources: sourcesOf(r), chart: chartOf(r.chart), error: r.status === "error" ? friendlyError(r.error) : "" };
}

export function questionPage(runs: RunRow[], budget: { deeper_ok: boolean; haiku_ok?: boolean; follow?: boolean }, who = "") {
  const first = runs[0];
  const data = runs.map((r) => ({ id: r.id, question: r.question, model: modelName(r.model), deeper: !!r.deeper, who: whoName(r.user_id), when: when(r.at), answer: r.answer ?? "", sources: sourcesOf(r), chart: chartOf(r.chart), error: r.status === "error" ? friendlyError(r.error) : r.status === "running" && !r.rid ? "Still running or interrupted." : "", running: r.status === "running" && !!r.rid, done: r.status === "ok", rid: r.rid ?? "", ago: Math.max(0, Math.round(Date.now() / 1000) - r.at) }));
  const script = JS + `
const RUNS=${JSON.stringify(data).replace(/</g, "\\u003c")},box=$("#runs");
RUNS.forEach((r,i)=>{if(i&&r.deeper)r.label="Go deeper";const c=card(r);if(r.rid)c.dataset.rid=r.rid;box.appendChild(c)});
if(location.hash){const c=box.children[RUNS.findIndex(r=>"#r"+r.id===location.hash)];if(c)c.scrollIntoView()} // the bar led to a follow-up (src/askwait.ts)
RUNS.forEach((r,i)=>{if(r.done)shareBtn(box.children[i],r.id);if(r.running){const c=box.children[i];attach(r.rid,view(c,redo,Date.now()-r.ago*1000))}});
const haiku=box.firstChild;if(haiku&&RUNS[0].done&&!RUNS.some(r=>r.deeper))deeperBtn(haiku,${first.qid},box,${budget.deeper_ok && !first.deep});
if(${!!budget.follow && !!budget.haiku_ok}&&!RUNS.some(r=>r.running)){const done=(c,ev)=>{shareBtn(c,ev.id);deeperBtn(c,ev.id,box,${budget.deeper_ok}&&!ev.deep)};replyBox(box,${first.qid},${JSON.stringify(who)},done)}`;
  return page(first.question, `${nav("ask")}${back("/history", "Back").replace("<a ", "<a data-any ")}<div id="runs" class="conv"></div>`, { script, css: CHART_CSS + ASKBOX_CSS });
}

/** A shared answer's top: the question, the short answer and the player on his team's color, with what the experts said, or the chart, on a white card. */
const SHARED_CSS = `.hero{margin:calc(-16px - env(safe-area-inset-top)) -18px 0;padding:calc(12px + env(safe-area-inset-top)) 18px 16px}.lg{display:inline-flex;align-items:center;gap:9px;min-height:44px;font-weight:700;font-size:16px;letter-spacing:-.02em;text-decoration:none;color:inherit}.lg img{display:block;border-radius:8px}
.hero h1{font-size:36px;line-height:1.05;letter-spacing:-.04em;margin:10px 0 8px;text-wrap:balance;overflow-wrap:break-word}.hero h1.lo{font-size:28px;line-height:1.1}.mid{display:flex;gap:4px;justify-content:space-between;align-items:flex-end}.sa{flex:1;min-width:0;align-self:flex-start;font-size:22px;line-height:1.25;font-weight:600;letter-spacing:-.02em;margin:0;text-wrap:balance}.mid i{flex:none;line-height:0;margin:0 14px 0 auto}.mid:last-child{margin-bottom:-16px}.mid .sa:last-child{padding-bottom:22px}
.wc{position:relative;margin-top:-10px;padding:12px 14px;border-radius:18px;background:#fff;color:var(--fg)}h1+.wc{margin-top:16px}.wc .ch{margin:4px 0}.ws{margin:0;padding:7px 0}.ws b{display:block;font-size:18px;line-height:1.25;letter-spacing:-.01em}.ws span{display:block;margin-top:2px;font-size:14px;color:var(--mut)}.wn{margin:7px 0 2px;font-size:14px;color:var(--mut)}
#one{margin-top:22px}.fr{margin:28px 0 16px}.askb{display:flex;align-items:center;justify-content:space-between;height:60px;padding:0 8px 0 20px;border-radius:30px;background:var(--pale);color:inherit;font-size:18px;font-weight:600;text-decoration:none}.askb b{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--fg);color:#fff}.askb svg{width:22px;height:22px}@media(max-width:360px){.hero h1{font-size:28px}.sa{font-size:18px}.mid .st{width:128px;height:128px}}`;
/** Whoever opens a shared answer has no experts here: "your experts" are the ones the answer trusts. */
const forFriend = (s: string) => s.replace(/\b([Yy])our (experts|analysts|insiders)\b/g, (_, y, w) => `${y === "Y" ? "The" : "the"} ${w}`).replace(/\b(the |The )?(experts|analysts|insiders) you trust\b/g, (_, t, w) => `${t ?? ""}trusted ${w}`);
/** The bold line under the picture when an answer has no short version: its first bold words, whole. */
const firstWords = (text: string) => { const b = plain(/\*\*(.+?)\*\*/.exec(text)?.[1] ?? "").replace(/[.:]$/, ""); return b.length > 3 && b.length <= 110 ? b : ""; };
/**
 * What someone without a login sees at a shared link (his pick "2. Poster, whole answer", Dec 29 2026, over points to tap open): the poster, then the answer in full, the names of the shows behind it and a way to ask.
 * One question only. No quotes, no links to sources, no episodes, no name of who asked. `open` = visitors may ask too: without it there is no bottom bar and nothing leads to Ask. `card` is its short version (src/sharecard.ts), empty while there is none.
 */
export function sharedPage(r: SharedRun, open = true, card: ShareCard = noCard(r), at?: URL) {
  const q = card.q, text = forFriend((r.answer ?? "").replace(/⟦[\d,]+⟧/g, "")), c = shareColors(card.team), src = (r.sources ? JSON.parse(r.sources) : []) as { show: string | null; speaker?: string | null; date?: string | null }[];
  const shows = [...new Set(src.map((s) => cleanShow(s.show)).filter(Boolean))] as string[], showOf = (name: string) => cleanShow(src.filter((s) => s.speaker === name).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]?.show ?? null);
  const then = new Date(r.at * 1000), year = (d: Date) => d.toLocaleDateString("en-US", { year: "numeric", timeZone: "America/New_York" }), day = then.toLocaleDateString("en-US", { month: "long", day: "numeric", ...(year(then) === year(new Date()) ? {} : { year: "numeric" as const }), timeZone: "America/New_York" });
  const chart = chartOf(r.chart), him = standing(card.pid, c.jersey, 170), says = card.takes.map((t) => `<p class="ws"><b>${typo(t.says)}</b><span>${esc([t.name, showOf(t.name)].filter(Boolean).join(", "))}</span></p>`).join("");
  const top = `<section class="hero" style="background:${c.back};color:${c.ink}"><a class="lg" href="/"><img src="${iconPath(180)}" width="32" height="32" alt="">${NAME}</a><h1${q.length > 60 ? ' class="lo"' : ""}>${typo(q)}</h1>${card.a || him ? `<div class="mid">${card.a ? `<p class="sa">${typo(card.a)}</p>` : ""}${him ? `<i>${him}</i>` : ""}</div>` : ""}${says || chart ? `<div class="wc">${says ? says + (card.note ? `<p class="wn">${typo(card.note)}</p>` : "") : chart}</div>` : ""}</section>`;
  const script = JS + `$("#one .ans").innerHTML=md(${JSON.stringify(text).replace(/</g, "\\u003c")},{});touchCharts($("main"));`;
  const res = page(q, `${open ? nav("ask") : ""}${top}<div id="one"><div class="ans"></div>${says ? chart : ""}</div><p class="sub fr">Answered ${day}${shows.length ? `, from ${esc(shows.slice(0, 6).join(", "))} and season stats` : ""}.</p>${open ? `<a class="askb" href="/ask"><span>Ask your own question</span><b>${SEND}</b></a>` : ""}`, { script, css: CHART_CSS + SHARED_CSS + topColor(c.back),
    link: card.a || firstWords(text) || q, about: q, pic: at && { src: `${at.origin}${at.pathname}.png?v=${picVersion(card)}`, alt: q }, head: `<meta name="robots" content="noindex">` });
  res.headers.set("x-robots-tag", "noindex, nofollow"); res.headers.set("referrer-policy", "no-referrer");
  return res;
}

