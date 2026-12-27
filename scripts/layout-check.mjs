/**
 * Finds text that overlaps other text, runs off the side, or a row too wide for its box, at 320 and 390 px. Daston has had to point this out by hand more than once.
 *   node scripts/layout-check.mjs page.html [more.html | http://localhost:8787/games ...]
 *   node scripts/layout-check.mjs --self   proves it still catches a page with a known overlap (scripts/fixtures/overlap.html)
 * Needs Playwright with Chromium. Text inside a drawing, text only a screen reader gets, and a bar fixed over scrolling text, don't count.
 */
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");

const find = () => {
  const out = [], bits = [], w = document.documentElement.clientWidth;
  const floats = (e) => { for (let x = e; x; x = x.parentElement) if (/fixed|sticky/.test(getComputedStyle(x).position)) return x; return null; };
  const scrolls = (e) => { for (let x = e; x; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX) && x.scrollWidth > x.clientWidth + 1 && x !== document.documentElement && x !== document.body) return true; return false; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, e = n.parentElement; if (!n.textContent.trim() || (e.offsetWidth <= 1 && getComputedStyle(e).clipPath !== "none") || e.closest("svg,script,style,noscript") || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const g = document.createRange(); g.selectNodeContents(n); const layer = floats(e), side = scrolls(e);
    for (const r of g.getClientRects()) if (r.width > 1 && r.height > 1) { bits.push({ r, n, layer, t: n.textContent.trim().replace(/\s+/g, " ").slice(0, 30) }); if (!side && (r.right > w + 1 || r.left < -1)) out.push(`runs off the side: "${n.textContent.trim().slice(0, 30)}"`); }
  }
  for (let i = 0; i < bits.length; i++) for (let j = i + 1; j < bits.length; j++) {
    const a = bits[i], b = bits[j]; if (a.n === b.n || a.layer !== b.layer) continue;
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (x > 2 && y > Math.min(a.r.height, b.r.height) * 0.3) out.push(`overlap: "${a.t}" and "${b.t}"`);
  }
  // a row wider than the box it sits in: its last piece ends up in the margin or past it
  for (const e of document.body.querySelectorAll("*")) if (!e.closest("svg,dialog:not([open])") && e.clientWidth > 40 && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display === "flex" && e.clientHeight < 120 && getComputedStyle(e).overflowX === "visible" && e.checkVisibility()) out.push(`too wide for its row: "${e.innerText.trim().replace(/\s+/g, " ").slice(0, 40)}"`);
  return [...new Set(out)];
};

const args = process.argv.slice(2), self = args[0] === "--self", pages = self ? [fileURLToPath(new URL("fixtures/overlap.html", import.meta.url))] : args;
if (!pages.length) { console.log("Give it a page."); process.exit(2); }
const browser = await chromium.launch(); let bad = 0;
for (const width of [320, 390]) {
  const page = await browser.newPage({ viewport: { width, height: 844 } });
  for (const p of pages) { await page.goto(/^https?:/.test(p) ? p : pathToFileURL(p).href); await page.evaluate(() => document.fonts.ready); const hits = await page.evaluate(find); bad += hits.length; for (const h of hits) console.log(`${width}px ${p.split("/").pop()}: ${h}`); }
  await page.close();
}
await browser.close();
if (self) { const good = bad >= 4; console.log(good ? "It catches the known overlap and the runaway line at both widths." : "BROKEN: it missed a known fault."); process.exit(good ? 0 : 1); }
console.log(bad ? `${bad} problems` : "No overlaps"); process.exit(bad ? 1 : 0);
