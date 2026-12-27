/** An empty database with just what the spending stop needs, for tests that make a pretend paid call. */
import { DatabaseSync } from "node:sqlite";
export function spendDb(): any {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)");
  const stmt = (sql: string, a: any[] = []): any => ({ bind: (...x: any[]) => stmt(sql, x), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }) });
  return { prepare: (sql: string) => stmt(sql) };
}
