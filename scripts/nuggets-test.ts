import { aboutWords, nuggetsOf, readsAlone } from "../src/nuggets";
import { aboutLine } from "../src/chat";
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
ok(n[0].includes("124 offensive rating") && n[0].endsWith("Lowe, Dec 14"), "first line carries the number, speaker and date: " + n[0]);
for (const l of n) { const body = l.slice(1, l.indexOf("”")); ok(body.split(" ").length <= 15, "at most 15 words"); ok(ps.some((p) => p.text.includes(body)), "exact words from a passage: " + body); }
{ // a long turn found for the Rockets also holds small talk: only a sentence that names them is shown (his recording, Dec 28 2026)
  const talk = P({ item: 5, score: 9, speaker: "Tim MacMahon", text: "New Year's here now, All-Star be here before you know it. Houston gave up 19 offensive rebounds and lost the glass badly tonight. Anyway, moving on to the mailbag." });
  const small = P({ item: 6, score: 8, speaker: "Brian Windhorst", text: "Christmas was great and I ate about 14 cookies with the family." });
  { const a = (players: string[], teams: string[] = [], people: string[] = []) => aboutLine({ players, teams, people });
    ok(a([], ["Houston Rockets", "Portland Trail Blazers"]) === "About the Rockets and the Blazers" && a(["Alperen Sengun"], ["Golden State Warriors"]) === "About Alperen Sengun and the Warriors", "the first step says what the question is about");
    ok(a(["steph"]) === "" && a([]) === "", "a name still spelled the way it was typed isn't shown"); ok(a(["Shai Gilgeous-Alexander", "Kentavious Caldwell-Pope"], ["Portland Trail Blazers"]) === "About Shai Gilgeous-Alexander and Kentavious Caldwell-Pope", "and never more names than fit"); }
  const about = aboutWords([{ name: "Houston Rockets", kind: "team" }, { name: "Jabari Smith Jr.", kind: "player" }]), got = nuggetsOf([talk, small] as any, 6, about);
  ok(about.join() === "Houston,Rockets,Smith", "the words that mean the subject: " + about.join());
  ok(got.length === 1 && got[0].includes("19 offensive rebounds") && !got.join().includes("All-Star"), "with a subject, only lines that name it: " + got.join(" | "));
  ok(nuggetsOf([talk] as any).length === 1, "a question with no subject still gets a line");
}
for (const s of ["It's all coming up right here at Locked On Rockets.", "the Rockets, I just, I can't figure out what's going on with the Rockets.", "that's, that's a, this is a wake up call for this Rockets team.", "Interesting loss for the Rockets, we'll talk about that.", "Here's more on the Celtics and their long trip out West:", "Jalen Brunson) took, what, a hundred (million) less?", "because LeBron had the Lakers back in contention.", "I don't think it's possible if Jokic doesn't...", "man, I know you follow the Celtics very closely, right?", "After spraining his right ankle on Sunday, Rockets forward Jabari Smith Jr.", "had a hard time slowing down the Celtics bench tonight."]) ok(!readsAlone(s), "left out: " + s);
for (const s of ["The Celtics have won a million games in a row.", "Nikola Jokic has been more like the 10th best player in the NBA.", "Neither the Spurs nor the Rockets can shoot.", "The Celtics shot below 41% effectively last night… and won.", "With Cade Cunningham sidelined by a knee injury, Ausar Thompson has stepped up his game."]) ok(readsAlone(s), "kept: " + s);
ok(nuggetsOf([P({ speaker: "Larry Nance Jr.", text: "like the Celtics have 21 wins and 8 losses this season." })] as any)[0] === "“The Celtics have 21 wins and 8 losses this season.” Nance, Dec 14", "a capital in front, and a last name that isn't Jr.");
console.log(bad ? `${bad} failed` : "nuggets: all ok"); process.exit(bad ? 1 : 0);
