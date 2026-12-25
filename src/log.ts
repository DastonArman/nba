/** For work nobody is waiting on: a failure must not break the caller, but it must show up in Cloudflare's logs and error groups.
 *  Use instead of `.catch(() => undefined)`. `where` stays fixed text (no ids), so the same failure is grouped as one. */
export const caught = (where: string) => (e: unknown): undefined => { console.error(`${where}:`, e); };
