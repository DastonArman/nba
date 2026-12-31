/**
 * The top of a page of numbers: one story on its team's color with a large drawing, then a few rows with a face, a title and the line it rests on.
 * Daston's pick "1. Poster and faces" for Team rankings and Season in chapters (Dec 31 2026), the shape he chose before for With and without, Most changed, Best players and Rim defense. It only draws: the rules that pick are each page's own.
 */
import { heroColors, poster, standing } from "./playerart";
import { esc } from "./ui";
import { typo } from "./posterpage";

export interface TopStory { /** which rule told it */ lesson: string; href: string; /** the man in the picture */ pid: number; /** ESPN's team id */ team: string; title: string; /** what the title rests on, whole */ under: string; /** the first story's two numbers, the large one last, each with what it counts */ nums?: [string, string][]; /** beside those numbers, instead of `under` */ note?: string }

/** A record or "39-point" is never cut at the end of a line. */
const whole = (s: string) => typo(s).replace(/\b\w+-\w+(?:-\w+)?\b/g, "<nobr>$&</nobr>");
function lead(s: TopStory): string {
  const c = heroColors(s.team), him = standing(s.pid, c.jersey, 190), n = s.nums?.length ? `<span class="ln">${s.nums.map(([a, b], i, l) => `<span><b${i === l.length - 1 ? ' class="bg"' : ""}>${esc(a)}</b><small>${whole(b)}</small></span>`).join("")}</span>` : "";
  return `<a class="ld${him ? "" : " no"}" href="${esc(s.href)}" style="background:${c.back};color:${c.ink}"><b class="lh">${whole(s.title)}</b><span class="lt">${n}<small>${whole(n ? s.note ?? s.under : s.under)}</small></span>${him ? `<span class="lp">${him}</span>` : ""}</a>`;
}
const row = (s: TopStory): string => `<a class="sr" href="${esc(s.href)}"><span class="fc">${poster({ pid: s.pid, team: s.team }, 56, true, true)}</span><span><b>${whole(s.title)}</b><small>${whole(s.under)}</small></span></a>`;
/** "" without a story. The page adds `STORY_PAGE_CSS` (src/changetable.ts). */
export const topStories = (l: TopStory[]): string => (l.length ? lead(l[0]) + l.slice(1).map(row).join("") : "");
