/**
 * The top of a page of numbers: one story on its team's color with a large drawing, then a few rows with a face, a title and the line it rests on.
 * Daston's pick "1. Poster and faces" for Team rankings and Season in chapters (Dec 31 2026), the shape he chose before for With and without, Most changed, Best players and Rim defense. It only draws: the rules that pick are each page's own.
 * NUMBERS ON A POSTER ARE TWO LINES LIKE A SMALL TABLE (his pick "1. Two lines", Dec 31 2026, over one big number, the change, and numbers in the sentence, after "The exact formatting of how you show different numbers in these posters I'm not in love with"): what they count on top, once, then a name and its number a line, bold where the title points. `twoLines` draws them, here and on the page of two teammates (src/pairpage.ts).
 */
import { STORY_PAGE_CSS } from "./changetable";
import { heroColors, poster, standing } from "./playerart";
import { esc } from "./ui";
import { typo } from "./posterpage";

export interface TopStory { /** which rule told it */ lesson: string; href: string; /** the man in the picture */ pid: number; /** ESPN's team id */ team: string; title: string; /** what the title rests on, whole */ under: string; /** the first story's two numbers */ nums?: Lines; /** the sentence over those numbers, instead of `under` */ note?: string }
export interface Lines { /** what both numbers count */ cap: string; /** whose or when, the number, and whether the title is about it */ rows: [string, string, boolean][] }


/** A record or "39-point" is never cut at the end of a line. */
const whole = (s: string) => typo(s).replace(/\b\w+-\w+(?:-\w+)?\b/g, "<nobr>$&</nobr>");
export const twoLines = (l: Lines): string => `<span class="qq">${l.cap ? `<small>${typo(l.cap)}</small>` : ""}${l.rows.map(([who, n, on]) => `<span class="qr${on ? " on" : ""}"><span>${whole(who)}</span><b>${esc(n)}</b></span>`).join("")}</span>`;
export const LINES_CSS = `.qq{display:block;font-variant-numeric:tabular-nums}.qq small{display:block;font-size:14px;line-height:1.3;margin-bottom:6px;text-wrap:balance}.qr{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:40px;border-top:1px solid color-mix(in srgb,currentColor 30%,transparent)}.qr:last-child{border-bottom:1px solid color-mix(in srgb,currentColor 30%,transparent)}.qr span{font-size:16px;line-height:1.2}.qr b{font-size:22px;font-weight:400;white-space:nowrap}.qr.on span,.qr.on b{font-weight:700}`;
/** For a page with these stories, in place of `STORY_PAGE_CSS`. */
export const TOP_CSS = `${STORY_PAGE_CSS}${LINES_CSS}.ld.nu{grid-template-columns:176px minmax(0,1fr);column-gap:12px}main h1+.ld{margin-top:16px}.nu .lh{text-wrap:balance}.lw{grid-column:1/-1;padding:8px 18px 0 0;font-size:16px;line-height:1.35;text-wrap:pretty}.nu .qq{padding:16px 0 20px}.nu .lp{justify-self:end;width:100%;max-width:190px}`;
export interface Lead { href: string; pid: number; team: string; title: string; /** the sentence over the numbers, or alone */ say?: string; nums?: Lines }
/** The large story on top of a page, the same on every page that opens with stories (his card "Yes, and match 5 more", Dec 31 2026). */
export function leadStory(s: Lead): string {
  const c = heroColors(s.team), him = standing(s.pid, c.jersey, 190), say = s.say ? whole(s.say) : "";
  return `<a class="ld${him ? "" : " no"}${s.nums ? " nu" : ""}" href="${esc(s.href)}" style="background:${c.back};color:${c.ink}"><b class="lh">${whole(s.title)}</b>${s.nums ? `${say ? `<span class="lw">${say}</span>` : ""}${twoLines(s.nums)}` : `<span class="lt"><small>${say}</small></span>`}${him ? `<span class="lp">${him}</span>` : ""}</a>`;
}
const lead = (s: TopStory): string => leadStory({ ...s, say: s.nums ? s.note ?? s.under : s.under });
const row = (s: TopStory): string => `<a class="sr" href="${esc(s.href)}"><span class="fc">${poster({ pid: s.pid, team: s.team }, 56, true, true)}</span><span><b>${whole(s.title)}</b><small>${whole(s.under)}</small></span></a>`;
/** "" without a story. The page adds `TOP_CSS`. */
export const topStories = (l: TopStory[]): string => (l.length ? lead(l[0]) + l.slice(1).map(row).join("") : "");
