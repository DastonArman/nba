/**
 * The pages of a season in chapters (src/chapters.ts, which works everything out): a team's whole season at /team/<abbreviation>/season, the newest chapter on the team's page, and all thirty teams at /stats/chapters.
 * The job: what has this team's season been so far, in a minute, for someone who hasn't followed it. Daston's picks, Dec 31 2026: posters, the newest on top; both faces with names while a star is out, whoever led them in color and the star in gray;
 * a tap opens a chapter's games UNDER its poster (over the slide-up card); one line on what comes next, on top; "1. Small" for the newest chapter on the team's page, up high; "1. All rows" for the thirty teams, then grouped by what is going on.
 */
import { STORY_PAGE_CSS } from "./changetable";
import { topStories, type TopStory } from "./topstories";
import { readLeague, readSeason, type Chapter, type Face, type LeagueRow, type TeamSeason } from "./chapters";
import type { Env } from "./ingest";
import { seasonHref, teamHref } from "./links";
import { backOn } from "./newshurt";
import { heroColors, poster, standing } from "./playerart";
import { clockCss, day, POSTER_CSS, POSTER_JS, top, typo } from "./posterpage";
import { back, emptyPage, goRows, nav, page } from "./ui";

/** The name of the view, on its tile and its page. */
export const CHAPTERS = "Season in chapters";
const MORE = `<svg width="9" height="15" viewBox="0 0 9 15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5l6 6-6 6"/></svg>`;
/** Behind a chapter without its star. */
const PALE = "#dfe4ea", INK = "#0c1220", GRAY = "#8a94a3";
/** A record never breaks at its dash. */
const say = (s: string) => typo(s).replace(/\b\w+-\w+\b/g, "<nobr>$&</nobr>");
const span = (c: Chapter, now: boolean) => (now ? `${day(c.a)} to now` : c.a === c.b ? day(c.a) : `${day(c.a)} to ${day(c.b)}`);

const rows = (c: Chapter) => `<div class="cg">${[...c.games].reverse().map(([id, n, home, opp, us, them, who, pts, out]) => `<a href="/game/${id}"><span class="d">${day(n)}</span><span>${home ? "" : "at "}${typo(opp)}</span><b${us > them ? "" : ' class="l"'}>${us > them ? "Won" : "Lost"} ${us}-${them}</b><small>${out ? `Without ${typo(out)}. ` : ""}${who ? `${typo(who)} scored ${pts}` : ""}</small></a>`).join("")}</div>`;
const figure = (f: Face, jersey: string, size: number, team: string, gray: boolean) => `<figure style="width:${size}px">${standing(f.pid, gray ? GRAY : jersey, size, gray) || poster({ pid: f.pid, team }, size, true, true)}<figcaption>${typo(f.name)}</figcaption></figure>`;
function chapter(c: Chapter, team: string, now: boolean): string {
  const h = heroColors(team), gone = c.kind === "out", deal = c.kind === "trade", n = c.w + c.l, two = gone || deal, men = c.on.length + c.off.length, size = gone ? (men > 2 ? 104 : 118) : men > 4 ? 62 : 74;
  const group = (head: string, l: Face[], gray: boolean) => (l.length ? `<div><b>${typo(head)}</b><span>${l.map((f) => figure(f, h.jersey, size, team, gray)).join("")}</span></div>` : "");
  const art = two ? `<div class="sf${gone ? " go" : ""}">${group(c.heads[0], c.on, false)}${group(c.heads[1], c.off, true)}</div>` : c.on[0] ? `<span class="sd">${standing(c.on[0].pid, h.jersey, 168)}</span>` : "";
  return `<details class="qc"><summary${two ? ' class="no"' : ""} style="background:${gone ? PALE : h.back};color:${gone ? INK : h.ink}"><h2>${typo(c.title)}</h2><small>${span(c, now)}</small><div><div class="rr">${c.w}-${c.l}</div><p>${say(c.text)}</p><span class="qm">${n > 1 ? `All ${n} games` : "The game"} ${MORE}</span></div>${art}</summary>${rows(c)}</details>`;
}
/** What comes next. A return is only said with a date: "weeks from Dec 14" can't be placed by anyone. */
export function nextLine(s: TeamSeason, now: Date): string {
  const x = s.next; if (!x) return ""; const when = x.note ? backOn({ c: x.note.c, lc: x.note.lc, ra: x.note.ra, status: x.note.status }, now) : "", under = x.under ?? (/^(?:No |Not |Next |Doubtful|Day to|Week to|Weeks|Months)/.test(when) ? "" : when);
  return under ? `<div class="nx">${poster({ pid: x.pid, team: s.id }, 56, true, true)}<span><b>${typo(x.title)}</b><small>${typo(under)}</small></span></div>` : "";
}
export function renderSeason(s: TeamSeason, now = new Date()): string {
  const one = s.ch.length === 1, next = nextLine(s, now);
  return `${top({ team: s.id, title: [s.nick], name: s.nick, right: `${s.w}-${s.l}`, under: one ? "One chapter so far this season" : `The season so far: ${s.w}-${s.l}`, art: "", cls: "tm", href: teamHref(s.abbr) })}${next || `<div class="up"></div>`}${s.ch.map((c, i) => chapter(c, s.id, i === s.ch.length - 1)).reverse().join("")}`;
}

