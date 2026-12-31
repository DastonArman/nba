/** The address of a player's page (ESPN's id: every box score has it) and a team's (ESPN's abbreviation). */
export const playerHref = (espnId: string) => `/player/${encodeURIComponent(espnId)}`;
export const teamHref = (abbr: string) => `/team/${encodeURIComponent(abbr.toLowerCase())}`;
/** The page of two teammates, with and without each other. */
export const pairHref = (a: string, b: string) => `/pair/${encodeURIComponent(a)}-${encodeURIComponent(b)}`;
export const seasonHref = (abbr: string) => `${teamHref(abbr)}/season`;
