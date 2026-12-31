import { NOT_IN_LIBRARY, searchSegments } from "./contract";
import { KB_TOOLS, KB_TOOL_NAMES, runKbTool } from "./kbtools";
import type { Env } from "./ingest";
import { ownerOf } from "./oauth";
import { MARK_TOOL, TONIGHT_TOOL, mark, tonight } from "./gamewidget";
import type { Pixels } from "./widgetface";
import { GET_EVIDENCE_TOOL, getEvidence, toolsMode } from "./kbevidence";
import { QUERY_STATS_TOOL, queryStats } from "./kbstats";
import { freshness } from "../stats/src/freshness";
import { LOG_ANSWER_TOOL, logAnswer, logUsage, withQuestion } from "./kbusage";

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const COMMON = "On EVERY tool call, pass the user's original question verbatim in the optional `question` argument (logging only; it never changes results). Your reply is NOT complete until you have called log_answer exactly once, as your very last tool call, with the question, your answer text and an optional 2-3 sentence why. Daston's NBA media library (podcast transcripts and newsletters). Always quote the verbatim text, credit the speaker by name, and cite show, episode and date (each hit has a ready `citation`). If a turn relays someone else's words (the `relaying` field or `attributed_source` is set, or the turn says \"X said/talked about this on Y\"), credit the original person and say who relayed it; read get_context before attributing a relayed quote. When you report a stat or a take, also report any dissent the library holds on it, and never trim a quote so that it drops the speaker's own caveat. Topic outlines and summaries are not quotes. Anything that did not come from this library (web stats, your own math or background knowledge) must be labeled \"outside the library\" in the answer and never listed under library sources. Keep the speaker's caveat in the same sentence as the claim, and do not characterize a take beyond what the quote says. Never merge two speakers' passages into one attribution: each quote and each number is credited only to the speaker whose segment contains it. Do not repeat the same search with the same terms; vary the query or pass exclude_segment_ids. Positions are an index and can be incomplete: say when the library has nothing, and never claim someone did not say something because nothing was found.";
const INSTRUCTIONS_EVIDENCE = COMMON + " Start with get_evidence for any question; use exclude_segment_ids to get new hits on a repeat search; use get_context to verify a quote; use browse for an episode digest or the source list.";
const INSTRUCTIONS_LEGACY = COMMON + " Start with lookup_entity or query_positions for what a speaker thinks, then search_corpus and get_context to verify against verbatim text. If you search repeatedly, pass `exclude_segment_ids` with the segment ids you have already seen.";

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
    description: "List the sources in the library with item counts, newest item date, last sync and how many listed episodes never came in (queued).",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

/** Tool list by mode. 'evidence' (jobs_settings tools_mode=evidence): get_evidence, get_context, browse (with sources), flag_position, log_answer. Default / 'legacy': the old search tools + source_status. One setting rolls it back. */
export async function visibleTools(env: Env) {
  const stats = env.STATS_DB ? [withQuestion(QUERY_STATS_TOOL)] : [];
  if ((await toolsMode(env)) === "legacy") return [...[...TOOLS, ...KB_TOOLS].map(withQuestion), ...stats, LOG_ANSWER_TOOL];
  const keep = (n: string) => KB_TOOLS.find((t) => t.name === n)!;
  const bro = keep("browse");
  const browse = { ...bro, description: "Episodes the library has processed, or one episode in full. No arguments lists recent episodes with summary and tone; `episode` (id or title words) returns its digest, takeaways with positions, host disagreements and topic blocks (summaries, not quotes); `sources: true` lists the sources with item counts, newest item date and queue. Do not use it to find what someone said: that is get_evidence. Example: browse({episode: \"Dunc'd On Heat\"}).",
    inputSchema: { ...bro.inputSchema, properties: { ...(bro.inputSchema as any).properties, sources: { type: "boolean", description: "List sources and freshness instead of episodes." } } } };
  const ctx = { ...keep("get_context"), description: "Read the turns around a segment id (from get_evidence) to see the question or setup before a quote and who is speaking. Use it before attributing a relayed or surprising quote. Do not use it to search. Example: get_context({segment_id: 123456, before: 2, after: 2})." };
  const flag = { ...keep("flag_position"), description: "Report a stored position whose summary contradicts its quote so it is re-extracted. Rare; do not use it for ordinary answers. Does not change text. Example: flag_position({position_id: 77, reason: \"summary says negative, quote is positive\"})." };
  return [withQuestion(GET_EVIDENCE_TOOL), withQuestion(ctx), withQuestion(browse), withQuestion(flag), ...stats, LOG_ANSWER_TOOL];
}

