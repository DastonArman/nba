/**
 * The bar over the tabs that leads back to a question someone left while it was being answered (his pick "2. A bar on every page", Dec 29 2026, after his recording of a friend's question that was gone from sight until its answer was done).
 * On every page but the one that shows the question itself: "Being answered now", then "Your answer is ready". Opening the answer takes it away, and so does half an hour. A follow-up and Go deeper count too. With several, the newest ready one comes first, then the next.
 * It lives outside the part of the page src/app.ts swaps, and asks how a question is doing every 3 seconds, only while one is on its way and the app is open (`state=1` in src/chatrun.ts).
 * The list is on the phone (`nbaWait`: rid, question, when; the run's id and how it ended once known). The site shows a question only to whoever asked it, so one left by somebody else falls off by itself.
 */
export const WAIT_CSS = `#wait{position:fixed;z-index:4;left:12px;right:12px;bottom:calc(var(--dock) + 10px + env(safe-area-inset-bottom));max-width:612px;margin:auto;display:flex;align-items:center;gap:12px;padding:11px 16px;border-radius:16px;background:var(--fg);color:#fff;text-decoration:none;touch-action:manipulation;view-transition-name:wait;animation:wait-in .32s cubic-bezier(.2,.9,.25,1)}#wait[hidden]{display:none}#wait:active{opacity:.85}#wait span{flex:1;min-width:0}#wait small,#wait b{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}#wait small{font-size:14px;color:#c9cfd8}#wait b{font-size:16px;font-weight:600}#wait svg{flex:none}
@keyframes wait-in{from{transform:translateY(24px);opacity:0}}[data-go]::view-transition-group(wait){animation:none}body:has(#wait:not([hidden]))>main{padding-bottom:calc(var(--dock) + 104px + env(safe-area-inset-bottom))}`;

/** Part of APP_JS: uses its `D` and `cur`. `add` is called by whatever sends a question (src/chatui.ts), `turn` when another page shows. */
export const WAIT_JS = `const wait=(()=>{const KEY="nbaWait",SAYS={done:"Your answer is ready",error:"Couldn’t answer this. Ask again"},b=D.createElement("a");b.id="wait";b.hidden=true;b.innerHTML='<span><small aria-live="polite"></small><b></b></span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';D.body.append(b);let asking=false,now=null;
const read=()=>{try{const l=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(l)?l.filter(x=>Date.now()-x.at<18e5):[]}catch(e){return[]}},write=l=>{try{l.length?localStorage.setItem(KEY,JSON.stringify(l)):localStorage.removeItem(KEY)}catch(e){}};
// this question on the page showing, if it is there
const cardOf=x=>[...cur.main.querySelectorAll(".card")].find(c=>c.dataset.rid===x.rid);
// a question is done with once its page showed how it ended. A card that only lost its connection doesn't count
const open=x=>{const c=cardOf(x);return!c||c.classList.contains("run")||!x.s&&!!c.querySelector(".stat.warn")};
const forget=x=>{write(read().filter(y=>y.rid!==x.rid));try{if(JSON.parse(localStorage.getItem("nbaRun")||"null")?.rid===x.rid)localStorage.removeItem("nbaRun")}catch(e){}};
const look=()=>{for(const x of read())if(!open(x))forget(x);const l=read().filter(x=>x.qid&&!cardOf(x)),x=now=l.findLast(x=>x.s==="done")||l.at(-1)||null;if(!x){b.hidden=true;return}
const s=SAYS[x.s]||"Being answered now",[a,q]=[b.querySelector("small"),b.querySelector("b")];if(a.textContent!==s)a.textContent=s;if(q.textContent!==x.q)q.textContent=x.q;b.href=x.s==="error"?"/ask#ask="+encodeURIComponent(x.q):"/q/"+x.qid+(x.id&&x.id!==x.qid?"#r"+x.id:"");b.hidden=false};
const ask=async()=>{const l=read().filter(x=>!x.s&&!cardOf(x)?.classList.contains("run"));if(asking||D.hidden||!l.length)return;asking=true;
try{await Promise.all(l.map(async x=>{const r=await fetch("/api/chat/events?state=1&rid="+x.rid,{cache:"no-store",signal:AbortSignal.timeout(10000)});if(r.status===404||r.status===400||r.status===401)return forget(x);if(!r.ok)return;const j=await r.json();write(read().map(y=>y.rid===x.rid?{...y,id:j.id,qid:y.qid||j.qid,...(j.status==="running"?{}:{s:j.status,qid:y.qid||j.qid||-1})}:y))}))}catch(e){}asking=false;look()};
const turn=()=>{look();ask()};
b.addEventListener("click",()=>{if(now?.s==="error"){forget(now);setTimeout(look)}});setInterval(()=>{if(read().length||!b.hidden)turn()},3000);D.addEventListener("visibilitychange",turn);addEventListener("DOMContentLoaded",turn);
return{turn,add:(rid,qid,q)=>{write([...read().filter(x=>x.rid!==rid),{rid,qid,q,at:Date.now()}].slice(-5));turn()}}})();`;
