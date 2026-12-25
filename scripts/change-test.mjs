// Change-cost fixes F1-F6 against a local Worker. Usage: `npx wrangler d1 migrations apply nba-kb --local`, `npx wrangler dev --local --port 8799`, then node scripts/change-test.mjs
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:8799", INGEST = process.env.INGEST ?? "testingest";
let fails = 0;
const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const H = { authorization: `Bearer ${INGEST}`, "content-type": "application/json" };
const retry = async (f) => { for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (i > 8) throw e; await new Promise((r) => setTimeout(r, 500)); } } };
const post = (p, b = {}) => retry(() => fetch(`${BASE}${p}`, { method: "POST", headers: H, body: JSON.stringify(b) }).then((r) => r.json()));
const sql = (q) => { writeFileSync("/tmp/change-test.sql", q); const o = execSync("python3 scripts/local-sql.py /tmp/change-test.sql", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); return JSON.parse(o); };
const one = (q) => sql(q)[0];
const run = Date.now().toString(36), EXT = `pod:chg-${run}`;
const mk = (over = {}) => Array.from({ length: 12 }, (_, i) => ({ start: i * 20, speaker: over.spk?.[i] ?? (i % 2 ? "Host B" : "Host A"), kind: "analysis", text: over.txt?.[i] ?? `Turn ${i} of change test ${run}: ${i === 10 ? "Wembe helps, " : ""}the defense rotates early and the rim protection numbers hold up all season long.` }));
const item = (segs) => ({ source: "Change Test Show", external_id: EXT, title: "Change test", published_at: "2026-11-01T12:00:00Z", via: "whisper", replace: true, segments: segs });
const ingest = (segs) => post("/api/ingest-segments", { items: [item(segs)] });
const tool = (name, args) => post("/api/kb/tool", { name, args });

await post("/api/kb/init"); await post("/api/kb/embed/step");
let r = await ingest(mk());
ok(r.added === 1, "episode ingested", JSON.stringify(r));
const itemId = one(`SELECT id FROM items WHERE external_id='${EXT}'`).id;
const seg = (i) => one(`SELECT id FROM segments WHERE item_id=${itemId} AND idx=${i}`).id;
const segIds = Array.from({ length: 12 }, (_, i) => seg(i));

// derived rows as the extraction would write them
sql(`INSERT INTO topic_blocks (item_id, idx, start_n, end_n, start_seg, end_seg, words, title) VALUES (${itemId}, 0, 1, 12, ${segIds[0]}, ${segIds[11]}, 300, 'defense talk');`);
const blk = one(`SELECT id FROM topic_blocks WHERE item_id=${itemId}`).id;
const pos = (sp, sum) => `INSERT INTO positions (item_id, block_id, variant, speaker, holder, holder_kind, facet, kind, speech_act, stance, conviction, centrality, word_count, summary, said_at, attribution, prompt_version) VALUES (${itemId}, ${blk}, 'main', '${sp}', '${sp}', 'speaker', 'defense', 'evaluation', 'genuine', 'bullish', 'firm', 'segment', 30, '${sum}', '2026-11-01', 'verified', 'p1');`;
sql(pos("Host A", `A likes the rim protection ${run}`) + pos("Host B", `B agrees on rotations ${run}`) + pos("Host A", `A says rotations are early ${run}`));
const [P1, P2, P3] = sql(`SELECT id FROM positions WHERE item_id=${itemId} ORDER BY id`).map((x) => x.id);
const Q = (p, i, role) => `INSERT INTO position_quotes (position_id, segment_id, quote, role) VALUES (${p}, ${segIds[i]}, 'rim protection numbers', '${role}');`;
sql(Q(P1, 2, "thesis") + Q(P1, 4, "evidence") + Q(P2, 3, "thesis") + Q(P3, 8, "thesis") + Q(P3, 10, "evidence"));
sql(`INSERT INTO position_entities (position_id, entity, role) VALUES (${P1}, 'rudy gobert', 'primary'), (${P2}, 'rudy gobert', 'primary'), (${P3}, 'rudy gobert', 'primary');
INSERT INTO episode_digests (item_id, summary, takeaways, prompt_version) VALUES (${itemId}, 'digest', '[]', 'p3');
INSERT INTO kb_item_versions (item_id, transcript_hash, label_version, prompt_version) VALUES (${itemId}, 'x', 'y', 'p1');
UPDATE positions SET status='ok', judge_version='j1', judge_entailed='yes', judge_modality='own_view', judge_holder_ok='yes' WHERE item_id=${itemId};
INSERT INTO kb_embedded (vec_id, kind, ref, item_id, chars, ts) VALUES ('p${P1}','p',${P1},${itemId},10,0), ('p${P2}','p',${P2},${itemId},10,0), ('b${blk}','b',${blk},${itemId},10,0), ('d${itemId}','d',${itemId},${itemId},10,0);`);
const quotes0 = one(`SELECT COUNT(*) n FROM position_quotes WHERE position_id IN (${P1},${P2},${P3})`).n;

