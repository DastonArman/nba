/** The alerts: what rings, for whom, how often, and that a phone can read what is sent. Run: npm run test:alerts */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { createECDH } from "node:crypto";
import { alertPanel, alertRoute, alertsIn, alertTick, markedFor, sawGame, wants } from "../src/alerts";
import { b64u, isApple, seal, unb64u } from "../src/push";
import { parsePlays } from "../src/livewhy";
let n = 0, bad = 0; const ok = (c: unknown, m: string, x?: unknown) => { n++; if (!c) { bad++; console.error("FAIL", m, x ?? ""); } }, is = (a: unknown, b: unknown, m: string) => ok(JSON.stringify(a) === JSON.stringify(b), m, a);

const T = (short: string, score: number) => ({ id: short, abbr: short, name: short, short, score, record: "", color: "#000000" });
const look = (away: number, home: number, clock: string, o: any = {}) => ({ state: "in", period: 4, clock, away: T("Suns", away), home: T("Mavericks", home), players: [{ id: "1", name: "Flagg", pts: 35 }, { id: "2", name: "Booker", pts: 28 }], why: { diff: [{ x: 0, y: 0 }] }, ...o }) as any;
const keys = (g: any) => alertsIn(g).map((a) => a.key).join();

{ // what rings
  const [a] = alertsIn(look(101, 100, "4:46")); is([a.title, a.body], ["Suns 101, Mavs 100", "5 minutes left. Flagg has 35."], "his pick: just the score, away team first");
  for (const [g, want, m] of [[look(101, 100, "5:01"), "", "not before 5 minutes"], [look(101, 100, "5:00"), "close", "at 5 minutes"], [look(105, 100, "3:00"), "close", "5 points"], [look(106, 100, "3:00"), "", "6 points"], [look(101, 100, "2:00"), "close", "2 minutes"], [look(101, 100, "1:59"), "", "too late to turn on"], [look(101, 100, "8.9"), "", "9 seconds left, seen on Dec 16"],
    [look(100, 100, "0.0"), "", "the break before overtime"], [look(110, 110, "5:00", { period: 5 }), "close", "overtime"], [look(80, 80, "3:00", { period: 3 }), "", "third quarter"], [look(101, 100, "4:00", { state: "post" }), "", "over"], [look(0, 0, "", { period: 0 }), "", "no clock"]] as [any, string, string][]) is(keys(g), want, m);
  const down = (y: number) => alertsIn(look(96, 97, "3:10", { why: { diff: [{ x: 900, y }, { x: 2700, y: 1 }] } }))[0]; is([down(25).historic, down(25).body], [true, "3 minutes left. The Suns were down 25."], "a comeback from 25"); is([down(-27).historic, down(-27).body], [true, "3 minutes left. The Mavs were down 27."], "the other way round"); ok(!down(24).historic, "24 is not"); is(alertsIn(look(96, 97, "43.7", { why: { diff: [{ x: 900, y: 26 }] } })).map((a) => a.body), ["Under a minute left. The Suns were down 26."], "a comeback may still ring in the last minute");
  const big = (pts: number, clock: string, period = 4) => keys(look(90, 112, clock, { period, players: [{ id: "9", name: "Wemby", pts }] })); is([big(45, "4:00"), big(44, "9:00"), big(47, "3:59"), big(46, "3:00", 3), big(50, "4:30", 5)], ["big:9", "", "", "big:9", ""], "45 points with time left");
  const w = alertsIn(look(103, 103, "4:58", { players: [{ id: "9", name: "Wemby", pts: 45 }] })); is([w[0].key, w[0].title, w[0].body], ["big:9", "Wemby has 45", "Suns 103, Mavs 103. 5 minutes left."], "45 points goes before the close finish");
  const C = { key: "close", clutch: true, historic: false, title: "", body: "" }, H = { ...C, historic: true }; is([wants(C, { clutch: 1, historic: 1 }, false), wants(C, { clutch: 1, historic: 0 }, true), wants(C, { clutch: 0, historic: 1 }, true), wants(H, { clutch: 0, historic: 1 }, false)], [false, true, false, true], "clutch only for a marked game, historic for any");
  const g = { id: "1", tv: [], home: T("a", 0), away: T("b", 0) } as any, td = (pick: boolean, taps: any = {}) => ({ picks: new Map([["1", { pick, score: 60 }]]), taps: new Map([["1", taps]]) }) as any; is([markedFor(g, td(true), 8, "daston"), markedFor(g, td(true, { daston: -1 }), 8, "daston"), markedFor(g, td(false, { daston: 1 }), 8, "daston"), markedFor(g, td(false), 8, "daston")], [true, false, true, false], "the ball: our pick, turned off, turned on, never marked");
}
{ // whole real game, looked at after every play: a 13-point game that never got close late
  const { espn } = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), evs = parsePlays(espn, "18"), pts = new Map<string, number>(), diff: any[] = []; let rang = 0;
  for (const e of evs) { if (e.pts) pts.set(e.who, (pts.get(e.who) ?? 0) + e.pts); diff.push({ x: e.t, y: e.home - e.away }); rang += alertsIn(look(e.away, e.home, e.clock, { period: e.period, players: [...pts].map(([id, p]) => ({ id, name: id, pts: p })), why: { diff } })).length; }
  ok(evs.length > 400 && rang === 0, "nothing rings in a game that wasn't close", rang);
}
(async () => {
  { // the example in RFC 8291, section 5
    const d = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", pub = unb64u("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8"), jwk = { kty: "EC", crv: "P-256", d, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)) }, P = { name: "ECDH", namedCurve: "P-256" };
    const sk = { publicKey: await crypto.subtle.importKey("raw", pub, P, true, []), privateKey: await crypto.subtle.importKey("jwk", jwk, P, false, ["deriveBits"]) } as any;
    is(b64u(await seal({ p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" }, "When I grow up, I want to be a watermelon", { keys: sk, salt: unb64u("DGv6ra1nlYgDCS1FRnbzlw") })),
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN", "the standard's own example comes out the same");
    ok(isApple("https://web.push.apple.com/QABC") && ["http://web.push.apple.com/x", "https://web.push.apple.com.evil.com/x", "https://evil.com/.push.apple.com", "https://web.push.apple.com:8443/x", "https://a@web.push.apple.com/x", "x"].every((u) => !isApple(u)), "only Apple's address");
  }
  const db = new DatabaseSync(":memory:"), stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => db.prepare(sql).run(...a) });
  const env = { DB: { prepare: (q: string) => stmt(q), batch: async (l: any[]) => { for (const s of l) await s.run(); } } } as any; db.exec("CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT, at INTEGER)");
  const phone = createECDH("prime256v1"); phone.generateKeys(); const E = "https://web.push.apple.com/one", k = { p256dh: phone.getPublicKey().toString("base64url"), auth: b64u(new Uint8Array(16)) };
  let answer = 201; const posts: { url: string; h: any }[] = [], id = "401900001", tip = "2026-12-29T00:00:00Z"; let clock = "4:40", score = [101, 100], pts = "35", detail = "4:40 - 4th", fetches = 0;
  const comp = (sum: boolean) => ({ date: tip, status: { type: { state: "in", shortDetail: detail }, period: 4, displayClock: clock }, competitors: [["away", "21", "Suns", 0], ["home", "6", "Mavericks", 1]].map(([homeAway, tid, s, i]: any) => ({ homeAway, team: { id: tid, abbreviation: s, displayName: s, shortDisplayName: s, color: "1d428a" }, records: [{ type: "total", summary: "5-25" }], score: String(score[i]) })), ...(sum ? {} : { broadcasts: [] }) });
  const net = (async (u: string, o: any) => { if (isApple(u)) { posts.push({ url: u, h: o.headers }); return new Response(null, { status: answer }); } fetches++; return Response.json(u.includes("scoreboard") ? { events: [{ id, date: tip, competitions: [comp(false)] }] } : { header: { id, competitions: [comp(true)] }, plays: [], boxscore: { players: [{ team: { id: "6" }, statistics: [{ labels: ["MIN", "PTS"], athletes: [{ athlete: { id: "9", displayName: "Cooper Flagg" }, stats: ["36", pts] }] }] }] } }); }) as any;
  const call = async (b: any, who = "daston") => { const r = await alertRoute(new Request("https://x/api/alerts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }), env, who, net); return { s: r.status, ...((await r.json()) as any) }; };
  let t = Date.parse("2026-12-29T02:12:00Z"); const tick = (mins = 1) => { t += mins * 60_000; return alertTick(env, new Date(t), net); }, texts = () => db.prepare("SELECT key, title, body FROM alerts_sent ORDER BY at").all() as any[];

  is([await alertTick(env, new Date(t), net), fetches, (await call({ endpoint: E })).s, await alertPanel(env)], [0, 0, 404, null], "switched off: no page, no reading, no alerts");
  db.exec("INSERT INTO jobs_settings VALUES ('alerts','on')"); is([await tick(), fetches], [0, 0], "nobody has turned it on: ESPN isn't asked");
  is((await call({ endpoint: "https://evil.com/x", keys: k, clutch: true })).s, 400, "a made-up address is refused"); is((await call({ endpoint: E, keys: { p256dh: "x", auth: "y" }, clutch: true })).s, 400, "and made-up keys");
  answer = 403; is([(await call({ endpoint: E, keys: k, clutch: true })).s, (await call({ endpoint: E })).clutch], [502, false], "a phone Apple refuses is not shown as on"); answer = 201; posts.length = 0;
  is(await call({ endpoint: E, keys: k, clutch: true, historic: false }), { s: 200, clutch: true, historic: false }, "turned on"); is(posts.length, 1, "with one alert to prove it works"); is((await call({ endpoint: E })).clutch, true, "remembered"); is((await call({ endpoint: E }, "deanna")).clutch, false, "each person has their own");
  { const h = posts[0].h, [, tok, pub] = /^vapid t=(.+), k=(.+)$/.exec(h.authorization)!, [a, b, s] = tok.split("."), key = await crypto.subtle.importKey("raw", unb64u(pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]), c = JSON.parse(Buffer.from(b, "base64url").toString());
    ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, unb64u(s), new TextEncoder().encode(`${a}.${b}`)) && c.aud === "https://web.push.apple.com" && c.exp * 1000 - Date.now() < 86_400_000, "signed the way Apple checks it", c); await call({ endpoint: E, keys: k, clutch: true, historic: true }); is(posts.length, 1, "changing a switch doesn't ring"); await call({ endpoint: E, keys: k, clutch: true, historic: false }); }

  is(await tick(), 0, "an unmarked game stays quiet"); db.exec("CREATE TABLE game_taps (event_id TEXT, who TEXT, night TEXT, tap INTEGER, late_tap INTEGER, at TEXT)"); db.exec(`INSERT INTO game_taps VALUES ('${id}','daston','20261228',1,0,'')`);
  await sawGame(env, "daston", id, t + 50_000); is(await tick(), 0, "nor does one that is open on the phone"); is(await tick(3), 1, "a marked game in clutch time rings"); is(texts(), [{ key: "close", title: "Suns 101, Mavs 100", body: "5 minutes left. Flagg has 35." }], "with the score");
  is([await tick(), await tick(20)], [0, 0], "once"); ok(posts.slice(1).every((p) => p.h.authorization === posts[1].h.authorization && p.h.ttl === "180"), "the same signature is used again, and a late alert is dropped");
  score = [90, 112]; pts = "46"; is(await tick(), 0, "46 points: that switch is off"); await call({ endpoint: E, keys: k, clutch: true, historic: true }); is(await tick(), 1, "and now on"); is(texts()[1].title, "Flagg has 46", "his name and points");
  db.exec("DELETE FROM alerts_sent"); score = [101, 100]; is([await tick(), texts().map((x) => x.key), await tick(5)], [1, ["big:9"], 0], "45 points and a close finish together ring once");
  db.exec("DELETE FROM alerts_sent"); const two = await Promise.all([alertTick(env, new Date(t + 60_000), net), alertTick(env, new Date(t + 60_000), net)]); is(two[0] + two[1], 1, "two runs at once ring once");
  db.exec("DELETE FROM alerts_sent"); answer = 410; await tick(30); is(db.prepare("SELECT COUNT(*) c FROM alert_phones").get(), { c: 0 }, "a phone that turned alerts off in Settings is forgotten"); answer = 201;
  await call({ endpoint: E, keys: k, clutch: true, historic: true }); await call({ endpoint: E, keys: k, clutch: false, historic: false }); is(db.prepare("SELECT COUNT(*) c FROM alert_phones").get(), { c: 0 }, "both switches off: nothing is kept");
  const pan = (await alertPanel(env))!; ok(pan.html.includes("Clutch time") && !pan.html.includes("jwk") && !/"d":/.test(pan.script), "the page has the public key only");
  console.log(bad ? `${bad} of ${n} FAILED` : `${n}/${n} passed`); process.exit(bad ? 1 : 0);
})();