/** The newest chapter on the team's page. */
/** A chapter without a star leaves "like a top 10 team" to the season page: the injury box right under this block ranks them without him, as an estimate, and the two read as a contradiction. */
export function chapterBlock(s: TeamSeason | null | undefined): string {
  const c = s?.ch[s.ch.length - 1]; if (!s || !c) return ""; const gray = c.kind === "out", men = (gray ? c.off : c.on).slice(0, 2);
  return `<a class="qb" href="${seasonHref(s.abbr)}"><span class="qt"><span class="qp${gray ? " g" : ""}">${men.map((f) => poster({ pid: f.pid, team: s.id }, 52, true, true)).join("")}</span><span><b>${typo(c.title)}</b><small>${span(c, true)}</small></span><strong>${c.w}-${c.l}</strong></span><span class="qx">${say(c.kind === "out" ? c.text.replace(/, (?:about )?like (?:a|an|one)\b[^.]*(?=\.)/, "") : c.text)}</span><span class="qm">The whole season ${MORE}</span></a>`;
}

/** Groups by what is going on, best record since then first (his pick "1. By what's going on", Dec 31 2026, over the newest change first, after "easier to understand and not as choppy": an injury, a trade and a streak took turns row by row). */
const GROUPS: [string, LeagueRow["kind"][]][] = [["Missing a star", ["out"]], ["A star is back", ["back"]], ["After a trade", ["trade"]], ["On a streak", ["run", "swing"]], ["After a streak", ["after"]], ["No injury or trade", ["start"]]];
/** A name, a date and a nickname are never cut in two. */
const whole = (s: string) => typo(s).replace(/(?<=[A-Z][a-z]+)(?<!\bWith(?:out)?) (?=[A-Z][a-z])/g, "\u00a0").replace(/\b([A-Z][a-z]{2}) (\d+)\b/g, "$1\u00a0$2").replace(/\b\w+-\w+\b/g, "<nobr>$&</nobr>");
const row = (t: LeagueRow) => `<a class="cr" href="${seasonHref(t.abbr)}"><span class="f${t.gray ? " g" : ""}">${poster({ pid: t.pid, team: t.id }, 48, true, true)}</span><span><b>${typo(t.nick)}</b><small>${whole(t.line)}</small></span><span class="r"><b>${t.w}-${t.l}</b><small>${t.was ? `${t.was} before` : "all season"}</small></span></a>`;
export const renderLeague = (l: LeagueRow[], told: TopStory[] = []): string => `<h1>${CHAPTERS}</h1>${topStories(told)}${GROUPS.map(([h, k]) => { const x = l.filter((t) => k.includes(t.kind)); return x.length ? `<h2 class="sh">${h}</h2>${x.map(row).join("")}` : ""; }).join("")}`;

