/**
 * Every browser check, at once. It runs on each pull request, in Chromium and in Safari's engine (.github/workflows/pages.yml).
 *   npm run check:taps                   draws the pages, taps every button, looks for overlaps and sloppy spots
 *   npm run check:app                    all that, and moves around the site
 *   npm run check:moves                  only the moving around, on pages just drawn
 *   BROWSER=webkit npm run check:app     the same in Safari's engine, where it is installed (GitHub's machine)
 */
import { spawn } from "node:child_process";
import { engine } from "./browser.mjs";
import { names, servePages } from "./pages-server.mjs";

const D = process.env.PAGES || "/tmp/tap-pages", what = process.argv[2], taps = what !== "moves", moves = what !== "taps", PARTS = engine === "webkit" ? 3 : 4, // Safari's engine needs more of the machine, and one that is too busy fails checks about time
  here = new URL(".", import.meta.url).pathname;
const run = (name, args) => new Promise((done) => {
  const t = Date.now(); let said = ""; const p = spawn(process.execPath, args.map((a, i) => (i ? a : here + a)));
  for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (said += d));
  p.on("close", (code) => { console.log(`${code ? "FAIL" : "ok  "} ${name} (${Math.round((Date.now() - t) / 1000)} s)\n${said.trim().replace(/^/gm, "     ")}`); done(!code); });
});
if (!(await run("draw the pages", ["draw-pages.mjs", D]))) process.exit(1);
const site = await servePages(D), urls = names(D).map((f) => `${site.base}/${f}`);
const ok = await Promise.all([
  ...(taps ? [run("the tap check can fail", ["tap-check.mjs", "--self"]), run("the layout check can fail", ["layout-check.mjs", "--self"]), run("the look check can fail", ["look-check.mjs", "--self"]),
  run("nothing moves under a tap", ["tap-check.mjs", ...urls]), run("nothing overlaps or runs off", ["layout-check.mjs", ...urls]), run("nothing looks sloppy", ["look-check.mjs", ...urls])] : []),
  ...(moves ? Array.from({ length: PARTS }, (_, i) => run(`moving around the site, part ${i + 1} of ${PARTS}`, ["app-check.mjs", D, `--part=${i + 1}/${PARTS}`])) : []),
]);
site.close(); const bad = ok.filter((x) => !x).length + (site.blocked.length ? 1 : 0); if (site.blocked.length) console.log("FAIL a page's own rules stopped something (CSP in src/door.ts):\n", [...new Set(site.blocked)].slice(0, 5).join("\n "));
console.log(bad ? `${bad} of ${ok.length} checks FAILED in ${engine}` : `All ${ok.length} checks passed in ${engine}`); process.exit(bad ? 1 : 0);
