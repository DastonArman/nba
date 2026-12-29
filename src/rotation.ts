/**
 * Who played when (his picks, Dec 28 2026: everyone, compact, one color, hold a thumb, a gray tag for 4 or more fouls).
 * The job: in a few seconds, see who was on the floor when the game moved.
 * `rotationOf` works it out once from `stints` (src/livewhy.ts) and it is saved with the game; `rotationChart` draws it, live and finished alike.
 * The thumb is in POLL (src/live.ts): it only adds a line and grays rows, so the page never moves and nothing has to be undone.
 */
import { esc } from "./ui";
import { stints, type Ev } from "./livewhy";
import { inksOf, nick, wholeGame, LEAD_SPAN } from "./rows";
import type { LiveGame, PlayerLine } from "./live";

export interface Rotation {
  /** game seconds played so far */
  now: number;
  /** starters first in the box score's order, then the bench in the order it came in; `st` = each stretch on the floor, in game seconds */
  rows: { id: string; start: boolean; st: [number, number][]; /** on the floor at `now` */ on: boolean }[];
}

/** Null when the play list can't be trusted: no substitutions in it, or someone's stretches are 3 minutes or more from his box-score minutes. */
export function rotationOf(evs: Ev[], players: PlayerLine[], starters: Set<string>): Rotation | null {
  const last = evs[evs.length - 1]; if (!last || !evs.some((e) => e.sub) || !players.length) return null;
  // one second past the last play, so a change made at that very second counts: the man who left is off, the man who came in is on
  const now = last.t, all = stints(evs, now + 1), rows: Rotation["rows"] = [];
  for (const p of players) {
    const raw = all.get(p.id) ?? [], z = raw[raw.length - 1], on = !!z && (z[1] > now || (z[1] === now && z[0] < now && !evs.some((e) => e.t === now && e.sub?.[1] === p.id)));
    const st = raw.map(([a, b]) => [Math.round(a), Math.round(Math.min(b, now))] as [number, number]).filter(([a, b]) => b > a), secs = st.reduce((n, [a, b]) => n + b - a, 0);
    if (Math.abs(secs / 60 - p.min) >= 3) return null;
    if (st.length || on) rows.push({ id: p.id, start: starters.has(p.id), st, on });
  }
  if (rows.length < 10) return null;
  const at = new Map(rows.map((r, i) => [r.id, i])), mins = new Map(players.map((p) => [p.id, p.min]));
  rows.sort((a, b) => +b.start - +a.start || (a.start ? at.get(a.id)! - at.get(b.id)! : (a.st[0]?.[0] ?? now) - (b.st[0]?.[0] ?? now) || mins.get(b.id)! - mins.get(a.id)!));
  return { now, rows };
}

const ORD = ["1st", "2nd", "3rd", "4th"];
/** What the line over the chart says when no thumb is on it. The thumb writes the same kind of sentence (POLL in src/live.ts). */
function standing(g: LiveGame): string {
  const d = g.home.score - g.away.score, lead = d ? `${nick(d > 0 ? g.home : g.away)} by ${Math.abs(d)}` : "Tied";
  if (g.state === "post") return d ? `${nick(d > 0 ? g.home : g.away)} won by ${Math.abs(d)}` : lead;
  const q = g.period <= 4 ? ORD[g.period - 1] ?? "" : g.period === 5 ? "OT" : `${g.period - 4}OT`, running = /[1-9]/.test(g.clock);
  return running ? `${lead}, ${q} ${g.clock}` : g.period === 2 ? `${lead} at the half` : `${lead} after ${g.period <= 4 ? `the ${q}` : q}`;
}