// ---- F1: same words, new labels (turns 2 and 4 -> Host B, 8 -> Host B, so P3's quotes split)
r = await ingest(mk({ spk: { 2: "Host B", 4: "Host B", 8: "Host B" } }));
ok(r.relabeled === 1 && r.staged === 0 && r.replaced === 0, "F1 relabel in place (no replace, no shadow)", JSON.stringify(r));
ok(/Wemby helps/.test(one(`SELECT text FROM segments WHERE id=${segIds[10]}`).text), "F1 a spelling the glossary fixed does not count as changed words (Dec 24: 6 episodes were staged for this)");
ok(sql(`SELECT id FROM segments WHERE item_id=${itemId} ORDER BY idx`).map((x) => x.id).join() === segIds.join(), "F1 segment ids unchanged");
ok(one(`SELECT COUNT(*) n FROM position_quotes WHERE position_id IN (${P1},${P2},${P3})`).n === quotes0, "F1 quotes all still there", `${quotes0}`);
const p1 = one(`SELECT speaker, holder, status, judge_version FROM positions WHERE id=${P1}`), p2 = one(`SELECT speaker, status, judge_version FROM positions WHERE id=${P2}`), p3 = one(`SELECT status, judge_version FROM positions WHERE id=${P3}`);
ok(p1.speaker === "Host B" && p1.holder === "Host B", "F1 position speaker and holder recomputed in SQL", JSON.stringify(p1));
ok(p1.judge_version === null, "F1 changed position queued for re-judge", JSON.stringify(p1));
ok(p2.judge_version === "j1" && p2.speaker === "Host B", "F1 untouched position keeps its judge verdict", JSON.stringify(p2));
ok(p3.status === "held" && p3.judge_version === "relabel", "F1 split-quote position held for re-extract", JSON.stringify(p3));
ok(one(`SELECT COUNT(*) n FROM kb_embedded WHERE vec_id='p${P1}'`).n === 0 && one(`SELECT COUNT(*) n FROM kb_embedded WHERE vec_id='p${P2}'`).n === 1, "F1 only the changed position loses its embedded row (same vector id is rewritten later)");
ok(one(`SELECT COUNT(*) n FROM items WHERE id=${itemId} AND body LIKE '%[Host B]%'`).n === 1, "F1 item body relabeled");
ok(one(`SELECT COUNT(*) n FROM segments_fts WHERE segments_fts MATCH 'rotates'`).n > 0, "F1 FTS still intact");
r = await ingest(mk({ spk: { 2: "Host B", 4: "Host B", 8: "Host B" } }));
ok(r.relabeled === 1 || r.duplicate === 1, "F1 repeat post is a no-op", JSON.stringify(r));
const qp = await tool("query_positions", { entity: "rudy gobert", limit: 15 });
const byId = Object.fromEntries((qp.results ?? []).map((x) => [x.position_id, x]));
ok(byId[P2]?.judge_status === "verified" && byId[P1]?.judge_status === "unverified", "MCP returns judge_status verified|unverified", JSON.stringify(Object.values(byId).map((x) => [x.position_id, x.judge_status])));
ok(!byId[P3], "held position is hidden from MCP");

