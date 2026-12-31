export const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
export interface EspnTeam { espn_id: string; abbr: string; name: string }
export interface EspnPlayer { espn_id: string; name: string; birth_date: string | null; position: string | null; /** as ESPN writes it, 7' 4" */ height: string | null; /** where he was born: the state only in the US, two letters */ city: string | null; state: string | null; country: string | null }

export function parseTeams(j: any): EspnTeam[] {
  const raw = j?.sports?.[0]?.leagues?.[0]?.teams;
  if (!Array.isArray(raw)) throw new Error("espn teams: unexpected shape");
  return raw.map((t: any) => t.team).filter(Boolean).map((t: any) => ({
    espn_id: String(t.id), abbr: String(t.abbreviation), name: String(t.displayName ?? t.name)}));
}
/** Roster payload: athletes is a flat array (NBA) or grouped [{items:[…]}]. */
export function parseRoster(j: any): EspnPlayer[] {
  const a = j?.athletes;
  if (!Array.isArray(a)) throw new Error("espn roster: unexpected shape");
  const flat: any[] = a.flatMap((x: any) => Array.isArray(x?.items) ? x.items : [x]);
  return flat.filter(p => p?.id).map(p => ({
    espn_id: String(p.id), name: String(p.fullName ?? p.displayName),
    birth_date: p.dateOfBirth ? String(p.dateOfBirth).slice(0, 10) : null,
    position: p.position?.abbreviation ?? null, height: p.displayHeight || null,
    city: p.birthPlace?.city || null, state: p.birthPlace?.state || null, country: p.birthPlace?.country || null}));
}
