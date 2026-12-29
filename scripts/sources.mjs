/**
 * Every outside source of data, what we may do with it, and how to swap or cut it (docs/sources.json).
 *   node scripts/sources.mjs             the list: what stands between the site and being sold
 *   node scripts/sources.mjs show darko  one source, with every file that touches it
 *   node scripts/sources.mjs check       run by npm test: code can't use a source that isn't on the list
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), DIRS = ["src", "stats/src", "guard/src", "scripts/mac-ops"], MONEY = ["fine", "buy", "ask", "replace"], DAY = /^20\d\d-\d\d-\d\d$/;
const load = () => JSON.parse(readFileSync(ROOT + "docs/sources.json", "utf8"));
const code = () => DIRS.flatMap((d) => readdirSync(ROOT + d).map((f) => `${d}/${f}`).filter((f) => statSync(ROOT + f).isFile()).map((f) => [f, readFileSync(ROOT + f, "utf8")]));

/** The hosts a file names, and the names it saves or reads rows under: `source` in the stats database, `via` in the library. */
const hostsIn = (text) => [...text.matchAll(/https?:\/\/([a-z0-9][a-z0-9.-]*)/gi)].map((m) => m[1].toLowerCase());
const rowsIn = (text) => [...text.matchAll(/\bsource\s*=\s*'([a-z][\w-]*)'|\bsource: "([a-z][\w-]*)", dataset|INTO snapshots\(source[^)]*\)\s*VALUES\s*\('([a-z][\w-]*)'|\bvia: "([a-z][\w-]*)", (?:minBody|allNba)|\bvia: "([a-z]+-rss|whisper[\w-]*)"/g)].map((m) => m.slice(1).find(Boolean));

function problems(rec, files) {
  const out = [], hosts = new Set([...rec.sources.flatMap((s) => s.hosts), ...Object.keys(rec.notData), ...rec.proofLinks]), rows = new Set(rec.sources.flatMap((s) => s.rows)), ids = new Set();
  for (const s of rec.sources) {
    const bad = (m) => out.push(`${s.id ?? s.name}: ${m}`);
    if (!s.id || ids.has(s.id)) bad("needs an id of its own"); ids.add(s.id);
    for (const k of ["name", "gives", "kept", "instead", "without"]) if (!s[k]) bad(`needs "${k}"`);
    if (!MONEY.includes(s.money)) bad(`money must be one of ${MONEY.join(", ")}`);
    if (!s.terms?.length || s.terms.some((t) => !t.says || (t.read !== null && !(DAY.test(t.read) && t.url)))) bad("terms need what they say, and the day and page they were read (read: null when nobody has)");
    if (["buy", "replace"].includes(s.money) && !s.terms.some((t) => t.read)) bad("says its terms are known, so one has to have been read");
  }
  for (const [f, text] of files) {
    for (const h of new Set(hostsIn(text))) if (!hosts.has(h)) out.push(`${f} names ${h}: add the source to docs/sources.json, or say there why it isn't data`);
    for (const r of new Set(rowsIn(text))) if (!rows.has(r)) out.push(`${f} uses rows from "${r}": add it to a source's "rows" in docs/sources.json`);
  }
  return out;
}

const rec = load(), files = code(), [cmd, arg] = process.argv.slice(2);
if (cmd === "check") {
  const l = problems(rec, files), missed = (r, more) => problems(r, [...files, ...more]).length <= l.length, less = (id) => ({ ...rec, sources: rec.sources.filter((s) => s.id !== id) });
  // the check has to be able to fail
  if (missed(rec, [["x.ts", 'fetch("https://stats.example.com/a")']]) || missed(rec, [["x.ts", "WHERE source='brandnew'"]]) || rec.sources.some((s) => (s.hosts.length || s.rows.some((r) => files.some(([, t]) => rowsIn(t).includes(r)))) && missed(less(s.id), []))) l.push("the check missed a planted fault");
  if (l.length) { console.log(l.join("\n")); process.exit(1); }
  console.log(`sources: ${rec.sources.length} on the list, and the code uses no other`);
} else if (cmd === "show") {
  const s = rec.sources.find((x) => x.id === arg); if (!s) { console.log(`no source "${arg}": ${rec.sources.map((x) => x.id).join(", ")}`); process.exit(1); }
  const marks = [...s.hosts, ...s.rows.flatMap((r) => [`'${r}'`, `"${r}"`])];
  console.log(JSON.stringify(s, null, 1) + `\nNamed in:\n${files.filter(([, t]) => marks.some((m) => t.includes(m))).map(([f]) => "  " + f).join("\n")}`);
} else for (const m of ["replace", "buy", "ask", "fine"]) for (const s of rec.sources.filter((x) => x.money === m)) console.log(`${m.padEnd(8)}${s.name}\n        ${s.terms[0].says}\n        Instead: ${s.instead}`);
