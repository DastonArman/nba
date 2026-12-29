// Segments-first retrieval, end to end through the MCP endpoint. Usage: BASE=http://localhost:8799 node scripts/segments-test.mjs
import { createHash, randomBytes } from "node:crypto";
const BASE = process.env.BASE ?? "http://localhost:8799", PW = process.env.PW ?? "daston-pass-1", INGEST = process.env.INGEST ?? "testingest";
let fails = 0;
const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const b64u = (b) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const CB = "https://claude.ai/api/mcp/auth_callback";
const verifier = b64u(randomBytes(40)), challenge = b64u(createHash("sha256").update(verifier).digest());
const c = await (await fetch(`${BASE}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [CB] }) })).json();
await fetch(`${BASE}/api/chat/password`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify({ user: "daston", password: "daston-pass-1" }) }); // needs TEST_COPY=1
const a = await fetch(`${BASE}/oauth/authorize`, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ response_type: "code", client_id: c.client_id, redirect_uri: CB, code_challenge: challenge, code_challenge_method: "S256", decision: "allow", user: "daston", pw: PW }) });
const code = new URL(a.headers.get("location")).searchParams.get("code");
const t = await (await fetch(`${BASE}/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: c.client_id, redirect_uri: CB, code_verifier: verifier }) })).json();
const search = async (args) => (await (await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t.access_token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search_segments", arguments: args } }) })).json()).result.structuredContent;
const ingest = (body) => fetch(`${BASE}/api/ingest-segments`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify(body) });

const ep = {
  source: "Dunc'd On", external_id: "pod:seg-test-1", title: "Segment test episode", url: "https://example.com/ep1", published_at: "2026-11-28T12:00:00Z", via: "whisper",
  segments: [
    { start: 10, speaker: "Nate Duncan", conf: 0.97, kind: "analysis", text: "Kornet is a good rim protector and the Spurs are incredibly focused on protecting the rim." },
    { start: 55, speaker: "Danny Leroux", probably: true, conf: 0.6, kind: "analysis", text: "Wembanyama changes every shot in the paint, honestly." },
    { start: 80, speaker: "Nate Duncan", kind: "banter", text: "Rim protector jokes about my fantasy team, ha." },
    { start: 100, speaker: null, kind: "ad", text: "This rim protector discount is brought to you by a mattress company, use code NBA." },
  ],
};
let r = await ingest({ items: [ep] });
let j = await r.json();
ok(r.status === 200 && j.added === 1 && j.segments === 4, "ingest-segments", JSON.stringify(j));
j = await (await ingest({ items: [ep] })).json();
ok(j.duplicate === 1 && j.added === 0, "re-ingest is a no-op");
r = await fetch(`${BASE}/api/ingest-segments`, { method: "POST", headers: { authorization: "Bearer nope", "content-type": "application/json" }, body: "{}" });
ok(r.status === 401, "ingest-segments needs the token");

let s = await search({ query: "rim protector" });
ok(s.fallback === null && s.returned === 1 && s.results[0].speaker.name === "Nate Duncan" && s.results[0].speaker.probably === false, "speaker credited; banter and ad excluded by default", JSON.stringify(s.results.map(x => x.text.slice(0, 30))));
ok(s.results[0].link === "https://example.com/ep1?t=10" && s.results[0].show === "Dunc'd On" && s.results[0].published === "2026-11-28", "timestamp link, show, date");
s = await search({ query: "Coronet rim" });
ok(s.returned >= 1 && /Kornet/.test(s.results[0].text), "misspelling 'Coronet' finds 'Kornet' through the spelling list");
s = await search({ query: "Wemby paint" });
ok(s.returned === 1 && s.results[0].speaker.name === "Danny Leroux" && s.results[0].speaker.probably === true, "nickname expands; best-guess speaker flagged probably");
s = await search({ query: "rim protector", speaker: "leroux" });
ok(s.returned === 0, "speaker filter only returns that speaker");
s = await search({ query: "Wembanyama", speaker: "danny" });
ok(s.returned === 1, "speaker filter matches");
s = await search({ query: "rim protector fantasy", include_banter: true });
ok(s.results.some((x) => /fantasy/.test(x.text)) && !s.results.some((x) => /mattress/.test(x.text)), "include_banter adds banter, never ads");
// fallback to unattributed text for items without segments
await fetch(`${BASE}/api/ingest-items`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify({ items: [{ source: "Old Show", external_id: "pod:old-1", title: "Old unlabeled", published_at: "2026-10-01T00:00:00Z", body: "Zebrafish defense is the new thing in the league." }] }) });
s = await search({ query: "zebrafish defense" });
ok(s.fallback === "chunks" && s.returned === 1 && s.results[0].speaker === null, "unlabeled items fall back to chunks with speaker null");
s = await search({ query: "zebrafish", speaker: "Nate" });
ok(s.returned === 0, "speaker filter never answers from unattributed chunks");
// replace re-labels an episode
ep.segments[0].speaker = "Ben Taylor";
j = await (await ingest({ items: [{ ...ep, replace: true }] })).json();
ok(j.replaced === 1, "replace:true re-labels");
s = await search({ query: "rim protector" });
ok(s.returned === 1 && s.results[0].speaker.name === "Ben Taylor", "new label served, old one gone");
// cap
r = await ingest({ items: [ep, ep, ep, ep] });
ok(r.status === 400, "more than 3 items per call refused");
// relayed quotes + exclude_segment_ids (Dec 16 audit: Lowe relaying Doc Rivers was credited to Lowe)
r = await ingest({ items: [{ source: "The Zach Lowe Show", external_id: "pod:seg-test-relay", title: "Relay test", url: "https://example.com/ep-relay", published_at: "2026-11-30T12:00:00Z", via: "whisper", segments: [
  { start: 5, speaker: "Zach Lowe", kind: "analysis", text: "Doc Rivers talked about this on a podcast. Giannis is screening a little bit more on the ball than he was at the start." },
  { start: 40, speaker: "Zach Lowe", kind: "analysis", text: "Giannis is screening more on the ball and the Heat look different." } ] }] });
ok(r.status === 200, "relay test episode ingested");
s = await search({ query: "Giannis screening ball" });
const rel = s.results.find((x) => /Doc Rivers/.test(x.text)), own = s.results.find((x) => !/Doc Rivers/.test(x.text));
ok(rel && rel.relaying === "Doc Rivers" && own && own.relaying === null, "relay hint names the person being relayed; own take has none", JSON.stringify(s.results.map((x) => x.relaying)));
const seenId = Number(String(rel.id).slice(4));
s = await search({ query: "Giannis screening ball", exclude_segment_ids: [seenId] });
ok(s.results.length >= 1 && s.results.every((x) => x.id !== rel.id), "exclude_segment_ids skips segments already seen");
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
