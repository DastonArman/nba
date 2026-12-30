/** Signing in through Cloudflare Access: whose note counts, for which door, how old, and what stays shut. Run: npm run test:access */
import { createHash } from "node:crypto";
import { accessDoor, accessMode, adminOk, DOOR, wayOut } from "../src/access";
import { accountRoutes } from "../src/account";
import { endEverything, offerOf, sessionUser, setPassword } from "../src/auth";
import { spendDb } from "./fixtures/spend-db";
let fails = 0, n = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", m, x); } };
const logs: string[] = []; console.warn = (...a) => void logs.push(a.join(" ")); console.error = (...a) => void logs.push(a.join(" "));
const S = "https://dastonarman.com", TEAM = "https://lions.cloudflareaccess.com", AUD = "a".repeat(64), ADMIN = "b".repeat(64), sha = (s: string) => createHash("sha256").update(s).digest("hex"), now = () => Math.floor(Date.now() / 1000);
const b64 = (x: string | ArrayBuffer) => Buffer.from(x as any).toString("base64url"), alg = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
type Jar = Record<string, string>;

async function main() {
  const [mine, evil] = (await Promise.all([1, 2].map(() => crypto.subtle.generateKey(alg, true, ["sign", "verify"])))) as CryptoKeyPair[], jwks = { keys: [{ ...(await crypto.subtle.exportKey("jwk", mine.publicKey)), kid: "k1" }] };
  let asked: string[] = [], down = false; const net = (async (u: string) => { asked.push(String(u)); return down ? new Response("no", { status: 500 }) : Response.json(jwks); }) as any;
  const sign = async (claims: object, head: object = { alg: "RS256", kid: "k1" }, key = mine.privateKey) => { const p = `${b64(JSON.stringify(head))}.${b64(JSON.stringify(claims))}`; return `${p}.${b64(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(p)))}`; };
  const good = (more: object = {}) => ({ iss: TEAM, aud: [AUD], type: "app", email: "one@example.com", sub: "u1", iat: now(), nbf: now(), exp: now() + 60, identity_nonce: "x", country: "US", ...more });
  const fresh = async (more: object = {}, people: object = { [sha("one@example.com")]: "daston", [sha("two@example.com")]: "deanna" }) => { const env: any = { DB: spendDb(), SESSION_SECRET: "s1", ACCESS_TEAM: "lions", ACCESS_AUD: AUD, ...more }; await env.DB.prepare("INSERT INTO jobs_settings VALUES ('access','try'), ('access_people', ?)").bind(JSON.stringify(people)).run(); await setPassword(env, "daston", "daston-pass-1"); await setPassword(env, "deanna", "deanna-pass-1"); await env.DB.prepare("UPDATE chat_users SET updated_at = updated_at - 1000").run(); return env; };
  const req = (path: string, note?: string, jar: Jar = {}, method = "GET") => new Request(S + path, { method, headers: { ...(note ? { "cf-access-jwt-assertion": note } : {}), cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; "), "cf-connecting-ip": "203.0.113.5", "user-agent": "iPhone" } });
  const keep = (jar: Jar, r: Response) => { for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(";")[0].split(/=(.*)/s); if (/Max-Age=0/.test(c)) delete jar[k]; else jar[k] = v; } return jar; };
  const come = async (env: any, note?: string, path = DOOR, jar: Jar = {}, method = "GET") => { const r = req(path, note, jar, method), out = await accessDoor(r, env, new URL(r.url), net); if (out) keep(jar, out); return { out, to: out?.headers.get("location") ?? null, jar, who: (await sessionUser(req("/", undefined, jar), env))?.id ?? null }; };

  // ---- the way in ----
  let env = await fresh(); let c = await come(env, await sign(good()));
  ok(c.who === "daston" && c.to === "/" && asked[0] === `${TEAM}/cdn-cgi/access/certs`, "Cloudflare's note signs Daston in", c); const jar = c.jar;
  ok((await come(env, await sign(good({ email: " Two@Example.com" })))).who === "deanna", "and hers signs Deanna in, however the email is typed");
  ok((await come(env, await sign(good({ aud: AUD })))).who === "daston", "one door written as text instead of a list is fine");
  ok(c.out!.headers.getSetCookie().filter((x) => !/Max-Age=0/.test(x)).every((x) => /^__Host-.*HttpOnly; Secure; SameSite=Lax$/.test(x)) && c.out!.headers.get("cache-control") === "no-store", "cookies only this site gets, never kept in a cache");
  ok((await come(env, await sign(good()), `${DOOR}?back=/ask`)).to === "/ask" && (await come(env, await sign(good()), `${DOOR}?back=https://evil.example`)).to === "/" && (await come(env, await sign(good()), `${DOOR}?back=//evil.example`)).to === "/", "back where they were, never to another site");
  ok((await offerOf(req("/", undefined, jar), env, "daston")) === null, "it sets up no Face ID by itself");

  // ---- every false note ----
  const t = now(), bad: [string, string | undefined][] = [["missing", undefined], ["not a note", "hello"], ["empty parts", ".."], ["huge", `${"a".repeat(9000)}.b.c`],
    ["unsigned", `${b64('{"alg":"none","kid":"k1"}')}.${b64(JSON.stringify(good()))}.`], ["signed by someone else", await sign(good(), undefined, evil.privateKey)], ["signed with an unknown key", await sign(good(), { alg: "RS256", kid: "k2" })], ["HS256", await sign(good(), { alg: "HS256", kid: "k1" })],
    ["changed after signing", (await sign(good())).replace(/\.[^.]+\./, `.${b64(JSON.stringify(good({ email: "two@example.com" })))}.`)],
    ["another team's", await sign(good({ iss: "https://evil.cloudflareaccess.com" }))], ["for another door", await sign(good({ aud: [ADMIN] }))], ["for no door", await sign(good({ aud: undefined }))], ["the team's own session", await sign(good({ type: "org" }))],
    ["over", await sign(good({ iat: t - 200, exp: t - 100 }))], ["without an end", await sign(good({ exp: undefined }))], ["an endless text", await sign(good({ exp: "9999999999" }))], ["from the future", await sign(good({ iat: t + 900, exp: t + 1900 }))], ["not valid yet", await sign(good({ nbf: t + 900 }))], ["ten minutes old", await sign(good({ iat: t - 600, exp: t + 9000 }))],
    ["a program's key", await sign(good({ email: undefined, common_name: "x.access", sub: "" }))], ["a program's key with an email", await sign(good({ common_name: "x.access" }))], ["without an email", await sign(good({ email: "" }))], ["a list of emails", await sign(good({ email: ["one@example.com"] }))],
    ["a stranger's", await sign(good({ email: "three@example.com" }))], ["almost the email", await sign(good({ email: "one@example.com.evil.io" }))], ["a name in the list's own machinery", await sign(good({ email: "constructor@" }))]];
  for (const [what, note] of bad) { const r = await come(env, note); ok(r.who === null && r.to === "/login#fail-page" && !r.out!.headers.getSetCookie().length, `a note that is ${what} opens nothing`, r); }
  ok(!logs.join("\n").match(/@example|eyJ/), "no email and no note in the logs", logs.find((l) => /@example|eyJ/.test(l)));
  down = true; ok((await come(env, await sign(good()))).who === null, "when Cloudflare's keys can't be read, nobody comes in"); down = false;
  ok((await come(env, await sign(good()), DOOR, {}, "HEAD")).who === null && (await come(env, await sign(good()), DOOR, {}, "POST")).out === null, "looking or posting signs nobody in");

  // ---- signed out everywhere ----
  { const old = await sign(good({ iat: now() - 5 })); await endEverything(env, "daston"); ok((await sessionUser(req("/", undefined, jar), env)) === null && (await come(env, old)).who === null, "signing out everywhere ends the sign-in and every note made before it"); ok((await come(env, await sign(good({ email: "two@example.com" })))).who === "deanna", "and hers goes on"); await env.DB.prepare("UPDATE chat_users SET updated_at = updated_at - 10").run(); ok((await come(env, await sign(good()))).who === "daston", "a new note opens it again"); }

  // ---- the switch ----
  for (const [what, more] of [["no team", { ACCESS_TEAM: undefined }], ["no door", { ACCESS_AUD: undefined }], ["an address as the team", { ACCESS_TEAM: "evil.example/x" }], ["a short door", { ACCESS_AUD: "abc" }]] as [string, object][]) { const e = await fresh(more); ok((await accessMode(e)) === "off" && (await come(e, await sign(good()))).out === null, `with ${what} the door doesn't exist`); }
  { const e = await fresh(); await e.DB.prepare("UPDATE jobs_settings SET value = 'off' WHERE key = 'access'").run(); ok((await come(e, await sign(good()))).out === null, "switched off it doesn't exist"); await e.DB.prepare("DELETE FROM jobs_settings WHERE key = 'access'").run(); ok((await accessMode(e)) === "off", "nor before anyone switched it on"); }
  { const e = await fresh(); await e.DB.prepare("UPDATE jobs_settings SET value = 'x{' WHERE key = 'access_people'").run(); ok((await come(e, await sign(good()))).who === null, "a broken list lets nobody in"); await e.DB.prepare("DELETE FROM jobs_settings WHERE key = 'access_people'").run(); ok((await come(e, await sign(good()))).who === null, "nor does a missing one"); }
  { const e = await fresh({}, { [sha("one@example.com")]: "v:f:someone" }); ok((await come(e, await sign(good()))).who === null, "the list names only the two of them"); }
  { const D = { id: "daston", name: "Daston" }, e = await fresh(), html = async () => (await accountRoutes(req("/account"), e, new URL(`${S}/account`), D))!.text(); ok((await html()).includes(`href="${DOOR}?back=/account"`), "being tried: a row on Daston's Account page"); ok(!(await (await accountRoutes(req("/account"), e, new URL(`${S}/account`), { id: "deanna", name: "Deanna" }))!.text()).includes(DOOR), "and none on Deanna's yet"); await e.DB.prepare("UPDATE jobs_settings SET value = 'off' WHERE key = 'access'").run(); ok(!(await html()).includes(DOOR), "switched off: no row"); }

  // ---- /admin ----
  { const e = await fresh(); ok(await adminOk(req("/admin"), e, net), "before its own check is set up, /admin asks only for the sign-in here"); e.ACCESS_ADMIN_AUD = ADMIN; const at = (note?: string) => adminOk(req("/admin", note), e, net);
    ok(await at(await sign(good({ aud: [ADMIN], iat: now() - 3600 }))), "with it, Daston's note for that page opens it"); ok(!(await at()) && !(await at(await sign(good()))) && !(await at(await sign(good({ aud: [ADMIN], email: "two@example.com" })))), "no note, the sign-in's note or Deanna's don't"); e.ACCESS_ADMIN_AUD = ""; ok(!(await at(await sign(good({ aud: [""] })))), "set up wrong, it stays closed"); }

  // ---- signing out ----
  ok(wayOut(req("/logout", undefined, jar), env).to === `${TEAM}/cdn-cgi/access/logout?returnTo=${encodeURIComponent(`${S}/login`)}` && wayOut(req("/logout", undefined, jar), env).cookies[0].includes("Max-Age=0"), "a browser that came in through Cloudflare signs out there too");
  ok(wayOut(req("/logout"), env).to === "/login" && wayOut(req("/logout", undefined, jar), { ...env, ACCESS_TEAM: undefined }).to === "/login", "any other signs out here");
  console.log(fails ? `${fails} of ${n} failed` : `access: ${n} ok`); process.exit(fails ? 1 : 0);
}
void main();
