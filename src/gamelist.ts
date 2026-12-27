/**
 * The list on the Games page of what is still to come (Daston, Dec 27 2026: "look through all the games, and then we pick out the ones we might want to watch", then plan when).
 * His picks: time order, no Must watch or Skip groups, each team's stars in or out. How a game is marked "want to watch" or "not for us" is still his to choose (`Control`):
 * whatever it looks like, both answers are one tap, a second tap on the same one takes it back, and it is a `.vt` group whose buttons say what they set (`data-to`).
 * Which games get a yellow reason comes from src/picks.ts, the stars (biggest first, never re-sorted here) from src/stars.ts, and what a tap teaches from src/taps.ts. This file only draws.
 */
import type { GameRow } from "./live";
import type { Today } from "./picks";
import type { Star } from "./stars";
import { inksOf, nick } from "./rows";
import { esc, teamDot } from "./ui";
import { tvChips } from "./watch";

const NY = "America/New_York";
/** "7:00". Morning games say AM; everything else on the list is PM. */
export const tipShort = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: NY }).replace(/\s*PM$/, "");
/** What the switch calls the night on the list. A night still running after midnight is "Tonight", and tomorrow's games can show before midnight once every game is over. */
export function dayName(night: string, now: Date): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: NY }).format(now).replace(/-/g, "");
  return night === today ? "Today" : night > today ? "Tomorrow" : "Tonight";
}

const starList = (l: Star[]) => l.map((s) => (s.playing === "out" ? `<s>${esc(s.short)}<u> out</u></s>` : s.playing === "playing" ? `<span>${esc(s.short)}</span>` : `<i>${esc(s.short)}${s.playing === "doubtful" ? " doubtful" : "?"}</i>`)).join(", ");

