// The chat page's own renderer, run on answers cut off mid-way, as they are while one is being written.
import { ANSWER_JS } from "../src/chatui";
let n = 0, bad = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { bad++; console.log("FAIL", m); } };
const src = ANSWER_JS, a = src.indexOf("// A rank out of 30"), b = src.indexOf("\nconst clock=", a);
const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as any)[c]);
const { md, open }: { md: (t: string, S: unknown, F?: Record<string, string>) => string; open: (t: string, most: number) => { h: string; rest: string } | null } = new Function("E", `${src.slice(a, b)};return {md,open:opener};`)(E);
const full = "**Houston lost the glass.** The Rockets gave up 19 offensive rebounds ⟦3,12⟧.\n\n- **Defense:** it held up\n- *Sengun* sat with fouls\n\n1. First\n2. **Second** thing";
let raw = 0, worst = ""; for (let i = 1; i <= full.length; i++) { const h = md(full.slice(0, i), {}); if (/\*|⟦/.test(h)) { raw++; worst ||= `${JSON.stringify(full.slice(0, i))} -> ${h}`; } }
ok(!raw, `no raw ** or source mark shows at any point while an answer arrives (${raw} of ${full.length} cuts did: ${worst})`);
ok(md("**Houston lost the gl", {}) === "<p><strong>Houston lost the gl</strong></p>", "bold that has not closed yet is already bold");
ok(md(full, {}).includes("<strong>Houston lost the glass.</strong>") && md(full, {}).includes("<li><em>Sengun</em> sat with fouls</li>") && md(full, {}).includes('<ol start="1">'), "the finished answer is drawn as before");
ok(md("He shot 5 * 3 and 2*2", {}).includes("5 * 3"), "a times sign in the middle of a line stays");
// the short answer: the first sentence of a bold opening, large when it is short enough for a headline
const opener = (t: string, most = 110) => open(t, most);
const top = (t: string) => opener(t)?.h ?? null;
ok(opener("**Houston should win comfortably. The Rockets are better.** More.\n\n- One")?.h === "Houston should win comfortably." && opener("**Houston should win comfortably. The Rockets are better.** More.\n\n- One")?.rest === "The Rockets are better. More.\n\n- One", "the first sentence is the headline, the rest is normal text");
ok(top("**Houston wins.⟦3,12⟧ It is close.**") === "Houston wins.", "a source mark after it doesn't matter");
for (const x of ["Jaren Jackson Jr. has been the best big man.", "C.J. McCollum fits.", "It's Lakers vs. Celtics again.", "He scores 28.5 a game.", "The big change is availability", "Yes!"]) ok(top(`**${x}**`) === x && top(`**${x}`) === x, `one headline, whole: ${x}`);
ok(top("**Dec 20, ESPN:** ruled out again") === null && top("1. **Marlo Dent**: the best") === null && top("## Heading\n**Bold.**") === null && top("Not in the library.") === null && top("**Yes**, he did.") === null, "a label, a list or plain text is no headline");
ok(top(`**${"The Rockets are better at nearly everything that matters in this game ".repeat(2)}.**`) === null, "a long opening keeps the size it had");
{ let two = 0; const t = "**Houston should win comfortably. The Rockets are far better.** And more."; for (let i = 3; i <= t.length; i++) { const x = opener(t.slice(0, i)); if (x && (/[*⟦]/.test(md(x.rest, {})) || !"Houston should win comfortably.".startsWith(x.h.replace(/\*+/g, "")))) two++; } ok(!two, `cut off anywhere it only grows, with no stray marks (${two})`); }
ok(!!opener(`**${"The Rockets are better at nearly everything that matters in this game ".repeat(2)}.**`, 230), "on the poster a longer one still fits, a size smaller");
ok(md("- **He is back:** One reason ⟦3⟧. Another.\n- Plain", {}) === "<ul><li><strong>He is back</strong><p>One reason. Another.</p></li><li>Plain</li></ul>", "the point on its own line, the reason under it");
ok(opener("**He played St. John on Dec. 23 vs. Boston. Then he sat.**", 110)?.h === "He played St. John on Dec. 23 vs. Boston.", "a date, a name and vs. end no sentence");
ok(opener("**The Rockets lost because** of threes. They miss *Sengun*.\n\nMore.", 230)?.h === "The Rockets lost because of threes." && opener("**The Rockets lost because** of threes. They miss *Sengun*.\n\nMore.", 230)?.rest === "They miss *Sengun*.\n\nMore." && opener("**Dec 20, ESPN:** ruled out", 230) === null, "bold that stops halfway: the whole sentence is on the poster");
// ranks out of 30 in color: every pattern here is from a real answer
{ const at = (t: string) => [...md(t, {}).matchAll(/class="tn(\d) rkd">([^<]*)</g)].map((m) => `${m[2]}:${m[1]}`).join(" ");
  for (const [t, want] of [["They are 23-7, rank second in offense and 10th in defense", "second:4 10th:3"], ["the current ninth-ranked defense is good", "ninth-ranked:3"], ["seventh at limiting opponents’ effective shooting and seventh on the defensive glass, but only 22nd at forcing turnovers", "seventh:3 seventh:3 22nd:1"], ["They rank last in defensive rating and 28th in offensive rating", "last:0 28th:0"], ["Its 25th-ranked shooting efficiency", "25th-ranked:0"], ["They rank **4th in forcing turnovers**", "4th:4"], ["now 12th defensively, fourth at forcing turnovers", "12th:3 fourth:4"], ["ranks 18th in defense and 26th in protecting the ball", "18th:2 26th:0"], ["third in turnovers forced", "third:4"]] as const) ok(at(t) === want, `ranks: ${t} (${at(t)})`);
  for (const t of ["second in the West and 7-3 in their last 10", "Nate Duncan had him third on his list on December 1", "Duncan placed Flagg fourth on Dec. 4", "third in drives but last in potential assists", "he is 25th in offensive rebounding", "first in turnovers", "40th in defense", "the first five minutes on offense"]) ok(!at(t), `no color: ${t} (${at(t)})`); }
// no dashes (his words, Dec 30 2026)
ok(md("It works — for now. Jokic–Murray, Dec 20–21, 99-115, 3 – 5 and ninth-ranked - maybe", {}) === "<p>It works, for now. Jokic-Murray, Dec\u00a020-21, 99-115, 3, 5 and ninth-ranked, maybe</p>" && md("- - a", {}).includes("a"), "a dash between words becomes a comma: " + md("It works — for now. Jokic–Murray, Dec 20–21, 99-115, 3 – 5 and ninth-ranked - maybe", {}));
// a ranking of players: faces by name, and never a half-typed ** on the way
{ const F = { "Cooper Flagg": "<svg></svg>" }, t = "1. **Cooper Flagg:** He drives. He passes.\n2. **Nobody Known**: Good."; let bad2 = ""; for (let i = 4; i <= t.length; i++) { const h = md(t.slice(0, i), {}, F); if (/\*/.test(h)) bad2 ||= h; } ok(!bad2, `no stars while a ranking arrives: ${bad2}`);
  ok(md(t, {}, F).includes("<em>1</em><svg></svg><b>Cooper Flagg</b></div><p>He drives. He passes.</p>") && md(t, {}, F).split("<ol").length === 2 && md(t, {}).includes("<ol start"), "face, name, reason; without faces it is a plain list", ); }
console.log(bad ? `${bad} of ${n} failed` : `chat renderer: ${n}/${n} ok`); process.exit(bad ? 1 : 0);