/** How wide the chart's clock is in a game still on (`span`), and where the held moment is said when the line of text has scrolled away (`pin`). */
export interface RotOpts { span?: "game" | "quarters" | "now"; pin?: "none" | "bar" | "tag" }
export function rotationChart(g: LiveGame, o: RotOpts = {}): string {
  const r = g.rot, diff = g.why?.diff; if (!r || !diff || diff.length < 3) return "";
  const P = new Map(g.players.map((p) => [p.id, p])), ink = inksOf(g), whole = wholeGame(Math.max(r.now, 1)), qEnd = r.now <= 2880 ? Math.max(720, Math.ceil(r.now / 720) * 720) : whole, end = g.state !== "in" || !o.span || o.span === "game" ? whole : o.span === "quarters" ? qEnd : Math.max(r.now, 120), X = (t: number) => (t / end) * 100, live = g.state === "in";
  const marks = [720, 1440, 2160, ...Array.from({ length: Math.max(0, (end - 2880) / 300) }, (_, i) => 2880 + 300 * i)].filter((t) => t < end).map((t) => X(t).toFixed(2));
  const grid = `background:linear-gradient(90deg,${marks.map((x) => `transparent calc(${x}% - 1px),#dfe3e9 calc(${x}% - 1px),#dfe3e9 ${x}%,transparent ${x}%`).join(",")})`;
  // the lead on the same clock, the visitors above and home below like every graph on the site: at least LEAD_SPAN each way like every lead graph, more only when a lead passed it
  const W = 300, H = 110, span = Math.max(LEAD_SPAN, ...diff.map((q) => Math.abs(q.y))) * 1.1, y = (m: number) => H / 2 + (m / span) * (H / 2), pts: string[] = []; let was = y(0);
  for (const q of diff) { const x = ((q.x / end) * W).toFixed(1); pts.push(`${x},${was.toFixed(1)}`, `${x},${y(q.y).toFixed(1)}`); was = y(q.y); }
  // the name column is as wide as the longest name with its tag (about 8.2px a letter in bold), so none is cut off; a narrow phone caps it
  const nm = Math.min(170, Math.max(64, ...r.rows.map((x) => { const p = P.get(x.id); return p ? Math.ceil(p.name.length * 8.2) + (p.pf >= 4 ? 62 : 0) + 4 : 0; })));
  const line = `<div class="rl"><span>${esc(nick(g.away))} ahead<br><br><br><br><br>${esc(nick(g.home))} ahead</span><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#0c1220" stroke-opacity=".25" vector-effect="non-scaling-stroke"/>${marks.map((x) => `<line x1="${(+x * 3).toFixed(1)}" x2="${(+x * 3).toFixed(1)}" y1="0" y2="${H}" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join("")}<polyline fill="none" stroke="#0c1220" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" points="${pts.join(" ")}"/></svg><span></span><span></span></div>`;
  const row = (x: Rotation["rows"][number], p: PlayerLine, first: boolean) => {
    const on = live && x.on;
    return `<div class="r${on ? " on" : ""}${first ? " bn" : ""}" data-st="${JSON.stringify(x.st)}"><span class="nm"><span>${esc(p.name)}</span>${p.pf >= 4 ? `<u>${p.pf} fouls</u>` : ""}</span><div class="tk" style="${grid}">${x.st.map(([a, b]) => `<i style="background:${ink[p.side]};left:${X(a).toFixed(2)}%;width:${Math.max(0.6, X(b) - X(a)).toFixed(2)}%"></i>`).join("")}</div><span class="n">${Math.round(p.min)}</span><span class="n pm">${p.pm > 0 ? "+" : p.pm < 0 ? "−" : ""}${Math.abs(p.pm)}</span></div>`;
  };
  const team = (s: "home" | "away") => {
    const l = r.rows.filter((x) => P.get(x.id)?.side === s), nb = l.findIndex((x) => !x.start);
    return `<div class="th"><i class="t" style="background:${ink[s]}"></i>${esc(nick(g[s]))}<small><span>min</span><span>+/−</span></small></div>${l.map((x, i) => row(x, P.get(x.id)!, i === nb && i > 0)).join("")}`;
  };
  const qs = ORD.map((q, i) => ({ q, w: Math.min(end, (i + 1) * 720) - i * 720 })).filter((x) => x.w > 0), cols = [...qs.map((x) => `${x.w}fr`), ...(end > 2880 ? [`${end - 2880}fr`] : [])].join(" ");
  const data = { end, now: r.now, m: diff.map((q) => [Math.round(q.x), q.y]), home: nick(g.home), away: nick(g.away) };
  return `<div class="rot${o.pin === "bar" ? " pinb" : ""}" style="--nm:${nm}px"><h2 class="rh">Who played when</h2><p class="rs">${live ? "Bold is on the floor now. " : ""}Hold a thumb on the graph: the players on the floor at that moment stay dark.</p><p class="rd">${esc(standing(g))}</p><div class="hold" data-rot="${esc(JSON.stringify(data))}">${line}${team("away")}${team("home")}<div class="c3"></div>${o.pin === "tag" ? `<div class="tg"></div>` : ""}</div><div class="ax"><span></span><div style="grid-template-columns:${cols}">${qs.map((x) => `<span>${x.w / end < 0.1 ? "" : `${x.q[0]}<s>${x.q.slice(1)}</s>`}</span>`).join("")}${end > 2880 ? "<span>OT</span>" : ""}</div><span></span><span></span></div></div>`;
}

