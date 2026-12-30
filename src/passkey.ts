/**
 * Face ID sign-in (a passkey) for Daston and Deanna, with the password kept as a backup (his "Yes all", Dec 29 2026). Never for friends: they sign in with Google.
 *
 * The phone makes a key pair and keeps the secret half behind Face ID. We keep the other half, which can only check a signature: a copy of the database signs nobody in, there is nothing to guess, and the phone signs only for this site, so a look-alike page gets nothing.
 *
 * - Every try begins with a challenge from here (`passkey_starts`): random, for one use, one purpose (signing in or adding) and one browser (a cookie), good for 5 minutes, and used up before anything else is looked at.
 * - What comes back is checked in full: purpose, challenge, exact origin, not from inside another page, this site's name, that a person was there AND was recognized (Face ID, Touch ID or the device's code), then the signature.
 * - Adding a key asks for the password in use, like changing it does: an unlocked phone isn't enough. The watchdog mails about each new key (`doorAlerts` in src/kbwatch.ts).
 * - A new password removes that person's keys (`setPassword` in src/auth.ts). That is the cure for a key someone else added.
 * - Which person a key belongs to comes from our own row, never from what the browser says.
 * - The signature counter is only logged when it goes backwards: keys synced between a person's own devices don't count reliably.
 */
import { checkLogin, deviceOf, endPasskeys, network, passkeyTables, randomToken, sha256Hex, startSession, TOO_MANY, userById, USERS, type UserId } from "./auth";
import type { Env } from "./ingest";
import { WIDE_CSS } from "./signin";

const SITE = "dastonarman.com", COOKIE = "__Host-face", START_S = 300, PER_NET = 30, IN_ALL = 300, MOST = 10;
const now = () => Math.floor(Date.now() / 1000);
const cookie = (value: string, age: number) => `${COOKIE}=${value}; Max-Age=${age}; Path=/; HttpOnly; Secure; SameSite=Strict`;
const reply = (body: object, status = 200, cookies: string[] = []) => { const r = Response.json(body, { status, headers: { "cache-control": "no-store" } }); for (const c of cookies) r.headers.append("set-cookie", c); return r; };
const B64 = /^[\w-]+$/;
/** Base64url to bytes, or null when it isn't that. */
const bytes = (s: unknown, most = 4096): Uint8Array<ArrayBuffer> | null => { if (typeof s !== "string" || !B64.test(s) || s.length > most) return null; try { return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)); } catch { return null; } };
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0;
const sha = async (b: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.digest("SHA-256", b));

/** The one origin a key may be used from here, and the name it is tied to. Null = this address can't have Face ID. */
export function faceSite(env: Pick<Env, "TEST_COPY">, url: URL): { origin: string; rp: string } | null {
  if (url.hostname === SITE || url.hostname === `www.${SITE}`) return { origin: `https://${url.hostname}`, rp: SITE };
  return env.TEST_COPY === "1" ? { origin: url.origin, rp: url.hostname } : null;
}
/** The name a phone files the key under: always the same for one person, and it says nothing about who. */
const handleOf = async (who: string) => (await sha256Hex(`passkey:${who}`)).slice(0, 43);

