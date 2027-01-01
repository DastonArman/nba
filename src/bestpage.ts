/**
 * Best at each skill (/stats/best): a poster a skill with the best man, one line of proof and the next two, and a page for each skill (his picks, Dec 31 2026: "1. A poster a skill", then "3. With the next two", over one line alone, two lines of numbers and two columns).
 * The lists are src/bestat.ts, the experts' part src/bestsaid.ts. Protecting the rim has its page already (/stats/rim), so its poster opens that. A skill nobody can be named for has no poster.
 */
import { ADDED, notesNow, isFresh, type Note, type Skill } from "./bestsaid";
import { guardsNow, passers, readBestAt, type Avg, type BestAt, type Face } from "./bestat";
import type { Env } from "./ingest";
import { playerHref } from "./links";
import { heroColors, poster, standing } from "./playerart";
import { day, ord, typo } from "./posterpage";
import { readRim, type Rim } from "./rim";
import { plainName, shortName, shortNames } from "./shortnames";
import { voiceFace } from "./voiceface";
import { topStories, TOP_CSS, type Lines, type TopStory } from "./topstories";
import { back, emptyPage, goRows, nav, page, tapNote } from "./ui";
import type { Tile } from "./statspage";

export const TITLE = "Best at each skill";
const PAGE: Record<Skill, { slug: string; label: string; title: string }> = {
  shooting: { slug: "shooting", label: "Shooting", title: "Best shooters" }, passing: { slug: "passing", label: "Passing", title: "Best passers" }, guarding: { slug: "guarding", label: "Guarding the ball", title: "Best at guarding the ball" },
  own: { slug: "own-shot", label: "Getting his own shot", title: "Best at getting his own shot" }, finishing: { slug: "finishing", label: "Finishing at the rim", title: "Best at finishing at the rim" } };
const FIVE = 5;
const short = (men: { name: string }[]) => { const s = shortNames(men.map((m) => m.name)); return (m: { name: string }) => s.get(m.name) ?? m.name; };
/** Under a poster there is room for one word a man, and his face stands beside it. */
const oneWord = (m: { name: string }) => { const s = shortName(m.name); return s === m.name || s.includes(" ") ? plainName(m.name).split(" ").pop()! : s; };
const fill = (s: string, f: Face, a: Avg) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(k === "age" ? f.age : k === "selfAvg" ? a.self3 : f.n[k as keyof Face["n"]]));

/** Today's men for a skill, best first, and what the experts say about each. */
export function menOf(d: BestAt, k: Skill, now: Date): { men: Face[]; notes: Map<string, Note> } {
  if (k === "guarding") { const men = guardsNow(d, now); return { men, notes: notesNow(k, (n) => men.find((m) => m.name === n)?.abbr, now) }; }
  const list = d.lists[k], notes = notesNow(k, (n) => list.find((m) => m.name === n)?.abbr, now);
  const men = (k === "passing" ? passers(list, [...notes.values()].filter((x) => x.top).map((x) => x.man)) : list).slice(0, FIVE);
  for (const [name, x] of notes) if (x.first && men[0]?.name !== name) notes.delete(name);
  return { men, notes };
}
/** The rule's own words, for a man no expert line stands for. */
function plain(k: Exclude<Skill, "guarding">, f: Face, d: BestAt): [title: string, say: string] {
  const n = f.n, a = d.avg, most = n.astPts >= +a.astPts.toFixed(1);
  if (k === "shooting") return [`${f.name} makes ${n.p3}% of his threes`, `On ${n.a3} a game. The average is ${a.p3}%.`];
  if (k === "finishing") return [`${f.name} makes ${n.pr}%`, `On ${n.ar} tries a game at the rim. The average is ${a.pr}%.`];
  if (k === "own") return [`${f.name} makes his own chances`, `${n.own} points a game without a teammate’s pass, ${n.own2} of them on twos.`];
  return most ? [`${f.name}’s passes lead to the most points`, `${Math.round(n.astPts)} points a game. ${n.astRim} of his ${n.ast} assists set up a shot at the rim.`] : [`${f.name} finds the open man`, `${n.ast} assists a game, ${n.astRim} of them for a shot at the rim.`];
}
/** The first man at each skill and one line on him, for a search ("best shooters"). */
export const firstAt = (d: BestAt, now: Date): { href: string; espn: string; line: string; under: string }[] => (Object.keys(PAGE) as Skill[]).flatMap((k) => {
  const f = menOf(d, k, now).men[0]; if (!f) return []; const [line, under] = k === "guarding" ? [`${f.name} is first`, "Named most by our top experts"] : plain(k, f, d);
  return [{ href: `/stats/best/${PAGE[k].slug}`, espn: f.espn, line, under }]; });
