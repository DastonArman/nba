/** The browser the page checks run in. BROWSER=webkit is the engine of Safari on his iPhone (not the phone itself: no clock strip, no home screen, no swipe). Default: Chromium. */
import { createRequire } from "node:module";
export const engine = process.env.BROWSER || "chromium";
const pw = createRequire(import.meta.url)("playwright");
if (!["chromium", "webkit"].includes(engine)) throw new Error(`BROWSER is chromium or webkit, not ${engine}`);
export const launch = () => pw[engine].launch();
/** Opens a page and waits for the typeface itself: `document.fonts.ready` alone can come before the page has asked for it, and then every line moves a moment later. */
export const open = async (page, url) => { await page.goto(url); await page.evaluate(() => document.fonts.load("16px Wix").then(() => document.fonts.ready).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))); };
