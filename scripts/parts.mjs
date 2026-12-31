/**
 * The record of how polished each part is (docs/parts.json; rules in docs/polish.md).
 *   node scripts/parts.mjs               what is due, weakest first
 *   node scripts/parts.mjs show live.ts  the rows that cover a file, or one row by id
 *   node scripts/parts.mjs check         run by npm test: every source file and page has a row, and every row is complete
 * Only `check` can fail. Age and code changes are a to-do list, so they never stop a deploy.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), STATES = ["not built", "not checked", "below", "meets", "strong"], KINDS = ["page", "answer", "data", "safety", "idea"];
const DAY = /^20\d\d-\d\d-\d\d$/, DIRS = ["src", "stats/src", "guard/src"];
export const load = () => JSON.parse(readFileSync(ROOT + "docs/parts.json", "utf8"));
export const sources = () => DIRS.flatMap((d) => readdirSync(ROOT + d).filter((f) => f.endsWith(".ts")).map((f) => `${d}/${f}`));
const re = (g) => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`);
export const covers = (part, file) => (part.files ?? []).some((g) => re(g).test(file));

/** Addresses the site answers, read from the router. */
export function routes(code = readFileSync(ROOT + "src/index.ts", "utf8")) {
  const out = new Set();
  for (const m of code.matchAll(/url\.pathname === "([^"]+)"/g)) out.add(m[1]);
  for (const m of code.matchAll(/url\.pathname\.match\(\/\^((?:\\\/[a-z]+)+)/g)) out.add(m[1].replaceAll("\\/", "/"));
  for (const m of code.matchAll(/url\.pathname\.startsWith\("([^"]+)"/g)) out.add(m[1]);
  return [...out].map((r) => r.replace(/(.)\/$/, "$1")).filter((r) => r !== "/api");
}

/** Everything wrong with the record itself. */
export function problems(rec, files = sources(), pages = routes(), has = (f) => existsSync(ROOT + f)) {
  const out = [], ids = new Set();
  for (const p of rec.parts) {
    const bad = (s) => out.push(`${p.id ?? p.name}: ${s}`);
    if (!p.id || ids.has(p.id)) bad("needs an id of its own"); ids.add(p.id);
    if (!p.name || !p.next) bad("needs a name and the next improvement (next)");
    if (!KINDS.includes(p.kind)) bad(`kind must be one of ${KINDS.join(", ")}`);
    if (!STATES.includes(p.state)) bad(`state must be one of ${STATES.join(", ")} ("done" is Daston's word: it goes in daston)`);
    if (p.state === "not built") { if (p.kind !== "idea") bad("only an idea can be not built"); if (!p.daston?.length) bad("an approved idea needs his answer in daston"); continue; }
    if (!p.files?.length) bad("needs its files");
    for (const g of p.files ?? []) if (!(g.startsWith("src/") || g.includes("/src/") ? files.some((f) => re(g).test(f)) : has(g))) bad(`no file matches ${g}`);
    if (p.state !== "not checked") {
      if (!DAY.test(p.checked ?? "") || !p.proof) bad("needs the day it was checked and what was looked at (proof)");
      if (!Number.isInteger(p.bar) || p.bar < 1 || p.bar > rec.bar) bad("needs the version of the minimum it was checked against (bar)");
    }
    if ((p.state === "below") !== !!p.misses?.length) bad(p.state === "below" ? "says below, so misses must say which lines" : "has misses, so it is below");
    for (const m of p.misses ?? []) if (!/^[A-Z]\d+: ./.test(m)) bad(`"${m}" must start with a line of docs/standard.md or docs/polish.md, like "B1: "`);
    if (p.state === "strong" && (!p.tests?.length || p.estimates?.length || !p.checkedBy)) bad("strong needs tests, no open estimate, and checkedBy (someone who didn't build it)");
    for (const t of p.tests ?? []) if (!has(t)) bad(`test ${t} doesn't exist`);
    for (const e of p.estimates ?? []) if (!e.what || !DAY.test(e.since ?? "")) bad("an estimate needs what and since");
    for (const d of p.daston ?? []) if (!d.words || !DAY.test(d.day ?? "")) bad("his words need the words and the day");
  }
  for (const f of files) if (!rec.parts.some((p) => covers(p, f))) out.push(`${f} belongs to no part: add it to a row in docs/parts.json`);
  for (const r of pages) if (!rec.parts.some((p) => (p.pages ?? []).some((x) => r === x || (x !== "/" && r.startsWith(x + "/"))))) out.push(`${r} belongs to no part: add it to "pages" of a row in docs/parts.json`);
  return out;
}

const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);
const isDone = (d) => /\bdone\b/i.test(d.words) && d.done;
/** Commits to a part's files after a day. */
function changesSince(part, day) {
  try { return execFileSync("git", ["log", "--oneline", `--since=${day}T23:59:59Z`, "--", ...part.files], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean).length; } catch { return null; }
}
/** Why a part is due for a look, and how much. */
export function due(p, bar, today, changed = changesSince) {
  if (p.state === "not built") return { score: 0, why: [] };
  const why = []; let score = 0; const add = (n, s) => { score += n; why.push(s); };
  if (p.state === "below") add(50 + 5 * p.misses.length, `below the minimum: ${p.misses.join("; ")}`);
  if (p.state === "not checked") add(40, "nobody has looked");
  else {
    const n = changed(p, p.checked), old = days(p.checked, today), said = (p.daston ?? []).filter(isDone).pop();
    if (p.bar < bar) add(30, `checked against version ${p.bar} of the minimum, now ${bar}`);
    if (n) add(Math.min(20, 4 * n), `${n} code change${n > 1 ? "s" : ""} since it was checked`);
    if (said) { const c = changed(p, said.day), age = days(said.day, today); if (c || age > 60) add(25, `Daston said "${said.words}" on ${said.day}; ${c ? "the code changed since" : `${age} days ago`}`); }
    if (old > 60) add(15, `last looked at ${old} days ago`);
  }
  for (const e of p.estimates ?? []) if (days(e.since, today) > 30) add(10, `still an estimate after ${days(e.since, today)} days: ${e.what}`);
  return { score, why };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rec = load(), [cmd, arg] = process.argv.slice(2), today = new Date().toISOString().slice(0, 10);
  if (cmd === "check") {
    const l = problems(rec);
    // the check has to be able to fail
    const one = rec.parts.find((p) => p.files?.length), plant = (f) => { const c = structuredClone(rec); f(c.parts.find((p) => p.id === one.id), c); return problems(c).length > l.length; };
    if (!plant((p) => { p.state = "done"; }) || !plant((p) => { p.next = ""; }) || problems(rec, [...sources(), "src/brandnew.ts"]).length <= l.length || problems(rec, sources(), [...routes(), "/brandnew"]).length <= l.length || routes().length < 20) l.push("the check missed a planted fault");
    if (l.length) { console.log(l.join("\n")); process.exit(1); }
    console.log(`parts: ${rec.parts.length} rows, every source file and page has one`);
  } else if (cmd === "show") {
    const l = rec.parts.filter((p) => p.id === arg || sources().some((f) => f.endsWith(arg ?? "?") && covers(p, f)));
    console.log(l.length ? JSON.stringify(l, null, 1) : `nothing covers "${arg}"`);
  } else {
    if (changesSince({ files: ["src"] }, "2020-01-01") === null) console.log("(no git history here: code changes are not counted)");
    const l = rec.parts.map((p) => ({ p, ...due(p, rec.bar, today) })).filter((x) => x.score).sort((a, b) => b.score - a.score);
    for (const { p, score, why } of l) console.log(`${String(score).padStart(3)}  ${p.name} (${p.id})\n     ${why.join("\n     ")}\n     next: ${p.next}`);
    const n = (s) => rec.parts.filter((p) => p.state === s).length;
    console.log(`\n${STATES.map((s) => `${n(s)} ${s}`).join(", ")}. Minimum version ${rec.bar}.`);
  }
}