/** The large story's two numbers. */
function nums(k: Skill, m: Face[], d: BestAt, nm: (m: Face) => string): Lines | undefined {
  const [x, y] = m, a = d.avg, against = (cap: string, v: string, other: string, o: string): Lines => ({ cap, rows: [[nm(x), v, true], [other, o, false]] });
  if (k === "shooting") return against("3P% this season", `${x.n.p3}%`, "Average", `${a.p3}%`);
  if (k === "finishing") return against("FG% at the rim", `${x.n.pr}%`, "Average", `${a.pr}%`);
  if (k === "own") return y && against("Points a game without a teammate’s pass", x.n.own.toFixed(1), nm(y), y.n.own.toFixed(1));
  if (k === "passing") return against("Assists a game", String(x.n.ast), x.center ? "Average center" : "Average player", String(Math.round(x.center ? a.astC : a.ast)));
  return undefined;
}
const HOW: Record<Skill, [short: string, rest: string]> = {
  shooting: ["Ranked by what their threes add per game", "How many more threes he makes than an average shooter would on the same tries, for each game he plays. The last two seasons count too, because one season of threes says too little."],
  finishing: ["Ranked by what they add at the rim per game", "How many more shots at the rim he makes than an average player would on the same tries, for each game he plays. The last two seasons count a little too."],
  own: ["Ranked by points without a pass", "Points a game from baskets no teammate got an assist on. Free throws aren’t in it."],
  passing: ["Our numbers pick the group, experts the order", "Ben Taylor’s passer rating, an estimate from the box score, puts the same few men on top however we count it, but not in the same order. So the ones our top experts talk about come first."],
  guarding: ["This list is only what experts say", "No public number measures this well. These are the men our top experts name for it, the most named first."] };

/** Who said what is on the page, and when: one tap away. */
const sources = (k: Skill, men: Face[], notes: Map<string, Note>) => { const l = men.flatMap((m) => { const x = notes.get(m.name); return x ? [`${m.name}: ${x.who.map(([p, on]) => `${p} (${day(on)})`).join(", ")}`] : []; }); return l.length ? ` The experts’ part comes from these. ${l.join(". ")}.` : ""; };

/** One skill's page, without the frame. */
export function renderSkill(d: BestAt, k: Skill, now: Date): string {
  const { men, notes } = menOf(d, k, now), nm = short(men); if (!men.length) return "";
  const told = men.map((f, i): TopStory => { const note = notes.get(f.name), [title, say] = note ? [fill(note.title, f, d.avg), fill(note.say, f, d.avg)] : k === "guarding" ? [f.name, ""] : plain(k, f, d);
    return { lesson: "", href: playerHref(f.espn), pid: f.pid, team: f.team, title, under: say, ...(i ? {} : { note: say, nums: nums(k, men, d, nm) }) }; });
  let more = "";
  if (k === "shooting") {
    const x = ADDED.shooting, at = x ? d.lists.shooting.findIndex((m) => m.name === x.man) : -1, f = d.lists.shooting[at];
    if (x && at >= FIVE && f.abbr === x.team && isFresh([x.day], now)) more += `<h2 class="t2">Just off our list</h2><a class="sr" href="${playerHref(f.espn)}"><span class="fc">${voiceFace(x.person, 56)}</span><span><b>${typo(`${x.person}: ${x.man}`)}</b><small>${typo(`He is ${ord(at + 1)} by our numbers. ${x.say}`)}</small></span></a>`;
    const [a, b] = d.lists.mid; if (a && b && a.pid !== men[0].pid) { const s = short([a, b]); more += `<h2 class="t2">From mid-range it’s someone else</h2><a class="sr" href="${playerHref(a.espn)}"><span class="fc">${poster(a, 56, true, true)}</span><span><b>${typo(`${s(a)}, then ${s(b)}`)}</b><small>${typo(`${s(a)} makes ${a.n.pmLong}% of his mid-range shots over three seasons. The average player makes ${d.avg.pm}%.`)}</small></span></a>`; }
  }
  return `<h1>${PAGE[k].title}</h1>${topStories(told)}${more}<div class="bh">${tapNote(HOW[k][0], "How this list is made", `${HOW[k][1]}${sources(k, men, notes)}${k !== "guarding" && d.through ? ` Numbers through ${day(d.through)}.` : ""}`)}</div>`;
}

