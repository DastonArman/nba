import type { Game, Injury, Roster, ScoreItem, Scored, Team } from "./types";

export const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, "").trim();

// Seed weights from project spec. Players are matched by name against LIVE rosters only.
export const PLAYER_POS: Record<string, number> = {
  "anthony edwards": 60, "lamelo ball": 60, "stephen curry": 55, "lebron james": 35,
};
export const PLAYER_NEG: Record<string, number> = {
  "luka doncic": -25, "nikola jokic": -10, "kevin durant": -10, "jayson tatum": -10, "jaylen brown": -10,
};
export const TEAM_POS: Record<string, number> = { GS: 50, NY: 45, PHI: 35 };
const ABBR_ALIAS: Record<string, string> = { GSW: "GS", NYK: "NY" };
export const abbr = (a: string) => ABBR_ALIAS[a] ?? a;

const NATIONAL = ["ESPN", "ABC", "NBC", "PEACOCK", "PRIME", "NBA TV"];
const STAR_OUT_PENALTY = -15, DISLIKED_OUT_BONUS = 10, UNTRACKED_OUT = -12, UNTRACKED_Q = -5;
export const LEARN_PER_VOTE = 4, LEARN_CAP = 24;

export const slug = (s: string) => norm(s).replace(/ /g, "-");
export type Learned = Record<string, number>; // feature -> net votes (ups - downs)

export const isNational = (g: Game) => g.national.some((n) => NATIONAL.some((k) => n.toUpperCase().includes(k)));

export function isBlackout(g: Game): boolean {
  const nyTeam = [g.home, g.away].some((t) => ["NY", "BKN"].includes(abbr(t.abbr)));
  if (!nyTeam || isNational(g)) return false;
  const loc = g.local.map((x) => x.toUpperCase());
  return loc.length > 0 && loc.every((n) => /\b(MSG|YES)\b/.test(n) || n.includes("MSG") || n.includes("YES"));
}

function statusOf(injs: Injury[], player: string): Injury | undefined {
  const p = norm(player);
  return injs.find((i) => norm(i.player) === p);
}

export function scoreGame(
  g: Game, injuries: Injury[] | null, rosters: Roster, learned: Learned = {},
): Scored {
  const items: ScoreItem[] = [];
  const add = (label: string, pts: number, feature?: string) => items.push({ label, pts, feature });
  const teams = [g.home, g.away];
  const finished = g.state === "post";
  const useInj = injuries !== null && !finished;
  const stars: Scored["stars"] = [];
  const tracked = new Set<string>();

  // Players (only if on a live roster of a team playing in THIS game)
  for (const t of teams) {
    for (const name of rosters[t.id] ?? []) {
      const n = norm(name);
      const pos = PLAYER_POS[n], neg = PLAYER_NEG[n];
      if (pos === undefined && neg === undefined) continue;
      tracked.add(n);
      const inj = useInj ? statusOf(injuries!, name) : undefined;
      const tag = inj?.status === "out" ? "OUT" : inj?.status === "questionable" ? "Q" : "";
      stars.push({ name, teamAbbr: t.abbr, tag });
      const f = `player:${slug(name)}`;
      if (pos !== undefined) {
        if (tag === "OUT") add(`${name} OUT`, STAR_OUT_PENALTY, f);
        else if (tag === "Q") { add(`${name} (Q) half draw`, Math.round(pos / 2), f); add(`${name} Q penalty`, Math.round(STAR_OUT_PENALTY / 2), f); }
        else add(name, pos, f);
      } else {
        if (tag === "OUT") add(`${name} OUT (disliked)`, DISLIKED_OUT_BONUS, f);
        else if (tag === "Q") add(`${name} (Q) half`, Math.round((neg + 0) / 2) + Math.round(DISLIKED_OUT_BONUS / 2), f);
        else add(name, neg, f);
      }
    }
  }

  // Teams
  for (const t of teams) {
    const a = abbr(t.abbr), opp = t === g.home ? g.away : g.home;
    const strong = (opp.winPct ?? 0) >= 0.6;
    if (TEAM_POS[a]) add(t.name, TEAM_POS[a], `team:${a}`);
    if (a === "HOU") {
      add("Rockets", 20, "team:HOU");
      if (strong) add("Rockets vs strong opp (≥.600)", 30, "team:HOU");
    }
    if (a === "SA") {
      add("Spurs", 10, "team:SA");
      const wemby = (rosters[t.id] ?? []).some((n) => norm(n) === "victor wembanyama");
      const wOut = useInj && statusOf(injuries!, "Victor Wembanyama")?.status === "out";
      if (wemby && !wOut && strong) add("Wemby vs strong opp (≥.600)", 25, "team:SA");
    }
  }

  const nat = isNational(g);
  if (nat) add(`National TV (${g.national.join(", ")})`, 10, "national_tv");
  const blackout = isBlackout(g);
  if (blackout) add("Local blackout (MSG/YES only)", -20, "blackout");
  const [h, a2] = [g.home.last10Wins, g.away.last10Wins];
  if (h !== null && a2 !== null) { if (h >= 7 && a2 >= 7) add(`Both rolling (L10 ${a2}-${10 - a2} / ${h}-${10 - h})`, 15, "rolling"); }
  else add("Form unavailable (not scored)", 0);

  // Untracked-team best player
  if (useInj) {
    for (const t of teams) {
      const ta = abbr(t.abbr);
      const trackedTeam = !!TEAM_POS[ta] || ta === "HOU" || ta === "SA";
      if (trackedTeam || !t.bestPlayer || tracked.has(norm(t.bestPlayer))) continue;
      const inj = statusOf(injuries!, t.bestPlayer);
      if (inj?.status === "out") add(`${t.bestPlayer} OUT (${t.abbr} best player)`, UNTRACKED_OUT);
      else if (inj?.status === "questionable") add(`${t.bestPlayer} Q (${t.abbr} best player)`, UNTRACKED_Q);
    }
  }

  // Learning
  const feats = [...new Set(items.map((i) => i.feature).filter((x): x is string => !!x))];
  let learnedPts = 0;
  for (const f of feats) {
    const net = learned[f] ?? 0;
    const adj = Math.max(-LEARN_CAP, Math.min(LEARN_CAP, net * LEARN_PER_VOTE));
    if (adj) { add(`Your votes: ${f} (${net > 0 ? "+" : ""}${net})`, adj); learnedPts += adj; }
  }

  const score = Math.round(items.reduce((s, i) => s + i.pts, 0));
  const tier = score >= 60 ? "must" : score >= 30 ? "maybe" : "skip";
  const top = [...items].filter((i) => i.pts !== 0).sort((x, y) => Math.abs(y.pts) - Math.abs(x.pts)).slice(0, 2);
  const reason = top.length ? top.map((i) => `${i.label} ${i.pts > 0 ? "+" : ""}${i.pts}`).join(" · ") : "Nothing notable";
  const injList = (injuries ?? [])
    .filter((i) => teams.some((t) => t.id === i.teamId))
    .map((i) => ({ teamAbbr: teams.find((t) => t.id === i.teamId)!.abbr, player: i.player, status: i.raw, detail: i.detail }));
  return { score, tier, reason, items, features: feats, blackout, stars, injuries: injList };
}

export const sortBest = <T extends { scored: Scored }>(xs: T[]) => xs.sort((a, b) => b.scored.score - a.scored.score);
