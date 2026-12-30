/** Signing in without a password, for Daston and Deanna: the link to their own Google account, Face ID checks for one thing, signing out everywhere, the one-time code. Run: npm run test:homelink */
import { createHash, randomBytes } from "node:crypto";
import { accountRoutes } from "../src/account";
import { checkLogin, endEverything, hmac, offerOf, passwordOn, renewed, sessionUser, setPassword, startSession, stopPassword } from "../src/auth";
import { callback, standIn } from "../src/google";
import { codePage, finishLink, homeSignIn, linkOf } from "../src/homelink";
import { oauthRoutes } from "../src/oauth";
import { faceLogin, facesOf } from "../src/passkey";
import { enter, erase, makeLink, peopleTables } from "../src/people";
import { made, newKey, signed, type Key } from "./fixtures/fake-key";
import { spendDb } from "./fixtures/spend-db";
import { fakeKv } from "./stubs/kv";
let fails = 0, n = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", m, x); } };
const warned: string[] = []; console.warn = (...a) => void warned.push(a.join(" "));
const S = "https://dastonarman.com", hex = (s: string) => createHash("sha256").update(s).digest("hex"), rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Jar = Record<string, string>;
let env: any, calls = 0;
const all = async (q: string) => (await env.DB.prepare(q).all()).results as any[];
let kv = fakeKv(); const fresh = async () => { kv = fakeKv(); env = { DB: spendDb(), OAUTH_KV: kv.OAUTH_KV, SESSION_SECRET: "s1", GOOGLE_CLIENT_ID: "me", GOOGLE_CLIENT_SECRET: "x" }; await setPassword(env, "daston", "daston-pass-1"); await setPassword(env, "deanna", "deanna-pass-1"); await env.DB.prepare("UPDATE chat_users SET updated_at = updated_at - 1000").run(); await peopleTables(env); };
const req = (path: string, jar: Jar = {}, body?: unknown, type = "application/json", host = S) => new Request(host + path, { method: body === undefined ? "GET" : "POST", headers: { ...(body === undefined ? {} : { "content-type": type }), cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; "), "cf-connecting-ip": `10.1.${++calls >> 8}.${calls & 255}`, "user-agent": "iPhone" }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
const keep = (jar: Jar, cookies: string[]) => { for (const c of cookies) { const [k, v] = c.split(";")[0].split(/=(.*)/s); if (/Max-Age=0/.test(c)) delete jar[k]; else jar[k] = v; } return jar; };
const who = async (jar: Jar) => (await sessionUser(req("/", jar), env))?.id ?? null;
const D = { id: "daston", name: "Daston" }, W = { id: "deanna", name: "Deanna" };
const go = async (path: string, jar: Jar, body: unknown, me = D, type?: string) => { const r = req(path, jar, body, type), out = (await accountRoutes(r, env, new URL(r.url), me))!; keep(jar, out.headers.getSetCookie()); return { s: out.status, to: out.headers.get("location"), j: (await out.json().catch(() => ({}))) as any }; };
const login = async (me = D) => keep({}, await startSession(req("/login"), env, "home", me.id));
/** Sets Face ID up with a password or a Face ID check, or with nothing. */
const addKey = async (jar: Jar, how: object, me = D, k = newKey()) => { const s = await go("/account/face/start", jar, how, me); if (!s.j.challenge) return { ...s, k }; k.user = s.j.user; return { ...(await go("/account/face/add", jar, made(k, s.j.challenge), me)), k }; };
const check = async (jar: Jar, k: Key, about: string, me = D) => { const s = await go("/account/check", jar, { about }, me); return s.j.challenge ? signed(k, s.j.challenge) : null; };
/** The trip to Google and back, as `sub`: the start from the page, then what the callback does once Google's note is read. */
const trip = async (jar: Jar, how: object, sub: string, me = D, meanwhile?: () => Promise<unknown>) => {
  const s = await go("/account/google", jar, how, me); if (!s.j.to) return { how: "refused", j: s.j }; const id = hex(jar["__Host-start"]); await meanwhile?.();
  const r = await finishLink(req("/", jar), env, id, sub); return { how: r.how, to: s.j.to as string, id };
};
const google = async (sub: string, since = Math.floor(Date.now() / 1000)) => { const r = await homeSignIn(req("/"), env, sub, since); return r && { ...r, jar: keep({}, r.cookies ?? []) }; };

async function main() {
  // ---- linking ----
  await fresh(); let jar = await login();
  ok((await google("g-daston")) === null && (await linkOf(env, "daston")) === null, "nobody is linked: Google opens neither account");
  ok((await trip(jar, {}, "g-evil")).how === "refused" && (await trip(jar, { now: "a guess" }, "g-evil")).how === "refused" && !(await all("SELECT 1 FROM link_starts")).length, "being signed in isn't enough to link: an unlocked phone can't");
  { const t = await trip(jar, { now: "daston-pass-1" }, "g-daston"); ok(t.how === "ok" && t.to!.startsWith("https://accounts.google.com/"), "with no Face ID yet, the password starts it", t); ok((await finishLink(req("/", jar), env, t.id!, "g-evil")).how === "again" && (await google("g-evil")) === null, "one start links once"); }
  ok(!JSON.stringify(await all("SELECT * FROM home_links")).includes("g-daston"), "Google's id is kept only as a keyed hash");
  const inn = await google("g-daston"); ok(inn?.who === "daston" && (await who(inn.jar)) === "daston" && (await linkOf(env, "daston"))!.used, "the linked account signs Daston in");
  ok((await trip(await login(W), { now: "deanna-pass-1" }, "g-daston", W)).how === "taken" && (await google("g-daston"))!.who === "daston", "it can't be Deanna's as well");
  { const t = await go("/account/google", jar, { now: "daston-pass-1" }); ok(!!t.j.to, "(a start)"); const w = await login(W); ok((await finishLink(req("/", w), env, hex(jar["__Host-start"]), "g-other")).how === "again" && (await finishLink(req("/", {}), env, hex(jar["__Host-start"]), "g-other")).how === "again", "coming back signed in as someone else, or as nobody, links nothing"); }

  // ---- friends ----
  { const link = await makeLink(env, "daston", 4), sam = await enter(env, { provider: "google", sub: "g-sam", name: "Sam" }, link); ok(sam?.state === "in" && (await trip(jar, { now: "daston-pass-1" }, "g-sam")).how === "friend" && (await google("g-sam")) === null, "a friend's Google account can't be linked: picking the wrong one lets nobody in");
    ok((await enter(env, { provider: "google", sub: "g-daston", name: "Daston" }, link)) === null && !(await all("SELECT 1 FROM people WHERE name = 'Daston'")).length, "and a linked one never becomes a friend's");
    await erase(env, sam!.id); ok((await trip(jar, { now: "daston-pass-1" }, "g-sam")).how === "ok", "once the friend's account is deleted it can be linked"); ok((await google("g-daston")) === null, "in place of the one before"); }

  // ---- Face ID right after Google ----
  { const g = (await google("g-sam"))!, a = await addKey(g.jar, {}); ok(a.s === 200 && (await facesOf(env, "daston")).length === 1, "right after Google, Face ID is set up without a password", a.j); ok((await addKey(g.jar, {})).s === 403, "once"); }
  ok((await addKey(await login(), {})).s === 403, "a sign-in that didn't come from Google gets no such offer");
  { const g = (await google("g-sam"))!; await env.DB.prepare("UPDATE face_offers SET until = until - 601").run(); ok((await offerOf(req("/", g.jar), env, "daston")) === null && (await addKey(g.jar, {})).s === 403, "nor one after 10 minutes"); }
  { const g = (await google("g-sam"))!; ok((await offerOf(req("/", g.jar), env, "deanna")) === null && (await addKey(g.jar, {}, W)).s === 403, "nor the other person"); const k = newKey(), s = await go("/account/face/start", g.jar, {}), two = await go("/account/face/start", { ...g.jar }, {}); ok(s.j.challenge && two.j.challenge, "changing your mind and trying again is fine"); await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(hex(g.jar["__Host-lion"])).run(); ok((await go("/account/face/add", g.jar, made(k, s.j.challenge))).s === 400, "but not once that sign-in is over"); }
  { const g = (await google("g-sam"))!, a = { ...g.jar }, b = { ...g.jar }, x = await go("/account/face/start", a, {}), y = await go("/account/face/start", b, {}), before = (await facesOf(env, "daston")).length, r = await Promise.all([go("/account/face/add", a, made(newKey(), x.j.challenge)), go("/account/face/add", b, made(newKey(), y.j.challenge))]); ok(r.filter((z) => z.s === 200).length === 1 && (await facesOf(env, "daston")).length === before + 1, "two at once make one key", r.map((z) => z.s)); }

  // ---- a check for one thing ----
  await fresh(); jar = await login(); const k = (await addKey(jar, { now: "daston-pass-1" })).k, wj = await login(W), wk = (await addKey(wj, { now: "deanna-pass-1" }, W)).k;
  ok((await trip(jar, { now: "daston-pass-1" }, "g-evil")).how === "refused", "with Face ID set up, the password alone no longer links Google");
  ok((await trip(jar, { face: await check(jar, k, "add") }, "g-evil")).how === "refused", "Face ID for adding a key doesn't link Google"); ok((await trip(jar, { face: await check(jar, k, "nopw") }, "g-evil")).how === "refused", "nor does the one for stopping the password");
  ok((await trip(jar, { face: await check(jar, wk, "link") }, "g-evil")).how === "refused", "nor Deanna's face for Daston");
  { const f = await check(jar, k, "link"), t = await trip({ ...jar }, { face: f }, "g-daston"); ok(t.how === "ok", "Face ID for linking does", t); ok((await trip({ ...jar }, { face: f }, "g-evil")).how === "refused", "once"); }
  { const f = await check(jar, k, "link"), r = req("/login/face", jar, f), out = (await faceLogin(r, env, new URL(r.url)))!; ok(out.status === 403, "a check can't sign anyone in"); }
  { const j: Jar = {}, r = req("/login/face/start", j, {}), s = (await faceLogin(r, env, new URL(r.url)))!; keep(j, s.headers.getSetCookie()); ok((await trip({ ...jar, ...j }, { face: signed(k, ((await s.json()) as any).challenge) }, "g-evil")).how === "refused", "and a sign-in isn't a check"); }
  ok((await go("/account/check", jar, { about: "app:x" })).s === 400 && (await go("/account/check", jar, {})).s === 400, "only for what the account pages need");
  { const a = await addKey(jar, { face: await check(jar, k, "add") }); ok(a.s === 200 && (await facesOf(env, "daston")).length === 2, "a second device is added with Face ID", a.j); }
  { const f = await check(jar, k, "link"), [ref] = (await all(`SELECT ref FROM passkeys WHERE id = '${k.id.toString("base64url")}'`)).map((x) => x.ref); const t = await trip(jar, { face: f }, "g-evil", D, () => go("/account/face/remove", { ...jar }, { ref })); ok(t.how === "again" && (await google("g-evil")) === null, "a key removed while its owner is at Google: nothing is linked", t); }

  // ---- signing out everywhere ----
  jar = await login(); { const g = (await google("g-daston"))!, t = await go("/account/google", jar, { face: await check(jar, (await addKey(g.jar, {})).k, "link") }); ok(!!t.j.to, "(a link begun)"); const id = hex(jar["__Host-start"]), began = Math.floor(Date.now() / 1000); await env.DB.prepare("INSERT INTO home_codes (id, who, made_at) VALUES ('c1', 'daston', unixepoch())").run();
    const out = await go("/account/everywhere", { ...jar }, ""); ok(out.s >= 300 && out.s < 400 && out.to === "/login", "signing out everywhere ends at the sign-in page", out);
    ok(!(await who(jar)) && !(await who(g.jar)) && !(await facesOf(env, "daston")).length && !(await all("SELECT 1 FROM link_starts UNION SELECT 1 FROM home_codes UNION SELECT 1 FROM face_offers WHERE who = 'daston'")).length, "his sign-ins, keys, codes and whatever was halfway are gone"); ok((await who(wj)) === "deanna" && (await facesOf(env, "deanna")).length === 1, "Deanna notices nothing");
    ok((await finishLink(req("/", await login()), env, id, "g-evil")).how === "again", "a link begun before can't be finished"); const late = (await google("g-daston", began))!; ok(late.who === "daston" && late.cookies === null, "nor a trip to Google"); await rest(1100); ok((await who((await google("g-daston"))!.jar)) === "daston", "a new one lets him back in: the link stays"); }

  // ---- stopping the password ----
  await fresh(); jar = await login(); const pk = (await addKey(jar, { now: "daston-pass-1" })).k, stop = async () => go("/account/password/stop", jar, { face: await check(jar, pk, "nopw") });
  ok((await stop()).s === 403, "not before Google is linked"); await trip(jar, { face: await check(jar, pk, "link") }, "g-daston"); ok((await stop()).s === 403 && (await passwordOn(env, "daston")), "nor before it has signed him in once"); await google("g-daston");
  ok((await go("/account/password/stop", jar, {})).s === 403 && !(await stopPassword(env, "daston", "nokey")) && (await passwordOn(env, "daston")), "nor without Face ID"); ok((await stop()).s === 200 && !(await passwordOn(env, "daston")) && (await passwordOn(env, "deanna")), "then it stops, his alone");
  ok(!(await checkLogin(env, req("/login"), "daston", "daston-pass-1")).ok && !(await checkLogin(env, req("/login"), "daston", "stopped")).ok && !(await checkLogin(env, req("/login"), "daston", "")).ok, "no password signs him in any more"); ok((await who(jar)) === "daston" && (await facesOf(env, "daston")).length === 1 && (await all("SELECT 1 FROM chat_users")).length === 2, "he stays signed in, with his key, and the row stays");
  { const f = new URLSearchParams({ for: "daston", now: "stopped", pw: "a-new-password" }).toString(), form = "application/x-www-form-urlencoded"; ok((await go("/account/password", jar, f, D, form)).s === 403 && !(await passwordOn(env, "daston")), "and none can be set again"); await endEverything(env, "daston"); ok(!(await passwordOn(env, "daston")), "signing out everywhere doesn't bring it back"); }

  // ---- halfway, found by an outside attack ----
  /** Holds the first statement that matches until `then` is done. */
  const held = async <T>(re: RegExp, then: () => Promise<unknown>, go: () => Promise<T>): Promise<T> => { const { prepare, batch } = env.DB; let armed = true; const back = () => { env.DB.prepare = prepare; env.DB.batch = batch; }, hit = new WeakSet(); env.DB.prepare = (q: string) => { const st = prepare.call(env.DB, q); if (!re.test(q)) return st; const bind = st.bind.bind(st); st.bind = (...a: unknown[]) => { const b = bind(...a), run = b.run.bind(b); hit.add(b); b.run = async () => { if (armed) { armed = false; back(); await then(); } return run(); }; return b; }; return st; }; env.DB.batch = async (l: any[]) => { if (armed && l.some((x) => hit.has(x))) { armed = false; back(); await then(); } return batch.call(env.DB, l); }; try { const r = await go(); if (armed) throw new Error("nothing was held"); return r; } finally { back(); } };
  { await fresh(); const a = await login(), evil = await login(); const t = await go("/account/google", evil, { now: "daston-pass-1" }), half = await go("/account/face/start", evil, { now: "daston-pass-1" }), id = hex(evil["__Host-start"]); ok(t.j.to && half.j.challenge, "(someone with the password has begun a link and a key)"); const mk = (await addKey(a, { now: "daston-pass-1" })).k;
    ok((await finishLink(req("/", evil), env, id, "g-evil")).how === "again" && (await google("g-evil")) === null, "a link begun with the password can't be finished once there is Face ID"); await trip(a, { face: await check(a, mk, "link") }, "g-daston"); await google("g-daston");
    const f = new URLSearchParams({ for: "daston", now: "daston-pass-1", pw: "evil-pass-22" }).toString(), r = await held(/^INSERT INTO chat_users .*VALUES \(\?1,\?2/, async () => go("/account/password/stop", a, { face: await check(a, mk, "nopw") }), () => go("/account/password", evil, f, D, "application/x-www-form-urlencoded"));
    ok(r.s === 403 && !(await passwordOn(env, "daston")) && (await facesOf(env, "daston")).length === 1 && (await who(a)) === "daston", "a password being changed while it is stopped stays stopped", r.s); ok((await go("/account/face/add", evil, made(newKey(), half.j.challenge))).s === 400, "and a key it had begun can't be added"); }
  { await fresh(); const t = await held(/^INSERT INTO link_starts/, () => login().then((j) => addKey(j, { now: "daston-pass-1" })), async () => go("/account/google", await login(), { now: "daston-pass-1" })); ok(!t.j.to, "nor can a link begin in the moment Face ID is set up", t); }
  { await fresh(); const part = `daston.${Math.floor(Date.now() / 1000) + 9999}.${Math.floor(Date.now() / 1000) - 50}`, old = `${part}.${await hmac("s1", part)}`, r = req("/", { nbakb: old }); ok((await sessionUser(r, env))?.id === "daston", "(a cookie from before Dec 29)"); const c = await held(/^INSERT INTO sessions .*SELECT/, () => endEverything(env, "daston"), () => renewed(r, env)); ok(!c.length && !(await all("SELECT 1 FROM sessions WHERE kind = 'home' AND who = 'daston'")).length, "signed out everywhere while an old cookie is swapped: no new one"); ok((await renewed(req("/", { nbakb: old }), env)).length === 0, "nor later"); }

  // ---- the one-time code ----
  { const code = randomBytes(32).toString("base64url"), put = (at = "unixepoch()", w = "daston") => env.DB.prepare(`INSERT OR REPLACE INTO home_codes (id, who, made_at) VALUES ('${hex(code)}', '${w}', ${at})`).run(), use = async (c = code) => { const r = await codePage(req("/login/code", {}, new URLSearchParams({ code: c }).toString(), "application/x-www-form-urlencoded"), env); return { s: r.status, jar: keep({}, r.headers.getSetCookie()) }; };
    ok((await use()).s === 403 && (await use("x")).s === 403, "a code nobody wrote down opens nothing"); await put("unixepoch() - 3601"); ok((await use()).s === 403, "nor one over an hour old"); await put("unixepoch() + 900"); ok((await use()).s === 403, "nor one from the future"); await put("unixepoch()", "v:f:sam"); ok((await use()).s === 403, "nor one for a friend");
    await put(); const r = await Promise.all([use(), use(), use()]), won = r.filter((x) => x.s === 302); ok(won.length === 1 && (await who(won[0].jar)) === "daston", "a good one signs in once, however often it is sent", r.map((x) => x.s)); const a = await addKey(won[0].jar, {}); ok(a.s === 200, "and sets up Face ID"); ok((await trip(won[0].jar, { face: await check(won[0].jar, a.k, "link") }, "g-new")).how === "ok" && (await google("g-new"))!.who === "daston", "which links a new Google account");
    ok((await codePage(req("/login/code"), env)).status === 200, "the page opens"); }

  // ---- connecting an app with Face ID ----
  { await fresh(); jar = await login(); const ak = (await addKey(jar, { now: "daston-pass-1" })).k, CB = "https://claude.ai/api/mcp/auth_callback", o = async (path: string, body?: unknown, type?: string, j: Jar = {}) => { const r = req(path, j, body, type), out = (await oauthRoutes(r, env))!; keep(j, out.headers.getSetCookie()); return out; };
    for (const c of ["good-app", "evil-app"]) await env.OAUTH_KV.put(`client:${c}`, JSON.stringify({ clientId: c, clientName: "Claude", redirectUris: [CB], grantTypes: ["authorization_code", "refresh_token"], responseTypes: ["code"], tokenEndpointAuthMethod: "none", authMethodExplicit: true }));
    const ask = (id = "good-app", ch = "a".repeat(43)) => ({ client_id: id, redirect_uri: CB, code_challenge: ch, response_type: "code", code_challenge_method: "S256", state: "s", resource: "" }), form = "application/x-www-form-urlencoded";
    const allow = async (a: any, face: unknown, j: Jar) => { const r = await o("/oauth/authorize", new URLSearchParams({ ...a, decision: "allow", face: JSON.stringify(face) }).toString(), form, j); return new URL(r.headers.get("location") ?? "http://none/").searchParams.get("code"); };
    const begin = async (a: any, key = ak) => { const j: Jar = {}, s: any = await (await o("/oauth/face", a, undefined, j)).json(); return { j, f: s.challenge && signed(key, s.challenge), s }; };
    { const b = await begin(ask()); ok(!b.s.allow, "it doesn't say whose keys there are"); const c = await allow(ask(), b.f, { ...b.j }); ok(!!c && (await all("SELECT who FROM apps"))[0].who === "daston", "Face ID allows an app, as whoever's face it was"); ok(!(await allow(ask(), b.f, { ...b.j })), "once"); }
    { const b = await begin(ask("evil-app")); ok(!(await allow(ask("good-app"), b.f, b.j)), "a face shown for one app doesn't allow another"); } { const b = await begin(ask("good-app", "b".repeat(43))); ok(!(await allow(ask(), b.f, b.j)), "nor another request of the same one"); }
    { const b = await begin(ask()); ok(!(await allow(ask(), signed(newKey(), b.s.challenge), b.j)), "nor does a stranger's key"); } ok((await begin({ ...ask(), redirect_uri: "https://evil.example" })).s.error, "a wrong address isn't even asked about"); ok(!(await allow(ask(), null, {})), "nothing at all allows nothing");
    { const f = await check(jar, ak, "link"); ok(!(await allow(ask(), f, { ...jar })), "a face shown to link Google doesn't allow an app"); }
    { const page = await (await o(`/oauth/authorize?${new URLSearchParams(ask())}`)).text(); ok(/Allow with Face ID/.test(page) && /type="password"/.test(page), "the page offers Face ID first, and the password while there is one"); await env.DB.prepare("UPDATE chat_users SET hash = 'stopped'").run(); ok(!/type="password"/.test(await (await o(`/oauth/authorize?${new URLSearchParams(ask())}`)).text()), "and no password once they are stopped"); } }

  // ---- a test copy: anyone may open it, and its pretend Google lets anyone be anyone ----
  { await fresh(); env.TEST_COPY = "1"; const COPY = "https://pr-1.x.workers.dev", u = new URL(COPY); ok(standIn(env, u), "(a copy)"); jar = await login(); const s = await accountRoutes(req("/account/google", jar, { now: "daston-pass-1" }, undefined, COPY), env, new URL(`${COPY}/account/google`), D); keep(jar, s!.headers.getSetCookie()); const st = new URL(((await s!.json()) as any).to, COPY).searchParams.get("state"), code = btoa(JSON.stringify({ sub: "own:me", name: "Me" })), cb = req(`/auth/google/callback?state=${st}&code=${code}`, jar, undefined, undefined, COPY), back = await callback(cb, env, new URL(cb.url)); keep(jar, back.headers.getSetCookie());
    ok(back.headers.get("location") === "/account#google-ok", "linking works there, after the test password", back.headers.get("location")); const r1 = await homeSignIn(req("/"), env, "own:me", 9e9, true), r2 = await homeSignIn(req("/", jar), env, "own:me", 9e9, true); ok(r1!.cookies === null && r2!.cookies, "but it opens only in the browser that made it"); ok(!standIn(env, new URL(S)), "and the real site has no pretend Google"); }
  console.log(`homelink: ${n - fails}/${n} ok`, warned.length ? warned.slice(0, 3) : ""); process.exit(fails ? 1 : 0);
}
void main();
