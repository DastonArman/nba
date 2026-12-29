/**
 * What a player's page (src/playerpage.ts) and a team's page (src/teampage.ts) share: the poster on top, three big numbers, the last five games, and quotes.
 * His pick "Poster" (Dec 28 2026) with three of five small changes ("345"): his name stays on top as you scroll, the block is the team's main color and never gray, and a hurt player is gray, not faded.
 * Left out by him the same day: a giant name behind the player, and a sentence saying what changed.
 */
import { textWidth } from "./charts";
import type { Said } from "./expertsay";
import type { BoxGame } from "./gamelog";
import { heroColors } from "./playerart";
import { topColor } from "./app";
import { nick } from "./rows";
import type { Avail } from "./livepack";
import { back, esc } from "./ui";

export const ord = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
export const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const avg = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
export const typo = (s: string) => esc(s).replace(/&#39;/g, "’");

/** What is wrong, from ESPN's note: "Cunningham (knee) has...". */
export const part = (note: string | null | undefined): string => { const m = /^[^()]{2,40}\(([a-z][a-z \-/]{2,24})\)/i.exec(note ?? ""); return m ? m[1].toLowerCase() : ""; };
/** His status as a word or two. `missed`: his team's games since he last played. A note about a game that is over says only that he missed it. */
export function statusOf(a: Avail | null, missed: number): { word: string; out: boolean } | null {
  if (a === null || a === "probable") return null;
  if (a === "out") return { word: "Out", out: true };
  if (a === "doubtful") return { word: "Doubtful", out: true };
  if (a === "unclear") return missed > 0 ? { word: "Out last game", out: true } : null;
  return { word: "Questionable", out: false };
}

/** The block of color on top, and the bar with the name that takes its place once it has scrolled away. `title` is HTML-free, one line each. `art` is drawn in the block. */
export function top(o: { team: string | null; title: string[]; name: string; right: string; under: string; art: string; cls: string; href: string }): string {
  const c = heroColors(o.team), size = Math.max(27, Math.min(46, Math.floor(280 / (Math.max(...o.title.map((t) => textWidth(t, 100, 700))) * 0.98 / 100))));
  // reached from many places, so the arrow goes to the one he came from (`data-any`, src/app.ts), and to `href` when there is none
  const arrow = back(o.href, "Back").replace("<a ", "<a data-any ");
  return `<div class="slim" style="background:${c.back};color:${c.ink}" aria-hidden="true">${arrow.replace("<a ", '<a tabindex="-1" ')}<b>${typo(o.name)}</b><span>${typo(o.right)}</span></div>
<div class="hero ${o.cls}${o.art ? "" : " none"}" style="background:${c.back};color:${c.ink}">${arrow}<h1 style="font-size:${size}px">${o.title.map(typo).join("<br>")}</h1><p>${o.under}</p>${o.art}</div>`;
}
/** The strip behind the phone's clock wears the team's color, and so does the name bar that slides in over it: the color never breaks at the clock (his pick "Team color stays", Dec 28 2026). */
export const clockCss = (team: string | null) => topColor(heroColors(team).back);
export const three = (x: [big: string, what: string, small: string][]) => `<div class="n3">${x.map(([n, l, s]) => `<div><b>${esc(n)}</b><span>${esc(l)}</span><small>${esc(s)}</small></div>`).join("")}</div>`;
export const against = (g: Pick<BoxGame, "home" | "oppShort">) => `${g.home ? "vs" : "at"} ${nick({ short: g.oppShort })}`;
/** The last five games, newest first, each opening its own page. */
export const gameTable = (games: BoxGame[], heads: string[], small: (g: BoxGame) => string, cells: (g: BoxGame) => string[]) =>
  games.length ? `<table class="gt"><tr><th scope="col"><h2>Last ${games.length > 1 ? `${games.length} games` : "game"}</h2></th>${heads.map((h) => `<th scope="col" class="n">${h}</th>`).join("")}</tr>${games.map((g) => `<tr><td><a href="/game/${esc(g.id)}">${typo(against(g))}<small>${small(g)}</small></a></td>${cells(g).map((c) => `<td class="n">${c}</td>`).join("")}</tr>`).join("")}</table>` : "";
export const saidHtml = (q: Said[]) => (q.length ? `<section class="says"><h2>What experts say</h2>${q.map((x) => `<div class="say"><p>“${typo(x.text)}”</p><span>${typo(x.who)}, ${typo(x.show)}, ${day(x.on)}</span></div>`).join("")}</section>` : "");

export const POSTER_CSS = `.hero{position:relative;margin:calc(-16px - env(safe-area-inset-top)) -18px 20px;padding:calc(20px + env(safe-area-inset-top)) 18px 0;height:calc(418px + env(safe-area-inset-top));overflow:hidden}.hero.none{height:auto;padding-bottom:22px}
.hero h1{line-height:1;font-weight:800;letter-spacing:-.045em;margin:6px 0 9px;position:relative;z-index:1;text-wrap:initial}.hero p{margin:0;font-size:16px;font-weight:600;line-height:1.5;position:relative;z-index:1}.hero p a{display:inline-block;padding:9px 0;margin:-9px 0;text-decoration-thickness:1px}.hero .back{color:inherit;position:relative;z-index:2}.hero.one>.st{position:absolute;right:-34px;bottom:0}.st{display:block}.hurt{filter:grayscale(1)}
.slim{position:fixed;z-index:4;top:0;left:0;right:0;padding:calc(3px + env(safe-area-inset-top)) max(18px,calc(50vw - 302px)) 0;height:calc(53px + env(safe-area-inset-top));display:flex;align-items:center;gap:4px;visibility:hidden;opacity:0;transform:translateY(-8px);transition:opacity .18s,transform .18s,visibility .18s}.slim.on{visibility:visible;opacity:1;transform:none}.slim .back{margin:0 0 0 -12px;flex:none;color:inherit}.slim b{font-size:18px;letter-spacing:-.01em;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.slim span{font-size:15px;white-space:nowrap}
@media(display-mode:standalone){.slim{padding-top:calc(12px + env(safe-area-inset-top));height:calc(62px + env(safe-area-inset-top))}}
.n3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 6px}.n3 b{display:block;font-size:42px;line-height:1;letter-spacing:-.045em;font-weight:800}.n3 span{display:block;font-weight:600;font-size:16px;margin-top:4px}.n3 small{display:block;font-size:14px;line-height:1.3;color:var(--mut)}.note{font-size:14px;color:var(--mut);margin:8px 0 0}
.gt{margin-top:26px}.gt th{vertical-align:bottom}.gt h2{margin:0;color:var(--fg)}.gt td{font-size:17px;padding:0 8px 0 0}.gt .n{width:52px;white-space:nowrap}.gt td a{display:block;padding:10px 0;text-decoration:none;font-weight:600}.gt td a:active{opacity:.55}.gt small{display:block;font-size:14px;font-weight:400;color:var(--mut)}.gt em{font-style:normal;font-size:14px;font-weight:400;background:var(--pale);border-radius:6px;padding:1px 7px;margin-left:3px;white-space:nowrap}
.say{padding:12px 0;border-top:1px solid var(--line)}.says h2+.say{border-top:0;padding-top:4px}.say p{margin:0;font-size:18px;line-height:1.35;font-weight:600;letter-spacing:-.01em;text-wrap:pretty}.say span{display:block;font-size:14px;color:var(--mut);margin-top:4px}
@media(min-width:677px){.hero{border-radius:0 0 24px 24px}}@media(max-width:350px){.n3{gap:4px}.n3 b{font-size:35px}.n3 small{letter-spacing:-.025em}.gt .n{width:44px}}`;
/** The name bar shows once the block's title has gone under the top of the screen. */
export const POSTER_JS = `{const h=document.querySelector(".hero h1"),s=document.querySelector(".slim");if(h&&s){const go=()=>{const on=h.getBoundingClientRect().bottom<50;if(on!==s.classList.contains("on")){s.classList.toggle("on",on);s.setAttribute("aria-hidden",String(!on));s.querySelector("a").tabIndex=on?0:-1}};when(window,"scroll",go);when(window,"pageshow",go);go()}}`;
