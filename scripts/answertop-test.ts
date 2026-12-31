// Who stands on top of an answer, and when the page is told, while the answer arrives piece by piece.
import { dressOf, faceFor, topper, type Cast } from "../src/answertop";
import { hasPoster } from "../src/playerart";
import { pointKey, voiceFace, voiceFaces, voicePoints } from "../src/voiceface";
import { VOICES } from "../src/voiceface.data";
let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, JSON.stringify(x)); } };
const CAST: Cast = { men: ([[186, "Alperen Sengun", "10", 6], [183, "Kevin Durant", "10", 5], [113, "Cooper Flagg", "6", 5], [251, "Cedric Coward", "29", 2], [467, "Dylan Harper", "24", 2], [396, "VJ Edgecombe", "20", 2]] as const).map(([pid, name, team, power]) => ({ pid, name, team, power, short: name.split(" ").slice(-1)[0] })), teams: [{ id: "10", nick: "Rockets" }, { id: "6", nick: "Mavericks" }], names: new Set() };
const c = CAST, pid = (name: string) => c.men.find((m) => m.name === name)!.pid, who = (q: string, a: string) => faceFor(q, a, c.men, c.teams);
const HOU = c.men.find((m) => m.name === "Alperen Sengun")!.team, star = c.men.filter((m) => m.team === HOU && hasPoster(m.pid)).sort((a, b) => b.power - a.power)[0];
const Q = "How have the Rockets changed this season?", A = "**The Rockets changed most on offense, which now runs through Alperen Şengün.** Then more.\n\n1. **Cooper Flagg**: He drives.\n2. **Nobody Known**: Good.";
ok(who(Q, A).pid === pid("Alperen Sengun"), "a team question: the man its first sentence names", who(Q, A)); ok(who(Q, "**They are deeper.** Then Alperen Şengün.").pid === star.pid, "nobody named there: the team's best"); ok(who("Is Cooper Flagg good?", A).pid === pid("Cooper Flagg"), "the man in the question comes first");
ok(who("Who will win?", "Hard to say.").team === "", "nobody and no team: no color");
{ const d = dressOf(Q, A, c); ok(d.men.length === 1 && d.men[0][0] === "Cooper Flagg", "only a name we know gets a face", d.men); }
// an expert's face takes the place of the dot when a point is his view alone: real points of Dec 2026
{ const has = (point: string, men: string[] = [], more = "") => Object.keys(voicePoints(`${more}\n${point}\n`, men)).length === 1;
  ok(has("- **Cheaper and better, with a cost:** Nate Duncan calls it a classic Denver move, shedding salary while adding talent (Dec 17)."), "one expert's view");
  ok(has("- **Dan Favale will probably approve for Golden State.** On Dec. 13, he backed this exact framework while keeping Butler.", ["Butler"]) && has("- **Nate Duncan will probably question Davis’s impact and cost.** In November, he identified this salary framework.", ["Davis"]), "named in the bold words, before any player");
  ok(!has("- **It added defense and energy:** Kris Dunn and Derrick Jones Jr. are the best on-ball defenders Denver has had in years, and Steve Jones credits them with more effort plays.", ["Kris Dunn", "Derrick Jones Jr."]), "a player named first: his would be the face people see");
  ok(!has("- **Jokić and Murray still give them answers:** Sam Vecenie sees their two-man game as a playoff foundation.", ["Jokić", "Murray"]), "players in the bold words");
  ok(!has("- **The two-way case is overwhelming:** Sam Vecenie calls Wembanyama the league’s best player, while Ben Taylor sees an elite offensive player."), "two experts");
  ok(!has("- **The skeptics:** Adam Mares says Denver is good but not a contender (Dec 3). Lowe calls winning three series a high hill.", [], "Zach Lowe said so."), "the second one by his last name only");
  ok(!has("- **The price:** Sam Quinn gives the trade a C+, and Jane Nobody says it was too little."), "a second one nobody has drawn");
  ok(!has("- **Limited games:** He has played 19 of 33 games.") && !has("- **Shot hunting:** Duncan thought he was taking too many shots."), "no full name, no face: there are two Duncans");
  ok(!Object.keys(voicePoints("- **A point:** Nate Duncan calls it", [], false)).length, "a point still being written has none: a second name may come");
  ok(voicePoints("- **Jokić’s “best” – so far:** Nate Duncan says so.\n", [])[pointKey("Jokić&#39;s &quot;best&quot;, so far".replace(/&[^;]*;/g, ""))], "the browser finds the point after changing its marks");
  ok(voiceFace("Steve Jones", 40).includes("/f/player-v") && voiceFace("Steve Jones Jr.", 40) === voiceFace("Steve Jones", 40) && !voiceFace("Cody", 40) && !voiceFace(null, 40) && !voiceFace("Guest A", 40), "by full name, with or without Jr., and nobody else");
  ok(voiceFaces(["Nate Duncan", "Nobody Known"], 44).every((x) => !x) && voiceFaces(["Nate Duncan", "Ben Taylor"], 44).every(Boolean), "a short list: every face or none"); ok(new Set(VOICES).size === VOICES.length && VOICES.every((v) => voiceFace(v, 40)), "every voice in the list has a drawing");
  const E = "**The trade helped.**\n\n- **Cheaper and better:** Nate Duncan calls it a classic move.\n- **It changed:** Adam Mares says the team is different.\n"; void (async () => { const out: any[] = [], t = topper(Q, Promise.resolve(CAST), (o) => out.push(o)); await Promise.resolve(); await Promise.resolve(); for (let i = 1; i <= E.length; i++) t.see(E.slice(0, i)); await t.end(E); const v = out.filter((o) => o.t === "voices"); ok(v.length === 2 && Object.keys(v[0].d).length === 1 && Object.keys(v[1].d).length === 2, "while it is written: each face once, when its point is finished", v.length); })();
}
void (async () => {
  for (const step of [1, 7, 60]) {
    const out: any[] = [], t = topper(Q, Promise.resolve(c), (o) => out.push(o)); await Promise.resolve(); await Promise.resolve();
    ok(out.length === 1 && out[0].d.team === HOU && !out[0].d.him, `${step}: the color is there before a word`, out.map((o) => o.t)); let early = "";
    for (let i = step; i < A.length + step; i += step) { const was = out.length; t.see(A.slice(0, i)); if (out.length > was && out.at(-1).t === "face" && !A.slice(0, i).includes("Flagg**")) early = A.slice(0, i); }
    const d = await t.end(A), covers = out.filter((o) => o.t === "cover"); ok(covers.length === 2 && covers[1].d.team === HOU && covers[1].d.him && d.pid === pid("Alperen Sengun"), `${step}: he steps in once, and what is saved is what was shown`, covers.length);
    ok(!early && out.filter((o) => o.t === "face").length === 1, `${step}: one face, not before the whole name`, early);
  }
  { const out: any[] = [], t = topper(Q, Promise.resolve(null), (o) => out.push(o)); t.see(A); const d = await t.end(A); ok(!out.length && !d.team, "no names loaded: no top, and still an answer", d); }
  { const out: any[] = [], t = topper(Q, Promise.reject(new Error("down")), (o) => out.push(o)); t.see(A); const d = await t.end(A); ok(!out.length && !d.team, "the database is down: the same", d); }
  console.log(bad ? `${bad} of ${n} failed` : `answer tops: ${n}/${n} ok`); process.exit(bad ? 1 : 0);
})();
