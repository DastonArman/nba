import { dumpTable, gzip, readSchema, type Schema, type TableDump } from "./dump";

export interface Env { BACKUPS: R2Bucket; KB: D1Database; STATS: D1Database; KEEP: D1Database; RESTORE?: D1Database; EMAIL?: SendEmail; ALERT_TO?: string }
export const DATABASES = { "nba-kb": "KB", "nba-stats": "STATS", "nba-kb-keep": "KEEP" } as const;
export type DbName = keyof typeof DATABASES;
export interface Manifest { v: 1; db: DbName; day: string; started: string; finished: string; schema: Schema; tables: TableDump[]; rows: number; bytes: number; stored: number }

const HOUR_UTC = 9;                  // 4 AM ET (5 in summer): after the late games, before the 10:30 stats refresh
const BUDGET_MS = 11 * 60_000;       // one scheduled run may last 15 minutes; the next run carries on where this one stopped
const LEASE_MS = 16 * 60_000;
export const base = (db: string, day: string) => `db/${db}/${day}/`;
export const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);

export async function getJson<T>(b: R2Bucket, key: string): Promise<{ v: T; etag: string } | null> { const o = await b.get(key); return o ? { v: await o.json<T>(), etag: o.etag } : null; }
export const putJson = (b: R2Bucket, key: string, v: unknown) => b.put(key, JSON.stringify(v), { httpMetadata: { contentType: "application/json" } });

/** One holder at a time, across runs that overlap. Expires by itself if the holder is stopped. */
export async function lease(b: R2Bucket, name: string, t = Date.now()): Promise<(() => Promise<void>) | null> {
  const key = `state/lease-${name}.json`, cur = await getJson<{ until: number }>(b, key);
  if (cur && cur.v.until > t) return null;
  const got = await b.put(key, JSON.stringify({ until: t + LEASE_MS }), { onlyIf: cur ? { etagMatches: cur.etag } : { etagDoesNotMatch: "*" } });
  return got ? async () => { await putJson(b, key, { until: 0 }); } : null;
}

/** Newest finished backup of a database. The manifest is written last, so a day without one does not count. */
export async function days(b: R2Bucket, db: string): Promise<string[]> {
  const out: string[] = []; let cursor: string | undefined;
  do { const r = await b.list({ prefix: `done/${db}/`, cursor }); out.push(...r.objects.map((o) => o.key.split("/")[2])); cursor = r.truncated ? r.cursor : undefined; } while (cursor);
  return out.sort();
}

/** Keep 7 days, 5 Sundays and 6 first-of-the-months. Counts finished backups, not dates, so a stretch of failed nights never deletes the good ones. */
export function toDelete(all: string[]): string[] {
  const newest = [...all].sort().reverse(), dow = (d: string) => new Date(d + "T00:00:00Z").getUTCDay();
  const keep = new Set([...newest.slice(0, 7), ...newest.filter((d) => dow(d) === 0).slice(0, 5), ...newest.filter((d) => d.endsWith("-01")).slice(0, 6)]);
  return newest.filter((d) => !keep.has(d));
}

async function remove(b: R2Bucket, db: string, day: string) {
  await b.delete(`done/${db}/${day}`);   // first, so a half-deleted day is never taken for a finished one
  for (;;) { const r = await b.list({ prefix: base(db, day) }); if (!r.objects.length) return; await b.delete(r.objects.map((o) => o.key)); }
}

/** What stands in the way of a database's backup, for the alarm (watch.ts). Gone once a backup finishes. */
export interface Failing { day: string; tries: number; error: string }
export const failingKey = (db: string) => `state/failing-${db}.json`;

/** Back up one database for one day, or carry on with it. Returns the manifest once it is complete, null when time ran out. A table that can't be read doesn't stop the ones after it: they are saved, and then it throws, naming the table. */
export async function backup(env: Env, name: DbName, day: string, stopAt = Infinity): Promise<Manifest | null> {
  const b = env.BACKUPS, db = env[DATABASES[name]], pre = base(name, day);
  const st = (await getJson<{ started: string; schema: Schema; tables: TableDump[]; stored: number }>(b, `${pre}progress.json`))?.v
    ?? { started: new Date().toISOString(), schema: await readSchema(db), tables: [], stored: 0 };
  const broken: string[] = [];
  for (const t of st.schema.order) {
    if (st.tables.some((x) => x.name === t)) continue;
    if (Date.now() > stopAt) return null;
    try { st.tables.push(await dumpTable(db, t, async (n, text) => { const gz = await gzip(text), key = `${pre}${t}/${String(n).padStart(4, "0")}.jsonl.gz`; await b.put(key, gz); st.stored += gz.byteLength; return key; })); }
    catch (e) { broken.push(`table ${t}: ${String(e).slice(0, 200)}`); continue; }
    await putJson(b, `${pre}progress.json`, st);
  }
  if (broken.length) throw new Error(broken.join("; "));
  const sum = (f: (t: TableDump) => number) => st.tables.reduce((a, t) => a + f(t), 0);
  const m: Manifest = { v: 1, db: name, day, started: st.started, finished: new Date().toISOString(), schema: st.schema, tables: st.tables, rows: sum((t) => t.rows), bytes: sum((t) => t.chunks.reduce((a, c) => a + c.bytes, 0)), stored: st.stored };
  await putJson(b, `${pre}manifest.json`, m);
  await putJson(b, `done/${name}/${day}`, { rows: m.rows, bytes: m.bytes, stored: m.stored, started: m.started, finished: m.finished });
  await b.delete(`${pre}progress.json`);
  return m;
}

/** Called every 10 minutes. Does nothing until 4 AM ET, then runs until today's backups are all there. `state/backup-now` starts one at once. */
export async function backupTick(env: Env, t = Date.now()): Promise<string[]> {
  const b = env.BACKUPS, now = await b.head("state/backup-now"), log: string[] = [];
  if (!now && new Date(t).getUTCHours() < HOUR_UTC) return log;
  const day = dayOf(t), due: DbName[] = [];
  for (const n of Object.keys(DATABASES) as DbName[]) if (!(await b.head(`done/${n}/${day}`))) due.push(n);
  if (!due.length) { if (now) await b.delete("state/backup-now"); return log; }
  const release = await lease(b, "backup", t);
  if (!release) return log;
  let failed = false;
  try {
    for (const n of due) {
      let m: Manifest | null;
      try { m = await backup(env, n, day, t + BUDGET_MS); }
      catch (e) {   // the other databases still get theirs
        const was = (await getJson<Failing>(b, failingKey(n)))?.v, error = String(e).slice(0, 600);
        await putJson(b, failingKey(n), { day, tries: was?.day === day ? was.tries + 1 : 1, error } satisfies Failing);
        console.error(`backup of ${n} failed:`, error); log.push(`${n}: failed`); failed = true; continue;
      }
      if (!m) { log.push(`${n}: out of time, carries on in the next run`); return log; }
      await b.delete(failingKey(n));
      log.push(`${n}: ${m.rows} rows, ${Math.round(m.stored / 1e6)} MB stored`);
      for (const d of toDelete(await days(b, n))) { await remove(b, n, d); log.push(`${n}: removed ${d}`); }
    }
    if (now && !failed) await b.delete("state/backup-now");
  } finally { await release(); }
  return log;
}
