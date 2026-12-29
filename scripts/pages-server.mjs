/** The drawn pages over http, with the real typeface and players' pictures, as on the site. As files they would be measured in the wrong letters. */
import { createServer } from "node:http";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
const font = Buffer.from(/B64 = "([^"]+)"/.exec(readFileSync(new URL("../src/font.ts", import.meta.url), "utf8"))[1], "base64");
/** Font, posters: what every page asks for under /f/. Null when there is no such file. */
export const asset = (dir, path) => { const f = basename(path); return /^wix-.*\.woff2$/.test(f) ? { type: "font/woff2", body: font } : /\.(png|webp|avif|jpg)$/.test(f) && existsSync(`${dir}/f/${f}`) ? { type: `image/${f.split(".").pop()}`, body: readFileSync(`${dir}/f/${f}`) } : null; };
export const names = (dir) => readdirSync(dir).filter((f) => f.endsWith(".html")).sort();
export async function servePages(dir) {
  const s = createServer((req, res) => {
    const path = new URL(req.url, "http://x").pathname, f = basename(path), a = path.startsWith("/f/") ? asset(dir, path) : f.endsWith(".html") && existsSync(`${dir}/${f}`) ? { type: "text/html; charset=utf-8", body: readFileSync(`${dir}/${f}`) } : null;
    res.writeHead(a ? 200 : 404, a && { "content-type": a.type }); res.end(a?.body);
  });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${s.address().port}`, close: () => { s.close(); s.closeAllConnections(); } };
}
