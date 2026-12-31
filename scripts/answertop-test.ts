// Who stands on top of an answer, and when the page is told, while the answer arrives piece by piece.
import { dressOf, faceFor, topper, type Cast } from "../src/answertop";
import { hasPoster } from "../src/playerart";
let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, JSON.stringify(x)); } };
const CAST: Cast = { men: ([[186, "Alperen Sengun", "10", 6], [183, "Kevin Durant", "10", 5], [113, "Cooper Flagg", "6", 5], [251, "Cedric Coward", "29", 2], [467, "Dylan Harper", "24", 2], [396, "VJ Edgecombe", "20", 2]] as const).map(([pid, name, team, power]) => ({ pid, name, team, power, short: name.split(" ").slice(-1)[0] })), teams: [{ id: "10", nick: "Rockets" }, { id: "6", nick: "Mavericks" }], names: new Set() };
const c = CAST, pid = (name: string) => c.men.find((m) => m.name === name)!.pid, who = (q: string, a: string) => faceFor(q, a, c.men, c.teams);
const HOU = c.men.find((m) => m.name === "Alperen Sengun")!.team, star = c.men.filter((m) => m.team === HOU && hasPoster(m.pid)).sort((a, b) => b.power - a.power)[0];
const Q = "How have the Rockets changed this season?", A = "**The Rockets changed most on offense, which now runs through Alperen Şengün.** Then more.\n\n1. **Cooper Flagg**: He drives.\n2. **Nobody Known**: Good.";
ok(who(Q, A).pid === pid("Alperen Sengun"), "a team question: the man its first sentence names", who(Q, A)); ok(who(Q, "**They are deeper.** Then Alperen Şengün.").pid === star.pid, "nobody named there: the team's best"); ok(who("Is Cooper Flagg good?", A).pid === pid("Cooper Flagg"), "the man in the question comes first");
ok(who("Who will win?", "Hard to say.").team === "", "nobody and no team: no color");
{ const d = dressOf(Q, A, c); ok(d.men.length === 1 && d.men[0][0] === "Cooper Flagg", "only a name we know gets a face", d.men); }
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
