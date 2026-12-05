export type InjStatus = "out" | "questionable" | "other";
export interface Injury { player: string; teamId: string; status: InjStatus; raw: string; detail: string }
export interface Team {
  id: string; abbr: string; name: string; logo: string;
  record: string; winPct: number | null; bestPlayer: string | null;
  last10Wins: number | null; // null = unknown
}
export interface Game {
  id: string; startUtc: string; state: "pre" | "in" | "post";
  statusText: string; home: Team; away: Team;
  national: string[]; local: string[];
}
export interface Roster { [teamId: string]: string[] } // player display names
export interface ScoreItem { label: string; pts: number; feature?: string }
export interface Scored {
  score: number; tier: "must" | "maybe" | "skip"; reason: string;
  items: ScoreItem[]; features: string[]; blackout: boolean;
  stars: { name: string; teamAbbr: string; tag: "OUT" | "Q" | "" }[];
  injuries: { teamAbbr: string; player: string; status: string; detail: string }[];
}
export interface Env { DB: D1Database }
