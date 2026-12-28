/** A model reply that is not valid JSON (src/kb.ts): the positions that are whole are still read, and nothing made up comes back.
 *  The three broken shapes are the ones found in saved replies on Dec 28 2026 (76 blocks had lost every position). Run: npm run test:kbreply */
import { chainGoesOn, gatePosition, normalizeBlocks, parseJson, salvageList, type Turn } from "../src/kb";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", msg, more); } };
const turn = (i: number, speaker: string, text: string): Turn => ({ id: 100 + i, n: i, speaker, probably: 0, text, words: text.split(" ").length });
const turns = [turn(1, "Nate Duncan", "I think the Kings should wait two months before they move him, there's zero reason not to just wait two months."), turn(2, "Danny Leroux", "Sabonis has more trade value than people think, and I would be patient with it."), turn(3, "Nate Duncan", "The Magic are a lot better with Banchero at the four, that is the lineup I would play.")];
const pos = (speaker: string, t: number, quote: string, name: string) => `{"speaker":"${speaker}","entities":[{"name":"${name}","role":"primary"}],"concept":null,"facet":"trade_fit","subfacet":null,"kind":"evaluation","speech_act":"genuine","attributed_source":null,"stance":"bullish","conviction":"firm","centrality":"segment","summary":"${speaker} gives a view on ${name}.","quotes":[{"turn":${t},"quote":"${quote}","role":"thesis"}],"prior_used":false}`;
const A = pos("Nate Duncan", 1, "there's zero reason not to just wait two months", "Sacramento Kings"), B = pos("Danny Leroux", 2, "Sabonis has more trade value than people think", "Domantas Sabonis"), C = pos("Nate Duncan", 3, "The Magic are a lot better with Banchero at the four", "Orlando Magic");
const good = (list: any[]) => list.filter((p) => p && gatePosition(p, turns, { s: 1, e: 3 }).ok).length;

// a whole reply is read as before
ok(parseJson(`{"positions":[${A},${B},${C}],"reactions":[]}`)?.positions.length === 3, "a valid reply parses");
// 1. a stray word after one quote: that position is lost, the other two are kept, and indexes still line up for reactions
const stray = `{"positions":[${A.replace('"role":"thesis"}]', '"role":"thesis"}Adjust]')},${B},${C}],"reactions":[{"turn":2,"to":1,"type":"pushback"}]}`;
ok(parseJson(stray) === null, "one stray word makes the whole reply invalid JSON");
let got = salvageList(stray, "positions");
ok(got.length === 3 && got[0] === null && good(got) === 2, "the two whole positions are still read, the broken one is a gap", got.map((x) => !!x));
ok(got[1]?.speaker === "Danny Leroux" && salvageList(stray, "reactions")[0]?.to === 1, "a reaction still points at the right position");
// 2. stray characters between two fields
got = salvageList(`{"positions":[${A},${B.replace('"Domantas Sabonis","role"', '"Domantas Sabonis"); "role"')},${C}],"reactions":[]}`, "positions");
ok(got.length === 3 && got[1] === null && good(got) === 2, "stray characters inside one position cost only that position");
// 3. cut off at the token limit in the middle of the third position
got = salvageList(`\`\`\`json\n{"positions":[${A},${B},${C.slice(0, 140)}`, "positions");
ok(got.length === 2 && good(got) === 2, "a reply cut off mid-position keeps the ones before it", got.length);
// a brace or bracket inside spoken words is not structure
got = salvageList(`{"positions":[${A.replace("zero reason", "zero reason")},{"speaker":"x","summary":"he said } and ] and \\" in one line"}],"reactions":[]`, "positions");
ok(got.length === 2 && got[1]?.summary.includes("} and ]"), "braces inside a quoted sentence are left alone");
// nothing to read, and nothing invented
ok(salvageList("I cannot help with that.", "positions").length === 0 && salvageList('{"positions":"none"}', "positions").length === 0, "no list, nothing read");
ok(salvageList(stray, "positions").every((p) => p === null || stray.includes(JSON.stringify(p.quotes[0].quote))), "every position read is in the reply word for word");

// an outline cut off after two blocks: those two keep their titles, the rest is a plain block (not "Whole episode", and not the last title stretched over it)
const long = Array.from({ length: 30 }, (_, i) => turn(i + 1, i % 2 ? "A" : "B", Array.from({ length: 200 }, () => "word").join(" ")));
const cut = `{"blocks":[{"s":1,"e":8,"title":"Kings trade talk","entities":["Sacramento Kings"],"concepts":[],"tone":"calm"},{"s":9,"e":16,"title":"Magic lineups","entities":["Orlando Magic"],"concepts":[],"tone":"calm"},{"s":17,"e":25,"title":"Thunder dep`;
const saved = salvageList(cut, "blocks").filter(Boolean), last = saved[saved.length - 1].e;
const blocks = normalizeBlocks({ blocks: [...saved, { s: last + 1, e: 30, title: "Rest of the episode" }], outline: [] }, long);
ok(saved.length === 2 && blocks[0].title === "Kings trade talk" && blocks[1].title === "Magic lineups" && blocks[1].e === 16, "the blocks it finished keep their turns and titles", blocks.map((b) => `${b.s}-${b.e} ${b.title}`));
ok(blocks.slice(2).every((b) => b.title.startsWith("Rest of the episode") && !b.entities.length) && blocks[blocks.length - 1].e === 30, "the turns after them are covered, with no borrowed title or names", blocks.map((b) => `${b.s}-${b.e} ${b.title}`));

// the chain that reads a batch of episodes: tranche 90 began at slot 100,000 and stopped after every step, because the stop looked at the slot number
ok(chainGoesOn("stored 2 p1 results", 1) && chainGoesOn("p2 processed 6 blocks", 250), "a chain goes on to its next step, however high its slot number");
ok(!chainGoesOn("all stages complete", 5) && !chainGoesOn("no test items", 1), "a finished chain stops");
ok(!chainGoesOn("p2 processed 6 blocks", 3000), "a chain that never finishes still stops");

console.log(fails ? `${fails} of ${n} kbreply checks FAILED` : `${n} kbreply checks passed`);
process.exit(fails ? 1 : 0);
