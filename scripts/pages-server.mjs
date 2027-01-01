/** The drawn pages over http, with the real typeface and players' pictures, as on the site. As files they would be measured in the wrong letters. */
import { createServer } from "node:http";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
const fontSrc = readFileSync(new URL("../src/font.ts", import.meta.url), "utf8"), font = Buffer.from(/B64 = "([^"]+)"/.exec(fontSrc)[1], "base64"), fontExt = Buffer.from(/EXT = "([^"]+)"/.exec(fontSrc)[1], "base64");
/** Font, posters: what every page asks for under /f/. Null when there is no such file. */
export const asset = (dir, path) => { const f = basename(path); return /^wix-.*\.woff2$/.test(f) ? { type: "font/woff2", body: /x\.woff2$/.test(f) ? fontExt : font } : /\.(png|webp|avif|jpg)$/.test(f) && existsSync(`${dir}/f/${f}`) ? { type: `image/${f.split(".").pop()}`, body: readFileSync(`${dir}/f/${f}`) } : /^jerseys-.*\.json$/.test(f) && existsSync(`${dir}/f/${f}`) ? { type: "application/json", body: readFileSync(`${dir}/f/${f}`) } : null; };
/** The rules the live site sends with a page (`CSP` in src/door.ts), for the checks to run under. A page drawn before it had them gets none. */
export const rules = (dir, html) => { const n = /<script[^>]* nonce="([^"]+)"/.exec(html)?.[1]; return n && existsSync(`${dir}/csp.txt`) ? { "content-security-policy": readFileSync(`${dir}/csp.txt`, "utf8").replace("NONCE", n) } : {}; };
export const names = (dir) => readdirSync(dir).filter((f) => f.endsWith(".html")).sort();
export async function servePages(dir) {
  const blocked = [];
  const s = createServer((req, res) => {
    res.setHeader("connection", "close"); // a kept connection can crash Safari's engine on Linux ("WebKit encountered an internal error"): the numbers are in scripts/app-check.mjs
    if (req.url === "/api/phone") { let b = ""; req.on("data", (d) => (b += d)); return req.on("end", () => { if (b.includes("stopped by the page")) blocked.push(b.slice(0, 200)); res.writeHead(204); res.end(); }); }
    const path = new URL(req.url, "http://x").pathname, f = basename(path), a = path.startsWith("/f/") ? asset(dir, path) : f.endsWith(".html") && existsSync(`${dir}/${f}`) ? { type: "text/html; charset=utf-8", body: readFileSync(`${dir}/${f}`) } : null;
    res.writeHead(a ? 200 : 404, a && { "content-type": a.type, ...(path.endsWith(".html") ? rules(dir, String(a.body)) : {}) }); res.end(a?.body);
  });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { blocked, base: `http://127.0.0.1:${s.address().port}`, close: () => { s.close(); s.closeAllConnections(); } };
}
