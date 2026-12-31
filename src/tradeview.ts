/** Draws what a big trade means (src/tradepage.ts): who went where, a poster for each team side by side, why each did it, whether it was worth it, what is next (his picks, Dec 31 2026). Every page is one argument, so the parts keep this order. */
import { et } from "./brief";
import { day } from "./posterpage";
import { goFace, manPage } from "./nametap";
import { heroColors, poster, standing } from "./playerart";
import { inShort, shortName } from "./shortnames";
import { savedTrade, stillPending, type Man, type Row, type Said, type Side, type TradePage, type Who } from "./tradepage";
import type { Env } from "./ingest";
import { caught } from "./log";
import { back, emptyPage, esc, goRows, nav, opens, page, typo } from "./ui";
import { voiceFace } from "./voiceface";

const face = (m: Man, z: number) => `<span class="tf">${goFace(m.pid, poster(m, z, true, true))}</span>`;
const picked = (year: string, z: number) => `<span class="tf tk" style="width:${z}px;height:${z}px">${esc(year)}</span>`;
const whoFace = (w: Who, z = 48) => (w.k === "man" ? face(w, z) : w.k === "pick" ? picked(w.year || "Pick", z) : `<span class="tf tk" style="width:${z}px;height:${z}px;background:${heroColors(w.team).back}"></span>`);
const row = (art: string, head: string, text: string, num = "") => `<div class="tr">${art}<div class="tx"><b>${head}</b><p>${text}</p></div>${num}</div>`;
const andList = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

/** "Agreed Tuesday, not official yet", and after a week the date. */
export function dealt(agreed: string, pending: boolean, now: Date): string {
  const d = et(new Date(agreed)).day, days = Math.round((Date.parse(et(now).day) - Date.parse(d)) / 86400_000), when = days < 1 ? "today" : days < 7 ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }) : day(d);
  return pending ? `Agreed ${when}, not official yet` : `Agreed ${when}`;
}
/** Whose trade it is: the best man in it, by the name we call him. */
export const tradeName = (p: TradePage): string => { const men = p.moves.flatMap((m) => m.men), star = men.find((m) => m.pid === p.sides[0].star.pid) ?? men[0]; return `The ${shortName(star.name)} trade`; };

function went(p: TradePage): string {
  const chip = (art: string, name: string) => `<span class="tc">${art}<em>${name}</em></span>`, n = p.moves.reduce((a, m) => a + m.men.length + m.picks.length, 0);
  return `<div class="tw${p.moves.length === 2 && n <= 5 ? "" : " tall"}">${p.moves.map((m) => `<div><small>${typo(m.nick)} get</small><span class="tg">${m.men.map((x) => chip(face(x, 44), manPage(x.pid, typo(shortName(x.name))))).join("")}${m.picks.map((x) => chip(picked(x.year, 44), esc(x.what))).join("")}</span></div>`).join("")}</div>`;
}
/** What an expert thinks of one team's side. Before the deal nobody could judge it, so it says how he felt about the idea. */
const stance = (s: Said, before: boolean) => `${typo(s.name)}${before ? { yes: " liked the idea", no: " wasn’t sold", mixed: " saw both sides" }[s.yes] : { yes: ": yes", no: ": no", mixed: ": not sure" }[s.yes]}`;

