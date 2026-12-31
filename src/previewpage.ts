/**
 * The full preview of a game (`/game/ID/preview`), for someone who wants more than the reasons on the game's page: both stars, who should win and why, up to three questions that decide it, each beside the man it is about, and who is out.
 * Daston's picks, Dec 31 2026: "2. A page of its own", then "2. One page to read" over three posters ("the 3 posters design seemed like forcing it a bit to do posters since we do those a lot in the app but here it didn't work"), then "1. Questions".
 * Rules, never a model, and nothing is worked out here that has a home: who should win is `leadOf`, places at both ends `endPlace` and faces `behind` (src/gamebefore.ts), so the page can't disagree with the one it opens from; the questions are
 * `planOf`'s (src/gameplan.ts). The written read lends its expert quotes, and its points when a game has fewer than two questions.
 * Once a game starts the page says what was said before tip: the saved margin and questions, the read's own verdict and list. Tonight's strength is gone by then, so the question about offense or defense is too.
 */
import type { Ask, MenAsk, TeamAsk } from "./gameplan";
import { stillAsked } from "./gameplan";
import { behind, endPlace, facesOf, leadOf, pick, type G, type Man, type Tonight } from "./gamebefore";
import { shortHurt } from "./hurt";
import { FORECAST, lastName } from "./livepack";
import type { PreRead } from "./livepre";
import { manPage } from "./nametap";
import { hasPoster, heroColors, poster, standing } from "./playerart";
import { nick } from "./rows";
import { inShort, shortNames } from "./shortnames";
import { playingOf } from "./stars";
import { esc, typo } from "./ui";
import { voiceFace } from "./voiceface";

type S = "away" | "home";
const SIDES = ["away", "home"] as const, other = (s: S): S => (s === "home" ? "away" : "home"), R = Math.round, MOST = 3;
const N = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"], count = (n: number) => N[n] ?? String(n), and = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);
const own = (n: string) => `the ${n}${n.endsWith("s") ? "’" : "’s"}`;
/** A man whose absence a fan would name: worth two points a night, about a good starter. */
const KEY = 2, /** points per 100 possessions one end has to be better by before it is said, and before it is "much" */ BETTER = 1.5, MUCH = 5, /** and places */ APART = 4;
export interface Missing { pid: number | null; name: string; side: S; /** "torn ACL" */ what: string; /** certainly out */ out: boolean; worth: number }
export interface Asked { title: string; text: string; /** whose face stands beside it */ pid: number | null; side: S; /** the last names a quote about it would hold */ about: string[] }

/** Everyone a fan would miss, biggest first. */
export function missing(g: Pick<G, S>, t: Tonight): Missing[] {
  return SIDES.flatMap((side) => (t.now?.teams.find((x) => x.abbr === g[side].abbr)?.men ?? []).filter((m) => m.worth >= KEY && playingOf(m.avail) !== "playing").map((m) => ({ pid: m.pid ?? null, name: m.name, side, what: /trade/.test(m.what ?? "") ? "just traded" : shortHurt(m.what ?? "") || "", out: m.avail === "out", worth: m.worth }))).sort((a, b) => b.worth - a.worth);
}

/** Each end of tonight's teams, favorite first: how much better it is, and both places. */
function ends(g: Pick<G, S>, t: Tonight, s: S) {
  const d = t.now, us = d?.teams.find((x) => x.abbr === g[s].abbr), them = d?.teams.find((x) => x.abbr === g[other(s)].abbr);
  if (!d || d.teams.length !== 30 || !us || !them || [us.off, us.def, them.off, them.def].some((x) => x == null)) return null;
  const end = (k: "off" | "def", f: "fullOff" | "fullDef") => { const by = us[k]! - them[k]!, a = endPlace(d, us, us[k]!, f), b = endPlace(d, them, them[k]!, f); return { by, us: a, them: b, better: by >= BETTER && b - a >= APART, worse: by <= -BETTER && a - b >= APART }; };
  return { off: end("off", "fullOff"), def: end("def", "fullDef"), /** what tonight's absences take from their offense */ lost: (us.fullOff ?? us.off!) - us.off! };
}

