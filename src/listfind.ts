/**
 * Narrowing a list of players: type a name, or pick a team (Daston, Dec 29 2026, on Best players: "This needs ability to filter by name by typing or by team"). It only hides lines: each man keeps his place in the whole league, and the order stays the one he tapped.
 * Typing finds a man by his full name, by what we call him ("Victor", "Wemby") and by his team. The team is picked from a list that drops down from its button, all thirty logos at once in the order of their names (his picks "1. Drops down" and "1. Logos", Dec 31 2026), and picking the same one again lets it go.
 * Nothing moves under the thumb: the button keeps its width whatever team is on it, and the page that uses this keeps its list at least a screen tall.
 * The page's own script holds the list and calls `narrow(line)` for each one; `LIST_FIND_JS` calls the page's `redraw()` after every change.
 */
import { logoOf } from "./teamlogo";
import { esc, ICON } from "./ui";

export interface FindTeam { abbr: string; name: string; color: string }
/** Small letters, no accents, dots or apostrophes, so "doncic", "pj" and "deaaron" all find their man. */
export const plainKey = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.'’]/g, "");

/** The one look of a search box, everywhere: a gray box with an x in the same place, there only while something is typed. Going back finds a box as it was left, its results too; opening the tab from the bar starts it empty (`FIND_JS`; his ask, Dec 29 2026: "when backing out if you reset text on a search bar or not"). */
export const findBox = (id: string, placeholder: string, label: string, more = ""): string => `<label class="fd">${ICON.find}<input type="search" id="${id}" placeholder="${placeholder}" aria-label="${label}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"${more}><button type="button" class="cx" aria-label="Clear" hidden></button></label>`;
/** `box(input, read)`: `read` runs after every change. */
export const FIND_JS = `const box=(q,read)=>{const x=q.nextElementSibling,go=()=>{x.hidden=!q.value;read()},wipe=()=>{if(q.value){q.value="";go()}};q.addEventListener("input",go);x.addEventListener("click",()=>{wipe();q.focus()});q.addEventListener("keydown",e=>{if(e.key==="Enter"&&!q.form)q.blur()});q.closest("main").addEventListener("opened",wipe);x.hidden=!q.value;if(q.value)read()};`;

export function findBar(teams: FindTeam[]): string {
  const all = teams.slice().sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })), pick = (abbr: string, inner: string) => `<button type="button" data-pick="${esc(abbr)}" aria-pressed="${!abbr}">${inner}</button>`;
  return `<div class="lf">${findBox("lq", "Player", "Find a player by name")}<button type="button" class="ltm" id="lt" data-sheet="m" aria-expanded="false"><span>All teams</span></button><template id="lc"><h3>Team</h3>${pick("", "All teams")}<div class="lg">${all.map((t) => pick(t.abbr, `${logoOf(t.abbr, t.color)}<span>${esc(t.name)}</span>`)).join("")}</div></template></div>`;
}
/** `narrow(li)` is true for a line that stays: its `data-k` is the plain key, its `data-t` the team. `asked()` says whether anything is typed or picked. */
export const LIST_FIND_JS = `${FIND_JS}const lq=document.getElementById("lq"),lt=document.getElementById("lt"),lc=document.getElementById("lc");let team="",typed="";
const narrow=r=>(!team||r.dataset.t===team)&&(!typed||(" "+r.dataset.k).includes(" "+typed)),asked=()=>!!(typed||team);
if(lq){const read=()=>{typed=lq.value.trim().toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f.'’]/g,"").replace(/\\s+/g," ");redraw()};
when(document,"click",e=>{const b=e.target.closest?.("#tb [data-pick]");if(!b)return;team=b.dataset.pick===team?"":b.dataset.pick;let on;for(const x of lc.content.querySelectorAll("[data-pick]")){const me=x.dataset.pick===team;x.setAttribute("aria-pressed",String(me));if(me)on=x}
lt.firstElementChild.innerHTML=on.innerHTML;lt.classList.toggle("on",!!team);tap.shut();redraw()});box(lq,read)}`;
/** The box is the Stats tab's (`.fd`). */
export const FIND_BOX_CSS = `.fd{display:flex;align-items:center;gap:10px;height:48px;padding:0 14px;border-radius:14px;background:var(--pale);color:var(--mut)}.fd svg{flex:none}.fd input{all:unset;flex:1;min-width:0;height:48px;font:inherit;font-size:18px;color:var(--fg)}.fd input::placeholder{color:var(--mut)}.fd:focus-within{outline:2px solid var(--fg)}.fd input::-webkit-search-cancel-button{display:none}.cx{all:unset;flex:none;width:44px;height:48px;margin:0 -14px 0 -10px;cursor:pointer;position:relative}.cx[hidden]{display:block;visibility:hidden}.cx:before,.cx:after{content:"";position:absolute;left:15px;top:23px;width:14px;height:2px;border-radius:2px;background:var(--mut);transform:rotate(45deg)}.cx:after{transform:rotate(-45deg)}.cx:focus-visible{outline:2px solid var(--fg);outline-offset:-4px;border-radius:12px}`;
export const LIST_FIND_CSS = `${FIND_BOX_CSS}.lf{display:flex;gap:8px;margin:12px 0 14px}.lf .fd{flex:1;min-width:0}
.ltm{all:unset;box-sizing:border-box;flex:none;display:flex;align-items:center;justify-content:space-between;width:136px;height:48px;padding:0 14px;border-radius:14px;background:var(--pale);font-size:16px;cursor:pointer;touch-action:manipulation}.ltm span{display:flex;align-items:center;white-space:nowrap}.ltm:after{content:"";flex:none;width:7px;height:7px;border:solid var(--mut);border-width:0 2px 2px 0;transform:rotate(45deg);margin-top:-4px}.ltm.on{font-weight:600}.ltm:active{opacity:.55}.ltm:focus-visible{outline:2px solid var(--fg)}.ltm.on{padding:0 12px 0 10px}.lgo{flex:none;display:block;width:40px;height:40px}.lgo img{display:block;width:100%;height:100%}.lgo:empty{box-sizing:border-box;border:8px solid #fff;border-radius:20px;background:var(--c)}.ltm .lgo{width:26px;height:26px;margin-right:7px}.ltm .lgo:empty{border-width:6px}
#tb.menu>div{padding:8px}.menu button{all:unset;box-sizing:border-box;border-radius:12px;font-size:14px;color:var(--fg);cursor:pointer;touch-action:manipulation}.menu>div>button{display:block;width:100%;height:44px;line-height:44px;padding:0 12px;font-size:16px}.lg{display:grid;grid-template-columns:repeat(5,minmax(0,1fr))}.lg button{display:flex;flex-direction:column;align-items:center;gap:1px;padding:3px 0 5px;min-width:0;line-height:1.2;white-space:nowrap;letter-spacing:-.02em}.menu button:active{opacity:.55}.menu button:focus-visible{outline:2px solid var(--fg)}.menu [aria-pressed=true]{background:var(--pale);font-weight:700}
@media(max-width:374px){.ltm{width:124px;padding:0 12px}.lf .fd{padding-left:12px;gap:8px}.menu .lg button{letter-spacing:-.045em}}`;
