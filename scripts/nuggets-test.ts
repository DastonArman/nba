import { nuggetsOf } from "../src/nuggets";
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log("FAIL", m); } };
const P = (o: any) => ({ seg: 1, item: 1, idx: 0, speaker: "Zach Lowe", show: "x", episode: "e", date: "2026-12-14", link: null, text: "", before: null, tier: 1, rated: "", why: "", probably: false, relayed: null, score: 1, ...o });
const ps = [
  P({ item: 1, score: 9, text: "Yeah, so Golden State has a 124 offensive rating with Curry on the floor this year. It is wild." }),
  P({ item: 2, score: 8, speaker: "Nate Duncan", date: "2026-12-12", text: "Short one. They will shoot a lot of threes against physical teams, which is Houston's question." }),
  P({ item: 1, score: 7, text: "Another sentence from the same episode and speaker that should be skipped entirely here." }),
  P({ item: 3, score: 6, gist: "x", text: "Eight words are in this sentence for sure okay." }),
];
const n = nuggetsOf(ps as any);
ok(n.length === 2, `two lines, got ${n.length}`);
ok(n[0].includes("124 offensive rating") && n[0].endsWith("Zach Lowe, Dec 14"), "first line carries the number, speaker and date: " + n[0]);
for (const l of n) { const body = l.slice(1, l.indexOf("”")); ok(body.split(" ").length <= 15, "at most 15 words"); ok(ps.some((p) => p.text.includes(body)), "exact words from a passage: " + body); }
console.log(bad ? `${bad} failed` : "nuggets: all ok"); process.exit(bad ? 1 : 0);
