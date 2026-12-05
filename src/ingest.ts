export interface Env {
  DB: D1Database;
  APP_PASSWORD: string;
  SESSION_SECRET: string;
  INGEST_TOKEN: string;
  GEMINI_API_KEY?: string;
  GEMINI_BASE?: string; // tests only: point at a mock server
  GEMINI_MODEL?: string;
  GEMINI_FALLBACK_MODEL?: string;
  LLM_PROVIDER?: string;
}

export interface InMessage {
  id: string;       // Gmail message id
  from: string;     // "Name <addr@host>"
  subject: string;
  date: string;     // ISO 8601
  body: string;     // plain-text body
}

const CHUNK = 1200;

export function chunkText(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const p of text.split(/\n{2,}/)) {
    if (cur && cur.length + p.length > CHUNK) { out.push(cur.trim()); cur = ""; }
    cur += (cur ? "\n\n" : "") + p;
    while (cur.length > CHUNK * 1.5) { out.push(cur.slice(0, CHUNK)); cur = cur.slice(CHUNK); }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function parseFrom(from: string): { name: string; addr: string } {
  const m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].trim(), addr: m[2].trim().toLowerCase() } : { name: "", addr: from.trim().toLowerCase() };
}

/** Pull the "view on the web" link from the first lines; tracking-free and optional. */
export function findUrl(body: string): string | null {
  for (const line of body.split("\n").slice(0, 8)) {
    if (!/view|browser|web|read/i.test(line)) continue;
    const m = line.match(/https?:\/\/[^\s<>)\]]+/);
    if (m) return m[0];
  }
  return null;
}

export function cleanBody(body: string): string {
  return body.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function ingest(env: Env, msgs: InMessage[]) {
  const sources = (await env.DB.prepare("SELECT id, name, match FROM sources").all<{ id: number; name: string; match: string }>()).results;
  let added = 0, duplicate = 0, skipped = 0;
  const skippedSenders = new Set<string>();
  for (const m of msgs) {
    const { name, addr } = parseFrom(m.from ?? "");
    const src = sources.find((s) => addr.includes(s.match));
    const body = cleanBody(m.body ?? "");
    const pub = new Date(m.date);
    if (!src || !m.id || !body || isNaN(pub.getTime())) { skipped++; if (!src) skippedSenders.add(addr); continue; }
    const ext = `gmail:${m.id}`;
    const ins = await env.DB.prepare(
      "INSERT OR IGNORE INTO items (source_id, external_id, title, author, url, published_at, body) VALUES (?,?,?,?,?,?,?)",
    ).bind(src.id, ext, m.subject || "(no subject)", name || src.name, findUrl(body), pub.toISOString(), body).run();
    if (!ins.meta.changes) { duplicate++; continue; }
    const itemId = ins.meta.last_row_id;
    const stmts = chunkText(body).map((t, i) =>
      env.DB.prepare("INSERT INTO chunks (item_id, idx, text) VALUES (?,?,?)").bind(itemId, i, t));
    for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
    added++;
  }
  return { added, duplicate, skipped, skippedSenders: [...skippedSenders] };
}
