/**
 * What every request passes on the way in, and every answer on the way out. The rest of the site can assume these hold. Tested in scripts/door-test.ts; the whole threat model is docs/security.md.
 *
 * In:  - `crossSite`: another website can't make a signed-in phone do something here (post a question, change a password, sign out).
 *      - `wrongDoor`: the workers.dev address goes around the zone's flood rule and firewall, so people are sent to the real one. Machines with a key still use it.
 *      - `tooFast`: Cloudflare's own counters, per network and per Cloudflare location, so roughly right and free. Money and passwords have exact counters in the database instead.
 * Out: - `CSP`: a page runs only the scripts we put in it. Each page gets a new random nonce, so text that slipped through as HTML still couldn't run anything. A new outside host has to be added here.
 *      - `seal`: the other headers.
 */
import type { Env } from "./ingest";

/** Routes for programs. They carry a key of their own and never look at a cookie, so a browser can't be tricked into using them. */
export const MACHINE = /^\/(?:mcp|oauth\/(?:register|token)|api\/(?:ingest(?:-[a-z]+)?|known|heartbeat|(?:jobs|replay|kb|whisper)\/.*|chat\/(?:export|password)))$/;

/** True for a change asked for by another website. Every browser since 2023 says where a request comes from (Sec-Fetch-Site); older ones still send Origin with a post. */
export function crossSite(req: Request, url: URL): boolean {
  const reads = req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
  if (MACHINE.test(url.pathname) || (reads && url.pathname !== "/logout")) return false;
  const from = req.headers.get("sec-fetch-site"), origin = req.headers.get("origin");
  if (from) return from !== "same-origin" && !(from === "none" && reads); // "none" = typed or bookmarked
  return !!origin && origin !== url.origin;
}

/** Where to send a person who came to the workers.dev address, or null. */
export function wrongDoor(req: Request, env: { TEST_COPY?: string }, url: URL): Response | null {
  if (env.TEST_COPY === "1" || !url.hostname.endsWith(".workers.dev") || MACHINE.test(url.pathname) || url.pathname.startsWith("/oauth/") || url.pathname.startsWith("/.well-known/")) return null;
  return req.method === "GET" || req.method === "HEAD" ? new Response(null, { status: 302, headers: { location: `https://dastonarman.com${url.pathname}${url.search}` } }) : new Response("not found", { status: 404 });
}

/** STRANGERS: pages for people who aren't signed in. CONNECT: new apps asking to be connected. The numbers are in wrangler.toml. If the counter itself fails, the page still opens. */
export async function tooFast(env: Env, which: "STRANGERS" | "CONNECT", net: string): Promise<Response | null> {
  const ok = await env[which]?.limit({ key: net }).then((r) => r.success, (e) => { console.warn("the request counter could not be read:", e); return true; });
  return ok === false ? new Response("Too many requests. Wait a minute and try again.", { status: 429, headers: { "retry-after": "60", "cache-control": "no-store" } }) : null;
}

const TURNSTILE = "https://challenges.cloudflare.com";
/** Styles may be inline: the pages set widths and colors that way, and a style can't run code. */
export const CSP = (nonce: string) => `default-src 'none'; script-src 'nonce-${nonce}' ${TURNSTILE}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src ${TURNSTILE}; worker-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;
export const newNonce = () => crypto.randomUUID().replaceAll("-", "");

/** `who` marks whose page this is, without saying who: src/offline.ts throws saved pages away when it changes. */
export function seal(r: Response, url: URL, who: string | null): Response {
  const h = new Headers(r.headers), type = h.get("content-type") ?? "", page = type.includes("text/html"), app = !url.pathname.startsWith("/oauth/") && !url.pathname.startsWith("/.well-known/") && url.pathname !== "/mcp";
  h.set("x-robots-tag", "noindex, nofollow"); h.set("x-content-type-options", "nosniff"); h.set("x-frame-options", "DENY"); // in no search engine, and in nobody else's page
  if (url.protocol === "https:") h.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  if (!h.has("referrer-policy")) h.set("referrer-policy", "same-origin"); // not "no-referrer": forms would then send no Origin
  h.set("permissions-policy", "camera=(), geolocation=(), microphone=(), payment=(), usb=()");
  if ((page || type.includes("json")) && !h.has("content-security-policy")) h.set("content-security-policy", "default-src 'none'; frame-ancestors 'none'"); // a piece of a page or data, never opened by itself
  if (app && (page || type.includes("json"))) h.set("cross-origin-resource-policy", "same-origin");
  if (app && page) h.set("cross-origin-opener-policy", "same-origin"); // not where Claude's own window waits for the answer
  if (page && who) h.set("x-who", who);
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
