/**
 * The one line over the injury list: which team misses most, and what it does to its place in the league (Daston's pick "1. Names right away", Dec 31 2026). Five stories with a poster stood here for a few hours the same day (his "1. Poster and faces"),
 * until he came to look up two players and the names began a screen further down.
 * Rules, never a model. Places are `placesHurt` (src/injurycost.ts), so this can't disagree with the team's page. A man in doubt isn't called out.
 */
import type { HurtMan } from "./hurtcard";
import { placesHurt } from "./injurycost";
import { ord } from "./rankings";
import { shortNames } from "./shortnames";
import type { TeamsNow } from "./teamsnow";

/** Places a team has to fall to be worth the line. */
export const FALL = 5;
export function worstHit(men: HurtMan[], teams: TeamsNow | null): { title: string; under: string } | null {
  if (teams?.teams.length !== 30) return null;
  const x = teams.teams.map((t) => ({ t, p: placesHurt(teams, t), who: t.men.filter((m) => m.cost >= 0.5 && m.pid && m.avail === "out").sort((a, b) => b.cost - a.cost), nick: men.find((m) => m.abbr === t.abbr)?.nick }))
    .filter((x) => x.nick && x.who.length && x.p.hurt - x.p.full >= FALL).sort((a, b) => b.t.full - b.t.now - (a.t.full - a.t.now))[0];
  if (!x) return null;
  const l = x.who.slice(0, 2).map((w) => shortNames([w.name]).get(w.name) ?? w.name), more = x.who.length - l.length, who = more ? `${l.join(", ")} and ${more === 1 ? "one more" : `${more} more`}` : l.join(" and ");
  // "place in the league" alone read as the standings to a fresh reader: this is how good the team is
  return { title: `No team is missing more than the ${x.nick}`, under: `The ${x.p.full === 1 ? "best" : `${ord(x.p.full)} best`} team when healthy, ${ord(x.p.hurt)} with these injuries, by our estimate. Out: ${who}.` };
}
