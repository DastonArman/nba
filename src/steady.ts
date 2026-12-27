/**
 * The library database for work a person is waiting on. D1 refuses everything for a few seconds when it is overloaded; a question asked at that moment died, and so did the write that should have
 * recorded the failure, so it said "running" for nine hours (run 68, Dec 26 2026). Here a refused statement waits and is tried again.
 * A refused statement never ran, so writes are safe to repeat. A dropped connection may have run, so only reads are repeated then.
 */
const REFUSED = /D1 DB is overloaded|Too many requests queued/i, DROPPED = /Network connection lost|storage caused object to be reset|object reset/i;
/** D1's overload window is 10 seconds: about 8 seconds of waiting gets a question past it, and still leaves its searches inside their own time limits. */
const WAITS = [1000, 2500, 4500];

async function again<T>(run: () => Promise<T>, read: boolean, waits: number[]): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await run(); } catch (e) {
      const m = String((e as Error)?.message ?? e); if (i >= waits.length || !(REFUSED.test(m) || (read && DROPPED.test(m)))) throw e;
      console.warn("library busy, trying again:", m.slice(0, 80));
      await new Promise((r) => setTimeout(r, waits[i] * (0.8 + Math.random() * 0.4))); // spread out, or twenty refused searches come back in the same instant
    }
  }
}

const raw = new WeakMap<object, D1PreparedStatement>();
const isRead = (sql: string) => /^\s*(?:SELECT|WITH)\b/i.test(sql);
function statement(st: D1PreparedStatement, read: boolean, waits: number[]): D1PreparedStatement {
  const s = {
    bind: (...a: unknown[]) => statement(st.bind(...a), read, waits),
    first: (...a: []) => again(() => st.first(...a), read, waits), all: () => again(() => st.all(), read, waits),
    run: () => again(() => st.run(), read, waits), raw: (...a: []) => again(() => st.raw(...a), read, waits),
  } as unknown as D1PreparedStatement;
  raw.set(s, st); return s;
}
export function steadyDb(db: D1Database, waits = WAITS): D1Database {
  return {
    prepare: (sql: string) => statement(db.prepare(sql), isRead(sql), waits),
    batch: (xs: D1PreparedStatement[]) => again(() => db.batch(xs.map((x) => raw.get(x) ?? x)), false, waits),
    exec: (sql: string) => db.exec(sql), dump: () => db.dump(), withSession: (...a: []) => db.withSession(...a),
  } as unknown as D1Database;
}
