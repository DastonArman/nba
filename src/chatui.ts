import { enough, FRIEND_CSS, friendList, type FriendRow } from "./friendask";
import { TOP_CSS } from "./answertop";
import { ASK_MOTION_CSS, ASK_MOTION_JS, ASK_PAGE_MOTION_JS } from "./askmotion";
import { ASK_JS, ASKED_CSS, askTaps, lastRow, pastList, SEND, SIZE_JS, TYPE_CSS, USUAL } from "./askbox";
import { EVERYONE, PLAIN, type AskStart } from "./askstart";
import { USERS } from "./auth";
import { isVisitor } from "./house";
import { bareSource } from "./shortquotes";
import { cleanShow, cleanSrc, friendlyError, type RunRow } from "./chat";
import type { SharedRun } from "./share";
import { noCard, type ShareCard } from "./sharecard";
import { picVersion, shareColors } from "./sharepic";
import { standing } from "./playerart";
import { LEADS } from "./shortnames";
import { topColor } from "./app";
import { NAME, iconPath } from "./appicon";
import { back, esc, ICON, nav, page, topLine, typo } from "./ui";
import { voiceFaces } from "./voiceface";
import { answerChart, CHART_CSS } from "./answerchart";
import { placeStep, TINT_CSS } from "./charts";
import { CHART_JS } from "./touch";
import { FIND_BOX_CSS, findBox, FIND_JS } from "./listfind";
import { TAIL_CSS, TAIL_JS } from "./lionlive";

/** The chart is saved as numbers with the run, and drawn again here. */
const chartOf = (j?: string | null): string => { try { return j ? answerChart(JSON.parse(j)) : ""; } catch { return ""; } };

const whoName = (id: string) => (USERS.find((u) => u.id === id)?.name ?? "You");
/** Sources as shown to whoever asked: visitors get show, speaker and date, never the quote or the link. */
const sourcesOf = (r: RunRow) => (r.sources ? JSON.parse(r.sources).map(cleanSrc) : []).map((s: object) => (isVisitor(r.user_id) ? bareSource(s) : s));
const when = (t: number) => new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
/** The time of an answer over its question: only the time on the day it was asked. */
const clockOf = (t: number) => { const day = (d: Date) => d.toLocaleDateString("en-US", { timeZone: "America/New_York" }); return day(new Date(t * 1000)) === day(new Date()) ? new Date(t * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) : when(t); };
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
${SIZE_JS}
const $=(s,r=document)=>r.querySelector(s);
const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const short=d=>{const m=String(d||"").match(/^(\d{4})-(\d\d)-(\d\d)/);return m?MON[+m[2]-1]+" "+(+m[3]):""};
const last=n=>String(n||"").trim().split(/\s+/).slice(-1)[0];
function chip(s){const l=[s.show,s.speaker?last(s.speaker):"",short(s.date)].filter(Boolean).join(" · ")||"source";
 return s.link?'<a class="chip" target="_blank" rel="noopener" href="'+E(s.link)+'" title="'+E(s.quote||"")+'">'+E(l)+'</a>':'<span class="chip" title="'+E(s.quote||"")+'">'+E(l)+'</span>'}
