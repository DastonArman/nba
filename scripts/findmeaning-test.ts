/** What search finds in the shows by meaning (src/findmeaning.ts): the order, what is left out, and that it is silent when nothing fits. Topics and how close they were are real, read on Jan 1 2027. Run: npm run test:findmeaning */
import { DatabaseSync } from "node:sqlite";
import { heardAbout, rankTopics, WORDED, wordsOf, type Topic } from "../src/findmeaning";
let n = 0, bad = 0; const ok = (c: boolean, m: string, got?: unknown) => { n++; if (!c) { bad++; console.log("FAIL", m, got ?? ""); } };
const T = (id: number, title: string, show: string, day: string, outline = "", item = id): Topic => ({ id, item, seg: id * 10, title, outline, episode: "", show, day }), today = "2027-01-01";
const run = (near: [number, number][], worded: number[], topics: Topic[], names: string[], typed = "") => rankTopics(new Map(near), worded, topics, names, today, typed).map((t) => t.id);

const wolves = [T(1, "Who messed up: free throws, officiating, and challenge decisions", "Locked On Timberwolves", "2026-12-17", "The Wolves missed 12 free throws"), T(2, "Free throw struggles", "Locked On Wolves", "2027-01-01", "The hosts discussed the Wolves shooting 11 of 24 from the free line"), T(3, "Memphis game without LaMelo Ball and free throw slump", "The Jon Krawczynski Show", "2026-12-01", "Free throws in Memphis")];
ok(run([[1, 0.65], [2, 0.64], [3, 0.66]], [], wolves, ["Wolves"], "wolves free throw problems")[0] === 2, "the newest one about that very team comes first", run([[1, 0.65], [2, 0.64], [3, 0.66]], [], wolves, ["Wolves"], "wolves free throw problems"));
ok(run([[3, 0.66], [2, 0.6]], [], wolves, ["Wolves"])[0] === 2, "one that never names the team comes after one that does");
ok(!run([[1, 0.45], [2, 0.48]], [], wolves, []).length, "\"pizza delivery\" (0.48 at best) finds nothing");
ok(!run([[4, 0.5]], [], [T(4, "Heat at Celtics preview (2)", "RealGM Radio", "2026-12-24")], []).length, "\"weather tomorrow\" (0.50) finds nothing");
ok(!run([[5, 0.9]], [], [T(5, "Sponsor reads and segment transition", "x", today)], []).length, "an ad is never a result");
ok(run([[6, 0.7], [7, 0.69]], [], [T(6, "A (1)", "x", today, "", 9), T(7, "A (2)", "x", today, "", 9)], []).length === 1, "one line for an episode");
ok(run([], [8], [T(8, "Contender tiers and Luka Doncic conditioning", "The ALL NBA Podcast", "2026-12-08", "Luka")], ["Luka"], "luka conditioning").length === 1, "the very words count without being close by meaning");
ok(run([1, 2, 3, 4, 5, 6].map((i) => [i, 0.7]), [], [1, 2, 3, 4, 5, 6].map((i) => T(i, `t${i}`, "x", today)), []).length === 4, "four at most");
ok(wordsOf("should the warriors blow it up").join() === "warriors,blow" && wordsOf('a" OR b*').length === 0, "only the words that carry it, never a mark", wordsOf("should the warriors blow it up"));

// a topic that is gone and still in the word index, as on the real site: the search for its word goes on without it
const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE topic_blocks (id INTEGER PRIMARY KEY, title TEXT, outline TEXT); CREATE VIRTUAL TABLE topic_blocks_fts USING fts5(title, outline, content='topic_blocks', content_rowid='id');
  INSERT INTO topic_blocks VALUES (1, 'Warriors outlook', ''), (2, 'Warriors trade', ''), (3, 'Nets', ''); INSERT INTO topic_blocks_fts(rowid, title, outline) SELECT id, title, outline FROM topic_blocks;
  DELETE FROM topic_blocks WHERE id = 1; DELETE FROM topic_blocks_fts_docsize WHERE id = 1`);
let broke = false; try { db.prepare("SELECT rowid id FROM topic_blocks_fts WHERE topic_blocks_fts MATCH ? ORDER BY bm25(topic_blocks_fts)").all('"warriors"'); } catch { broke = true; }
ok(broke, "the index here is broken the way the real one was");
ok((db.prepare(WORDED).all('"warriors"') as { id: number }[]).map((x) => x.id).join() === "2", "a deleted topic left in the word index doesn't stop the search");

(async () => {
  const rows = (sql: string) => (/FROM positions/.test(sql) ? [{ id: 50, b: 2 }] : /fts/.test(sql) ? [] : /FROM topic_blocks/.test(sql) ? [{ id: 2, item: 77, seg: 900, title: "Warriors' free throw struggles (2)", outline: "", episode: "e", show: "Dunc'd On Prime (audio)", day: "2026-12-30" }] : []);
  const env: any = { DB: { prepare: (sql: string) => ({ bind: () => ({ all: async () => ({ results: rows(sql) }), first: async () => null, run: async () => ({}) }), first: async () => null, all: async () => ({ results: rows(sql) }), run: async () => ({}) }), batch: async () => [] } };
  ok((await heardAbout(env, "free throws", [], new Date(`${today}T12:00:00Z`))).length === 0, "nothing to read meaning with: no result and no error");
  ok((await heardAbout(env, "a", [])).length === 0, "one letter asks nothing");
  console.log(bad ? `${bad} of ${n} FAILED` : `${n} checks passed`); process.exit(bad ? 1 : 0);
})();
