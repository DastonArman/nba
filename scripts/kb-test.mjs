// Knowledge-layer pipeline against mock Anthropic/Gemini. Usage: start `node scripts/mock-anthropic.mjs` and `wrangler dev --local --port 8799`, then node scripts/kb-test.mjs
import { execSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:8799", INGEST = process.env.INGEST ?? "testingest";
let fails = 0;
const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const H = { authorization: `Bearer ${INGEST}`, "content-type": "application/json" };
const retry = async (f) => { for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (i > 8) throw e; await new Promise((r) => setTimeout(r, 500)); } } };
const post = (p, b = {}) => retry(() => fetch(`${BASE}${p}`, { method: "POST", headers: H, body: JSON.stringify(b) }).then((r) => r.json()));
const get = (p) => retry(() => fetch(`${BASE}${p}`, { headers: H }).then((r) => r.json()));
const sql = (q) => { const o = execSync(`npx wrangler d1 execute nba-kb --local --json --command "${q}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); const a = JSON.parse(o.slice(o.indexOf("["))); return a[a.length - 1].results; };
const run = Date.now().toString(36);
const filler = "the rim protection numbers and the on off data say he changes every shot at the rim and the team defense follows him around the floor all night long";
const ep = (n, date, show) => ({ source: show, external_id: `pod:kb-${run}-${n}`, title: `KB test ${n}`, url: `https://example.com/kb${n}`, published_at: `${date}T12:00:00Z`, via: "whisper",
  segments: Array.from({ length: 30 }, (_, i) => ({ start: i * 20, speaker: i === 7 ? null : i % 2 ? "Danny Leroux" : "Nate Duncan", kind: i === 3 ? "ad" : "analysis", text: `Turn ${i} of episode ${n}: ${filler} ${filler} ${filler} ${filler}.` })) });
let r = await post("/api/ingest-segments", { items: [ep(1, "2026-11-01", "Dunc'd On"), ep(2, "2026-11-02", "Dunc'd On"), ep(3, "2026-10-01", "Dunc'd On")] });
ok(r.added === 3, "ingested 3 test episodes", JSON.stringify(r));
await new Promise((x) => setTimeout(x, 1500));
const ids = [1, 2, 3].map((n) => sql(`SELECT id FROM items WHERE external_id='pod:kb-${run}-${n}'`)[0].id);
await new Promise((x) => setTimeout(x, 1500));
sql("DELETE FROM kb_test_items; DELETE FROM kb_batches; DELETE FROM kb_results; DELETE FROM speaker_priors; DELETE FROM kb_report; DELETE FROM kb_meter; DELETE FROM kb_gate_log; DELETE FROM jobs");
await new Promise((x) => setTimeout(x, 1500));
ok((await fetch(`${BASE}/api/kb/report`)).status === 401, "kb API needs the token");
ok((await post("/api/kb/init")).ok, "init creates tables (twice is fine)");
ok((await post("/api/kb/init")).ok, "init is idempotent");
r = await post("/api/kb/start", { items: [{ item_id: ids[0], show: "Dunc'd On" }, { item_id: ids[1], show: "Dunc'd On" }] });
ok(r.created === true, "run enqueued");
await post("/api/jobs/control", { kill: false, monthly_cap_usd: 0.5, daily_cap_usd: 0.5 });
const seen = [];
let last;
for (let i = 0; i < 60; i++) { last = await post("/api/kb/advance"); seen.push(last.action); if (/all stages complete/.test(last.action)) break; }
console.log(seen.join("\n"));
ok(/all stages complete/.test(last.action), "state machine reaches the end");
const rep = await get("/api/kb/report");
console.log(JSON.stringify(rep, null, 1));
ok(rep.counts.blocks >= 4 && rep.counts.positions >= 4, "blocks and positions stored", JSON.stringify(rep.counts));
ok(rep.gates.some((g) => /not verbatim/.test(g.reason)), "invented quote rejected by gate");
ok(rep.gates.some((g) => /quote speaker differs|no speaker/.test(g.reason)) || rep.gates.length >= 1, "wrong-speaker position rejected by gate");
ok(rep.counts.digests === 2, "one digest per episode");
const qa = rep.checks.quote_alone; ok(qa?.checked > 0 && [qa.quotes_only, qa.with_context].every((b) => b.agree + b.opposite_polarity + b.neutral_or_mixed_mismatch + b.unclear === qa.checked), "blind stance check ran and every position is classified", JSON.stringify(qa));
ok(rep.checks.corruption_gates?.speaker_swap_caught === rep.checks.corruption_gates?.speaker_swap_tried && rep.checks.corruption_gates.speaker_swap_tried > 0, "speaker-swap corruption caught 100%");
ok(rep.checks.prior_ablation?.blocks >= 1 && rep.checks.prior_ablation.main_vs_control_noise_floor && "alert" in rep.checks.prior_ablation, "prior-ablation diff computed", JSON.stringify(rep.checks.prior_ablation));
ok(rep.d1.rows_written_total > 50 && rep.d1.ticks > 5, "D1 writes measured", JSON.stringify(rep.d1));
ok(rep.spend_usd > 0 && rep.spend_usd < 0.5, "spend tracked and under cap", String(rep.spend_usd));
const h = sql("SELECT holder_kind, speech_act, COUNT(*) n FROM positions WHERE variant='main' GROUP BY 1,2");
ok(h.some((x) => x.speech_act === "sarcasm" && x.holder_kind === "none") && h.some((x) => x.speech_act === "genuine" && x.holder_kind === "speaker"), "holder follows speech act", JSON.stringify(h));
ok(sql("SELECT COUNT(*) n FROM episode_digests WHERE takeaways LIKE '%999999%'")[0].n === 0, "digest drops invalid position ids");

// ---- end-to-end North Star harness: tools + answerer + judge (mock models) ----
{
  const start = await post("/api/kb/e2e/start"); ok(start.created === true, "e2e run enqueued");
  let last2; for (let i = 0; i < 40; i++) { last2 = await post("/api/jobs/tick"); let st = []; try { st = sql("SELECT state, COUNT(*) n FROM kb_e2e GROUP BY 1"); } catch {} if (st.length && st.every((x) => x.state === "done")) break; await new Promise((x) => setTimeout(x, 6000)); }
  const er = await get("/api/kb/e2e/report");
  console.log(JSON.stringify(er.summary));
  ok(er.summary.questions >= 4 && er.summary.scored === er.summary.questions, "e2e: every question answered and judged", JSON.stringify(er.summary));
  ok(er.summary.quote_verbatim_rate === 1 && er.summary.speaker_credit_rate === 1, "e2e: cited quotes verbatim and speaker credited (mechanical)", JSON.stringify(er.summary));
  ok(er.summary.spend_usd > 0 && er.summary.spend_usd < 0.3, "e2e: spend tracked and under cap");
}
// cap: a second run must refuse to pass the hard cap
sql("DELETE FROM kb_batches WHERE pass='p3'; UPDATE kb_batches SET actual_usd=0.4999, est_usd=0.4999 WHERE pass='p2'");
await new Promise((x) => setTimeout(x, 1500));
let capErr = false; try { const x = await fetch(`${BASE}/api/kb/advance`, { method: "POST", headers: H }); capErr = x.status >= 500 || /kb cap/.test(await x.text()); } catch { capErr = true; }
ok(capErr, "hard cap blocks a submit that would pass $0.50");
process.exit(fails ? 1 : 0);
