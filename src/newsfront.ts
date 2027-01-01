/**
 * The front of News: one tile for each section, always in the same order, each opening a page of its own (his picks, Dec 29 2026: "Tiles", then "All words" over tiles that shrink on a busy day and over
 * the biggest news on top; his asks: "make it more clear what different sections are" and "It can be responsive based on the content and inventory of stories and news at the time").
 * So the places never change and the amount does: a big story gets a face and its first sentence, a quiet day is a few plain lines, and a section with nothing in it has no tile.
 * It only draws. Which story comes first, who is hurt and what was said are decided in src/news.ts; words arrive here as HTML.
 */
import { DAILY, type Cover } from "./dailylion";
import { cutout, heroColors, poster, standing } from "./playerart";
import { mics, type Quoted } from "./pressquotes";
import { esc, typo } from "./ui";

/** From this size on a story is big news (src/bigstories.ts: a trade, a star hurt, a 40-point night), for a day and a half. */
export const BIG = 65, BIG_FOR = 1.5 * 86400_000;
const ROWS = 3, /** older than this it is only on the section's own page, unless there is nothing else */ RECENT = 2 * 86400_000;
export interface FrontStory { head: string; why: string; /** a picture `size` pixels wide */ art: (size: number) => string; size: number; at: number }
export interface Lion { /** YYYY-MM-DD */ day: string; head: string; cover?: Cover; /** yesterday's day of the week, while today's isn't written */ from?: string }
export interface FrontHurt { pid: number; team: string | null; name: string; what?: string; back: string; worth?: number }
/** The injuries on the tile: of everyone with a new report, the three biggest names, biggest first. Everyone else is one tap away, so this only has to say that injuries are in here (his pick "2. News only", Dec 31 2026). */
export const frontHurt = <T extends FrontHurt>(l: T[]): T[] => [...l].sort((a, b) => (b.worth ?? 0) - (a.worth ?? 0)).slice(0, ROWS);

/** The stories a tile has room for: up to three big ones, and plain lines up to three in all. At least one. */
export function frontStories(all: FrontStory[], now: Date): (FrontStory & { big: boolean })[] {
  const marked = all.map((s) => ({ ...s, big: s.size >= BIG && +now - s.at < BIG_FOR })), big = marked.filter((s) => s.big).slice(0, ROWS), rest = marked.filter((s) => !big.includes(s) && +now - s.at < RECENT).slice(0, Math.max(big.length === ROWS ? 1 : 0, ROWS - big.length));
  const keep = big.length + rest.length ? [...big, ...rest] : marked.slice(0, 1); return marked.filter((s) => keep.includes(s)).map((s) => ({ ...s, big: big.includes(s) }));
}
/** The first sentence of the line on why it matters: the rest is on the section's page. "Jr." ends no sentence. */
export const firstOf = (s: string) => { for (const m of s.matchAll(/[.!?]["”’]? (?=["“A-Z0-9])/g)) if (!/(?:\b(?:Jr|Sr|St|No|vs|Dr|Mr)|\b[A-Z])$/.test(s.slice(0, m.index))) return s.slice(0, m.index + m[0].length - 1); return s; };
/** The first quote short enough to read at a glance, or the shortest there is. */
export const frontQuote = (q: Quoted[]): Quoted | undefined => q.find((x) => x.text.length <= 110) ?? [...q].sort((a, b) => a.text.length - b.text.length)[0];

const lionTile = (l: Lion) => { const c = heroColors(l.cover?.team), him = standing(l.cover?.pid, c.jersey, 150); return `<a class="fl${him ? "" : " none"}" href="/brief/${l.day}" style="background:${c.back};color:${c.ink}"><span><b>${DAILY}${l.from ? `<i>from ${l.from}</i>` : ""}</b><strong>${typo(l.head.replace(/\.$/, ""))}</strong></span>${him}</a>`; };
const storyRow = (s: FrontStory & { big: boolean }, i: number) => { const art = s.big ? s.art(i ? 64 : 88) : ""; return s.big ? `<span class="f1"><span class="fw"><strong>${s.head}</strong>${s.why ? `<small>${s.why}</small>` : ""}</span>${art && `<span class="fa">${art}</span>`}</span>` : `<span class="fr"><span>${s.head}</span></span>`; };
const hurtLine = (h: FrontHurt) => `<span class="fr fh">${poster({ pid: h.pid, team: h.team }, 40, true, true)}<span>${typo(h.name)}${h.what ? `<small>${typo(h.what[0].toUpperCase() + h.what.slice(1))}</small>` : ""}</span><em>${esc(h.back)}</em></span>`;
const quoteTile = (q: Quoted) => { const c = heroColors(q.face?.team); return `<a class="ft fq" href="/news/said" style="background:${c.back};color:${c.ink}"><h2>What players said</h2><span class="fs"><span><q>${typo(q.text)}</q><small>${esc(q.who)}</small></span><span class="fm">${cutout(q.face ?? { pid: null }, c.jersey, 92)}${mics(c.back)}</span></span></a>`; };