/** The two or three sentences under the headline. */
export function because(g: Pick<G, S>, t: Tonight): string {
  const fav = leadOf(g, t.margin)?.fav ?? null, out = missing(g, t).filter((m) => m.out), gone = (s: S) => out.filter((m) => m.side === s), named = (l: Missing[]) => (l.length > 2 ? `${count(l.length)} key players` : and(l.map((m) => shortNames([m.name]).get(m.name)!)));
  // a star who may sit is said here too: he can stand large on top of the page
  const doubt = (s: S) => { const l = missing(g, t).filter((m) => !m.out && m.side === s); return l.length ? `${l.length > 2 ? `${count(l.length)[0].toUpperCase()}${count(l.length).slice(1)} more ${nick(g[s])}` : and(l.map((m) => shortNames([m.name]).get(m.name)!))} may not play${gone(s).length && l.length < 3 ? " either" : ""}.` : ""; };
  const without = (s: S) => [gone(s).length ? `The ${nick(g[s])} are without ${named(gone(s))}.` : "", doubt(s)].filter(Boolean).join(" ");
  if (!t.now) return t.said ?? "";
  // even, though one team is better at an end: the court is what makes up for it, and the page has to say so
  const h = ends(g, t, "home"), gap = h ? h.off.by + h.def.by : 0;
  if (!fav) return [gap <= -1 ? `The ${nick(g.away)} are ${gap <= -3 ? "" : "a little "}better tonight, but the ${nick(g.home)} are at home, so it’s about even.` : "The two teams are about even tonight.", ...SIDES.map(without).filter(Boolean)].join(" ");
  const dog = other(fav), e = ends(g, t, fav), home = fav === "home", D = nick(g[dog]);
  const does = !e ? [] : e.off.better && e.def.better ? ["are better at both ends"] : e.def.better ? [`defend ${e.def.by >= MUCH ? "much " : ""}better`] : e.off.better ? [`score ${e.off.by >= MUCH ? "much " : ""}more easily`] : [];
  const rest = !!t.b2b?.[dog] && !t.b2b[fav], more = [home && "play at home", rest && !home && `are rested, while the ${D} played last night`].filter((x): x is string => !!x);
  const first = does.length || more.length ? `They ${and([...does, ...more])}.` : "The two teams are close tonight.", mine = gone(fav), l = [first];
  if (mine.length) l.push(e && e.lost >= 3 && !e.off.better ? `But with ${named(mine)} out, their offense is ${e.off.worse ? "worse than" : "no better than"} ${own(D)}.` : `They have to do it without ${named(mine)}.`);
  if (doubt(fav)) l.push(doubt(fav));
  if (without(dog)) l.push(without(dog)); else if (e?.off.worse && !mine.length) l.push(`The ${D} have the better offense.`); else if (e?.def.worse) l.push(`The ${D} have the better defense.`);
  return l.join(" ");
}

