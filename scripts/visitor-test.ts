/** What protects the open site, without a server: copied words are cut, cookies can't be forged, question limits hold in parallel, the bot check fails closed. Run: npm run test:visitor
 *  scripts/stranger-test.mjs attacks the running site. */
import { quoteLimiter, visitorGuard } from "../src/shortquotes";
import { ASK_LIMITS, countAsk, isPerson, readVisitor, visitorCookie, visitorRoutes, visitorsOpen } from "../src/visitor";
import { makeSessionCookie, renewed, sessionUser, hmac } from "../src/auth";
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
  const now = Math.floor(Date.now() / 1000), signed = async (body: string) => `nbakb=${body}.${await hmac("s1", body)}`, mine = (await makeSessionCookie("s1", "deanna")).split(";")[0];
  ok((await sessionUser(req(mine), env))?.id === "deanna" && (await renewed(req(mine), env)) === null, "a fresh sign-in works and isn't renewed yet");
  const old = await signed(`daston.${now + 25 * 86400}`); ok((await sessionUser(req(old), env))?.id === "daston" && !!(await renewed(req(old), env)), "a sign-in from before this change still works and is renewed");
  ok(!(await sessionUser(req(await signed(`daston.${now - 5}.${now - 99}`)), env)), "an expired sign-in is out"); ok(!(await sessionUser(req(mine.replace("deanna", "daston")), env)), "Deanna's cookie can't become Daston's");
  await env.DB.prepare("INSERT OR REPLACE INTO chat_users (id, salt, hash, updated_at) VALUES ('daston','x','x',?)").bind(now - 86400 * 2).run(); ok(!(await sessionUser(req(old), env)), "changing the password ends older sign-ins");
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