export function newsFront(x: { lion: Lion | null; missed: string; stories: FrontStory[]; hurt: FrontHurt[]; /** how many are on the whole list */ all?: number; quotes: Quoted[]; /** this week’s idea as a tile, src/weekidea.ts */ idea?: string }, now: Date): string {
  const q = frontQuote(x.quotes);
  return `${x.lion ? lionTile(x.lion) : ""}${x.missed}${x.idea ?? ""}<a class="ft" href="/news/happened"><h2>What happened</h2>${frontStories(x.stories, now).map(storyRow).join("") || `<span class="fr"><span>No NBA stories in the last three days.</span></span>`}</a>
${x.hurt.length || x.all ? `<a class="ft" href="/hurt"><h2>Injuries</h2>${frontHurt(x.hurt).map(hurtLine).join("")}<span class="fr al"><span>Everyone who’s hurt${x.all ? `, ${x.all} players` : ""}</span></span></a>` : ""}${q ? quoteTile(q) : ""}`;
}
export const FRONT_CSS = `.fl,.ft{box-sizing:border-box;border-radius:18px;text-decoration:none;overflow:hidden;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.fl:active,.ft:active{opacity:.55}.ft{display:block;margin-top:10px;padding:14px 16px 6px;background:var(--pale)}.ft h2{margin:0;font-size:22px}
.fl{display:grid;grid-template-columns:minmax(0,1fr) 140px;min-height:214px;padding-left:16px;margin-top:14px}.fl>span{padding:16px 0}.fl b{display:block;font-size:16px;font-weight:600}.fl i{font-style:normal;font-weight:400;margin-left:8px}.fl strong{display:block;font-size:22px;line-height:1.16;letter-spacing:-.02em;margin-top:8px;text-wrap:pretty}.fl .st{align-self:end;justify-self:end;margin-right:-14px;display:block}.fl.none{display:block;min-height:0;padding-right:16px}
.fr{display:flex;align-items:center;gap:10px;min-height:52px;padding:5px 0;box-sizing:border-box;font-size:16px;line-height:1.25;font-weight:500}.fr>span{flex:1;min-width:0;text-wrap:pretty}.fr svg{flex:none}.fr+.fr,.f1+.fr,.fr+.f1,.f1+.f1{border-top:1px solid #d9dee6}
.f1{display:flex;align-items:center;gap:14px;padding:12px 0 14px}h2+.f1{padding-top:8px}.fw{flex:1;min-width:0}.fw strong{display:block;font-size:18px;line-height:1.24;letter-spacing:-.015em;font-weight:700;text-wrap:pretty}.ft small{display:block;font-size:14px;line-height:1.35;font-weight:400;color:var(--mut)}.fw small{color:var(--body);margin-top:4px}.fa{flex:none}.fa:has(.gl){width:112px}.fa svg{display:block}
.fh{min-height:58px;line-height:1.2}.fh em{font-size:14px;font-style:normal;font-weight:400;color:var(--body);text-align:right;max-width:112px}
.al{font-weight:600}.al:after{content:"";flex:none;width:8px;height:8px;border:solid currentColor;border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:4px}h2+.al{border-top:0}
.fq{padding-bottom:0}.fs{display:flex;align-items:flex-end;gap:10px}.fs>span:first-child{flex:1;min-width:0;padding:8px 0 16px;align-self:center}.fs q{quotes:"“" "”";display:block;font-size:18px;line-height:1.3;font-weight:600;text-wrap:pretty}.fq small{color:inherit;margin-top:6px}.fm{position:relative;flex:none;height:92px}.fm svg{display:block}.fm .mc{position:absolute;left:50%;bottom:0;margin-left:-32px}
.ft .nm{display:block;font-size:14px;font-weight:400;color:var(--mut)}.fl~.mb{padding:12px 16px 4px}
@media(max-width:374px){.fl{grid-template-columns:minmax(0,1fr) 96px}.fl strong{font-size:18px}.fl .st{margin-right:-44px}.fh{gap:8px;letter-spacing:-.03em}.fh svg{width:32px;height:32px}.fh em{max-width:74px}}`;
