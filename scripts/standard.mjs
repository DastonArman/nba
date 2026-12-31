/**
 * Holds every change to the guide, docs/standard.md (Daston, Dec 31 2026: "something that can enforce that standard, or at least put it into consideration").
 *   node scripts/standard.mjs check   run by npm test: the guide's lines are in order, and what docs/parts.json says about them names real ones
 *   node scripts/standard.mjs pr      on a pull request: a page that looks different was read cold, and a new page says how it meets each base principle. SAID = the pull request's text, BASE = the commit before
 *   node scripts/standard.mjs form    what to fill in
 * It proves the question was asked, not that the answer is right: that takes a reader who didn't build the page.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { routes } from "./parts.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), read = (f) => readFileSync(ROOT + f, "utf8"), CALLS = /^(his (pick|words)|our call)/i, DAY = /^20\d\d-\d\d-\d\d$/;
/** Every line of the guide and of the minimum: its letter and number, and its text. */
export const lines = (text = read("docs/standard.md") + read("docs/polish.md")) => [...text.matchAll(/^- ([A-Z]\d+)\. (.+)$/gm)].map((m) => ({ id: m[1], text: m[2] }));
const plain = (text) => String(text ?? "").replace(/<!--[\s\S]*?-->/g, "").replace(/\r/g, "");
/** What stands after "Name:" at the start of a line, or null. */
const said = (text, name) => { const m = plain(text).match(new RegExp(`^[\\s>*_\`-]*${name}[*_\`]*:[*_\`]*[ \\t]*(.*)$`, "im")); return m ? m[1].trim() : null; };
/** The pages someone said would change: "all" for every page. */
export const named = (text) => { const l = [...plain(text).matchAll(/^[\s>*_-]*looks different[*_]*:[*_]*\s*(.+)$/gim)].map((x) => x[1].toLowerCase()).join(",").split(/[^a-z0-9-]+/).filter(Boolean); return l.includes("all") ? "all" : new Set(l); };
const looks = (text) => { const n = named(text); return n === "all" || [...n].some((x) => x !== "none"); };
const words = (s) => (s ?? "").split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;