interface Poster { href: string; label: string; title: string; say: string; men: { pid: number; name: string; team: string }[] }
/** "a fifth fewer shots": a share in words when it is close to one people say. */
const fewer = (share: number) => { const w = ([[1 / 3, "a third"], [1 / 4, "a quarter"], [1 / 5, "a fifth"]] as const).find(([v]) => Math.abs(share - v) < 0.02); return w ? w[1] : `${Math.round(100 * share)}%`; };
/** The posters, in his order on the picked picture. */
export function postersOf(d: BestAt, rim: Rim | null, now: Date): Poster[] {
  const href = (k: Skill) => `/stats/best/${PAGE[k].slug}`, one = (k: Skill, words: (f: Face, n: string, note?: Note) => [string, string]): Poster[] => { const { men, notes } = menOf(d, k, now), l = men.slice(0, 3); if (l.length < 3) return []; const [title, say] = words(l[0], short(l)(l[0]), notes.get(l[0].name)); return [{ href: href(k), label: PAGE[k].label, title, say, men: l }]; };
  const r = rim?.men.slice(0, 3) ?? [], c = r[0], gone = c ? 1 - c.on.att / c.off.att : 0, a = d.avg;
  return [
    ...one("shooting", (f, n) => [(f.age ?? 0) >= 35 ? `${n}, still, at ${f.age}` : `${n} is the best shooter`, `${f.n.p3}% from three. The average is ${a.p3}%.`]),
    ...(r.length === 3 ? [gone >= 0.15 ? { href: "/stats/rim", label: "Protecting the rim", title: `${short(r)(c)} scares shots away`, say: `Teams try ${fewer(gone)} fewer shots at the rim.`, men: r } : { href: "/stats/rim", label: "Protecting the rim", title: `${short(r)(c)} shuts the rim down`, say: `Teams make ${Math.round(c.on.fg)}% there with him, ${Math.round(c.off.fg)}% without.`, men: r }] : []),
    ...one("passing", (f, n) => [f.center ? `${n}, from center` : `${n} sees everyone`, `${f.n.ast} assists a game.`]),
    ...one("guarding", (f, _, note) => [`The experts say ${f.name}`, note?.short ?? ""]),
    ...one("own", (f, n) => [`${n} doesn’t need a pass`, `${Math.round(f.n.own)} points a game without one.`]),
    ...one("finishing", (f, n) => [`${n} makes ${f.n.pr}% there`, `The average is ${a.pr}%. He takes ${f.n.ar} a game.`]),
  ];
}
function draw(p: Poster): string {
  const [x, ...next] = p.men, c = heroColors(x.team);
  return `<a class="bp" href="${p.href}" style="background:${c.back};color:${c.ink}"><small>${p.label}</small><h2>${typo(p.title)}</h2><p>${typo(p.say)}</p><span class="nx"><span>Then</span>${next.map((m) => `<span class="nm">${poster(m, 32, true, true)}${typo(oneWord(m))}</span>`).join("")}</span><i>${standing(x.pid, c.jersey, 128)}</i></a>`;
}
const CSS = `.bs{display:grid;gap:10px;margin-top:14px}.bp{position:relative;display:block;height:200px;box-sizing:border-box;padding:14px 16px;border-radius:18px;overflow:hidden;text-decoration:none}.bp small{display:block;font-size:14px;font-weight:600;line-height:18px}.bp h2{font-size:22px;line-height:1.15;letter-spacing:-.02em;margin:6px 0 0;max-width:205px;text-wrap:balance}.bp p{font-size:14px;line-height:1.3;margin:6px 0 0;max-width:200px;text-wrap:pretty}
.bp i{position:absolute;right:0;bottom:-7px;line-height:0}.bp i svg{display:block}.nx{position:absolute;z-index:1;left:16px;bottom:12px;display:flex;gap:10px;align-items:center;font-size:14px}.nm{display:flex;align-items:center;gap:6px;white-space:nowrap}.nm svg{display:block;flex:none;border-radius:50%;box-shadow:0 0 0 2px #fff}`;
const SKILL_CSS = `${TOP_CSS}.t2{margin:30px 0 4px}.bh{margin-top:18px}.ld:not(.nu) .lt{padding-top:10px}.ld:not(.nu) .lt small{font-size:16px;line-height:1.35}`;

export const bestHtml = (d: BestAt, rim: Rim | null, now: Date): Response => page(TITLE, `${nav("stats")}${back("/stats", "Stats")}<h1>${TITLE}</h1><div class="bs">${postersOf(d, rim, now).map(draw).join("")}</div>`, { css: CSS, about: "The best shooter, passer, defender and more" });
export const skillHtml = (d: BestAt, k: Skill, now: Date): Response | null => { const h = renderSkill(d, k, now); return h ? page(PAGE[k].title, `${nav("stats")}${back("/stats/best", TITLE)}${h}`, { css: SKILL_CSS, about: "Who stands out, and why" }) : null; };
/** `slug`: what follows /stats/best/, "" for the front. */
export async function bestPage(env: Env, slug = "", now = new Date()): Promise<Response> {
  const k = (Object.keys(PAGE) as Skill[]).find((x) => PAGE[x].slug === slug), [d, rim] = await Promise.all([readBestAt(env, now), slug ? null : readRim(env, now)]);
  const r = d ? (slug ? k && skillHtml(d, k, now) : bestHtml(d, rim, now)) : null;
  return r || (slug && !k ? emptyPage("Not a skill", `${nav("stats")}<h1>We don’t rank that</h1>${goRows(["/stats/best", TITLE], ["/stats", "Stats"])}`) : emptyPage(TITLE, `${nav("stats")}<h1>${TITLE}</h1><p class="sub">It starts once the season has enough games.</p>${goRows(["/stats", "Stats"])}`));
}
/** Its tile on Stats: the best shooter, the man the page opens with. */
export const bestTile = (d: BestAt | null, star: (m: { pid: number; team: string }) => Pick<Tile, "picture" | "back" | "ink">): Tile[] => { const m = d?.lists.shooting[0]; return m ? [{ title: TITLE, href: "/stats/best", ...star(m) }] : []; };
