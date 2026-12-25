import { BRIEF_HOME_CSS } from "./brief";
import { USERS } from "./auth";
import { cleanSrc, friendlyError, type RunRow } from "./chat";
import { esc, nav, page } from "./ui";
import { LIVE_CSS, POLL } from "./live";
import { chartSvg, CHART_CSS } from "./answerchart";

/** The chart is saved as numbers with the run, and drawn again here. */
const chartOf = (j?: string | null): string => { try { return j ? chartSvg(JSON.parse(j)) : ""; } catch { return ""; } };

const whoName = (id: string) => USERS.find((u) => u.id === id)?.name ?? id;
const when = (t: number) => new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
const modelName = (m: string) => (m.includes("sonnet") ? "Sonnet" : "Haiku");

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
 t=t.replace(/⟦[\d,]+⟧/g,"").replace(/[ \t]+([.,;:!?])/g,"$1").replace(/[ \t]{2,}/g," ");
 const inl=x=>x.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/(^|[^*])\*(?!\s)(.+?)\*/g,"$1<em>$2</em>");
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
function srcList(S){const a=Object.values(S).sort((x,y)=>x.n-y.n);if(!a.length)return"";
 return '<details class="srcs"><summary>Sources ('+a.length+')</summary><ul>'+a.map(s=>'<li><b>'+E(s.speaker||"Unknown")+'</b> · '+E(s.show||"")+' · '+E(short(s.date))+(s.episode?' · '+E(s.episode):'')+(s.quote?'<blockquote>“'+E(s.quote)+'”</blockquote>':'')+(s.link?'<a class="open" target="_blank" rel="noopener" href="'+E(s.link)+'">Listen'+(clock(s.link)?' at '+clock(s.link):'')+'</a>':'')+'</li>').join("")+'</ul></details>'}
function card(r){const d=document.createElement("div");d.className="card";
 d.innerHTML='<div class="who"><span class="tag"></span><span class="by"></span><span class="at"></span></div><div class="q"></div><div class="stat"></div><div class="ans"></div><div class="cht"></div><div class="srcw"></div><div class="acts"></div>';
 $(".q",d).textContent=r.question||"";$(".tag",d).textContent=r.model||"";if(r.model==="Sonnet")$(".tag",d).classList.add("d2");
 $(".by",d).textContent=r.who||"";$(".at",d).textContent=r.when||"";d._S={};d._t=r.answer||"";
 d._sources=function(l){(l||[]).forEach(s=>d._S[s.n]=s)};d._sources(r.sources);
 d.paint=()=>{$(".ans",d).innerHTML=md(d._t,d._S)};d.paint();if(r.sources&&r.sources.length)$(".srcw",d).innerHTML=srcList(d._S);
 if(r.chart)$(".cht",d).innerHTML=r.chart;if(r.error)$(".stat",d).textContent=r.error;
 return d}
