/**
 * The list on the Games page of what is still to come (Daston, Dec 27 2026: "look through all the games, and then we pick out the ones we might want to watch", then plan when).
 * His picks: time order, no Must watch or Skip groups, each team's stars in or out. He picked "+" (want to watch) and a quieter "×" (not for us) on every game, over one circle, thumbs, and × only on our picks:
 * both answers are one tap, and a second tap on the same one takes it back.
 * Which games get a yellow edge comes from src/picks.ts, the stars (biggest first, never re-sorted here) from src/stars.ts, and what a tap teaches from src/taps.ts. This file only draws.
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

const svg = (d: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const FACE = { add: `<i class="ad">${svg('<path class="p" d="M12 6v12M6 12h12"/><path class="c" d="M6 12.500l4 4 8-9"/>')}</i>`, no: `<i class="no">${svg('<path d="M8 8l8 8M16 8l-8 8"/>')}</i>` };

/** The yellow edge: a game they said yes to, or our pick when nobody has tapped it. One yes beats one no, and everyone sees the same edge (his ask, Dec 27 2026). LIST_JS works it out the same way the moment someone taps. */
export function edged(pick: boolean, taps: Partial<Record<string, number>> = {}): boolean { const t = Object.values(taps); return t.includes(1) || (!t.includes(-1) && pick); }
/** One game that hasn't started: a line for each team, home on top. `who` = the signed-in person whose taps show; a visitor has nothing to tap. */
function row(g: GameRow, first: boolean, today: Today | null, who: string | null): string {
  const ink = inksOf(g), pick = today?.picks.get(g.id), tv = tvChips(g);
  const team = (s: "home" | "away") => { const l = today?.stars[g[s].id] ?? [];
    return `<span class="pt"><span class="w">${teamDot(ink[s])}<b>${esc(nick(g[s]))}</b><small>${esc(g[s].record)}</small></span><span class="ps">${starList(l)}</span></span>`; };
  const label = esc(`${nick(g.home)} vs ${nick(g.away)}`), btn = (to: 1 | -1, face: string) => `<button type="button" data-to="${to}" aria-pressed="false" aria-label="${label}: ${to === 1 ? "want to watch" : "not for us"}">${face}</button>`;
  const ours = !!pick?.pick && !tv.cantWatch, news = ours ? pick!.news : "", why = news ? `<small>${esc(news)}</small>` : "", where = tv.cantWatch ? "Can’t watch in New York" : tv.national ? tv.chips.join(", ") : "";
  const vote = !who ? "" : `<span class="tap">${btn(1, FACE.add)}${btn(-1, FACE.no)}</span>`;
  const taps = today?.taps.get(g.id) ?? {}, others = Object.entries(taps).filter(([w]) => w !== who).map(([, t]) => t), other = others.includes(1) ? 1 : others.includes(-1) ? -1 : 0;
  const attrs = who ? ` data-p="${+ours}" data-x="${other}" data-g="${esc(g.id)}" data-v="${taps[who] ?? 0}" data-t="${esc(tipShort(g.start))}" data-n="${esc(nick(g.home))}"` : "";
  return `<div class="pg${edged(ours, taps) ? " our" : ""}${first ? " ft" : ""}${who ? " vt" : ""}"${attrs}>${first ? `<time datetime="${esc(g.start)}">${esc(tipShort(g.start))}</time>` : ""}<a href="/game/${esc(g.id)}">${team("home")}${team("away")}</a>${vote}${why || where ? `<span class="pw">${why}${where ? `<small>${esc(where)}</small>` : ""}</span>` : ""}</div>`;
}

export function comingUp(games: GameRow[], today: Today | null, who: string | null): string {
  const l = [...games].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id)); if (!l.length) return "";
  return `<div class="up">${l.map((g, i) => row(g, !i || l[i - 1].start !== g.start, today, who)).join("")}${who ? `<p class="yp" id="yp" aria-live="polite"></p>` : ""}</div>`;
}
/** How to read the names, and how fresh they are. */
export function listKey(today: Today | null): string {
  const names = today && Object.keys(today.stars).length ? `<s>Crossed out</s> means not playing. A ? means he may not. No names means no big star.${today.report ? ` Injuries as of ${new Date(today.report).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: NY })}.` : ""}` : "Injury news hasn’t loaded, so no players are shown.";
  return `${today ? "A yellow edge is our pick, or a game we said yes to. " : ""}${names} Home team on top. Times are New York time. On League Pass unless it says otherwise.`;
}

