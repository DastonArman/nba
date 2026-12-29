import { base, getJson, lease, putJson, type Env, type Manifest } from "./backup";
import { gunzip, q, sameChunk, uncell } from "./dump";

/** Restore a backup into the empty database bound as RESTORE, then read every row back and compare it with the backup.
 *  Started by an object `state/restore.json` = {"db":"nba-kb","day":"2026-12-26"}; the report lands in `state/restore-report.json`. */
interface Job { db: string; day: string; step: number; skipped: Record<string, number>; bad: string[]; checked: number; rows: number; started: string; finished?: string; ok?: boolean }
const BUDGET_MS = 11 * 60_000, ROWS = 400, BYTES = 1_500_000;

export async function restoreTick(env: Env, t = Date.now()): Promise<Job | null> {
  const b = env.BACKUPS, db = env.RESTORE;
  if (!db) return null;
  const job = (await getJson<Job>(b, "state/restore.json"))?.v;
  if (!job) return null;
  const release = await lease(b, "restore", t);
  if (!release) return null;
  try {
    const m = (await getJson<Manifest>(b, `${base(job.db, job.day)}manifest.json`))?.v;
    if (!m) throw new Error(`no finished backup of ${job.db} for ${job.day}`);
    const j: Job = { ...job, step: job.step ?? 0, skipped: job.skipped ?? {}, bad: job.bad ?? [], checked: job.checked ?? 0, rows: job.rows ?? 0, started: job.started ?? new Date(t).toISOString() };
    const steps = plan(m, db, b, j);
    if (j.step === 0 && (await db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'sqlite_%'").first<{ n: number }>())!.n) throw new Error("the RESTORE database is not empty; nothing was touched");
    while (j.step < steps.length) {
      if (Date.now() > t + BUDGET_MS) return j;
      await steps[j.step](); j.step++;
      await putJson(b, "state/restore.json", j);
    }
    j.finished = new Date().toISOString(); j.ok = !j.bad.length && !Object.keys(j.skipped).length;
    await putJson(b, "state/restore-report.json", j); await b.delete("state/restore.json");
    return j;
  } finally { await release(); }
}

function plan(m: Manifest, db: D1Database, b: R2Bucket, j: Job): (() => Promise<unknown>)[] {
  const run = (sql: string) => db.prepare(sql).run(), parentsFirst = [...m.schema.order].reverse(), byName = new Map(m.tables.map((t) => [t.name, t]));
  const steps: (() => Promise<unknown>)[] = [async () => { for (const n of parentsFirst) await run(m.schema.tables.find((t) => t.name === n)!.sql.replace(/^CREATE TABLE(?! IF NOT EXISTS)/i, "CREATE TABLE IF NOT EXISTS")); }];
  /** Run one statement for each row of a backup file, in batches. A row the database refuses is counted, and does not stop the rest. */
  const each = async (n: string, key: string, bind: (row: unknown[]) => D1PreparedStatement | null) => {
    const o = await b.get(key);
    if (!o) throw new Error(`missing backup file ${key}`);
    let batch: D1PreparedStatement[] = [], size = 0;
    const flush = async () => {
      if (batch.length) try { await db.batch(batch); } catch { for (const s of batch) try { await s.run(); } catch (e) { const why = `${n}: ${String(e).slice(0, 120)}`; j.skipped[why] = (j.skipped[why] ?? 0) + 1; } }
      batch = []; size = 0;
    };
    for (const l of (await gunzip(o.body)).split("\n")) { const s = l && bind((JSON.parse(l) as unknown[]).map(uncell)); if (!s) continue; batch.push(s); size += l.length; if (batch.length >= ROWS || size >= BYTES) await flush(); }
    await flush();
  };
  for (const n of parentsFirst) for (const c of byName.get(n)!.chunks) steps.push(async () => {
    const cols = byName.get(n)!.cols, late = new Set(m.schema.late[n]?.map((x) => cols.indexOf(x) + 1));
    // OR REPLACE: a file that was cut off halfway is simply written again
    const plain = byName.get(n)!.key, names = [...(plain ? [] : ["rowid"]), ...cols.map(q)];
    const ins = db.prepare(`INSERT OR REPLACE INTO ${q(n)} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`);
    await each(n, c.key, (r) => { j.rows++; return ins.bind(...r.map((v, i) => late.has(i) ? null : v).slice(plain ? 1 : 0)); });
  });
  for (const [n, late] of Object.entries(m.schema.late)) for (const c of byName.get(n)!.chunks) steps.push(() => {
    const { cols, key } = byName.get(n)!, at = late.map((x) => cols.indexOf(x) + 1), id = key ? key.map((k) => cols.indexOf(k) + 1) : [0];
    const up = db.prepare(`UPDATE ${q(n)} SET ${late.map((x) => `${q(x)} = ?`).join(", ")} WHERE ${(key?.map(q) ?? ["rowid"]).map((k) => `${k} = ?`).join(" AND ")}`);
    return each(n, c.key, (r) => at.some((i) => r[i] !== null) ? up.bind(...at.map((i) => r[i]), ...id.map((i) => r[i])) : null);
  });
  steps.push(async () => { for (const s of m.schema.seq) await db.prepare("UPDATE sqlite_sequence SET seq = MAX(seq, ?) WHERE name = ?").bind(s.seq, s.name).run(); });
  for (const sql of [...m.schema.indexes, ...m.schema.views]) steps.push(() => run(sql.replace(/^CREATE (UNIQUE )?INDEX(?! IF NOT EXISTS)/i, "CREATE $1INDEX IF NOT EXISTS").replace(/^CREATE VIEW(?! IF NOT EXISTS)/i, "CREATE VIEW IF NOT EXISTS")));
  // search tables hold no data of their own: make them again from the restored rows
  for (const s of m.schema.search) {
    const src = /content\s*=\s*'([^']+)'/i.exec(s.sql)?.[1], id = /content_rowid\s*=\s*'([^']+)'/i.exec(s.sql)?.[1] ?? "rowid", cols = /fts5\(([^)]*)\)/i.exec(s.sql)![1].split(",").map((x) => x.trim()).filter((x) => !x.includes("="));
    steps.push(async () => { await run(`DROP TABLE IF EXISTS ${q(s.name)}`); await run(s.sql); });
    if (src) for (const c of byName.get(src)?.chunks ?? []) for (let from = c.from; from <= c.to; from += 5000) { const to = Math.min(c.to, from + 4999); steps.push(() => run(`INSERT INTO ${q(s.name)}(rowid, ${cols.map(q).join(", ")}) SELECT ${q(id)}, ${cols.map(q).join(", ")} FROM ${q(src)} WHERE rowid BETWEEN ${from} AND ${to}`)); }
  }
  for (const sql of m.schema.triggers) steps.push(() => run(sql.replace(/^CREATE TRIGGER(?! IF NOT EXISTS)/i, "CREATE TRIGGER IF NOT EXISTS")));
  for (const t of m.tables) for (const c of t.chunks) steps.push(async () => { j.checked++; if (!(await sameChunk(db, t, c))) j.bad.push(`${t.name} rows ${c.from}-${c.to}`); });
  for (const t of m.tables) steps.push(async () => { const n = (await db.prepare(`SELECT COUNT(*) n FROM ${q(t.name)}`).first<{ n: number }>())!.n; if (n !== t.rows) j.bad.push(`${t.name}: ${n} rows, backup has ${t.rows}`); });
  return steps;
}
