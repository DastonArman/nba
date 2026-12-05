import type { Game, Injury, InjStatus, Roster, Team } from "./types";

const BASE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
export const SOURCES = {
  scoreboard: `${BASE}/scoreboard`, injuries: `${BASE}/injuries`, teams: `${BASE}/teams/{id}/roster`,
};

async function getJson(url: string): Promise<any> {
  const r = await fetch(url, { headers: { accept: "application/json" }, cf: { cacheTtl: 60 } } as RequestInit);
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.json();
}

export const etDate = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(d); // YYYY-MM-DD

const NATIONAL_NAMES = ["ESPN", "ABC", "NBC", "Peacock", "Prime Video", "NBA TV"];

function parseTeam(c: any): Team {
  const rec = (c.records ?? []).find((r: any) => r.type === "total") ?? c.records?.[0];
  const m = /^(\d+)-(\d+)/.exec(rec?.summary ?? "");
  const winPct = m ? (+m[1] + +m[2] ? +m[1] / (+m[1] + +m[2]) : null) : null;
  const pts = (c.leaders ?? []).find((l: any) => /points/i.test(l.name ?? ""));
  return {
    id: String(c.team.id), abbr: c.team.abbreviation, name: c.team.displayName,
    logo: c.team.logo ?? "", record: rec?.summary ?? "–", winPct,
    bestPlayer: pts?.leaders?.[0]?.athlete?.displayName ?? null, last10Wins: null,
  };
}

export function parseScoreboard(j: any): Game[] {
  return (j.events ?? []).map((e: any): Game => {
    const comp = e.competitions[0];
    const home = comp.competitors.find((c: any) => c.homeAway === "home");
    const away = comp.competitors.find((c: any) => c.homeAway === "away");
    const national = new Set<string>(), local = new Set<string>();
    for (const b of comp.broadcasts ?? []) {
      const set = /national/i.test(b.market ?? "") ? national : local;
      (b.names ?? []).forEach((n: string) => set.add(n));
    }
    for (const g of comp.geoBroadcasts ?? []) {
      const n = g.media?.shortName; if (!n) continue;
      (/national/i.test(g.market?.type ?? "") ? national : local).add(n);
    }
    // keep only recognised nationals in `national`; push others to local
    for (const n of [...national]) if (!NATIONAL_NAMES.some((k) => n.toUpperCase().includes(k.toUpperCase()))) { national.delete(n); local.add(n); }
    return {
      id: String(e.id), startUtc: e.date, state: e.status?.type?.state ?? "pre",
      statusText: e.status?.type?.shortDetail ?? "", home: parseTeam(home), away: parseTeam(away),
      national: [...national], local: [...local],
    };
  });
}

const stat = (s: string): InjStatus => {
  const x = s.toLowerCase();
  return x === "out" || x.includes("out for season") ? "out" : x.includes("questionable") || x.includes("day-to-day") || x.includes("doubtful") ? "questionable" : "other";
};

export function parseInjuries(j: any): Injury[] {
  const out: Injury[] = [];
  for (const t of j.injuries ?? [])
    for (const i of t.injuries ?? [])
      out.push({
        player: i.athlete?.displayName ?? "", teamId: String(t.id), raw: i.status ?? "",
        status: stat(i.status ?? ""), detail: i.shortComment ?? i.longComment ?? "",
      });
  return out.filter((i) => i.player);
}

export function parseRoster(j: any): string[] {
  const a = j.athletes ?? [];
  const flat = a.length && a[0].items ? a.flatMap((g: any) => g.items) : a;
  return flat.map((p: any) => p.displayName ?? p.fullName).filter(Boolean);
}

export function parseLast10Wins(j: any, teamId: string): number | null {
  const done = (j.events ?? [])
    .filter((e: any) => e.competitions?.[0]?.status?.type?.completed)
    .map((e: any) => e.competitions[0].competitors.find((c: any) => String(c.team?.id) === teamId))
    .filter(Boolean);
  if (done.length < 10) return null;
  return done.slice(-10).filter((c: any) => c.winner === true || c.winner === "true").length;
}

export interface Live {
  games: Game[]; injuries: Injury[] | null; injuryError: string | null; rosters: Roster;
  raw: { scoreboard: unknown; injuries: unknown; rosters: unknown; form: unknown };
}

export async function fetchLive(date: string): Promise<Live> {
  const sb = await getJson(`${SOURCES.scoreboard}?dates=${date.replace(/-/g, "")}`);
  const games = parseScoreboard(sb);
  let injuries: Injury[] | null = null, injuryError: string | null = null, injRaw: unknown = null;
  try { injRaw = await getJson(SOURCES.injuries); injuries = parseInjuries(injRaw); }
  catch (e) { injuryError = String((e as Error).message); }
  const ids = [...new Set(games.flatMap((g) => [g.home.id, g.away.id]))];
  const rosters: Roster = {}; const form: Record<string, unknown> = {};
  await Promise.all(ids.map(async (id) => {
    try { rosters[id] = parseRoster(await getJson(SOURCES.teams.replace("{id}", id))); } catch { rosters[id] = []; }
    try {
      const s = await getJson(`${BASE}/teams/${id}/schedule`); form[id] = s;
      const w = parseLast10Wins(s, id);
      for (const g of games) for (const t of [g.home, g.away]) if (t.id === id) t.last10Wins = w;
    } catch { /* form stays null → shown as unavailable */ }
  }));
  return { games, injuries, injuryError, rosters, raw: { scoreboard: sb, injuries: injRaw, rosters, form } };
}