async function sourceStatus(env: Env) {
  const rows = (await env.DB.prepare(
    `SELECT s.name, s.kind, COUNT(i.id) items, MAX(i.published_at) newest, MAX(i.ingested_at) synced,
       (SELECT COUNT(*) FROM whisper_jobs w WHERE w.source = s.name AND ${NOT_IN_LIBRARY}) queued
     FROM sources s LEFT JOIN items i ON i.source_id = s.id GROUP BY s.id ORDER BY s.name`).all()).results;
  // stats feeds: when each was last fetched OK, what date the data runs through, and whether the latest try failed (read-only, from the stats database)
  const stats = env.STATS_DB ? await freshness(env.STATS_DB).catch(() => null) : null;
  return { as_of: new Date().toISOString(), sources: rows, ...(stats ? { stats_feeds: stats } : {}) };
}

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const bad = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Only for the connector, never for the site's own chat. A connection that belongs to nobody isn't shown the one that saves. */
const gameTools = (who: string | null) => (who ? [TONIGHT_TOOL, MARK_TOOL] : [TONIGHT_TOOL]);

async function handle(env: Env, m: Rpc, who: string | null, pixels?: Pixels): Promise<unknown | null> {
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") return bad(m.id, -32600, "Invalid Request");
  const isNote = m.id === undefined;
  switch (m.method) {
    case "initialize": {
      const want = String(m.params?.protocolVersion ?? "");
      return ok(m.id, { protocolVersion: VERSIONS.includes(want) ? want : VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: "nba-kb", version: "0.1.0" }, instructions: (await toolsMode(env)) === "legacy" ? INSTRUCTIONS_LEGACY : INSTRUCTIONS_EVIDENCE });
    }
    case "ping": return ok(m.id, {});
    case "tools/list": return ok(m.id, { tools: [...(await visibleTools(env)), ...gameTools(who)] });
    case "tools/call": {
      const name = String(m.params?.name ?? ""), a = (m.params?.arguments ?? {}) as Record<string, unknown>;
      const t0 = Date.now();
      try {
        // not in the usage log: the widget asks every few minutes all night
        if (name === TONIGHT_TOOL.name || name === MARK_TOOL.name) { const out = name === MARK_TOOL.name ? await mark(env, who, a) : await tonight(env, who, fetch, new Date(), a.faces === true ? pixels : undefined); return ok(m.id, { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out, isError: false }); }
        if (name !== "log_answer" && !(await visibleTools(env)).some((t) => t.name === name)) return bad(m.id, -32602, `Unknown tool: ${name}` + (["lookup_entity", "query_positions", "search_corpus", "search_segments", "source_status"].includes(name) ? " (use get_evidence; source list: browse with sources=true)" : ""));
        let out: unknown;
        if (name === "log_answer") { out = await logAnswer(env, a); return ok(m.id, { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out, isError: false }); }
        if (name === "search_segments") {
          const query = String(a.query ?? "").trim().slice(0, 300);
          if (!query) { await logUsage(env, name, a, t0, null, "query is required"); return ok(m.id, { isError: true, content: [{ type: "text", text: "query is required" }] }); }
          out = await searchSegments(env, { query, show: a.show ? String(a.show) : undefined, since: a.since ? String(a.since) : undefined, limit: Number(a.limit) || undefined, cursor: a.cursor ? String(a.cursor) : undefined, speaker: a.speaker ? String(a.speaker) : undefined, include_banter: a.include_banter === true, exclude_segment_ids: Array.isArray(a.exclude_segment_ids) ? a.exclude_segment_ids.map(Number).filter(Number.isFinite).slice(0, 100) : undefined });
        } else if (name === "get_evidence") out = await getEvidence(env, a);
        else if (name === "query_stats") out = await queryStats(env, a);
        else if (name === "source_status" || (name === "browse" && a.sources === true)) out = await sourceStatus(env);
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

export async function mcpRoute(req: Request, env: Env, /** draws a face for the iPhone widget; it needs .wasm files, so only src/index.ts can give it */ pixels?: Pixels): Promise<Response> {
  const origin = new URL(req.url).origin;
  if (!originOk(req)) return new Response("forbidden origin", { status: 403 });
  const owner = await ownerOf(req, env);
  if (!owner)
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "content-type": "application/json", "www-authenticate": `Bearer realm="nba-kb", resource_metadata="${origin}/.well-known/oauth-protected-resource"` } });
  if (req.method !== "POST") return new Response("method not allowed", { status: 405, headers: { allow: "POST" } });
  const body = await req.json().catch(() => undefined) as Rpc | Rpc[] | undefined;
  if (body === undefined) return Response.json(bad(null, -32700, "Parse error"), { status: 400 });
  const batch = Array.isArray(body);
  const msgs = batch ? body : [body];
  if (!msgs.length || msgs.length > 20) return Response.json(bad(null, -32600, "Invalid Request"), { status: 400 });
  const outs = (await Promise.all(msgs.map((m) => handle(env, m, owner.who, pixels)))).filter((x) => x !== null);
  if (!outs.length) return new Response(null, { status: 202 });
  return Response.json(batch ? outs : outs[0]);
}
