/** Refilling topic blocks that lost every take to a broken reply (refillStep in src/kb.ts), on a database made from the real migrations.
 *  Only those blocks are asked about again, and the takes saved around them are not touched. No model is called here. Run: npm run test:kbrefill */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { refillBlocks, refillStep } from "../src/kb";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", msg, more); } };
function d1(db: DatabaseSync): any {
  const stmt = (sql: string, args: unknown[] = []): any => ({ bind: (...a: unknown[]) => stmt(sql, a), first: async () => db.prepare(sql).get(...(args as any[])) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...(args as any[])), meta: {} }), run: async () => { const r = db.prepare(sql).run(...(args as any[])); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => { const out = []; for (const x of s) out.push(await x.run()); return out; } };
}
const db = new DatabaseSync(":memory:"), env = { DB: d1(db) } as any;
for (const f of fs.readdirSync("migrations").sort()) db.exec(fs.readFileSync("migrations/" + f, "utf8"));
const q = (sql: string, ...a: any[]) => db.prepare(sql).all(...a) as any[];

db.exec("INSERT OR IGNORE INTO sources (id, name, kind) VALUES (1, 'Some Show', 'podcast')");
// the name list refuses to work when it looks empty; these stand in for it (who a name means has its own test, names-test.ts)
for (let i = 0; i < 1000; i++) db.prepare("INSERT INTO names (key, name, norm, bare, kind, proof) VALUES (?, ?, ?, ?, 'person', 'item:1')").run(`test person ${i}`, `Test Person ${i}`, `test person ${i}`, `test person ${i}`);
for (const t of ["Sacramento Kings", "Orlando Magic"]) db.prepare("INSERT INTO names (key, name, norm, bare, kind, proof) VALUES (?, ?, ?, ?, 'team', 'test')").run(t.toLowerCase(), t, t.toLowerCase(), t.toLowerCase());
db.exec("INSERT INTO items (id, source_id, external_id, title, published_at, body, ep_status) VALUES (1, 1, 'pod:1', 'An episode', '2026-12-10T00:00:00Z', 'b', 'live')");
const said = ["I think the Kings should wait two months before they move him, there is zero reason to hurry.", "Sabonis has more trade value than people think, and I would be patient with it.", "The Magic are a lot better with Banchero at the four, that is the lineup I would play.", "I do not buy the Magic as a top four team, the shooting is not there yet."];
said.forEach((t, i) => db.prepare("INSERT INTO segments (id, item_id, idx, speaker, kind, text) VALUES (?, 1, ?, ?, 'analysis', ?)").run(101 + i, i, i % 2 ? "Danny Leroux" : "Nate Duncan", t));
const block = (id: number, idx: number, s: number, e: number, title: string) => db.prepare("INSERT INTO topic_blocks (id, item_id, idx, start_n, end_n, start_seg, end_seg, words, title, entities, concepts, outline) VALUES (?, 1, ?, ?, ?, ?, ?, 40, ?, '[]', '[]', '')").run(id, idx, s, e, 100 + s, 100 + e, title);
block(11, 0, 1, 2, "Kings"); block(12, 1, 3, 4, "Magic");
const reply = (speaker: string, turn: number, quote: string, name: string) => `{"positions":[{"speaker":"${speaker}","entities":[{"name":"${name}","role":"primary"}],"concept":null,"facet":"player_eval","subfacet":null,"kind":"evaluation","speech_act":"genuine","attributed_source":null,"stance":"bullish","conviction":"firm","centrality":"segment","summary":"${speaker} gives a view on ${name}.","quotes":[{"turn":${turn},"quote":"${quote}","role":"thesis"}],"prior_used":false}],"reactions":[]}`;
// block 11 was read fine and has a take; block 12's reply was cut off, so it has none
db.prepare("INSERT INTO positions (id, item_id, block_id, variant, speaker, holder, holder_kind, facet, kind, speech_act, stance, conviction, centrality, word_count, summary, said_at, attribution, prompt_version) VALUES (500, 1, 11, 'main', 'Nate Duncan', 'Nate Duncan', 'speaker', 'trade_fit', 'evaluation', 'genuine', 'bearish', 'firm', 'segment', 20, 'Nate Duncan would wait on a Kings trade.', '2026-12-10', 'verified', 'v3.1-t1')").run();
db.prepare("INSERT INTO position_quotes (position_id, segment_id, quote, role) VALUES (500, 101, 'there is zero reason to hurry', 'thesis')").run();
db.prepare("INSERT INTO kb_results (custom_id, pass, text, processed) VALUES ('b11', 'a5_p2', ?, 1)").run(reply("Nate Duncan", 1, "there is zero reason to hurry", "Sacramento Kings"));
db.prepare("INSERT INTO kb_results (custom_id, pass, text, processed) VALUES ('b12', 'a5_p2', ?, 1)").run(reply("Nate Duncan", 3, "The Magic are a lot better with Banchero at the four", "Orlando Magic").slice(0, 300));
// a block with no takes because the model found none is not broken
block(13, 2, 4, 4, "Banter"); db.prepare("INSERT INTO kb_results (custom_id, pass, text, processed) VALUES ('b13', 'a5_p2', '{\"positions\":[],\"reactions\":[]}', 1)").run();

