/**
 * Face ID (a passkey) for Daston and Deanna: signing in, and proving it's them before one thing that matters. Never for friends: they sign in with Google.
 *
 * The phone makes a key pair and keeps the secret half behind Face ID. We keep the other half, which can only check a signature: a copy of the database signs nobody in, there is nothing to guess, and the phone signs only for this site, so a look-alike page gets nothing.
 *
 * - Every try begins with a challenge from here (`face_starts`): random, for one use, one purpose (signing in, adding, or a check for one named thing) and one browser (a cookie), good for 5 minutes, and used up before anything else is looked at.
 * - What comes back is checked in full: purpose, challenge, exact origin, not from inside another page, this site's name, that a person was there AND was recognized (Face ID, Touch ID or the device's code), then the signature.
 * - A check (`faceCheck`) is worth nothing for signing in or for anything but what it was started for: linking a Google account, or allowing one app with one address.
 * - Adding a key asks for proof: a sign-in through Google in this browser in the last 10 minutes (once), Face ID, or the password in use. An unlocked phone isn't enough. The watchdog mails about each new key (`doorAlerts` in src/kbwatch.ts).
 * - Signing out everywhere and a new password remove that person's keys (`endEverything` in src/auth.ts). That is the cure for a key someone else added.
 * - Which person a key belongs to comes from our own row, never from what the browser says.
 * - The signature counter is only logged when it goes backwards: keys synced between a person's own devices don't count reliably.
 */
