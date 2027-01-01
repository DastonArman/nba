/**
 * One hurt player's card: what is wrong, when he may be back, games missed, his team's record without him and the newest report with its date. A tap on an injured player opens it anywhere on the site
 * (his ask, Dec 29 2026: "making injured players tappable to see their injury info", then his pick "That player" over everyone hurt in the game).
 * Nothing says that a name can be tapped: "I don't want it to be too noisy with those dashed line underlines everywhere" (the same day). A name crossed out or with a question mark already looks different.
 * The men and their numbers are src/hurtlist.ts's; this file only draws. A man who is out and not on that list (rest, a trade) stays plain text.
 */
import { normBare } from "../stats/src/links";
import { hurtIs } from "./hurt";
import { playerHref } from "./links";
import { backOn, whenSaid, type HurtNote } from "./newshurt";
import { poster } from "./playerart";
import { howOf } from "./tapopen";
import { esc, opens } from "./ui";

/** An injury he had earlier this season, as far as we kept the report. */
export interface Spell { what: string; from: string; to: string }
export interface HurtMan extends HurtNote { /** his team's short name */ nick: string; worth: number; /** the last night he played, "" when not this season */ last: string; missed: number; /** he played for another team earlier this season: the games here are this team's only */ moved?: boolean; /** his team's record without him and with him */ off: string; on: string; also: Spell[] }
/** The words a page uses: a contusion is a bruise. */
export const wrong = (c: string | null, lc?: string | null) => hurtIs(c, lc).replace(/\bcontusion\b/i, "bruise").replace(/ reasons$/, "");
export const ny = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
export const typo = (s: string) => esc(s).replace(/(^|[\s(])&quot;/g, "$1“").replace(/&quot;/g, "”").replace(/&#39;/g, "’");
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const day = (d: string) => new Date(`${/^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : d}T12:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
/** A record in fewer games than this says nothing (as on News). */
const SOME = 4;
/** `here` = a part of his own page, `row` = opened in place under his line: everything we know, without the face and name that stand there already; a bubble beside his face or name says only what is wrong, when he may return and what he has missed (his pick "1. Bubble by his face", Dec 31 2026), and the rest is one tap further, on his page. `news` = the story about him, on News (HTML). */
interface Extra { here?: boolean; row?: boolean; /** the bubble of the white label on his own page */ label?: boolean; /** his team's next game (`nextFor`), for where the page doesn't show it already: nobody knows by heart whether "Out until at least Jan 9" covers tonight (Daston, Dec 31 2026) */ next?: string; news?: { why: string; link: string } }
export function hurtCard(m: HurtMan, now: Date, visitor: boolean, extra: Extra = {}): string {
  const line = (k: string, v: string) => `<div class="hk"><span>${k}</span><b>${v}</b></div>`, said = `${m.c ?? ""}`.trim(), span = (s: Spell) => `${cap(s.what)}, ${day(s.from)}${s.to > s.from ? ` to ${s.to.slice(0, 7) === s.from.slice(0, 7) ? +s.to.slice(8) : day(s.to)}` : ""}`;
  // his face and name open his page, and no button says so: "it should be intuitive to tap his face ... or his name to go to his page, so you can simplify" (Dec 31 2026)
  const long = extra.here || extra.row, missed = m.missed ? `Has missed ${m.missed} game${m.missed > 1 ? "s" : ""} ${m.moved ? `with the ${esc(m.nick)}` : "this season"}.` : "Hasn’t missed a game yet.";
  const game = extra.next ? line(/^Playing now/.test(extra.next) ? `${esc(m.nick)} right now` : `${esc(m.nick)}${m.nick.endsWith("s") ? "’" : "’s"} next game`, typo(extra.next)).replace('"hk"', '"hk ng"') : "", report = said && m.ra ? (visitor ? line("Latest report", day(ny(m.ra))) : `<div class="hsay"><span>Latest report, ${day(ny(m.ra))}</span><p>${typo(said)}</p></div>`) : "";
  const what = typo(cap(wrong(m.c, m.lc))) || "No reason given", top = long ? `<p class="hwn">${what}. ` : `<a class="hch" href="${playerHref(m.espn)}">${poster({ pid: m.pid, team: m.team }, 52, true, true)}<span><b>${typo(m.name)}</b>${what}</span></a>`;
  // his label was the one place a tap did nothing: "I couldn't tap on the injry to see details from the player page" (Dec 31 2026). The rest stands under "His injury" on the same page
  if (extra.label) return `<p class="hwn">${what}. ${whenSaid(backOn(m, now), said)}</p>${game}${report}`;
  if (!long) return `${top}<p class="hwn">${whenSaid(backOn(m, now), said)}</p><p class="hwm">${missed}</p>`;
  return `${top}${whenSaid(backOn(m, now), said)}</p>${extra.news?.why ? `<p class="hwhy">${extra.news.why}</p>` : ""}${game}${line("Last played", m.last ? day(m.last) : m.moved ? `Not yet for the ${esc(m.nick)}` : "Not yet this season")}${line("Missed", m.missed ? `${m.missed} game${m.missed > 1 ? "s" : ""} ${m.moved ? `with the ${esc(m.nick)}` : "this season"}` : "No games yet")}${m.missed >= SOME && !extra.news ? line(`${esc(m.nick)} without him`, `${m.off}${m.last ? `<i>${m.on} with him</i>` : ""}`) : ""}${m.also.length ? `<div class="hsay"><span>Also hurt this season</span>${m.also.map((s) => `<p>${typo(span(s))}</p>`).join("")}</div>` : ""}${report}<div class="na">${extra.news?.link ?? ""}<a class="btn ghost" href="/ask#ask=${encodeURIComponent(`What's the latest on ${m.name}'s injury?`)}">Ask about it</a></div>`;
}

/** The first picture in a row leads to his page (`data-man`, src/nametap.ts). */
export const faced = (label: string, espn: string) => label.replace("<svg ", `<svg data-man="${playerHref(espn)}" `);
/** Makes `label` (HTML) the button that opens a man's card, by player_id or by name; a man we have no injury for comes back as he was. */
export type HurtTap = (who: number | string | undefined, label: string, cls?: string, extra?: Extra) => string;
export function hurtTap(men: HurtMan[], now: Date, visitor: boolean, /** a team's next game in words, by its abbreviation */ next: (abbr: string) => string | undefined = () => undefined): HurtTap {
  const by = new Map<number | string, HurtMan>(men.flatMap((m) => [[m.pid, m], [normBare(m.name), m]] as const));
  return (who, label, cls = "ij", extra) => { const m = who === undefined ? undefined : by.get(typeof who === "string" ? normBare(who) : who); if (!m) return label; const row = howOf(cls) === "f"; // a row opens under itself, and his face in it leads to his page
    return opens(cls, row ? faced(label, m.espn) : label, typo(m.name), hurtCard(m, now, visitor, { next: next(m.abbr), ...extra, row }), cls === "ij"); };
}
/** `.ij` = the name as something to tap that looks like the text it was, in the same place in every browser (a span, see `opens`). `:before` is the part a thumb can hit; the words lie over it, so on two lines of names each name still opens its own card. */
export const HURT_CARD_CSS = `.ij{all:unset;box-sizing:border-box;position:relative;cursor:pointer;-webkit-tap-highlight-color:transparent}.ij:before{content:"";position:absolute;z-index:1;inset:-5px -4px}.ij>*{position:relative;z-index:2}.ij:active{opacity:.55}.ij:focus-visible{outline:3px solid #2f6bff}#tb .hwn,.tfi .hwn{color:var(--fg);font-weight:600;margin:0}#tb .hwm{margin-top:2px;color:var(--mut)}.tfi .hwn,#tb .hwn:has(+.hk){margin-bottom:12px}.tfi .hwhy{margin:0 0 12px}
.hch{display:flex;gap:12px;align-items:center;margin-bottom:12px;text-decoration:none;color:var(--mut);font-size:16px;line-height:1.3}.hch svg{flex:none}.hch b{display:block;color:var(--fg);font-size:18px;font-weight:700}a.hch:active{opacity:.55}.hk{display:flex;justify-content:space-between;gap:16px;border-top:1px solid var(--line);padding:11px 0}.hk span,.hsay span{color:var(--mut)}.hk b{font-weight:600;text-align:right}.hk.ng b{white-space:nowrap}.hk i{display:block;font-style:normal;font-weight:400;color:var(--mut)}.hsay{border-top:1px solid var(--line);padding:11px 0}.hsay p,#tb .hsay p{margin:3px 0 0}.na{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}`;
