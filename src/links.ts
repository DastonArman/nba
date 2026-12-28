/** The address of a player's page (ESPN's id: every box score has it) and a team's (ESPN's abbreviation). */
export const playerHref = (espnId: string) => `/player/${encodeURIComponent(espnId)}`;
export const teamHref = (abbr: string) => `/team/${encodeURIComponent(abbr.toLowerCase())}`;
