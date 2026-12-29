/**
 * Sends one alert to one iPhone. Apple's web push needs no company in between and costs nothing: the alert is encrypted for that phone (RFC 8291), signed with our own key (RFC 8292) and
 * posted to the address the phone gave us. It is a "declarative" push (webkit.org, iOS 18.4 and later): the phone shows it by itself, so no service worker takes part: the one the site has (src/offline.ts) only keeps pages for when there is no signal.
 * What an iPhone won't do for a web app: buttons on the alert, or replacing an earlier one. So an alert is sent once and says what was true then; TTL drops it if the phone was off.
 */
import type { Env } from "./ingest";

const enc = new TextEncoder();
export const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const join = (...l: Uint8Array[]) => { const out = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { out.set(x, i); i += x.length; } return out; };

export interface Phone { endpoint: string; p256dh: string; auth: string }
export interface Note { title: string; body: string; /** a full address on this site */ url: string }

/** Only Apple's own push service: the address comes from a browser, and the Worker must never be made to post somewhere else. */
export const isApple = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && !x.port && !x.username && x.hostname.endsWith(".push.apple.com") && u.length < 600; } catch { return false; } };

const EC = { name: "ECDH", namedCurve: "P-256" };
const hkdf = async (salt: Uint8Array, key: Uint8Array, info: Uint8Array, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", key, "HKDF", false, ["deriveBits"]), n * 8));
/** RFC 8291, one record. `test` fixes the random parts, for the example in the RFC. */
export async function seal(p: Pick<Phone, "p256dh" | "auth">, text: string, test?: { keys: CryptoKeyPair; salt: Uint8Array }): Promise<Uint8Array> {
  const theirs = unb64u(p.p256dh), mine = test?.keys ?? (await crypto.subtle.generateKey(EC, true, ["deriveBits"])) as CryptoKeyPair, salt = test?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const pub = new Uint8Array((await crypto.subtle.exportKey("raw", mine.publicKey)) as ArrayBuffer), peer = await crypto.subtle.importKey("raw", theirs, EC, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: peer } as any, mine.privateKey, 256));
  const ikm = await hkdf(unb64u(p.auth), shared, join(enc.encode("WebPush: info\0"), theirs, pub), 32), cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]), join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, pub.length]), pub, body);
}

/** Our signing key, made once by the site itself and kept beside the phones it is for. Losing it means every phone has to turn alerts on again. */
export const KEYS_DDL = "CREATE TABLE IF NOT EXISTS push_keys (id INTEGER PRIMARY KEY CHECK (id = 1), pub TEXT NOT NULL, jwk TEXT NOT NULL, token TEXT, token_until INTEGER NOT NULL DEFAULT 0)";
interface Keys { pub: string; jwk: string; token: string | null; token_until: number }
const read = (env: Env) => env.DB.prepare("SELECT pub, jwk, token, token_until FROM push_keys WHERE id = 1").first<Keys>();
export async function ourKeys(env: Env): Promise<Keys> {
  await env.DB.prepare(KEYS_DDL).run();
  const had = await read(env); if (had) return had;
  const k = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  await env.DB.prepare("INSERT OR IGNORE INTO push_keys (id, pub, jwk) VALUES (1,?,?)").bind(b64u((await crypto.subtle.exportKey("raw", k.publicKey)) as ArrayBuffer), JSON.stringify(await crypto.subtle.exportKey("jwk", k.privateKey))).run();
  return (await read(env))!; // two at once: both use the one that was saved
}
/** Signed for 12 hours and used until an hour before that: Apple refuses a sender that signs anew for every alert. */
async function token(env: Env, k: Keys, now: number): Promise<string> {
  if (k.token && k.token_until - 3600 > now) return k.token;
  const until = now + 12 * 3600, part = (x: unknown) => b64u(enc.encode(JSON.stringify(x))), text = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: "https://web.push.apple.com", exp: until, sub: SITE })}`;
  const key = await crypto.subtle.importKey("jwk", JSON.parse(k.jwk), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const t = `${text}.${b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(text)))}`;
  await env.DB.prepare("UPDATE push_keys SET token = ?, token_until = ? WHERE id = 1").bind(t, until).run();
  return t;
}
export const SITE = "https://dastonarman.com";
/** `gone`: the phone took its address back (alerts turned off in Settings, or the icon removed), so it should be forgotten. */
export async function send(env: Env, p: Phone, n: Note, now = Math.floor(Date.now() / 1000), fetcher: typeof fetch = fetch): Promise<{ ok: boolean; gone: boolean; note: string }> {
  if (!isApple(p.endpoint)) return { ok: false, gone: true, note: "not Apple's address" };
  const k = await ourKeys(env), body = await seal(p, JSON.stringify({ web_push: 8030, notification: { title: n.title, body: n.body, navigate: n.url, lang: "en-US", dir: "ltr", silent: false } }));
  const r = await fetcher(p.endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000), body, headers: { authorization: `vapid t=${await token(env, k, now)}, k=${k.pub}`, "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "180", urgency: "high" } });
  const why = r.ok ? "" : (await r.text().catch(() => "")).slice(0, 120);
  return { ok: r.ok, gone: r.status === 404 || r.status === 410, note: `${r.status} ${why}`.trim() };
}
