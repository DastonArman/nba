/**
 * The Teams view of Injuries (`/hurt`). The job: who a team is missing, and how much that costs it (his pick "2. Big faces you slide", Jan 1 2027, from "iterate on faces per team, it needs lots of small polish wins").
 * The team that falls the most places comes first (sorted by talent missing, the places beside the names looked out of order), each with its place among the 30 with everyone and with today's list, and its hurt players as faces that slide sideways, the best one first. A face opens the same bubble as anywhere else a man is out.
 * It works nothing out: places are `placesHurt` (src/injurycost.ts), so this can't disagree with the team's page, and when he is back is `backOn`. No points and no "% of the team missing": tried, and it read absurd (Mavs 97%).
 */
import { placeMark } from "./charts";
import { hurtShort } from "./hurt";
import { hurtCard, typo, type HurtMan } from "./hurtcard";
import { placesHurt } from "./injurycost";
import { teamHref } from "./links";
import { nextCheck } from "./newshurt";
import { poster, POSTER_COLORS } from "./playerart";
import { shortName } from "./shortnames";
import { logoOf } from "./teamlogo";
import type { TeamsNow } from "./teamsnow";
import { esc, opens, tapNote } from "./ui";

/** When he is back, short enough to stand under a face. A day we only know for the next checkup is no return date. */
export const tight = (b: string, note: string | null): string => (nextCheck(b, note) ? "No date yet" : b.replace("All-Star break or later", "Mid Feb or later").replace(/\b(January|February|August|September|October|November|December)\b/g, (m) => m.slice(0, 3)).replace(/^Weeks from .*/, "Out for weeks").replace(/^Months from .*/, "Out for months"));
const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1);
const say = (m: HurtMan) => cap(hurtShort(m.c, m.lc, 14)) || "No reason given";

export function teamsView(men: { m: HurtMan; b: string }[], teams: TeamsNow | null, now: Date, visitor: boolean, next: (abbr: string) => string | undefined): string {
  const by = new Map<string, { m: HurtMan; b: string }[]>(); for (const x of men) by.set(x.m.abbr, [...(by.get(x.m.abbr) ?? []), x]);
  const ranked = teams?.teams.length === 30, list = [...by].map(([abbr, own]) => { const t = ranked ? teams.teams.find((x) => x.abbr === abbr) : undefined; return { abbr, own, nick: own[0].m.nick, id: own[0].m.team, lost: t ? t.full - t.now : 0, p: t && placesHurt(teams!, t) }; }).sort((a, b) => (b.p ? b.p.hurt - b.p.full : 0) - (a.p ? a.p.hurt - a.p.full : 0) || b.lost - a.lost || a.nick.localeCompare(b.nick));
  const note = ranked ? tapNote("Biggest drop first. #1 is the best team.", "How teams are ranked", "Each place is how good the team is among the 30, by our estimate: with everyone healthy, then without the players who are hurt. Someone who may still play counts for part. It isn’t the standings.") : "";
  return `${note}${list.map((x) => `<section class="hib"><div class="hih"><a href="${teamHref(x.abbr)}">${logoOf(x.abbr, POSTER_COLORS[x.id]?.[0] ?? "#dfe4ea").replace("<img ", '<img loading="lazy" ')}<span><b>${esc(x.nick)}</b><small>${x.own.length} hurt</small></span></a>${x.p ? [["With", x.p.full], ["Without", x.p.hurt]].map(([w, n]) => `<span class="hip"><small>${w} ${x.own.length > 1 ? "them" : "him"}</small>${placeMark(n as number)}</span>`).join("") : ""}</div><div class="his">${x.own.map(({ m, b }) => opens("hif", `${poster({ pid: m.pid, team: m.team }, 72, true, true).replace("<image href=", "<image data-f=")}<b>${typo(shortName(m.name))}</b><span>${esc(tight(b, m.c))}</span><small>${typo(say(m))}</small>`, typo(m.name), hurtCard(m, now, visitor, { next: next(m.abbr) }))).join("")}</div></section>`).join("")}`;
}

export const TEAMS_CSS = `#ht .tn{margin:6px 0 -6px}.hib{border-top:1px solid var(--line);padding:16px 0 18px}.tn+template+.hib,.hib:first-child{border-top:0}.hih{display:flex;align-items:center;gap:10px;margin-bottom:12px}.hih a{flex:1;min-width:0;display:flex;align-items:center;gap:10px;color:inherit;text-decoration:none}.hih a:active,.hif:active{opacity:.55}.hih .lgo{width:34px;height:34px;flex:none}.hih a b{display:block;font-size:18px;font-weight:700;line-height:1.2;letter-spacing:-.01em}.hih small{display:block;font-size:14px;line-height:1.3;color:var(--mut)}.hip{flex:none;text-align:center}.hip small{margin-bottom:4px;white-space:nowrap}
.his{display:flex;gap:10px;overflow-x:auto;margin:0 -18px;padding:0 18px;scrollbar-width:none;overscroll-behavior-x:contain}.his::-webkit-scrollbar{display:none}.hif{all:unset;box-sizing:border-box;flex:none;min-width:98px;cursor:pointer;white-space:nowrap;font-size:14px;line-height:1.3;-webkit-tap-highlight-color:transparent}.hif:focus-visible{outline:3px solid #2f6bff;outline-offset:-3px;border-radius:8px}.hif svg{display:block;margin-bottom:6px}.hif b,.hif span,.hif small{display:block;font-size:14px}.hif b{font-weight:600}.hif small{color:var(--mut)}@media(max-width:359px){.hih .lgo{display:none}.hih{gap:8px}}`;