export function form(ids = lines().filter((l) => l.id[0] === "B")) {
  return `Looks different: page, page\nRead cold: what the fresh reader found, and what was fixed\nExceptions: none\n\nOnly for a new page:\nJob: what it is for, in one sentence\nWay in and on: where people come from, and where they go next\n${ids.map((l) => `${l.id}: ${l.text.match(/\*\*(.+?)\*\*/)?.[1] ?? ""} (replace with the words on the page that meet it)`).join("\n")}`;
}
/** What a pull request still has to say. `fresh` = addresses the site didn't have before. */
export function missing(text, fresh, rec, all = lines()) {
  const out = [], ids = new Set(all.map((l) => l.id)); if (!looks(text) && !fresh.length) return out;
  if (words(said(text, "Read cold")) < 4) out.push('"Read cold:" what someone who didn\'t build it found wrong in the picture, and what was fixed (docs/look.md). A change nobody can judge by eye: say so there.');
  const ex = said(text, "Exceptions?"); if (!ex) out.push('"Exceptions:" none, or the line of the guide and why.');
  else if (!/^none\b/i.test(ex)) { const got = [...new Set(ex.match(/\b[A-Z]\d+\b/g) ?? [])]; if (!got.length) out.push(`"Exceptions: ${ex.slice(0, 60)}" names no line of the guide.`); for (const id of got) if (!ids.has(id)) out.push(`Exceptions: there is no line ${id}.`); else if (!rec.parts.some((p) => p.exceptions?.some((e) => e.line === id))) out.push(`Exceptions: ${id} is in no row of docs/parts.json yet ("exceptions": line, why, whose, day).`); }
  if (fresh.length) {
    if (words(said(text, "Job")) < 4) out.push(`"Job:" what ${fresh.join(", ")} is for, in one sentence.`);
    if (words(said(text, "Way in and on")) < 4) out.push('"Way in and on:" where people come from to get here, and where they can go next.');
    for (const l of all) if (l.id[0] === "B") { const a = said(text, l.id); if (words(a) < 3 || /replace with the words/.test(a)) out.push(`"${l.id}:" ${l.text.match(/\*\*(.+?)\*\*/)?.[1] ?? ""} The words on the page that meet it.`); }
  }
  return out;
}
/** Everything wrong with the guide, and with what the parts list says about it. */
export function problems(rec, all = lines()) {
  const out = [], ids = all.map((l) => l.id), last = {};
  for (const id of ids) { const k = id[0], n = +id.slice(1); if (n !== (last[k] ?? 0) + 1) out.push(`the guide: ${id} is out of order or there twice`); last[k] = n; }
  for (const l of all) if ("BP".includes(l.id[0]) && !/\((script|reader|both)\)$/.test(l.text)) out.push(`the guide: ${l.id} doesn't say who checks it`);
  for (const p of rec.parts) {
    for (const m of p.misses ?? []) { const id = m.match(/^[A-Z]\d+/)?.[0]; if (!ids.includes(id)) out.push(`${p.id}: "${m.slice(0, 40)}" starts with no line of the guide or the minimum`); }
    for (const e of p.exceptions ?? []) if (!ids.includes(e.line) || words(e.why) < 4 || !CALLS.test(e.whose ?? "") || !DAY.test(e.day ?? "")) out.push(`${p.id}: an exception needs line (one of the guide's), why, whose ("his pick", "his words" or "our call") and day`);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2], rec = JSON.parse(read("docs/parts.json"));
  if (cmd === "check") {
    const l = problems(rec), all = lines(), full = `Looks different: all\nRead cold: two readers found a cut name, fixed\nExceptions: none\nJob: who has to be beaten for MVP\nWay in and on: any name opens it, on to his team\n${all.filter((x) => x.id[0] === "B").map((x) => `**${x.id}:** opens with a sentence`).join("\n")}`;
    // it has to be able to fail, and to let good work through
    const has = (t, fresh = []) => missing(t, fresh, { parts: [{ exceptions: [{ line: "B1" }] }] }).length, tell = [
      ["a change nobody sees passes", !has("Fixes a job")], ["`Looks different: none` passes", !has("Looks different: none")], ["a full text passes for a new page", !has(full, ["/new"])],
      ["a changed page nobody read is stopped", has("Looks different: home") === 2], ["an empty line is stopped", has("Looks different: home\nRead cold:\nExceptions: none") === 1], ["a hidden comment doesn't count", has("Looks different: home\n<!-- Read cold: it was all read and fine -->\nExceptions: none") === 1],
      ["a new page without a job is stopped", has(full.replace(/Job.*\n/, ""), ["/new"]) === 1], ["a new page nobody can reach is stopped", has(full.replace(/Way.*\n/, ""), ["/new"]) === 1], ["the unfilled form is stopped", has(form(), ["/new"]) >= 10], ["an exception to no real line is stopped", has("Looks different: home\nRead cold: read it and found nothing\nExceptions: B99, because") === 1],
      ["an exception not written down is stopped", has("Looks different: home\nRead cold: read it and found nothing\nExceptions: B2, a long text") === 1], ["one that is written down passes", !has("Looks different: home\nRead cold: read it and found nothing\nExceptions: B1, a table to look things up")],
      ["a made-up line in the parts list is found", problems({ parts: [{ id: "x", misses: ["B99: no"], exceptions: [{ line: "B1" }] }] }).length === 2],
    ];
    for (const [t, ok] of tell) if (!ok) l.push(`BROKEN: ${t}`);
    if (l.length) { console.log(l.join("\n")); process.exit(1); }
    console.log(`the guide: ${all.length} lines, ${rec.parts.reduce((n, p) => n + (p.exceptions?.length ?? 0), 0)} exceptions written down, and the check catches what it should`);
  } else if (cmd === "pr") {
    const before = new Set(routes(execFileSync("git", ["show", `${process.env.BASE || "HEAD^1"}:src/index.ts`], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }))), fresh = routes().filter((r) => !before.has(r) && !r.startsWith("/api")), l = missing(process.env.SAID, fresh, rec);
    if (!l.length) { console.log(looks(process.env.SAID) || fresh.length ? "Held up against docs/standard.md." : "Nothing a reader would see: the guide doesn't apply."); process.exit(0); }
    console.log(`This changes what people see${fresh.length ? ` and adds ${fresh.join(", ")}` : ""}, so its text has to say how it was held up against docs/standard.md. Missing:\n\n${l.map((x) => `- ${x}`).join("\n")}\n\nEdit the pull request's text and this runs again. The whole form: node scripts/standard.mjs form`); process.exit(1);
  } else console.log(form());
}
