/**
 * Finds what looks sloppy on a page though nothing overlaps: the kind of flaw Daston kept having to point out by hand (his ask, Dec 31 2026: "Can you be finding these sorts of things
 * yourself without me having to show you each time?"). It measures the drawn page at phone width. AI models looking at a screenshot miss these about half the time; a ruler doesn't.
 *   node scripts/look-check.mjs page.html [more.html | http://localhost:8787/games ...]
 *   node scripts/look-check.mjs --live   the real site as a visitor sees it, with real names and last night's games. Every morning on GitHub (.github/workflows/look.yml); it never opens a game before tip, which would pay for a written read
 *   node scripts/look-check.mjs --self   proves it still catches scripts/fixtures/look.html, where every flaw is one he or a review found, and stays quiet on the good twin beside each
 * What code can't judge (who is on which team, is a face the right man, does a size mean something) is in docs/look.md. A flaw he reports that could be measured gets a rule and a line in the fixture.
 */
import { pathToFileURL, fileURLToPath } from "node:url";
import { launch, open } from "./browser.mjs";

const find = () => {
  const out = [], say = (kind, text) => out.push(`${kind}: "${text.trim().replace(/\s+/g, " ").slice(0, 70)}"`), seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !(e.offsetWidth <= 1 && getComputedStyle(e).clipPath !== "none"), S = (e) => getComputedStyle(e);
  const inline = (e) => /^inline$|^contents$/.test(S(e).display), block = (e) => { while (inline(e) && e.parentElement) e = e.parentElement; return e; }, QUOTED = "script,style,noscript,template,svg,.qt,blockquote,q,textarea,pre,code";
  // every piece of text, with the lines it takes
  const bits = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode, e = n.parentElement; if (n.textContent.trim() && !e.closest("script,style,noscript,template,svg") && seen(e)) bits.push({ n, e, b: block(e), t: n.textContent }); }

  // 1. two different facts on one line that read as one: neighbors with the same size, weight and color, a small gap and nothing between them ("End 2nd Should have been close")
  const box = (n, end) => { const g = document.createRange(), t = n.textContent, a = t.search(/\S/), z = t.trimEnd().length; g.setStart(n, end ? z - 1 : a); g.setEnd(n, end ? z : a + 1); return g.getBoundingClientRect(); };
  for (let i = 1; i < bits.length; i++) {
    const a = bits[i - 1], b = bits[i], A = S(a.e), B = S(b.e); if (a.b !== b.b && a.b.parentElement !== b.b.parentElement) continue; if (a.e === b.e || (a.e.closest("button") && b.e.closest("button"))) continue; // headings that sort stand over columns
    if (/^\s*#?[\d.%]+\s*$/.test(a.t) && /^\s*#?[\d.%]+\s*$/.test(b.t)) continue; // two columns of numbers
    const p = box(a.n, true), q = box(b.n, false), size = parseFloat(A.fontSize), gap = q.left - p.right; const word = size * 0.36, nested = a.e.contains(b.e) || b.e.contains(a.e); if (Math.abs(p.bottom - q.bottom) > 2 || gap < (nested ? word : 1) || gap >= size * 0.75) continue;
    if (A.fontSize === B.fontSize && A.fontWeight === B.fontWeight && A.color === B.color && !/[.,:;·•|/(+–-]\s*$/.test(a.t) && !/^\s*[.,:;·•|/)–-]/.test(b.t) && ![A, B].some((x) => x.backgroundColor !== "rgba(0, 0, 0, 0)")) say("two facts run together", `${a.t.trim()}][${b.t.trim()}`);
  }

  // 2 and 3. how short texts break: one small word left alone on the last line, a number parted from its unit, a channel's name in two
  const texts = new Map(); for (const x of bits) { if (!texts.has(x.b)) texts.set(x.b, []); texts.get(x.b).push(x); }
  for (const [b, l] of texts) {
    if (/flex|grid/.test(S(b).display) && l.length > 1) continue;
    const words = []; for (const { n } of l) for (const m of n.textContent.matchAll(/\S+/g)) { const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); const r = g.getClientRects(); if (r.length) words.push({ w: m[0], r: r[0] }); }
    const lines = []; for (const x of words) { const k = lines.at(-1); if (k && Math.abs(k[0].r.bottom - x.r.bottom) < k[0].r.height * 0.6) k.push(x); else lines.push([x]); }
    if (lines.length < 2 || lines.length > 3) continue;
    const wide = (k) => Math.max(...k.map((x) => x.r.right)) - Math.min(...k.map((x) => x.r.left)), last = lines.at(-1), text = lines.map((k) => k.map((x) => x.w).join(" ")).join(" / ");
    if (last.length === 1 && words.length >= 5 && wide(last) < Math.max(...lines.map(wide)) * 0.24) say("one word alone on the last line", text);
    if (words.length <= 4 && l.length === 1) { const t = l[0].n, g = document.createRange(); for (const m of t.textContent.matchAll(/[a-z]-(?=[a-z])/g)) { g.setStart(t, m.index); g.setEnd(t, m.index + 1); const y = g.getBoundingClientRect().top; g.setStart(t, m.index + 2); g.setEnd(t, m.index + 3); if (g.getBoundingClientRect().top > y + 4) say("parted over two lines", t.textContent); } }
    for (let i = 1; i < lines.length; i++) { const p = lines[i - 1].at(-1).w, q = lines[i][0].w; if ((i === lines.length - 1 && last.length < 3 && /^[#$]?\d[\d.,]*$/.test(p) && /^(minutes?|points?|pts|games?|wins?|rebounds?|assists?|seconds?|percent|threes?|seasons?|days?|weeks?)\b/.test(q)) || (/^(Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)$/.test(p) && /^\d{1,2}\b(?!-)/.test(q) && words.length <= 5) || (p === "NBA" && /^TV\b/.test(q)) || (p === "League" && /^Pass\b/.test(q)) || (p === "Prime" && /^Video\b/.test(q))) say("parted over two lines", `${p} / ${q}  in  ${text}`); }
  }

  // 4. neighbors in one row whose parts don't line up, because one of them wraps (a name on two lines pushes its number down)
  for (const p of document.querySelectorAll("body *")) {
    if (p.children.length < 3 || p.closest(QUOTED) || !seen(p)) continue; const kids = [...p.children].filter((c) => c.className === p.children[0].className && c.tagName === p.children[0].tagName && c.childElementCount >= 2 && c.childElementCount === p.children[0].childElementCount && seen(c)); if (kids.length < 3) continue;
    const rows = new Map(); for (const c of kids) { const r = c.getBoundingClientRect(), y = Math.round(r.top); rows.set(y, [...(rows.get(y) ?? []), c]); }
    for (const l of rows.values()) if (l.length > 1) for (let i = 0; i < l[0].childElementCount; i++) { const at = l.map((c) => c.children[i]).filter((e) => e.innerText?.trim()).map((e) => ({ y: e.getBoundingClientRect().top, t: e.innerText })); const ys = at.map((x) => x.y); if (at.length > 1 && Math.max(...ys) - Math.min(...ys) > 6) { say("neighbors out of line", at.find((x) => x.y === Math.max(...ys)).t); break; } }
  }

  // two teams stacked in one game must be laid out the same: one with its stars beside the score and the other with them under it reads as two different things
  for (const p of document.querySelectorAll("body *")) {
    if (p.childElementCount !== 2 || !seen(p)) continue; const [a, b] = p.children; if (a.className !== b.className || !a.className || a.childElementCount < 2 || a.childElementCount !== b.childElementCount || b.getBoundingClientRect().top < a.getBoundingClientRect().bottom - 2) continue;
    const under = (e) => { const [x, y] = [e.firstElementChild, e.lastElementChild].map((k) => k.getBoundingClientRect()); return y.width && x.width && e.lastElementChild.innerText.trim() ? y.top >= x.bottom - 4 : null; }; if (under(a) !== null && under(b) !== null && under(a) !== under(b)) say("two halves laid out differently", `${a.innerText}][${b.innerText}`);
  }

  // the ball that marks a game: halfway between the two teams (beside the clock where a close game is large), and clear of their faces (Daston, Dec 31 2026: "isn't centered and is looking a little lost")
  for (const t of document.querySelectorAll(".tap")) { const m = t.querySelector(".mb"), row = t.closest(".ongame,.nr1"), d = (row?.matches(".big") ? row.querySelector(".tl") : row?.querySelector(".duo")); if (!m || !d || !seen(m)) continue;
    const b = m.getBoundingClientRect(), r = d.getBoundingClientRect(), off = Math.abs((b.top + b.bottom - r.top - r.bottom) / 2), near = [...row.querySelectorAll(".fc,.tl>*")].some((f) => { const q = f.getBoundingClientRect(); return q.width && q.right > b.left - 4 && q.bottom > b.top && q.top < b.bottom; });
    if (off > 2) say("the ball isn't centered", row.innerText); if (near) say("the ball touches what is beside it", row.innerText); if (!row.matches(".big") && [...row.querySelectorAll(".fc")].some((f) => f.offsetWidth > b.width)) say("the ball is smaller than the faces", row.innerText); }

  // 5. how it is typed. Other people's own words are left as they wrote them
  const OK = /^(EPM|DARKO|ESPN|EST|NBA|WNBA|NCAA|MVP|DPOY|ABC|NBC|TNT|MSG|USA|SNY|OPOY|USC|UCLA|LSU|UNLV|HTML|JSON|ROOKIE|IOS|YES|FAQ)s?$/;
  for (const { e, t } of bits) {
    if (e.closest(QUOTED)) continue; if (/\w'\w|\w'\s|\s'\w|"/.test(t.replace(/\b[A-Z][a-z]*'[A-Z]/g, ""))) say("straight quote mark", t); if (/\s[–—-]\s|—/.test(t)) say("a dash", t); if (/\bundefined\b|\bNaN\b|\[object|\bnull\b|\d{4}-\d\d-\d\d|\d\.\d{4}/.test(t)) say("raw data", t);
    const big = (t.match(/\b[A-Z]{4,}\b/g) ?? []).filter((w) => !OK.test(w)); if (big.length || (S(e).textTransform === "uppercase" && /[a-z]{4}/i.test(t))) say("all capitals", t);
  }
  // 6. gray too light to read, and a picture that didn't come
  const rgb = (c) => c.match(/[\d.]+/g).map(Number), lum = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const { e, t } of bits) { if (e.closest("[disabled],[aria-disabled=true],.off")) continue; let bg = null; for (let x = e; x && !bg; x = x.parentElement) { const s = S(x), c = rgb(s.backgroundColor); if (s.backgroundImage !== "none" || Number(s.opacity) < 1) { bg = "?"; break; } if ((c[3] ?? 1) === 1) bg = c; else if (c[3] > 0) { bg = "?"; } } if (bg === "?") continue; const f = rgb(S(e).color); if ((f[3] ?? 1) < 1) continue; const a = lum(f.slice(0, 3)), z = lum((bg ?? [255, 255, 255]).slice(0, 3)), k = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05), s = parseFloat(S(e).fontSize), min = s >= 24 || (s >= 18.6 && Number(S(e).fontWeight) >= 700) ? 3 : 4.5; if (k < min - 0.05) say(`too faint to read (${k.toFixed(1)} to 1)`, t); }
  for (const i of document.images) if (seen(i) && i.complete && !i.naturalWidth && i.getAttribute("src")) say("a picture that didn't come", i.getAttribute("src"));
  return [...new Set(out)];
};

