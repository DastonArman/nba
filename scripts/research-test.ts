import { cleanGaps, gapPrompt, mergePacks, researchRounds, SEARCH_STOP_USD, MAX_ROUNDS } from "../src/research";
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log("FAIL", m); } };
const P = (seg: number, o: any = {}) => ({ seg, item: seg, idx: 0, speaker: "Zach Lowe", show: "x", episode: "e", date: "2026-12-14", link: null, text: `passage ${seg} about the Warriors and Curry`, before: null, tier: 1, rated: "", why: "", probably: false, relayed: null, score: 1, ...o });
const pack = (segs: number[]) => ({ plan: { kind: "other", topic: "iq", players: [], teams: [], people: [], queries: [], focus: [], days: 0, rank_by: null, rank_pool: null }, built: "", season_start: "", subjects: [], passages: segs.map((s) => P(s)), notes: [{ title: "Records", text: "x" }], chars: 100, dropped: 0, ms: {} }) as any;

// cleanGaps: at most 3, plain queries, nothing tried twice, "enough" means none
const tried = new Set<string>();
ok(cleanGaps({ enough: true, gaps: [{ query: "anything at all", why: "" }] }, tried).length === 0, "enough = no searches");
const g = cleanGaps({ enough: false, gaps: [{ query: "Warriors defense without Curry", why: "" }, { query: "warriors defense without curry", why: "" }, { query: "x", why: "" }, { query: "Butler knee return timeline", why: "" }, { query: "Draymond Green abdominal injury", why: "" }, { query: "fourth one too many", why: "" }] }, tried);
ok(g.length === 3 && g[0] === "Warriors defense without Curry" && !g.includes("x"), "three clean, deduped searches: " + JSON.stringify(g));
ok(cleanGaps(null, new Set()).length === 0 && cleanGaps({ gaps: "no" }, new Set()).length === 0, "bad data gives none");
ok(gapPrompt("q?", "2026-12-26", pack([1, 2]).passages).includes("[2] Zach Lowe, 2026-12-14"), "prompt lists passages");

// mergePacks: each segment once, new ones added, old note kept, grouping note not doubled
const m = mergePacks(pack([1, 2, 3]), [pack([3, 4, 5])]);
ok(m.added.map((p) => p.seg).join() === "4,5" && m.pack.passages.length === 5, "only new passages are added");
const m2 = mergePacks(m.pack, [pack([5, 6])]);
ok(m2.pack.notes.filter((n) => n.title.startsWith("How the evidence is grouped")).length <= 1 && m2.pack.notes.some((n) => n.title === "Records"), "one grouping note, records kept");
const many = mergePacks(pack([1]), [pack(Array.from({ length: 40 }, (_, i) => 100 + i))]);
ok(many.added.length === 10, "a round adds at most 10: " + many.added.length);

// researchRounds: stops when nothing is missing, when nothing new turns up, at the round limit and at the spend limit
const run = async (gapsPerRound: string[][], newSegs: number[][], gapUsd = 0.004, start = 0.02) => {
  let r = 0, s = 0; const said: string[] = [];
  const out = await researchRounds(pack([1, 2, 3]), start, { say: (d) => said.push(d), found: () => undefined,
    findGaps: async () => ({ gaps: gapsPerRound[r++] ?? [], usd: gapUsd }), search: async () => pack(newSegs[s++] ?? []) });
  return { ...out, said, asked: r };
};
(async () => {
let o = await run([[]], []);
ok(o.rounds.length === 1 && o.pack.passages.length === 3 && o.asked === 1, "nothing missing: one question, no search");
o = await run([["a b c"], ["d e f"], ["g h i"]], [[10, 11], [12], [13]]);
ok(o.rounds.length === MAX_ROUNDS && o.pack.passages.length === 3 + 2 + 1, `at most ${MAX_ROUNDS} rounds: ${o.rounds.length} / ${o.pack.passages.length}`);
o = await run([["a b c"], ["d e f"]], [[1, 2]]);
ok(o.rounds.length === 1 && o.rounds[0].added === 0, "a search that finds nothing new ends the rounds");
o = await run([["a b c"]], [[10]], 0.004, SEARCH_STOP_USD);
ok(o.asked === 0 && o.said.some((x) => x.includes("Budget")), "at the search limit no round starts");
o = await run([["a b c"], ["d e f"]], [[10], [11]], 0.06, 0.02);
ok(o.usd <= 0.02 + 0.06 * 2 + 1e-9 && o.rounds.length === 2, "spend adds up: " + o.usd);
console.log(bad ? `${bad} failed` : "research: all ok"); process.exit(bad ? 1 : 0);
})();