const TEAM: Record<TeamAsk["k"], { /** of the team that does it, plural */ q: (us: string, them: string) => string; us: string; them: string }> = {
  "tp+": { q: (us) => `Do the ${us} shoot enough threes?`, us: "at shooting a lot of threes", them: "at keeping teams from shooting them" },
  "to+": { q: (us) => `Do the ${us} take care of the ball?`, us: "at avoiding turnovers", them: "at forcing them" }, "to-": { q: (us) => `Do the ${us} force turnovers?`, us: "at forcing them", them: "at avoiding them" },
  "ft+": { q: (us) => `Do the ${us} get to the line?`, us: "at getting free throws", them: "at keeping teams off the line" }, "ft-": { q: (us, them) => `Do the ${us} keep the ${them} off the line?`, us: "at not giving up free throws", them: "at getting them" },
  "or+": { q: (us) => `Do the ${us} get second chances?`, us: "at rebounding their own misses", them: "at stopping that" }, "or-": { q: (us, them) => `Do the ${us} keep the ${them} off the offensive glass?`, us: "at defensive rebounds", them: "at rebounding their own misses" },
};
/** The same question asked of the team in trouble. A question about what the favorite does best answers itself, so it is turned around: the Bucks, last at forcing turnovers, are the ones who have to do something about it. */
const TURNED: Record<TeamAsk["k"], { q: (us: string, them: string) => string; us: string; them: string; /** whose face */ face: string }> = {
  "tp+": { q: (us, them) => `Can the ${us} take threes away from the ${them}?`, us: "at keeping teams from shooting threes", them: "at shooting a lot of them", face: "defense" },
  "to+": { q: (us) => `Can the ${us} force turnovers?`, us: "at forcing them", them: "at avoiding them", face: "defense" }, "to-": { q: (us) => `Can the ${us} hold on to the ball?`, us: "at avoiding turnovers", them: "at forcing them", face: "to+" },
  "ft+": { q: (us, them) => `Can the ${us} keep the ${them} off the line?`, us: "at not giving up free throws", them: "at getting them", face: "defense" }, "ft-": { q: (us) => `Can the ${us} get to the line?`, us: "at getting free throws", them: "at keeping teams off the line", face: "ft+" },
  "or+": { q: (us, them) => `Can the ${us} keep the ${them} off the offensive glass?`, us: "at defensive rebounds", them: "at rebounding their own misses", face: "defense" }, "or-": { q: (us) => `Can the ${us} get second chances?`, us: "at rebounding their own misses", them: "at stopping that", face: "or+" },
};
/** What decides the game, at most three: the questions with a man in them first, then whether the favorite's better end tells. */
export function questions(g: G, t: Tonight): Asked[] {
  const gone = SIDES.flatMap((s) => t.now?.teams.find((x) => x.abbr === g[s].abbr)?.men ?? []), out: Asked[] = [], lead = leadOf(g, t.margin), fav = lead?.fav ?? null, best = fav ? pick(g, t).at(-1)?.rows[0] : undefined;
  // nobody stands beside two questions while the next man does it too
  const seen = new Set<number | null>(stillAsked(t.asks, gone).flatMap((a) => (a.k === "men" && a.men[0] ? [t.pids[a.men[0].id] ?? null] : []))), face = (k: string, s: S) => { const l = behind({ side: s, say: "", under: "", more: [], w: 0, k }, g, t)?.pids ?? [], pid = l.find((x) => !seen.has(x)) ?? l[0] ?? null; seen.add(pid); return pid; };
  for (const a of stillAsked(t.asks, gone)) {
    if (a.k === "men") { const m = manQ(a, g, t); if (m) out.push(m); continue; }
    const flip = a.k.endsWith("-") , s = flip ? other(a.side) : a.side, [me, it] = flip ? [a.r[1], a.r[0]] : a.r, w = TEAM[a.k], us = nick(g[s]), them = nick(g[other(s)]);
    if (s === fav && me < it) { const d = other(s), v = TURNED[a.k]; out.push({ title: v.q(them, us), text: `They are #${it} of 30 ${v.us}, and the ${us} #${me} ${v.them}.`, pid: face(v.face, d), side: d, about: [] }); continue; }
    out.push({ title: w.q(us, them), text: `They are #${me} of 30 ${w.us}, and the ${them} #${it} ${w.them}.${fav && s !== fav && best?.side === s && best.k === a.k ? ` It’s ${own(us)} best chance.` : ""}`, pid: face(a.k, s), side: s, about: [] });
  }
  const s: S = fav ?? "home", e = ends(g, t, s), end = e && (["def", "off"] as const).filter((k) => e[k].better || (!fav && e[k].worse)).sort((a, b) => Math.abs(e[b].by) - Math.abs(e[a].by))[0];
  if (e && end) {
    const x = e[end], y = e[end === "def" ? "off" : "def"], up: S = x.better ? s : other(s), down = other(up), U = nick(g[up]), D = nick(g[down]), hi = x.better ? x.us : x.them, lo = x.better ? x.them : x.us, same = !y.better && !y.worse, too = x.better ? y.better : y.worse, word = end === "def" ? "defense" : "offense", rest = end === "def" ? "offense" : "defense";
    const q = { title: end === "def" ? `Can the ${D} get stops?` : `Can the ${D} keep up on offense?`, text: `They are #${lo} of 30 on ${word} tonight, the ${U} #${hi}. ${same ? `The ${rest}s are about even, so this is where the ${U} can win it.` : too ? `The ${U} are better on ${rest} too.` : `The ${D} are better on ${rest}, so one of the two has to give.`}`, pid: face(end === "def" ? "defense" : "offense", down), side: down, about: [] };
    out.splice(Math.min(out.length, MOST - 1), 0, q);
  }
  return out.slice(0, MOST);
}
function manQ(a: MenAsk, g: G, t: Tonight): Asked | null {
  const called = shortNames([...a.men.map((m) => m.name), a.out.name]), y = called.get(a.out.name)!, m = a.men[0]; if (!m) return null;
  const up = a.n >= 3 && m.went != null && R(m.went) > R(m.avg), team = nick(g[a.side]), base = { pid: t.pids[m.id] ?? null, side: a.side, about: [m.name, a.out.name].map(lastName) };
  if (up) return { ...base, title: `Can ${m.name} keep this up?`, text: `He has scored ${R(m.went!)} a game for the ${team} in the ${count(a.n)} games without ${a.out.name}. He usually scores ${R(m.avg)}.` };
  return { ...base, title: `Who scores without ${y}?`, text: `The ${team} are missing his ${R(a.out.avg)} points a game. ${m.name} ${a.lead ? "is their best scorer left, at" : "averages"} ${R(m.avg)}${a.n >= 2 && m.went != null ? `, and has scored ${R(m.went)} in the ${count(a.n)} games without him` : ""}.` };
}

