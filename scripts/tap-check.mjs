/**
 * Taps every button and "show more" at 320 and 390 px and fails if the page moves under the thumb. Daston, Dec 27 2026: "i really hate when i tap on a button ...
 * and then the UI elements all shift because something gets pushed up or down somewhere, so then you cant re-tap the same spot to un tap it".
 *   node scripts/tap-check.mjs page.html [more.html | http://localhost:8787/games ...]
 *   node scripts/tap-check.mjs --self   proves it still catches a list that jumps, a button that grows and a bar that covers the button (scripts/fixtures/tap-shift.html)
 * Each control is tapped twice on the same point, once mid-screen and once as low on the screen as it can be tapped, where a bar that appears would cover it.
 * An on/off button: nothing on the page may move, and the second tap must undo the first. The ball of a game on home carries its game to another group (his pick, Dec 30 2026), so there only the second tap counts: right after, in the same spot, it must put everything back where it was. A "show more" or a switch between views changes what is below it, so there only the control
 * and what is above it must stay. A button that does one thing and goes away ("Go deeper") has nothing to undo. Skipped: the "12s ago" clock, links, disabled buttons, buttons that send a form, and ones that open something on purpose (src/tapopen.ts; "a bubble by a number" and "a row opens in place" in app-check.mjs try those).
 */
import { pathToFileURL, fileURLToPath } from "node:url";
import { engine, launch, open as visit } from "./browser.mjs";

/** Runs in the page. `window.__tap` numbers the controls, takes a picture of where every element is, and says what the control's state is. */
const setup = () => {
  const label = (e) => (e.getAttribute("aria-label") || e.innerText || "").trim().replace(/\s+/g, " ").slice(0, 40) || e.outerHTML.slice(0, 40);
  const list = () => [...document.querySelectorAll("button,summary,[role=button]")].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.disabled && !e.closest("dialog,[role=dialog]") && !e.matches("[aria-haspopup=dialog]") && !(e.type === "submit" && e.form));
  const kind = (e) => (e.closest("[data-on]") && e.matches("[data-tap]") ? "carry" : e.matches("summary") || e.hasAttribute("aria-expanded") ? "more" : e.hasAttribute("aria-pressed") && [...e.parentElement.querySelectorAll(":scope>[aria-pressed]")].some((x) => x.getAttribute("aria-pressed") === "true") ? "switch" : e.hasAttribute("aria-pressed") ? "toggle" : "switch");
  const state = (e) => (e.matches("summary") ? String(e.parentElement.open) : e.getAttribute("aria-expanded") ?? e.getAttribute("aria-pressed") ?? "");
  const where = () => { const m = new Map(); for (const e of document.body.querySelectorAll("*")) { if ((e.closest("svg,script,style") && !e.matches("svg")) || e.closest(".ago")) continue; const r = e.getBoundingClientRect(); if (r.width && r.height) m.set(e, { x: r.x, y: r.y, w: r.width, h: r.height }); } return m; };
  let before; window.__tap = {
    count: () => list().length,
    info: (i) => { const e = list()[i]; return e && { label: label(e), kind: kind(e), state: state(e) }; },
    /** scrolls it to the middle, or as low as a thumb can still reach it, and gives the point to tap */
    place: async (i, low) => {
      const e = list()[i], mid = () => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, hits = () => { const p = mid(), t = document.elementFromPoint(p.x, p.y); return t && e.contains(t); };
      for (let y = low ? innerHeight - 6 : innerHeight / 2; y > 0; y -= 6) { scrollBy({ top: mid().y - y, behavior: "instant" }); if (hits()) break; if (!low) y -= 30; }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // a bar that answers the scroll does so a frame later, more on a busy machine
      const p = mid(); before = where(); window.__el = e; return hits() ? p : null;
    },
    /** what is not where it was. `all` = everything counts; otherwise only the control and what ended above it */
    moved: (all, p) => {
      const e = window.__el, out = [], off = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.w - b.w), Math.abs(a.h - b.h)) > 1, now = where(), line = before.get(e).y;
      if (!e.isConnected) return !all && !e.matches("summary,[aria-pressed],[aria-expanded]") ? [] : ["the control was redrawn: the second tap may miss it"];
      const t = document.elementFromPoint(p.x, p.y), box = e.matches(".cx") && e.hidden && e.parentElement.contains(t); // the cross of a search box has nothing left to clear: a second tap types (his rule, one tap empties it)
      if (!box && (!t || !e.contains(t))) out.push(`the same spot is now "${t ? label(t.closest("button,a,p,summary") ?? t) : "nothing"}"`);
      if (!box && (!now.has(e) || off(before.get(e), now.get(e)))) out.push("the control itself moved or changed size");
      for (const [x, a] of before) { if (x === e || x.contains(e) || e.contains(x) || !x.isConnected || !now.has(x) || (!all && a.y + a.h > line)) continue; if (off(a, now.get(x))) { out.push(`moved: "${label(x)}"`); break; } }
      if (all) for (const x of now.keys()) if (!before.has(x) && !e.contains(x)) { const r = now.get(x), s = getComputedStyle(x); if (s.position !== "static" || r.h > 4) { const under = [...before.values()].length && document.elementFromPoint(r.x + 2, r.y + 2); if (under === x && /fixed|sticky/.test(s.position)) { out.push(`something new covers the page: "${label(x)}"`); break; } } }
      return out;
    },
    state: () => state(window.__el),
  };
};