// ---- F2: deleting a cited segment is refused
let refused = false; try { sql(`DELETE FROM segments WHERE id=${segIds[3]}`); } catch (e) { refused = /FOREIGN KEY/i.test(String(e.stderr ?? e.message)); }
ok(refused, "F2 deleting a segment that a quote cites is refused (no silent cascade)");
ok(one(`SELECT COUNT(*) n FROM position_quotes WHERE position_id=${P2}`).n === 1, "F2 quote survived the refused delete");

// ---- F3: changed words -> hidden shadow, then gated swap
const OLD = "oldtoken" + run, NEW1 = "newtokenone" + run, NEW3 = "newtokenthree" + run;
sql(`UPDATE segments SET text = text || ' ${OLD}' WHERE id=${segIds[5]}; INSERT INTO segments_fts(segments_fts) VALUES('rebuild');`);
const search = async (w) => ((await tool("search_corpus", { query: w })).segments?.results ?? []).length;
ok((await search(OLD)) === 1, "F3 live episode searchable before the change");
const txt = (t) => mk({ spk: { 2: "Host B", 4: "Host B", 8: "Host B" }, txt: { 5: `Turn 5 of change test ${run}: ${t}` } });
r = await ingest(txt(NEW1));
ok(r.staged === 1 && r.replaced === 0, "F3 text change is staged, not replaced", JSON.stringify(r));
const b1 = one(`SELECT * FROM kb_builds ORDER BY created_at DESC, rowid DESC LIMIT 1`);
ok(/Wemby helps/.test(one(`SELECT text FROM segments WHERE item_id=${b1.shadow_item_id} AND idx=10`).text), "F3 shadow text gets the spelling fixes too");
ok(one(`SELECT COUNT(*) n FROM positions WHERE item_id=${itemId}`).n === 3, "F3 live item keeps all its positions while the shadow builds");
ok((await search(OLD)) === 1 && (await search(NEW1)) === 0, "F3 search still serves the old build and hides the shadow");
let pr = await post("/api/kb/promote");
ok(pr.length === 1 && pr[0].status === "staging", "F3 promote waits while extraction is unfinished", JSON.stringify(pr));
// second change supersedes the unfinished shadow
r = await ingest(txt("second version " + run));
ok(r.staged === 1, "F3 newer change staged", JSON.stringify(r));
ok(one(`SELECT status FROM kb_builds WHERE build_id='${b1.build_id}'`).status === "superseded" && one(`SELECT COUNT(*) n FROM items WHERE build_of=${itemId}`).n === 1, "F3 unfinished shadow is superseded and deleted (one shadow left)");
// a shadow with a quote-less position fails its gates and never goes live
let sh = one(`SELECT shadow_item_id s, build_id FROM kb_builds WHERE status='staging'`);
const shadowRows = (S, quoted, stamped) => {
  const v = stamped ? "'v:test'" : "NULL";
  sql(`INSERT INTO topic_blocks (item_id, idx, start_n, end_n, start_seg, end_seg, words, title, version_id) VALUES (${S}, 0, 1, 12, 1, 1, 300, 'shadow block', ${v});
  INSERT INTO episode_digests (item_id, summary, takeaways, prompt_version, version_id) VALUES (${S}, 'shadow digest', '[]', 'p3', ${v});`);
  const b = one(`SELECT id FROM topic_blocks WHERE item_id=${S}`).id, sg = one(`SELECT id FROM segments WHERE item_id=${S} AND idx=3`).id;
  sql(`INSERT INTO positions (item_id, block_id, variant, speaker, holder, holder_kind, facet, kind, speech_act, stance, conviction, centrality, word_count, summary, said_at, attribution, prompt_version, version_id) VALUES (${S}, ${b}, 'main', 'Host B', 'Host B', 'speaker', 'defense', 'evaluation', 'genuine', 'bullish', 'firm', 'segment', 30, 'new build position ${run}', '2026-11-01', 'verified', 'p1', ${v});`);
  const p = one(`SELECT id FROM positions WHERE item_id=${S}`).id;
  sql(`INSERT INTO position_entities (position_id, entity, role, raw_mention) VALUES (${p}, 'rudy gobert', 'primary', 'Gobert');` + (quoted ? `INSERT INTO position_quotes (position_id, segment_id, quote, role) VALUES (${p}, ${sg}, 'rim protection numbers', 'thesis');` : "") + `INSERT OR REPLACE INTO kb_done_items (item_id, tranche, done_at) VALUES (${S}, 1, 0);`);
  return b;
};
shadowRows(sh.s, false, true);
pr = await post("/api/kb/promote");
ok(pr[0]?.status === "failed" && pr[0].detail.quoteless === 1, "F3 gate: quote-less position fails the build", JSON.stringify(pr));
ok(one(`SELECT ep_status FROM items WHERE id=${sh.s}`).ep_status === "staging" && one(`SELECT ep_status FROM items WHERE id=${itemId}`).ep_status === "live", "F3 failed build never serves; live item untouched");
// third change, good build
r = await ingest(txt(NEW3));
ok(r.staged === 1 && one(`SELECT COUNT(*) n FROM items WHERE build_of=${itemId}`).n === 1 && one(`SELECT COUNT(*) n FROM positions WHERE summary = 'new build position ${run}'`).n === 0, "F3 failed shadow cleaned up when the next build starts", JSON.stringify(r));
sh = one(`SELECT shadow_item_id s, build_id FROM kb_builds WHERE status='staging'`);
const blk3 = shadowRows(sh.s, true, true);
pr = await post("/api/kb/promote");
ok(pr[0]?.status === "pending_vec", "F3 gates pass, build waits for vectors", JSON.stringify(pr));
ok((await search(OLD)) === 1 && (await search(NEW3)) === 0, "F3 pending_vec still invisible, old build still serving");
ok(one(`SELECT ep_status FROM items WHERE id=${sh.s}`).ep_status === "pending_vec", "F3 shadow marked pending_vec");
sql(`INSERT INTO kb_embedded (vec_id, kind, ref, item_id, chars, ts) VALUES ('b${blk3}','b',${blk3},${sh.s},10,0), ('d${sh.s}','d',${sh.s},${sh.s},10,0);`);
pr = await post("/api/kb/promote");
ok(pr[0]?.status === "live", "F3 swap after vector parity", JSON.stringify(pr));
ok(one(`SELECT ep_status, external_id FROM items WHERE id=${sh.s}`).external_id === EXT && one(`SELECT ep_status FROM items WHERE id=${sh.s}`).ep_status === "live", "F3 new build owns the external id and is live");
ok(one(`SELECT COUNT(*) n FROM items WHERE id=${itemId}`).n === 0 && one(`SELECT COUNT(*) n FROM positions WHERE item_id=${itemId}`).n === 0 && one(`SELECT COUNT(*) n FROM kb_embedded WHERE item_id=${itemId}`).n === 0, "F3 old build fully deleted (items, positions, vectors rows) with no FK error");
ok((await search(NEW3)) === 1 && (await search(OLD)) === 0, "F3 search now serves the new build only");
ok(one(`SELECT COUNT(*) n FROM items WHERE external_id LIKE '${EXT}%'`).n === 1, "F3 exactly one item for the episode");
const q2 = await tool("query_positions", { entity: "rudy gobert", limit: 15 });
const mine = (q2.results ?? []).filter((x) => x.summary.includes(run));
ok(mine.length === 1 && mine[0].summary.startsWith("new build position"), "F3 MCP serves only the new build's positions", JSON.stringify(mine.map((x) => x.summary)));
ok(one(`SELECT raw_mention FROM position_entities WHERE position_id IN (SELECT id FROM positions WHERE item_id=${sh.s})`).raw_mention === "Gobert", "F6 raw_mention stored next to the linked entity");
ok(one(`SELECT COUNT(*) n FROM positions WHERE item_id=${sh.s} AND version_id IS NOT NULL`).n === 1, "F4 derived rows carry a version_id");