import { checkLogin, deviceOf, endPasskeys, HALFWAY, knownHere, network, offerOf, passkeyTables, randomToken, sha256Hex, startSession, still, TOO_MANY, userById, USERS, type Proof, type UserId } from "./auth";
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
type Kind = "in" | "add" | "check";
/** `about`: for a check, the one thing it is for; for a key added after Google, the sign-in that may add it. `proof` is checked again in the statement that writes the start down. */
async function begin(req: Request, env: Env, kind: Kind, who: string | null, about = "", proof?: Proof): Promise<{ challenge: string; cookie: string } | null> {
  await passkeyTables(env); const id = randomToken(), challenge = randomToken(), t = now(), net = await network(req, env.SESSION_SECRET);
  const so = still(proof, "?4", 8), r = await env.DB.prepare(`INSERT INTO face_starts (id, challenge, kind, who, net, at, about) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE ${so.sql} AND (SELECT COUNT(*) FROM face_starts WHERE net = ?5 AND at > ?6 - ${START_S}) < ${PER_NET}
      AND (?4 IS NOT NULL OR (SELECT COUNT(*) FROM face_starts WHERE at > ?6 - ${START_S}) < ${IN_ALL} OR EXISTS (SELECT 1 FROM auth_tries WHERE who IN (${USERS.map((u) => `'${u.id}'`).join()}) AND net = ?5 AND ok = 1))`)
    .bind(await sha256Hex(id), challenge, kind, who, net, t, about, ...so.args).run();
  if (!r.meta.changes) return null;
  await env.DB.prepare("DELETE FROM face_starts WHERE at < ?").bind(t - 3600).run();
  return { challenge, cookie: cookie(id, START_S) };
}
/** The try this browser began, used up by asking: the same answer never counts twice, not even two at once. */
interface Start { id: string; challenge: string; who: string | null; about: string }
async function finish(req: Request, env: Env, kind: Kind): Promise<Start | null> {
  const id = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${COOKIE}=([\\w-]{43})(?:;|$)`))?.[1]; if (!id) return null;
  await passkeyTables(env);
  return env.DB.prepare("UPDATE face_starts SET used = 1 WHERE id = ? AND kind = ? AND used = 0 AND at > ? RETURNING id, challenge, who, about").bind(await sha256Hex(id), kind, now() - START_S).first<Start>();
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
  await passkeyTables(env); if (!/^[\w-]{16}$/.test(ref)) return false;
  const [gone] = await env.DB.batch([env.DB.prepare("DELETE FROM passkeys WHERE who = ? AND ref = ?").bind(who, ref), ...HALFWAY.map((q) => env.DB.prepare(q).bind(who))]); // and what that key had begun
  return gone.meta.changes > 0;
}
export { endPasskeys };

const NOT_IT = "That didn’t work. Sign in another way.", AGAIN = "That took too long. Try again.", BUSY = "Too many tries. Wait 5 minutes.";
const text = (x: unknown) => (typeof x === "string" ? x : "");
/** What our own page sent, never more than 20 KB of it, whatever the sender says about its size. */
export async function bodyOf(req: Request): Promise<Record<string, unknown>> {
  if (!req.body || !(req.headers.get("content-type") ?? "").includes("application/json")) return {};
  let all = "", n = 0; const to = new TextDecoder(), from = req.body.getReader();
  for (;;) { const { done, value } = await from.read(); if (done) break; if ((n += value.length) > 20_000) { await from.cancel(); return {}; } all += to.decode(value, { stream: true }); }
  try { const d = JSON.parse(all + to.decode()); return d && typeof d === "object" ? d : {}; } catch { return {}; }
}

/** Whose key signed the answer to this start, checked in full. "gone" = we don't have that key: the id is the caller's own, 16 random bytes or more, so there is nothing to learn by asking. */
async function signedBy(env: Env, site: { origin: string; rp: string }, s: Start, d: Record<string, unknown>): Promise<{ id: string; who: UserId } | { no: "gone" | "wrong" }> {
  const id = typeof d.id === "string" && B64.test(d.id) && d.id.length <= 1400 ? d.id : null, sig = bytes(d.sig), der = sig && rawSig(sig), a = await readAnswer(site, "webauthn.get", s.challenge, bytes(d.client), bytes(d.auth));
  const k = id && (await env.DB.prepare("SELECT id, who, spki, count FROM passkeys WHERE id = ?").bind(id).first<{ id: string; who: string; spki: string; count: number }>()); if (!k) return { no: "gone" };
  const u = userById(k.who); if (!a || !der || !u || (d.user && d.user !== (await handleOf(k.who)))) return { no: "wrong" };
  if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, await keyOf(bytes(k.spki)!), der, a.signed))) return { no: "wrong" };
  if (k.count && a.count <= k.count) console.warn("face sign-in: a key's counter went backwards, which a copied key would do");
  await env.DB.prepare("UPDATE passkeys SET used_at = ?1, count = MAX(count, ?2) WHERE id = ?3").bind(now(), a.count, k.id).run();
  return { id: k.id, who: u.id };
}

// ---- a check for one thing ----
/** Begins a check that it's `who` (null = whichever of the two of them it turns out to be) for one thing, `about`. The answer the page sends back goes to `faceCheck` with the same words. */
export async function faceAsk(req: Request, env: Env, url: URL, who: string | null, about: string): Promise<Response> {
  const site = faceSite(env, url); if (!site) return reply({ error: "That didn’t work. Try again." }, 404);
  await passkeyTables(env); const have = who ? (await env.DB.prepare("SELECT id FROM passkeys WHERE who = ?").bind(who).all<{ id: string }>()).results.map((x) => x.id) : undefined;
  if (have && !have.length) return reply({ error: "Set up Face ID first." }, 400);
  const s = await begin(req, env, "check", who, about); return s ? reply({ challenge: s.challenge, rpId: site.rp, allow: have }, 200, [s.cookie]) : reply({ error: BUSY }, 429);
}
/** The person and key behind that answer, or null. Used up by asking. What rests on it still has to check the key in its own statement (`still`). */
export async function faceCheck(req: Request, env: Env, url: URL, answer: unknown, who: string | null, about: string): Promise<{ who: UserId; proof: { key: string } } | null> {
  const site = faceSite(env, url), s = await finish(req, env, "check"); if (!site || !s || !answer || typeof answer !== "object" || s.about !== about || s.who !== who) return null;
  const k = await signedBy(env, site, s, answer as Record<string, unknown>); return "no" in k || (who && k.who !== who) ? null : { who: k.who, proof: { key: k.id } };
}

/** Signing in, for someone who isn't: /login/face/start, then /login/face. One answer for every kind of failure, so it says nothing about which keys exist. Null = not one of these. */
export async function faceLogin(req: Request, env: Env, url: URL): Promise<Response | null> {
  if (req.method !== "POST" || !/^\/login\/face(\/start)?$/.test(url.pathname)) return null;
  const site = faceSite(env, url); if (!site) return reply({ error: NOT_IT }, 404);
  if (url.pathname.endsWith("/start")) { const s = await begin(req, env, "in", null); return s ? reply({ challenge: s.challenge, rpId: site.rp }, 200, [s.cookie]) : reply({ error: BUSY }, 429); }
  const d = await bodyOf(req), s = await finish(req, env, "in"), clear = cookie("", 0), no = (error = NOT_IT) => reply({ error }, 403, [clear]);
  if (!s) return no(AGAIN);
  const k = await signedBy(env, site, s, d); if ("no" in k) return k.no === "gone" ? reply({ error: "This one isn’t set up any more. Sign in another way.", gone: true }, 403, [clear]) : no();
  const cookies = await startSession(req, env, "home", k.who, { key: k.id }); if (!cookies) return no(); // removed while we looked
  await knownHere(req, env, k.who);
  return reply({ ok: true }, 200, [clear, ...cookies]);
}

/** Proof from the person signed in, for one thing: Face ID (`d.face`, from a check started for it), or the password in use (`d.now`). */
export async function proven(req: Request, env: Env, url: URL, who: string, d: Record<string, unknown>, about: string): Promise<{ proof: Proof } | { error: string }> {
  if (d.face) return (await faceCheck(req, env, url, d.face, who, about)) ?? { error: "That didn’t work. Try again." };
  const pw = await checkLogin(env, req, who, text(d.now)); return pw.ok ? { proof: { hash: pw.hash } } : { error: pw.reason === TOO_MANY ? TOO_MANY : "That’s not your password." };
}

/** Adding and removing, for the person signed in: /account/face/start (asks for proof), /account/face/add, /account/face/remove. Null = not one of these. */
export async function faceAccount(req: Request, env: Env, url: URL, me: { id: string; name: string }): Promise<Response | null> {
  const act = url.pathname.match(/^\/account\/face\/(start|add|remove)$/)?.[1]; if (!act || req.method !== "POST") return null;
  const site = faceSite(env, url), d = await bodyOf(req); if (!site || !userById(me.id)) return reply({ error: NOT_IT }, 404);
  if (act === "remove") return (await dropFace(env, me.id, text(d.ref))) ? reply({ ok: true }) : reply({ error: "It was gone already." }, 404);
  if (act === "start") {
    const offer = d.face || d.now ? null : await offerOf(req, env, me.id); let proof: Proof | undefined;
    if (!offer) { const p = await proven(req, env, url, me.id, d, "add"); if ("error" in p) return reply(p, 403); proof = p.proof; }
    const have = (await env.DB.prepare("SELECT id FROM passkeys WHERE who = ?").bind(me.id).all<{ id: string }>().catch(async () => { await passkeyTables(env); return { results: [] as { id: string }[] }; })).results;
    if (have.length >= MOST) return reply({ error: "That’s the most there can be. Remove one first." }, 400);
    const s = await begin(req, env, "add", me.id, offer ?? "", proof); if (!s) return reply({ error: BUSY }, 429);
    return reply({ challenge: s.challenge, rpId: site.rp, user: await handleOf(me.id), name: me.name, have: have.map((x) => x.id) }, 200, [s.cookie]);
  }
  const s = await finish(req, env, "add"), clear = cookie("", 0), no = (error: string) => reply({ error }, 400, [clear]);
  if (!s) return no(AGAIN); if (s.who !== me.id) return no("Someone else is signed in now. Try again.");
  const auth = bytes(d.auth), id = bytes(d.id, 1400), spki = bytes(d.key, 400), a = await readAnswer(site, "webauthn.create", s.challenge, bytes(d.client), auth);
  // the device says which key it made; it has to be the one the browser hands over, and one we can check signatures with
  if (!a || !auth || !id || id.length < 16 || d.id !== b64(id) || !spki || !(auth[32] & 64) || auth.length < 55 + id.length || new DataView(auth.buffer).getUint16(53) !== id.length || !same(auth.subarray(55, 55 + id.length), id) || !(await keyOf(spki).catch(() => null))) return no("That didn’t work. Try again.");
  const live = "EXISTS (SELECT 1 FROM face_starts WHERE id = ?8)", offered = s.about ? " AND EXISTS (SELECT 1 FROM face_offers o JOIN sessions x ON x.id = o.id WHERE o.id = ?9 AND o.until > ?7)" : "";
  const [r] = await env.DB.batch([env.DB.prepare(`INSERT INTO passkeys (id, ref, who, spki, count, device, made_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE (SELECT COUNT(*) FROM passkeys WHERE who = ?3) < ${MOST} AND ${live}${offered} ON CONFLICT (id) DO NOTHING`)
    .bind(d.id, randomToken(12), me.id satisfies string as UserId, d.key, a.count, deviceOf(req), now(), s.id, ...(s.about ? [s.about] : [])), // the start is gone when the person was signed out everywhere meanwhile (`endPasskeys`): then nothing may be added
    env.DB.prepare("DELETE FROM link_starts WHERE who = ?1 AND EXISTS (SELECT 1 FROM passkeys WHERE who = ?1)").bind(me.id), // from the first key on, a password can't finish linking a Google account
    ...(s.about ? [env.DB.prepare("DELETE FROM face_offers WHERE id = ?").bind(s.about)] : [])]); // one key for one trip to Google
  return r.meta.changes ? reply({ ok: true }, 200, [clear]) : no("This one is set up already.");
}

// ---- the browser's half ----
/** What this device calls it. */
export const faceName = (req: Request) => { const d = deviceOf(req); return d === "iPhone" || d === "iPad" ? "Face ID" : d === "Mac" ? "Touch ID" : "a passkey"; };
/**
 * `face.in()` signs in, `face.add(how)` sets it up, `face.google(how)` goes to Google to link that account. Each gives "" when it worked, null when the person changed their mind, or the words to show. `face.can` is false in a browser that can't.
 * `how` is the password, or what `face.prove(about)` gave: "add" for a key, "link" for Google. Nothing at all works for `add` right after signing in with Google (`offerOf`). `prove` gives an object, null, or the words to show.
 * The device forgets a key we no longer have where the browser knows how (`signalUnknownCredential`), so it stops offering one that can't work.
 */
export const FACE_JS = `const face=(()=>{const P=window.PublicKeyCredential,C=navigator.credentials,off=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0)),to=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");
const post=async(u,d)=>{const r=await fetch(u,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(d)}),j=await r.json().catch(()=>({}));if(!r.ok&&!j.error)j.error="Something went wrong. Try again.";return j};
const kept=()=>{try{localStorage.setItem("nbaFace","1")}catch(e){}}; // from now on Sign in on this device leads to it (src/signin.ts)
const forget=(rpId,id)=>P.signalUnknownCredential?.({rpId,credentialId:id})?.catch?.(()=>{}),SIGNAL="Couldn’t reach the site. Check your signal.";
const run=async f=>{try{return await f()}catch(e){return e instanceof TypeError?SIGNAL:e.name==="NotAllowedError"||e.name==="AbortError"?null:e.name==="InvalidStateError"?"This one is set up already.":"That didn’t work. Try again."}};
const sign=async(u,d)=>{const s=await post(u,d);if(s.error)return s.error;const c=await C.get({publicKey:{challenge:off(s.challenge),rpId:s.rpId,userVerification:"required",timeout:12e4,...(s.allow?{allowCredentials:s.allow.map(id=>({type:"public-key",id:off(id)}))}:{})}}),r=c.response;
return{rpId:s.rpId,id:c.id,client:to(r.clientDataJSON),auth:to(r.authenticatorData),sig:to(r.signature),user:r.userHandle?new TextDecoder().decode(r.userHandle):""}},proof=how=>typeof how==="string"?{now:how}:how?{face:how}:{};
return{can:!!(P&&C&&P.prototype&&"AuthenticatorAttestationResponse"in window&&AuthenticatorAttestationResponse.prototype.getPublicKey),
in:()=>run(async()=>{const s=await sign("/login/face/start",{});if(typeof s==="string")return s;const j=await post("/login/face",s);if(j.gone)forget(s.rpId,s.id);if(!j.error)kept();return j.error||""}),
prove:(about,u="/account/check")=>run(()=>sign(u,typeof about==="string"?{about}:about)),
google:how=>run(async()=>{const j=await post("/account/google",proof(how));if(j.to)location.assign(j.to);return j.error||""}),
add:how=>run(async()=>{const s=await post("/account/face/start",proof(how));if(s.error)return s.error;const c=await C.create({publicKey:{challenge:off(s.challenge),rp:{id:s.rpId,name:"Lion’s NBA"},user:{id:new TextEncoder().encode(s.user),name:s.name,displayName:s.name},pubKeyCredParams:[{type:"public-key",alg:-7}],authenticatorSelection:{residentKey:"required",requireResidentKey:true,userVerification:"required"},attestation:"none",timeout:12e4,excludeCredentials:s.have.map(id=>({type:"public-key",id:off(id)}))}}),r=c.response;
const j=await post("/account/face/add",{id:c.id,client:to(r.clientDataJSON),auth:to(r.getAuthenticatorData()),key:to(r.getPublicKey())});if(j.error)forget(s.rpId,c.id);else kept();return j.error||""}),
drop:ref=>run(async()=>(await post("/account/face/remove",{ref})).error||"")}})();`;

export interface Face { html: string; script: string; css: string; name: string }
/**
 * What a sign-in page shows first to those who set it up: the button, a line that always has its space, and a small link to the password, a step of its own so that "back" returns. The password form comes right after it on both pages and waits behind that link;
 * in a browser that can't, without a script, or after a wrong password, the form is what shows.
 */
export const faceBox = (name: string): Face => ({ name, css: WIDE_CSS, html: `<div class="fc" hidden><button type="button" class="wd" id="fc">Sign in with ${name}</button><p class="fine" id="fcs" role="status"></p><a class="lk" id="fcp" href="#password">Use a password</a></div>`,
  script: `${FACE_JS}{const b=document.getElementById("fc"),s=document.getElementById("fcs");const box=b.parentNode,f=box.nextElementSibling,first=face.can&&!document.querySelector("main [role=alert]"),turn=()=>{const pw=!first||location.hash==="#password";box.hidden=pw;f.hidden=!pw;if(first&&pw)f.elements.pw.focus()};turn();window.addEventListener("hashchange",turn);b.addEventListener("click",async()=>{b.disabled=true;s.textContent="";s.classList.remove("bad");const t=await face.in();if(t===""){location.replace("/");return}s.textContent=t||"";s.classList.toggle("bad",!!t);b.disabled=false})}` });
/** Null until someone has set it up: then only the password shows. */
export const faceButton = async (req: Request, env: Env, url: URL): Promise<Face | null> => ((await faceOffered(env, url)) ? faceBox(faceName(req)) : null);
