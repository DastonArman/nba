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
console.log(bad ? `${bad} of ${n} failed` : `chat renderer: ${n}/${n} ok`); process.exit(bad ? 1 : 0);
