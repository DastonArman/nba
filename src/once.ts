/** Makes a table the first time this copy of the Worker needs it, not on every page: each check is a wait before the page can be sent. A failure is tried again next time. */
const made = new WeakMap<object, Map<string, Promise<unknown>>>();
export function once(db: D1Database, table: string, make: () => Promise<unknown>): Promise<unknown> {
  const m = made.get(db) ?? new Map<string, Promise<unknown>>(); made.set(db, m);
  let p = m.get(table); if (!p) { p = make(); m.set(table, p); p.catch(() => m.delete(table)); }
  return p;
}
