/** The browser the page checks run in. BROWSER=webkit is the engine of Safari on his iPhone (not the phone itself: no clock strip, no home screen, no swipe). Default: Chromium. */
import { createRequire } from "node:module";
export const engine = process.env.BROWSER || "chromium";
const pw = createRequire(import.meta.url)("playwright");
if (!["chromium", "webkit"].includes(engine)) throw new Error(`BROWSER is chromium or webkit, not ${engine}`);
// GitHub's machine rounds every letter to whole pixels in Chromium unless told not to, which no phone does: a "3" that turns into a "2" then moves the words beside it
export const launch = () => pw[engine].launch(engine === "chromium" ? { args: ["--font-render-hinting=none"] } : {});
/** Opens a page and waits for the typeface itself: `document.fonts.ready` alone can come before the page has asked for it, and then every line moves a moment later. `unfold` opens what a tap would open (a box score), so a check sees that too. */
export const open = async (page, url, unfold = false) => { await page.goto(url); if (unfold) await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; })); await page.evaluate(() => document.fonts.load("16px Wix").then(() => document.fonts.ready).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))); };