export function renderTrade(p: TradePage, pending: boolean, now: Date): string {
  const say = (s: string) => typo(inShort(s, p.names)), today = et(now).day, next = p.next.filter((x) => !x.until || x.until >= today);
  const rows = (l: Row[]) => l.map((r) => row(whoFace(r.who), say(r.head), say(r.text), r.num ? opens("tn2", `<b>${esc(r.num)}</b><small>${typo(r.unit!)}</small>`, typo(`${r.num} ${r.unit}`), `<p>${typo(r.means ?? "")}</p>`) : "")).join("");
  const side = (s: Side) => `<h2>Why the ${typo(s.nick)} did it</h2><h3>What they gain</h3>${rows(s.gain)}<h3>What could go wrong</h3>${rows(s.risk)}`;
  const block = (s: Side) => { const c = heroColors(s.team); return `<div style="background:${c.back};color:${c.ink}"><span class="tl2">${typo(s.nick)}, ${typo(s.when)}</span><b>${say(s.poster)}</b>${goFace(s.star.pid, standing(s.star.pid, c.jersey, 168))}</div>`; };
  const talk = p.talk.map((t) => `${p.talk.length > 1 || !p.before ? `<h3>For the ${typo(t.nick)}</h3>` : ""}${t.said.map((s) => row(`<span class="tf">${voiceFace(s.name, 48)}</span>`, stance(s, p.before), `${say(s.text)}${p.before ? ` (${day(s.day)})` : ""}`)).join("")}`).join("");
  const early = p.talk.flatMap((t) => t.said).length, lead = p.before ? `Experts haven’t talked about the deal yet. ${early === 1 ? "One had" : "Some had"} looked at a move like it before it happened.` : say(p.verdict);
  return `<div class="ttl">${back("/news/happened", "Back").replace("<a ", "<a data-any ")}<span class="tl2">${typo(tradeName(p))}</span><h1>${say(p.headline)}</h1>${p.question ? `<p class="tq">${say(p.question)}</p>` : ""}<p class="ts">${dealt(p.agreed, pending, now)}</p></div>
${went(p)}<div class="tp">${p.sides.map(block).join("")}</div>${p.sides.map(side).join("")}
${talk || (!p.before && lead) ? `<h2>So was it worth it?</h2><p class="tq">${lead}</p>${talk}` : ""}
${next.length ? `<h2>What’s next</h2>${next.map((x) => `<p class="tq">${say(x.text)}</p>`).join("")}` : ""}
<details class="td"><summary>Sources</summary><p>${p.sources.map((s) => (s.url && /^https:/.test(s.url) ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${typo(s.title)}</a>, ${typo(s.show)}, ${day(s.date)}` : `${typo(s.title)}, ${typo(s.show)}, ${day(s.date)}`)).join("<br>")}<br>Stats: PBPStats and Dunks &amp; Threes, as of ${day(et(new Date(p.asOf)).day)}.</p></details>`;
}
export const TRADE_CSS = `.ttl .tl2{margin-top:4px}.tl2{display:block;font-size:16px;font-weight:600}.ttl h1{font-size:28px;line-height:1.12;letter-spacing:-.02em;margin:2px 0 0;text-wrap:balance}.tq{margin:8px 0 0;font-size:16px;line-height:1.42;text-wrap:pretty}.ts{margin:8px 0 0;font-size:14px;color:var(--mut)}
.tw{display:flex;justify-content:space-between;padding:16px 0 18px}.tw small{display:block;font-size:14px;color:var(--mut);margin-bottom:8px}.tg{display:flex;gap:8px;flex-wrap:wrap}.tw>div+div{border-left:1px solid var(--line);padding-left:12px}.tc{display:block;min-width:46px}.tc em{display:block;white-space:nowrap;font-style:normal;font-weight:500;font-size:14px;line-height:1.2;letter-spacing:-.03em;text-align:center;margin-top:6px}.tc .tf{margin:0 auto}
.tw.tall{display:block}.tw.tall>div+div{border:0;padding:14px 0 0}.tw.tall .tg{gap:10px 14px}
.tf{display:block;flex:none;width:max-content}.tf svg{display:block}.tk{border-radius:50%;background:var(--pale);font-weight:700;font-size:14px;display:grid;place-items:center}
.tp{display:grid;grid-template-columns:1fr 1fr;margin:0 -18px}.tp>div{height:300px;position:relative;overflow:hidden;padding:18px 12px 0 18px}.tp b{display:block;font-size:22px;line-height:1.15;letter-spacing:-.02em;margin-top:6px;text-wrap:balance}.tp .st{position:absolute;bottom:0;left:50%;transform:translateX(-50%)}
.ttl~h2{font-size:22px;line-height:1.18;letter-spacing:-.02em;margin:30px 0 4px}.ttl~h3{font-size:14px;font-weight:600;color:var(--mut);margin:14px 0 0}
.tr{display:flex;gap:12px;align-items:center;padding:13px 0;border-bottom:1px solid var(--line)}.tx{flex:1;min-width:0}.tx b{display:block;font-size:16px;line-height:1.3;text-wrap:balance}.tx p{margin:2px 0 0;font-size:14px;line-height:1.38;color:var(--mut);text-wrap:pretty}
.tn2{all:unset;box-sizing:border-box;cursor:pointer;flex:none;width:92px;min-height:44px;text-align:right;-webkit-tap-highlight-color:transparent}.tn2:active{opacity:.55}.tn2:focus-visible{outline:2px solid var(--fg)}.tn2 b{display:block;font-size:18px;line-height:1.3}.tn2 small{display:block;font-size:14px;line-height:1.25;color:var(--mut)}
.td{margin-top:28px;font-size:16px;color:var(--mut)}.td summary{padding:10px 0}.td p{margin:4px 0 0;font-size:14px;line-height:1.7}.td a{color:var(--fg)}
@media(max-width:374px){.tn2{width:80px}.tp b{font-size:18px}.tw{display:block}.tw>div+div{border:0;padding:14px 0 0}.tg{gap:10px}}`;
export const tradeHtml = (p: TradePage, pending: boolean, now: Date): Response => page(tradeName(p), `${nav("news")}${renderTrade(p, pending, now)}`, { css: TRADE_CSS, link: p.headline, about: p.question });
export async function tradePage(env: Env, id: string, visitor: boolean, now = new Date()): Promise<Response> {
  const p = await savedTrade(env, +id, visitor); if (!p) return emptyPage("No trade here", `${nav("news")}<h1>There’s nothing on this trade yet</h1>${goRows(["/news/happened", "What happened"], ["/ask", "Ask about it"])}`);
  return tradeHtml(p, (await stillPending(env, p).catch(caught("trade page pending"))) ?? false, now);
}
