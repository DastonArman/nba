/** Face ID sign-in, without a phone: a made-up authenticator that signs as a real one does, and every way of lying about it. Run: npm run test:passkey */
import { createHash, createSign, generateKeyPairSync, randomBytes, type KeyObject } from "node:crypto";
import { accountRoutes } from "../src/account";
import { checkLogin, friendOf, sessionUser, setPassword, startSession } from "../src/auth";
import { FACE_JS, faceAccount, faceButton, faceLogin, faceName, faceSite, facesOf, rawSig } from "../src/passkey";
import { spendDb } from "./fixtures/spend-db";
let fails = 0, n = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", m, x); } };
const warned: string[] = []; console.warn = (...a) => void warned.push(a.join(" "));
const S = "https://dastonarman.com", env: any = { DB: spendDb(), SESSION_SECRET: "s1" }, PW = "daston-pass-1", all = async (q: string) => (await env.DB.prepare(q).all()).results as any[];
const sha = (b: string | Buffer) => createHash("sha256").update(b).digest(), b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url"), num = (v: number, size: number) => { const b = Buffer.alloc(size); b.writeUIntBE(v, 0, size); return b; };
let calls = 0; // a network of its own for each call, or the limit would refuse the lies before they are looked at
type Jar = Record<string, string>;
const send = async (path: string, body: unknown, jar: Jar, o: { host?: string; ip?: string; type?: string; me?: { id: string; name: string } } = {}) => {
  const r = new Request((o.host ?? S) + path, { method: "POST", headers: { "content-type": o.type ?? "application/json", cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; "), "cf-connecting-ip": o.ip ?? `10.0.${++calls >> 8}.${calls & 255}`, "user-agent": "iPhone" }, body: typeof body === "string" ? body : JSON.stringify(body) }), url = new URL(r.url);
  const out = (o.me ? await faceAccount(r, env, url, o.me) : await faceLogin(r, env, url)) as Response, j: any = await out.json(); for (const c of out.headers.getSetCookie()) { const [k, v] = c.split(";")[0].split(/=(.*)/s); if (/Max-Age=0/.test(c)) delete jar[k]; else jar[k] = v; } return { s: out.status, j, out };
};
interface Key { id: Buffer; pub: Buffer; priv: KeyObject; user: string; count: number }
interface Lie { rp?: string; origin?: string; type?: string; challenge?: string; flags?: number; extra?: object; idIn?: Buffer }
const auth = (k: Key, l: Lie, flags: number, tail = Buffer.alloc(0)) => Buffer.concat([sha(l.rp ?? "dastonarman.com"), num(l.flags ?? flags, 1), num(k.count, 4), tail]);
const client = (type: string, challenge: string, l: Lie) => Buffer.from(JSON.stringify({ type: l.type ?? type, challenge: l.challenge ?? challenge, origin: l.origin ?? S, crossOrigin: false, ...l.extra }));
const newKey = (user = "", curve = "P-256"): Key => { const p = generateKeyPairSync("ec", { namedCurve: curve }); return { id: randomBytes(20), pub: p.publicKey.export({ type: "spki", format: "der" }), priv: p.privateKey, user, count: 0 }; };
const made = (k: Key, challenge: string, l: Lie = {}) => ({ id: b64(k.id), key: b64(k.pub), client: b64(client("webauthn.create", challenge, l)), auth: b64(auth(k, l, 0x5d, Buffer.concat([Buffer.alloc(16), num(k.id.length, 2), l.idIn ?? k.id, Buffer.from("a0", "hex")]))) });
const signed = (k: Key, challenge: string, l: Lie = {}) => { const a = auth(k, l, 0x1d), c = client("webauthn.get", challenge, l); return { id: b64(k.id), client: b64(c), auth: b64(a), sig: b64(createSign("SHA256").update(Buffer.concat([a, sha(c)])).sign(k.priv)), user: k.user }; };
const D = { id: "daston", name: "Daston" }, W = { id: "deanna", name: "Deanna" };
const setUp = async (me = D, pw = PW, l: Lie = {}, k = newKey()) => { const jar: Jar = {}, s = await send("/account/face/start", { now: pw }, jar, { me }); k.user = s.j.user; const r = await send("/account/face/add", made(k, s.j.challenge, l), jar, { me }); return { k, r, jar, s }; };
const signIn = async (k: Key, l: Lie = {}, o: { host?: string; ip?: string; edit?: (d: any) => void } = {}) => { const jar: Jar = {}, s = await send("/login/face/start", {}, jar, o); if (!s.j.challenge) throw new Error("no try was begun"); const d = signed(k, s.j.challenge, l); o.edit?.(d); const r = await send("/login/face", d, jar, o); return { ...r, jar, sent: d }; };
const who = async (jar: Jar) => (await sessionUser(new Request(S, { headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") } }), env))?.id ?? null;

async function main() {
  await setPassword(env, "daston", PW); await setPassword(env, "deanna", "deanna-pass-1");
  const get = (ua = "iPhone") => new Request(`${S}/login`, { headers: { "user-agent": ua } }), url = new URL(`${S}/login`);
  ok((await faceButton(get(), env, url)) === null, "nobody has set it up: the sign-in page doesn't offer it");

  // ---- setting it up ----
  { const jar: Jar = {}, r = await send("/account/face/start", { now: "a guess" }, jar, { me: D }); ok(r.s === 403 && !r.j.challenge && !jar["__Host-face"], "being signed in isn't enough: it asks for the password in use"); ok((await send("/account/face/add", made(newKey(), "x"), {}, { me: D })).s === 400, "and nothing can be added without that step"); }
  const a = await setUp(); ok(a.r.s === 200 && a.s.j.rpId === "dastonarman.com" && (await facesOf(env, "daston")).length === 1, "Daston sets it up", a.r.j); ok(!/daston/i.test(a.s.j.user) && !JSON.stringify(await all("SELECT * FROM passkeys")).includes(b64(a.k.priv.export({ type: "pkcs8", format: "der" }))), "the phone files it under a name that says nothing");
  ok(/Face ID/.test((await faceButton(get(), env, url))!.html) && /Touch ID/.test((await faceButton(get("Macintosh; Intel Mac OS X"), env, url))!.html) && faceName(get("Windows")) === "a passkey", "now it is offered, by the name the device uses");
  const add: [string, Lie, Partial<Key>?][] = [["another site", { origin: "https://dastonarman.com.evil.example" }], ["http", { origin: "http://dastonarman.com" }], ["a subdomain", { origin: "https://x.dastonarman.com" }], ["another name", { rp: "evil.example" }], ["nobody recognized", { flags: 0x59 & ~4 }], ["nobody there", { flags: 0x5c }], ["no new key in it", { flags: 0x1d }], ["synced though it can't be", { flags: 0x55 }], ["another challenge", { challenge: b64(randomBytes(32)) }], ["a sign-in's answer", { type: "webauthn.get" }], ["inside another page", { extra: { crossOrigin: true } }], ["under another page", { extra: { topOrigin: "https://evil.example" } }], ["another key's id", { idIn: randomBytes(20) }]];
  for (const [what, l] of add) ok((await setUp(D, PW, l)).r.s === 400, `not added: ${what}`);
  ok((await setUp(D, PW, {}, newKey("", "P-384"))).r.s === 400 && (await setUp(D, PW, {}, { ...newKey(), pub: Buffer.from("nonsense") })).r.s === 400 && (await setUp(D, PW, {}, { ...newKey(), id: randomBytes(8) })).r.s === 400, "not added: another kind of key, no key, a short id");
  ok((await setUp(D, PW, {}, a.k)).r.s === 400 && (await setUp(W, "deanna-pass-1", {}, { ...a.k })).r.s === 400 && (await all("SELECT who FROM passkeys")).length === 1, "a key is one person's: it can't be added twice or moved to the other");
  { const jar: Jar = {}, s = await send("/account/face/start", { now: PW }, jar, { me: D }); ok((await send("/account/face/add", made(newKey(), s.j.challenge), { ...jar }, { me: W })).s === 400, "a try Daston began can't be finished by Deanna"); ok((await send("/account/face/add", made(newKey(), s.j.challenge), { ...jar }, { me: D })).s === 400, "and is used up by trying"); }

  // ---- signing in ----
  const good = await signIn(a.k); ok(good.s === 200 && (await who(good.jar)) === "daston" && !good.jar["__Host-face"], "Face ID signs Daston in", good.j); ok(good.out.headers.getSetCookie().some((c) => /^__Host-lion=[\w-]{43}; Max-Age=\d+; Path=\/; HttpOnly; Secure; SameSite=Lax$/.test(c)), "with the same cookie as a password");
  ok((await friendOf(new Request(S, { headers: { cookie: `__Host-friend=${good.jar["__Host-lion"]}` } }), env)) === null, "which is never a friend's");
  const lies: [string, Lie][] = [["another site", { origin: "https://evil.example" }], ["a subdomain", { origin: "https://x.dastonarman.com" }], ["no secure connection", { origin: "http://dastonarman.com" }], ["another name", { rp: "evil.example" }], ["only touched, nobody recognized", { flags: 0x19 }], ["nobody there", { flags: 0x1c }], ["synced though it can't be", { flags: 0x15 }], ["an old challenge", { challenge: b64(randomBytes(32)) }], ["a set-up's answer", { type: "webauthn.create" }], ["inside another page", { extra: { crossOrigin: true } }], ["under another page", { extra: { topOrigin: S } }]];
  for (const [what, l] of lies) { const r = await signIn(a.k, l); ok(r.s === 403 && !(await who(r.jar)), `refused: ${what}`); }
  const edits: [string, (d: any) => void][] = [["another key's signature", (d) => { d.sig = signed(newKey(), "x").sig; }], ["a changed byte", (d) => { const x = Buffer.from(d.auth, "base64url"); x[36] ^= 1; d.auth = b64(x); }], ["no signature", (d) => { delete d.sig; }], ["zeros for a signature", (d) => { d.sig = b64(Buffer.from("3006020100020100", "hex")); }], ["Deanna's name on Daston's key", (d) => { d.user = b64(sha("passkey:deanna")); }], ["lists", (d) => { d.id = [d.id]; }], ["something huge", (d) => { d.auth = "A".repeat(9000); }], ["nothing", (d) => { for (const k of Object.keys(d)) delete d[k]; }], ["SQL", (d) => { d.id = "' OR 1=1 --"; }], ["text that isn't text", (d) => { d.client = b64(Buffer.from([0xff, 0xfe])); }], ["null as its story", (d) => { d.client = b64("null"); }]];
  for (const [what, edit] of edits) { const r = await signIn(a.k, {}, { edit }); ok(r.s === 403 && !(await who(r.jar)), `refused: ${what}`, r.s); }
  const stranger = await signIn(newKey()); ok(stranger.s === 403 && stranger.j.gone === true && !(await who(stranger.jar)), "a key we never saw opens nothing, and the phone is told to forget it");
  { const jar: Jar = {}, s = await send("/login/face/start", {}, jar), d = signed(a.k, s.j.challenge), two = await Promise.all([0, 1, 2, 3].map(() => send("/login/face", d, { ...jar }))); ok(two.filter((r) => r.s === 200).length === 1, "one answer sent four times at once signs in once", two.map((r) => r.s)); ok((await send("/login/face", d, { ...jar })).s === 403, "and never again"); }
  { const jar: Jar = {}, s = await send("/login/face/start", {}, jar), d = signed(a.k, s.j.challenge); ok((await send("/login/face", d, {})).s === 403 && (await send("/login/face", d, { "__Host-face": "A".repeat(43) })).s === 403, "an answer from another browser than the one that asked is refused"); }
  { const jar: Jar = {}, s = await send("/login/face/start", {}, jar), d = signed(a.k, s.j.challenge); await env.DB.prepare("UPDATE passkey_starts SET at = at - 301").run(); ok((await send("/login/face", d, jar)).s === 403, "after 5 minutes it is too late"); }
  { const jar: Jar = {}, s = await send("/account/face/start", { now: PW }, jar, { me: D }); ok((await send("/login/face", signed(a.k, s.j.challenge), jar)).s === 403, "a try to add can't be used to sign in"); }
  ok((await send("/login/face", JSON.stringify({}), {}, { type: "text/plain" })).s === 403, "only our own page's kind of post is read");
  ok(!JSON.stringify(await all("SELECT id FROM passkey_starts")).includes(good.sent.id), "nothing useful is kept of a try");
  const w = await setUp(W, "deanna-pass-1"), dee = await signIn(w.k); ok((await who(dee.jar)) === "deanna", "Deanna's key signs Deanna in"); a.k.user = ""; ok((await who((await signIn(a.k)).jar)) === "daston", "a phone that doesn't say whose key it is still works: our row decides"); a.k.user = a.s.j.user;

  // ---- counters, addresses, floods ----
  a.k.count = 9; ok((await signIn(a.k)).s === 200 && !warned.length, "a counter that goes up is fine"); a.k.count = 3; ok((await signIn(a.k)).s === 200 && warned.some((x) => /backwards/.test(x)), "one that goes back is written down, and doesn't lock him out"); a.k.count = 0;
  ok(faceSite({}, new URL("https://nba-kb.x.workers.dev"))?.rp === undefined && faceSite({}, new URL("https://dastonarman.com.evil.example")) === null && faceSite({ TEST_COPY: "1" }, new URL("https://pr-1.x.workers.dev"))?.rp === "pr-1.x.workers.dev" && faceSite({}, new URL("https://www.dastonarman.com"))?.rp === "dastonarman.com", "only our own address, or a test copy's own");
  { const hit = await Promise.all(Array.from({ length: 50 }, () => send("/login/face/start", {}, {}, { ip: "198.51.100.4" }))); ok(hit.filter((r) => r.s === 200).length === 30 && hit.filter((r) => r.s === 429).length === 20, "30 tries from one network in 5 minutes, then a wait"); ok((await signIn(a.k, {}, { ip: "198.51.100.5" })).s === 200, "and nobody else has to wait"); }

  // ---- signature forms ----
  { let bad = 0; const p = newKey(); for (let i = 0; i < 400; i++) { const der = createSign("SHA256").update(String(i)).sign(p.priv), raw = rawSig(der); if (!raw || raw.length !== 64) bad++; } ok(!bad, "400 real signatures are read, short numbers and leading zeros included", bad); for (const h of ["", "30", "3006020100", "300602010002010000", "3007020200010201 01".replace(" ", ""), "3006028100020101", "3006020180020101", "3006030101020101"]) ok(rawSig(Buffer.from(h, "hex")) === null || h === "", `not a signature: ${h || "nothing"}`); ok(rawSig(new Uint8Array(0)) === null, "nor nothing"); }

  // ---- taking it away ----
  const [mine] = await facesOf(env, "daston"), [hers] = await facesOf(env, "deanna"); ok((await send("/account/face/remove", { ref: hers.ref }, {}, { me: D })).s === 404 && (await facesOf(env, "deanna")).length === 1, "Daston can't remove Deanna's"); ok((await send("/account/face/remove", { ref: mine.ref }, {}, { me: D })).s === 200 && (await signIn(a.k)).j.gone, "his own is gone at once, and opens nothing");
  const b = await setUp(), before = await signIn(b.k); ok((await who(before.jar)) === "daston", "set up again"); const half: Jar = {}, open = await send("/account/face/start", { now: PW }, half, { me: D });
  await new Promise((r) => setTimeout(r, 1100)); await setPassword(env, "daston", "daston-pass-2"); ok(!(await who(before.jar)) && !(await facesOf(env, "daston")).length && !(await who((await signIn(b.k)).jar)), "a new password ends his keys and his sign-ins"); ok((await send("/account/face/add", made(newKey(), open.j.challenge), half, { me: D })).s === 400, "and a key being added at that moment"); ok((await facesOf(env, "deanna")).length === 1, "Deanna's stays");
  for (let i = 0; i < 10; i++) await setUp(D, "daston-pass-2"); ok((await facesOf(env, "daston")).length === 10 && (await setUp(D, "daston-pass-2")).s.s === 400, "ten at most");

  // ---- what happens in between ----
  // `meanwhile` holds the first statement that matches, does something else, and then lets it go on
  const meanwhile = async <T>(re: RegExp, then: () => Promise<unknown>, go: () => Promise<T>): Promise<T> => {
    const { prepare, batch } = env.DB; let armed = true, inBatch = false; const now = async () => { if (armed) { armed = false; await then(); } }, back = () => { env.DB.prepare = prepare; env.DB.batch = batch; };
    env.DB.prepare = (q: string) => { const st = prepare.call(env.DB, q); if (!re.test(q) || !armed) return st; inBatch = true; const bind = st.bind.bind(st); st.bind = (...a: unknown[]) => { const b = bind(...a), run = b.run.bind(b); b.run = async () => { await now(); return run(); }; return b; }; return st; };
    env.DB.batch = async (l: unknown[]) => { if (inBatch && armed) { inBatch = false; await now(); } return batch.call(env.DB, l); };
    try { const r = await go(); if (armed) throw new Error("nothing was held"); return r; } finally { back(); }
  };
  let pw = "daston-pass-2"; const change = async () => { pw += "x"; await setPassword(env, "daston", pw); }; await change();
  { const jar: Jar = {}, s = await send("/account/face/start", { now: pw }, jar, { me: D }), r = await meanwhile(/^INSERT INTO passkeys/, change, () => send("/account/face/add", made(newKey(), s.j.challenge), jar, { me: D })); ok(r.s === 400 && !(await facesOf(env, "daston")).length, "a password changed while a key is being saved: the key isn't", r.j); }
  { const c = await setUp(D, pw), r = await meanwhile(/^INSERT INTO sessions/, change, () => signIn(c.k)); ok(r.s === 403 && !(await who(r.jar)) && !(await all("SELECT 1 FROM sessions WHERE who = 'daston'")).length, "a password changed halfway through a Face ID sign-in: no sign-in", r.s); }
  { const c = await setUp(D, pw), r = await meanwhile(/^INSERT INTO sessions/, async () => { for (const f of await facesOf(env, "daston")) await send("/account/face/remove", { ref: f.ref }, {}, { me: D }); }, () => signIn(c.k)); ok(r.s === 403 && !(await who(r.jar)), "nor when its key is removed halfway", r.s); }
  { const r = new Request(`${S}/login`, { headers: { "cf-connecting-ip": "10.9.9.9" } }), l = await checkLogin(env, r, "daston", pw), c = l.ok ? await meanwhile(/^INSERT INTO sessions/, change, () => startSession(r, env, "home", "daston", { hash: l.hash })) : []; ok(c === null, "nor halfway through one with the old password", l); }
  { const k = newKey(); k.id = Buffer.concat([k.id.subarray(0, 19), Buffer.from([0])]); await setUp(D, pw, {}, k); const jar: Jar = {}, s = await send("/account/face/start", { now: "deanna-pass-1" }, jar, { me: W }), d = made(k, s.j.challenge), odd = d.id.slice(0, -1) + "B"; ok(Buffer.from(odd, "base64url").equals(k.id) && odd !== d.id && (await send("/account/face/add", { ...d, id: odd }, jar, { me: W })).s === 400, "a key can't be filed twice by spelling its name another way"); }

  // ---- a flood from everywhere ----
  { await env.DB.prepare("DELETE FROM passkey_starts").run(); const hit = await Promise.all(Array.from({ length: 700 }, (_, i) => send("/login/face/start", {}, {}, { ip: `172.16.${i >> 8}.${i & 255}` }))); ok(hit.filter((r) => r.s === 200).length === 300 && (await all("SELECT COUNT(*) n FROM passkey_starts"))[0].n === 300, "300 tries in all from places that never signed in, however many there are");
    const r = new Request(`${S}/login`, { headers: { "cf-connecting-ip": "192.0.2.7" } }); await checkLogin(env, r, "daston", pw); ok((await send("/login/face/start", {}, {}, { ip: "192.0.2.7" })).s === 200, "a place one of the two signed in from before still gets one"); ok((await setUp(D, pw)).r.s === 200, "and setting it up still works");
    ok(!/SCAN passkey_starts/.test(JSON.stringify(await all("EXPLAIN QUERY PLAN DELETE FROM passkey_starts WHERE at < 5"))), "clearing old tries never reads the whole table"); await env.DB.prepare("DELETE FROM passkey_starts").run(); }
  { const jar: Jar = {}, big = "x".repeat(30_000); await send("/login/face/start", {}, jar); ok((await send("/login/face", { id: big }, jar)).s === 403 && (await send("/account/face/start", { now: { toString: 1 } }, {}, { me: D })).s === 403, "a huge or odd body is refused, not an error"); }
  { for (let i = 0; i < 25; i++) await startSession(new Request(S), env, "friend", "v:f:many"); ok((await all("SELECT COUNT(*) n FROM sessions WHERE who = 'v:f:many'"))[0].n === 20, "a friend's newest 20 sign-ins are kept"); }

  // ---- the pages ----
  { const ask = async (path: string, me = D) => { const r = new Request(S + path, { headers: { "user-agent": "iPhone" } }); return accountRoutes(r, env, new URL(r.url), me); }, h = await (await ask("/account/face"))!.text(); ok(h.includes("<h1>Face ID</h1>") && (h.match(/data-drop="/g) ?? []).length === (await facesOf(env, "daston")).length && !h.includes(b64(b.k.id)), "his page lists his devices and shows no key"); ok((await (await ask("/account"))!.text()).includes('href="/account/face"'), "with a row on Account"); }
  ok(!/innerHTML|eval\(/.test(FACE_JS), "the script writes no HTML");
  console.log(`passkey: ${n - fails}/${n} ok`); process.exit(fails ? 1 : 0);
}
void main();
