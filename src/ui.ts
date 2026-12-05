export const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="theme-color" content="#0b0d10">
<title>Tonight's NBA</title><style>
:root{--bg:#0b0d10;--card:#151a21;--line:#252d38;--tx:#e8edf3;--mu:#8b97a6;--must:#2fbf71;--maybe:#e0a526;--skip:#6b7683;--red:#ef4444}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.35 -apple-system,system-ui,sans-serif;padding:env(safe-area-inset-top) 12px calc(24px + env(safe-area-inset-bottom))}
h1{font-size:20px;margin:14px 2px 2px}.sub{color:var(--mu);font-size:13px;margin:0 2px 10px}
.banner{background:#3a1d1d;border:1px solid var(--red);border-radius:10px;padding:10px;margin:8px 0;font-size:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;margin:10px 0}
.top{display:flex;justify-content:space-between;align-items:center;gap:8px}
.tier{font-weight:700;font-size:12px;padding:3px 8px;border-radius:99px;color:#04130a}
.must{background:var(--must)}.maybe{background:var(--maybe)}.skip{background:var(--skip);color:#fff}
.teams{display:grid;gap:6px;margin:10px 0}.t{display:flex;align-items:center;gap:8px}.t img{width:28px;height:28px}
.t b{flex:1}.rec{color:var(--mu);font-size:13px}.chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.chip{font-size:12px;border:1px solid var(--line);border-radius:6px;padding:2px 6px;color:var(--mu)}
.chip.bo{background:var(--red);border-color:var(--red);color:#fff;font-weight:700}
.stars{font-size:14px;margin:6px 0}.tag{font-size:11px;font-weight:700;border-radius:4px;padding:1px 5px;margin-left:4px;background:var(--red);color:#fff}.tag.Q{background:var(--maybe);color:#000}
.why{font-size:14px;color:var(--tx);margin:6px 0}details{margin:6px 0;font-size:14px}summary{color:var(--mu);cursor:pointer;padding:6px 0}
table{width:100%;border-collapse:collapse}td{padding:3px 0;border-top:1px solid var(--line)}td:last-child{text-align:right;font-variant-numeric:tabular-nums}
.vote{display:flex;gap:8px;margin-top:8px}.vote button{flex:1;min-height:44px;border-radius:10px;border:1px solid var(--line);background:#0f1318;color:var(--tx);font-size:15px}
.vote button.on.up{background:var(--must);color:#04130a}.vote button.on.down{background:var(--skip)}
footer{color:var(--mu);font-size:12px;margin-top:18px}footer a{color:var(--mu)}
</style></head><body><h1>Tonight's games</h1><p class="sub" id="sub">Loading…</p><div id="b"></div><div id="g"></div>
<footer id="f"></footer><script>
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const TL={must:'Must Watch',maybe:'Maybe',skip:'Skip'};
function tip(u){return new Date(u).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET'}
function card(g){const s=g.scored,fin=g.state==='post';
const chips=(g.national.length||!s.blackout?['League Pass']:[]).concat(g.national).map(c=>'<span class="chip">'+esc(c)+'</span>').join('')+g.local.map(c=>'<span class="chip">'+esc(c)+'</span>').join('')+(s.blackout?'<span class="chip bo">Can\\'t watch</span>':'');
const tm=t=>'<div class="t"><img src="'+esc(t.logo)+'" alt=""><b>'+esc(t.name)+'</b><span class="rec">'+esc(t.record)+'</span></div>';
const stars=s.stars.length?'<div class="stars">Stars: '+s.stars.map(x=>esc(x.name)+(x.tag?'<span class="tag '+x.tag+'">'+x.tag+'</span>':'')).join(' · ')+'</div>':'';
const inj=s.injuries.length?'<details><summary>Injuries ('+s.injuries.length+')</summary><table>'+s.injuries.map(i=>'<tr><td>'+esc(i.teamAbbr)+' '+esc(i.player)+'</td><td>'+esc(i.status)+'</td></tr>').join('')+'</table></details>':'';
const math='<details><summary>Why this score?</summary><table>'+s.items.map(i=>'<tr><td>'+esc(i.label)+'</td><td>'+(i.pts>0?'+':'')+i.pts+'</td></tr>').join('')+'<tr><td><b>Total</b></td><td><b>'+s.score+'</b></td></tr></table></details>';
return '<div class="card" data-id="'+g.id+'"><div class="top"><span>'+(fin?'Final':tip(g.startUtc))+(g.state==='in'?' · '+esc(g.statusText):'')+'</span><span class="tier '+s.tier+'">'+TL[s.tier]+' · '+s.score+'</span></div>'
+'<div class="teams">'+tm(g.away)+tm(g.home)+'</div><div class="chips">'+chips+'</div>'+stars+'<div class="why">'+esc(s.reason)+'</div>'+inj+math
+'<div class="vote"><button class="up '+(g.myVote==='up'?'on up':'')+'" data-v="up">▲ Watch it</button><button class="down '+(g.myVote==='down'?'on down':'')+'" data-v="down">▼ Skip it</button></div></div>'}
let data;
async function load(){const r=await fetch('/api/board');data=await r.json();
if(data.error){$('sub').textContent='';$('b').innerHTML='<div class="banner">'+esc(data.error)+'</div>';return}
$('sub').textContent=data.date+' · '+data.games.length+' games';
$('b').innerHTML=data.banners.map(b=>'<div class="banner">'+esc(b)+'</div>').join('');
$('g').innerHTML=data.games.length?data.games.map(card).join(''):'<p class="sub">No games today.</p>';
$('f').innerHTML='Source: ESPN <a href="'+data.sources.scoreboard+'">scoreboard</a> · <a href="'+data.sources.injuries+'">injuries</a> · snapshot '+esc(data.snapshotAt)}
$('g').addEventListener('click',async e=>{const b=e.target.closest('button[data-v]');if(!b)return;const c=b.closest('.card'),g=data.games.find(x=>x.id===c.dataset.id);
b.disabled=true;await fetch('/api/vote',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({game_id:g.id,date:data.date,vote:b.dataset.v,feature_keys:g.scored.features})});load()});
load();
</script></body></html>`;
