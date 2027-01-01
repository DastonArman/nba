/** The address of a player's page (ESPN's id: every box score has it) and a team's (ESPN's abbreviation). */
export const playerHref = (espnId: string) => `/player/${encodeURIComponent(espnId)}`;
export const teamHref = (abbr: string) => `/team/${encodeURIComponent(abbr.toLowerCase())}`;
/** A head coach's page (ESPN's coach id). */
export const coachHref = (id: string) => `/coach/${encodeURIComponent(id)}`;
/** The page of two teammates, with and without each other. */
export const pairHref = (a: string, b: string) => `/pair/${encodeURIComponent(a)}-${encodeURIComponent(b)}`;
/** Why it is up or down (src/teamwhypage.ts). */
export const whyHref = (abbr: string) => `${teamHref(abbr)}/why`;
/** What is different about a star this season (src/starwhypage.ts). */
export const starWhyHref = (espnId: string) => `${playerHref(espnId)}/why`;
export const seasonHref = (abbr: string) => `${teamHref(abbr)}/season`;
/** The row that leads to a game's preview page. */
export const previewRow = (id: string, label: string) => `<a class="hr fold" href="/game/${id}/preview">${label}</a>`;
