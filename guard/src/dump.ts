/** Reading a database table by table, and the text form a backup is stored in: one JSON array per row, the rowid first.
 *  D1's own export blocks the live site while it runs and refuses databases with search tables, so rows are read in small pages instead. */
export interface Chunk { key: string; from: number; to: number; rows: number; bytes: number; sha: string }
/** `key`: the primary key of a table made WITHOUT ROWID. Its rows are numbered 1, 2, 3 in key order where other tables have a rowid. */
export interface TableDump { name: string; cols: string[]; key?: string[]; rows: number; chunks: Chunk[] }
export interface Schema { tables: { name: string; sql: string }[]; search: { name: string; sql: string }[]; indexes: string[]; triggers: string[]; views: string[]; order: string[]; late: Record<string, string[]>; seq: { name: string; seq: number }[] }

const PAGE_BYTES = 3_000_000, CHUNK_BYTES = 12_000_000, MAX_PAGE = 5000;
export const q = (name: string) => `"${name.replace(/"/g, '""')}"`;
const enc = new TextEncoder();
const b64 = (a: ArrayLike<number>) => { let s = ""; const u = Uint8Array.from(a); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
/** D1 returns blobs as arrays of numbers (or buffers), which plain JSON would not tell apart from anything else. */
const cell = (v: unknown) => v instanceof ArrayBuffer ? { b: b64(new Uint8Array(v)) } : Array.isArray(v) || ArrayBuffer.isView(v) ? { b: b64(v as unknown as number[]) } : v;
export const uncell = (v: any) => v && typeof v === "object" ? Uint8Array.from(atob(v.b), (c) => c.charCodeAt(0)).buffer : v;
export const sha = async (text: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const gzip = (text: string) => new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
export const gunzip = (body: ReadableStream) => new Response(body.pipeThrough(new DecompressionStream("gzip"))).text();

/** Everything needed to rebuild the database. `order` lists tables with the ones others point at last, so a row copied early never points at a row that is missing from a later copy. */
export async function readSchema(db: D1Database): Promise<Schema> {
  const all = (await db.prepare("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY rowid").all<{ type: string; name: string; sql: string }>()).results;
  const search = all.filter((r) => r.type === "table" && /^CREATE VIRTUAL TABLE/i.test(r.sql)).map(({ name, sql }) => ({ name, sql }));
  const inner = (n: string) => n.startsWith("_cf_") || n.startsWith("sqlite_") || n.startsWith("d1_") && n !== "d1_migrations" || search.some((s) => n === s.name || n.startsWith(s.name + "_"));
  const tables = all.filter((r) => r.type === "table" && !inner(r.name)).map(({ name, sql }) => ({ name, sql }));
  const refs = new Map<string, { table: string; from: string }[]>();
  for (const t of tables) refs.set(t.name, (await db.prepare(`PRAGMA foreign_key_list(${q(t.name)})`).all<{ table: string; from: string }>()).results);
  const parentsFirst: string[] = [], seen = new Set<string>();
  const visit = (n: string) => { if (seen.has(n) || !refs.has(n)) return; seen.add(n); for (const p of refs.get(n)!) visit(p.table); parentsFirst.push(n); };
  for (const t of tables) visit(t.name);
  // columns that point at the same table, or at one restored later: a restore fills these in once every row exists
  const late: Record<string, string[]> = {};
  for (const [n, fk] of refs) { const c = fk.filter((r) => parentsFirst.indexOf(r.table) >= parentsFirst.indexOf(n)).map((r) => r.from); if (c.length) late[n] = [...new Set(c)]; }
  const kind = (t: string) => all.filter((r) => r.type === t).map((r) => r.sql);
  const seq = all.some((r) => /AUTOINCREMENT/i.test(r.sql)) ? (await db.prepare("SELECT name, seq FROM sqlite_sequence").all<{ name: string; seq: number }>()).results : [];
  return { tables, search, indexes: kind("index"), triggers: kind("trigger"), views: kind("view"), order: parentsFirst.reverse(), late, seq };
}

const line = (cols: string[], r: Record<string, unknown>) => JSON.stringify([r.__rid, ...cols.map((c) => cell(r[c]))]) + "\n";

/** Rows of a table in rowid order, a few megabytes at a time. Row sizes vary from 20 bytes to a megabyte, so the page size follows what the last page weighed. */
async function* pages(db: D1Database, table: string, cols: string[], after = Number.MIN_SAFE_INTEGER, upto = Number.MAX_SAFE_INTEGER, key?: string[]) {
  let n = 20, last = after, at: unknown[] | null = null;
  if (key) last = Math.max(0, after);
  const ks = key?.map(q).join(", "), sel = cols.map(q).join(", ");
  /** The next n rows. Without a rowid: the ones after the last key seen (the first time, after `last` rows). */
  const next = async (n: number): Promise<Record<string, unknown>[]> => {
    if (!key) return (await db.prepare(`SELECT rowid AS __rid, ${sel} FROM ${q(table)} WHERE rowid > ? AND rowid <= ? ORDER BY rowid LIMIT ?`).bind(last, upto, n).all()).results;
    const max = Math.min(n, upto - last); if (max < 1) return [];
    const s = at ? db.prepare(`SELECT ${sel} FROM ${q(table)} WHERE (${ks}) > (${key.map(() => "?").join(", ")}) ORDER BY ${ks} LIMIT ?`).bind(...at, max) : db.prepare(`SELECT ${sel} FROM ${q(table)} ORDER BY ${ks} LIMIT ? OFFSET ?`).bind(max, last);
    return (await s.all()).results.map((r, i) => ({ ...r, __rid: last + 1 + i }));
  };
  for (;;) {
    let rows: Record<string, unknown>[];
    try { rows = await next(n); }
    catch (e) { if (n === 1) throw e; n = Math.max(1, Math.floor(n / 8)); continue; }
    if (!rows.length) return;
    const text = rows.map((r) => line(cols, r));
    const size = text.reduce((a, t) => a + t.length, 0);
    yield { text, rids: rows.map((r) => r.__rid as number) };
    last = rows[rows.length - 1].__rid as number;
    if (key) at = key.map((k) => { const v = rows[rows.length - 1][k]; return Array.isArray(v) ? Uint8Array.from(v).buffer : v; });
    if (rows.length < n) return;
    n = Math.max(1, Math.min(MAX_PAGE, n * 4, Math.floor(PAGE_BYTES / Math.max(1, size / rows.length))));
  }
}

export async function dumpTable(db: D1Database, table: string, put: (n: number, text: string) => Promise<string>): Promise<TableDump> {
  const info = (await db.prepare(`PRAGMA table_info(${q(table)})`).all<{ name: string; pk: number }>()).results, cols = info.map((r) => r.name);
  const sql = (await db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").bind(table).first<{ sql: string }>())?.sql ?? "";
  const key = /WITHOUT\s+ROWID[^)]*$/i.test(sql) ? info.filter((r) => r.pk).sort((a, b) => a.pk - b.pk).map((r) => r.name) : undefined;
  const out: TableDump = { name: table, cols, ...(key && { key }), rows: 0, chunks: [] };
  let buf: string[] = [], size = 0, from = 0, to = 0;
  const flush = async () => {
    if (!buf.length) return;
    const text = buf.join("");
    out.chunks.push({ key: await put(out.chunks.length + 1, text), from, to, rows: buf.length, bytes: text.length, sha: await sha(text) });
    out.rows += buf.length; buf = []; size = 0;
  };
  for await (const p of pages(db, table, cols, undefined, undefined, key)) for (let i = 0; i < p.text.length; i++) {
    if (!buf.length) from = p.rids[i];
    buf.push(p.text[i]); size += p.text[i].length; to = p.rids[i];
    if (size >= CHUNK_BYTES) await flush();
  }
  await flush();
  return out;
}

/** Read the same rows again from another database and compare fingerprints: true only if every value is identical. */
export async function sameChunk(db: D1Database, t: TableDump, c: Chunk): Promise<boolean> {
  let text = "";
  for await (const p of pages(db, t.name, t.cols, c.from - 1, c.to, t.key)) text += p.text.join("");
  return (await sha(text)) === c.sha;
}