/** thumbs: up and down on every game. plus: "+" and a quieter "×" on every game. label: "+" on every game, and "×" inside our own yellow label, where a no says the pick was wrong. */
export type Control = "thumbs" | "plus" | "label";
export const CONTROL: Control = "label";
const svg = (d: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`, THUMB = '<path d="M7 11l4-8c1.700 0 2.500 1.200 2.200 3L12.700 9H19c1.200 0 2 1 1.800 2.200l-1.300 7c-.2 1-1 1.800-2 1.800H7zM7 11H3v9h4"/>';
const FACE = { up: svg(THUMB), down: svg(`<g transform="rotate(180 12 12)">${THUMB}</g>`), add: `<i class="ad">${svg('<path class="p" d="M12 6v12M6 12h12"/><path class="c" d="M6 12.500l4 4 8-9"/>')}</i>`, no: svg('<path d="M8 8l8 8M16 8l-8 8"/>') };

/** One game that hasn't started: a line for each team, home on top. `who` = the signed-in person whose taps show; a visitor has nothing to tap. */
function row(g: GameRow, first: boolean, today: Today | null, who: string | null, control: Control): string {
  const ink = inksOf(g), known = !!today && Object.keys(today.stars).length > 0, pick = today?.picks.get(g.id), tv = tvChips(g);
  const team = (s: "home" | "away") => { const l = today?.stars[g[s].id] ?? [];
    return `<span class="pt"><span class="w">${teamDot(ink[s])}<b>${esc(nick(g[s]))}</b><small>${esc(g[s].record)}</small></span><span class="ps">${l.length ? starList(l) : known ? "<em>No big star</em>" : ""}</span></span>`; };
  const label = esc(`${nick(g.home)} vs ${nick(g.away)}`), btn = (to: 1 | -1, face: string) => `<button type="button" data-to="${to}" aria-pressed="false" aria-label="${label}: ${to === 1 ? "want to watch" : "not for us"}">${face}</button>`, no = btn(-1, control === "thumbs" ? FACE.down : FACE.no);
  const why = pick?.pick && !tv.cantWatch ? `<span class="mk">${esc(pick.reason)}</span>${who && control === "label" ? no : ""}` : "", where = tv.cantWatch ? "Can’t watch in New York" : tv.national ? tv.chips.join(", ") : "";
  const vote = !who ? "" : `<span class="vb">${btn(1, control === "thumbs" ? FACE.up : FACE.add)}${control === "label" ? "" : no}</span>`;
  const attrs = who ? ` data-g="${esc(g.id)}" data-v="${today?.taps.get(g.id)?.[who] ?? 0}" data-m="${Math.round(Date.parse(g.start) / 60_000)}" data-t="${esc(tipShort(g.start))}" data-n="${esc(nick(g.home))}"` : "";
  return `<div class="pg${first ? " ft" : ""}${who ? " vt" : ""}"${attrs}>${first || control === "label" ? `<time datetime="${esc(g.start)}">${first ? esc(tipShort(g.start)) : ""}</time>` : ""}<a href="/game/${esc(g.id)}">${team("home")}${team("away")}</a>${vote}${why || where ? `<span class="pw">${why}${where ? `<small>${esc(where)}</small>` : ""}</span>` : ""}</div>`;
}

export function comingUp(games: GameRow[], today: Today | null, who: string | null, control: Control = CONTROL): string {
  const l = [...games].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id)); if (!l.length) return "";
  return `<div class="up c-${control}">${l.map((g, i) => row(g, !i || l[i - 1].start !== g.start, today, who, control)).join("")}${who ? `<p class="yp" id="yp" aria-live="polite" hidden></p>` : ""}</div>`;
}
/** How to read the names, and how fresh they are. */
export function listKey(today: Today | null): string {
  const names = today && Object.keys(today.stars).length ? `<s>Crossed out</s> means not playing. A ? means he may not.${today.report ? ` Injuries as of ${new Date(today.report).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: NY })}.` : ""}` : "Injury news hasn’t loaded, so no players are shown.";
  return `${names} Home team on top. Times are New York time. On League Pass unless it says otherwise.`;
}

export const LIST_CSS = `.dy{margin:4px 0 6px}.dy button{flex:1}#days[data-on=last] .td{display:none}#days:not([data-on=last]):has(.dy)>.last{display:none}
.pg{display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:start;border-top:1px solid transparent;padding-bottom:7px}.pg.ft{border-top-color:var(--line)}.pg time{font-size:15px;font-weight:600;letter-spacing:-.03em;line-height:1.5;padding-top:7px;white-space:nowrap}.pg>a{min-width:0;padding:7px 0 0;text-decoration:none}.pg>a:active{opacity:.55}
.c-thumbs .pg,.c-plus .pg{grid-template-columns:minmax(0,1fr) auto}.c-thumbs time,.c-plus time{grid-column:1/-1;letter-spacing:0;padding-top:9px}
.pt{display:grid;grid-template-columns:117px minmax(0,1fr);gap:6px;align-items:baseline}.pt .w{font-size:16px;gap:6px}.pt .w small{font-size:13px}.ps{font-size:14px;line-height:1.35;letter-spacing:-.015em}.ps i,.ps em{font-style:normal;color:var(--body)}.ps em,.ps s{color:var(--mut)}.ps i,.ps s,.ps span{white-space:nowrap}.ps u{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.pw{grid-column:2/-1;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:4px;font-size:14px;line-height:1.4}.c-thumbs .pw,.c-plus .pw{grid-column:1/-1}.pw small{font-size:14px;color:var(--mut)}
.vb{display:flex;margin-right:-8px}.vt button{width:42px;height:52px;min-height:0;padding:0;background:none;color:var(--mut);display:grid;place-items:center;border-radius:12px}.vb button+button{margin-left:-4px}
.c-thumbs [aria-pressed=true] svg{fill:var(--fg);color:var(--fg)}.ad{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--pale);color:var(--fg)}.ad svg{width:18px;height:18px}.ad .c,[aria-pressed=true] .ad .p{display:none}[aria-pressed=true] .ad{background:var(--fg);color:#fff}[aria-pressed=true] .ad .c{display:inline}
.c-plus [data-to="-1"] svg{width:19px;height:19px}.c-plus [data-to="-1"][aria-pressed=true]{color:var(--fg)}
.c-label .pw .mk{padding-right:32px}.c-label .pw button{width:44px;height:44px;margin:-10px 0 -10px -46px;color:var(--fg)}.c-label .pw button svg{width:18px;height:18px}
.vt[data-v="-1"]>a,.vt[data-v="-1"] .pw .mk{opacity:.42}.vt[data-v="-1"] .mk{background:var(--pale)}
.yp{position:sticky;bottom:calc(var(--dock) + env(safe-area-inset-bottom));z-index:4;margin:0 -18px;padding:10px 18px;background:#fff;border-top:1px solid var(--line);font-size:15px;line-height:1.4;color:var(--mut)}.yp[hidden]{display:none}.yp b{color:var(--fg);font-weight:600}
@media(max-width:350px){.pg{grid-template-columns:40px minmax(0,1fr) auto}.pt{grid-template-columns:1fr;gap:0}.ps{padding-left:17px}}`;

/** A game runs about two and a quarter hours, so two wanted games closer than that overlap. */
const LASTS = 135;
/** The switch, the taps and the line of wanted games, which rides above the bottom bar so a tap never moves the list. The list replaces itself every 20 seconds, so all of it is put back after each refresh. Only where a game ends up is sent, a moment after the last tap. */
export const LIST_JS = `{const D=document.getElementById("days"),L=document.getElementById("live"),mine={},wait={};let on="today",failed=false;
const clock=m=>new Date(m*6e4).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"${NY}"}).replace(/\\s*PM$/,"");
const show=()=>{D.dataset.on=on;D.querySelectorAll(".dy button").forEach(b=>{b.setAttribute("aria-pressed",String(b.dataset.d===on));if(b.dataset.d==="last")b.firstElementChild.textContent=D.dataset.last});
const w=[];D.querySelectorAll(".vt").forEach(r=>{const p=mine[r.dataset.g];if(p&&p.till>Date.now())r.dataset.v=p.v;r.querySelectorAll("[data-to]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.to===r.dataset.v)));if(r.dataset.v==="1")w.push({m:+r.dataset.m,t:r.dataset.t,n:r.dataset.n})});
const y=document.getElementById("yp");if(!y)return;const say=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;y.append(e)};y.textContent="";y.hidden=!w.length&&!failed;
if(failed)return say("span","Couldn’t save that tap. Check your signal and try again.");if(!w.length)return;
say("b","Want to watch: "+w.map(x=>x.n+" "+x.t).join(", "));for(let i=1;i<w.length;i++){const a=w[i-1],b=w[i],end=a.m+${LASTS};if(end<=b.m)continue;y.append(document.createElement("br"));say("span",a.m===b.m?a.n+" and "+b.n+" start at the same time.":a.n+" and "+b.n+" overlap from "+b.t+" to about "+clock(end)+".");break}};
const post=(g,o)=>fetch("/api/taps",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:g,tap:mine[g].v}),...o});
const send=async(g,was)=>{const v=mine[g].v;try{const r=await post(g);if(r.status===401){location.href="/";return}if(!r.ok)throw 0;if(mine[g].v===v)mine[g].till=Date.now()+3e4}catch(e){if(mine[g].v!==v)return;mine[g]={v:was,till:Date.now()+3e4};failed=true;show()}};
D.addEventListener("click",e=>{const d=e.target.closest(".dy button");if(d){on=d.dataset.d;show();return}const b=e.target.closest("[data-to]");if(!b)return;const r=b.closest(".vt"),g=r.dataset.g,v=+r.dataset.v,n=v===+b.dataset.to?0:+b.dataset.to,was=wait[g]?wait[g].was:v;failed=false;mine[g]={v:n,till:Infinity};if(wait[g])clearTimeout(wait[g].id);wait[g]={was,id:setTimeout(()=>{delete wait[g];if(mine[g].v===was)mine[g].till=0;else send(g,was)},900)};show()});
addEventListener("pagehide",()=>{for(const g in wait){clearTimeout(wait[g].id);if(mine[g].v!==wait[g].was)post(g,{keepalive:true}).catch(()=>{});mine[g].till=Date.now()+3e4;delete wait[g]}});
new MutationObserver(show).observe(L,{childList:true});show()}`;