export const LIST_CSS = `.dy{margin:4px 0 6px}.dy button{flex:1}#days[data-on=last] .td{display:none}#days:not([data-on=last]):has(.dy)>.last{display:none}
.pg{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;border-top:1px solid transparent;padding-bottom:7px}.pg.ft{border-top-color:var(--line)}.pg time{grid-column:1/-1;font-size:15px;font-weight:600;line-height:1.5;padding-top:9px}.pg>a{min-width:0;padding:7px 0 0;text-decoration:none}.pg>a:active{opacity:.55}
.pt{display:grid;grid-template-columns:117px minmax(0,1fr);gap:6px;align-items:baseline}.pt .w{font-size:16px;gap:5px}.pt .w small{font-size:13px}.ps{font-size:14px;line-height:1.35;letter-spacing:-.015em}.ps i{font-style:normal;color:var(--body)}.ps s{color:var(--mut)}.ps i,.ps s,.ps span{white-space:nowrap}.ps u{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.pw{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:4px;font-size:14px;line-height:1.4}.pw small{font-size:14px;color:var(--mut)}
.tap{display:flex;margin-right:-8px}.vt button{width:42px;height:52px;min-height:0;padding:0;background:none;color:var(--mut);display:grid;place-items:center;border-radius:12px}.tap button+button{margin-left:-4px}
.ad{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--pale);color:var(--fg)}.ad svg{width:18px;height:18px}.ad .c,[aria-pressed=true] .ad .p{display:none}[aria-pressed=true] .ad{background:var(--fg);color:#fff}[aria-pressed=true] .ad .c{display:inline}
.no{display:grid;place-items:center;width:28px;height:28px;border-radius:50%}.no svg{width:19px;height:19px}[aria-pressed=true] .no{background:var(--fg);color:#fff}
.vt[data-v="-1"]>a>span,.vt[data-v="-1"]>.pw{opacity:.42}.pg>a{position:relative}.pg>a:before{content:"";opacity:0;position:absolute;left:-12px;top:11px;bottom:4px;width:4px;border-radius:2px;background:var(--say)}.our>a:before{opacity:1}
.yp{box-sizing:border-box;height:46px;display:flex;flex-direction:column;justify-content:center;overflow:hidden;position:sticky;bottom:calc(var(--dock) + env(safe-area-inset-bottom));z-index:4;margin:0 -18px;padding:0 18px;background:#fff;border-top:1px solid var(--line);font-size:15px;line-height:1.4;color:var(--mut)}.yp>*{white-space:nowrap;overflow-x:auto;scrollbar-width:none}.yp b{color:var(--fg);font-weight:600}
@media(max-width:350px){.pt{grid-template-columns:1fr;gap:0}.ps{padding-left:17px}}`;

/** The switch, the taps and the line of wanted games. A tap must not move or cover anything, so the same spot always undoes it (Daston, Dec 27 2026): the line rides above the bottom bar at one fixed height, empty or not (it names the games and when they start, never how long two overlap, which he found not worth showing), and scripts/tap-check.mjs taps every game to prove it. The list replaces itself every 20 seconds, so all of it is put back after each refresh. Only where a game ends up is sent, a moment after the last tap. */
export const LIST_JS = `{const D=document.getElementById("days"),L=document.getElementById("live"),mine={},wait={};let on=history.state?.day||"today",failed=false;
// kept with this place in the history, so a reload for a new version of the site (or one the phone does by itself) comes back to the same night
const keep=()=>history.replaceState({...history.state,day:on},"");
const show=()=>{D.dataset.on=on;D.querySelectorAll(".dy button").forEach(b=>{b.setAttribute("aria-pressed",String(b.dataset.d===on));if(b.dataset.d==="last")b.firstElementChild.textContent=D.dataset.last});
const w=[];D.querySelectorAll(".vt").forEach(r=>{const p=mine[r.dataset.g];if(p&&p.till>Date.now())r.dataset.v=p.v;r.querySelectorAll("[data-to]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.to===r.dataset.v)));const v=r.dataset.v,x=r.dataset.x,yes=v==="1"||x==="1";r.classList.toggle("our",yes||(v!=="-1"&&x!=="-1"&&r.dataset.p==="1"));if(yes)w.push({t:r.dataset.t,n:r.dataset.n})});
const y=document.getElementById("yp");if(!y)return;const say=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;y.append(e)};y.textContent="";
if(failed)return say("span","Couldn’t save that tap. Try again.");if(!w.length)return say("span","Tap + on games you want to watch.");
say("b","Watching: "+w.map(x=>x.n+" "+x.t).join(", "));};
const post=(g,o)=>fetch("/api/taps",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:g,tap:mine[g].v}),...o});
const send=async(g,was)=>{const v=mine[g].v;try{const r=await post(g);if(r.status===401){location.href="/";return}if(!r.ok)throw 0;if(mine[g].v===v)mine[g].till=Date.now()+3e4}catch(e){if(mine[g].v!==v)return;mine[g]={v:was,till:Date.now()+3e4};failed=true;show()}};
D.addEventListener("click",e=>{const d=e.target.closest(".dy button");if(d){on=d.dataset.d;keep();show();return}const b=e.target.closest("[data-to]");if(!b)return;const r=b.closest(".vt"),g=r.dataset.g,v=+r.dataset.v,n=v===+b.dataset.to?0:+b.dataset.to,was=wait[g]?wait[g].was:v;failed=false;mine[g]={v:n,till:Infinity};if(wait[g])clearTimeout(wait[g].id);wait[g]={was,id:setTimeout(()=>{delete wait[g];if(mine[g].v===was)mine[g].till=0;else send(g,was)},900)};show()});
when(window,"pagehide",()=>{for(const g in wait){clearTimeout(wait[g].id);if(mine[g].v!==wait[g].was)post(g,{keepalive:true}).catch(()=>{});mine[g].till=Date.now()+3e4;delete wait[g]}});
when(window,"pageshow",keep);
new MutationObserver(show).observe(L,{childList:true});show()}`;