async function ask(payload,d,onDone){
 const stat=$(".stat",d);d._t="";d._S={};$(".acts",d).innerHTML="";$(".cht",d).innerHTML="";
 let step="Thinking",t0=Date.now(),id=0,finished=false,tick=0;
 const show=()=>{if(finished)return;const s=Math.round((Date.now()-t0)/1000);stat.textContent=step+" · "+s+"s"+(s<45?" (usually 30–60s)":s<100?" (a deep one — still going)":"")};
 const stop=()=>{finished=true;clearInterval(tick)};
 tick=setInterval(show,1000);show();
 const finish=ev=>{if(finished)return;stop();stat.textContent="";d.paint();$(".srcw",d).innerHTML=srcList(d._S);d._done=ev;if(onDone)onDone(ev)};
 // The stream can die on a locked or backgrounded phone while the server finishes anyway: fetch the saved answer by itself.
 let rec=null;
 const recover=()=>{if(finished||!id||rec)return rec;step="Reconnecting";
  rec=(async()=>{for(let n=0;n<90&&!finished;n++){
    try{const r=await fetch("/api/chat/run/"+id,{cache:"no-store"});if(r.status===401){location.href="/";return}
     if(r.ok){const j=await r.json();
      if(j.status==="done"){d._t=j.answer;d._S={};j.sources.forEach(s=>d._S[s.n]=s);if(j.chart)$(".cht",d).innerHTML=j.chart;finish({id,qid:payload.qid||id,recovered:true});return}
      if(j.status==="error"){stop();stat.textContent=j.error||"Couldn't answer that just now.";stat.classList.add("warn");return}
      step="Still working"}}catch(e){}
    await new Promise(r=>setTimeout(r,2000))}
   if(!finished){stop();stat.innerHTML='Taking longer than usual. <a href="/q/'+id+'">Check this question</a> in a minute.'}})().finally(()=>{rec=null});return rec};
 const vis=()=>{if(document.visibilityState==="visible"&&!finished&&id)recover()};
 document.addEventListener("visibilitychange",vis);window.addEventListener("online",vis);
 try{
 let res;try{res=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)})}catch(e){stop();stat.textContent="Network error.";return}
 if(res.status===401){location.href="/";return}
 if(!res.ok||!res.body){stop();stat.textContent="Something went wrong.";return}
 const rd=res.body.getReader(),dec=new TextDecoder();let buf="",paint=0,pend=null;
 const flush=()=>{paint=0;d.paint()};
 try{for(;;){
  // a silent stream for 20s is treated as dropped (the server sends a status line every few seconds)
  if(finished)break;pend=pend||rd.read();
  const got=await Promise.race([pend,new Promise(r=>setTimeout(()=>r("stall"),25000))]);
  if(got==="stall"){if(id)recover();continue}
  pend=null;if(finished)break;
  const {value,done}=got;if(done)break;buf+=dec.decode(value,{stream:true});let i;
  while((i=buf.indexOf("\n\n"))>=0){const ch=buf.slice(0,i);buf=buf.slice(i+2);const ln=ch.split("\n").find(x=>x.startsWith("data:"));if(!ln)continue;
   let ev;try{ev=JSON.parse(ln.slice(5))}catch{continue}
   if(ev.t==="start"){id=ev.id;d._run=ev;$(".tag",d).textContent=ev.model;$(".by",d).textContent=ev.who;if(ev.model==="Sonnet")$(".tag",d).classList.add("d2")}
   else if(ev.t==="status"){step=ev.d}
   else if(ev.t==="src"){d._S[ev.s.n]=ev.s}
   else if(ev.t==="text"){d._t+=ev.d;step="Writing";if(!paint)paint=requestAnimationFrame(flush)}
   else if(ev.t==="fix"){d._t=ev.d;d.paint()}
   else if(ev.t==="chart")$(".cht",d).innerHTML=ev.d;
   else if(ev.t==="error"){stop();stat.textContent=ev.d;stat.classList.add("warn");if(ev.code==="cap")document.querySelectorAll("[data-deeper]").forEach(b=>b.remove())}
   else if(ev.t==="done")finish(ev)}}
 }catch(e){}
 if(!finished&&id){await recover()}
 else if(!finished){stop();stat.textContent="Connection lost. Ask again."}
 }finally{document.removeEventListener("visibilitychange",vis);window.removeEventListener("online",vis);if(!finished)stop();d.paint()}}
function deeperBtn(d,qid,box,ok){if(!ok)return;const b=document.createElement("button");b.className="ghost";b.textContent="Go deeper";b.setAttribute("data-deeper","1");
 b.onclick=()=>{b.remove();const c=card({question:d.querySelector(".q").textContent,model:"Sonnet"});box.appendChild(c);ask({question:d.querySelector(".q").textContent,deeper:true,qid},c)};
 $(".acts",d).appendChild(b)}
`;

export function askPage(user: { id: string; name: string; team: string }, _recent: { qid: number; question: string; user_id: string; at: number }[], budget: { sonnet_ok: boolean; haiku_ok: boolean }, _teams: string[], board = "", brief = "") {
  const script = JS + String.raw`
const form=$("#f"),box=$("#out"),q=$("#q"),btn=$("#go");const deeperOk=${budget.sonnet_ok};
form.onsubmit=e=>{e.preventDefault();const text=q.value.trim();if(text.length<3)return;btn.disabled=true;
 const c=card({question:text,model:"Haiku",who:${JSON.stringify(user.name)}});box.prepend(c);
 ask({question:text},c,ev=>{deeperBtn(c,ev.qid,box,deeperOk);const a=document.createElement("a");a.className="btn ghost";a.href="/q/"+ev.qid;a.textContent="Open";$(".acts",c).appendChild(a)}).finally(()=>{btn.disabled=false;q.value="";q.focus()})};
q.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();form.requestSubmit()}});` + (board ? POLL : "");
  return page("Ask", `${nav("ask")}<div class="hero"><h1>Ask the library</h1>