const args = process.argv.slice(2), self = args[0] === "--self", pages = self ? [fileURLToPath(new URL("fixtures/tap-shift.html", import.meta.url))] : args;
if (!pages.length) { console.log("Give it a page."); process.exit(2); }
const browser = await launch(), found = new Map(); let taps = 0;
// In Safari's engine 8: on GitHub's machine 16 still kept one page from opening in 30 seconds (Dec 31 2026).
// At most 16 pages at a time: all of them at once (136 on Dec 29 2026) made Safari's engine take over 30 seconds to open the last ones, which failed the check for no fault of the page
const jobs = [320, 390].flatMap((width) => pages.map((p) => [width, p])), check = async ([width, p]) => {
  const page = await browser.newPage({ viewport: { width, height: 740 }, hasTouch: true, reducedMotion: "reduce" }); page.setDefaultNavigationTimeout(90_000); const url = /^https?:/.test(p) ? p : pathToFileURL(p).href;
  const open = async () => { await visit(page, url); await page.evaluate(setup); await page.evaluate(() => { __tap.at = []; addEventListener("click", () => __tap.at.push(performance.now()), true); }); };
  await open(); const n = await page.evaluate(() => __tap.count()); let late = 0;
  for (let i = 0; i < n; i++) for (const low of [false, true]) for (let again = true; again; ) {
    again = false;
    const c = await page.evaluate((i) => __tap.info(i), i); if (!c) continue; if (!(await page.evaluate(([i, low]) => __tap.place(i, low), [i, low]))) continue; await page.waitForTimeout(50); // a bar that answers the scroll is there before the tap, so it is not the tap that moved it
    const at = await page.evaluate(([i, low]) => __tap.place(i, low), [i, low]); if (!at) continue;
    const say = (what) => { const k = `${p.split("/").pop()}: ${c.kind} "${c.label}": ${what}`; found.set(k, (found.get(k) ?? new Set()).add(`${width}${low ? " low" : ""}`)); };
    taps++; await page.mouse.click(at.x, at.y); await page.waitForTimeout(60); let bad = c.kind === "carry" ? [] : await page.evaluate(([a, p]) => __tap.moved(a, p), [c.kind === "toggle", at]); bad.forEach(say);
    if (c.kind !== "switch") { await page.mouse.click(at.x, at.y);
      // home takes a second tap as "undo" for 0.7 s (LIST_JS). GitHub's busy machine was sometimes slower than that in Safari's engine (Dec 31 2026), which tests something else: then the same two taps are tried again. What counts is when the page gets to each tap, not when it was made: home measures it that way too, and on a busy machine a tap waits its turn. The third time counts whatever it is
      if (c.kind === "carry" && late < 2 && (await page.evaluate(() => __tap.at.at(-1) - __tap.at.at(-2))) > 600) { late++; again = true; taps--; await open(); continue; } late = 0;
      await page.waitForTimeout(60); const s = await page.evaluate(() => __tap.state()); if (s !== c.state) { say("a second tap in the same spot does not undo it"); bad = ["x"]; } else (await page.evaluate(([a, p]) => __tap.moved(a, p), [c.kind !== "more", at])).forEach((x) => say(`after undoing, ${x}`)); }
    // a drawn page has no site behind it, so 20 seconds after it opens it says "No signal": start over before that
    if (bad.length || c.kind === "switch" || page.url() !== url || (await page.evaluate(() => performance.now())) > 1e4) await open();
  }
  await page.close();
};
await Promise.all(Array.from({ length: engine === "webkit" ? 8 : 16 }, async () => { for (let j; (j = jobs.shift()); ) await check(j); }));
await browser.close();
for (const [k, w] of found) console.log(`${k} (${[...w].join(", ")} px)`);
if (self) {
  const all = [...found.keys()].join("\n"), want = [/"jumps".*moved/, /"grows".*moved/, /"covered".*same spot/, /"opens above".*moved/], good = want.every((r) => r.test(all)) && !/"still"|"more below"/.test(all);
  console.log(good ? "It catches all four known shifts and passes the two steady controls." : "BROKEN: it missed a known shift or blamed a steady control."); process.exit(good ? 0 : 1);
}
console.log(found.size ? `${found.size} problems in ${taps} taps` : `Nothing moved in ${taps} taps`); process.exit(found.size ? 1 : 0);
