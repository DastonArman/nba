// Fixed-question smoke test. Works against local `wrangler dev` or the live site.
//   BASE=http://localhost:8787 PASSWORD=pw INGEST_TOKEN=tok node scripts/ask-tests.mjs --seed
// --seed loads fixtures/sample-items.json (synthetic text) through /api/ingest first.
import { readFileSync } from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:8787";
const PASSWORD = process.env.PASSWORD ?? "pw";

if (process.argv.includes("--seed")) {
  const r = await fetch(`${BASE}/api/ingest`, {
    method: "POST", headers: { authorization: `Bearer ${process.env.INGEST_TOKEN ?? "tok"}`, "content-type": "application/json" },
    body: readFileSync(new URL("../fixtures/sample-items.json", import.meta.url)),
  });
  console.log("seed:", r.status, await r.text());
}

const login = await fetch(`${BASE}/login`, { method: "POST", body: new URLSearchParams({ pw: PASSWORD }), redirect: "manual" });
const cookie = (login.headers.getSetCookie().pop() ?? "").split(";")[0];
if (!cookie) { console.error("login failed"); process.exit(1); }

// kind: "answer" = must show >=1 quote with citation; "none" = must say Not in your library
const cases = [
  { q: "What do people think of Wemby's defense?", kind: "answer" },
  { q: "What is the capital of France?", kind: "none" },
];
let failed = 0;
for (const c of cases) {
  const t0 = Date.now();
  const html = await (await fetch(`${BASE}/?q=${encodeURIComponent(c.q)}`, { headers: { cookie } })).text();
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const quotes = (html.match(/<blockquote>/g) ?? []).length;
  const none = html.includes("Not in your library");
  const err = html.match(/Couldn't answer: ([^<]*)/)?.[1];
  const ok = !err && (c.kind === "answer" ? quotes > 0 : none && quotes === 0);
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} (${secs}s) ${c.q} -> quotes=${quotes} none=${none}${err ? " error=" + err : ""}`);
}
process.exit(failed ? 1 : 0);