// ---- F3: a delete that was cut off after the swap is finished by the next pass, and a pass out of time says so
const lost = `lost-${run}`, held = `held-${run}`;
sql(`INSERT INTO items (source_id, external_id, title, published_at, body, ep_status) SELECT source_id, '${EXT}#retired-${lost}', 'cut off', published_at, 'x', 'retired' FROM items WHERE id=${sh.s};
INSERT INTO items (source_id, external_id, title, published_at, body, ep_status) SELECT source_id, 'pod:${held}', 'held show', published_at, 'x', 'retired' FROM items WHERE id=${sh.s};`);
const lostId = one(`SELECT id FROM items WHERE external_id='${EXT}#retired-${lost}'`).id, heldId = one(`SELECT id FROM items WHERE external_id='pod:${held}'`).id;
sql(`INSERT INTO segments (item_id, idx, kind, text) VALUES (${lostId}, 0, 'analysis', 'left behind');
INSERT INTO kb_builds (build_id, live_item_id, shadow_item_id, reason, transcript_hash, label_version, status, created_at) VALUES ('${lost}', ${lostId}, ${sh.s}, 't', 'x', 'y', 'live', 1), ('${held}', ${heldId}, ${sh.s}, 't', 'x', 'y', 'live', 1);`);
pr = await post("/api/kb/promote?budget_ms=0");
ok(pr.length === 1 && pr[0].status === "more" && one(`SELECT COUNT(*) n FROM items WHERE id=${lostId}`).n === 1, "F3 out of time: nothing started, work reported as left", JSON.stringify(pr));
pr = await post("/api/kb/promote");
ok(pr.some((x) => x.build_id === lost && x.status === "cleaned") && one(`SELECT COUNT(*) n FROM items WHERE id=${lostId}`).n === 0 && one(`SELECT COUNT(*) n FROM segments WHERE item_id=${lostId}`).n === 0, "F3 leftover old build is deleted by the next pass", JSON.stringify(pr));
ok(one(`SELECT COUNT(*) n FROM items WHERE id=${heldId}`).n === 1, "F3 a hidden episode that merely reuses an old item id is never deleted");
const plan = (q) => sql(`EXPLAIN QUERY PLAN ${q}`).map((x) => x.detail).join(" | ");
ok(!/SCAN/.test(plan("DELETE FROM segments WHERE item_id=1") + plan("DELETE FROM positions WHERE item_id=1") + plan("SELECT vec_id FROM kb_embedded WHERE item_id=1")), "F3 deleting a build scans no whole table", plan("DELETE FROM positions WHERE item_id=1"));

