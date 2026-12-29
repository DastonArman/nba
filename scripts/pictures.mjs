/**
 * Photographs every drawn page before and after a change, and fails when a page looks different that the pull request didn't name. Nothing is stored in the repo: "before" is `main`, drawn a moment earlier by the same browser.
 *   node scripts/pictures.mjs BEFORE_DIR AFTER_DIR OUT_DIR      (folders made by scripts/draw-pages.mjs)
 *   node scripts/pictures.mjs --self                            proves it sees a small change, and none where there is none
 * SAID = the pull request's text. The line that names them:   Looks different: home, game     or     Looks different: all
 * For each page that changed, OUT_DIR gets one picture: before, after, and the changed parts in red.
 */
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { engine, launch, open } from "./browser.mjs";
import { names, servePages } from "./pages-server.mjs";

const WIDTH = 390, AT = +(process.env.DRAW_NOW || Date.now());
/** The pages someone said would change: null when nobody said so, "all" for every page. */
export const named = (text) => { const m = [...String(text ?? "").replace(/<!--[\s\S]*?-->/g, "").matchAll(/^[\s>*_-]*looks different[*_]*:[*_]*\s*(.+)$/gim)].map((x) => x[1].toLowerCase()).join(","); const l = m.split(/[^a-z0-9-]+/).filter(Boolean); return l.includes("all") ? "all" : new Set(l); };

async function shoot(browser, dir) {
  const site = await servePages(dir), out = new Map(), list = names(dir); let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    const ctx = await browser.newContext({ viewport: { width: WIDTH, height: 844 }, reducedMotion: "reduce" });
    while (next < list.length) {
      const f = list[next++], p = await ctx.newPage(); await p.clock.setFixedTime(AT); await open(p, `${site.base}/${f}`, true); await p.addStyleTag({ content: ".nav,.yp{position:static!important}" }); // the bar would hide what lies under it: at the end it is seen, and so is the rest
      await p.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = "eager"; return i.decode().catch(() => {}); }))); await p.waitForTimeout(150);
      out.set(f.replace(".html", ""), await p.screenshot({ fullPage: true, animations: "disabled", caret: "hide" })); await p.close();
    }
    await ctx.close();
  }));
  site.close(); return out;
}

/** Compares two pictures in the browser. A pixel counts when it is clearly another color; the red bands are the rows that hold one. */
const compare = async ([a, b]) => {
  const load = async (s) => { if (!s) return null; const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(i, 0, 0); return { i, w: i.width, h: i.height, d: x.getImageData(0, 0, i.width, i.height).data }; };
  const [A, B] = [await load(a), await load(b)], w = Math.max(A?.w ?? 0, B?.w ?? 0), h = Math.max(A?.h ?? 0, B?.h ?? 0), rows = []; let n = 0;
  for (let y = 0; y < h; y++) {
    let hit = 0; if (!A || !B || y >= A.h || y >= B.h) hit = w; else for (let k = y * w * 4, e = k + w * 4; k < e; k += 4) if (Math.max(Math.abs(A.d[k] - B.d[k]), Math.abs(A.d[k + 1] - B.d[k + 1]), Math.abs(A.d[k + 2] - B.d[k + 2])) > 12) hit++;
    if (hit) { n += hit; const l = rows.at(-1); if (l && y - l[1] <= 8) l[1] = y; else rows.push([y, y]); }
  }
  if (!n) return { n };
  const c = document.createElement("canvas"), g = 16, x = c.getContext("2d"); c.width = w * 2 + g; c.height = h; x.fillStyle = "#777"; x.fillRect(0, 0, c.width, h); if (A) x.drawImage(A.i, 0, 0); if (B) x.drawImage(B.i, w + g, 0);
  x.fillStyle = "#e00"; for (const [y, z] of rows) x.fillRect(w, y - 2, g, z - y + 5);
  return { n, from: rows[0][0], tall: [A?.h ?? 0, B?.h ?? 0], png: c.toDataURL("image/png").split(",")[1] };
};
async function differ(browser, before, after) {
  const p = await browser.newPage(), out = [];
  for (const k of [...new Set([...before.keys(), ...after.keys()])].sort()) { const a = before.get(k), b = after.get(k); if (a && b && a.equals(b)) continue; const r = await p.evaluate(compare, [a?.toString("base64"), b?.toString("base64")]); if (r.n) out.push({ k, ...r, how: !a ? "new page" : !b ? "page is gone" : r.tall[0] !== r.tall[1] ? `${Math.abs(r.tall[1] - r.tall[0])} px ${r.tall[1] > r.tall[0] ? "taller" : "shorter"}` : "same height" }); }
  await p.close(); return out;
}

const browser = await launch(), args = process.argv.slice(2);
if (args[0] === "--self") {
  const html = (c, more = "") => `<!doctype html><title>x</title><style>body{margin:0;font:16px sans-serif}i{display:block;width:40px;height:2px;background:${c}}</style><p>The same words</p><i></i>${more}`, dir = () => mkdtempSync(`${tmpdir()}/pics-`), a = dir(), b = dir();
  for (const [f, x, y] of [["same", html("#0c1220"), html("#0c1220")], ["thin", html("#0c1220"), html("#5b6474")], ["folded", html("#0c1220", "<details><summary>More</summary><b>17</b></details>"), html("#0c1220", "<details><summary>More</summary><b>18</b></details>")], ["taller", html("#0c1220"), html("#0c1220", "<p>One more line</p>".repeat(60))]]) { writeFileSync(`${a}/${f}.html`, x); writeFileSync(`${b}/${f}.html`, y); }
  const d = (await differ(browser, await shoot(browser, a), await shoot(browser, b))).map((x) => x.k).join(), l = (t) => { const x = named(t); return x === "all" ? x : [...x].join(); };
  const good = d === "folded,taller,thin" && l("Text\n\nLooks different: home, game\n") === "home,game" && l("**Looks different:** all") === "all" && l("- looks different: `news`") === "news" && l("It looks different now. <!-- Looks different: all -->") === "";
  await browser.close(); console.log(good ? `It sees a line that changed color, a page that grew and a number in a closed box, and nothing on an unchanged page (${engine}).` : `BROKEN: it saw "${d}".`); process.exit(good ? 0 : 1);
}
const [B, A, out] = args; if (!out) { console.log("Give it the folder before, the folder after, and where to put the pictures."); process.exit(2); }
const [before, after] = await Promise.all([shoot(browser, B), shoot(browser, A)]), found = await differ(browser, before, after), said = named(process.env.SAID); await browser.close(); mkdirSync(out, { recursive: true });
for (const f of found) writeFileSync(`${out}/${f.k}.png`, Buffer.from(f.png, "base64"));
const surprise = found.filter((f) => said !== "all" && !said.has(f.k)), row = (f) => `${f.k}: ${f.how}, ${f.n} pixels differ, first ${f.from} px from the top${surprise.includes(f) ? "  <- not named" : ""}`;
const lines = [found.length ? `${found.length} of ${after.size} pages look different:` : `All ${after.size} pages look the same as on main.`, ...found.map(row)];
if (surprise.length) lines.push("", "Look at each picture (the file \"pictures\" on this run). An accident: fix it. On purpose: add this line to the pull request's text, and the check runs again:", `Looks different: ${found.length === after.size ? "all" : found.map((f) => f.k).join(", ")}`);
console.log(lines.join("\n")); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Pictures\n\n${lines.join("\n\n")}\n`);
process.exit(surprise.length ? 1 : 0);
