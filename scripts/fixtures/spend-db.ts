/** An empty database with just the settings tables, for tests that make a pretend paid call. */
import { DatabaseSync } from "node:sqlite";
export function spendDb(): any {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)");
  const stmt = (sql: string, a: any[] = []): any => ({ now: () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }, bind: (...x: any[]) => stmt(sql, x), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } });
  return { prepare: (sql: string) => stmt(sql), /** all or nothing, as in D1 */ batch: async (l: any[]) => { if (!l.every((x) => x.now)) { const out = []; for (const x of l) out.push(await x.run()); return out; } db.exec("BEGIN"); try { const out = l.map((x) => x.now()); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; } } };
}