// ---- legacy flag
sql(`UPDATE items SET legacy=1 WHERE id=${sh.s}; INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('exclude_legacy','1');`);
ok((await search(NEW3)) === 0, "legacy episodes drop out of search when exclude_legacy=1");
sql(`INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('exclude_legacy','0');`);
ok((await search(NEW3)) === 1, "...and come back when it is 0");

// ---- F5: ASR + labels to R2
const asr = JSON.stringify({ words: Array.from({ length: 500 }, (_, i) => ({ w: "w" + i, s: i * 0.3, e: i * 0.3 + 0.2 })) });
let put = await retry(() => fetch(`${BASE}/api/kb/artifact?id=${encodeURIComponent(EXT)}&kind=asr`, { method: "PUT", headers: H, body: asr }).then((x) => x.json()));
ok(put.bytes === asr.length && /^[0-9a-f]{64}$/.test(put.sha256), "F5 ASR JSON stored in R2", JSON.stringify(put));
const got = await retry(() => fetch(`${BASE}/api/kb/artifact?id=${encodeURIComponent(EXT)}&kind=asr`, { headers: H }));
ok((await got.text()) === asr && got.headers.get("x-sha256") === put.sha256, "F5 round trip is byte-identical");
ok(one(`SELECT bytes FROM kb_artifacts WHERE external_id='${EXT}' AND kind='asr'`).bytes === asr.length, "F5 inventory row written");
const bad = await fetch(`${BASE}/api/kb/artifact?id=x&kind=other`, { method: "PUT", headers: H, body: "{}" });
ok(bad.status === 400, "F5 unknown kind refused");

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