/** The pages of the real site worth measuring: the fixed ones, two finished games, and the teams and players a visitor meets first. */
async function livePages() {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 } }); await c.addCookies([{ name: "seen", value: "1", url: SITE }]); const p = await c.newPage(), hrefs = async (path, css) => { await p.waitForTimeout(2000); const r = await p.goto(SITE + path); if (!r?.ok()) throw new Error(`${path} answered ${r?.status()}`); return p.evaluate((q) => [...new Set([...document.querySelectorAll(q)].map((a) => a.getAttribute("href")))], css); };
  await hrefs("/", "a"); const over = await p.evaluate(() => [...document.querySelectorAll(".ongame")].filter((e) => /^\s*Final/.test(e.innerText)).map((e) => e.querySelector('a[href^="/game/"]')?.getAttribute("href")).concat([...document.querySelectorAll('.t3 a[href^="/game/"], .nr1 > a[href^="/game/"]')].map((a) => a.getAttribute("href"))).filter((h, i, l) => h && l.indexOf(h) === i)); // in the morning last night's games are the stories and the plain rows
  if (!over.length) console.log("NOT CHECKED: no finished game on home");
  const men = await hrefs("/stats/players", 'a[href^="/player/"]'), teams = await hrefs("/stats/teams", 'a[href^="/team/"]'); await c.close();
  const l = ["/", "/news", "/news/happened", "/news/said", "/hurt", "/search", "/idea", "/brief", "/stats", "/stats/teams", "/stats/players", "/stats/with", "/stats/changed", "/stats/rim", "/stats/coaches", "/stats/chapters", "/stats/next", "/stats/best", "/stats/best/shooting", "/stats/best/passing", "/stats/best/guarding", "/stats/best/own-shot", "/stats/best/finishing", "/stats/styles", "/stats/records", "/stats/awards", "/ask", ...over.slice(0, 2), ...men.slice(0, 4), ...teams.filter((_, i) => i % 8 === 0), ...teams.slice(0, 2).map((t) => `${t}/season`)];
  console.log(`${l.length} pages of the real site: ${l.join(" ")}`); return l.map((x) => SITE + x);
}
/** Flaws somebody is fixing right now, so they don't block everyone else. Each says who and since when; take it out when it no longer finds anything. */
const WAITING = [
  // [/^(home|lastnight)/, /^two facts/, "what it is, which thread fixes it, since when"],
];
const args = process.argv.slice(2), self = args[0] === "--self", pages = self ? [fileURLToPath(new URL("fixtures/look.html", import.meta.url))] : args;
if (!pages.length && args[0] !== "--live") { console.log("Give it a page."); process.exit(2); }
const live = args[0] === "--live", SITE = "https://dastonarman.com";
const browser = await launch(), WIDTHS = self || live ? [390] : [390, 375], left = [], cookies = live ? [{ name: "seen", value: "1", url: SITE }] : [], next = (live ? await livePages() : pages).flatMap((p) => WIDTHS.map((w) => [p, w]));
// the real site bans a visitor who opens too much at once (Dec 31 2026: this check was one), so there one page at a time, a few seconds apart
await Promise.all((live ? [0] : [0, 1, 2, 3]).map(async () => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 } }); if (live) await c.addCookies(cookies); const page = await c.newPage();
  for (let j; (j = next.shift()); ) { const [p, width] = j; await page.setViewportSize({ width, height: 844 }); if (live) await page.waitForTimeout(4000); const go = () => open(page, /^https?:/.test(p) ? p : pathToFileURL(p).href); let answer = await go(); if (live && answer?.status() === 429) { await page.waitForTimeout(15000); answer = await go(); /* the flood rule lets go after 10 seconds */ } if (live && !answer?.ok()) { console.log(`NOT CHECKED: ${p.slice(SITE.length)} answered ${answer?.status()}`); continue; } for (const h of await page.evaluate(find)) left.push({ page: live ? p.slice(SITE.length) || "/" : p.split("/").pop(), width, h }); }
}));
await browser.close();
const by = new Map(), waits = WAITING.map(() => 0); for (const x of left) { const wait = self ? -1 : WAITING.findIndex(([p, k]) => p.test(x.page) && k.test(x.h)); if (wait >= 0) { waits[wait]++; continue; } const k = `${x.page}: ${x.h}`; by.set(k, [...(by.get(k) ?? []), x.width]); }
if (self) { // one hit from every flaw, by its number in the fixture, and none from the good twins
  const got = left.map((x) => x.h), want = ["two facts run together: \"End 2nd][Should have been close", "one word alone", "parted over two lines: \"NBA / TV", "parted over two lines: \"36 / minutes", "parted over two lines: \"Jan / 1", "parted over two lines: \"Opp. non-rim", "two facts run together: \"Sam][Dec 26", "neighbors out of line", "two halves laid out differently", "the ball isn't centered", "the ball touches", "the ball is smaller", "straight quote mark", "a dash", "raw data", "all capitals", "too faint to read", "a picture that didn't come"];
  const missed = want.filter((w) => !got.some((g) => g.startsWith(w))), wrong = got.filter((g) => /fine/i.test(g) || !want.some((w) => g.startsWith(w))), good = !missed.length && !wrong.length;
  console.log(good ? `It catches all ${want.length} known flaws and leaves their good twins alone.` : `BROKEN. Missed: ${missed.join(" | ") || "none"}. Wrongly found: ${wrong.join(" | ") || "none"}`); process.exit(good ? 0 : 1);
}
console.log([...by].sort().map(([k, w]) => `${k}${w.length < WIDTHS.length ? `  (${w[0]} px only)` : ""}`).join("\n") || "Nothing sloppy found");
for (const [i, w] of WAITING.entries()) console.log(waits[i] ? `Waiting for ${w[2]} (${waits[i]} left)` : `Nothing left of "${w[2]}": take it out of WAITING`);
process.exit(by.size ? 1 : 0);