const day = (d: string) => new Date(`${d}T12:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
/** The page under its arrow. `when` = "Heat at Thunder, tonight at 8:00". `bare` = a visitor, who sees who said it and where, not the words. */
export function previewHtml(g: G, t: Tonight, read: PreRead | null, when: string, o: { bare?: boolean; /** for a game that has started: who was out, from the saved read */ out?: Missing[] } = {}): string {
  const pre = g.state === "pre", all = read ? [...read.out, ...read.regulars, ...read.players].map((x) => x.name) : [], say = (s: string) => inShort(s, all);
  // every star out or not drawn: the best man who can play
  const stand = (s: S): Pick<Man, "pid" | "name"> | undefined => { const pid = behind({ side: s, say: "", under: "", more: [], w: 0, k: "better" }, g, t)?.pids[0], m = t.men?.[g[s].id]?.find((x) => x.pid === pid); return m && standing(m.pid, heroColors(g[s].id).jersey, 170) ? m : undefined; };
  const men = SIDES.map((s) => facesOf(g, s, t).filter((m) => m.playing === "playing" || m.playing === "maybe").sort((a, b) => b.power - a.power).find((m) => standing(m.pid, heroColors(g[s].id).jersey, 170)) ?? stand(s)), names = shortNames(men.flatMap((m) => (m ? [m.name] : [])));
  const star = (m: Pick<Man, "pid" | "name">, s: S) => { const c = heroColors(g[s].id); return `<div style="background:${c.back};color:${c.ink}"><b>${manPage(m.pid, typo(names.get(m.name)!))}</b>${manPage(m.pid, standing(m.pid, c.jersey, 170))}</div>`; };
  const l = questions(g, t), used = new Set<unknown>();
  for (const w of read?.watch ?? []) if (l.length < 2 && !FORECAST.test(`${w.lead}. ${w.text}`) && !(w.chip === "Injury" && l.some((q) => q.about.length))) l.push({ title: say(w.lead), text: say(w.text), pid: null, side: "home", about: [] });
  const quote = (q: PreRead["takes"][number]) => { used.add(q); const pic = voiceFace(q.speaker, 48); return `<div class="vq">${pic}<span>“${typo(q.quote)}”<small>${typo(`${q.speaker}, ${q.show}, ${q.date}`)}</small></span></div>`; };
  const takes = (read?.takes ?? []).filter((q) => q.quote), about = (q: Asked) => (o.bare ? "" : takes.filter((x) => !used.has(x) && q.about.slice(0, 1).some((n) => x.quote.includes(n))).slice(0, 1).map(quote).join(""));
  const rows = l.map((q) => { const face = hasPoster(q.pid) ? manPage(q.pid, poster({ pid: q.pid, team: g[q.side].id }, 64, true, true)) : ""; return `<div class="pq${face ? "" : " no"}">${face}<div><h3>${typo(q.title)}</h3><p>${typo(q.text)}</p>${about(q)}</div></div>`; }).join("");
  const left = o.bare ? "" : takes.filter((q) => !used.has(q)).slice(0, 1).map(quote).join(""), shut = o.out ?? missing(g, t);
  const list = SIDES.map((s) => { const m = shut.filter((x) => x.side === s); return m.length ? `<h2>${m.every((x) => x.out) ? "Out" : "Out or in doubt"} for the ${esc(nick(g[s]))}</h2><div class="po${m.length === 4 ? " two" : ""}">${m.slice(0, 6).map((x) => `<span>${manPage(x.pid, poster({ pid: x.pid, team: g[s].id }, 64, true, true))}<b>${typo(x.name)}</b><small>${typo([x.what, x.out ? "" : "in doubt"].filter(Boolean).join(", "))}</small></span>`).join("")}</div>` : ""; }).join("");
  const lead = leadOf(g, t.margin)?.lead ?? "", sub = pre ? because(g, t) : say(read?.verdict ?? ""), src = [/tonight, the/.test(rows) ? "Places on offense and defense leave out everyone who can’t play tonight." : "", read?.stats_as_of ? `Numbers through ${day(read.stats_as_of)}.` : "", o.bare && takes.length ? `With what ${and([...new Set(takes.map((q) => q.speaker))])} said.` : ""].filter(Boolean).join(" ");
  if (!lead && !sub && !rows) return "";
  return `${men[0] && men[1] ? `<div class="pd">${star(men[0], "away")}${star(men[1], "home")}</div>` : ""}<p class="sub pw">${typo(pre ? when.replace(" vs ", " at ") : `What we said before tip. ${when}`)}</p><h1>${typo(lead || `${nick(g.away)} at ${nick(g.home)}`)}</h1>${sub ? `<p class="pl0">${typo(sub)}</p>` : ""}${rows ? `<h2>${pre ? "What decides it" : "What we asked"}</h2>${rows}` : ""}${left ? `<h2>What an expert says</h2>${left}` : ""}${list}${src ? `<p class="src">${typo(src)}</p>` : ""}`;
}
export const PREVIEW_CSS = `.pd{display:grid;grid-template-columns:1fr 1fr;gap:2px;margin:4px -18px 0}.pd>div{position:relative;height:214px;overflow:hidden;display:flex;justify-content:center;align-items:flex-end}.pd svg{display:block;flex:none}.pd b{position:absolute;left:18px;right:8px;top:12px;font-size:18px;z-index:1}.pd>div>a{flex:none}.pd a{color:inherit;text-decoration:none}.pw{margin:18px 0 0}.pw+h1{font-size:36px;line-height:1.08;margin:4px 0 10px;text-wrap:balance}.pl0{font-size:18px;line-height:1.45;color:var(--body);margin:0;max-width:none;text-wrap:pretty}
.pv1 h2{font-size:22px;letter-spacing:-.02em;margin:36px 0 8px}.pq{display:grid;grid-template-columns:64px minmax(0,1fr);gap:14px;padding:18px 0;border-top:1px solid var(--line)}.pq.no{grid-template-columns:minmax(0,1fr)}h2+.pq{border-top:0;padding-top:8px}.pq h3{font-size:18px;line-height:1.3;margin:0 0 4px;text-wrap:balance}.pq p{margin:0;font-size:16px;line-height:1.45;color:var(--body);text-wrap:pretty}.vq{display:flex;gap:12px;align-items:flex-start;margin-top:14px;font-size:16px;line-height:1.4;color:var(--body)}.vq svg{flex:none}.vq small{display:block;font-size:14px;color:var(--mut);margin-top:3px}
.po{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 8px;text-align:center}.po.two{grid-template-columns:repeat(2,minmax(0,1fr))}.po span{min-width:0;display:grid;grid-template-rows:subgrid;grid-row:span 3;justify-items:center}.po svg{display:block;margin:0 auto}.po b{display:block;font-size:14px;line-height:1.25;margin-top:6px;text-wrap:balance}.po small{display:block;margin-bottom:18px;font-size:14px;line-height:1.3;text-wrap:balance;color:var(--mut)}.pv1 .src{margin-top:10px}`;
