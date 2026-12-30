/**
 * Tonight's games for the iPhone widget (Daston, Dec 29 2026: "every game that night at a glance", and the ball "there", "so don't have to open the app every time for that").
 * The widget runs in the Claude app and reaches the site only through his NBA Library connector, because a widget may hold no key: `tonight_games` reads, `mark_game` saves one tap.
 * Nothing is worked out here. Groups, words, stars and the ball are home's (`placeAll`, `lit`), so the widget and home can't disagree.
 * Whose marks: the person who proved it was them when the connector was connected (`ownerOf` in src/oauth.ts). A connection without one (only our own tests have it) reads what a visitor sees and can't mark.
 */
import { clockOf, lit, placeAll, starsIn, tipShort } from "./gamelist";
import type { Placed } from "./gamenow";
import type { Env } from "./ingest";
import { fullGames, slateNow, tapGame, type GameRow } from "./live";
import { isOurs, todaysPicks } from "./picks";
import { inksOf, nick } from "./rows";

export const TONIGHT_TOOL = {
  name: "tonight_games",
  description: "Today's NBA games as the site's home page shows them: scores, clock, each team's stars and who is out, what is unexpected, and which games are marked worth watching. For the iPhone widget and for questions about today's games. Not for past nights or season numbers.",
  inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};
export const MARK_TOOL = {
  name: "mark_game",
  description: "Mark one of today's games as worth watching, or take the mark off, as the connected person: the same orange ball as on the site. Only when that person asks for it. Example: mark_game({id: \"401910210\", on: true}).",
  inputSchema: { type: "object", properties: { id: { type: "string", pattern: "^\\d{6,12}$", description: "The game's id from tonight_games." }, on: { type: "boolean", description: "true = worth watching." } }, required: ["id", "on"] },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

type Group = "watch" | "later" | "unexpected" | "expected" | "other" | "also";
interface Team { name: string; abbr: string; color: string; score: number | null; stars: { name: string; status: string }[] }
export interface WidgetGame { id: string; state: GameRow["state"]; tip: string; start: string; clock: string; away: Team; home: Team; group: Group; /** what stands out, or "" */ say: string; /** the ball is orange */ on: boolean }
export interface Tonight { at: string; day: string; /** when ESPN's injury report was last read */ injuries: string | null; can_mark: boolean; /** in time order */ games: WidgetGame[] }

async function read(env: Env, who: string | null, fetcher: typeof fetch, now: Date) {
  const { games, day } = await slateNow(fetcher, now), [today, full] = await Promise.all([todaysPicks(env, games, now, "home"), fullGames(env, games, fetcher, now)]);
  return { games, day, today, full, ...placeAll(games, today, full, who) };
}
/** Whether a game's ball is orange when this person hasn't tapped it: our pick, or while it is on, what home says. */
const ours = (g: GameRow, r: Awaited<ReturnType<typeof read>>) => (g.state === "pre" ? isOurs(g, r.today.picks, r.games.length) : r.sure(g));

export async function tonight(env: Env, who: string | null, fetcher: typeof fetch = fetch, now = new Date()): Promise<Tonight> {
  const r = await read(env, who, fetcher, now), at = new Map<string, { group: Group; p: Placed<GameRow> }>();
  for (const [group, l] of [["watch", r.s.live], ["later", r.s.later], ["unexpected", r.s.odd], ["expected", r.s.usual], ["other", r.s.rest], ["also", r.s.also]] as const) for (const p of l) at.set(p.g.id, { group, p });
  const games = [...r.games].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id)).map((g): WidgetGame => {
    const ink = inksOf(g), team = (s: "home" | "away"): Team => ({ name: nick(g[s]), abbr: g[s].abbr, color: ink[s], score: g.state === "pre" ? null : g[s].score, stars: starsIn(g, s, r.today, r.full).map((m) => ({ name: m.short, status: m.playing })) });
    const { group, p } = at.get(g.id)!;
    return { id: g.id, state: g.state, tip: tipShort(g.start), start: g.start, clock: g.state === "pre" ? "" : clockOf(g), away: team("away"), home: team("home"), group, say: p.now?.text ?? "", on: lit(ours(g, r), r.today.taps.get(g.id), who) };
  });
  return { at: now.toISOString(), day: r.day, injuries: r.today.report, can_mark: !!who, games };
}

/** Saves one tap as home does: back to what the ball would be without this person means no tap at all. */
export async function mark(env: Env, who: string | null, a: Record<string, unknown>, fetcher: typeof fetch = fetch, now = new Date()): Promise<{ id: string; on: boolean }> {
  const id = String(a.id ?? ""), on = a.on;
  if (!who) throw new Error("This connection can't mark games. Sign in at dastonarman.com, then disconnect and connect it again in Claude's settings.");
  if (!/^\d{6,12}$/.test(id) || typeof on !== "boolean") throw new Error("id and on are required");
  const r = await read(env, who, fetcher, now), g = r.games.find((x) => x.id === id); if (!g) throw new Error("That game isn't on today's list.");
  const { [who]: _mine, ...others } = r.today.taps.get(id) ?? {}, rest = lit(ours(g, r), others, who);
  const saved = await tapGame(env, who, id, on === rest ? 0 : on ? 1 : -1, fetcher, now); if ("error" in saved) throw new Error(saved.error);
  return { id, on };
}