// ---- one try, from start to finish ----
// At most 30 starts in 5 minutes from one network, and 300 from everyone who has never signed in here from theirs: a flood can neither fill the table nor keep the two of us out.
type Kind = "in" | "add";
async function begin(req: Request, env: Env, kind: Kind, who: string | null): Promise<{ challenge: string; cookie: string } | null> {
  await passkeyTables(env); const id = randomToken(), challenge = randomToken(), t = now(), net = await network(req, env.SESSION_SECRET);
  const r = await env.DB.prepare(`INSERT INTO passkey_starts (id, challenge, kind, who, net, at) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM passkey_starts WHERE net = ?5 AND at > ?6 - ${START_S}) < ${PER_NET}
      AND (?3 = 'add' OR (SELECT COUNT(*) FROM passkey_starts WHERE at > ?6 - ${START_S}) < ${IN_ALL} OR EXISTS (SELECT 1 FROM auth_tries WHERE who IN (${USERS.map((u) => `'${u.id}'`).join()}) AND net = ?5 AND ok = 1))`)
    .bind(await sha256Hex(id), challenge, kind, who, net, t).run();
  if (!r.meta.changes) return null;
  await env.DB.prepare("DELETE FROM passkey_starts WHERE at < ?").bind(t - 3600).run();
  return { challenge, cookie: cookie(id, START_S) };
}
/** The try this browser began, used up by asking: the same answer never counts twice, not even two at once. */
async function finish(req: Request, env: Env, kind: Kind): Promise<{ id: string; challenge: string; who: string | null } | null> {
  const id = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${COOKIE}=([\\w-]{43})(?:;|$)`))?.[1]; if (!id) return null;
  await passkeyTables(env);
  return env.DB.prepare("UPDATE passkey_starts SET used = 1 WHERE id = ? AND kind = ? AND used = 0 AND at > ? RETURNING id, challenge, who").bind(await sha256Hex(id), kind, now() - START_S).first<{ id: string; challenge: string; who: string | null }>();
}

/** What the browser and the device say happened, checked. Returns the signed bytes and the counter, or null. */
async function readAnswer(site: { origin: string; rp: string }, type: "webauthn.get" | "webauthn.create", challenge: string, client: Uint8Array<ArrayBuffer> | null, auth: Uint8Array<ArrayBuffer> | null): Promise<{ signed: Uint8Array<ArrayBuffer>; count: number } | null> {
  if (!client || !auth || auth.length < 37) return null;
  let c: { type?: unknown; challenge?: unknown; origin?: unknown; crossOrigin?: unknown; topOrigin?: unknown }; try { c = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(client)); } catch { return null; }
  if (!c || c.type !== type || c.challenge !== challenge || c.origin !== site.origin || c.crossOrigin === true || c.topOrigin !== undefined) return null;
  if (!same(auth.subarray(0, 32), await sha(new TextEncoder().encode(site.rp)))) return null;
  const flags = auth[32], present = flags & 1, recognized = flags & 4, canSync = flags & 8, synced = flags & 16;
  if (!present || !recognized || (synced && !canSync)) return null;
  const signed = new Uint8Array(auth.length + 32); signed.set(auth); signed.set(await sha(client), auth.length);
  return { signed, count: new DataView(auth.buffer, auth.byteOffset).getUint32(33) };
}
/** Devices write an ECDSA signature as DER; WebCrypto wants r and s, 32 bytes each. Null = not a P-256 signature written the one right way. */
export function rawSig(der: Uint8Array): Uint8Array<ArrayBuffer> | null {
  const out = new Uint8Array(64); if (der.length < 8 || der.length > 72 || der[0] !== 0x30 || der[1] !== der.length - 2) return null;
  let at = 2;
  for (const end of [32, 64]) {
    if (der[at] !== 2) return null; const len = der[at + 1]; let n = der.subarray(at + 2, at + 2 + len);
    if (!len || n.length !== len || n[0] & 0x80 || (len > 1 && n[0] === 0 && !(n[1] & 0x80))) return null;
    if (n[0] === 0) n = n.subarray(1); if (n.length > 32) return null; out.set(n, end - n.length); at += 2 + len;
  }
  return at === der.length ? out : null;
}
const keyOf = (spki: Uint8Array<ArrayBuffer>) => crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);

// ---- keys ----
export interface Passkey { ref: string; device: string | null; made: number; used: number | null }
/** One person's keys, newest first. `ref` names one to `dropFace`. */
export async function facesOf(env: Env, who: string): Promise<Passkey[]> {
  await passkeyTables(env);
  return (await env.DB.prepare("SELECT ref, device, made_at made, used_at used FROM passkeys WHERE who = ? ORDER BY made_at DESC, ref").bind(who).all<Passkey>()).results;
}
/** Whether anyone has set Face ID up: until then the sign-in page doesn't offer it. A page must open whatever happens here. */
export const faceOffered = async (env: Env, url: URL) => !!faceSite(env, url) && passkeyTables(env).then(() => env.DB.prepare("SELECT 1 x FROM passkeys LIMIT 1").first()).then((r) => !!r, (e) => { console.warn("face sign-in, not offered:", e); return false; });
export async function dropFace(env: Env, who: string, ref: string): Promise<boolean> {
  await passkeyTables(env); return /^[\w-]{16}$/.test(ref) && (await env.DB.prepare("DELETE FROM passkeys WHERE who = ? AND ref = ?").bind(who, ref).run()).meta.changes > 0;
}
export { endPasskeys };

const NOT_IT = "That didn’t work. Use your password.", AGAIN = "That took too long. Try again.", BUSY = "Too many tries. Wait 5 minutes.";
const text = (x: unknown) => (typeof x === "string" ? x : "");
/** What our own page sent, never more than 20 KB of it, whatever the sender says about its size. */
async function bodyOf(req: Request): Promise<Record<string, unknown>> {
  if (!req.body || !(req.headers.get("content-type") ?? "").includes("application/json")) return {};
  let all = "", n = 0; const to = new TextDecoder(), from = req.body.getReader();
  for (;;) { const { done, value } = await from.read(); if (done) break; if ((n += value.length) > 20_000) { await from.cancel(); return {}; } all += to.decode(value, { stream: true }); }
  try { const d = JSON.parse(all + to.decode()); return d && typeof d === "object" ? d : {}; } catch { return {}; }
}

/** Signing in, for someone who isn't: /login/face/start, then /login/face. One answer for every kind of failure, so it says nothing about which keys exist. Null = not one of these. */
export async function faceLogin(req: Request, env: Env, url: URL): Promise<Response | null> {
  if (req.method !== "POST" || !/^\/login\/face(\/start)?$/.test(url.pathname)) return null;
  const site = faceSite(env, url); if (!site) return reply({ error: NOT_IT }, 404);
  if (url.pathname.endsWith("/start")) { const s = await begin(req, env, "in", null); return s ? reply({ challenge: s.challenge, rpId: site.rp }, 200, [s.cookie]) : reply({ error: BUSY }, 429); }
  const d = await bodyOf(req), s = await finish(req, env, "in"), clear = cookie("", 0), no = (error = NOT_IT) => reply({ error }, 403, [clear]);
  if (!s) return no(AGAIN);
  const id = typeof d.id === "string" && B64.test(d.id) && d.id.length <= 1400 ? d.id : null, sig = bytes(d.sig), der = sig && rawSig(sig), a = await readAnswer(site, "webauthn.get", s.challenge, bytes(d.client), bytes(d.auth));
  const k = id && (await env.DB.prepare("SELECT id, who, spki, count FROM passkeys WHERE id = ?").bind(id).first<{ id: string; who: string; spki: string; count: number }>());
  if (!k) return reply({ error: "This one isn’t set up any more. Use your password.", gone: true }, 403, [clear]); // the id is the caller's own, 16 random bytes or more: nothing to learn by asking
  if (!a || !der || !userById(k.who) || (d.user && d.user !== (await handleOf(k.who)))) return no();
  if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, await keyOf(bytes(k.spki)!), der, a.signed))) return no();
  if (k.count && a.count <= k.count) console.warn("face sign-in: a key's counter went backwards, which a copied key would do");
  await env.DB.prepare("UPDATE passkeys SET used_at = ?1, count = MAX(count, ?2) WHERE id = ?3").bind(now(), a.count, k.id).run();
  const cookies = await startSession(req, env, "home", k.who, { key: k.id }); if (!cookies) return no(); // removed while we looked
  await env.DB.prepare("INSERT INTO auth_tries (at, who, net, ok) VALUES (?,?,?,1)").bind(now(), k.who, await network(req, env.SESSION_SECRET)).run(); // a known network, as after a password (startTry)
  return reply({ ok: true }, 200, [clear, ...cookies]);
}

/** Adding and removing, for the person signed in: /account/face/start (asks for the password), /account/face/add, /account/face/remove. Null = not one of these. */
export async function faceAccount(req: Request, env: Env, url: URL, me: { id: string; name: string }): Promise<Response | null> {
  const act = url.pathname.match(/^\/account\/face\/(start|add|remove)$/)?.[1]; if (!act || req.method !== "POST") return null;
  const site = faceSite(env, url), d = await bodyOf(req); if (!site || !userById(me.id)) return reply({ error: NOT_IT }, 404);
  if (act === "remove") return (await dropFace(env, me.id, text(d.ref))) ? reply({ ok: true }) : reply({ error: "It was gone already." }, 404);
  if (act === "start") {
    const pw = await checkLogin(env, req, me.id, text(d.now)); if (!pw.ok) return reply({ error: pw.reason === TOO_MANY ? TOO_MANY : "That’s not your password." }, 403);
    const have = (await env.DB.prepare("SELECT id FROM passkeys WHERE who = ?").bind(me.id).all<{ id: string }>().catch(async () => { await passkeyTables(env); return { results: [] as { id: string }[] }; })).results;
    if (have.length >= MOST) return reply({ error: "That’s the most there can be. Remove one first." }, 400);
    const s = await begin(req, env, "add", me.id); if (!s) return reply({ error: BUSY }, 429);
    return reply({ challenge: s.challenge, rpId: site.rp, user: await handleOf(me.id), name: me.name, have: have.map((x) => x.id) }, 200, [s.cookie]);
  }
  const s = await finish(req, env, "add"), clear = cookie("", 0), no = (error: string) => reply({ error }, 400, [clear]);
  if (!s) return no(AGAIN); if (s.who !== me.id) return no("Someone else is signed in now. Try again.");
  const auth = bytes(d.auth), id = bytes(d.id, 1400), spki = bytes(d.key, 400), a = await readAnswer(site, "webauthn.create", s.challenge, bytes(d.client), auth);
  // the device says which key it made; it has to be the one the browser hands over, and one we can check signatures with
  if (!a || !auth || !id || id.length < 16 || d.id !== b64(id) || !spki || !(auth[32] & 64) || auth.length < 55 + id.length || new DataView(auth.buffer).getUint16(53) !== id.length || !same(auth.subarray(55, 55 + id.length), id) || !(await keyOf(spki).catch(() => null))) return no("That didn’t work. Try again.");
  const r = await env.DB.prepare(`INSERT INTO passkeys (id, ref, who, spki, count, device, made_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE (SELECT COUNT(*) FROM passkeys WHERE who = ?3) < ${MOST} AND EXISTS (SELECT 1 FROM passkey_starts WHERE id = ?8) ON CONFLICT (id) DO NOTHING`)
    .bind(d.id, randomToken(12), me.id satisfies string as UserId, d.key, a.count, deviceOf(req), now(), s.id).run(); // the start is gone when the password was changed meanwhile (`endPasskeys`): then nothing may be added
  return r.meta.changes ? reply({ ok: true }, 200, [clear]) : no("This one is set up already.");
}

// ---- the browser's half ----
/** What this device calls it. */
export const faceName = (req: Request) => { const d = deviceOf(req); return d === "iPhone" || d === "iPad" ? "Face ID" : d === "Mac" ? "Touch ID" : "a passkey"; };
/**
 * `face.in()` signs in and `face.add(password)` sets it up. Both give "" when it worked, null when the person changed their mind, or the words to show. `face.can` is false in a browser that can't.
 * The device forgets a key we no longer have where the browser knows how (`signalUnknownCredential`), so it stops offering one that can't work.
 */
export const FACE_JS = `const face=(()=>{const P=window.PublicKeyCredential,C=navigator.credentials,off=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0)),to=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");
const post=async(u,d)=>{const r=await fetch(u,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(d)}),j=await r.json().catch(()=>({}));if(!r.ok&&!j.error)j.error="Something went wrong. Try again.";return j};
const kept=()=>{try{localStorage.setItem("nbaFace","1")}catch(e){}}; // from now on Sign in on this device leads to it (src/signin.ts)
const forget=(rpId,id)=>P.signalUnknownCredential?.({rpId,credentialId:id})?.catch?.(()=>{}),SIGNAL="Couldn’t reach the site. Check your signal.";
const run=async f=>{try{return await f()}catch(e){return e instanceof TypeError?SIGNAL:e.name==="NotAllowedError"||e.name==="AbortError"?null:e.name==="InvalidStateError"?"This one is set up already.":"That didn’t work. Try again."}};
return{can:!!(P&&C&&P.prototype&&"AuthenticatorAttestationResponse"in window&&AuthenticatorAttestationResponse.prototype.getPublicKey),
in:()=>run(async()=>{const s=await post("/login/face/start",{});if(s.error)return s.error;const c=await C.get({publicKey:{challenge:off(s.challenge),rpId:s.rpId,userVerification:"required",timeout:12e4}}),r=c.response;
const j=await post("/login/face",{id:c.id,client:to(r.clientDataJSON),auth:to(r.authenticatorData),sig:to(r.signature),user:r.userHandle?new TextDecoder().decode(r.userHandle):""});if(j.gone)forget(s.rpId,c.id);if(!j.error)kept();return j.error||""}),
add:now=>run(async()=>{const s=await post("/account/face/start",{now});if(s.error)return s.error;const c=await C.create({publicKey:{challenge:off(s.challenge),rp:{id:s.rpId,name:"Lion’s NBA"},user:{id:new TextEncoder().encode(s.user),name:s.name,displayName:s.name},pubKeyCredParams:[{type:"public-key",alg:-7}],authenticatorSelection:{residentKey:"required",requireResidentKey:true,userVerification:"required"},attestation:"none",timeout:12e4,excludeCredentials:s.have.map(id=>({type:"public-key",id:off(id)}))}}),r=c.response;
const j=await post("/account/face/add",{id:c.id,client:to(r.clientDataJSON),auth:to(r.getAuthenticatorData()),key:to(r.getPublicKey())});if(j.error)forget(s.rpId,c.id);else kept();return j.error||""}),
drop:ref=>run(async()=>(await post("/account/face/remove",{ref})).error||"")}})();`;

export interface Face { html: string; script: string; css: string }
/**
 * What a sign-in page shows first to those who set it up: the button, a line that always has its space, and a small link to the password, a step of its own so that "back" returns. The password form comes right after it on both pages and waits behind that link;
 * in a browser that can't, without a script, or after a wrong password, the form is what shows.
 */
export const faceBox = (name: string): Face => ({ css: WIDE_CSS, html: `<div class="fc" hidden><button type="button" class="wd" id="fc">Sign in with ${name}</button><p class="fine" id="fcs" role="status"></p><a class="lk" id="fcp" href="#password">Use a password</a></div>`,
  script: `${FACE_JS}{const b=document.getElementById("fc"),s=document.getElementById("fcs");const box=b.parentNode,f=box.nextElementSibling,first=face.can&&!document.querySelector("main [role=alert]"),turn=()=>{const pw=!first||location.hash==="#password";box.hidden=pw;f.hidden=!pw;if(first&&pw)f.elements.pw.focus()};turn();window.addEventListener("hashchange",turn);b.addEventListener("click",async()=>{b.disabled=true;s.textContent="";s.classList.remove("bad");const t=await face.in();if(t===""){location.replace("/");return}s.textContent=t||"";s.classList.toggle("bad",!!t);b.disabled=false})}` });
/** Null until someone has set it up: then only the password shows. */
export const faceButton = async (req: Request, env: Env, url: URL): Promise<Face | null> => ((await faceOffered(env, url)) ? faceBox(faceName(req)) : null);
