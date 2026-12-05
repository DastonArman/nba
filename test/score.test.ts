import { describe, expect, it } from "vitest";
import { scoreGame, isBlackout } from "../src/score";
import { parseInjuries, parseScoreboard, parseLast10Wins } from "../src/espn";
import type { Game, Injury, Team } from "../src/types";

// SYNTHETIC test fixtures (not real data). Used only to exercise the math.
const team = (id: string, abbr: string, name: string, winPct = 0.5, l10: number | null = null, best: string | null = null): Team =>
  ({ id, abbr, name, logo: "", record: "0-0", winPct, bestPlayer: best, last10Wins: l10 });
const game = (home: Team, away: Team, o: Partial<Game> = {}): Game =>
  ({ id: "1", startUtc: "2026-12-06T00:00:00Z", state: "pre", statusText: "", home, away, national: [], local: [], ...o });
const out = (player: string, teamId: string, status: "out" | "questionable" = "out"): Injury =>
  ({ player, teamId, status, raw: status, detail: "" });

describe("scoreGame", () => {
  const gs = team("1", "GS", "Warriors"), x = team("9", "XXX", "Other");
  const ro = { "1": ["Stephen Curry"], "9": [] };
  it("Warriors + Curry, healthy → 105 must", () => {
    const s = scoreGame(game(gs, x), [], ro);
    expect(s.score).toBe(105); expect(s.tier).toBe("must");
  });
  it("Curry OUT: loses draw, -15", () => {
    expect(scoreGame(game(gs, x), [out("Stephen Curry", "1")], ro).score).toBe(50 - 15);
  });
  it("Curry questionable counts half: 28 - 7 + 50", () => {
    expect(scoreGame(game(gs, x), [out("Stephen Curry", "1", "questionable")], ro).score).toBe(50 + 28 - 7);
  });
  it("Doncic healthy -25; OUT → +10", () => {
    const d = team("2", "LAL", "Lakers"), r = { "2": ["Luka Dončić"], "9": [] };
    expect(scoreGame(game(d, x), [], r).score).toBe(-25);
    expect(scoreGame(game(d, x), [out("Luka Doncic", "2")], r).score).toBe(10);
  });
  it("finished games ignore injuries", () => {
    expect(scoreGame(game(gs, x, { state: "post" }), [out("Stephen Curry", "1")], ro).score).toBe(105);
  });
  it("null injuries → no injury adjustment", () => {
    expect(scoreGame(game(gs, x), null, ro).score).toBe(105);
  });
  it("player not on a playing roster is never counted", () => {
    expect(scoreGame(game(gs, x), [], { "1": [], "9": [] }).score).toBe(50);
  });
  it("Rockets vs strong opp +50", () => {
    expect(scoreGame(game(team("3", "HOU", "Rockets"), team("4", "XXX", "Strong", 0.7)), [], {}).score).toBe(50);
  });
  it("local blackout -20 for MSG-only Knicks", () => {
    const g = game(team("5", "NY", "Knicks"), x, { local: ["MSG"] });
    expect(isBlackout(g)).toBe(true); expect(scoreGame(g, [], {}).score).toBe(25);
    expect(isBlackout({ ...g, national: ["ESPN"] })).toBe(false);
  });
  it("both rolling +15", () => {
    expect(scoreGame(game(team("6", "AAA", "A", 0.5, 8), team("7", "BBB", "B", 0.5, 7)), [], {}).score).toBe(15);
  });
  it("untracked best player OUT -12", () => {
    const a = team("6", "AAA", "A", 0.5, null, "Some Star");
    expect(scoreGame(game(a, x), [out("Some Star", "6")], {}).score).toBe(-12);
  });
  it("learning: +4 per net upvote, capped at 24", () => {
    expect(scoreGame(game(gs, x), [], ro, { "team:GS": 2 }).score).toBe(105 + 8);
    expect(scoreGame(game(gs, x), [], ro, { "team:GS": 99 }).score).toBe(105 + 24);
    expect(scoreGame(game(gs, x), [], ro, { "team:GS": -99 }).score).toBe(105 - 24);
  });
});

describe("ESPN parsers (shape-only synthetic payloads)", () => {
  it("parseInjuries", () => {
    const r = parseInjuries({ injuries: [{ id: "7", injuries: [{ athlete: { displayName: "A B" }, status: "Day-To-Day", shortComment: "x" }] }] });
    expect(r[0]).toMatchObject({ player: "A B", teamId: "7", status: "questionable" });
  });
  it("parseScoreboard", () => {
    const c = (h: string, id: string, a: string) => ({ homeAway: h, team: { id, abbreviation: a, displayName: a, logo: "l" }, records: [{ type: "total", summary: "6-4" }] });
    const g = parseScoreboard({ events: [{ id: "10", date: "d", status: { type: { state: "pre", shortDetail: "7:30" } },
      competitions: [{ competitors: [c("home", "1", "NY"), c("away", "2", "BOS")], broadcasts: [{ market: "national", names: ["ESPN"] }, { market: "home", names: ["MSG"] }] }] }] });
    expect(g[0].national).toEqual(["ESPN"]); expect(g[0].local).toEqual(["MSG"]); expect(g[0].home.winPct).toBe(0.6);
  });
  it("parseLast10Wins needs 10 completed", () => {
    expect(parseLast10Wins({ events: [] }, "1")).toBeNull();
  });
});
