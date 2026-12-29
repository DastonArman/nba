/** The browser the page checks run in. BROWSER=webkit is the engine of Safari on his iPhone (not the phone itself: no clock strip, no home screen, no swipe). Default: Chromium. */
import { createRequire } from "node:module";
export const engine = process.env.BROWSER || "chromium";
const pw = createRequire(import.meta.url)("playwright");
if (!["chromium", "webkit"].includes(engine)) throw new Error(`BROWSER is chromium or webkit, not ${engine}`);
export const launch = () => pw[engine].launch();
