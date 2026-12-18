// Minimal D1 shim over node:sqlite for local tests (same SQL dialect as D1).
import { DatabaseSync } from "node:sqlite";
class Stmt { constructor(public db: DatabaseSync, public sql: string, public args: any[] = []) {}
  bind(...a: any[]) { return new Stmt(this.db, this.sql, a); }
  async run() { const r = this.db.prepare(this.sql).run(...this.args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.args) as T) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.args) as T[] }; } }
export function makeDb(schema: string) {
  const db = new DatabaseSync(":memory:"); db.exec(schema);
  return { prepare: (s: string) => new Stmt(db, s), batch: async (ss: Stmt[]) => { const o = []; for (const s of ss) o.push(await s.run()); return o; }, raw: db } as any;
}
