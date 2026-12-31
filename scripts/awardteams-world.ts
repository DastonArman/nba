/** All-NBA and All-Star chances as they stood on Dec 30 2026, for the tests and the drawn pages. */
import { chancesOf, type AwardTeams } from "../src/awardteams";
import fixture from "./fixtures/awardteams.json";
/** The first count of the fan vote: five in each conference. */
export const FANS = ["5104157", "3945274", "3975", "5041939", "4278073", "3032977", "4065648", "4433134", "3934672", "1966"];
export const teamsNow = (): AwardTeams => ({ v: 1, at: "2026-12-30T21:04:00Z", season: "2026-27", through: "2026-12-29", men: chancesOf(fixture.lines, fixture.ts, FANS) });
