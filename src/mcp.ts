import { searchSegments } from "./contract";
import { KB_TOOLS, KB_TOOL_NAMES, runKbTool } from "./kbtools";
import type { Env } from "./ingest";
import { bearerOk } from "./oauth";
import { LOG_ANSWER_TOOL, logAnswer, logUsage, withQuestion } from "./kbusage";

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const INSTRUCTIONS = "On EVERY tool call, pass the user's original question verbatim in the optional `question` argument (logging only; it never changes results). When your final answer is written, call log_answer exactly once with the question, your answer text and a 2-3 sentence why (sources trusted, what was left out). Daston's NBA media library (podcast transcripts and newsletters). Start with lookup_entity or query_positions for what a speaker thinks, then search_corpus and get_context to verify against verbatim text. Always quote the verbatim text, credit the speaker by name, and cite show, episode and date. If a turn relays someone else's words (the `relaying` field or `attributed_source` is set, or the turn says \"X said/talked about this on Y\"), credit the original person and say who relayed it; read get_context before attributing a relayed quote. When you report a stat or a take, also report any dissent the library holds on it (query_positions returns `counter_views`), and never trim a quote so that it drops the speaker's own caveat. If you search repeatedly, pass `exclude_segment_ids` with the segment ids you have already seen. Positions are an index and can be incomplete: say when the library has nothing, and never claim someone did not say something because nothing was found.";

const TOOLS = [
  {
    name: "search_segments",
    description: "Search the NBA library for verbatim transcript and newsletter passages. Returns passages with show, episode, date and link. Segments carry the speaker (with probably=true when it is a best guess) once an episode has been speaker-labeled; older items return unattributed text.",
    inputSchema: { type: "object", properties: {
      query: { type: "string", description: "Words to search for, e.g. a player name and topic.", maxLength: 300 },
      show: { type: "string", description: "Optional show name filter, e.g. Dunc'd On." },
      since: { type: "string", description: "Optional earliest publish date, YYYY-MM-DD." },
      speaker: { type: "string", description: "Optional speaker name filter, e.g. Nate Duncan. Only speaker-attributed episodes can match." },
      include_banter: { type: "boolean", description: "Also search banter segments (ads are never returned). Default false." },
      exclude_segment_ids: { type: "array", items: { type: "integer" }, maxItems: 100, description: "Optional: segment ids you have already seen, to skip them." },
      limit: { type: "integer", minimum: 1, maximum: 20 }, cursor: { type: "string", description: "next cursor from a previous call" } }, required: ["query"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "source_status",
    description: "List the sources in the library with item counts, newest item date, last sync and how many episodes are still queued.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

async function sourceStatus(env: Env) {
  const rows = (await env.DB.prepare(
    `SELECT s.name, s.kind, COUNT(i.id) items, MAX(i.published_at) newest, MAX(i.ingested_at) synced,
       (SELECT COUNT(*) FROM whisper_jobs w WHERE w.source = s.name AND w.status = 'pending') queued
     FROM sources s LEFT JOIN items i ON i.source_id = s.id GROUP BY s.id ORDER BY s.name`).all()).results;
  return { as_of: new Date().toISOString(), sources: rows };
}

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const bad = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handle(env: Env, m: Rpc): Promise<unknown | null> {
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") return bad(m.id, -32600, "Invalid Request");
  const isNote = m.id === undefined;
  switch (m.method) {
    case "initialize": {
      const want = String(m.params?.protocolVersion ?? "");
      return ok(m.id, { protocolVersion: VERSIONS.includes(want) ? want : VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: "nba-kb", version: "0.1.0" }, instructions: INSTRUCTIONS });
    }
    case "ping": return ok(m.id, {});
    case "tools/list": return ok(m.id, { tools: [...[...TOOLS, ...KB_TOOLS].map(withQuestion), LOG_ANSWER_TOOL] });
    case "tools/call": {
      const name = String(m.params?.name ?? ""), a = (m.params?.arguments ?? {}) as Record<string, unknown>;
      const t0 = Date.now();
      try {
        let out: unknown;
        if (name === "log_answer") { out = await logAnswer(env, a); return ok(m.id, { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out, isError: false }); }
        if (name === "search_segments") {
          const query = String(a.query ?? "").trim().slice(0, 300);
          if (!query) { await logUsage(env, name, a, t0, null, "query is required"); return ok(m.id, { isError: true, content: [{ type: "text", text: "query is required" }] }); }
          out = await searchSegments(env, { query, show: a.show ? String(a.show) : undefined, since: a.since ? String(a.since) : undefined, limit: Number(a.limit) || undefined, cursor: a.cursor ? String(a.cursor) : undefined, speaker: a.speaker ? String(a.speaker) : undefined, include_banter: a.include_banter === true, exclude_segment_ids: Array.isArray(a.exclude_segment_ids) ? a.exclude_segment_ids.map(Number).filter(Number.isFinite).slice(0, 100) : undefined });
        } else if (name === "source_status") out = await sourceStatus(env);
        else if (KB_TOOL_NAMES.has(name)) out = await runKbTool(env, name, a);
        else return bad(m.id, -32602, `Unknown tool: ${name}`);
        await logUsage(env, name, a, t0, out);
        return ok(m.id, { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out, isError: false });
      } catch (e) {
        await logUsage(env, name, a, t0, null, String(e));
        return ok(m.id, { isError: true, content: [{ type: "text", text: `Library error: ${String(e).slice(0, 200)}` }] });
      }
    }
    default:
      return isNote ? null : bad(m.id, -32601, `Method not found: ${m.method}`);
  }
}

function originOk(req: Request): boolean {
  const o = req.headers.get("origin");
  if (!o) return true; // non-browser clients (Claude Code, server-side connectors) send none
  try { const u = new URL(o); return u.hostname === "claude.ai" || u.hostname === "claude.com" || u.hostname.endsWith(".claude.ai") || ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname); } catch { return false; }
}

export async function mcpRoute(req: Request, env: Env): Promise<Response> {
  const origin = new URL(req.url).origin;
  if (!originOk(req)) return new Response("forbidden origin", { status: 403 });
  if (!(await bearerOk(req, env)))
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "content-type": "application/json", "www-authenticate": `Bearer realm="nba-kb", resource_metadata="${origin}/.well-known/oauth-protected-resource"` } });
  if (req.method !== "POST") return new Response("method not allowed", { status: 405, headers: { allow: "POST" } });
  const body = await req.json().catch(() => undefined) as Rpc | Rpc[] | undefined;
  if (body === undefined) return Response.json(bad(null, -32700, "Parse error"), { status: 400 });
  const batch = Array.isArray(body);
  const msgs = batch ? body : [body];
  if (!msgs.length || msgs.length > 20) return Response.json(bad(null, -32600, "Invalid Request"), { status: 400 });
  const outs = (await Promise.all(msgs.map((m) => handle(env, m)))).filter((x) => x !== null);
  if (!outs.length) return new Response(null, { status: 202 });
  return Response.json(batch ? outs : outs[0]);
}