(async () => {
  const found = await refillBlocks(env);
  ok(found.length === 1 && found[0].id === 12, "only the block whose reply was broken is picked", found);

  // the batch has come back (the model call itself is not part of this test): one good reply, and one for a block that was made again meanwhile
  block(14, 3, 4, 4, "Later"); db.prepare("INSERT INTO kb_results (custom_id, pass, text, processed) VALUES ('b14', 'a5_p2', '{\"positions\":[', 1)").run();
  db.prepare("INSERT INTO kb_report (key, value) VALUES ('refill:blocks', ?)").run(JSON.stringify([{ id: 12, item_id: 1, start_seg: 103 }, { id: 14, item_id: 1, start_seg: 999 }]));
  db.exec("INSERT INTO kb_batches (pass, batch_id, status, n) VALUES ('refill', 'batch_x', 'ingested', 2)");
  db.prepare("INSERT OR REPLACE INTO kb_results (custom_id, pass, text, processed) VALUES ('b12', 'refill', ?, 0)").run(reply("Nate Duncan", 3, "The Magic are a lot better with Banchero at the four", "Orlando Magic"));
  db.prepare("INSERT OR REPLACE INTO kb_results (custom_id, pass, text, processed) VALUES ('b14', 'refill', ?, 0)").run(reply("Danny Leroux", 4, "I do not buy the Magic as a top four team", "Orlando Magic"));
  let last = ""; for (let k = 0; k < 6 && !/finished|nothing/.test(last); k++) last = (await refillStep(env)).action;
  ok(/refill finished: 1 takes in 1 of 2 blocks/.test(last), "the run ends and says what it wrote", last);
  const p12 = q("SELECT p.speaker, q.segment_id, q.quote FROM positions p JOIN position_quotes q ON q.position_id = p.id WHERE p.block_id = 12");
  ok(p12.length === 1 && p12[0].speaker === "Nate Duncan" && p12[0].segment_id === 103, "the lost block has its take, on the right turn", p12);
  const p11 = q("SELECT id, summary FROM positions WHERE block_id = 11");
  ok(p11.length === 1 && p11[0].id === 500 && p11[0].summary === "Nate Duncan would wait on a Kings trade.", "the take saved beside it is the same row as before", p11);
  ok(q("SELECT 1 FROM positions WHERE block_id = 14").length === 0, "a reply for a block that changed meanwhile is dropped");
  ok(q("SELECT 1 FROM kb_batches WHERE pass = 'refill'").length === 0 && (await refillBlocks(env)).every((b) => b.id !== 12), "a later run starts clean and does not ask about the refilled block again");
  ok(q("SELECT COUNT(*) n FROM topic_blocks")[0].n === 4, "no block was removed or added");

  console.log(fails ? `${fails} of ${n} kbrefill checks FAILED` : `${n} kbrefill checks passed`);
  process.exit(fails ? 1 : 0);
})();
