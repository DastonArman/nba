// The chat page's own renderer, run on answers cut off mid-way, as they are while one is being written.
import { readFileSync } from "fs";
let n = 0, bad = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { bad++; console.log("FAIL", m); } };
const src = readFileSync("src/chatui.ts", "utf8"), a = src.indexOf("function md(text,S){"), b = src.indexOf('end();return out.join("")}', a);
const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as any)[c]);
const md: (t: string, S: unknown) => string = new Function("E", `${src.slice(a, b)}end();return out.join("")}; return md;`)(E);
const full = "**Houston lost the glass.** The Rockets gave up 19 offensive rebounds ⟦3,12⟧.\n\n- **Defense:** it held up\n- *Sengun* sat with fouls\n\n1. First\n2. **Second** thing";
let raw = 0, worst = ""; for (let i = 1; i <= full.length; i++) { const h = md(full.slice(0, i), {}); if (/\*|⟦/.test(h)) { raw++; worst ||= `${JSON.stringify(full.slice(0, i))} -> ${h}`; } }
ok(!raw, `no raw ** or source mark shows at any point while an answer arrives (${raw} of ${full.length} cuts did: ${worst})`);
ok(md("**Houston lost the gl", {}) === "<p><strong>Houston lost the gl</strong></p>", "bold that has not closed yet is already bold");
ok(md(full, {}).includes("<strong>Houston lost the glass.</strong>") && md(full, {}).includes("<li><em>Sengun</em> sat with fouls</li>") && md(full, {}).includes('<ol start="1">'), "the finished answer is drawn as before");
ok(md("He shot 5 * 3 and 2*2", {}).includes("5 * 3"), "a times sign in the middle of a line stays");
// the short answer: the first sentence of a bold opening, large when it is short enough for a headline
const h0 = src.indexOf("const HEAD="), opener: (t: string) => { h: string; rest: string } | null = new Function(`${src.slice(h0, src.indexOf("\nconst clock=", h0)).replace(/\\\\/g, "\\")};return opener;`)();
const top = (t: string) => opener(t)?.h ?? null;
ok(opener("**Houston should win comfortably. The Rockets are better.** More.\n\n- One")?.h === "Houston should win comfortably." && opener("**Houston should win comfortably. The Rockets are better.** More.\n\n- One")?.rest === "The Rockets are better. More.\n\n- One", "the first sentence is the headline, the rest is normal text");
ok(top("**Houston wins.⟦3,12⟧ It is close.**") === "Houston wins.", "a source mark after it doesn't matter");
for (const x of ["Jaren Jackson Jr. has been the best big man.", "C.J. McCollum fits.", "It's Lakers vs. Celtics again.", "He scores 28.5 a game.", "The big change is availability", "Yes!"]) ok(top(`**${x}**`) === x && top(`**${x}`) === x, `one headline, whole: ${x}`);
ok(top("**Dec 20, ESPN:** ruled out again") === null && top("1. **Marlo Dent**: the best") === null && top("## Heading\n**Bold.**") === null && top("Not in the library.") === null && top("**Yes**, he did.") === null, "a label, a list or plain text is no headline");
ok(top(`**${"The Rockets are better at nearly everything that matters in this game ".repeat(2)}.**`) === null, "a long opening keeps the size it had");
{ let two = 0; const t = "**Houston should win comfortably. The Rockets are far better.** And more."; for (let i = 3; i <= t.length; i++) { const x = opener(t.slice(0, i)); if (x && (/[*⟦]/.test(md(x.rest, {})) || !"Houston should win comfortably.".startsWith(x.h.replace(/\*+/g, "")))) two++; } ok(!two, `cut off anywhere it only grows, with no stray marks (${two})`); }
console.log(bad ? `${bad} of ${n} failed` : `chat renderer: ${n}/${n} ok`); process.exit(bad ? 1 : 0);