// A rank out of 30 inside a sentence stands on the color it has on the stats pages (his pick "10. Ranks in color", Dec 30 2026). Only a team stat where first is best, by the words right after it:
// never a place in the West, on a ballot or a list, and never one that could be a player's
const STEP30=${JSON.stringify([...Array(30)].map((_, i) => placeStep(i + 1)))},ORD="first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth".split(" "),
RANKED=/(^|[\s(*“])(\d{1,2}(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|last)(-ranked|(?: of 30)?(?=\s+(?:in|on|at|offensively\b|defensively\b)))(?=\s+(?:(?:in|on|at)\s+)?(?:the\s+|half-court\s+|clutch\s+)?(?:offen[sc]|defen[sc]|(?:point|scoring) (?:margin|efficiency)|net rating|(?:(?:effective|true|overall|team) )?(?:shooting|field[ -]goal percentage)|free[ -]throw rate|getting to the (?:foul )?line|forcing turnovers|forced turnovers|turnovers forced|turnover (?:avoidance|forcing)|avoiding turnovers|protecting the (?:ball|rim)|ball security|rebounding|limiting (?:the )?(?:opponents?\b|free throws|threes|fouls|turnovers|shots)|securing))/gi;
const ranks=t=>t.replace(RANKED,(a,b,o,k,i,all)=>{const n=/^last$/i.test(o)?30:parseInt(o)||ORD.indexOf(o.toLowerCase())+1;if(n<1||n>30||/\b(?:he|she|he’s|he&#39;s)(?: \w+)?\s*$/i.test(all.slice(0,i+b.length)))return a;return b+'<span class="tn'+STEP30[n-1]+' rkd">'+o+k+"</span>"}).replace(/((?:NBA|league)(?:’|&#39;)s )(best|worst)(?= (?:overall |half-court )?(?:offense|defense|net rating)\b)/gi,(a,b,o)=>b+'<span class="tn'+STEP30[/^b/i.test(o)?0:29]+' rkd">'+o+"</span>");
// Where one sentence ends and the next begins, as places in the text. A date, "vs." or "Jr." doesn't end one
const ends=x=>{const L=[];for(const e of x.matchAll(/[.!?](?:["”’)]|&quot;|&#39;)*(?=\s)/g)){if(e[0][0]==="."&&/(?:^|[\s(“"])(?:vs|jr|sr|dr|st|mr|mrs|ms|no|jan|feb|aug|sept?|oct|nov|dec|\p{L}|(?:\p{L}\.)+\p{L})$/iu.test(x.slice(0,e.index)))continue;L.push(e.index+e[0].length)}return L};
// F: faces by name, for an answer that ranks players (his pick "14. Faces", Dec 30 2026)
// V: an expert's face for each point that is his view alone (voicePoints in src/voiceface.ts)
const vk=x=>x.replace(/&[^;\s]*;/g,"").replace(/[^\p{L}\d]/gu,"").toLowerCase();
function md(text,S,F,V){
 let t=E(text);
 t=t.replace(/⟦[\d,]+⟧/g,"").replace(/⟦[\d,]*$/,"").replace(/[ \t]+([.,;:!?])/g,"$1").replace(/[ \t]{2,}/g," ");
 // a date stays on one line
 t=t.replace(/\b(Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)(\.?) (?=\d{1,2}\b)/g,"$1$2\u00a0");
 // no dash ever stands between words or marks anything (his words, Dec 30 2026: "I hate dashes tho"). A hyphen inside a word or a score stays
 t=t.replace(/(\d)[–—](?=\d)/g,"$1-").replace(/([\p{L}])–(?=\p{L})/gu,"$1-").replace(/(\S)[ \t]*[–—][ \t]*(?=\S)/g,"$1, ").replace(/(\S)[ \t]+--?[ \t]+(?=\S)/g,(a,b,i,all)=>/(?:^|\n)[ \t]*$/.test(all.slice(0,i))&&/[-*•#|]/.test(b)?a:b+", ");
 // while an answer is still arriving a line can end inside bold: draw it bold to the end of the line, never as raw ** marks
 const inl=x=>ranks(x).replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\*{1,2}$/,"").replace(/\*\*(?=\S)([^*]+)$/,"<strong>$1</strong>").replace(/(^|[^*])\*(?!\s)(.+?)\*/g,"$1<em>$2</em>").replace(/(^|\s)\*(?=[^\s*])([^*]+)$/,"$1<em>$2</em>");
 const out=[],L=t.split("\n");let ul=false;const end=()=>{if(ul){out.push("</"+ul+">");ul=false}};
 for(let i=0;i<L.length;i++){const l=L[i].trim();
  const b=l.match(/^(?:[-*•]|(\d+)\.)\s+(.*)$/),h=l.match(/^#{1,4}\s+(.*)$/);
  if(l.startsWith("|")&&L[i+1]&&/^\s*\|[\s:|-]+\|\s*$/.test(L[i+1])){end();
   const row=r=>r.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim());const hd=row(l);i+=2;const rows=[];
   while(i<L.length&&L[i].trim().startsWith("|")){rows.push(row(L[i]));i++}i--;
   out.push('<div class="tw"><table><tr>'+hd.map(c=>"<th>"+inl(c)+"</th>").join("")+"</tr>"+rows.map(r=>"<tr>"+r.map(c=>"<td>"+inl(c)+"</td>").join("")+"</tr>").join("")+"</table></div>");continue}
  if(h){end();out.push("<h3>"+inl(h[1])+"</h3>")}
  else if(b&&b[1]&&F&&/^\*\*[^*]*/.test(b[2])){const m=b[2].match(/^\*\*([^*]*?):?(?:\*\*:?\s*(.*)|\*?)$/);if(m){if(ul!=="ol"){end();out.push('<ol class="mns" start="'+b[1]+'">');ul="ol"}out.push('<li class="mn"><div class="r"><em>'+b[1]+"</em>"+(F[m[1].trim()]||'<i></i>')+"<b>"+m[1]+"</b></div>"+(m[2]?"<p>"+inl(m[2])+"</p>":"")+"</li>");continue}out.push("<p>"+inl(b[2])+"</p>")}
  else if(b){const k=b[1]?"ol":"ul";if(ul!==k){end();out.push(k==="ol"?'<ol start="'+b[1]+'">':"<ul>");ul=k}const m=k==="ul"&&/* the point on its own line, the reason under it (his pick "2. Two lines", Dec 30 2026, over a dot for each reason) */b[2].match(/^\*\*([^*]+?):?\*\*:?\s+(.*)$/);const f=m&&V&&V[vk(m[1])];out.push((f?'<li class="vp">'+f:"<li>")+(m?"<strong>"+inl(m[1])+"</strong><p>"+inl(m[2])+"</p>":inl(b[2]))+"</li>")}
  else if(!l&&ul==="ol"&&/^\s*\d+\.\s/.test(L[i+1]||""))continue;
  else{end();if(l)out.push("<p>"+inl(l)+"</p>")}}
 end();return out.join("")}
// The short answer: the first sentence of an answer that opens in bold, written large when it fits in about three lines; what follows it is normal text (his pick "12. Short answer large", Dec 30 2026). null = it opens some other way, or too long for a headline. On the poster a longer one, up to LONGEST, is a size smaller
const HEAD=110,LONGEST=230,opener=(t,most)=>{const s=String(t||"").replace(/⟦[\d,]+⟧/g,"").replace(/⟦[\d,]*$/,"").trimStart(),m=s.match(/^\*\*([^\n]+?)(\*\*|\*?(?=\n|$))/);if(!m)return null;const x=m[1],rest=s.slice(m[0].length),shut=m[2]==="**";let end=-1;
 const E1=ends(x);if(E1.length)end=E1[0];
 if(end<0){if(/:\s*$/.test(x))return null;if(shut&&!/[.!?…]["”’)]*\s*$/.test(x)&&/^[^\n]*\S/.test(rest)){/* bold that stops halfway: on the poster its whole sentence is the short answer, so words already there never jump down to the text */if(most<LONGEST)return null;const w=x+rest.match(/^[^\n]*/)[0],E2=ends(w+"\n");end=E2.length?E2[0]:w.length;return end>most?null:{h:w.slice(0,end).trim(),rest:(w.slice(end)+rest.slice(w.length-x.length)).trim()}}end=x.length}return end>most?null:{h:x.slice(0,end).trim(),rest:x.slice(end).trim()+rest}};
const clock=l=>{const m=String(l||"").match(/[?&]t=(\d+)/);if(!m)return"";const x=+m[1],h=Math.floor(x/3600),mi=Math.floor(x%3600/60),se=x%60;return (h?h+":"+String(mi).padStart(2,"0"):mi)+":"+String(se).padStart(2,"0")};
// A story found on the web is our own summary, never a quote, and only a podcast is listened to (his recording, Dec 30 2026: "NBC Sports · NBC Sports", quotation marks around our words, "Listen" on an article)
const saidIn=q=>/^Found on the web\. /.test(q)?'<p class="wb">'+E(q.replace(/^Found on the web\. /,""))+'</p>':'<blockquote>“'+E(q)+'”</blockquote>';
function srcList(S){const a=Object.values(S).sort((x,y)=>x.n-y.n);if(!a.length)return"";
 return '<details class="srcs"><summary>Sources ('+a.length+')</summary><ul>'+a.map(s=>'<li><b>'+E(s.speaker||"Unknown")+'</b>'+(s.show&&s.show!==s.speaker?' · '+E(s.show):'')+' · '+E(short(s.date))+(s.episode?' · '+E(s.episode):'')+(s.quote?saidIn(s.quote):'')+(s.link?'<a class="open" target="_blank" rel="noopener" href="'+E(s.link)+'">'+(clock(s.link)?'Listen at '+clock(s.link):'Open')+'</a>':'')+'</li>').join("")+'</ul></details>'}
${CHART_JS}
const cht=(d,h)=>{const c=$(".cht",d);if(c._h===h)return;c._h=h;c.innerHTML=h;c.classList.toggle("rk",h.includes('class="rk"'));touchCharts(c);d.paint&&d.paint()};
// A player's name in a finished answer opens his page, as on every other page (src/nametap.ts). go: each name as written, and his number. A short name right after another capital word may be someone else: "Matt Barnes" isn't Scottie
const LEADS=${LEADS};
const someoneElse=(after,go)=>{const m=/^\s+(\p{Lu}[\p{L}’'-]+)/u.exec(after);return !!m&&!go[m[1]]};
const tapNames=(el,go)=>{const L=Object.keys(go||{});if(!L.length)return;const re=new RegExp("(?<![\\p{L}\\d’'-])(?:"+L.sort((a,b)=>b.length-a.length).map(n=>n.replace(/[.*+?^$()|[\]{}\\]/g,"\\$&").replace(/['’]/g,"['’]")).join("|")+")(?![\\p{L}\\d-])","gu"),W=document.createTreeWalker(el,4),T=[];while(W.nextNode())if(!W.currentNode.parentElement.closest("a,button,svg,summary"))T.push(W.currentNode);
 for(const t of T){const s=t.data,F=document.createDocumentFragment();let at=0;for(const m of s.matchAll(re)){const id=go[m[0]]||go[m[0].replace(/’/g,"'")]||go[m[0].replace(/'/g,"’")],b=s.slice(0,m.index);if(!id||!/\s/.test(m[0])&&(/\p{Lu}[\p{L}.'’-]*\s+$/u.test(b)&&!LEADS.test(b)||someoneElse(s.slice(m.index+m[0].length),go)))continue;const a=document.createElement("a");a.className="toman";a.href=id[0]==="c"?"/coach/"+id.slice(1):"/player/"+id;a.textContent=m[0];F.append(s.slice(at,m.index),a);at=m.index+m[0].length}if(at){F.append(s.slice(at));t.replaceWith(F)}}};
// who the answer is about: the team's color, and the player beside the short answer (src/answertop.ts). mv = he steps in, on a page that is being read
const cover=(d,c,mv)=>{if(c&&c.voices)d._v=c.voices;if(!c||!d._top)return;const h=$(".qh",d),i=$(".mid i",d);if(c.team)h.dataset.t=c.team;if(c.him&&i.innerHTML!==c.him){i.innerHTML=c.him;if(mv)comeIn(i.firstChild,{opacity:0,transform:"translateY(16px)"},360)}if(c.faces)d._f=c.faces;if(c.go)d._go=c.go};
// Quick or Deep is said over the question from the moment it is sent (his words, Dec 30 2026: "There also isn't even info saying if this was a quick or deep question I picked, which I forgot")
const KIND={quick:"Quick answer",deep:"Deep answer"},setKind=(d,m)=>{if(!d._kind&&KIND[m])$(".kd",d).textContent=KIND[m]};
// r.kind: what stands there when it isn't Quick or Deep. r.back: where the arrow leads, for the question a page is about
function card(r){const d=document.createElement("div");d.className="card";
 d.innerHTML='<div class="qh"><div class="who">'+(r.back||"")+'<b class="kd"></b><span class="tag"></span><span class="at"></span></div><div class="q"></div><div class="mid"><p class="hl1"></p><i></i></div></div><div class="stat"></div><div class="ans"><div class="ld"></div><div class="rs"></div><div class="cht"></div></div><div class="srcw"></div><div class="acts"></div>';
 d._q=r.question||"";d.style.setProperty("--fs",sizeOf(d._q));$(".q",d).textContent=r.label||d._q;$(".tag",d).textContent=r.model||"";if(r.model==="Sonnet")$(".tag",d).classList.add("d2");
 d._who=r.who||"";d._kind=r.kind||"";$(".kd",d).textContent=d._kind;setKind(d,r.mode);
 $(".at",d).textContent=[r.who,r.when].filter(Boolean).join(", ");d._S={};d._t=r.answer||"";
 d._sources=function(l){(l||[]).forEach(s=>d._S[s.n]=s)};d._sources(r.sources);
 // The short answer is on the poster, the graph right under what follows it (his picks "2. Poster" and "12. After the short answer", Dec 30 2026), then the parts. A ranking's graph is made from the finished list, so it stands under it.
 // While words still arrive the graph waits until the parts begin: nothing being read is ever pushed down by it
 d._top=!!r.back;const hl=$(".hl1",d),ld=$(".ld",d),rs=$(".rs",d),ch=$(".cht",d);
 d.paint=()=>{const x=opener(d._t,d._top?LONGEST:HEAD),h=x?x.h.replace(/\*+/g,""):"",t=x?x.rest:d._t,k=t.search(/^[ \t]*(?:#{1,4}\s|[-*•]\s|\d+\.\s|\|)/m),on=d._top?h:"";
  if(hl.textContent!==on)hl.textContent=on;hl.classList.toggle("lo",on.length>HEAD);ld.innerHTML=(h&&!d._top?'<p class="hl1">'+E(h)+"</p>":"")+md(k<0?t:t.slice(0,k),d._S,null,d._v);rs.innerHTML=k<0?"":md(t.slice(k),d._S,d._f,d._v);rs.parentNode.classList.toggle("vc",Object.keys(d._v||{}).length>0);
  const rk=ch.classList.contains("rk");ch.hidden=!ch.firstChild||d.classList.contains("run")&&(rk||k<0);const to=rk?rs:ld;if(to.nextSibling!==ch)to.after(ch);if(!d.classList.contains("run"))for(const e of[hl,ld,rs])tapNames(e,d._go)};
 cover(d,r.top);d.paint();if(r.sources&&r.sources.length)$(".srcw",d).innerHTML=srcList(d._S);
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
// The wait is a checklist, every step on the page from the start (his pick "1. Checklist", Dec 30 2026). Its rows never change height, so nothing moves; the first words take its place.
const STEPS=[["Reading your question","Read your question"],["Searching shows and stats","Searched shows and stats"],["Picking the best parts","Picked the best parts"],["Writing your answer","Wrote your answer"]];
const RING='<svg class="rg" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><circle cx="11" cy="11" r="10"/></svg>',TICK='<svg class="tk" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l5 5 9-11"/></svg>';
const clockNow=()=>new Date().toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/New_York"});
function view(d,onDone,t0){
 const stat=$(".stat",d),at=$(".at",d);const ans=$(".ans",d);let n=0,about="",say="",long=false,mode,done=false,paint=0,tl=null,rows=null,at0,snap=false,from=null,sl=null,slEnd=0;t0=t0||Date.now();at0=t0;d.classList.add("run");stat.classList.remove("warn");
 if(d._payload)mode=d._payload.deeper?"deep":d._payload.mode||"";
 // Opened again it starts on the step it last showed here, until the first event is back
 const KEPT="nbaStep";if(!d._payload)try{const k=JSON.parse(sessionStorage.getItem(KEPT)||"null");if(k&&k.rid===d.dataset.rid)({n,about,long,mode}=k),at0=k.at0||t0}catch(e){}
 const keep=()=>{if(d.dataset.rid)try{sessionStorage.setItem(KEPT,JSON.stringify({rid:d.dataset.rid,n,about,long,mode,at0}))}catch(e){}};
 // her tail stands on the step it is on and waits with you until the answer is finished (src/lionlive.ts)
 const drop=()=>{if(tl){tl.drop();tl=null}};
 const list=()=>{stat.innerHTML='<div class="sw"><ol class="steps">'+STEPS.map(()=>'<li><p><i>'+RING+TICK+'</i><span></span></p></li>').join("")+'</ol><div class="ln"><b></b></div></div>';rows=[...stat.querySelectorAll("li")]};
 const show=()=>{if(done)return;
  if(d._t){if(rows)fold()}
  else{if(!rows){tl=null;stat.innerHTML="";$(".qh",d).after(stat);list()}
   rows.forEach((li,i)=>{const c=i<n?"ok":i===n?"now":"",t=i<n?i===0&&about||STEPS[i][1]:i===n&&say||STEPS[i][0],s=$("span",li);if(li.className!==c){li.className=c;i===n?li.setAttribute("aria-current","step"):li.removeAttribute("aria-current")}if(s.textContent!==t)s.textContent=t});
   // the ring fills over the time this step usually takes, and carries on from there on a page that was opened again
   const L=rows[n],sec=STEPSEC[mode==="deep"||long?"deep":"quick"][n]+"s";if(L.style.getPropertyValue("--s")!==sec)L.style.setProperty("--s",sec);if(!L.style.getPropertyValue("--d"))L.style.setProperty("--d",-Math.max(0,Date.now()-at0)+"ms");
   $(".ln",stat).style.transform="translateY("+n*100+"%)";if(!tl)tl=lionTail($(".ln b",stat),60)}
  setKind(d,mode);const s=(Date.now()-t0)/1000,u=mode==="quick"&&!long?${USUAL.quick}:${USUAL.deep},w=mode===undefined?"":s>u*2?"taking longer than usual":"usually "+u+" sec";if(at.textContent!==w)at.textContent=w};
 // the first words: they stand under the question at once, while the finished steps close over them and the writing line slides from its row to under the words
 const slide=(by,ms)=>{if(sl)sl.cancel();sl=null;if(Math.abs(by)<1)return;const now=performance.now();ms=Math.max(ms,slEnd-now);slEnd=now+ms;sl=stat.animate([{transform:"translateY("+by+"px)"},{transform:"none"}],{duration:ms,easing:SOFT})};
 const fold=()=>{const mv=!snap&&!calm(),old=stat.firstChild,{r,y}=from||{r:old.getBoundingClientRect(),y:rows[3].getBoundingClientRect().bottom},L=rows;rows=null;from=null;if(tl)tl.el.remove();stat.innerHTML='<p class="mini">Writing your answer</p>';ans.after(stat);tl=lionTail(stat.firstChild,44);if(!mv)return;
  $(".ln",old).remove();L[3].style.visibility="hidden";gone(old,r,d,130);L.slice(0,3).forEach((li,i)=>li.animate([{transform:"none"},{transform:"translateY("+-59*i+"px)"}],{duration:130,easing:"ease-in",fill:"forwards"}));slide(y-stat.getBoundingClientRect().bottom,380)};
 // draws what has arrived. New words fade in where they stand, and the writing line makes room for them
 const W=[[$(".hl1",d),{n:0,b:[]}],[ans,{n:0,b:[]}]],qh=$(".qh",d),settle=()=>W.forEach(w=>w[1]={n:eachWord(w[0]),b:[]}),flow=()=>{if(snap||calm()){d.paint();return settle()}const o=rows&&stat.firstChild,h0=qh.offsetHeight;if(o)from={r:o.getBoundingClientRect(),y:rows[3].getBoundingClientRect().bottom};const y=!rows&&stat.firstChild?stat.getBoundingClientRect().top:null;d.paint();W.forEach(w=>fadeWords(w[0],w[1]));
  // the block opens downwards over the steps, its first words already there
  if(o&&qh.offsetHeight>h0+30)qh.animate([{clipPath:"inset(0 0 "+(qh.offsetHeight-h0-30)+"px 0)"},{clipPath:"inset(0)"}],{duration:300,easing:SOFT});if(y!==null){const a=sl;if(a)a.cancel();const by=y-stat.getBoundingClientRect().top;sl=null;slide(by,160)}};settle();
 const tick=setInterval(show,1000);show();
 // “What was said.” Name, Dec 1: the words large, who said it small under them. The clock picks the line, so coming back carries on instead of starting over
 const nug=(L)=>{if(!L||!L.length||!d._nug)return;const N=d._nug,was=N.L;N.L=L;if(was)return;const next=()=>{const t=N.L[Math.floor(Math.max(0,Date.now()-t0)/3000)%N.L.length];if(N.t0===t)return;N.t0=t;const m=t.match(/^(“.*”) ([^”]+)$/),p=document.createElement("p"),b=document.createElement("small"),was=N.el.firstChild,put=()=>N.el.replaceChildren(p);p.textContent=m?m[1]:t;b.textContent=m?m[2]:"";if(p.textContent.length>95)p.className="lo";p.append(b);
  if(was&&!calm()){was.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(-8px)"}],{duration:160,fill:"forwards"});setTimeout(put,160)}else put()};next();N.t=setInterval(next,1000)};
 const nugOff=soft=>{if(d._nug){clearInterval(d._nug.t);if(soft&&!calm())for(const e of[d._nug.el,d._nug.lv].map(e=>[e.cloneNode(true),e.getBoundingClientRect()]))gone(e[0],e[1],d,180);d._nug.el.remove();d._nug.lv.remove();d._nug=null}};
 const stop=()=>{done=true;drop();clearInterval(tick);nugOff();d.classList.remove("run")};d._stop=stop;
 if(!d._t){const el=document.createElement("div"),lv=document.createElement("p");el.className="nug";el.setAttribute("aria-live","off");lv.className="lv";lv.textContent="You can leave. Your answer will be waiting.";stat.after(el,lv);d._nug={el,lv,L:null,t:0}}
 const step=e=>{if(e.about)about=e.about;if(e.long)long=true;if(e.n!==undefined){const k=Math.min(3,Math.max(0,e.n));if(k!==n){n=k;at0=Date.now()}}say=e.say||""};
 const v={get done(){return done},say:s=>{say=s;show()},stop,
  err(m){stop();stat.textContent=m;stat.classList.add("warn");at.textContent=""},
  ev(e){if(done)return;
   if(e.t==="snap"){snap=true;if(e.mode!==undefined)mode=e.mode;else if(e.quick!==undefined)mode=e.quick?"quick":"";d._t=e.text||"";if(d._t)nugOff();d._S={};(e.srcs||[]).forEach(s=>d._S[s.n]=s);d._f=e.faces;d._go=e.names;d._v=e.voices;cover(d,e.cover);cht(d,e.chart||"");step(e);if(e.t0&&e.now)t0=Date.now()-(e.now-e.t0);if(e.nuggets&&e.nuggets.length&&!e.text)nug(e.nuggets);
    if(e.run)$(".tag",d).textContent=e.run.model;
    d.paint();settle();show();snap=false;keep();if(e.final)v.ev(e.final)}
   else if(e.t==="start"){d._run=e;$(".tag",d).textContent=e.model}
   else if(e.t==="status"){step(e);show();keep()}
   else if(e.t==="nuggets")nug(e.d);
   else if(e.t==="src")d._S[e.s.n]=e.s;
   else if(e.t==="text"){nugOff(1);const first=!d._t;d._t+=e.d;if(first){flow();show()}else if(!paint)paint=requestAnimationFrame(()=>{paint=0;if(!done)flow()})}
   else if(e.t==="fix"){if(e.d)nugOff(1);d._t=e.d;flow();show()} // the whole answer at once: it takes the place of the wait, as the first words do
   else if(e.t==="chart")cht(d,e.d);
   else if(e.t==="cover")cover(d,e.d,1);
   else if(e.t==="face")(d._f=d._f||{})[e.n]=e.d; // it comes just before the words with his name
   else if(e.t==="names")d._go=e.d;
   else if(e.t==="voices")d._v=e.d; // a point's face comes with the words after it
   else if(e.t==="error"){v.err(e.d);if(e.code==="cap")document.querySelectorAll("[data-deeper]").forEach(b=>b.remove());else if(d._payload)retryBtn(d)}
   else if(e.t==="done"){stop();stat.textContent="";at.textContent=clockNow();const face=$(".mid i",d);if(!face.firstChild)face.className="kept";/* nobody to show: the words stay as wide as they were */d.paint();if(!calm()){d.classList.add("fin");setTimeout(()=>d.classList.remove("fin"),700)}$(".srcw",d).innerHTML=srcList(d._S);d._done=e;
    if(e.qid===e.id&&!d._who)try{localStorage.setItem("nbaLast",JSON.stringify({qid:e.qid,q:d._q,at:Math.floor(Date.now()/1000)}))}catch(x){} // the first row under the empty box
    if(onDone)onDone(e)}}};
 return v}
function retryBtn(d){const b=document.createElement("button");b.className="ghost";b.textContent="Try again";b.onclick=()=>{b.remove();ask(d._payload,d,d._onDone)};$(".acts",d).appendChild(b)}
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
   for(;;){const {value,done}=await rd.read();if(done)break;if(v.done){ctrl.abort();return}arm();fails=0;buf+=dec.decode(value,{stream:true});let i;
    while((i=buf.indexOf("\n\n"))>=0){const ch=buf.slice(0,i);buf=buf.slice(i+2);const ln=ch.split("\n").find(x=>x.startsWith("data:"));if(!ln)continue;
     let e;try{e=JSON.parse(ln.slice(5))}catch{continue}v.ev(e)}}
  }catch(e){}
  clearTimeout(timer);
  if(v.done)return;
  fails++;if(fails>8){v.err("Lost the connection. Look in Past questions in a minute.");return}
  if(fails===1)continue; // coming back from another app: the next try is there before anyone could read "Reconnecting"
  v.say("Reconnecting");await sleep(Math.min(500*fails,4000))}
 }finally{document.removeEventListener("visibilitychange",wake);window.removeEventListener("online",wake)}}
// lets go of the question Ask would open on, unless it has become a newer one's place: two can be on their way at once
const letGo=rid=>{try{const j=JSON.parse(localStorage.getItem("nbaRun")||"null");if(j&&(!rid||j.rid===rid))localStorage.removeItem("nbaRun")}catch(e){}};
function resumeRun(box,after,back){try{const j=JSON.parse(localStorage.getItem("nbaRun")||"null");
 if(!j||Date.now()-j.at>900000){localStorage.removeItem("nbaRun");return}
 const c=card({question:j.q,back});c.dataset.rid=j.rid;box.prepend(c);const v=view(c,ev=>{letGo(j.rid);if(after)after(c,ev)});
 attach(j.rid,v).finally(()=>{if(v.done)letGo(j.rid)})}catch(e){}}
${ASK_MOTION_JS}${TAIL_JS}${PERSON_JS}async function ask(payload,d,onDone){
 d._payload=payload;d._onDone=onDone;d._t="";d._S={};d._f=d._v=null;$(".acts",d).innerHTML="";cht(d,"");
 const rid=crypto.randomUUID();payload=Object.assign({},payload,{rid});
 const v=view(d,onDone);
 let res;try{res=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)})}catch(e){v.err("Couldn't reach the site. Check your signal.");retryBtn(d);return}
 if(res.status===401){location.href="/";return}
 if(!res.ok){let j={};try{j=await res.json()}catch(e){}
  if(j.check&&!payload.checked){v.say("Checking that you're a person");v.stop();if(await person(j.check,d))return ask(Object.assign({},d._payload,{checked:1}),d,onDone)}
  return v.err(j.error||"Something went wrong.")}
 if((res.headers.get("content-type")||"").includes("json")){ // Durable Object transport
  // Ask opens on nbaRun; a reply makes no sense there without its conversation. Either is in the bar on every other page (src/askwait.ts)
  d.dataset.rid=rid;app.wait(rid,payload.qid,payload.question||d._q);
  if(!d._off&&!payload.qid)try{localStorage.setItem("nbaRun",JSON.stringify({rid,q:payload.question||d._q,at:Date.now()}))}catch(e){}
  await attach(rid,v);if(v.done&&!d._done)letGo(rid);return}
 // old single-stream transport (chat_transport not "do"): same events, plus fetching the saved answer if the stream drops
 if(!res.body)return v.err("Something went wrong.");
 let id=0,rec=null;
 const recover=()=>{if(v.done||!id||rec)return rec;v.say("Reconnecting");
  rec=(async()=>{for(let n=0;n<90&&!v.done;n++){
   try{const r=await fetch("/api/chat/run/"+id,{cache:"no-store"});if(r.status===401){location.href="/";return}
    if(r.ok){const j=await r.json();
     if(j.status==="done"){d._t=j.answer;d._S={};j.sources.forEach(s=>d._S[s.n]=s);if(j.chart)cht(d,j.chart);cover(d,j.top);v.ev({t:"done",id,qid:payload.qid||id,recovered:true});return}
     if(j.status==="error"){v.err(j.error||"Couldn't answer that just now.");return}
     v.say("Still working")}}catch(e){}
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
 b.onclick=()=>{b.remove();const c=card({question:d._q,label:"Go deeper",mode:"deep"});box.insertBefore(c,$(".reply",box));ask({question:d._q,deeper:true,qid},c)};
 $(".acts",d).appendChild(b)}
// Replies: a question and everything after it sit in one .conv (one box on the page), with one reply field at its end.
// Enter starts a new line in both question boxes: only the button sends.
function convOf(c){let g=c.parentNode;if(!g.classList.contains("conv")){g=document.createElement("div");g.className="conv";c.replaceWith(g);g.appendChild(c)}return g}
function replyBox(conv,qid,done){let f=$(".reply",conv);if(!f){f=document.createElement("form");f.className="askbox reply";
  f.innerHTML='<textarea rows="1" maxlength="500" aria-label="Reply to this answer" placeholder="Ask a follow-up"></textarea><button aria-label="Send">'+${JSON.stringify(SEND)}+'</button>';
  const t=$("textarea",f),b=$("button",f);
  t.addEventListener("input",()=>{t.style.height="auto";t.style.height=Math.min(t.scrollHeight,160)+"px"});
  f.onsubmit=e=>{e.preventDefault();const text=t.value.replace(/\s+/g," ").trim();if(b.disabled||text.length<3)return;b.disabled=true;t.value="";t.style.height="auto";t.blur();dockBox(f,1);
   const c=card({question:text,kind:"Follow-up"});conv.insertBefore(c,f);c.scrollIntoView({behavior:"smooth",block:"start"});
   ask({question:text,qid},c,ev=>{if(done)done(c,ev)}).finally(()=>{b.disabled=false;if(!c._done&&!t.value)t.value=text})}}
 conv.appendChild(f)}
// While you read, the follow-up box is out of the way; scrolling up brings it back over the tabs, wherever you are, and at the end it stands under the answer (his pick "18. Back on scroll up", Dec 30 2026).
// Its place at the end is kept while it is up here, so nothing moves. Never while something is typed in it or an answer is being written
let boxY=0,boxUp=0,boxT=0;const dockBox=(f,now)=>{clearTimeout(boxT);if(!f.classList.contains("fl"))return;const end=()=>{f.classList.remove("fl","off");f.parentNode.style.paddingBottom=""};if(now||calm())return end();f.classList.add("off");boxT=setTimeout(end,240)};
when(window,"scroll",()=>{const y=scrollY,by=y-boxY,f=$(".conv>.reply");boxY=y;if(!f||f.contains(document.activeElement))return;const up=f.classList.contains("fl"),g=f.parentNode,home=g.getBoundingClientRect().bottom<innerHeight+110;
 if(home){boxUp=0;return dockBox(f,1)}if(by>0||y<120||$(".run",g)){boxUp=0;if(by>2||y<120)dockBox(f)}else{boxUp-=by;if(boxUp>50&&(!up||f.classList.contains("off"))&&!document.querySelector("#wait:not([hidden])")){clearTimeout(boxT);g.style.paddingBottom=f.offsetHeight+22+"px";f.classList.add("fl");f.classList.remove("off")}}},{passive:true});
`;

/** For the tests: the page's own renderer, as a browser gets it. */
export const ANSWER_JS = JS;
export function askPage(user: { id: string; name: string; team: string }, budget: { deeper_ok: boolean; haiku_ok: boolean; follow?: boolean; /** why asking is closed, in words */ closed?: string }, modes = false, start: AskStart | null = null, past: { qid: number; question: string; user_id?: string; status?: string; at?: number }[] = [], /** finished answers, for a friend with no account */ done: FriendRow[] = []) {
  const fr = enough(done); if (fr) modes = false;
  const script = JS + "const MODES=" + (modes ? "true" : "false") + ",AS=" + JSON.stringify({ names: start?.names ?? [], ex: start?.ex ?? PLAIN, every: EVERYONE }).replace(/</g, "\\u003c") + ";" + String.raw`
const form=$("#f"),box=$("#out"),q=$("#q"),btn=$("#go"),fresh=$("#new"),main=$("main"),BACK=${JSON.stringify(back("/ask", "Ask something else"))};
// one thing at a time: the question box steps aside for its answer, and comes back if there is none
const busy=on=>{fresh.hidden=on};
let mode="quick";try{mode=localStorage.getItem("nbaMode")==="deep"?"deep":"quick"}catch(e){}
const mb=[...document.querySelectorAll("#modes button")];if(!mb.some(b=>b.dataset.m===mode))mode="quick";const showMode=()=>mb.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.m===mode)));mb.forEach(b=>b.onclick=()=>{mode=b.dataset.m;try{localStorage.setItem("nbaMode",mode)}catch(e){}showMode()});showMode();
const deeperOk=${budget.deeper_ok},replies=${!!budget.follow && budget.haiku_ok};
const after=(c,ev)=>{if(c._off)return;shareBtn(c,ev.id);const g=replies?convOf(c):box;deeperBtn(c,replies?ev.id:ev.qid,g,deeperOk&&!ev.deep);if(replies)replyBox(g,ev.qid,after)};
form.onsubmit=e=>{e.preventDefault();const text=q.value.replace(/\s+/g," ").trim();if(text.length<3||btn.disabled)return;
 // no account yet: the question is kept on the phone and the card asks for one (src/signin.ts)
 if(typeof signIn!=="undefined"){try{localStorage.setItem("nbaAsk",JSON.stringify({q:text,mode,at:Date.now()}))}catch(e){}q.blur();return signIn("ask")}btn.disabled=true;endBye();land();const from=stood();q.blur();const tall=form.offsetHeight;busy(true);scrollTo(0,0);
 const c=card({question:text,back:BACK});box.replaceChildren(c);
 // the gray box closes up around the question, which stays where it was typed
 if(!still){const h=$(".qh",c);const low=h.offsetHeight;/* what is under it already stands where it will stay */h.animate([{height:tall+"px",marginBottom:low-tall+"px"},{height:low+"px",marginBottom:"0px"}],{duration:450,easing:"cubic-bezier(.32,.72,0,1)"})}
 ask(MODES?{question:text,mode}:{question:text},c,ev=>after(c,ev)).finally(()=>{btn.disabled=false});q.value=sel="";pk=null;from?sent(c,from):paint()};
${ASK_JS}${ASK_PAGE_MOTION_JS}
// The question asked last is the first row under the box: from this phone when that is newer than what the server knew. Not while the bar over the tabs leads to one (src/askwait.ts)
const lastQ=()=>{const a=$("#last");let l=null,w=null;try{l=JSON.parse(localStorage.getItem("nbaLast")||"null");w=JSON.parse(localStorage.getItem("nbaWait")||"null")}catch(e){}
 if(l&&l.qid&&l.at>+a.dataset.at){a.dataset.at=l.at;a.href="/q/"+l.qid;$("b",a).textContent=l.q}a.hidden=!+a.dataset.at||!!(w&&w.length);
 const p=$("#past");if(p){const L=[...p.querySelectorAll("a")];L.forEach(x=>{x.hidden=!a.hidden&&x.href===a.href});p.hidden=L.every(x=>x.hidden)}};
// Ask always opens on the empty box (his pick, Dec 30 2026), at once: from another tab, from a tap on Ask while a question shows, and from the arrow. One still being answered goes on by itself, in the bar. A question that failed is back in the box
const clear=soft=>{if(!fresh.hidden)return false;endBye();const was=soft?asked($(".card",box)):null,c=$(".card",box),bad=c&&!c._done&&c.querySelector(".stat.warn")?c._q:"";app.turn();/* an answer that was read here is done with, one still being written isn't */for(const x of box.querySelectorAll(".card")){x._off=1;if(x._stop&&!x._done)x._stop()}letGo();box.replaceChildren();busy(false);btn.disabled=false;q.value=bad;paint();app.turn();lastQ();scrollTo(0,0);if(was)stepDown(was);return true};
main.addEventListener("opened",()=>{if(!clear())lastQ()});main.addEventListener("again",e=>{if(clear(1))e.preventDefault()});box.addEventListener("click",e=>{if(e.target.closest(".back")){e.preventDefault();clear(1)}});
const fromHash=()=>{const h=location.hash;if(!h.startsWith("#ask"))return;history.replaceState(history.state,"","/ask");clear();if(h.startsWith("#ask="))try{q.value=decodeURIComponent(h.slice(5)).slice(0,500)}catch(e){}busy(false);paint();q.focus()};fromHash();when(window,"hashchange",fromHash);
// a reload, or the phone dropping the page, comes back to the question that was showing
if(document.readyState==="loading")resumeRun(box,after,BACK);if(box.children.length&&!q.value)busy(true);lastQ();
// back with an account: the question that asked for it is answered at once, or only filled in when that was a while ago (someone who had to be let in first)
if(typeof signIn==="undefined"&&!q.value&&!box.children.length)try{const h=JSON.parse(localStorage.getItem("nbaAsk")||"null");localStorage.removeItem("nbaAsk");if(h&&h.q){q.value=String(h.q).slice(0,500);const m=mb.find(b=>b.dataset.m===h.mode);if(m)m.click();paint();if(Date.now()-h.at<9e5)form.requestSubmit()}}catch(e){}`;
  const shut = !!budget.closed || !budget.haiku_ok;
  return page("Ask", `${nav("ask")}<div id="out"></div><div id="new"${fr ? ` class="fr"` : ""}>
<form id="f">${topLine(`<label for="q">Ask anything</label>`)}<div class="tx"><div id="gh" aria-hidden="true"></div><textarea id="q" maxlength="500" autocomplete="off"></textarea></div><div id="fin"></div>
<div class="ctl">${modes ? `<div id="modes" class="sg" role="group" aria-label="How deep"><button type="button" data-m="quick" aria-pressed="true"><span>Quick<small>, ${USUAL.quick} sec</small></span></button><button type="button" data-m="deep" aria-pressed="false"><span>Deep<small>, ${USUAL.deep} sec</small></span></button></div>` : ""}<button id="go" aria-label="Ask"${shut ? " disabled" : ""}>${SEND}</button></div></form>${lastRow(past.find((p) => (p.user_id ?? user.id) === user.id && (p.status ?? "ok") === "ok"))}
${shut ? `<p class="warn">${esc(budget.closed || "The budget for questions is used up for now.")}</p>` : fr ? "" : askTaps(start)}${fr ? friendList(done) : ""}${pastList(past)}
<p class="sub">Answers come from NBA podcasts, newsletters and stats.</p><p class="me"><a class="er" href="/history">Past questions</a></p></div>`, { script, css: ASK_CSS + CHART_CSS + (fr ? FRIEND_CSS : "") });
}
/** What is inside an answer, on every page that shows one. */
const ANSWER_CSS = `${TINT_CSS}.ans .cht{margin:22px 0 6px}.ans .cht[hidden]{display:none}.ans h3{font-size:22px;line-height:1.25;letter-spacing:-.02em;margin:30px 0 8px}
.ans .mns{list-style:none;padding:0;margin:6px 0 0}.ans .mn{margin:0;padding:18px 0;border-top:1px solid var(--line)}.mns .mn:first-child{border-top:0}.mn .r{display:flex;align-items:center;gap:12px}.mn em{font-style:normal;font-size:28px;font-weight:800;min-width:20px;letter-spacing:-.04em}.mn .r>:is(svg,i){flex:none;width:56px;height:56px;border-radius:50%}.mn .r>i{background:var(--pale)}.mn .r b{font-size:22px;line-height:1.2;letter-spacing:-.02em}.mn p{margin:10px 0 0;font-size:16px;line-height:1.5;color:var(--body)}
.ans ul{list-style:none;padding:0;margin:0 0 12px}.ans :is(.ld,.rs)>ul>li{position:relative;margin:0;padding-left:20px}.ans :is(.ld,.rs)>ul>li+li{margin-top:18px}.ans :is(.ld,.rs)>ul>li:before{content:"";position:absolute;left:0;top:.5em;width:9px;height:9px;border-radius:50%;background:var(--top,#98a1af)}.ans.vc :is(.ld,.rs)>ul>li{padding-left:46px}.ans.vc :is(.ld,.rs)>ul>li:before{left:13px}.ans li.vp:before{display:none}.ans li.vp>.pl{position:absolute;left:0;top:2px}.ans li>strong{display:block;line-height:1.35;letter-spacing:-.01em}.ans li strong strong{display:inline}.ans li>p{margin:3px 0 0;font-size:16px;line-height:1.5;color:var(--body)}
.rkd{border-radius:5px;padding:1px 5px;margin:0 -1px;font-weight:600;color:var(--fg);white-space:nowrap}.rkd.tn2{padding:0;margin:0;font:inherit;color:inherit}`;
const ASKBOX_CSS = `${ANSWER_CSS}${TAIL_CSS}${ASK_MOTION_CSS}${TOP_CSS}.ans .hl1{font-size:22px;font-weight:700;line-height:1.25;letter-spacing:-.02em;color:var(--fg);margin:0 0 10px}.run .stat{color:inherit}.run .ltw span{right:12px}.steps{margin:0;padding:0;list-style:none}.steps p{display:flex;align-items:center;gap:12px;height:58px;margin:0;border-bottom:1px solid var(--line);font-size:16px;line-height:1.25;color:#6d7686}.steps i{flex:none;width:22px;height:22px;border-radius:50%;border:2px solid #cdd3dc;display:grid;place-items:center}.steps i svg{display:block}.steps p span{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.steps .ok p{color:var(--fg)}.steps .ok i{background:var(--fg);border-color:var(--fg)}.steps .now p{color:var(--fg);font-size:18px;font-weight:700;padding-right:64px}@media(max-width:350px){.steps .now p{font-size:16px;padding-right:44px}}
.mini{display:flex;align-items:center;height:44px;margin:0;border-bottom:1px solid var(--fg);color:var(--mut)}.nug{margin-top:18px;min-height:142px}.nug p{margin:0;color:var(--fg);font-size:22px;font-weight:600;line-height:1.28;letter-spacing:-.02em;text-wrap:balance;animation:up .32s cubic-bezier(.32,.72,0,1)}.nug .lo{font-size:18px}.nug small{display:block;margin-top:8px;font-size:16px;font-weight:400;letter-spacing:0;color:var(--mut)}@media(max-width:350px){.nug p{font-size:18px}}.lv{margin:auto 0 0;padding:12px 0 0;font-size:14px;color:var(--mut)}
.card:first-child.run{display:flex;flex-direction:column;min-height:calc(100svh - var(--dock) - 40px - env(safe-area-inset-top) - env(safe-area-inset-bottom))}.run .ans:has(>.ld:not(:empty),>.rs:not(:empty)){min-height:76px}
.reply{display:flex;align-items:flex-end;gap:6px;margin-top:22px;background:var(--pale);border-radius:26px;padding:4px}.reply textarea{border:0;background:none;min-height:44px;resize:none;padding:10px 8px 10px 16px;overflow-y:auto}.reply textarea:focus{outline:0}.reply:has(textarea:placeholder-shown) button{background:#c3cad5}details.srcs .wb{margin:4px 0}.reply:focus-within{box-shadow:0 0 0 2px var(--fg)}.reply button{flex:none;width:44px;height:44px;min-height:44px;padding:0;border-radius:50%;display:grid;place-items:center}
.reply.fl{position:fixed;z-index:4;left:12px;right:12px;bottom:calc(var(--dock) + 10px + env(safe-area-inset-bottom));max-width:612px;margin:auto;background:#fff;box-shadow:0 0 0 1px var(--line),0 6px 22px rgba(12,18,32,.16);animation:fl .28s cubic-bezier(.32,.72,0,1);transition:transform .24s cubic-bezier(.32,.72,0,1),opacity .2s}.reply.fl:focus-within{box-shadow:0 0 0 2px var(--fg)}.reply.fl.off{transform:translateY(80px);opacity:0}@keyframes fl{from{transform:translateY(80px);opacity:0}}@media(prefers-reduced-motion:reduce){.reply.fl{animation:none;transition:none}}
.conv .card,#out .card{margin:0}.conv .card~.card{margin-top:34px;padding-top:24px;border-top:1px solid var(--line)}.conv .card~.card .q{font-size:22px}.acts .shr{margin-right:-14px}`;
const ASK_CSS = `[hidden]{display:none!important}
${ASKED_CSS}${ASKBOX_CSS}${TYPE_CSS}`;

/** Snippets are cut from the markdown answer: drop the markup so "**" and "- " never show. */
export const plain = (md: string) => md.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`#>]+/g, "").replace(/(^|\s)[-•]\s+/g, "$1").replace(/\s+/g, " ").trim();
/** The start of an answer, for a list: no list numbers, and never half a word. */
export const taste = (md: string): string => { const s = plain(md.replace(/^\s*\d+[.)](?:\s+|$)/gm, "")); if (s.length <= 100 && /[.!?]["”)]?$/.test(s)) return s; const cut = s.slice(0, 100), end = cut.search(/[.!?]["”)]?(?= [^.!?]*$)/); return end > 40 ? cut.slice(0, end + 1) : `${cut.replace(/[\s,;:]*\S*$/, "")}…`; };
export function historyPage(rows: { qid: number; user_id: string; question: string; at: number; model: string; snip: string | null; status: string }[], q: string, next: number | null, sub = "Everything either of you has asked.") {
  return page("Past questions", `${nav("ask")}${back("/ask", "Ask")}<h1>Past questions</h1><p class="sub">${sub}</p>
<form id="hs" method="get" action="/history">${findBox("hq", "Search questions", "Search your questions", ` name="q" value="${esc(q)}"`)}</form>
<div class="hist">${rows.length ? rows.map((r) => `<a href="/q/${r.qid}"><div class="t">${esc(r.question)}</div>${r.snip ? `<div class="snip">${esc(taste(r.snip))}</div>` : ""}<div class="meta">${isVisitor(r.user_id) ? "" : `<span class="tag">${esc(whoName(r.user_id))}</span>· `}${when(r.at)}${r.status === "error" ? " · failed" : r.status === "running" ? " · being answered now" : ""}</div></a>`).join("") : `<p class="sub">${q ? `Nothing matches “${esc(q)}”.` : `No questions yet. <a href="/ask">Ask the first one.</a>`}</p>`}</div>
${next ? `<p><a class="btn ghost" href="/history?${q ? `q=${encodeURIComponent(q)}&` : ""}before=${next}">Older</a></p>` : ""}`, { css: `${FIND_BOX_CSS}#hs{margin:14px 0 4px}`, script: `{${FIND_JS}const f=document.getElementById("hs"),q=f.elements.q,was=q.value;let shown=was;box(q,()=>{if(!q.value&&shown){shown="";f.requestSubmit()}})}` });
}

export function runJson(r: RunRow) {
  return { status: r.status === "ok" ? "done" : r.status, answer: r.answer ?? "", sources: sourcesOf(r), chart: chartOf(r.chart), top: r.top, error: r.status === "error" ? friendlyError(r.error) : "" };
}

export function questionPage(runs: RunRow[], budget: { deeper_ok: boolean; haiku_ok?: boolean; follow?: boolean }, who = "") {
  const first = runs[0];
  const data = runs.map((r) => ({ id: r.id, question: r.question, model: modelName(r.model), deeper: !!r.deeper, mode: r.deeper ? "deep" : r.mode || (r.deep && r.status === "ok" ? "deep" : ""), who: whoName(r.user_id) === who || isVisitor(r.user_id) ? "" : whoName(r.user_id), when: clockOf(r.at), answer: r.answer ?? "", sources: sourcesOf(r), chart: chartOf(r.chart), top: r.top, error: r.status === "error" ? friendlyError(r.error) : r.status === "running" && !r.rid ? "Still running or interrupted." : "", running: r.status === "running" && !!r.rid, done: r.status === "ok", rid: r.rid ?? "", ago: Math.max(0, Math.round(Date.now() / 1000) - r.at) }));
  const script = JS + `
const RUNS=${JSON.stringify(data).replace(/</g, "\\u003c")},box=$("#runs");
RUNS.forEach((r,i)=>{if(i){if(r.deeper)r.label="Go deeper";else r.kind="Follow-up"}else r.back=${JSON.stringify(back("/history", "Back").replace("<a ", "<a data-any "))};const c=card(r);if(r.rid)c.dataset.rid=r.rid;box.appendChild(c)});
if(location.hash){const c=box.children[RUNS.findIndex(r=>"#r"+r.id===location.hash)];if(c)c.scrollIntoView()} // the bar led to a follow-up (src/askwait.ts)
const after=(c,ev)=>{shareBtn(c,ev.id);deeperBtn(c,ev.id,box,${budget.deeper_ok}&&!ev.deep);reply()},reply=()=>{if(${!!budget.follow && !!budget.haiku_ok}&&!box.querySelector(".run"))replyBox(box,${first.qid},after)};
RUNS.forEach((r,i)=>{const c=box.children[i];if(r.done)shareBtn(c,r.id);if(r.running)attach(r.rid,view(c,ev=>after(c,ev),Date.now()-r.ago*1000))});
const haiku=box.firstChild;if(haiku&&RUNS[0].done&&!RUNS.some(r=>r.deeper))deeperBtn(haiku,${first.qid},box,${budget.deeper_ok && !first.deep});
reply()`;
  return page(first.question, `${nav("ask")}<div id="runs" class="conv"></div>`, { script, css: ASKED_CSS + CHART_CSS + ASKBOX_CSS });
}

/** A shared answer's top: the question, the short answer and the player on his team's color, with what the experts said, or the chart, on a white card. */
const SHARED_CSS = `.hero{margin:calc(-16px - env(safe-area-inset-top)) -18px 0;padding:calc(12px + env(safe-area-inset-top)) 18px 16px}.lg{display:inline-flex;align-items:center;gap:9px;min-height:44px;font-weight:700;font-size:16px;letter-spacing:-.02em;text-decoration:none;color:inherit}.lg img{display:block;border-radius:8px}
.hero h1{font-size:36px;line-height:1.05;letter-spacing:-.04em;margin:10px 0 8px;text-wrap:balance;overflow-wrap:break-word}.hero h1.lo{font-size:28px;line-height:1.1}.mid{display:flex;gap:4px;justify-content:space-between;align-items:flex-end}.sa{flex:1;min-width:0;align-self:flex-start;font-size:22px;line-height:1.25;font-weight:600;letter-spacing:-.02em;margin:0;text-wrap:balance}.mid i{flex:none;line-height:0;margin:0 14px 0 auto}.mid:last-child{margin-bottom:-16px}.mid .sa:last-child{padding-bottom:22px}
.wc{position:relative;margin-top:-10px;padding:12px 14px;border-radius:18px;background:#fff;color:var(--fg)}h1+.wc{margin-top:16px}.wc .ch{margin:4px 0}.ws{margin:0;padding:7px 0}.ws b{display:block;font-size:18px;line-height:1.25;letter-spacing:-.01em}.ws span{display:block;margin-top:2px;font-size:14px;color:var(--mut)}.wv{display:flex;align-items:center;gap:12px}.wn{margin:7px 0 2px;font-size:14px;color:var(--mut)}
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
  const chart = chartOf(r.chart), him = standing(card.pid, c.jersey, 170), faces = voiceFaces(card.takes.map((t) => t.name), 44), says = card.takes.map((t, i) => { const p = `<p class="ws"><b>${typo(t.says)}</b><span>${esc([t.name, showOf(t.name)].filter(Boolean).join(", "))}</span></p>`; return faces[i] ? `<div class="wv">${faces[i]}${p}</div>` : p; }).join("");
  const top = `<section class="hero" style="background:${c.back};color:${c.ink}"><a class="lg" href="/"><img src="${iconPath(180)}" width="32" height="32" alt="">${NAME}</a><h1${q.length > 60 ? ' class="lo"' : ""}>${typo(q)}</h1>${card.a || him ? `<div class="mid">${card.a ? `<p class="sa">${typo(card.a)}</p>` : ""}${him ? `<i>${him}</i>` : ""}</div>` : ""}${says || chart ? `<div class="wc">${says ? says + (card.note ? `<p class="wn">${typo(card.note)}</p>` : "") : chart}</div>` : ""}</section>`;
  const script = JS + `$("#one .rs").innerHTML=md(${JSON.stringify(text).replace(/</g, "\\u003c")},{},${JSON.stringify(r.top?.faces ?? null).replace(/</g, "\\u003c").replace(open ? /$^/ : / data-man=\\"[^"]*\\"/g, "")});${open ? `tapNames($("#one .rs"),${JSON.stringify(r.top?.go ?? {}).replace(/</g, "\\u003c")});` : ""}touchCharts($("main"));`;
  const res = page(q, `${open ? nav("ask") : ""}${top}<div id="one"${card.team ? ` style="--top:${c.back}"` : ""}><div class="ans"><div class="rs"></div></div>${says ? chart : ""}</div><p class="sub fr">Answered ${day}${shows.length ? `, from ${esc(shows.slice(0, 6).join(", ").replace(/'/g, "’"))} and season stats` : ""}.</p>${open ? `<a class="askb" href="/ask"><span>Ask your own question</span><b>${SEND}</b></a>` : ""}`, { script, css: CHART_CSS + ANSWER_CSS + SHARED_CSS + topColor(c.back),
    link: card.a || firstWords(text) || q, about: q, pic: at && { src: `${at.origin}${at.pathname}.png?v=${picVersion(card)}`, alt: q }, head: `<meta name="robots" content="noindex">` });
  res.headers.set("x-robots-tag", "noindex, nofollow"); res.headers.set("referrer-policy", "no-referrer");
  return res;
}

