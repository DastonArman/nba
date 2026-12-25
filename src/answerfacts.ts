/**
 * Facts code can settle so the writer never has to: age today, games played, hurt now against hurt earlier, ranks in plain words, the lottery rule.
 * Haiku kept copying "age-23 season" as his age and an injury that was over as a current one (round 4, Dec 22 2026).
 */
import { fold, type AnswerPack } from "./answerpack";

type Query = (sql: string, binds?: unknown[]) => Promise<any[]>;
export interface FactPlayer { id: number; name: string; birth: string; abbr: string; team: number }
export interface InjuryEvent { id: number; kind: string; status: string | null; c: string | null; seen: string }
const DAY = 86400_000, PLAYERS = 12, RANKED = 25;

/** Percentiles as people read them. A team percentile is a mid-rank out of 30, so it turns back into the rank exactly. */
export const plainRanks = (s: string) => s
  .replace(/(\brank ?: ?#\d+ of \d+ teams) ?, ?pct_rank ?: ?\d+(?:\.\d+)?/g, "$1") // the stats tool now gives the exact place itself (placeIn in teamnums.ts)
  .replace(/pct_rank ?: ?(\d+(?:\.\d+)?)/g, (_, v) => `rank : #${Math.min(30, Math.max(1, Math.round(30.5 - 0.3 * +v)))} of 30 teams`)
  .replace(/\b(\d+)(?:st|nd|rd|th) percentile/g, (_, v) => (+v >= 99 ? "at or near the top of the league" : `above ${v}% of regular players`));

export function ageOn(birth: string, now: Date): number {
  const t = now.toLocaleDateString("en-CA", { timeZone: "America/New_York" }), b = birth.slice(0, 10);
  return +t.slice(0, 4) - +b.slice(0, 4) - (t.slice(5) < b.slice(5) ? 1 : 0);
}
const what = (c: string | null) => c?.match(/\(([a-z][^)]{2,40})\)/)?.[1] ?? "";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });

/** One line for a player. Health comes from every change on the ESPN report since `since`, oldest first. */
export function factLine(p: FactPlayer, events: InjuryEvent[], games: { played: number; team: number; asOf: string } | null, now: Date, since: string): string {
  const last = events[events.length - 1], cut = events.map((e) => e.kind).lastIndexOf("cleared"), hurt = last?.kind === "set", spell = events.slice(cut + 1), part = hurt ? [...spell].reverse().map((e) => what(e.c)).find(Boolean) ?? "" : "";
  const over = [...new Set(events.slice(0, Math.max(0, cut)).filter((e) => e.status === "Out" && what(e.c)).map((e) => what(e.c)))].filter((w) => w !== part && !/^(rest|reconditioning|illness|personal)/.test(w));
  const from = hurt && Date.parse(spell[0].seen) - Date.parse(since) > 2 * DAY ? ` (on the report since ${day(spell[0].seen)})` : "";
  return `${p.name} (${p.abbr}): age ${ageOn(p.birth, now)}.${games ? ` Played ${games.played} of the team's ${Math.max(games.team, games.played)} games through ${day(`${games.asOf}T12:00:00Z`)}.` : ""} Now: ${hurt ? `${last.status}${part ? `, ${part}` : ""}${from}` : "not on the injury report"}.${over.length ? ` Over, not current: ${over.join(", ")}.` : ""}`;
}

/** The players the research is about: asked for, or named in at least two places. */
export function playersIn(all: FactPlayer[], pack: AnswerPack, question: string): FactPlayer[] {
  const blob = fold(pack.passages.map((x) => `${x.text} ${x.gist ?? ""} ${x.short ?? ""}`).join("\n")), ask = fold(question), subj = new Set(pack.subjects.filter((s) => s.kind === "player").map((s) => fold(s.name)));
  return all.map((p) => { const n = fold(p.name); return { p, n: blob.split(n).length - 1 + (subj.has(n) || ask.includes(n) ? 1000 : 0) }; }).filter((x) => x.n >= 2)
    .sort((a, b) => b.n - a.n).slice(0, pack.plan.kind === "rank" ? RANKED : PLAYERS).map((x) => x.p);
}

/** Announced May 28, 2026, in force for the 2027 to 2029 drafts. Checked Dec 22, 2026 against ESPN and NBC's explainers. Look again if the NBA changes it. */
export const LOTTERY = { ask: /\b(lottery|tank(?:ing|s|ed)?)\b/i, until: "2029-07-01", title: "The lottery rule (NBA, announced May 28, 2026, first used for the 2027 draft). A host may describe it loosely; this is right",
  text: "16 teams are in it and there are 37 lottery balls. The three worst records get 2 balls each, 5.4% each at the first pick. The 4th to 10th worst get 3 each, 8.1%, the most of anyone. The 9 and 10 seeds in each conference get 2 each, 5.4%. The loser of each 7 against 8 play-in game gets 1, 2.7%. So the bottom three do not have the lowest odds, but they have lower odds than the teams just above them: winning enough to get out of the bottom three raises a team's chance at the top pick. The three worst teams can pick no lower than 12th. No team can pick first two years running or in the top five three years running." };

/** Notes that go ahead of everything else. */
export async function factNotes(q: Query, pack: AnswerPack, question: string, now = new Date()): Promise<AnswerPack["notes"]> {
  const out: AnswerPack["notes"] = [], season = `${pack.season_start.slice(0, 4)}-${String(+pack.season_start.slice(2, 4) + 1).padStart(2, "0")}`;
  const [people, players, teams, first] = await Promise.all([
    q("SELECT p.player_id id, p.name, p.birth_date birth, t.abbr, t.team_id team FROM players p JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.active = 1 AND p.birth_date IS NOT NULL"),
    ...([["totals", "player", "player"], ["team_totals", "team", "team"]].map(([ds, split, kind]) => q("SELECT l.entity_id id, json_extract(l.vals,'$.GamesPlayed') g, s.source_as_of d FROM stat_latest l JOIN snapshots s ON s.snapshot_id = l.snapshot_id WHERE l.source = 'pbpstats' AND l.dataset = ? AND l.season = ? AND l.phase = 'regular' AND l.split = ? AND l.entity_kind = ?", [ds, season, split, kind]))),
    q("SELECT MIN(seen_at) s FROM injury_history"),
  ]);
  const picked = playersIn(people as FactPlayer[], pack, question);
  if (picked.length) {
    const hist = await q("SELECT id, player_id p, kind, status, short_comment c, seen_at seen FROM injury_history WHERE player_id IN (SELECT value FROM json_each(?)) ORDER BY id", [JSON.stringify(picked.map((p) => p.id))]);
    // a row changes only when the player plays, so a hurt player's own date is his last game: use the team's date when it is later
    const gp = new Map(players.map((r) => [r.id, r])), tg = new Map(teams.map((r) => [r.id, r]));
    out.push({ title: "Checked facts as of today. Where a passage says something else about age, games played or health, this is right", text: picked.map((p) => {
      const a = gp.get(p.id), b = tg.get(p.team);
      return factLine(p, hist.filter((h) => h.p === p.id), a?.g != null && b?.g != null && a.d ? { played: a.g, team: b.g, asOf: [String(a.d), String(b.d ?? "")].sort().pop()!.slice(0, 10) } : null, now, first[0]?.s ?? now.toISOString());
    }).join("\n") });
  }
  if (LOTTERY.ask.test(question) && now.toISOString() < LOTTERY.until) out.unshift({ title: LOTTERY.title, text: LOTTERY.text });
  return out;
}
