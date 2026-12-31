/**
 * What the injury list comes to: who misses most, the newest big name hurt, who loses without a star, who keeps winning. On top of /hurt (Daston's pick "1. Poster and faces", Dec 31 2026).
 * Rules, never a model. Places are `placesHurt` (src/injurycost.ts), when a man is back is `backOn`, records are the list's own, so nothing here can disagree with a man's card or his team's page.
 * It never says that a team loses "because" he is out. A man in doubt isn't called out.
 */
import { hurtShort } from "./hurt";
import type { HurtMan } from "./hurtcard";
import { placesHurt } from "./injurycost";
import { playerHref, teamHref } from "./links";
import { backOn } from "./newshurt";
import { ord } from "./rankings";
import { shortNames } from "./shortnames";
import type { TeamsNow } from "./teamsnow";
import type { TopStory } from "./topstories";

/** Points a game a man is worth to be news; games missed before a record without him says anything; places a team has to fall. */
export const BIG = { worth: 2, games: 8, fall: 5 } as const;
const share = (r: string) => { const [w, l] = r.split("-").map(Number); return w + l ? w / (w + l) : 0; }, games = (r: string) => r.split("-").reduce((a, b) => a + +b, 0);
/** What `backOn` says, as a sentence. */
export function backSaid(b: string): string {
  if (b === "Day to day") return "He is day to day."; if (b === "No date yet") return "No date for his return yet."; if (b === "Next season") return "He is out for the season.";
  if (/^Maybe /.test(b)) return `He may play ${b.slice(6)}.`; if (/^Likely /.test(b)) return `He will likely play ${b.slice(7)}.`; if (/^Doubtful /.test(b)) return `He is doubtful for ${b.slice(9)}.`; if (/^Not /.test(b)) return `He won’t play ${b.slice(4)}.`;
if (b === "Week to week") return "He is week to week."; if (b === "All-Star or later") return "He is out until at least the All-Star break.";
  const long = /^(Weeks|Months) from /.exec(b); if (long) return `He is out for ${long[1].toLowerCase()}.`; if (/ or later$/.test(b)) return `He is out until at least ${b.slice(0, -9)}.`;
  return `He should be back ${/^[A-Z][a-z]{2} \d/.test(b) ? b.replace(/^(.*) to /, "between $1 and ") : `in ${b[0].toLowerCase()}${b.slice(1)}`}.`;
}
export function hurtStories(men: HurtMan[], teams: TeamsNow | null, now: Date): TopStory[] {
  const out: TopStory[] = [], led = new Set<string>(), short = (m: HurtMan) => shortNames([m.name]).get(m.name) ?? m.name, back = (m: HurtMan) => backSaid(backOn(m, now)), left = () => men.filter((m) => !led.has(m.abbr) && m.worth >= BIG.worth);
  const costly = (teams?.teams.length === 30 ? teams.teams : []).map((t) => ({ t, p: placesHurt(teams!, t), who: t.men.filter((x) => x.cost >= 0.5 && x.pid && x.avail === "out").sort((a, b) => b.cost - a.cost), nick: men.find((m) => m.abbr === t.abbr) })).filter((x) => x.nick && x.who.length && x.p.hurt - x.p.full >= BIG.fall).sort((a, b) => b.t.full - b.t.now - (a.t.full - a.t.now));
  const names = (x: (typeof costly)[number]) => { const l = x.who.slice(0, 2).map((w) => shortNames([w.name]).get(w.name) ?? w.name), more = x.who.length - l.length; return more ? `${l.join(", ")} and ${more === 1 ? "one more" : `${more} more`}` : l.join(" and "); };
  const team = (x: (typeof costly)[number], first: boolean) => { led.add(x.t.abbr); const who = names(x); out.push({ lesson: first ? "most" : "next", href: teamHref(x.t.abbr), pid: x.who[0].pid!, team: x.nick!.team, title: first ? `No team is missing more than the ${x.nick!.nick}` : `The ${x.nick!.nick} are missing a lot too`, under: `${ord(x.p.full)} in the league if healthy, ${ord(x.p.hurt)} with injuries. Out: ${who}.`, ...(first ? { nums: { cap: "Place in the league", rows: [["If healthy", ord(x.p.full), false], ["With injuries", ord(x.p.hurt), true]] }, note: `Out: ${who}. Places are our estimate.` } : {}) }); };
  const man = (lesson: string, m: HurtMan | undefined, title: (m: HurtMan) => string, under: (m: HurtMan) => string) => { if (!m) return; led.add(m.abbr); out.push({ lesson, href: playerHref(m.espn), pid: m.pid, team: m.team, title: title(m), under: under(m) }); };
  if (costly[0]) team(costly[0], true);
  const fresh = (m: HurtMan) => m.missed <= 1 && !m.moved && !!m.ra && +now - Date.parse(m.ra) < 3 * 864e5 && !/^(Maybe|Likely)/.test(backOn(m, now)), what = (m: HurtMan) => { const w = hurtShort(m.c, m.lc); return w ? `${w[0].toUpperCase()}${w.slice(1)}. ` : ""; };
  man("new", left().filter(fresh).sort((a, b) => b.worth - a.worth)[0], (m) => `${short(m)} is the newest big name hurt`, (m) => `${what(m)}${back(m)}`);
  const known = () => left().filter((m) => !m.moved && games(m.off) >= BIG.games && games(m.on) >= BIG.games), gap = (m: HurtMan) => share(m.on) - share(m.off), rec = (m: HurtMan) => `${m.off} without him, ${m.on} with him. ${back(m)}`;
  man("need", known().filter((m) => share(m.off) < 0.45 && gap(m) >= 0.2).sort((a, b) => b.worth * gap(b) - a.worth * gap(a))[0], (m) => `The ${m.nick} are losing without ${short(m)}`, rec);
  man("fine", left().filter((m) => !m.moved && games(m.off) >= BIG.games && share(m.off) >= 0.6).sort((a, b) => b.worth * share(b.off) - a.worth * share(a.off))[0], (m) => `The ${m.nick} keep winning without ${short(m)}`, (m) => (games(m.on) >= 3 ? rec(m) : `${m.off} without him. ${back(m)}`));
  const next = costly.find((x) => !led.has(x.t.abbr)); if (next && out.length < 5) team(next, false);
  return out;
}
