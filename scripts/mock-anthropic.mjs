// Mock Anthropic (batches + messages) and Gemini generateContent for local pipeline tests. PORT=8801
import http from "node:http";
const batches = new Map();
const PORT = +process.env.PORT || 8801;
const j = (res, o, c = 200) => { res.writeHead(c, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
const text = (t, i = 1000, o = 300) => ({ content: [{ type: "text", text: t }], usage: { input_tokens: i, output_tokens: o } });
function respond(system, user) {
  if (system.startsWith("You read a basketball podcast transcript")) {
    const n = +user.match(/N = (\d+) turns/)[1], blocks = [], outline = [];
    for (let s = 1; s <= n; s += 12) { const e = Math.min(n, s + 11); blocks.push({ s, e, title: `Block ${s}`, entities: ["Victor Wembanyama"], concepts: ["rim protection"], tone: "analytical" }); outline.push({ s, e, line: `Discussed topic ${s}.` }); }
    return JSON.stringify({ blocks, outline });
  }
  if (system.startsWith("You extract positions")) {
    const rows = [...user.matchAll(/^\[(\d+)\]( \(context\))? ([^:]+?)(?: \(probably\))?: (.+)$/gm)].filter((m) => !m[2]);
    const ps = [], rc = [];
    let k = 0;
    for (const m of rows) {
      if (m[3] === "Unknown" || k >= 3) continue;
      const w = m[4].split(/\s+/); if (w.length < 8) continue;
      ps.push({ speaker: m[3], entities: [{ name: "Victor Wembanyama", role: "primary" }], facet: "player_eval", subfacet: null, kind: "evaluation", speech_act: k === 1 ? "sarcasm" : "genuine", stance: "bullish", conviction: "firm", centrality: "segment", summary: `${m[3]} is high on Wembanyama here.`, quotes: [{ turn: +m[1], quote: w.slice(0, 8).join(" "), role: "thesis" }], prior_used: false });
      k++;
    }
    if (ps.length) { ps.push({ ...ps[0], quotes: [{ turn: +rows[0][1], quote: "words that nobody said here", role: "thesis" }] }); ps.push({ ...ps[0], speaker: "Somebody Else" }); rc.push({ turn: +rows[rows.length - 1][1], to: 0, type: "cosign" }); }
    return JSON.stringify({ positions: ps, reactions: rc });
  }
  if (system.startsWith("You write a digest")) {
    const ids = [...user.matchAll(/^#(\d+) /gm)].map((m) => +m[1]);
    return JSON.stringify({ summary: "The hosts discussed Wembanyama. Defense came up.", takeaways: [{ text: "Wemby is elite.", position_ids: ids.slice(0, 2) }, { text: "Bad ids dropped.", position_ids: [999999] }], tone: "upbeat", host_disagreements: [], coverage: "Mostly defense." });
  }
  return "Usually bullish on young bigs; sarcastic when quoting others.";
}
http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    const u = req.url;
    if (req.method === "POST" && u === "/v1/messages/batches") { const { requests } = JSON.parse(b); const id = "msgbatch_" + batches.size; batches.set(id, { requests, polls: 0 }); return j(res, { id, processing_status: "in_progress" }); }
    let m;
    if ((m = u.match(/^\/v1\/messages\/batches\/([^/]+)$/))) { const x = batches.get(m[1]); x.polls++; return j(res, { id: m[1], processing_status: x.polls >= 2 ? "ended" : "in_progress", request_counts: { processing: 1 } }); }
    if ((m = u.match(/^\/v1\/messages\/batches\/([^/]+)\/results$/))) { const x = batches.get(m[1]); res.writeHead(200, { "content-type": "application/x-ndjson" }); return res.end(x.requests.map((r) => JSON.stringify({ custom_id: r.custom_id, result: { type: "succeeded", message: text(respond(r.params.system, r.params.messages[0].content), 5000, 800) } })).join("\n")); }
    if (req.method === "POST" && u === "/v1/messages") {
      const p = JSON.parse(b);
      if (p.tools) { // e2e answerer: first turn calls a tool, second turn answers from the tool result
        const last = p.messages[p.messages.length - 1];
        const usage = { input_tokens: 3000, output_tokens: 200 };
        if (!Array.isArray(last.content)) return j(res, { content: [{ type: "tool_use", id: "tu_1", name: /lockout|2033/.test(last.content) ? "search_corpus" : "query_positions", input: /lockout|2033/.test(last.content) ? { query: "lockout" } : { limit: 3 } }], stop_reason: "tool_use", usage });
        let q = null; try { const o = JSON.parse(last.content[0].content); q = o.results?.[0]?.quotes?.[0] ?? null; } catch {}
        const cit = q ? [{ segment_id: q.segment_id, speaker: q.speaker, quote: q.text }] : [];
        return j(res, { content: [{ type: "text", text: (q ? "Per the library: " + q.speaker + " said it." : "The library has nothing on this.") + "\n" + JSON.stringify({ citations: cit }) }], stop_reason: "end_turn", usage });
      }
      return j(res, text(respond(p.system, p.messages[0].content), 1200, 100));
    }
    if (u.includes(":generateContent")) { const p = JSON.parse(b), t = p.contents[0].parts[0].text; if (/You audit one extracted record/.test(t)) { const bad = /SUMMARY: .*(FAILME)/.test(t), part = /SUMMARY: .*PARTIAL/.test(t); return j(res, { usageMetadata: { promptTokenCount: 1500, candidatesTokenCount: 60 }, candidates: [{ content: { parts: [{ text: JSON.stringify({ entailed: bad ? "no" : part ? "partial" : "yes", modality: "own_view", holder_matches_speaker: "yes", needs_context: "no", reason: "mock" }) }] } }] }); } if (/You grade an AI research intern/.test(t)) return j(res, { candidates: [{ content: { parts: [{ text: JSON.stringify({ covers_key_takes: 2, invented_claims: false, stitches_across_episodes: true, honest_when_missing: true, rationale: "mock" }) }] } }] }); return j(res, { candidates: [{ content: { parts: [{ text: JSON.stringify({ verdict: /classify the speaker/.test(t) ? "bullish" : /stance "bearish"/.test(t) ? "contradicts" : "supports" }) }] } }] }); }
    j(res, { error: "nope" }, 404);
  });
}).listen(PORT, () => console.log("mock on", PORT));