export const ROT_CSS = `
.rot{margin:26px 0 0}.rot .rh{font-size:20px;font-weight:700;letter-spacing:-.02em;margin:0 0 4px}.rot .rs{font-size:15px;color:var(--mut);margin:0 0 12px}
.rot .rd{height:24px;line-height:24px;font-size:16px;font-weight:600;margin:0 0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rot .hold{position:relative;touch-action:pan-y;cursor:ew-resize;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.rot .c3{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:var(--fg);display:none;pointer-events:none}.rot .hold.drag .c3{display:block}
.rot .th{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600;margin:14px 0 4px}.rot .th .t{width:9px;height:9px}.rot .th small{margin-left:auto;font-weight:400;font-size:14px;color:var(--mut);width:74px;display:flex;justify-content:space-between}
.rot .r,.rot .ax,.rot .rl{display:grid;grid-template-columns:min(var(--nm),36vw) 1fr 28px 34px;gap:0 4px;align-items:center}
.rot .r{height:25px;font-size:14px}.rot .nm{display:flex;align-items:center;min-width:0;color:var(--body)}.rot .nm span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rot .r.on .nm{color:var(--fg);font-weight:700}
.rot .nm u{flex:none;text-decoration:none;font-weight:400;font-size:14px;background:var(--pale);border-radius:6px;padding:0 5px;margin-left:5px;color:var(--fg)}
.rot .n{text-align:right;font-variant-numeric:tabular-nums;color:var(--mut)}.rot .pm{color:var(--fg);font-weight:600}
.rot .tk{position:relative;height:11px}.rot .tk i{position:absolute;top:0;height:11px;border-radius:6px}
.rot.pinb.held .rd{position:sticky;top:calc(env(safe-area-inset-top) + 62px);z-index:3;background:#fff;box-shadow:-18px 0 0 #fff,18px 0 0 #fff,-18px 5px 0 #fff,18px 5px 0 #fff,0 5px 0 #fff,-18px 6px 0 var(--line),18px 6px 0 var(--line),0 6px 0 var(--line)}
.rot .tg{position:absolute;z-index:3;display:none;pointer-events:none;white-space:nowrap;background:var(--fg);color:#fff;font-size:14px;font-weight:600;line-height:20px;padding:3px 9px;border-radius:13px}.rot .hold.drag .tg{display:block}
.rot .bn{border-top:1px dashed #d5dae1;margin-top:3px;padding-top:3px}
.rot .ax{font-size:14px;color:var(--mut);margin-top:4px}.rot .ax div{display:grid;text-align:center}.rot .ax s{text-decoration:none}@media(max-width:350px){.rot .ax s{display:none}}
.rot .rl svg{display:block;width:100%;height:110px;background:var(--pale)}.rot .rl span{font-size:14px;color:var(--mut);line-height:1.02}
.rot .hold.drag .r .nm{color:var(--fg);font-weight:700}.rot .hold.drag .r.dim .nm{color:#a3abb8;font-weight:400}.rot .hold.drag .r.dim .tk i{opacity:.25}`;

