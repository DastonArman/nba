/** Writes the no-signal worker and its page where scripts/app-check.mjs can serve them. */
import { writeFileSync } from "node:fs";
import { CSP } from "../src/door";
import { NO_WORKER, offlinePage, WORKER } from "../src/offline";
const dir = process.argv[2];
import { mkdirSync } from "node:fs";
(async () => { mkdirSync(`${dir}/offline`, { recursive: true }); writeFileSync(`${dir}/csp.txt`, CSP("NONCE").replace("font-src 'self'", "font-src 'self' data:")); /* the drawn pages carry the typeface inside */ writeFileSync(`${dir}/sw.js`, WORKER); writeFileSync(`${dir}/sw-off.js`, NO_WORKER); writeFileSync(`${dir}/offline/index.html`, await offlinePage().text()); })();