const MORE_CSS = `.qm{display:flex;align-items:center;gap:7px;font-size:16px;font-weight:700}`;
export const BLOCK_CSS = `.qb{display:block;text-decoration:none;color:var(--fg);border-bottom:1px solid var(--line);margin:22px 0 20px;padding:0 0 16px;touch-action:manipulation}.qb:active{opacity:.55}.qt{display:grid;grid-template-columns:auto minmax(0,1fr) auto;column-gap:12px;align-items:center}.qt b{display:block;font-size:18px;line-height:1.25}.qt small{display:block;font-size:14px;color:var(--mut)}.qt strong{font-size:22px;font-weight:800;letter-spacing:-.02em;white-space:nowrap}.qx{display:block;font-size:16px;line-height:1.4;margin:10px 0 8px}.qp{display:flex}.qp svg+svg{margin-left:4px}.qp.g svg{filter:grayscale(1)}${MORE_CSS}@media(max-width:350px){.qp svg{width:40px;height:40px}}`;
const SEASON_CSS = `.hero.tm{height:auto;padding-bottom:20px}.up{margin-top:-20px}.nx{display:flex;gap:12px;align-items:center;padding:0 0 16px}.nx b{display:block;font-size:18px;line-height:1.25}.nx small{display:block;font-size:14px;color:var(--mut);margin-top:2px}
.qc{margin:0 -18px}.qc summary{list-style:none;cursor:pointer;touch-action:manipulation;padding:22px 18px 0;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) 150px;border-top:3px solid #fff}.qc summary::-webkit-details-marker{display:none}.qc summary:focus-visible{outline:3px solid var(--fg);outline-offset:-3px}.qc summary.no{grid-template-columns:minmax(0,1fr)}
.qc h2{grid-column:1/-1;font-size:28px;line-height:1.08;letter-spacing:-.03em;font-weight:800;margin:0;color:inherit;text-wrap:balance}.qc summary>small{grid-column:1/-1;font-size:14px;margin:6px 0 0;color:inherit}.rr{font-size:44px;font-weight:800;letter-spacing:-.04em;line-height:1;margin:16px 0 8px}.qc p{font-size:16px;line-height:1.4;margin:0 0 10px;color:inherit}.qc .qm{margin:0 0 22px}.qm svg{transition:transform .18s}.qc[open] .qm svg{transform:rotate(90deg)}
.sd{align-self:end;justify-self:end;display:flex;margin:0 -18px -6px 0}.sf{display:flex;justify-content:space-between;gap:12px;margin-top:-4px}.sf.go{justify-content:flex-start;gap:28px}.sf>div>b{white-space:nowrap;font-size:14px;font-weight:700}.sf>div>span{display:flex;gap:4px}.sf figure{margin:0;text-align:center}.sf figcaption{font-size:14px;line-height:1.25;margin:4px 0 16px}.sf svg{display:block}
.cg{padding:4px 18px 8px}.cg a{display:grid;grid-template-columns:58px 1fr auto;column-gap:8px;padding:11px 0;border-top:1px solid var(--line);color:var(--fg);text-decoration:none;font-size:16px;line-height:1.35;touch-action:manipulation}.cg a:active{opacity:.55}.cg a:first-child{border-top:0}.cg .d{color:var(--mut);font-size:14px;line-height:22px}.cg b{font-weight:700;font-variant-numeric:tabular-nums}.cg .l{font-weight:400}.cg small{grid-column:2/-1;font-size:14px;color:var(--mut)}
${MORE_CSS}@media(max-width:350px){.sf{gap:0 8px;flex-wrap:wrap}.sf.go{gap:0 12px}.sf figure,.sf svg{max-width:86px;height:auto}.qc summary:not(.no){grid-template-columns:minmax(0,1fr) 120px}}@media(prefers-reduced-motion:reduce){.qm svg{transition:none}}`;
const LEAGUE_CSS = `.sh{font-size:22px;margin:28px 0 8px}h1+.sh{margin-top:20px}.cr{display:grid;grid-template-columns:48px minmax(0,1fr) auto;gap:0 12px;align-items:center;padding:11px 0;border-top:1px solid var(--line);color:var(--fg);text-decoration:none;touch-action:manipulation}.cr:active{opacity:.55}.cr .f{display:flex}.cr .g{filter:grayscale(1)}.cr b{display:block;font-size:18px;font-weight:700;line-height:1.25}.cr small{display:block;font-size:14px;color:var(--mut);line-height:1.35;text-wrap:balance}.cr .r{text-align:right;white-space:nowrap}`;

export const seasonHtml = (s: TeamSeason, now = new Date()): Response => page(`${s.nick} season`, `${nav("none")}${renderSeason(s, now)}`, { css: POSTER_CSS + SEASON_CSS + clockCss(s.id), script: POSTER_JS, about: `The ${s.nick}’ season so far, in chapters` });
export const leagueHtml = (l: LeagueRow[], told: TopStory[] = []): Response => page(CHAPTERS, `${nav("stats")}${back("/stats", "Stats")}${renderLeague(l, told)}`, { css: (told.length ? STORY_PAGE_CSS : "") + LEAGUE_CSS, about: "What each team’s season has been about lately" });
export async function seasonPage(env: Env, abbr: string, now = new Date()): Promise<Response> {
  const s = await readSeason(env, abbr.toUpperCase(), now); return s ? seasonHtml(s, now) : emptyPage("Not yet", `${nav("none")}<h1>No chapters yet</h1><p class="sub">They start after a team’s first few games.</p>${goRows([teamHref(abbr), "The team’s page"], ["/stats", "Stats"])}`);
}
export async function chaptersPage(env: Env, now = new Date()): Promise<Response> {
  const d = await readLeague(env, now); return d?.rows.length ? leagueHtml(d.rows, d.told) : emptyPage(CHAPTERS, `${nav("stats")}<h1>${CHAPTERS}</h1><p class="sub">It starts after each team’s first few games.</p>${goRows(["/stats", "Stats"])}`);
}
