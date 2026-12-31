/**
 * Draws the site's pages from saved test data, for the browser checks and the picture comparison. Not a check itself.
 *   node scripts/draw-pages.mjs /tmp/tap-pages
 * DRAW_NOW=<milliseconds> holds the clock still, so two versions of the site drawn a moment apart differ only where the code does.
 * A new page: add it to scripts/tap-pages.ts, or a line to MAKERS.
 */
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
const { build } = createRequire(import.meta.url)("esbuild");

const root = fileURLToPath(new URL("..", import.meta.url)), D = process.argv[2] ?? "/tmp/tap-pages";
<<<<<<< HEAD
const MAKERS = [["tap-pages", D], ["news-test", "--html", `${D}/news.html`], ["hurtlist-test", "--html", `${D}/hurt.html`], ["rankings-test", "--html", `${D}/stats.html`], ["awards-test", "--html", D], ["charts-test", "--html", `${D}/charts.html`], ["pages-test", "--html", D], ["transcript-test", "--html", D], ["breaks-test", "--html", D], ["changed-test", "--html", D], ["chapters-test", "--html", D], ["rim-test", "--html", D], ["offline-print", D]];
=======
const MAKERS = [["tap-pages", D], ["news-test", "--html", `${D}/news.html`], ["hurtlist-test", "--html", `${D}/hurt.html`], ["rankings-test", "--html", `${D}/stats.html`], ["awards-test", "--html", D], ["charts-test", "--html", `${D}/charts.html`], ["pages-test", "--html", D], ["transcript-test", "--html", D], ["breaks-test", "--html", D], ["changed-test", "--html", D], ["rim-test", "--html", D], ["weekidea-test", "--html", D], ["offline-print", D]];
>>>>>>> origin/main
const still = `if(process.env.DRAW_NOW){const R=Date,N=+process.env.DRAW_NOW;globalThis.Date=class extends R{constructor(...a){a.length?super(...a):super(N)}static now(){return N}}}`;

rmSync(D, { recursive: true, force: true }); mkdirSync(D, { recursive: true });
const tmp = mkdtempSync(`${tmpdir()}/draw-`);
const made = await Promise.all(MAKERS.map(async ([name, ...args]) => {
  const out = `${tmp}/${name}.cjs`;
  await build({ entryPoints: [`${root}/scripts/${name}.ts`], bundle: true, platform: "node", external: ["cloudflare:workers"], outfile: out, logLevel: "error", banner: { js: still } });
  return new Promise((done) => { let said = ""; const p = spawn(process.execPath, ["--no-warnings", out, ...args], { cwd: root }); for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (said += d)); p.on("close", (code) => { if (code) console.log(`${name} could not draw its pages:\n${said.slice(-2000)}`); done(!code); }); });
}));
cpSync(`${root}/public/f`, `${D}/f`, { recursive: true }); rmSync(tmp, { recursive: true, force: true });
const n = readdirSync(D).filter((f) => f.endsWith(".html")).length;
console.log(`${n} pages drawn`); process.exit(made.every(Boolean) && n ? 0 : 1);