<form id="f" class="askbox"><textarea id="q" rows="1" placeholder="What are people saying about…" autofocus></textarea>${budget.haiku_ok ? `<button id="go">Ask</button>` : `<span class="warn">Budget used up this month.</span>`}</form>
<p class="sub">Answers come only from the shows you follow. <a href="/history">Past questions</a></p></div>
<div id="out"></div>
${brief}
${board ? `<section class="tonight"><div id="live" data-src="/api/live/board">${board}</div></section>` : ""}`, { script, css: LIVE_CSS + HOME_CSS + CHART_CSS + BRIEF_HOME_CSS });
}
const HOME_CSS = `.hero{text-align:center;padding:40px 0 18px}.hero h1{font-size:30px;margin-bottom:18px}.hero .sub{margin-top:10px}
.askbox{display:flex;align-items:flex-end;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:8px 8px 8px 6px;box-shadow:0 1px 3px #0000000d;text-align:left}
.askbox textarea{border:0;background:transparent;min-height:44px;resize:none;padding:10px;font-size:16px}.askbox textarea:focus{outline:none}.askbox:focus-within{border-color:var(--acc)}
.askbox button{flex:none;border-radius:12px}.tonight{margin-top:34px}#out .card:first-child{margin-top:8px}`;

/** Snippets are cut from the markdown answer: drop the markup so "**" and "- " never show. */
export const plain = (md: string) => md.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`#>]+/g, "").replace(/(^|\s)[-•]\s+/g, "$1").replace(/\s+/g, " ").trim();
export function historyPage(rows: { qid: number; user_id: string; question: string; at: number; model: string; snip: string | null; status: string }[], q: string, next: number | null) {
  return page("History", `${nav("history")}<h1>History</h1><p class="sub">Everything either of you has asked.</p>
<form class="s" method="get" action="/history"><input type="text" name="q" value="${esc(q)}" placeholder="Search questions"><button>Search</button></form>
<div class="hist">${rows.length ? rows.map((r) => `<a href="/q/${r.qid}"><div class="t">${esc(r.question)}</div>${r.snip ? `<div class="snip">${esc(plain(r.snip))}…</div>` : ""}<div class="meta"><span class="tag">${esc(whoName(r.user_id))}</span> ${when(r.at)}${r.status === "error" ? " · failed" : ""}</div></a>`).join("") : `<p class="meta">Nothing yet.</p>`}</div>
${next ? `<p><a class="btn ghost" href="/history?${q ? `q=${encodeURIComponent(q)}&` : ""}before=${next}">Older</a></p>` : ""}`);
}

export function runJson(r: RunRow) {
  return { status: r.status === "ok" ? "done" : r.status, answer: r.answer ?? "", sources: r.sources ? JSON.parse(r.sources).map(cleanSrc) : [], chart: chartOf(r.chart), error: r.status === "error" ? friendlyError(r.error) : "" };
}

export function questionPage(runs: RunRow[], budget: { sonnet_ok: boolean }) {
  const first = runs[0];
  const data = runs.map((r) => ({ id: r.id, question: r.question, model: modelName(r.model), who: whoName(r.user_id), when: when(r.at), answer: r.answer ?? "", sources: r.sources ? JSON.parse(r.sources).map(cleanSrc) : [], chart: chartOf(r.chart), error: r.status === "error" ? friendlyError(r.error) : r.status === "running" ? "Still running or interrupted." : "" }));
  const script = JS + `
const RUNS=${JSON.stringify(data).replace(/</g, "\\u003c")},box=$("#runs");
RUNS.forEach(r=>box.appendChild(card(r)));
const haiku=box.firstChild;if(haiku&&!RUNS.some(r=>r.model==="Sonnet"))deeperBtn(haiku,${first.qid},box,${budget.sonnet_ok});`;
  return page(first.question, `${nav("history")}<p class="meta"><a href="/history">← History</a></p><div id="runs"></div>`, { script, css: CHART_CSS });
}

export function accountPage(user: { id: string; name: string }, setFor: { id: string; name: string; has: boolean }[], msg = "") {
  const admin = user.id === "daston";
  return page("Account", `${nav("account")}<h1>${esc(user.name)}</h1>${msg ? `<p class="warn">${esc(msg)}</p>` : ""}
<h2>Your password</h2><form method="post" action="/account/password"><input type="hidden" name="for" value="${esc(user.id)}"><input type="password" name="pw" placeholder="New password (8+ characters)" required minlength="8" autocomplete="new-password"><div class="row"><button>Save</button></div></form>
${admin ? setFor.filter((u) => u.id !== user.id).map((u) => `<h2>${esc(u.name)}'s password ${u.has ? "" : "(not set)"}</h2><form method="post" action="/account/password"><input type="hidden" name="for" value="${esc(u.id)}"><input type="password" name="pw" placeholder="New password for ${esc(u.name)}" required minlength="8" autocomplete="new-password"><div class="row"><button>Set</button></div></form>`).join("") : ""}
<p style="margin-top:28px"><a class="btn ghost" href="/logout">Sign out</a></p>`);
}
