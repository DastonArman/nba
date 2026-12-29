/**
 * Narrowing a list of players: type a name, or pick a team (Daston, Dec 29 2026, on Best players: "This needs ability to filter by name by typing or by team"). It only hides lines: each man keeps his place in the whole league, and the order stays the one he tapped.
 * Typing finds a man by his full name, by what we call him ("Victor", "Wemby") and by his team. The team is picked in the slide-up card, all thirty at once, and picking the same one again lets it go.
 * Nothing moves under the thumb: the button keeps its width whatever team is on it, and the page that uses this keeps its list at least a screen tall.
 * The page's own script holds the list and calls `narrow(line)` for each one; `LIST_FIND_JS` calls the page's `redraw()` after every change.
 */
import { esc, ICON } from "./ui";

export interface FindTeam { abbr: string; name: string; color: string }
/** Small letters, no accents, dots or apostrophes, so "doncic", "pj" and "deaaron" all find their man. */
export const plainKey = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.'’]/g, "");
const dot = (color: string) => `<i class="td" style="background:${esc(color)}"></i>`;

export function findBar(teams: FindTeam[]): string {
  const all = teams.slice().sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })), pick = (abbr: string, inner: string) => `<button type="button" data-pick="${esc(abbr)}" aria-pressed="${!abbr}">${inner}</button>`;
  return `<div class="lf"><label class="fd">${ICON.find}<input type="search" id="lq" placeholder="Player" aria-label="Find a player by name" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><button type="button" id="lx" aria-label="Clear the name" hidden></button></label><button type="button" class="lt" id="lt" data-sheet aria-haspopup="dialog"><span>All teams</span></button><template id="lc"><h3>Team</h3><div class="lg">${pick("", "All teams")}${all.map((t) => pick(t.abbr, dot(t.color) + esc(t.name))).join("")}</div></template></div>`;
}
/** `narrow(li)` is true for a line that stays: its `data-k` is the plain key, its `data-t` the team. `asked()` says whether anything is typed or picked. */
export const LIST_FIND_JS = `const lq=document.getElementById("lq"),lx=document.getElementById("lx"),lt=document.getElementById("lt"),lc=document.getElementById("lc");let team="",typed="";
const narrow=r=>(!team||r.dataset.t===team)&&(!typed||(" "+r.dataset.k).includes(" "+typed)),asked=()=>!!(typed||team);
if(lq){const read=()=>{typed=lq.value.trim().toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f.'’]/g,"").replace(/\\s+/g," ");lx.hidden=!lq.value;redraw()};
lq.addEventListener("input",read);lq.addEventListener("keydown",e=>{if(e.key==="Enter")lq.blur()});lx.addEventListener("click",()=>{lq.value="";read();lq.focus()});
when(document,"click",e=>{const b=e.target.closest?.("#sheet [data-pick]");if(!b)return;team=b.dataset.pick===team?"":b.dataset.pick;let on;for(const x of lc.content.querySelectorAll("[data-pick]")){const me=x.dataset.pick===team;x.setAttribute("aria-pressed",String(me));if(me)on=x}
lt.firstElementChild.innerHTML=on.innerHTML;lt.classList.toggle("on",!!team);document.querySelector("#sheet .grab").click();redraw()});if(lq.value)read()}`;
/** The box is the Stats tab's (`.fd`). */
export const FIND_BOX_CSS = `.fd{display:flex;align-items:center;gap:10px;height:48px;padding:0 14px;border-radius:14px;background:var(--pale);color:var(--mut)}.fd svg{flex:none}.fd input{all:unset;flex:1;min-width:0;height:48px;font:inherit;font-size:18px;color:var(--fg)}.fd input::placeholder{color:var(--mut)}.fd:focus-within{outline:2px solid var(--fg)}.fd input::-webkit-search-cancel-button{display:none}`;
export const LIST_FIND_CSS = `${FIND_BOX_CSS}.lf{display:flex;gap:8px;margin:12px 0 14px}.lf .fd{flex:1;min-width:0;padding-right:0}#lx{all:unset;flex:none;width:44px;height:48px;margin-left:-10px;cursor:pointer;position:relative}#lx[hidden]{display:block;visibility:hidden}#lx:before,#lx:after{content:"";position:absolute;left:15px;top:23px;width:14px;height:2px;border-radius:2px;background:var(--mut);transform:rotate(45deg)}#lx:after{transform:rotate(-45deg)}#lx:focus-visible{outline:2px solid var(--fg);outline-offset:-4px;border-radius:12px}
.lt{all:unset;box-sizing:border-box;flex:none;display:flex;align-items:center;justify-content:space-between;width:136px;height:48px;padding:0 14px;border-radius:14px;background:var(--pale);font-size:16px;cursor:pointer;touch-action:manipulation}.lt span{display:flex;align-items:center;white-space:nowrap}.lt:after{content:"";flex:none;width:7px;height:7px;border:solid var(--mut);border-width:0 2px 2px 0;transform:rotate(45deg);margin-top:-4px}.lt.on{font-weight:600}.lt:active{opacity:.55}.lt:focus-visible{outline:2px solid var(--fg)}.lt .td,.lg .td{width:11px;height:11px;border-radius:6px;flex:none;display:inline-block;margin-right:7px}
.lg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin:0 -6px}.lg button{all:unset;box-sizing:border-box;display:flex;align-items:center;height:44px;padding:0 6px 0 8px;border-radius:12px;font-size:16px;white-space:nowrap;color:var(--fg);cursor:pointer;touch-action:manipulation}.lg button:first-child{grid-column:1/-1}.lg button:active{opacity:.55}.lg button:focus-visible{outline:2px solid var(--fg)}.lg [aria-pressed=true]{background:var(--pale);font-weight:700}
@media(max-width:374px){.lt{width:124px;padding:0 12px}.lf .fd{padding-left:12px;gap:8px}.lg button{font-size:14px;padding:0 2px 0 4px}}`;
