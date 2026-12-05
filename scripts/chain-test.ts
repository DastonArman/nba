// Run: npx esbuild scripts/chain-test.ts --bundle --platform=node --format=esm --outfile=/tmp/chain-test.mjs && node /tmp/chain-test.mjs
import http from "node:http";
import { quoteInText } from "../src/ask";
import { generateJson } from "../src/llm";

const excerpt = "The offense-defense trade-offs baked into these lineup choices will turn Hardy into a night-to-night puzzle solver.";
const assert = (c: boolean, m: string) => { if (!c) { console.error("FAIL:", m); process.exit(1); } console.log("PASS:", m); };
assert(quoteInText("The offense‑defense trade‑offs baked into these lineup choices", excerpt), "non-breaking hyphens now match");
assert(!quoteInText("The offense-defense trade-offs were invented by the model", excerpt), "fabricated quote still rejected (known-bad input)");

const srv = http.createServer((_q, r) => { r.statusCode = 503; r.end('{"error":{"message":"high demand"}}'); }).listen(8799);
const calls: string[] = [];
const env: any = { GEMINI_API_KEY: "k", GEMINI_BASE: "http://127.0.0.1:8799", AI: { run: async (m: string) => { calls.push(m); return { choices: [{ message: { content: '{"claims":[{"claim":"x","excerpt":1,"quote":"abcdefgh"}]}' } }] }; } } };
const out = await generateJson(env, "s", "u", {});
assert(out.model.startsWith("workers-ai/") && calls[0] === "@cf/openai/gpt-oss-120b", "both Gemini models 503 -> falls through to gpt-oss");
delete env.AI;
let threw = false; try { await generateJson(env, "s", "u", {}); } catch { threw = true; }
assert(threw, "no AI binding -> original error surfaces");
srv.close();