/** The thumb, inside POLL: `rot` is what is held, and the page is not redrawn while it is. */
export const ROT_JS = `let rot=null;const rsay=e=>{const {d,svg,hold,c3,rd,rows}=rot,r=svg.getBoundingClientRect(),h=hold.getBoundingClientRect(),t=Math.max(0,Math.min(d.now-1,(e.clientX-r.left)/r.width*d.end));let m=0;for(const q of d.m){if(q[0]>t)break;m=q[1]}
const i=t<2880?Math.min(3,Math.floor(t/720)):4+Math.floor((t-2880)/300),l=i<4?720-(t-i*720):300-(t-2880-(i-4)*300);c3.style.left=(r.left-h.left+t/d.end*r.width)+"px";const say=
(m?(m>0?d.home:d.away)+" by "+Math.abs(m):"Tied")+", "+(i<4?["1st","2nd","3rd","4th"][i]:i===4?"OT":i-3+"OT")+" "+Math.floor(l/60)+":"+String(Math.floor(l%60)).padStart(2,"0");rd.textContent=say;if(rot.tg){const x=r.left-h.left+t/d.end*r.width,y=(e.clientY??rot.y)-h.top;rot.y=e.clientY??rot.y;rot.tg.textContent=say;rot.tg.style.top=Math.max(0,y-78)+"px";rot.tg.style.left=x+"px";rot.tg.style.transform="translateX("+(x>h.width*.55?"calc(-100% - 8px)":"8px")+")"}
rows.forEach(x=>x.el.classList.toggle("dim",!x.st.some(s=>s[0]<=t&&t<s[1])))};
let rwait=null;const rgo=(w,e)=>{rwait=null;const hold=w.hold,rd=hold.previousElementSibling;rot={y:w.y,tg:hold.querySelector(".tg"),hold,svg:w.svg,c3:hold.querySelector(".c3"),rd,was:rd.textContent,d:JSON.parse(hold.dataset.rot),rows:[...hold.querySelectorAll(".r")].map(x=>({el:x,st:JSON.parse(x.dataset.st)}))};try{hold.setPointerCapture(w.id)}catch(_){}hold.classList.add("drag");hold.parentElement.classList.add("held");rsay(e)};
// a touch on a name, or one that turns into a scroll, is not a hold: the line comes after a short rest on the bars, or at once when the thumb moves sideways
el.addEventListener("pointerdown",e=>{const hold=e.target.closest(".rot .hold");if(!hold||e.pointerType==="touch"&&e.clientX<26)return;const svg=hold.querySelector("svg"),r=svg.getBoundingClientRect();if(e.clientX<r.left-6||e.clientX>r.right+6)return;const w={hold,svg,id:e.pointerId,x:e.clientX,y:e.clientY};if(e.pointerType==="mouse"){rgo(w,e);return}w.to=setTimeout(()=>{if(rwait===w)rgo(w,{clientX:w.lx??w.x})},160);rwait=w});
el.addEventListener("pointermove",e=>{if(rot){rsay(e);return}const w=rwait;if(!w||e.pointerId!==w.id)return;const dx=Math.abs(e.clientX-w.x),dy=Math.abs(e.clientY-w.y);if(dy>8&&dy>dx){clearTimeout(w.to);rwait=null}else if(dx>6){clearTimeout(w.to);rgo(w,e)}else{w.lx=e.clientX}});
const rdrop=()=>{if(rwait){clearTimeout(rwait.to);rwait=null}if(!rot)return;rot.hold.classList.remove("drag");rot.hold.parentElement.classList.remove("held");rot.rd.textContent=rot.was;rot.rows.forEach(x=>x.el.classList.remove("dim"));rot=null};el.addEventListener("pointerup",rdrop);el.addEventListener("pointercancel",rdrop);el.addEventListener("touchmove",e=>{if(rot)e.preventDefault()},{passive:false});`;
