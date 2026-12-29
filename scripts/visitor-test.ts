/** What protects the open site, without a server: copied words are cut, cookies can't be forged, question limits hold in parallel, the bot check fails closed. Run: npm run test:visitor
 *  scripts/stranger-test.mjs attacks the running site. */
import { quoteLimiter, visitorGuard } from "../src/shortquotes";
import { ASK_LIMITS, countAsk, isPerson, readVisitor, visitorCookie, visitorRoutes, visitorsOpen } from "../src/visitor";
import { endAll, endOne, endOthers, endSession, friendOf, hmac, network, renewed, sessionUser, setPassword, sha256Hex, signIns, startSession, whoMark } from "../src/auth";
import { ownerOf, sameOwner } from "../src/asking";
import { isHome, isVisitor } from "../src/house";
import { recentQuestions, runsOf } from "../src/chat";
import { spendDb } from "./fixtures/spend-db";
let fails = 0, n = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", m, x); } };
console.warn = () => undefined;
const said = Array.from({ length: 300 }, (_, i) => `word${i}`), turn = said.join(" ") + ".", copied = (t: string) => { let most = 0; for (let i = 0; i < said.length; i++) for (let k = most + 1; i + k <= said.length && t.includes(said.slice(i, i + k).join(" ") + (i + k < 300 ? "" : "")) ; k++) most = k; return most; };
async function main() {
  // copied words
  const cut = quoteLimiter([turn, "It was a short line about defense."]);
  const long = cut(`He said "${turn}" and left.`, { used: 0 });
  ok(copied(long) === 25 && long.startsWith('He said "word0') && long.endsWith('…" and left.'), "a long quote is cut to 25 words, the rest of the sentence stays", long);
  ok(cut("Their defense is the best in the league and it is not close.", { used: 0 }) === "Their defense is the best in the league and it is not close.", "his own words are left alone");
  const parts = Array.from({ length: 12 }, (_, i) => said.slice(i * 25, i * 25 + 24).join(" ") + ".").join("\n- point\n"); const kept = cut(parts, { used: 0 }).match(/word\d+/g)!.length; ok(kept <= 125, "many medium quotes can't add up to a transcript", kept);
  ok(copied(cut(said.join(", ").toUpperCase(), { used: 0 }).toLowerCase().replace(/,/g, "")) <= 25, "capitals and commas don't hide a copy");
  { const out: any[] = [], g = visitorGuard((o) => out.push(o)); g.send({ t: "text", d: "early " }); ok(out.length === 0, "no text goes out before the passages are known"); g.passages([turn]);
    for (const w of ("Intro line.\n" + turn + "\nEnd").match(/[\s\S]{1,9}/g)!) g.send({ t: "text", d: w }); g.send({ t: "fix", d: turn }); g.send({ t: "src", s: { n: 1, show: "S", speaker: "A", date: "2026-12-01", quote: "secret", link: "https://x", episode: "E", seg: 4 } });
    const all = JSON.stringify(out); ok(copied(all) <= 25, "a streamed answer is cut too", copied(all)); ok(!/secret|https|seg/.test(all) && all.includes('"speaker":"A"'), "a source is show, speaker and date only");
    g.send({ t: "nuggets", d: [`“${said.slice(40, 55).join(" ")}” A, Dec 1`] }); ok(!JSON.stringify(out).includes("word41"), "the quotes shown while waiting don't go to a visitor: they are a show's words on top of the limit"); }
  // cookies
  const env: any = { DB: spendDb(), SESSION_SECRET: "s1" }, req = (c: string, ip = "203.0.113.1") => new Request("https://dastonarman.com/", { headers: { cookie: c, "cf-connecting-ip": ip } }), id = "a".repeat(32), c = (await visitorCookie("s1", id)).split(";")[0];
  ok((await readVisitor(req(c), env))?.human, "a visitor's cookie works"); ok(!(await readVisitor(req(c.replace("aaaa", "bbbb")), env)), "another id with the same signature is refused");
  ok(!(await readVisitor(req(c), { ...env, SESSION_SECRET: "s2" })), "another secret is refused"); ok((await readVisitor(req((await visitorCookie("s1", id, 5)).split(";")[0]), env))?.human === false, "after a day the check is needed again, the id stays");
  ok(!(await sessionUser(req(c.replace("nbav=", "nbakb=")), env)), "a visitor's cookie is not a sign-in"); ok(!(await sessionUser(req("nbakb=visitor:" + c.slice(5)), env)), "nor when its signed words are used whole");
  const now = Math.floor(Date.now() / 1000), signed = async (body: string) => `nbakb=${body}.${await hmac("s1", body)}`, last = (cs: string[]) => cs[cs.length - 1].split(";")[0], none = req("");
  const set = await startSession(none, env, "home", "deanna"), mine = last(set);
  ok((await sessionUser(req(mine), env))?.id === "deanna" && !(await renewed(req(mine), env)).length, "a fresh sign-in works and isn't renewed yet");
  ok(/^__Host-lion=[\w-]{43}; Max-Age=\d+; Path=\/; HttpOnly; Secure; SameSite=Lax$/.test(set[set.length - 1]) && set.length === 3 && set.slice(0, 2).every((x) => x.includes("Max-Age=0")), "the cookie is locked to this address and hidden from scripts, and the others are forgotten", set);
  { const row: any = await env.DB.prepare("SELECT * FROM sessions").first(), token = mine.split("=")[1]; ok(row.id === await sha256Hex(token) && !JSON.stringify(row).includes(token), "the database holds only the token's hash"); ok(!(await sessionUser(req(`__Host-lion=${row.id.slice(0, 43)}`), env)), "and the hash opens nothing"); }
  ok((await whoMark(req(mine), env)) !== (await whoMark(none, env)) && (await whoMark(none, env)) === "nobody" && !(await whoMark(req(mine), env)).includes("deanna"), "a page's mark tells two people apart and names nobody");
  { const from = async (ua: string) => { const c = last(await startSession(new Request("https://dastonarman.com/", { headers: { "user-agent": ua, "cf-connecting-ip": "203.0.113.77" } }), env, "home", "daston")); return JSON.stringify(await env.DB.prepare("SELECT * FROM sessions WHERE id = ?").bind(await sha256Hex(c.split("=")[1])).first()); }, row = await from("Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) Safari/604.1");
    ok(row.includes('"device":"iPhone"') && !/Safari|203\.0|Mozilla/.test(row) && (await from("Mozilla/5.0 (Macintosh; Intel Mac OS X)")).includes('"Mac"') && (await from("odd")).includes('"device":null'), "a sign-in keeps one word about the device and nothing else", row); }
  // a friend's sign-in opens nothing of theirs, whatever the cookie is called
  { const f = last(await startSession(none, env, "friend", "daston")); ok((await friendOf(req(f), env)) === "daston" && !(await sessionUser(req(f), env)), "a friend is never a home person, even with the id 'daston'"); ok(!(await sessionUser(req(f.replace("friend", "lion")), env)) && !(await friendOf(req(mine.replace("lion", "friend")), env)), "renaming the cookie doesn't change its kind");
    const both = await startSession(req(`${f}; ${mine}`), env, "home", "daston"); ok(!(await friendOf(req(f), env)) && !(await sessionUser(req(mine), env)) && (await sessionUser(req(last(both)), env))?.id === "daston", "signing in ends whatever this browser was signed in to"); let threw = false; await startSession(none, env, "home", "v:f:x").catch(() => { threw = true; }); ok(threw, "nobody else can be given a home sign-in"); }
  // signing out ends a copied cookie too
  { const a = last(await startSession(none, env, "home", "daston")), b = last(await startSession(none, env, "home", "daston")); await endSession(req(a), env); ok(!(await sessionUser(req(a), env)) && !!(await sessionUser(req(b), env)), "signing out ends this sign-in, and not the other phone's");
    await env.DB.prepare("UPDATE sessions SET seen_at = ?, made_at = made_at - 172800 WHERE id = ?").bind(now - 172800, await sha256Hex(b.split("=")[1])).run(); const again = await renewed(req(b), env); ok(again.length === 1 && again[0].startsWith(b), "after a day it is renewed, same cookie", again); ok(!!(await env.DB.prepare("SELECT 1 FROM auth_tries WHERE who = 'daston' AND ok = 1 AND net = ?").bind(await network(req(""), "s1")).first()), "and their network stays a known one, which a stranger's guesses can't lock out"); ok(!(await renewed(req(b), env)).length, "once");
    await env.DB.prepare("UPDATE sessions SET expires_at = ?").bind(now - 1).run(); ok(!(await sessionUser(req(b), env)), "an expired sign-in is out"); }
  // the list of places someone is signed in
  { await endAll(env, "home", "deanna"); const at = (c: string) => req(c), a = last(await startSession(none, env, "home", "deanna")), b = last(await startSession(none, env, "home", "deanna")), c = last(await startSession(none, env, "home", "deanna")), his = last(await startSession(none, env, "home", "daston")), l = await signIns(at(b), env, "home", "deanna");
    ok(l.length === 3 && l[0].here && l.filter((x) => x.here).length === 1 && l.every((x) => x.ref.length === 16), "her three sign-ins, this one first", l); ok(!(await endOne(env, "home", "daston", l[1].ref)) && !(await endOne(env, "friend", "deanna", l[1].ref)) && !(await endOne(env, "home", "deanna", "%")), "nobody can end someone else's");
    ok(await endOne(env, "home", "deanna", l[1].ref) && (await signIns(at(b), env, "home", "deanna")).length === 2, "one is ended"); await endOthers(at(b), env, "home", "deanna"); ok(!!(await sessionUser(at(b), env)) && !(await sessionUser(at(a), env)) && !(await sessionUser(at(c), env)) && !!(await sessionUser(at(his), env)), "all others are ended, this one and his stay"); }
  // the cookie from before: swapped on a visit, and gone after January 20
  const old = await signed(`daston.${now + 86400 * 100}.${now - 60}`), older = await signed(`daston.${now + 25 * 86400}`);
  for (const o of [old, older]) { const r = await renewed(req(o), env); ok((await sessionUser(req(o), env))?.id === "daston" && r.length === 3 && (await sessionUser(req(last(r)), env))?.id === "daston" && r.some((x) => x.startsWith("nbakb=;")), "an old sign-in still works and is swapped for a new one", r);
    const real = Date.now; Date.now = () => real() + 90_000; ok(!(await sessionUser(req(o), env)) && !(await renewed(req(o), env)).length && !!(await sessionUser(req(last(r)), env)), "a minute later the old cookie is spent: a copy opens nothing"); Date.now = real; }
  { const o = await signed(`daston.${now + 86400 * 99}.${now - 61}`); await endSession(req(o), env); ok(!(await sessionUser(req(o), env)), "signing out spends an old cookie at once"); await endSession(req("nbakb=daston.9.9.junk"), env); ok(!(await env.DB.prepare("SELECT 1 FROM sessions WHERE id = ?").bind(await sha256Hex("daston.9.9.junk")).first()), "a made-up one is not written down"); }
  ok(!(await sessionUser(req(await signed(`daston.${now - 5}.${now - 99}`)), env)) && !(await sessionUser(req(old.replace("daston", "deanna")), env)), "an expired or altered old one is out");
  { const real = Date.now; Date.now = () => Date.UTC(2027, 0, 21); const long = await signed(`daston.${now + 86400 * 100}.${now}`); ok(!(await sessionUser(req(long), env)), "no old one counts after January 20"); Date.now = real; }
  { const theirs = last(await startSession(none, env, "home", "deanna")), his = last(await startSession(none, env, "home", "daston")), kept = await signed(`daston.${now + 86400 * 100}.${now - 60}`); await setPassword(env, "daston", "a-new-password"); ok(!(await sessionUser(req(his), env)) && !(await sessionUser(req(kept), env)) && !!(await sessionUser(req(theirs), env)), "a new password ends that person's sign-ins, old and new, and nobody else's"); }
  // limits
  const got = (await Promise.all(Array.from({ length: 40 }, () => countAsk(env, "dev1", "net1")))).filter(Boolean).length; ok(got === ASK_LIMITS.device.n, "40 questions at once from one phone: only the limit gets through", got);
  const party = (await Promise.all(Array.from({ length: 20 }, (_, i) => Promise.all([countAsk(env, "f" + i, "wifi"), countAsk(env, "f" + i, "wifi")])))).flat().filter(Boolean).length; ok(party === 40, "20 friends on one Wi-Fi ask two each without being blocked", party);
  const bots = (await Promise.all(Array.from({ length: 200 }, (_, i) => countAsk(env, "b" + i, "bad")))).filter(Boolean).length; ok(bots === ASK_LIMITS.net.n, "new cookies from one network still meet the network limit", bots);
  // asking during a game is guarded the same way as Ask, and a visitor can post nowhere else
  { const post = (path: string) => { const u = new URL("https://dastonarman.com" + path); return visitorRoutes(new Request(u, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.9" }, body: JSON.stringify({ id: "401909097", q: "Who is up?", question: "Who is up?" }) }), env, {} as any, u); };
    const [a, b] = await Promise.all([post("/api/chat"), post("/api/live/ask")]); ok(a.status === b.status && a.status >= 400 && JSON.stringify(await a.json()) === JSON.stringify(await b.json()), "a stranger who hasn't passed the check can't ask during a game either", b.status); ok((await post("/api/taps")).status === 404, "and can't save a tap"); }
  // bot check
  const real = globalThis.fetch, say = (o: any, st = 200) => { globalThis.fetch = (async () => Response.json(o, { status: st })) as any; }, h = "dastonarman.com", E = { ...env, TURNSTILE_SECRET: "k" };
  say({ success: true, action: "ask", hostname: h }); ok(await isPerson(E, "t", h), "a passed check counts"); ok(!(await isPerson(env, "t", h)), "no secret set: nobody passes"); ok(!(await isPerson(E, "", h)) && !(await isPerson(E, "x".repeat(3000), h)) && !(await isPerson(E, { a: 1 }, h)), "a missing, huge or odd token fails");
  say({ success: true, action: "login", hostname: h }); ok(!(await isPerson(E, "t", h)), "a token for something else fails"); say({ success: true, action: "ask", hostname: "evil.com" }); ok(!(await isPerson(E, "t", h)), "a token from another site fails");
  say({ success: false }); ok(!(await isPerson(E, "t", h)), "a failed check fails");
  { const real = console.error; let loud = 0; console.error = () => { loud++; };
    say({ success: false, "error-codes": ["invalid-input-response"] }); await isPerson(E, "t", h); ok(loud === 0, "a bad token is not an alarm");
    say({ success: false, "error-codes": ["invalid-input-secret"] }); ok(!(await isPerson(E, "t", h)) && loud === 1, "a wrong secret fails and raises an alarm"); console.error = real; }
  globalThis.fetch = (async () => { throw new Error("down"); }) as any; ok(!(await isPerson(E, "t", h)), "Cloudflare not answering fails"); globalThis.fetch = real;
  // the switch, and whose question it is
  const open = (host: string, e: any = env) => visitorsOpen(e, new URL(`https://${host}/`)); ok(!(await open(h)), "closed until the setting says on"); await env.DB.prepare("INSERT INTO jobs_settings VALUES ('visitors','on')").run();
  ok(await open(h) && !(await open("nba-kb.example.workers.dev")), "opens at the site's own address only");
  ok(sameOwner("daston", "deanna") && !sameOwner("v:1", "daston") && !sameOwner("daston", "v:1") && !sameOwner("v:1", "v:2") && !sameOwner(null, "daston") && ownerOf("v:1") === "v:1", "the two at home share, visitors don't");
  // an id nobody planned for is a stranger, never one of the two at home
  for (const who of ["v:f:abc", "p:abc", "friend", "", "Daston", "daston ", "home"]) ok(!isHome(who) && isVisitor(who) && !sameOwner(who, "daston") && !sameOwner("deanna", who), "not home", who);
  { const add = (id: number, who: string) => env.DB.prepare("INSERT INTO chat_runs (id, qid, user_id, question, model, at, status, answer, answer_plain) VALUES (?,?,?,?,'m',1,'ok','a','a')").bind(id, id, who, `asked by ${who}`).run(), seen = async (who: string) => (await recentQuestions(env, who, "", 4e9)).map((r) => r.id).sort().join();
    await recentQuestions(env, "daston", "", 4e9); for (const [i, who] of ["daston", "deanna", "v:f:abc", "p:abc"].entries()) await add(9001 + i, who);
    ok((await seen("daston")) === "9001,9002" && (await seen("deanna")) === "9001,9002" && (await seen("v:f:abc")) === "9003" && (await seen("p:abc")) === "9004" && (await seen("p:new")) === "", "past questions: the two at home share theirs, anyone else sees only their own");
    ok((await runsOf(env, 9001, "p:abc")).length === 0 && (await runsOf(env, 9004, "daston")).length === 0 && (await runsOf(env, 9001, "deanna")).length === 1, "nor can one open the other's by its number"); }
  console.log(fails ? `${fails} of ${n} FAILED` : `visitor: ${n}/${n} ok`); process.exit(fails ? 1 : 0);
}
main();
