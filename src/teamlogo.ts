/**
 * A team's logo, in the list that picks a team and in front of each team of a game's row (`logoFor` in src/gamelist.ts), and in the table of all 30 records (src/recordspage.ts) (Daston, Dec 31 2026, on names with colored dots: "not very easy or intuitive, we might need to finally bring in team logos or something?", then his pick "1. Logos"). A pick of two or three teams in an answer, a graph or a game's page stays color and name.
 * Always the current one: read from ESPN when first asked for and kept a week, so a rebrand arrives by itself. The NBA owns these marks and its terms ask for written permission (docs/sources.json, `team-logos`): this file is the one place to take them out.
 * No answer from ESPN = a round block of the team's color beside its name (LIST_FIND_JS), never a broken picture.
 */
import { esc } from "./ui";

export const LOGO_TEAMS = ["ATL", "BKN", "BOS", "CHA", "CHI", "CLE", "DAL", "DEN", "DET", "GS", "HOU", "IND", "LAC", "LAL", "MEM", "MIA", "MIL", "MIN", "NO", "NY", "OKC", "ORL", "PHI", "PHX", "POR", "SA", "SAC", "TOR", "UTAH", "WSH"];
/** Raise it to make every phone ask again. */
export const LOGO_V = 1; const PATH = new RegExp(`^/f/logo-${LOGO_V}-([a-z]{2,4})\\.png$`);
export const logoOf = (abbr: string, color: string): string => `<span class="lgo" style="--c:${esc(color)}">${LOGO_TEAMS.includes(abbr) ? `<img src="/f/logo-${LOGO_V}-${abbr.toLowerCase()}.png" width="40" height="40" alt="">` : ""}</span>`;

/** Answers `/f/logo-...`, without a login like every picture of the site; null = not a logo's address. */
export async function logoFile(path: string, fetcher: typeof fetch = fetch): Promise<Response | null> {
  const t = PATH.exec(path)?.[1]; if (!t) return null;
  if (!LOGO_TEAMS.includes(t.toUpperCase())) return new Response(null, { status: 404 });
  try {
    const r = await fetcher(`https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/500/${t}.png&w=120&h=120`, { cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 7 * 86400, "300-599": 60 } }, signal: AbortSignal.timeout(6000) } as RequestInit);
    if (r.ok && /^image\/png/.test(r.headers.get("content-type") ?? "")) return new Response(r.body, { headers: { "content-type": "image/png", "cache-control": "public, max-age=604800", "x-content-type-options": "nosniff" } });
    console.warn("team logo:", t, r.status);
  } catch (e) { console.warn("team logo:", t, e); }
  return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
}
