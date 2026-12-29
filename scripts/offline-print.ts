/** Writes the no-signal worker and its page where scripts/app-check.mjs can serve them. */
import { writeFileSync } from "node:fs";
import { NO_WORKER, offlinePage, WORKER } from "../src/offline";
const dir = process.argv[2];
(async () => { writeFileSync(`${dir}/sw.js`, WORKER); writeFileSync(`${dir}/sw-off.js`, NO_WORKER); writeFileSync(`${dir}/offline.html`, await offlinePage().text()); })();
