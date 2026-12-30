/**
 * Moves around the site in a real browser and fails if a page reloads, loses its place, keeps working after it is left, or drops a tap or an answer (src/app.ts).
 *   npm run check:app      (draws the pages first; BROWSER=webkit for Safari's engine)
 *   node scripts/app-check.mjs /tmp/tap-pages "last night"      (only the checks with that in their name)
 *   node scripts/app-check.mjs /tmp/tap-pages --part=1/4        (a quarter of them: scripts/page-checks.mjs runs the four side by side)
 * The pages are the ones scripts/tap-pages.ts draws from saved test data, served here with a stand-in for the live updates, the taps and one slow answer.
 */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { engine, launch } from "./browser.mjs";
import { rules } from "./pages-server.mjs";

/** Where a game's row is tapped: on the team's name. In its middle may stand an injured player, who opens his own card. */
const EDGE = { position: { x: 20, y: 20 } };
const dir = process.argv[2] ?? "/tmp/tap-pages", file = (n) => readFileSync(`${dir}/${n}.html`, "utf8");
const board = (h) => /<div id="live"[^>]*>([\s\S]*?)<\/div>(?:<a class="nx rl"[^>]*>(?:(?!<\/a>)[\s\S])*<\/a>)?<section class="last"/.exec(h)[1];
const P = { "/": file("home"), "/news": file("news"), "/news/happened": file("news-happened"), "/news/hurt": file("news-hurt"), "/news/said": file("news-said"), "/hurt": file("hurt"), "/offline": file("offline/index"), "/ask": file("ask"), "/stats": file("stats"), "/stats/teams": file("teams"), "/stats/players": file("players"), "/stats/awards": file("awards"), "/stats/with": file("with"), "/stats/changed": file("changed"), "/stats/rim": file("rim"), "/award/mvp": file("award"), "/charts": file("charts"), "/player/5041939": file("player"), "/team/det": file("team"), "/team/dal": file("teamtwo"), "/brief": file("brief"), "/history": file("history"), "/account": file("account"), "/account/friends": file("accountfriends"), "/q/1": file("answer") };
const WEEK = JSON.parse(readFileSync(`${dir}/week.json`, "utf8"));
const game = file("live").replace('data-src="x"', 'data-src="/api/live/game/1"');
let noweek = false, grow = "", told = [], asks = [], hits = [], taps = [], build = "v1", down = false, signedOut = false, finish = null, slow = 0, script = null, icon = false, worker = "", hang = false, whose = "daston", extra = "", posts = [], starts = [], ends = "running";
const server = createServer((req, res) => {
  const u = new URL(req.url, "http://x"), path = u.pathname; hits.push(path + u.search); if (down) return req.socket.destroy(); if (hang) return;
  res.setHeader("connection", "close"); // a kept connection that is then cut seems to crash the network part of Safari's engine on Linux ("WebKit encountered an internal error", every request at once), a part no iPhone has. "opened with no signal" failed 70 of 180 tries with kept ones and none of 180 for that reason without (Dec 30 2026)
  const send = (body, type = "text/html", more = {}) => { res.writeHead(200, { "content-type": type, ...(type === "text/html" ? { "x-who": whose, ...rules(dir, String(body)) } : {}), ...more }); res.end(body); };
  if (path === "/api/live/week") return noweek ? (res.writeHead(500), res.end()) : send(JSON.stringify(WEEK), "application/json");
  if (path === "/sw.js" && worker) return send(readFileSync(`${dir}/${worker}`, "utf8"), "text/javascript", { "cache-control": "no-cache" });
  if (path === "/login" && req.method === "POST") posts.push(path); if (path === "/login" || path === "/logout") { res.writeHead(302, { location: "/" }); return res.end(); }
  if (path === "/account/friends/link" && req.method === "POST") { posts.push(path); res.writeHead(303, { location: "/account/friends" }); return res.end(); }
  if (path === "/f/mark.png") return send("x", "image/png");
  if (path === "/api/live/board") return send(extra + (WEEK[u.searchParams.get("day")] ?? board(P["/"])), "text/html", { "x-build": build });
  if (path.startsWith("/api/live/game/")) return send(/<div id="live"[^>]*>([\s\S]*?)<\/div><\/main>/.exec(game)[1].replace(/<p class="src">/, `${grow}$&`), "text/html", { "x-build": build });
  if (path === "/api/phone") { let b = ""; req.on("data", (d) => (b += d)); return req.on("end", () => { told.push(JSON.parse(b)); res.writeHead(204); res.end(); }); }
  if (path === "/api/taps") { let b = ""; req.on("data", (d) => (b += d)); return req.on("end", () => { taps.push(JSON.parse(b)); send("{}", "application/json"); }); }
  if (path === "/api/live/ask") { let b = ""; req.on("data", (d) => (b += d)); return req.on("end", () => { asks.push(JSON.parse(b)); setTimeout(() => send(JSON.stringify({ html: `<p class="aq">${asks.at(-1).q}</p><p class="ab">An answer.</p><ul class="al"><li>A point.</li></ul>` }), "application/json"), 150); }); }
  if (path === "/api/chat") return send(`{"rid":"r"}`, "application/json");
  if (path === "/api/chat/events" && u.searchParams.get("state")) return ends ? send(JSON.stringify({ status: ends, id: 1, qid: 1 }), "application/json") : (res.writeHead(404), res.end());
  if (path === "/api/chat/events") { res.writeHead(200, { "content-type": "text/event-stream" }); const w = (e) => res.write(`data: ${JSON.stringify(e)}\n\n`); if (script) return script(w, res); w({ t: "snap", text: "First half. ", run: { model: "", who: "Daston" } }); finish = () => { w({ t: "text", d: "Second half." }); w({ t: "done", id: 1, qid: 1 }); res.end(); }; return; }
  if (path === "/auth/google" && req.method === "POST") { let b = ""; req.on("data", (d) => (b += d)); return req.on("end", () => { const d = JSON.parse(b); starts.push(d); send(JSON.stringify(d.ready ? { ok: true } : { to: `/auth/there?back=${encodeURIComponent(d.back)}` }), "application/json"); }); }
  if (path === "/auth/there") { P["/"] = file("home"); res.writeHead(302, { location: u.searchParams.get("back") }); return res.end(); }
  if (path.startsWith("/api/")) { res.writeHead(404); return res.end(); }
  if (signedOut) return send(`<!doctype html><title>Sign in</title><style>@view-transition{navigation:auto}</style><main><h1 id="signin">Sign in</h1></main>`);
  const h = path.startsWith("/game/") ? game : P[path]; if (!h) { res.writeHead(404, { "content-type": "text/html" }); return res.end("<h1>Nothing here</h1>"); }
  setTimeout(() => send((icon ? h.replaceAll("(display-mode:standalone)", " all ") : h).replace('name="build" content="dev"', `name="build" content="${build}"`)), slow);
});
await new Promise((r) => server.listen(0, r)); const BASE = `http://localhost:${server.address().port}`;

const browser = await launch(); let n = 0, bad = 0;
let wrong = []; const ok = (c, m, x = "") => { n++; if (!c) wrong.push(`${m} ${x}`); };
/** Waits for something to be over, for up to 4 seconds: GitHub's machine draws slower than a phone. */
const soon = async (f) => { for (let i = 0; i < 80; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 50)); } return false; };
/** One visit: a phone, opened on a page, marked so that a reload is noticed. */
async function visit(path = "/", o = {}) {
  hits = []; taps = []; build = "v1"; down = signedOut = false; finish = script = null; slow = 0; worker = o.worker ?? ""; hang = false; whose = "daston"; extra = ""; posts = []; ends = "running"; icon = !!o.icon; // opened from the home screen, which Chromium can't pretend
 
  const ctx = await browser.newContext({ viewport: { width: 390, height: 740 }, hasTouch: true, reducedMotion: o.motion ? "no-preference" : "reduce" }), p = await ctx.newPage(), errors = []; p.setDefaultTimeout(engine === "webkit" ? 15000 : 5000);
  p.on("pageerror", (e) => { if (!/^(TypeError: )?Load failed|^\/localhost:\S+( due to access control checks\.)?$|ViewTransition opt-in disabled$/.test(e.message)) errors.push(e.message); }); if (o.clock) await p.clock.install(); // Safari's engine calls every request cut off by a lost signal an error of the page; Chromium does the same when a full load goes from a page with the browser's own fade to one without it (`topColor`), even between two empty pages, and src/phone.ts leaves it out too
  // his iPhone: a clock 62 px tall, and an innerHeight 15 px short of the page's real area (measured on his recording, Dec 28 2026)
  if (o.icon) { const c = await ctx.newCDPSession(p); await c.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 62, bottom: 34 } }); await p.addInitScript(() => Object.defineProperty(window, "innerHeight", { get: () => document.documentElement.clientHeight - 15 })); }
  await p.goto(BASE + path); await p.evaluate(() => { window.same = true; });
  const t = { p, errors, tab: (name) => p.click(`.tabs a:has-text("${name}")`), at: async (path) => { await p.waitForFunction((x) => location.pathname + location.search === x && !document.querySelector("#load.on"), path, { timeout: 4000 }).catch(() => {}); return (await p.evaluate(() => location.pathname + location.search)) === path; }, same: () => p.evaluate(() => window.same === true), y: () => p.evaluate(() => Math.round(scrollY)), on: () => p.evaluate(() => [...document.querySelectorAll(".tabs .on")].map((a) => a.textContent).join()), done: async () => { ok(!errors.length, `${path}: no errors on the page`, errors.join("; ")); await ctx.close(); } };
  return t;
}

/** The no-signal worker is there and has saved home and its own page. */
const has = async (p, what, tries = 100) => { for (let i = 0; i < tries; i++) { if (await p.evaluate(what)) return; await p.waitForTimeout(50); } throw Error("never saved"); };
const kept = (p) => has(p, async () => !!navigator.serviceWorker.controller && !!(await caches.match("/")) && !!(await caches.match("/offline")));

/** Slides over the award graph and every stat's chart, then taps a name twice. */
const finger = async (width) => {
  for (const path of ["/award/mvp", "/player/5041939", "/team/dal"]) {
    const t = await visit(path), { p } = t, award = path.startsWith("/award"), name = `${path} at ${width}`; await p.setViewportSize({ width, height: 740 });
    const svg = p.locator(award ? ".ac svg:visible" : ".gw>div:not([hidden]) .ls svg:visible"), words = () => p.evaluate(() => document.querySelector("main").innerText), over = () => p.textContent(award ? ".awd" : ".gw>div:not([hidden]) .rd"), where = () => p.evaluate(() => [...document.querySelectorAll("main *:not(svg *)")].filter((e) => !e.closest(".rd,.awd,.slim")).map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height].map((v) => Math.round(v * 2)); }).join());
    const hold = async (most = 3) => {
      await svg.evaluate((e) => e.scrollIntoView({ block: "center" })); await p.waitForTimeout(80); const b = await svg.boundingBox(), y = b.y + b.height / 2, was = [await words(), await where()], said = new Set(); await p.mouse.move(b.x + 60, y); await p.mouse.down();
      for (const k of [0.2, 0.4, 0.6, 0.75]) { await p.mouse.move(b.x + b.width * k, y); said.add(await over()); if (await where() !== was[1]) ok(false, `${name}: the page stays put under a finger`, k); const right = await p.evaluate(() => Math.max(0, ...[...document.querySelectorAll(".hl text")].filter((x) => x.style.opacity !== "0").map((x) => x.getBoundingClientRect().right))); if (right > width) ok(false, `${name}: nothing is cut off`, right); }
      await p.mouse.up(); ok(said.size >= most && ![...said].some((x) => /undefined|NaN|null/.test(x)), `${name}: sliding reads different days`, [...said].join(" | ")); ok(await words() === was[0] && await where() === was[1] && !await p.locator(".hl").count(), `${name}: letting go puts it back`);
    };
    // on a player's page two rows of charts share one place: his career (two seasons here), then this season
    const go = p.locator(".gp [data-go]"), career = await go.count() > 0; await hold(career ? 2 : 3);
    if (award) {
      const was = [await words(), await where()], tag = p.locator(".ac svg:visible > .e").nth(1), real = (l) => l.evaluate((e) => { const { x, y, width, height } = e.getBoundingClientRect(); return { x, y, width, height }; }) /* boundingBox() is wrong for words in a drawing in Safari's engine: 256 px off on this page */, b = await real(tag), tap = (r) => p.mouse.click(r.x + 15, r.y + r.height / 2);
      await tap(b); ok(/peaked at|season high/.test(await over()) && await p.locator(".solo").count() === 1 && await where() === was[1], `${name}: a tap on a name leaves only his line`, await over()); await hold(); ok(await p.locator(".solo").count() === 1, `${name}: and he is still there after a slide`);
      await tap(await real(p.locator(".solo .one > .e"))); ok(await words() === was[0] && !await p.locator(".solo").count(), `${name}: a second tap undoes it`);
    } else for (const mode of career ? ["c", "g"] : [""]) {
      if (career) { const h = await p.evaluate(() => document.body.scrollHeight); await p.locator(`[data-go=${mode}]`).click(); ok(await p.evaluate(() => document.body.scrollHeight) === h, `${name}: Career and This season take the same room`); }
      const chips = p.locator(".cs button:visible"), n = await chips.count(); ok(n > 9, `${name}: its stats are there ${mode}`, n); for (let i = mode === "g" ? 0 : 1; i < n; i++) { await chips.nth(i).click(); await hold(mode === "c" ? 2 : 3); }
      if (mode === "g") { await p.locator("[data-go=c]").click(); await chips.first().click(); await p.locator("[data-go=g]").click(); ok(await p.locator(".cs [aria-pressed=true]").textContent() === "Points", `${name}: DARKO gives way to points in this season's games`); await p.locator("[data-go=c]").click(); ok(await p.locator(".cs [aria-pressed=true]").textContent() === "DARKO", `${name}: and is back with his career`); }
    }
    await t.done();
  }
};

const tests = {
  /** Watched on every frame, with motion on: names on an award graph slid through each other between two days, and the first touch drew the line at the page's left edge (his recording, Dec 29 2026). */
  async "an award graph under a finger, frame by frame"() {
    for (const width of [390, 320]) {
      const t = await visit("/award/mvp", { motion: true }), { p } = t; await p.setViewportSize({ width, height: 740 }); const b = await p.locator(".ac svg:visible").evaluate((e) => { e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
      await p.evaluate(() => { window.seen = { n: 0, over: [], far: [] }; const look = () => { const g = document.querySelector(".hl"); if (g) { window.seen.n++; const s = g.closest("svg"), left = Math.min(...[...s.querySelectorAll(":scope>path")].map((e) => e.getBoundingClientRect().left)), line = g.querySelector(".cur").getBoundingClientRect(); if (line.x + line.width / 2 < left - 3) window.seen.far.push(Math.round(left - line.x)); const T = [...g.querySelectorAll("text.e")].filter((e) => +getComputedStyle(e).opacity > .05).map((e) => [e.textContent, e.getBoundingClientRect().y]); for (const [i, x] of T.entries()) for (const y of T.slice(i + 1)) if (Math.abs(x[1] - y[1]) < 14) window.seen.over.push(`${x[0]} on ${y[0]}`); } requestAnimationFrame(look); }; look(); });
      const y = b.y + b.height / 2; await p.mouse.move(b.x + b.width * .3, y); await p.mouse.down(); await p.waitForTimeout(400); for (const way of [1, -1, 1]) for (let i = 0; i <= 24; i++) { await p.mouse.move(b.x + b.width * (way > 0 ? .1 + i * .03 : .82 - i * .03), y); await p.waitForTimeout(25); } await p.waitForTimeout(200); await p.mouse.up();
      const { n, over, far } = await p.evaluate(() => window.seen); ok(n > 40, `at ${width}: the frames were seen`, n); ok(!over.length, `at ${width}: no name is ever on another`, `${over.length} times: ${[...new Set(over)].slice(0, 4).join("; ")}`); ok(!far.length, `at ${width}: the line starts under the finger`, far.join()); await t.done();
    }
  },
  /** Every page has the same bar at the bottom: a page's own rule for its rows once drew a second line over the tab you are on (Deanna, Dec 29 2026). */
  async "the bar is the same everywhere"() {
    const bar = (path) => visit(path).then(async (t) => { const s = await t.p.evaluate(() => [...document.querySelectorAll(".nav, .tabs, .tabs a")].map((e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return [c.borderWidth, c.position, c.padding, c.backgroundColor, c.boxShadow, r.x, r.y, r.width, r.height].join(" "); })); await t.done(); return s; });
    const same = (a, b) => a.length === 6 && a.join() === b.join(), home = await bar("/"); ok(home.slice(2).every((x) => x.startsWith("0px static")), "home: no line of its own on a tab", home.join(" | "));
    for (const path of ["/news", "/stats", "/ask", "/player/5041939", "/team/det"]) { const b = await bar(path); ok(same(home, b), `${path}: as on home`, b.join(" | ")); }
  },
  /** The name that comes back on home (src/comeback.ts), watched on every frame: it needs a real push up, moves with the page, and settles onto the real heading with nothing jumping. */
  async "the name comes back"() {
    const t = await visit("/", { motion: true, icon: true }), { p } = t, cdp = await p.context().newCDPSession(p), T = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 150, y }] });
    const drag = async (dy, ms = 16, k = 20) => { const y = dy > 0 ? 100 : 620, s = Math.sign(dy) * 16; await T("touchStart", y); await T("touchMove", y + s); for (let i = 1; i <= k; i++) { await T("touchMove", y + s + dy * i / k); if (ms) await p.waitForTimeout(ms); } }, lift = async () => { await T("touchEnd"); await p.waitForTimeout(400); };
    const out = () => p.evaluate(() => { const r = document.getElementById("name").getBoundingClientRect(); return Math.max(0, Math.round(r.bottom - document.getElementById("clock").offsetHeight)); }), down = async () => { await p.evaluate(() => { scrollTo(0, 0); }); await p.waitForTimeout(150); await p.evaluate(() => scrollTo(0, 700)); await p.waitForTimeout(400); }, snap = async () => (await p.screenshot({ clip: { x: 0, y: 0, width: 250, height: 128 } })).toString("base64");
    await p.waitForTimeout(500); const plain = await snap(), full = await p.evaluate(() => document.getElementById("name").offsetHeight); await p.evaluate(() => { document.getElementById("track").style.visibility = "visible"; }); ok(await snap() === plain, "the copy is the heading to the pixel"); await p.evaluate(() => { document.getElementById("track").style.visibility = ""; });
    for (const d of [8, 100, 200]) { await down(); await drag(d); await lift(); ok(await out() === 0, `scrolling up ${d} brings nothing`, await out()); }
    await down(); for (let i = 0; i < 4; i++) { await drag(130); await lift(); await drag(-60); await lift(); } ok(await out() === 0, "nor does reading up and down a few times", await out());
    await down(); await drag(272, 30, 34); const half = await out(); ok(half > 0 && half < full, "after a long push it follows the thumb", half); await lift(); ok([0, full].includes(await out()), "and finishes the move when let go", await out());
    await down(); await drag(320); await lift(); ok(await out() === full, "a long push brings all of it", await out()); await p.evaluate(() => { window.dispatchEvent(new Event("online")); }); await p.waitForTimeout(1900); ok(await out() === full, "a refresh of the scores leaves it there"); await drag(-30); await T("touchEnd"); await p.waitForTimeout(400); await drag(-90); await lift(); ok(await out() === 0, "scrolling down sends it off", await out());
    for (const [how, ms, k] of [["slowly", 16, 30], ["in a flick", 0, 8]]) {
      await down(); await drag(320); await lift(); await p.evaluate(() => { window.seen = []; const f = () => { if (!window.seen) return; const n = document.getElementById("name").getBoundingClientRect().top, h = document.querySelector("#live .top").getBoundingClientRect().top, c = document.getElementById("clock").offsetHeight; seen.push([scrollY, n, h, c]); requestAnimationFrame(f); }; f(); });
      for (let i = 0; i < 6 && await p.evaluate(() => scrollY > 0); i++) { await drag(Math.min(320, 20 + await p.evaluate(() => scrollY)), ms, k); await T("touchEnd"); await p.waitForTimeout(ms ? 30 : 250); } await p.waitForTimeout(600);
      const [n, jump, gap] = await p.evaluate(() => { const s = window.seen; window.seen = null; let j = 0; for (let i = 1; i < s.length; i++) j = Math.max(j, Math.abs(s[i][1] - s[i - 1][1]) - Math.abs(s[i][0] - s[i - 1][0])); return [s.length, j, Math.max(...s.map((x) => Math.abs(x[1] - Math.max(x[2], x[3]))))]; });
      ok(n > 20 && jump < 1 && gap < 1, `going to the top ${how}, it stays put until the heading reaches it, then moves as one`, [n, jump, gap]); ok(await p.evaluate(() => scrollY) === 0 && await snap() === plain, `and the top looks as it did (${how})`);
    }
    await drag(200); await T("touchEnd"); await p.waitForTimeout(2200); await down(); await drag(320); await lift(); await p.evaluate(() => scrollTo(0, 2)); await p.waitForTimeout(300); ok(await p.evaluate(() => { const [a, b] = ["#name", "#live .top"].map((q) => document.querySelector(q).getBoundingClientRect().top); return Math.abs(a - b); }) < 1, "after a pull to refresh it still knows where the heading is"); await p.evaluate(() => scrollTo(0, 30)); await p.waitForTimeout(200); await t.tab("News"); await t.at("/news"); await p.waitForTimeout(500); ok(await p.locator("#track").count() === 0, "it stays behind on home"); await t.tab("Games"); await t.at("/"); await p.waitForTimeout(500); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200); ok(!t.errors.length, "no errors", t.errors.join()); await p.context().close();
    const s = await visit("/", { motion: true }); await s.p.evaluate(() => scrollTo(0, 700)); await s.p.waitForTimeout(200); await s.p.evaluate(() => scrollTo(0, 200)); await s.p.waitForTimeout(200); ok(await s.p.evaluate(() => getComputedStyle(document.getElementById("track")).visibility) === "hidden", "in a browser it isn't there"); await s.p.context().close();
  },
  /** Home is loaded again while its scores are on their way: they land in the copy that was just put away, which has no place on the screen to measure (his iPhone, Dec 30 2026). Then the same after leaving for News, and home still knows its heading when it is back. */
  async "scores that come after home was left"() {
    const t = await visit("/", { icon: true }), { p } = t; await p.waitForTimeout(500); let held = []; await p.route("**/api/live/board*", (r) => { held.push(r); });
    const ask = async () => { held = []; await p.evaluate(() => { window.old = document.getElementById("live"); window.landed = 0; new MutationObserver(() => { landed++; }).observe(old, { childList: true }); window.dispatchEvent(new Event("online")); }); ok(await soon(() => held.length > 0), "the scores are on their way"); };
    const land = async (m) => { extra = "<i hidden></i>"; for (const r of held) await r.continue().catch(() => {}); ok(await soon(() => p.evaluate(() => landed > 0)), `${m}: they landed`); ok(await p.evaluate(() => !old.isConnected), `${m}: in the copy put away`); await p.waitForTimeout(100); ok(!t.errors.length, `${m}: nothing breaks`, t.errors.join()); t.errors.length = 0; };
    await ask(); await t.tab("Games"); ok(await soon(() => p.evaluate(() => !old.isConnected)), "home was loaded again"); await land("home again");
    await ask(); await t.tab("News"); await t.at("/news"); await land("on News"); await p.unroute("**/api/live/board*"); await t.tab("Games"); await t.at("/"); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const [a, b] = ["#name", "#live .top"].map((q) => document.querySelector(q).getBoundingClientRect().top); return Math.abs(a - b); }) < 1, "back on home it knows where the heading is"); await t.done();
  },
  /** A page with a colored top, pulled down: the color goes on up to the clock (`#over`, src/app.ts), and nothing of it shows when the page is at rest. */
  async "a colored top pulled down"() {
    for (const path of ["/ask", ...Object.keys(P).filter((x) => /^\/(player|team)\//.test(x))]) {
      const t = await visit(path, { icon: true }), { p } = t, at = async (y, x = 20) => (await p.screenshot({ clip: { x, y, width: 6, height: 6 } })).toString("base64"), pull = (d) => p.evaluate((d) => { document.querySelector("main").style.transform = d ? `translateY(${d}px)` : ""; }, d);
      await p.waitForTimeout(300); const whole = async () => (await p.screenshot({ animations: "disabled" })).toString("base64"), color = await at(20), rest = await whole();
      await p.evaluate(() => { document.getElementById("over").style.display = "none"; }); ok(await whole() === rest, `${path}: at rest it can't be seen`); await p.evaluate(() => { document.getElementById("over").style.display = ""; });
      await pull(140); ok(await at(90) === color && await at(130, 340) === color, `${path}: no white band when it is pulled down`); await pull(0); await p.context().close();
    }
    const t = await visit("/", { icon: true }); ok(await t.p.evaluate(() => getComputedStyle(document.getElementById("over")).display) === "none", "a white page has none"); await t.p.click('.tabs a:has-text("Ask")'); await t.at("/ask"); ok(await t.p.evaluate(() => getComputedStyle(document.getElementById("over")).display) === "block", "and it comes with the page"); await t.p.goBack(); await t.at("/"); ok(await t.p.evaluate(() => getComputedStyle(document.getElementById("over")).display) === "none", "and goes with it"); await t.p.context().close();
  },
  /** The iPhone asks what lies at the top, in the middle, and paints behind the clock from that (src/app.ts). It must be the solid strip on every frame, also while the name bar comes and goes. */
  async "the clock keeps its color"() {
    for (const path of ["/player/5041939", "/team/det"]) {
      const t = await visit(path, { icon: true, motion: true }), { p } = t; await p.waitForTimeout(300);
      await p.evaluate(() => { window.tops = new Set(); const color = getComputedStyle(document.getElementById("clock")).backgroundColor, f = () => { const e = document.elementFromPoint(195, 4), s = getComputedStyle(e); tops.add(e.id === "clock" && s.opacity === "1" && s.visibility === "visible" && s.backgroundColor === color ? "strip" : e.className || e.tagName); requestAnimationFrame(f); }; f(); });
      for (const y of [700, 0, 700, 30, 0]) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(260); if (y === 700) ok(await p.evaluate(() => { const b = document.querySelector(".slim b").getBoundingClientRect(); return b.top >= document.getElementById("clock").getBoundingClientRect().bottom - 1 && getComputedStyle(document.getElementById("clock"), ":after").display === "none"; }), `${path}: and it doesn't touch the name in the bar`); }
      const seen = await p.evaluate(() => [...tops].join()); ok(seen === "strip", `${path}: always the strip`, seen); await p.context().close();
    }
  },
  /** The strip behind the clock takes the next page's color before the slide starts, both ways, and a tap in between loses nothing. */
  async "the clock's color comes before the slide"() {
    const t = await visit("/player/5041939", { icon: true, motion: true }), { p } = t, color = () => p.evaluate(() => getComputedStyle(document.getElementById("clock")).backgroundColor), blue = await color();
    const watch = () => p.evaluate(() => { window.log = []; const f = () => { log.push([getComputedStyle(document.getElementById("clock")).backgroundColor, !!document.documentElement.dataset.go, location.pathname]); if (window.log.length < 90) requestAnimationFrame(f); }; f(); }), first = () => p.evaluate(() => { const i = log.findIndex((x) => x[1]), c = log[i]?.[0]; return { at: i, before: log.slice(0, i).filter((x) => x[0] === c).length, color: c, end: log.at(-1)[0] }; });
    await p.evaluate(() => { document.querySelector("main .hero").insertAdjacentHTML("afterend", '<a id="tonews" href="/news">News</a>'); }); await watch(); await p.locator("#tonews").click(); await t.at("/news"); await p.waitForTimeout(1600);
    const out = await first(); ok(out.at > 0 && out.before >= 2 && out.color !== blue && out.end === out.color, "leaving a player's page it is white before the slide", JSON.stringify(out));
    await p.evaluate(() => { document.querySelector("main").insertAdjacentHTML("afterbegin", '<a id="tohim" href="/player/5041939">Him</a>'); scrollTo(0, 0); }); await watch(); await p.locator("#tohim").click(); await t.at("/player/5041939"); await p.waitForTimeout(1600);
    const into = await first(); ok(into.at > 0 && into.before >= 2 && into.color === blue && into.end === blue, "opening one it is his team's color before the slide", JSON.stringify(into));
    await p.evaluate(() => { document.querySelector("main .hero").insertAdjacentHTML("afterend", '<a id="tonews" href="/news">News</a>'); document.querySelector("#tonews").click(); }); await p.waitForFunction(() => location.pathname === "/news"); await p.evaluate(() => { document.querySelector('.tabs a[href="/"]').click(); }); await t.at("/"); await p.waitForTimeout(700);
    ok(await p.evaluate(() => !!document.querySelector("#days") && !document.getElementById("clock").style.background) && await color() !== blue && await t.on() === "Games", "a tap before the slide goes where it says"); await p.goBack(); await t.at("/news"); await p.waitForTimeout(500); ok(await p.locator(".ft").count() === 3 && await t.same(), "and going back still works"); await t.done();
  },
  /** Text that got onto a page as code, in spite of the escaping: it must not run on a tap either, and the page's own script still must (found in the review of Dec 29 2026). */
  async "a script that isn't ours never runs"() {
    const was = P["/news"]; P["/news"] = was.replace(/(<main[^>]*>)/, '$1<script data-page>window.bad=1</script><script data-page nonce="guess">window.bad=2</script><img src="/f/none" onerror="window.bad=3">');
    try { const t = await visit("/"), { p } = t; await p.locator('.tabs a[href="/news"]').click(); await t.at("/news"); await p.waitForTimeout(600);
      ok(P["/news"] !== was && await p.locator('main img[src="/f/none"]').count() === 1, "the planted text is on the page"); ok(await p.evaluate(() => window.bad === undefined), "after a tap", await p.evaluate(() => window.bad)); ok(await t.same(), "and the page didn't reload"); await p.context().close();
      const s = await visit("/news"); await s.p.waitForTimeout(400); ok(await s.p.evaluate(() => window.bad === undefined), "opened directly"); await s.p.context().close();
    } finally { P["/news"] = was; }
  },
  /** Pull to refresh (src/motion.ts): one small ball, one fetch, and the page back where it was. */
  async "pull to refresh"() {
    const t = await visit("/", { motion: true }), { p } = t, cdp = await p.context().newCDPSession(p), T = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const drag = async (x, y, dx, dy) => { await T("touchStart", x, y); for (let i = 1; i <= 8; i++) await T("touchMove", x + dx * i / 8, y + dy * i / 8); }, still = () => p.evaluate(() => !document.querySelector("main").style.transform && !document.querySelector(".pull")), board = () => hits.filter((h) => h.startsWith("/api/live/board")).length;
    await p.waitForTimeout(400); hits = []; await drag(150, 140, 0, 160); ok(!await still() && await p.locator(".pull").count() === 1, "the ball follows the thumb"); await T("touchEnd"); await p.waitForTimeout(500); ok(board() === 1, "letting go asks for the scores once", board()); await p.waitForTimeout(1100); ok(await still(), "and the page goes back");
    hits = []; await drag(150, 140, 0, 40); await T("touchEnd"); await p.waitForTimeout(400); ok(!board() && await still(), "a short pull does nothing"); await drag(150, 140, 120, 30); ok(await still(), "a sideways swipe does nothing"); await T("touchEnd"); await drag(8, 140, 0, 160); ok(await still(), "nor does one from the edge"); await T("touchEnd"); await p.waitForTimeout(200);
    await p.evaluate(() => scrollTo(0, 200)); await drag(150, 300, 0, 60); ok(await still(), "nor does scrolling up from the middle of the page"); await T("touchEnd"); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
    down = true; await drag(150, 140, 0, 160); await T("touchEnd"); await p.waitForTimeout(1600); ok(await still() && await t.same(), "with no signal it closes and stays as it was"); down = false; ok(!t.errors.length, "no errors", t.errors.join()); await p.context().close();
  },
  /** src/motion.ts: each small animation runs once, for a real change, moves nothing beside it and leaves the page exactly as the server drew it. */
  async "small animations"() {
    for (const motion of [true, false]) {
      const how = motion ? "" : "Reduce Motion: ", t = await visit("/ask", { motion }), { p } = t, busy = () => p.evaluate(() => document.getAnimations().filter((a) => !(a instanceof CSSTransition)).length), spots = () => p.evaluate(() => [...document.querySelectorAll("#live .ongame, #live .pg, #live strong, #live .pt, #live h2")].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top + scrollY, r.width].map(Math.round); }).join("|"));
      const night = file("homelive"), again = () => p.evaluate(() => window.dispatchEvent(new Event("online")));
      await p.route(BASE + "/", (r) => r.fulfill({ contentType: "text/html", body: night.replace('name="build" content="dev"', 'name="build" content="v1"') })); await p.route("**/api/live/board*", (r) => r.fulfill({ contentType: "text/html", body: board(night), headers: { "x-build": "v1" } }));
      await p.goto(BASE + "/"); await p.waitForTimeout(500); ok(!await busy(), `${how}nothing moves when home opens`);
      await again(); await p.waitForTimeout(150); ok(!await busy(), `${how}nothing moves when nothing changed`);
      // a tap on an empty ball, and the one that takes it back
      const b = p.locator("#live [data-tap][aria-pressed=false]").first(), g = await b.evaluate((e) => e.closest(".vt").dataset.g), same = p.locator(`#live [data-g="${g}"] [data-tap]`), was = await spots();
      const quiet = async () => !await busy() && !await p.locator(".spark,.fly").count(), under = () => p.evaluate((g) => document.querySelector(`#live [data-g="${g}"]`).matches(".wa"), g);
      await b.click(); ok(!!await busy() === motion, `${how}the game ${motion ? "is carried to Watch" : "is under Watch, with nothing moving"}`); ok(await under() && await soon(quiet), `${how}once, and nothing is left behind`); await p.waitForTimeout(400); ok(!await busy(), `${how}and it stays over`);
      await same.click(); ok(await same.getAttribute("aria-pressed") === "false" && await soon(quiet) && was === await spots(), `${how}a second tap puts everything back where it was`);
      // a basket
      await p.waitForTimeout(1600); const id = await p.evaluate(() => { const s = document.querySelector('#live .ongame:has(a[href="/game/401900101"]) strong:not(.lo)'), id = /\d+$/.exec(document.querySelector("#live .ongame .rowgo").href)[0]; s.textContent = "103"; return id; });
      const top = p.locator('#live .ongame:has(a[href="/game/401900101"]) strong:not(.lo)'), place = await top.boundingBox(), rolled = () => p.evaluate(() => window.rolled);
      await p.evaluate(() => { window.rolled = 0; const l = document.getElementById("live"); new MutationObserver(() => { window.rolled = Math.max(window.rolled, l.querySelectorAll(".dg").length); }).observe(l, { childList: true, subtree: true }); }); /* counted in the page: on a slow machine it is over before it can be asked about */
      await again(); if (motion) await soon(rolled); else await p.waitForTimeout(300);
      ok(await rolled() === (motion ? 1 : 0), `${how}${motion ? "only the digit that changed rolls" : "the number just changes"}`, await rolled()); ok(Math.abs((await top.boundingBox()).x - place.x) < 1.5, `${how}the score stays in its place`);
      ok(await soon(async () => await top.innerHTML() === "105" && !await busy()), `${how}the score ends as plain text`, await top.innerHTML());
      await again(); await p.waitForTimeout(200); ok(!await busy(), `${how}and stays put on the next update`);
      await p.route(`**/game/${id}`, (r) => r.fulfill({ contentType: "text/html", headers: rules(dir, game), body: game.replace('name="build" content="dev"', 'name="build" content="v1"') })); await p.locator(`#live a[href="/game/${id}"]`).click(EDGE); await t.at(`/game/${id}`); await p.waitForTimeout(700);
      // the graph: put back to an earlier moment, then refreshed
      const cut = await p.evaluate(() => { const l = document.querySelectorAll("#live polyline"), full = l[0].getAttribute("points"); document.querySelectorAll("#live polyline").forEach((x) => x.setAttribute("points", x.getAttribute("points").trim().split(/\s+/).slice(0, -7).join(" "))); return full; });
      const end = () => p.evaluate(() => { const c = document.querySelector(".cv"), q = c.querySelector("polyline").getAttribute("points"), [x, y] = q.trim().split(/\s+/).at(-1).split(",").map(Number), m = c.querySelector(".lb"); return { q, off: Math.abs(parseFloat(m.style.left) * 3 - x) + Math.abs(parseFloat(m.style.top) - y) }; });
      await again(); await p.waitForTimeout(250); const mid = await end(); ok((mid.q !== cut) === motion && mid.off < 0.2, `${how}the graph ${motion ? "draws its newest part" : "is just there"}, her ball at its end`, mid.off); await soon(async () => (await end()).q === cut); const last = await end(); ok(last.q === cut && last.off < 0.2, `${how}and ends exactly as drawn`);
      await p.click("main .back"); await t.at("/"); await t.done();
    }
  },
  /** News after a day or two away (src/news.ts): what is new comes first, biggest on top, and a missed brief gets its line. */
  async "catching up on News"() {
    const t = await visit("/news/happened"), { p } = t, seen = (v) => p.evaluate((x) => localStorage.setItem("newsSeen", JSON.stringify(x)), v), list = () => p.evaluate(() => [...document.querySelectorAll("#nl>li")].map((l) => ({ at: +l.dataset.at, s: +l.dataset.s, old: l.classList.contains("old") }))), J = JSON.stringify;
    const first = await list(); ok(first.length > 2 && first.every((x) => x.at && !x.old), "a first visit marks nothing as seen");
    const times = first.map((x) => x.at).sort((a, b) => a - b), from = times[times.length >> 1]; await seen({ from: 0, last: from }); await p.reload(); await t.at("/news/happened");
    const now = await list(), fresh = now.filter((x) => !x.old), old = now.filter((x) => x.old);
    ok(fresh.length && old.length && J(now) === J([...fresh, ...old]) && fresh.every((x) => x.at > from) && old.every((x) => x.at <= from) && now.length === first.length, "new ones first, seen ones under them, none lost", J(now));
    ok(fresh.every((x, i) => !i || fresh[i - 1].s >= x.s) && J(old.map((x) => x.at)) === J(first.filter((x) => x.at <= from).map((x) => x.at)), "the biggest new one is on top, and seen ones keep their order", J(now));
    await p.reload(); await t.at("/news/happened"); ok(J(await list()) === J(now), "a reload keeps the page as it was");
    await seen({ from: 0, last: Date.now() - 2 * 36e5 }); await p.reload(); await t.at("/news/happened"); ok(J(await list()) === J(first), "with nothing new the page looks as usual, not all gray"); await t.done();
    const f = await visit("/news"), q = f.p, missed = () => q.locator(".mb[data-at]:visible").count(); ok(await missed() === 0, "a first visit shows no missed brief");
    const briefs = await q.evaluate(() => [...document.querySelectorAll(".mb[data-at]")].map((a) => +a.dataset.at)), after = Math.min(...briefs); await q.evaluate((x) => localStorage.setItem("newsFront", JSON.stringify({ from: 0, last: x })), after); await q.reload(); await f.at("/news"); ok(briefs.length > 1 && await missed() === briefs.length - 1, "only the briefs written since get a line", await missed());
    ok(await q.evaluate(() => localStorage.getItem("newsSeen")) === null, "a look at the tiles marks no story as seen"); await f.done();
  },
  async "faces on the injury list"() {
    const t = await visit("/hurt"), { p } = t, left = () => p.locator("#hl [data-f]").count(), bare = () => p.evaluate(() => [...document.querySelectorAll("#hl li [data-f]")].filter((x) => { const r = x.closest("li").getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).length);
    await p.waitForTimeout(200); const first = await left(); ok(first > 50 && await bare() === 0, "only the ones near the top load at first", first); await p.click("#hs button:last-child"); await p.waitForTimeout(200); ok(await bare() === 0, "sorted by team, everyone in view has his");
    await p.evaluate(() => scrollTo(0, 1e6)); await p.waitForTimeout(200); ok(await bare() === 0 && await left() < first, "and so does the end of the list", await left()); await t.done();
  },
  async "tabs and pages"() {
    const t = await visit(), { p } = t, css = await p.evaluate(() => document.querySelector("style[data-page]").textContent);
    await t.tab("News"); ok(await t.at("/news") && await t.same(), "News opens without a reload"); ok(await t.on() === "News" && await p.title() === "News", "the bar and the title follow");
    ok(await p.evaluate((c) => document.querySelectorAll("main").length === 1 && document.querySelectorAll("style[data-page]").length === 1 && document.querySelector("style[data-page]").textContent !== c, css), "one page at a time, with its own styles");
    const tiles = [["/news/happened", "#nl"], ["/news/hurt", "#hu"], ["/news/said", "#qs"]]; for (const [to, id] of tiles) { await p.click(`.ft[href="${to}"]`); ok(await t.at(to) && await t.same() && await p.isVisible(id) && await t.on() === "News", `${to} opens from its tile`); await p.click(".back"); ok(await t.at("/news") && await p.isVisible(".fl"), "and leads back to the tiles"); }
    await p.click('.ft[href="/news/hurt"]'); await t.at("/news/hurt"); await p.locator("#hu li button").first().click(); ok(await p.isVisible("#sheet .hk"), "a hurt player opens his injury"); await p.keyboard.press("Escape"); await p.waitForTimeout(400);
    await t.tab("Ask"); await t.at("/ask"); await p.click('#modes [data-m="deep"]'); ok(await p.getAttribute('#modes [data-m="deep"]', "aria-pressed") === "true", "Ask's buttons work");
    await p.goBack(); ok(await t.at("/news/hurt") && await t.on() === "News" && await p.isVisible("#hu"), "going back brings the page as it was left");
    await t.tab("Stats"); await t.at("/stats"); for (const v of ["/stats/changed", "/stats/rim"]) { await p.click(`.tl[href="${v}"]`); ok(await t.at(v) && await t.same(), `${v} opens from its tile`); await t.tab("Stats"); await t.at("/stats"); } await p.click('.tl[href="/stats/awards"]'); ok(await t.at("/stats/awards") && await t.same() && await p.locator(".pg a").count() === 7, "the awards open from their tile"); await p.locator(".pg a").first().click(); ok(await t.at("/award/mvp") && await t.same() && await p.locator(".ac svg:visible").count() === 1, "an award opens without a reload, one graph drawn"); await p.click(".back"); ok(await t.at("/stats/awards") && await p.isVisible(".pg"), "and back leads to the awards"); await p.click(".back"); ok(await t.at("/stats") && await p.isVisible(".tm"), "and back again to the tiles"); await p.click('.tl[href="/stats/with"]'); ok(await t.at("/stats/with") && await t.same() && (await p.textContent("main")).includes("With and without"), "With and without opens from its tile"); await p.click(".back"); ok(await t.at("/stats") && await p.isVisible(".tm"), "and leads back to the tiles"); await t.tab("News"); await t.at("/news");
    await t.tab("Ask"); await t.at("/ask"); await p.goBack(); await t.at("/news");
    await p.goForward(); ok(await t.at("/ask") && await t.same(), "forward works too");
    await p.reload(); ok(await t.at("/ask"), "a reload stays on the page"); await p.goBack(); ok(await t.at("/news") && await p.isVisible(".fl"), "back still works after a reload"); await t.done();
  },
  async "a game and back to the same place"() {
    const t = await visit(), { p } = t; const g = p.locator('main a[href^="/game/"]').nth(6); await g.evaluate((e) => e.scrollIntoView({ block: "center" })); const y = await t.y(), href = await g.getAttribute("href");
    hits = []; await g.dispatchEvent("pointerdown"); await p.waitForTimeout(100); ok(!hits.some((h) => h.startsWith("/game/")), "touching a game while scrolling opens nothing");
    await g.click(); ok(await t.at(href) && await t.same() && await t.y() === 0, "a game opens at its top without a reload"); ok(hits.filter((h) => h === href).length === 1, "and is asked for once");
    await p.click("main .back"); ok(await t.at("/") && Math.abs(await t.y() - y) < 60 && await t.same(), "its back arrow returns to the same spot", `${await t.y()} not ${y}`);
    const len = await p.evaluate(() => history.length); await p.goForward(); ok(await t.at(href) && len === await p.evaluate(() => history.length), "and it went back, not on"); await t.done();
  },
  async "back from a page scrolled differently"() {
    for (const motion of [false, true]) {
      const t = await visit("/", { motion }), { p } = t, to = (y) => p.evaluate((y) => scrollTo(0, y), y); await to(400); const y = await t.y(); await p.locator('main a[href^="/game/"]').nth(6).evaluate((a) => a.click()); await p.waitForFunction(() => document.querySelector("main .back") && !document.documentElement.dataset.go); /* the address changes before the page does */ await p.waitForTimeout(100); await to(150); const g = await t.y();
      await p.evaluate(() => { window.seen = []; const b = document.createElement("i"), f = () => { b.style.width = `${1 + (seen.length % 2)}px`; }; b.style.cssText = "position:fixed;width:3px;height:1px"; document.documentElement.append(b); /* a size change is reported just before the frame is drawn, after everything that could still move the page */ new ResizeObserver(() => { seen.push([document.querySelector("main .back") ? "game" : "home", Math.round(scrollY)]); if (seen.length < 40) requestAnimationFrame(f); }).observe(b); document.querySelector("main .back").click(); }); await p.waitForFunction(() => window.seen.length >= 40);
      const seen = await p.evaluate(() => seen); ok(await t.at("/") && await t.y() === y, `the last page is where it was left${motion ? ", with the slide" : ""}`, `${await t.y()} not ${y}`);
      ok(seen.at(-1)[0] === "home" && seen.filter((s) => s[0] === "home").every((s) => s[1] === y), "and never shows at another spot", JSON.stringify(seen.slice(0, 8))); ok(seen.filter((s) => s[0] === "game").every((s) => s[1] === g), "and the one being left doesn't jump first", JSON.stringify(seen.slice(0, 8))); await p.goForward(); await p.waitForTimeout(400); ok(await t.y() === g, "forward too", `${await t.y()} not ${g}`); await t.done();
    }
  },
  async "last night under tonight's games"() {
    const home = P["/"];
    try {
      const t = await visit(), { p } = t, shown = () => p.isVisible(".last .lnh"), again = () => p.evaluate(() => dispatchEvent(new Event("online")));
      ok(await shown() && await p.evaluate(() => document.querySelector(".last").getBoundingClientRect().top >= document.getElementById("live").getBoundingClientRect().bottom), "before the first tip it sits under tonight's games"); ok(!await p.locator(".dy").count(), "with no switch");
      await p.evaluate(() => { document.querySelector(".lnh").textContent = "old"; }); await p.waitForTimeout(1700); hits = []; await again(); await p.waitForTimeout(400); ok(await p.textContent(".lnh") === "old" && !hits.includes("/"), "an update of the same night leaves it alone");
      P["/"] = home.replaceAll('data-night="20261227"', 'data-night="20261228"').replace('data-b="20261227"', 'data-b="20261228"').replace(">Last night<", ">Newer night<"); await again(); await p.waitForFunction(() => document.querySelector(".lnh").textContent === "Newer night"); ok(await t.same() && hits.filter((h) => h === "/").length === 1, "a page left open overnight gets the newer night, once, without a reload", hits.join());
      P["/"] = file("homelive").replaceAll('data-night="20261227"', 'data-night="20261228"'); await again(); await p.waitForFunction(() => document.querySelector("[data-begun]")); ok(!await shown(), "once a game is on it is gone"); await p.reload(); ok(!await shown(), "also when the page is opened then"); await t.done();
    } finally { P["/"] = home; }
  },
  async "a player's page and his team's"() {
    const t = await visit("/player/5041939"), { p } = t, bar = () => p.evaluate(() => { const s = document.querySelector(".slim"); return s ? getComputedStyle(s).visibility + s.querySelector("b").textContent : ""; }), clock = () => p.evaluate(() => getComputedStyle(document.getElementById("clock")).backgroundColor);
    ok((await bar()).startsWith("hidden"), "no name bar over the big name"); await p.evaluate(() => scrollTo(0, 600)); await p.waitForTimeout(400); ok(await bar() === "visibleCooper Flagg", "his name stays on top once it has scrolled away", await bar()); ok(await clock() === await p.evaluate(() => getComputedStyle(document.querySelector(".slim")).backgroundColor), "in his team's color, like the strip behind the clock");
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400); ok((await bar()).startsWith("hidden"), "and goes when the big one is back");
    const blue = await clock(); await p.locator('main a[href="/team/dal"]').click(); await t.at("/team/dal"); ok(await t.same(), "his team opens without a reload"); await p.evaluate(() => scrollTo(0, 700)); await p.waitForTimeout(400); ok(await bar() === "visibleMavs", "with its own name on top", await bar());
    await p.locator(".slim .back").click(); await p.waitForFunction(() => location.pathname === "/player/5041939"); await p.waitForTimeout(300); ok(await t.same() && (await bar()).startsWith("hidden"), "the arrow in the bar goes back to him", await bar());
    await t.tab("News"); await t.at("/news"); await p.waitForTimeout(300); ok(await bar() === "" && await clock() !== blue, "no name bar and no team color left on the next page", await clock()); await t.done();
  },
  /** A tap on a ball carries the game to its group, at once and also when an update from the server doesn't know about it yet (his pick "2. Set down", Dec 30 2026). */
  async "marking games in the morning"() {
    const t = await visit(), { p } = t, S = () => p.evaluate(() => { const l = [...document.querySelectorAll("#live [data-g]")], k = l.map((r) => +(r.matches(".lit") ? r.dataset.on : r.dataset.off)); return { lit: l.filter((r) => r.matches(".lit")).map((r) => r.dataset.g), all: l.map((r) => r.dataset.g).join(), right: k.every((x, i) => !i || k[i - 1] < x) && l.every((r) => r.matches(".wa") === r.matches(".lit")), heads: [...document.querySelectorAll("#live [data-head]")].map((h) => `${h.textContent}${l.filter((r) => h.compareDocumentPosition(r) & 4).length}`).join(), cats: document.querySelectorAll("#live .lh").length, y: scrollY }; });
    const settled = () => p.waitForFunction(() => !document.querySelector("#live .fly,#live .spark") && document.getAnimations().every((a) => a.id !== "carry")), was = await S(), tap = (g) => p.evaluate((g) => document.querySelector(`#live [data-g="${g}"] [data-tap]`).click(), g);
    ok(was.right && was.lit.length && was.heads.startsWith("Worth watching"), "the good games come first", JSON.stringify(was)); ok(!await p.isVisible("#yp"), "no bar over the tabs");
    const off = was.lit[0], on = was.all.split(",").at(-1); await tap(off); await tap(on); let s = await S(); ok(s.right && !s.lit.includes(off) && s.lit.includes(on) && s.y === was.y, "one off and one on: both are in their group at once, and the page doesn't scroll", JSON.stringify(s));
    hits = []; await p.evaluate(() => { document.querySelector("#live > *").dataset.mark = 1; dispatchEvent(new Event("online")); }); await p.waitForFunction(() => !document.querySelector("#live [data-mark]"), null, { timeout: 5000 }); const s2 = await S(); ok(s2.all === s.all && s2.right && s2.heads === s.heads, "an update that doesn't know yet leaves them there", JSON.stringify(s2));
    await tap(on); await tap(off); await settled(); s = await S(); ok(s.all === was.all && s.heads === was.heads, "tapped back, the page is as it was", JSON.stringify(s));
    for (const g of was.lit) await tap(g); s = await S(); ok(s.heads.startsWith("Nothing big today") && !s.heads.includes("Also") && s.cats === 1 && s.right, "with the last one off she sleeps over the whole list", s.heads); for (const g of was.all.split(",")) await tap(g); s = await S(); ok(s.lit.length === s.all.split(",").length && !s.heads.includes("Also") && s.cats === 1 && s.right, "all of them on, one tap after the other: one group", s.heads);
    await settled(); ok(await p.evaluate(() => !document.querySelector("#live .spark,.fly")), "and nothing is left behind"); await t.done();
  },
  async "home during games, and the two graphs on a game's page"() {
    const home = P["/"]; P["/"] = file("homelive");
    try {
      const t = await visit(), { p } = t, wa = (g) => p.evaluate((g) => document.querySelector(`[data-g="${g}"]`).matches(".wa"), g), first = (q) => p.locator(q).first().evaluate((x) => x.dataset.g), tap = (g) => p.locator(`[data-g="${g}"] [data-tap]`).click(), right = () => p.evaluate(() => { const k = [...document.querySelectorAll("#live [data-on]")].map((r) => +(r.matches(".lit") ? r.dataset.on : r.dataset.off)); return k.every((x, i) => !i || k[i - 1] < x); });
      const later = await first(".pre.wa.lit"), low = await p.locator(".ongame:not(.wa,.fin,.pre)").last().evaluate((x) => x.dataset.g); await tap(later); ok(!await wa(later) && await right(), "a game turned off leaves Watch at once");
      await p.waitForTimeout(800); await tap(low); ok(await wa(low) && await right(), "a game on now, marked far down the page, is under Watch at once: he scrolled up to look for it and it wasn't there (his recording, Dec 29 2026)");
      await p.waitForTimeout(1600); hits = []; await p.evaluate(() => scrollTo(0, 0));
      await p.evaluate(() => { const l = document.getElementById("live"); l.firstElementChild.dataset.mark = 1; dispatchEvent(new Event("scroll")); dispatchEvent(new Event("online")); }); await p.waitForTimeout(600); ok(await p.evaluate(() => !!document.querySelector("#live [data-mark]")), "an update waits while a thumb is moving the page");
      await p.waitForFunction(() => !document.querySelector("#live [data-mark]"), null, { timeout: 4000 }); ok(true, "and comes right after");
      await p.locator('main a[href^="/game/"]').last().evaluate((a) => a.click()); await p.waitForFunction(() => location.pathname.startsWith("/game/")); await p.waitForTimeout(150);
      const read = () => p.evaluate(() => ({ t: [document.querySelector(".gc .cur > *")?.textContent ?? "", [...document.querySelectorAll(".gc .ct")].pop()?.textContent ?? ""], h: document.querySelector(".gc").offsetHeight, x: [...document.querySelectorAll(".gc .cur")].map((c) => Math.round(c.getBoundingClientRect().left)), seen: [...document.querySelectorAll(".gc .cv")].filter((c) => c.offsetHeight).length }));
      const was = await read(); ok(was.seen === 2, "a game's page shows both graphs"); const boxes = await p.locator(".gc .wpb").all();
      for (const [k, b] of boxes.entries()) { await b.evaluate((e) => e.scrollIntoView({ block: "center" })); const r = await b.boundingBox(); await p.mouse.move(120, r.y + 30); await p.mouse.down(); await p.mouse.move(150, r.y + 30); const now = await read(); ok(/ by \d+$|Tied$/.test(now.t[0]) && /% to win$|^Even odds$/.test(now.t[1]) && now.x[0] === now.x[1] && Math.abs(now.x[0] - 150) < 3 && now.h === was.h, `a thumb on graph ${k + 1} reads both at one moment, and nothing moves`, JSON.stringify(now)); await p.mouse.up(); }
      ok((await read()).t[1] === was.t[1], "letting go brings the titles back"); await t.done();
    } finally { P["/"] = home; }
  },
  async "opened on a game"() { const t = await visit("/game/401900003"); await t.p.click("main .back"); ok(await t.at("/") && await t.same() && await t.on() === "Games", "the back arrow leads home when there is nothing to go back to"); await t.done(); },
  /** The seven days on top of home (src/week.ts): a tap shows that night at once, the row itself never moves or is redrawn, and leaving it alone goes on updating that night. */
  async "the week ahead"() {
    const t = await visit("/", { motion: true }), { p } = t, day = (i) => p.locator(".ds button:not(.p)").nth(i), head = () => p.evaluate(() => document.querySelector("#live > [data-night]").dataset.night), box = () => p.evaluate(() => JSON.stringify([...document.querySelectorAll(".ds button:not(.p)")].map((b) => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }))), on = () => p.evaluate(() => [...document.querySelectorAll(".ds button:not(.p)")].findIndex((b) => b.hasAttribute("aria-current"))), again = () => p.evaluate(() => dispatchEvent(new Event("online")));
    await p.waitForTimeout(500); const was = await box(), first = await head(); await p.evaluate(() => { window.row = document.querySelector(".ds"); }); hits = [];
    ok(await p.evaluate(() => { document.querySelectorAll(".ds button:not(.p)")[2].click(); return document.querySelector("#live [data-ahead]")?.dataset.night; }) === "20261229", "a tap on a day shows it with no wait"); await p.waitForTimeout(400);
    ok(await head() !== first && await on() === 2 && await box() === was, "the date changes, the row of days doesn't move"); ok(hits.filter((h) => h === "/api/live/board?day=20261229").length === 1, "and the newest is asked for once", hits.join()); ok(!await p.isVisible(".last") && !await p.locator('#live a[href^="/game/"]').count(), "without last night, and with no game to open yet");
    await p.waitForTimeout(1700); hits = []; await again(); await p.waitForTimeout(300); ok(await on() === 2 && hits.some((h) => h.endsWith("?day=20261229")), "an update stays on that day");
    // a ball tapped there: the ball under the day follows it, and stays when another day is shown
    const ball = () => day(2).evaluate((b) => b.classList.contains("k")), b = p.locator("#live .vt:not(.lit) [data-tap]").first(); const n0 = await ball(); await b.click(); ok(!n0 && await ball(), "a game marked there puts a ball under the day at once"); await day(1).click(); await p.waitForTimeout(400); ok(await on() === 1 && await ball(), "and it stays when another day is shown");
    await day(2).click(); await p.waitForTimeout(1200); ok(taps.length === 1 && taps[0].tap === 1 && await ball(), "the tap was saved", JSON.stringify(taps)); await p.locator("#live .vt.lit").filter({ hasText: "Daston" }).locator("[data-tap]").first().click(); ok(!await ball(), "the same spot takes it back");
    await day(4).click(); await p.waitForTimeout(300); ok(/No games/.test(await p.textContent("#live")) && await box() === was, "a night without games says so"); await day(0).click(); await p.waitForTimeout(300); ok(await head() === first && await on() === 0 && await p.isVisible(".last") && await p.evaluate(() => !document.getElementById("live").dataset.day), "today brings tonight back, with last night");
    for (const i of [1, 2, 3, 5, 6, 0, 3]) await day(i).click(); await p.waitForTimeout(500); ok(await on() === 3 && await p.evaluate(() => document.querySelector("#live [data-ahead]").dataset.night) === "20261230", "tapping fast ends on the last one"); await t.tab("News"); await t.at("/news"); await p.goBack(); await t.at("/"); await p.waitForTimeout(300); ok(await on() === 3, "back from another page it is still on that day"); await t.done();
    noweek = true; const s = await visit(); await s.p.waitForTimeout(300); await s.p.locator(".ds button:not(.p)").nth(3).click(); await s.p.waitForTimeout(500); ok(await s.p.evaluate(() => document.querySelector("#live [data-ahead]")?.dataset.night) === "20261230", "without the days ahead of time a tap still gets there"); noweek = false; await s.done();
  },
  /** Nights gone by (his picks, Dec 30 2026): the row slides back to last night and no further, the calendar opens any older one. */
  async "past nights"() {
    const past = board(file("homepast")), old = "20261021"; const spring = "20270310"; WEEK[spring] = board(file("homefar")); WEEK["20261226"] = past; WEEK[old] = past.replace('data-night="20261226"', `data-night="${old}"`).replace(' aria-current="true"', "");
    try {
      const t = await visit("/"), { p } = t, on = () => p.evaluate(() => document.querySelector(".ds [aria-current]")?.dataset.day), night = () => p.evaluate(() => document.querySelector("#live > [data-night]").dataset.night), left = () => p.evaluate(() => Math.round(document.querySelector(".ds").scrollLeft)), seen = (d) => p.evaluate((d) => { const r = document.querySelector(`.ds [data-day="${d}"]`).getBoundingClientRect(); return Math.max(0, Math.min(innerWidth, r.right) - Math.max(0, r.left)) / r.width; }, d);
      await p.waitForTimeout(300); const rest = await left(), half = await seen("20261226"); ok(half > .35 && half < .65 && await seen("20270102") > .98, "at rest half of last night shows, and all seven days", [half, await seen("20270102")]); ok(await p.locator(".ds button").count() === 8, "the row goes back one night and no further");
      ok(hits.includes("/api/live/board?day=20261226"), "last night is here before it is asked for"); await p.locator('.ds [data-day="20261226"]').click({ position: { x: 44, y: 20 } }); ok(await night() === "20261226" && await on() === "20261226", "a tap on it shows it at once", await night()); await p.waitForTimeout(300); ok(await left() === rest, "and the row stays put"); await p.evaluate(() => { document.querySelector(".ds").scrollLeft = 0; }); ok(!await p.isVisible(".last") && /Back to today/.test(await p.textContent("#live .dl")), "in place, with a way back");
      await p.waitForTimeout(1500); const far = await left(); await p.evaluate(() => dispatchEvent(new Event("online"))); await p.waitForTimeout(400); ok(await left() === far && far < rest, "an update leaves the row where it was", [far, await left()]);
      await p.locator("#live .dl button").click(); await p.waitForTimeout(500); ok(await night() === "20261227" && await left() === 0 && await p.isVisible(".last"), "Back to today does that, and the row stays where it was slid to", [await night(), await left()]);
      const card = () => p.evaluate(() => { const s = document.getElementById("sheet"); return { open: s.open, off: [...s.querySelectorAll('.cm button:disabled')].map((b) => b.dataset.day).filter((d) => d > "20261020" && d < "20261227").join(), months: [...s.querySelectorAll("h4")].map((h) => h.textContent).join(), cur: s.querySelector(".cm [aria-current]")?.dataset.day, wide: s.scrollWidth <= s.clientWidth }; }), inSight = () => p.locator("#sheet .cm [aria-current]").evaluate((b) => { const r = b.getBoundingClientRect(), s = document.getElementById("sheet").getBoundingClientRect(); return r.top > s.top + 60 && r.bottom < innerHeight; });
      await p.locator("#live [data-cal]").click(); await p.waitForTimeout(400); const c = await card(); ok(c.open && c.months === "October 2026,November 2026,December 2026,January 2027,February 2027,March 2027,April 2027" && c.cur === "20261227" && c.wide && await inSight(), "the calendar goes from the first night of the season to the last, and opens at the day shown", JSON.stringify(c)); ok(c.off === "20261103,20261126,20261209,20261224", "days without games can't be tapped", c.off);
      await p.locator(`#sheet [data-day="${old}"]`).click(); await p.waitForTimeout(700); ok(!(await card()).open && await night() === old && !await on(), "a night from October in two taps, and no day in the row is marked", [await night(), await on()]);
      await p.locator("#live [data-cal]").click(); await p.waitForTimeout(400); ok((await card()).cur === old && await inSight(), "opened again it is on that night"); await p.keyboard.press("Escape"); await p.waitForTimeout(400);
      await t.tab("News"); await t.at("/news"); await p.goBack(); await t.at("/"); await p.waitForTimeout(300); ok(await night() === old, "going back finds the night that was left", await night()); await p.locator('.ds [data-day="20261229"]').click(); await p.waitForTimeout(300); ok(await night() === "20261229" && await on() === "20261229", "a day in the row can be tapped from there", await night());
      await p.locator("#live [data-cal]").click(); await p.waitForTimeout(400); ok(await p.locator('#sheet [data-day="20270214"]').isDisabled() && await p.locator('#sheet [data-day="20270411"]').isEnabled(), "the All-Star break can't be tapped, the last night of the season can"); await p.locator(`#sheet [data-day="${spring}"]`).click(); await p.waitForTimeout(700);
      ok(await night() === spring && !await on() && /Wednesday, Mar 10/.test(await p.textContent("#live .dl")) && !await p.isVisible(".last") && await p.locator("#live .vt").count() > 5, "a night in March in two taps, with its games", await night());
      { const r = p.locator("#live .vt").last(), lit = () => p.evaluate(() => document.querySelectorAll("#live .vt.lit").length), was = await lit(); await r.locator("[data-tap]").click(); await p.waitForTimeout(700); ok(await lit() !== was, "and its balls can be tapped", [was, await lit()]); }
      await p.locator("#live .dl button").click(); await p.waitForTimeout(400); ok(await night() === "20261227", "and back to today", await night());
      await t.tab("News"); await t.at("/news"); await t.tab("Games"); await t.at("/"); await p.waitForTimeout(400); ok(await on() === "20261227" && await night() === "20261227", "the Games tab is about tonight again", await on()); await t.done();
    } finally { delete WEEK["20270310"]; delete WEEK["20261226"]; delete WEEK[old]; }
  },
  /** The way to the Account page: the same corner on the four main pages, and back to the one it was opened from. */
  async "account corner"() {
    const spots = new Set(); for (const path of ["/", "/news", "/stats", "/ask"]) { const t = await visit(path), { p } = t, b = p.locator("main .cinr .me1, #live .me1"); ok(await b.count() === 1, `${path}: one way to the account`, await b.count()); const r = await b.boundingBox(); spots.add([r.x, r.y].map(Math.round).join()); await b.click(); ok(await t.at("/account"), `${path}: it opens Account`); await p.click("main .back"); ok(await t.at(path) && await t.same(), `${path}: and the arrow goes back there`, p.url()); await t.done(); }
    ok(spots.size === 1, "in the same spot on all four", [...spots].join(" | "));
  },
  async "updates only while showing"() {
    const t = await visit("/", { clock: true }), { p } = t, polls = () => hits.filter((h) => h === "/api/live/board").length;
    for (const x of ["News", "Games", "News", "Games", "News", "Games"]) { await t.tab(x); await t.at(x === "News" ? "/news" : "/"); } await p.waitForTimeout(100);
    hits = []; for (let i = 0; i < 3; i++) { await p.clock.runFor(20000); await p.waitForTimeout(60); } ok(polls() === 3, "home updates once every 20 seconds however often it was opened", polls());
    await t.tab("News"); await t.at("/news"); await p.waitForTimeout(60); hits = []; await p.clock.runFor(60000); await p.waitForTimeout(60); ok(polls() === 0, "and not at all while another page shows", polls());
    await t.tab("Games"); await t.at("/"); await p.waitForTimeout(100); ok(polls() === 1, "and at once when it is come back to", polls());
    await p.clock.runFor(11 * 60000); await t.tab("News"); await t.at("/news"); await p.clock.runFor(11 * 60000); hits = []; await t.tab("Games"); await t.at("/"); ok(hits.includes("/"), "a page left long ago is fetched again"); await t.done();
  },
  async "a tap on a game is saved when leaving at once"() {
    const t = await visit(), { p } = t, g = await p.locator(".vt:not(.lit)").first().getAttribute("data-g"), b = p.locator(`[data-g="${g}"] [data-tap]`); await b.click(); await t.tab("News"); await t.at("/news"); await p.waitForTimeout(1100);
    ok(taps.length === 1 && taps[0].tap === 1, "it is sent once", JSON.stringify(taps)); await t.tab("Games"); await t.at("/"); await p.waitForTimeout(100); ok(await b.getAttribute("aria-pressed") === "true", "and still shows"); await t.done();
  },
  async "an answer goes on while you look elsewhere"() {
    const t = await visit("/ask"), { p } = t; await p.fill("#q", "Why are the Knicks slow?"); await p.click("#go"); await p.waitForFunction(() => document.querySelector(".ans")?.textContent.includes("First half"));
    ok(await p.evaluate(() => app.busy()), "an answer being written counts as something to lose"); await t.tab("Games"); await t.at("/"); build = "newer"; finish = null; await p.evaluate(() => dispatchEvent(new Event("online"))); await p.waitForSelector("#newv"); ok(await t.same(), "so a new version waits for a tap instead of reloading"); build = "v1";
    for (let i = 0; i < 60 && !finish; i++) await p.waitForTimeout(50); /* the wake-up reconnects the answer */ finish(); await p.waitForTimeout(150); await t.tab("Ask"); await t.at("/ask"); ok(/First half\. Second half\./.test(await p.textContent(".ans")) && await t.same(), "the whole answer is there on return"); ok(!(await p.evaluate(() => app.busy())), "and nothing is left to lose");
    await p.click('#again a'); await p.waitForFunction(() => !document.querySelector(".ans")); ok(await p.isVisible("#q") && await t.same(), "Ask something else gives an empty question"); await t.done();
  },
  async "names and suggestions on Ask"() {
    const t = await visit("/ask"), { p } = t, tops = () => p.evaluate(() => ["#q", "#go", "#modes", "#taps button"].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top))), offers = () => p.locator("#fin button").allTextContents(), was = await tops(), wrote = await p.waitForFunction(() => document.getElementById("gh").textContent.length > 8, null, { timeout: 5000 }).catch(() => null), name = p.locator("#taps [data-n]").first(), who = await name.textContent();
    ok(wrote, "an example question is there before anyone types"); await name.click(); ok(await p.inputValue("#q") === who && (await offers()).length > 1 && (await offers()).every((q) => q.includes(who)), "a tapped name offers questions about it", await offers()); ok(await p.evaluate(() => document.activeElement.id !== "q"), "without opening the keyboard");
    await name.click(); ok(await p.inputValue("#q") === "" && !(await offers()).length, "a second tap undoes it");
    await p.click("#q"); await p.keyboard.type("why did the rock"); ok(/^ets lose/.test(await p.evaluate(() => document.getElementById("gh").lastChild.textContent)) && (await offers())[0] === "Why did the Rockets lose last night?", "typing finishes the question", await offers());
    for (const [typed, name] of [["is jalen br", "Brunson"], ["what about kd", "KD"], ["jaylen brown", "JB"], ["minnesota", "Wolves"], ["how is luka's", "Luka"]]) { await p.fill("#q", typed); ok((await offers())[0]?.includes(name), `"${typed}" is about ${name}`, await offers()); }
    for (const typed of ["will the la", "how many points", "who has the best d", "why do they win"]) { await p.fill("#q", typed); ok(!(await offers()).some((q) => /How is|How have/.test(q)), `"${typed}" is about nobody yet`, await offers()); }
    ok(JSON.stringify(await tops()) === JSON.stringify(was), "and nothing moved through any of it", [was, await tops()]);
    await p.fill("#q", "rockets"); const list = await offers(), first = list[0], one = p.locator("#fin button").first();
    await one.click(); ok(await p.inputValue("#q") === first && await p.isVisible("#q") && !(await p.locator(".card .q").count()) && JSON.stringify(await offers()) === JSON.stringify(list), "a tapped question fills in, sends nothing, and the list stays", await offers());
    await p.locator("#fin button").nth(1).click(); ok(await p.inputValue("#q") === list[1], "another one takes its place"); await p.locator("#fin button").nth(1).click(); ok(await p.inputValue("#q") === "rockets" && JSON.stringify(await offers()) === JSON.stringify(list), "a second tap puts back what was typed");
    await one.click(); await p.click("#go"); await p.waitForSelector(".card .q"); ok((await p.textContent(".card .q")).includes(first) && !(await p.isVisible("#q")), "the arrow asks it"); await t.done();
  },
  async "ask about a story"() {
    const t = await visit("/news/happened"), { p } = t; await p.locator("[data-sheet]").first().click(); await p.click("#sheet .btn.ghost"); await t.at("/ask");
    ok((await p.inputValue("#q")).startsWith("What's the story here") && !(await p.evaluate(() => document.getElementById("sheet").open)) && await t.same(), "the card closes and the question is filled in"); await p.goBack(); ok(await t.at("/news/happened") && await p.isVisible("#nl"), "back leads to the news"); await t.done();
  },
  async "narrow the best players"() {
    const t = await visit("/stats/players"), { p } = t, men = () => p.$$eval("#bp b", (l) => l.map((x) => x.textContent)), top = () => p.evaluate(() => document.getElementById("bs").getBoundingClientRect().top + scrollY), pick = async (a) => { await p.click("#lt"); await p.click(`#sheet [data-pick="${a}"]`); await p.waitForFunction(() => !document.querySelector("#sheet").open); };
    const all = await men(), y = await top(), team = await p.$eval("#bp li", (x) => x.dataset.t), ranks = () => p.$$eval("#bp .rk", (l) => l.map((x) => x.textContent)); ok(all.length > 1, "a list to narrow", all);
    await p.fill("#lq", all[1].toUpperCase().slice(0, 5)); ok((await men()).join() === all[1] && (await ranks())[0] !== "1", "typing leaves the men it fits, with their own places", `${await men()} ${await ranks()}`); await p.click(".cx"); ok((await men()).join() === all.join() && !(await p.inputValue("#lq")), "the cross brings everyone back");
    await p.fill("#lq", "zzzz"); ok(await p.isVisible("#bz") && !(await men()).length, "nobody by that name is said"); await p.fill("#lq", ""); ok(!(await p.isVisible("#bz")) && (await men()).length === all.length, "and gone again");
    await pick(team); ok((await p.$$eval("#bp li", (l) => l.every((x) => x.dataset.t === l[0].dataset.t))) && (await p.$eval("#lt", (x) => x.classList.contains("on"))) && (await top()) === y, "a team leaves its own men and moves nothing"); const left = await men();
    await p.click("#bs button:nth-child(2)"); ok((await men()).slice().sort().join() === left.slice().sort().join(), "sorting keeps the team"); await p.click("#bs button:nth-child(1)");
    await p.locator("#bp a").first().evaluate((x) => (x.href = "/player/5041939")); await p.locator("#bp a").first().click(); await t.at("/player/5041939"); await p.goBack(); ok(await t.at("/stats/players") && (await men()).join() === left.join(), "coming back from a player finds the same list", await men());
    await pick(team); ok((await men()).join() === all.join() && (await p.textContent("#lt")) === "All teams", "picking the same team again lets it go"); await pick(team); await pick(""); ok((await men()).join() === all.join(), "and so does All teams"); await t.done(); },
  async "past questions"() { const t = await visit("/history"), { p } = t; await p.fill("[name=q]", "knicks & nets"); await p.press("[name=q]", "Enter"); ok(await t.at("/history?q=knicks+%26+nets") && await t.same(), "a search doesn't reload", p.url()); await p.locator(".hist a").first().click(); ok(await t.at("/q/1") && await p.isVisible(".ans"), "an answer opens"); await p.click(".back"); ok(await t.at("/history?q=knicks+%26+nets"), "back leads to the same search", p.url()); await t.done();
    const w = await visit("/ask"); await w.p.click('.me a[href="/history"]'); await w.at("/history"); await w.p.fill("[name=q]", "knicks"); await w.p.press("[name=q]", "Enter"); await w.at("/history?q=knicks"); await w.p.goBack(); ok(await w.at("/ask") && await w.same(), "a search adds no step to go back through", w.p.url()); await w.done(); },
  /** One rule for every search box (his ask, Dec 29 2026): back = as it was left, the tab = empty, the cross = empty in one tap. */
  async "a search box"() {
    const t = await visit("/stats"), { p } = t, typed = () => p.inputValue("#fq"), seen = () => p.locator("#fr a").count(); await p.fill("#fq", "ne"); const n = await seen(); ok(n > 0 && await p.isVisible(".cx"), "typing finds someone, and a cross comes", n);
    await p.locator("#fr a").first().evaluate((x) => (x.href = "/player/5041939")); await p.locator("#fr a").first().click(); await t.at("/player/5041939"); ok(await t.on() === "Stats", "the tab he came from stays lit", await t.on()); await p.click(".hero .back"); ok(await t.at("/stats") && await typed() === "ne" && await seen() === n, "back finds the box as it was left", await typed());
    await p.click(".cx"); ok(!(await typed()) && await p.isVisible(".tm") && !(await p.isVisible(".cx")) && await p.evaluate(() => document.activeElement.id === "fq"), "one tap empties it, ready to type again"); await p.fill("#fq", "ne"); await t.tab("News"); await t.at("/news"); await t.tab("Stats"); ok(await t.at("/stats") && !(await typed()) && await p.isVisible(".tm"), "opening the tab starts clean", await typed()); await t.done();
  },
  async "a tab waits for nothing"() {
    const t = await visit("/"), { p } = t; ok(await soon(() => ["/news", "/stats", "/ask"].every((x) => hits.includes(x))), "the other tabs are fetched ahead", hits.join()); await p.waitForTimeout(150); slow = 2500; for (const [name, to] of [["Stats", "/stats"], ["News", "/news"], ["Ask", "/ask"], ["Stats", "/stats"]]) { const at = Date.now(); await t.tab(name); await p.waitForFunction((x) => location.pathname === x, to); ok(Date.now() - at < 1200, `${name} opens at once`, Date.now() - at); } ok(!hits.some((h) => h.startsWith("/game/")), "no game is opened ahead"); await t.done();
  },
  async "a change to a friend"() {
    const t = await visit("/account"), { p } = t; await p.evaluate(() => { const a = document.createElement("a"); a.href = "/account/friends"; document.querySelector("main").append(a); a.click(); }); await t.at("/account/friends"); const n = await p.evaluate(() => history.length);
    await p.locator('form[action="/account/friends/link"] button').first().click(); ok(await soon(() => posts.length === 1) && await t.at("/account/friends") && await t.same() && await p.evaluate(() => history.length) === n, "stopping a link doesn't reload or add a step", posts.join()); await p.waitForTimeout(150); await p.goBack(); ok(await t.at("/account"), "one step back leaves the page", p.url()); await t.done();
  },
  async "the tabs of a game"() {
    grow = ""; const t = await visit("/game/401900003", { clock: true }), { p } = t, tick = async () => { await p.clock.runFor(20000); await p.waitForTimeout(80); }, open = () => p.evaluate(() => [...document.querySelectorAll(".gt")].filter((e) => e.offsetHeight).map((e) => e.dataset.p).join() + "|" + document.querySelector('.tb [aria-pressed="true"]').textContent), bar = () => p.evaluate(() => Math.round(document.querySelector(".tb").getBoundingClientRect().top)), go = (x) => p.click(`.tb button:has-text("${x}")`);
    ok(await open() === "game|Game", "a game opens on its first tab", await open()); const y = await bar(); await p.evaluate(() => scrollTo(0, 900)); ok(await bar() === y, "the tabs stay put while the page scrolls", await bar());
    await go("Players"); ok(await open() === "players|Players" && await t.y() === 0 && await bar() === y && !await p.isVisible("#box"), "a tab opens at its top, under the same thumb", await open());
    await p.evaluate(() => scrollTo(0, 300)); await tick(); ok(await open() === "players|Players" && await t.y() === 300, "the page's own updates keep the tab and the place", `${await open()} ${await t.y()}`);
    { const box = () => p.evaluate(() => { const b = document.querySelector('[data-men-to="when"]').getBoundingClientRect(); return `${Math.round(b.x)},${Math.round(b.y)}`; }), views = () => p.evaluate(() => [...document.querySelectorAll(".mv")].filter((e) => e.offsetHeight).map((e) => e.dataset.m).join() + "|" + document.querySelector('.gt [data-men-to][aria-pressed="true"]').dataset.menTo);
      await p.evaluate(() => scrollTo(0, 0)); ok(await views() === "men|men", "the Players tab opens on the players", await views()); const at = await box(); await p.click('[data-men-to="when"]'); ok(await views() === "when|when" && await box() === at, "the switch changes what is under it and stays put", await views()); await tick(); ok(await views() === "when|when", "an update keeps the view", await views()); }
    const rows = p.locator(".rot .hold svg").first(), r = await rows.evaluate((e) => { e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }); await p.mouse.move(r.x, r.y); await p.mouse.down(); await p.mouse.move(r.x + 20, r.y); hits = []; await tick(); ok(await p.locator(".rot.held").count() === 1 && !hits.some((h) => h.startsWith("/api/live/game")), "a held thumb on the chart is not interrupted"); await p.mouse.up();
    const at = await t.y(); await t.tab("Ask"); ok(await open() === "game|Game" && await p.isVisible("#box"), "the Ask button opens the tab the box is on"); await t.tab("Ask"); ok(await open() === "players|Players" && await t.y() === at, "a second tap goes back to the tab and the place", `${await open()} ${await t.y()} not ${at}`);
    await t.tab("Stats"); await t.at("/stats"); await p.goBack(); await t.at("/game/401900003"); ok(await open() === "players|Players", "coming back finds the same tab open", await open()); await go("Game"); ok(await open() === "game|Game", "and the first one is a tap away"); await t.done();
  },
  async "asking on a live game"() {
    grow = ""; asks = []; const t = await visit("/game/401900003", { clock: true }), { p } = t, top = (s) => p.locator(s).first().evaluate((e) => Math.round(e.getBoundingClientRect().top)), tick = async () => { await p.clock.runFor(20000); await p.waitForTimeout(80); };
    await p.evaluate(() => scrollTo(0, 150)); await t.tab("Ask"); ok(await t.at("/game/401900003") && Math.abs(await top("#box") - 108) < 3, "the Ask tab goes to the box under the score and the tabs", await top("#box"));
    await t.tab("Ask"); ok(await t.y() === 150, "a second tap goes back", await t.y());
    const spare = () => p.evaluate(() => { scrollTo(0, 1e6); const q = document.querySelector(".askf").getBoundingClientRect(); return Math.round(document.querySelector(".nav").getBoundingClientRect().top - q.bottom); }); ok(await spare() < 80, "the end of the page isn't an empty half screen", await spare());
    await p.evaluate(() => scrollTo(0, 150)); await t.tab("Ask"); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(100); ok(await spare() < 80, "nor after the Ask tab was used and left", await spare()); await p.evaluate(() => scrollTo(0, 150)); await t.tab("Ask");
    const ask = async (q) => { await p.fill(".askf input", q); await p.click(".askf button"); await p.clock.runFor(300); }, y = await top(".askf"); await ask("How is Wemby doing it?"); await p.waitForSelector("#talk .ab");
    ok(asks.length === 1 && asks[0].q === "How is Wemby doing it?" && Math.abs(await top(".askf") - y) < 2, "a question is asked once and the box stays put"); ok(await p.evaluate(() => app.busy()), "an answer being read counts as something to lose");
    await p.fill(".askf input", "half typed"); await p.focus(".askf input"); const b = await top("#box"); grow = `<p style="height:240px">More happened.</p>`; await tick();
    ok(await p.locator("text=More happened.").count() === 1 && Math.abs(await top("#box") - b) < 2, "the page above updates and the box stays under the thumb", `${await top("#box")} not ${b}`);
    ok(await p.inputValue(".askf input") === "half typed" && await p.isVisible("#talk .ab") && await p.evaluate(() => document.activeElement.matches(".askf input")), "what was typed, the answer and the keyboard stay");
    await ask("Who is number 24?"); await p.waitForFunction(() => document.querySelectorAll("#talk .old").length === 1 && document.querySelector("#talk .one .ab"));
    ok(asks.length === 2 && await p.locator(".old summary").textContent() === "How is Wemby doing it?", "the last answer folds away when another comes"); await p.click(".bh a"); ok(await t.at("/ask"), "Any topic opens the Ask page"); grow = ""; await t.done();
  },
  async "a tapped game stays pressed until its page is there"() {
    const t = await visit("/", { motion: true }), { p } = t; slow = 1200; const g = p.locator('main a[href^="/game/"]').first(), dim = () => g.evaluate((a) => +getComputedStyle(a.closest(".hasgo") ?? a).opacity);
    await g.click(EDGE); await p.waitForTimeout(200); ok(await dim() < 0.7, "it looks tapped while its page is on the way", await dim()); await p.waitForFunction(() => location.pathname.startsWith("/game/"));
    await p.waitForFunction(() => document.documentElement.go); await p.evaluate(() => document.documentElement.go.ready); const parts = await p.evaluate(() => [...new Set(document.getAnimations().map((a) => a.effect.pseudoElement?.match(/\((.*)\)/)?.[1]).filter(Boolean))].sort().join()); ok(parts === "nav,root" || parts === "root", "the graph slides with its page, not on its own", parts);
    slow = 0; await p.waitForTimeout(400); await p.click("main .back"); await t.at("/"); await p.waitForTimeout(400); ok(await dim() === 1, "and looks normal on the way back", await dim()); await t.done();
  },
  /** His pick "That player" (Dec 29 2026): an injured star on home opens his injury, everything else on the row the game. */
  async "an injured player on home"() {
    const t = await visit("/"), { p } = t, spots = () => p.evaluate(() => [...document.querySelectorAll("#live .pt")].map((e) => Math.round(e.getBoundingClientRect().top)).join());
    const names = p.locator("#live .ij"), n = await names.count(), was = await spots(); ok(n > 3, "there are some", n);
    for (let i = 0; i < Math.min(n, 4); i++) { const x = names.nth(i), who = await x.evaluate((b) => b.nextElementSibling.content.querySelector("h3").textContent); await x.click(); ok(await p.textContent("#sheet h3") === who && await p.isVisible("#sheet .hk"), "a tap opens his card", who); ok(new URL(p.url()).pathname === "/", "and not the game"); await p.keyboard.press("Escape"); await p.waitForTimeout(350); }
    ok(await spots() === was, "nothing on the page moved");
    const small = await names.evaluateAll((l) => l.map((b) => { const r = b.getBoundingClientRect(); let k = 0; for (let y = -12; y < r.height + 12; y++) { const e = document.elementFromPoint(r.left + r.width / 2, r.top + y); if (e?.closest(".ij") === b) k++; } return r.top > 20 && r.bottom < innerHeight - 90 ? k : 99; }).filter((k) => k < 17)); ok(!small.length, "no name loses its own line to the one above or under it", small.join());
    const fit = p.locator("#live .hasgo", { has: p.locator(".ps>span:not(.ij)") }).first(), href = await fit.locator(".rowgo").getAttribute("href"); await fit.locator(".ps>span:not(.ij)").first().click({ force: true }); ok(await t.at(href), "a healthy star opens the game"); await t.done();
  },
  async "the slide-up card"() {
    const t = await visit("/news/happened", { motion: true }), { p } = t, card = () => p.evaluate(() => { const s = document.getElementById("sheet"); return { open: s.open, top: s.getBoundingClientRect().top }; }); await p.evaluate(() => { scrollTo(0, 60); document.querySelector("[data-sheet]").scrollIntoView({ block: "center" }); }); await p.waitForTimeout(200); const y = await t.y();
    await p.locator("[data-sheet]").first().click(); await p.waitForTimeout(450); const up = await card(), cdp = await p.context().newCDPSession(p), touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 200, y }] });
    for (const from of [up.top + 90, up.top - 20]) { await touch("touchStart", from); for (let i = 1; i < 12; i++) { await touch("touchMove", from - i * 12); await p.waitForTimeout(16); } await touch("touchEnd"); await p.waitForTimeout(300); ok(await t.y() === y, "a drag on or above the card leaves the page behind alone", `${await t.y()} not ${y}`); }
    if (!(await card()).open) { await p.locator("[data-sheet]").first().click(); await p.waitForTimeout(450); }
    await p.mouse.click(200, up.top - 60); await p.waitForTimeout(110); const mid = await card(); ok(mid.open && mid.top > up.top + 10, "it slides away when closed", JSON.stringify([up, mid])); await p.waitForTimeout(350); ok(!(await card()).open, "and is closed after");
    await p.locator("[data-sheet]").first().click(); await p.waitForTimeout(450); ok(Math.abs((await card()).top - up.top) < 2, "and opens again in the same place"); await p.keyboard.press("Escape"); await p.waitForTimeout(400); ok(!(await card()).open, "Escape closes it");
    const pull = async (by, wait) => { await p.locator("[data-sheet]").first().click(); await p.waitForTimeout(450); const from = up.top + 60; await touch("touchStart", from); for (let i = 1; i <= 10; i++) { await touch("touchMove", from + (i * by) / 10); await p.waitForTimeout(wait); } const mid = await card(); await touch("touchEnd"); await p.waitForTimeout(400); return [Math.round(mid.top - up.top), (await card()).open]; };
    let r = await pull(170, 20); ok(r[0] > 120 && !r[1], "pulling the card down by its words closes it", r); r = await pull(50, 60); ok(r[0] > 20 && r[1], "a short slow pull lets it go back", r); ok(Math.abs((await card()).top - up.top) < 2 && await t.y() === y, "to the same place"); await t.done();
  },
  async "asking something else before the answer is there"() {
    const t = await visit("/ask"), { p } = t, held = () => p.evaluate(() => localStorage.getItem("nbaRun")), ask = async (q) => { await p.fill("#q", q); await p.click("#go"); await soon(held); }, empty = async () => await soon(async () => !(await p.locator(".card").count()) && await p.isVisible("#q"));
    await ask("Who is the best sophomore?"); await t.tab("Games"); await t.at("/"); await t.p.goto(BASE + "/ask"); ok(await soon(async () => (await p.locator(".card .q").allTextContents()).join() === "Who is the best sophomore?"), "opening Ask again shows the question still being answered"); await p.evaluate(() => { window.same = true; });
    await p.click("#again a"); ok(await empty() && !(await held()), "one tap gives an empty box"); await p.waitForTimeout(200); ok(await empty(), "and it stays empty");
    await ask("Who is the best rookie?"); await p.click("#again a"); ok(await empty() && !(await held()), "also straight after sending"); await p.click('.me a[href="/history"]'); await t.at("/history"); ok(await t.same(), "Past questions is one tap away"); await t.done();
  },
  /** src/askwait.ts: a question left while it is answered waits over the tabs, on every page but its own. */
  async "the bar for a question you left"() {
    for (const width of [390, 320]) {
      const t = await visit("/ask", { motion: width === 390 }), { p } = t, bar = () => p.evaluate(() => { const b = document.getElementById("wait"); return b.hidden ? "" : [...b.querySelectorAll("small,b")].map((x) => x.textContent).join(": "); }), says = (s) => soon(async () => (await bar()) === s), long = "Who is the best sophomore in the whole league right now, and who could pass him?"; await p.setViewportSize({ width, height: 740 });
      const send = async (q) => { await p.fill("#q", q); await p.click("#go"); await soon(() => p.evaluate(() => !!localStorage.getItem("nbaWait"))); }; await send(long); await p.waitForTimeout(300); ok(!(await bar()), `at ${width}: not over the question itself`);
      await t.tab("Games"); await t.at("/"); ok(await says(`Being answered now: ${long}`), `at ${width}: on Games it says what is being answered`, await bar()); await p.waitForTimeout(700);
      const at = await p.evaluate(() => { const r = (e) => e.getBoundingClientRect(), b = r(document.getElementById("wait")), n = r(document.querySelector(".nav")); return { l: b.left, r: innerWidth - b.right, h: b.height, gap: n.top - b.bottom, side: document.documentElement.scrollWidth - innerWidth, one: r(document.querySelector("#wait b")).height }; }); ok(at.l === 12 && at.r === 12 && at.gap === 10 && at.h >= 44 && at.h < 80 && at.one < 30 && at.side <= 0, `at ${width}: one line, just over the tabs`, JSON.stringify(at));
      await p.evaluate(() => scrollTo(0, 1e6)); await p.waitForTimeout(80); ok(await p.evaluate(() => { const k = [...document.querySelectorAll("main *")].filter((e) => e.offsetParent && !e.children.length && e.textContent.trim()); return Math.max(...k.map((e) => e.getBoundingClientRect().bottom)) <= document.getElementById("wait").getBoundingClientRect().top; }), `at ${width}: the end of the page can be read above it`);
      await t.tab("News"); await t.at("/news"); ok((await bar()).startsWith("Being answered"), `at ${width}: it stays from page to page`); ends = "done"; ok(await says(`Your answer is ready: ${long}`), `at ${width}: then says the answer is ready`, await bar());
      await t.tab("Ask"); await t.at("/ask"); ok(!(await bar()), `at ${width}: gone on the page that shows it`); await t.tab("Stats"); await t.at("/stats"); await says(`Your answer is ready: ${long}`); await p.click("#wait"); ok(await t.at("/q/1") && await t.same(), `at ${width}: a tap opens the answer`); await t.done();
    }
    const t = await visit("/ask"), { p } = t, bar = () => p.evaluate(() => { const b = document.getElementById("wait"); return b.hidden ? "" : b.textContent; }), held = () => p.evaluate(() => localStorage.getItem("nbaWait"));
    await p.fill("#q", "Who is the best rookie?"); await p.click("#go"); await soon(held); await p.click("#again a"); ok(await soon(async () => (await bar()).startsWith("Being answered now")), "on an empty Ask it is there too"); ends = "error"; ok(await soon(async () => (await bar()).startsWith("Couldn’t answer this")), "a failed question says so"); await p.click("#wait"); ok(await soon(async () => (await p.inputValue("#q")) === "Who is the best rookie?"), "and a tap has it ready to ask again"); ok(!(await bar()) && !(await held()), "then it is gone");
    ends = "running"; await p.click("#go"); await soon(held); await t.tab("Games"); await t.at("/"); await soon(bar); ends = ""; ok(await soon(async () => !(await bar()) && !(await held())), "a question that isn't yours, or is long gone, falls off"); hits = []; await p.waitForTimeout(3300); ok(!hits.some((h) => h.includes("state=1")), "and nothing keeps asking", hits.join()); await t.done();
  },
  async "waiting for an answer moves nothing"() {
    const t = await visit("/ask"), { p } = t; let w, res; script = (a, b) => { w = a; res = b; }; await p.fill("#q", "Why did the rockets lose today"); await p.click("#go"); for (let i = 0; i < 60 && !w; i++) await p.waitForTimeout(50);
    const at = (s) => p.locator(s).first().evaluate((e) => Math.round(e.getBoundingClientRect().top)), tops = [], look = async () => { await p.waitForTimeout(60); tops.push(await at("#again")); }; await look();
    for (const e of [{ t: "start", id: 1, model: "", who: "Daston" }, { t: "status", d: "Going through everything on the Houston Rockets and a very long name" }, { t: "nuggets", d: ["“New Year’s here now, All-Star be here before you know it.” Wallace, Dec 27", "Short"] }, { t: "status", d: "Writing the answer" }]) { w(e); await p.waitForTimeout(1050); await look(); }
    ok(new Set(tops).size === 1, "the buttons stay put while it looks things up", tops); w({ t: "text", d: "**The Rockets lost" }); await look(); ok(tops.at(-1) === tops[0], "and when the first words arrive", tops); ok(!(await p.textContent(".ans")).includes("*"), "with no stray marks");
    const a = await at(".ans"); w({ t: "text", d: " because** of threes.\n\nMore." }); await p.waitForTimeout(80); const b = await at(".ans"); w({ t: "src", s: { n: 1, speaker: "NBC Sports", show: "NBC Sports", date: "2026-12-30", quote: "Found on the web. Reported: Curry is out.", link: "https://example.com/a" } }); w({ t: "src", s: { n: 2, speaker: "Zach Lowe", show: "The Zach Lowe Show", date: "2026-12-29", quote: "He looks tired.", link: "https://example.com/v?x=1&t=65" } }); w({ t: "done", id: 1, qid: 1 }); res.end(); await p.waitForTimeout(150); ok(a === b && a === await at(".ans"), "the answer never moves once it starts", [a, b, await at(".ans")]);
    const src = await p.locator(".srcs li").allTextContents(); ok(src[0] === "NBC Sports · Dec 30Reported: Curry is out.Open" && src[1] === "Zach Lowe · The Zach Lowe Show · Dec 29“He looks tired.”Listen at 1:05", "a web story is named once, isn't in quotation marks and is opened, not listened to", src.join(" | ")); await t.done();
  },
  /** His recording, Dec 30 2026 ("a dozen pain points of frustration and lack of polish"): an answer that lands in one piece, coming back from another app, and leaving. */
  async "a question from sending to its answer"() {
    const t = await visit("/ask", { motion: true }), { p } = t; let w, res, n = 0; const snap = { t: "snap", text: "", step: "Writing the answer", quick: true, nuggets: ["“One.” A, Dec 1", "“Two.” B, Dec 2"], t0: 0, now: 5000 };
    script = (a, b) => { w = a; res = b; if (n++) w(snap); }; await p.fill("#q", "What has changed for Steph?"); await p.click("#go"); await soon(() => !!w); w({ t: "start", id: 1, model: "", who: "Daston" }); w({ t: "status", d: "Writing the answer" }); w({ t: "nuggets", d: snap.nuggets });
    await soon(() => p.evaluate(() => !!JSON.parse(localStorage.getItem("nbaWait"))[0].qid)); ok(await p.evaluate(() => JSON.parse(localStorage.getItem("nbaWait"))[0].qid === 1), "the bar knows the question before you leave it");
    await p.evaluate(() => { window.seen = []; const s = document.querySelector(".stat"); new MutationObserver(() => window.seen.push(s.textContent)).observe(s, { childList: true, characterData: true, subtree: true }); });
    const was = n; await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); ok(await soon(() => n > was), "coming back from another app asks again"); await p.waitForTimeout(200); const said = await p.evaluate(() => window.seen.join("|")); ok(!/Reconnecting|Thinking/.test(said), "and never says Reconnecting or starts over", said);
    ok((await p.textContent(".nug")).startsWith("Found so far"), "what was found is still there"); w({ t: "status", d: "Checking every line against the sources" }); w({ t: "fix", d: "**The big change is availability.**" }); await p.waitForTimeout(100);
    const y = await p.evaluate(() => ({ nug: document.querySelectorAll(".nug").length, a: document.querySelector(".ans").getBoundingClientRect().top, s: document.querySelector(".stat").getBoundingClientRect().top })); ok(!y.nug && y.s > y.a, "an answer that comes whole takes the quote's place, with the status under it", JSON.stringify(y));
    await t.tab("Games"); await t.at("/"); await soon(() => p.isVisible("#wait")); const q = P["/q/1"], rid = await p.evaluate(() => JSON.parse(localStorage.getItem("nbaWait"))[0].rid); P["/q/1"] = q.replace('"rid":""', `"rid":"${rid}"`); ok(P["/q/1"] !== q, "the saved page has a place for its question's address"); await p.click("#wait"); await p.waitForFunction(() => document.documentElement.dataset.go).finally(() => { P["/q/1"] = q; }); await p.waitForTimeout(150); const o = await p.evaluate(() => { const g = document.documentElement; return getComputedStyle(g, "::view-transition-old(wait)").opacity; }); ok(o === "0", "the bar is gone while its own page slides in", o); await t.at("/q/1");
    res.end(); await t.done();
  },
  async "swiping back over a graph"() {
    const t = await visit("/game/401900003"), { p } = t, on = (x) => p.evaluate((x) => { const b = document.querySelector(".gc .wpb"), r = b.getBoundingClientRect(); b.setPointerCapture = () => {}; b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", clientX: x, clientY: r.top + 20, pointerId: 5 })); const o = b.classList.contains("on"); b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 5 })); return o; }, x);
    ok(!(await on(10)), "a swipe from the edge doesn't move the graph"); ok(await on(120), "a thumb on it still does"); await t.done();
  },
  /** src/touch.ts: a finger on a graph over time. It reads real days and games only, and nothing on the page moves. */
  async "a finger on a graph"() { await finger(390); },
  async "a finger on a graph, small phone"() { await finger(320); },
  /** The house charts where they stand alone (CHART_JS in src/touch.ts): slide, let go, tap, tap again. */
  /** Under the basket half the ring was off the court and said "3 shots, too few to judge", and its words were under the bar with his name (his recording, Dec 29 2026). */
  async "the ring on a shot chart stays on the court"() {
    for (const width of [390, 320]) {
      const t = await visit("/player/5041939", { motion: true }), { p } = t; await p.setViewportSize({ width, height: 740 }); const at = () => p.evaluate(() => { const b = (q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }; return { court: b(".sc"), ring: b(".hl .ri"), tag: b(".stg"), bar: b(".slim.on"), said: document.querySelector(".stg")?.innerText }; });
      await p.evaluate(() => { const r = document.querySelector(".sc").getBoundingClientRect(); scrollTo(0, scrollY + r.top + r.height * .55 - 90); }); await p.waitForTimeout(350); const { court: c, bar } = await at(); ok(!!bar, `at ${width}: the bar with his name is there`);
      await p.mouse.move((c.l + c.r) / 2 + 9, c.b - 3); await p.mouse.down(); const out = [], under = []; let first = "";
      for (const [x, y] of [[(c.l + c.r) / 2, c.b - 2], [c.l + 2, c.b - 2], [c.r - 2, c.b - 2], [(c.l + c.r) / 2, bar.b + 30]]) { await p.mouse.move(x, y); await p.waitForTimeout(60); const s = await at(); first ||= s.said; if (s.ring.l < s.court.l - 1 || s.ring.r > s.court.r + 1 || s.ring.b > s.court.b + 1 || s.ring.t < s.court.t - 1) out.push(JSON.stringify(s.ring)); if (s.tag.t < s.bar.b) under.push(s.tag.t); }
      await p.mouse.up(); ok(!out.length, `at ${width}: the whole ring is on the court`, out.join()); ok(!under.length, `at ${width}: its words are never under the bar`, under.join()); ok(parseInt(first) > 50, `at ${width}: under the basket it reads his shots at the rim`, first); await t.done();
    }
  },
  async "a finger on the house charts"() {
    for (const [path, sel, read, good] of [["/charts", ".ls:not(.tr):not(.sh) svg", ".ls-n", /^[A-Z\d][\w ]+ [\d.−]+%?$/], ["/charts", ".tr:not([data-one]) svg", ".hl text.tg", /^[A-Z][a-z]{2} \d+: [\d−+]+%?$/], ["/charts", ".tr[data-one] svg", ".hl text.tg", /^20\d\d-\d\d(, league [\d.]+%?)?$/], ["/player/5041939", ".sc", ".stg", /shots?.*(points each.*league’s \d\.\d\d|too few to judge|from here)$/], ["/q/1", ".sc", ".stg", /shots?.*(points each.*league’s \d\.\d\d|too few to judge|from here)$/]]) for (const width of [390, 320]) {
      const t = await visit(path), { p } = t, name = `${path} ${sel} at ${width}`; await p.setViewportSize({ width, height: 740 }); await p.waitForSelector(sel, { state: "attached" }); const e = p.locator(`${sel}:visible`).first(); await e.evaluate((x) => x.scrollIntoView({ block: "center" })); await p.waitForTimeout(80);
      const b = await e.boundingBox(), y = b.y + b.height * 0.6, said = new Set(), where = () => p.evaluate(() => [...document.querySelectorAll("main *:not(svg *):not(.stg):not(.stg *)")].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height].map((v) => Math.round(v * 2)); }).join()), now = () => p.evaluate((r) => { const e = document.querySelector(r); return e ? [...e.childNodes].map((x) => x.textContent).join(" ") : ""; }, read), was = await where();
      await p.mouse.move(b.x + b.width / 2, y); await p.mouse.down(); for (const k of [0.3, 0.45, 0.6, 0.98]) { await p.mouse.move(b.x + b.width * k, y); const s = await now(); said.add(s); ok(good.test(s), `${name}: reads well`, s); const r = await p.evaluate((r) => { const q = document.querySelector(r).getBoundingClientRect(); return [q.left, q.right, document.documentElement.scrollWidth]; }, read); ok(r[0] >= -1 && r[1] <= width + 1 && r[2] <= width, `${name}: stays on the screen`, r); ok(await where() === was, `${name}: nothing moves`); }
      await p.mouse.up(); ok(said.size > 2, `${name}: sliding changes it`, [...said].join(" | ")); ok(!await now() && !await p.locator(".hl, .ls-t").count(), `${name}: letting go puts it back`);
      const dot = sel.startsWith(".ls:") ? await e.locator("circle.o").first().evaluate((c) => { const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }) : [b.x + b.width / 2, y];
      await p.mouse.click(...dot); ok(good.test(await now()), `${name}: a tap keeps it`, await now()); await p.mouse.click(...dot); ok(!await now() && await where() === was, `${name}: a second tap undoes it`); await t.done();
    }
  },
  /** A scroll that starts on a graph scrolls, and a finger that rests first holds the page still. Real touches: a mouse can't show this. */
  async "scrolling from a graph"() {
    for (const [path, sel] of [["/award/mvp", ".ac svg:visible"], ["/player/5041939", ".gw>div:not([hidden]) .cr svg:visible"], ["/team/dal", ".gw>div:not([hidden]) .tr svg:visible"], ["/player/5041939", ".sc"]]) {
      const t = await visit(path), { p } = t, cdp = await p.context().newCDPSession(p), T = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
      await p.evaluate(() => { document.body.style.paddingBottom = "900px"; });
      for (const rest of [0, 260]) for (const way of [-1, 1]) {
        await p.locator(sel).evaluate((e) => e.scrollIntoView({ block: "center" })); await p.evaluate(() => scrollY < 150 && document.querySelector("main").style.setProperty("padding-top", "400px")); await p.locator(sel).evaluate((e) => e.scrollIntoView({ block: "center" })); await p.waitForTimeout(100);
        const b = await p.locator(sel).boundingBox(), x = b.x + 120, y = b.y + b.height / 2, was = await t.y(); await T("touchStart", x, y); if (rest) await p.waitForTimeout(rest); const held = await p.locator(".hl").count(); for (let i = 1; i <= 8; i++) { await T("touchMove", x, y + way * i * 10); await p.waitForTimeout(16); } await T("touchEnd"); await p.waitForTimeout(400);
        const moved = await t.y() - was; ok(rest ? held === 1 && Math.abs(moved) < 2 : !held && moved * -way > 40, `${path}: ${rest ? "a finger that rests holds the page" : "a scroll goes through"}, ${way > 0 ? "down" : "up"}`, `${held} ${moved}`); ok(!await p.locator(".hl").count(), `${path}: nothing is left on the graph`);
      }
      await t.done();
    }
  },
  /** Rows went gray under a thumb that was only scrolling (his recordings, Dec 29 and 30 2026). */
  async "a scroll never presses a row"() {
    const t = await visit("/news"), { p } = t, cdp = await p.context().newCDPSession(p), T = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] }), a = p.locator("main a:not(.back):visible").first();
    const look = () => a.evaluate((e) => +getComputedStyle(e).opacity), b = await a.boundingBox(), x = b.x + 60, y = b.y + 20, was = await t.y();
    // a page made by hand has no touch press in every engine, so the finger's row is held down with the browser's own switch
    const { root } = await cdp.send("DOM.getDocument"); await cdp.send("CSS.enable"); const css = await a.evaluate((e) => { e.id ||= "pressme"; return `#${CSS.escape(e.id)}`; }), { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: css }); await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["active"] });
    await p.waitForTimeout(200); ok(await look() < 0.7, "a resting thumb presses the row", await look());
    await T("touchStart", x, y); await T("touchMove", x, y - 20); await p.waitForTimeout(40); ok(await look() === 1, "once it moves the row looks as it did", await look());
    for (let i = 3; i < 9; i++) await T("touchMove", x, y - i * 10); await T("touchEnd"); await p.waitForTimeout(60); ok(await look() === 1, "and stays so while the phone still holds it pressed", await look());
    await p.waitForTimeout(400); await T("touchStart", x, 300); await p.waitForTimeout(200); ok(await look() < 0.7, "the next touch can press again", await look()); await T("touchEnd"); await t.done();
  },
  async "no signal"() {
    const t = await visit(), { p } = t; down = true; await t.tab("News"); await p.waitForSelector("#oops:not([hidden])"); ok(await t.at("/") && await t.on() === "Games" && await t.same(), "it says so and stays where you were"); down = false; await t.tab("News"); ok(await t.at("/news") && await t.same(), "the next tap works");
    await p.reload(); await p.evaluate(() => { window.same = true; }); down = true; await p.goBack(); await p.waitForSelector("main button"); ok((await p.textContent("main")).includes("Couldn’t load this page"), "going back without a signal says so"); down = false; await p.click("main button"); await p.waitForSelector("#live"); ok(await t.same(), "and Try again loads it"); await t.done();
  },
  /** src/offline.ts: the app opened without a signal. The worker is the real one; the site is cut off under it. */
  async "opened with no signal"() {
    const t = await visit("/", { worker: "sw.js" }), { p } = t, line = () => p.evaluate(() => document.getElementById("nosig")?.textContent ?? ""), online = () => p.evaluate(() => { window.dispatchEvent(new Event("online")); }), gone = () => p.waitForFunction(() => !document.getElementById("nosig"), null, { timeout: 6000 });
    const age = (path, ms) => p.evaluate(async ([path, ms]) => { const c = await caches.open("pages-1"); for (const k of [path, "/part" + path]) { const r = await c.match(k); if (r) { const h = new Headers(r.headers); h.set("x-at", String(+h.get("x-at") - ms)); await c.put(k, new Response(await r.text(), { headers: h })); } } }, [path, ms]);
    await kept(p); ok(await line() === "", "with a signal there is no line"); extra = '<i id="late"></i>'; await online(); await p.waitForSelector("#late", { state: "attached" }); await p.waitForTimeout(200);
    const all = await p.locator('main a[href^="/game/"]').evaluateAll((l) => [...new Set(l.map((a) => a.getAttribute("href")))]), [never, seen] = all; await p.locator(`main a[href="${seen}"]`).first().click(EDGE); await t.at(seen); await t.tab("News"); await t.at("/news"); await p.waitForTimeout(200);
    const log = []; for (const e of ["framenavigated", "requestfailed", "console", "crash", "request"]) p.on(e, (x) => log.push(`${e} ${x.url?.() ?? x.text?.()} ${e === "requestfailed" ? x.failure()?.errorText : ""}${e === "request" && x.isNavigationRequest() ? "NAV" : ""}`.replaceAll(BASE, "")));
    down = true; await p.goto(BASE + "/"); ok(/^No signal\. Scores as of \d+:\d\d\s[AP]M\.$/.test(await line()), "home opens with the time it was last seen", await line()); ok(await p.locator("#late").count() === 1, "as the last update left it, not as it was first opened"); ok(await p.isVisible("#days") && await p.isVisible(".nav"), "and it is the usual page");
    await p.evaluate(() => { window.same = true; }); await p.locator(`main a[href="${seen}"]`).first().click(EDGE); ok(await t.at(seen) && /Scores as of/.test(await line()) && await t.same(), "a game opened before opens, without a reload", JSON.stringify([await line(), await p.evaluate(() => [location.href, window.same, performance.getEntriesByType("navigation")[0]?.type, document.querySelector("meta[name=build]")?.content, navigator.serviceWorker.controller?.state]), log.slice(-30)]));
    await t.tab("News"); ok(await t.at("/news") && /^No signal\. News as of/.test(await line()), "so does News", await line()); await t.tab("Games"); await t.at("/"); await p.locator(`main a[href="${never}"]`).first().click(EDGE); await p.waitForSelector("#oops:not([hidden])"); ok(await t.at("/"), "a game never opened says it couldn't load");
    await p.goto(BASE + "/stats"); ok((await p.textContent("main")).includes("Couldn’t load this page") && await p.isVisible(".nav"), "a page never saved says so, with the bar in place"); down = false; await p.click("main button"); await p.waitForFunction(() => !document.querySelector("[data-off]")); ok(await t.at("/stats"), "and Try again opens it");
    await age("/", 86400_000); await age("/news", 3 * 86400_000); down = true; await p.goto(BASE + "/"); ok(/as of yesterday, \d/.test(await line()), "yesterday's says so", await line()); await p.goto(BASE + "/news"); ok(/News as of [A-Z][a-z]{2} \d+, \d/.test(await line()), "and an older one gives the date", await line());
    // the signal is back
    await p.evaluate(() => { window.same = true; scrollTo(0, 500); }); await p.waitForTimeout(200); const at = () => p.evaluate(() => { const e = [...document.querySelectorAll("main li, main p, main a")].find((x) => x.getBoundingClientRect().top > 100 && x.textContent.trim()); return [e.textContent.slice(0, 40), Math.round(e.getBoundingClientRect().top)]; }), was = await at();
    down = false; await online(); await gone(); await p.waitForTimeout(100); const now = await at(); ok(await t.same() && was[0] === now[0] && Math.abs(was[1] - now[1]) < 2, "when the signal is back News is new again and nothing jumped", JSON.stringify([was, now]));
    down = true; await p.goto(BASE + "/"); ok(await line() !== "", "home again without"); down = false; await online(); await gone(); ok(true, "and its line goes too"); await t.done();
  },
  async "the signal comes back while a try hangs"() {
    const t = await visit("/"), { p } = t; await p.waitForTimeout(300); hang = true; const n = hits.length; await p.evaluate(() => { window.dispatchEvent(new Event("online")); }); await soon(() => hits.length > n); hang = false; extra = '<i id="back"></i>'; await p.evaluate(() => { window.dispatchEvent(new Event("online")); });
    await p.waitForSelector("#back", { state: "attached", timeout: 4000 }); ok(true, "the scores are asked for again at once"); await t.done();
  },
  async "signal lost while reading"() {
    const t = await visit("/", { worker: "sw.js" }), { p } = t, again = () => p.evaluate(() => { window.dispatchEvent(new Event("online")); }), line = () => p.evaluate(() => document.getElementById("nosig")?.textContent ?? ""), top = () => p.evaluate(() => Math.round(document.querySelector("#live").getBoundingClientRect().top)); await kept(p); await p.waitForTimeout(300);
    down = true; await again(); await p.waitForTimeout(400); ok(await line() === "", "one missed update says nothing"); await p.evaluate(() => scrollTo(0, 300)); await p.waitForTimeout(100); const a = await top(); await again(); await p.waitForSelector("#nosig", { state: "attached" }); await p.waitForTimeout(100); ok(/Scores as of \d/.test(await line()) && Math.abs(await top() - a) < 2, "two do, and what is being read stays put", [a, await top()]);
    down = false; await again(); await p.waitForFunction(() => !document.getElementById("nosig"), null, { timeout: 6000 }); await p.waitForTimeout(100); ok(Math.abs(await top() - a) < 2 && await t.same(), "back again: the line goes, nothing moves", [a, await top()]); await t.done();
  },
  async "weak signal, a new version, signing out, the off switch"() {
    const t = await visit("/", { worker: "sw.js" }), { p } = t, line = () => p.evaluate(() => document.getElementById("nosig")?.textContent ?? ""), version = () => p.evaluate(() => document.querySelector("meta[name=build]").content), keys = () => p.evaluate(async () => (await (await caches.open("pages-1")).keys()).map((k) => new URL(k.url).pathname)); await kept(p);
    hang = true; const s = Date.now(); await p.goto(BASE + "/", { waitUntil: "domcontentloaded" }); const took = Date.now() - s; ok(await line() !== "" && took > 3500 && took < 7000, "a site that doesn't answer: the saved page after 4 seconds", took); hang = false; server.closeAllConnections();
    await p.goto("about:blank"); /* an open page would reload itself for the new version at the same moment */ build = "v2"; await p.goto(BASE + "/"); ok(await version() === "v2" && await line() === "", "a new version shows on the next opening"); await p.waitForTimeout(200); down = true; await p.goto(BASE + "/"); ok(await version() === "v2", "and is what is kept"); down = false;
    await p.goto(BASE + "/news"); await p.waitForTimeout(200); await p.goto("about:blank"); build = "v3"; await p.goto(BASE + "/"); await p.waitForTimeout(300); down = true; let loads = 0; p.on("framenavigated", () => loads++); await t.tab("News"); await p.waitForFunction(() => document.getElementById("nosig") && location.pathname === "/news"); await p.waitForTimeout(900); ok(loads <= 2, "a page saved under an older version opens once and doesn't go round in circles", loads); down = false;
    signedOut = true; await p.goto(BASE + "/"); await p.waitForTimeout(200); down = true; await p.goto(BASE + "/"); ok(!await p.locator("#signin").count(), "a sign-in page is never kept as home"); down = false; await p.goto(BASE + "/logout"); await p.waitForTimeout(300); ok(!(await keys()).length, "signing out forgets every page", (await keys()).join()); down = true; await p.goto(BASE + "/"); ok((await p.textContent("main")).includes("Couldn’t load this page"), "so nothing private opens after it"); down = signedOut = false;
    await p.goto(BASE + "/"); await p.waitForTimeout(300); ok((await keys()).includes("/"), "signed in again, it is kept again"); await p.evaluate(() => { const f = document.createElement("form"); f.method = "post"; f.action = "/login"; document.body.append(f); f.submit(); }); await p.waitForTimeout(500); ok(posts.length === 1, "signing in still reaches the site");
    await p.goto(BASE + "/"); await p.waitForTimeout(300); await p.goto(BASE + "/news"); await p.waitForTimeout(300); ok((await keys()).includes("/") && (await keys()).includes("/news"), "two pages kept"); whose = "nobody"; await p.goto(BASE + "/"); await p.waitForTimeout(400); ok(!(await keys()).some((k) => k.includes("news")), "a sign-in that ended by itself: the last person's pages go, only the new one stays", (await keys()).join()); whose = "daston";
    await p.evaluate(async () => { await fetch("/f/mark.png"); await fetch("/api/taps", { method: "POST", body: "{}" }); }); hits = []; await p.evaluate(() => fetch("/f/mark.png")); ok(!hits.includes("/f/mark.png") && taps.length === 1, "a picture is asked for once, a tap goes straight through");
    worker = "sw-off.js"; await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update())); await has(p, async () => !(await caches.keys()).length, 400); /* up to 20 s: Safari's engine keeps the old worker until the unanswered request above is given up on, GIVE_UP in src/offline.ts */ down = true; ok(await p.goto(BASE + "/").then(() => false, () => true), "switched off, it keeps nothing and steps aside"); await p.context().close();
  },
  async "a newer version or a sign-in page"() {
    const t = await visit(), { p } = t; build = "newer"; await t.tab("News"); await p.waitForFunction(() => window.same === undefined); ok(await t.at("/news"), "a newer version loads in full"); await p.evaluate(() => { window.same = true; });
    signedOut = true; await t.tab("Ask"); await p.waitForSelector("#signin"); ok(true, "a sign-in page shows"); await t.done();
  },
  async "what a phone reports"() {
    told = []; const t = await visit("/", { motion: true }), { p } = t, errors = () => told.filter((x) => x.error), times = () => told.flatMap((x) => x.times ?? []), away = (h) => p.evaluate((h) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); document.dispatchEvent(new Event("visibilitychange")); }, h);
    slow = 300; await p.locator('main a[href^="/game/"]').first().click(EDGE); await p.waitForFunction(() => location.pathname.startsWith("/game/")); await p.waitForTimeout(700); slow = 0; await p.click("main .back"); await t.at("/"); await p.waitForTimeout(500);
    ok(!told.length, "nothing is sent while the app is in use", JSON.stringify(told)); await away(true); await p.waitForTimeout(150);
    ok(times().length === 1 && /^\/game\/\d+$/.test(times()[0][0]) && times()[0][1] >= 300 && times()[0][1] < 2500, "putting it away sends how long the game took to open, and not the page that was still there", JSON.stringify(told)); await away(false);
    told = []; slow = 300; await p.locator('main a[href^="/game/"]').first().click(EDGE); await away(true); await away(false); await p.waitForFunction(() => location.pathname.startsWith("/game/")); await p.waitForTimeout(500); slow = 0; await away(true); await p.waitForTimeout(100); ok(!times().length, "a page that opened while the app was away isn't timed", JSON.stringify(told)); await away(false);
    ok(!errors().length && !t.errors.length, "no error so far"); await p.evaluate(() => { for (let i = 0; i < 3; i++) setTimeout(() => { null.x; }, 0); Promise.reject(new Error("a promise")); Promise.reject(new TypeError("Load failed")); fetch("/api/x", { signal: AbortSignal.abort() }); }); await p.waitForTimeout(300);
    ok(errors().length === 2 && errors().some((x) => /^TypeError: /.test(x.error)) && errors().some((x) => x.error === "Error: a promise") && errors().every((x) => x.page.startsWith("/game/") && x.build === "v1" && x.at !== undefined), "each script error is told once, with the page and the version; no signal is not one", JSON.stringify(told)); await p.context().close();
  },
  async "the welcome, once"() {
    const was = P["/"]; P["/"] = file("welcome"); try {
      const t = await visit("/", { motion: true }), { p } = t, up = () => p.evaluate(() => !document.getElementById("wel").hidden), top = () => p.evaluate(() => document.querySelector(".wsc").scrollTop); await p.waitForTimeout(300);
      ok(await up() && await top() === 0 && await p.evaluate(() => { const b = document.querySelector(".tabs a").getBoundingClientRect(); return !document.elementFromPoint(b.x + 9, b.y + 9).closest(".tabs"); }), "it covers the bar and opens at its own top");
      await p.click("#wel [data-in]"); ok(await soon(async () => !(await up())) && await p.isVisible(".tabs") && !(await p.locator("[inert]").count()), "the button closes it and home works"); await p.reload(); ok(!(await up()), "it doesn't come back"); await t.done();
      const u = await visit("/", { motion: true }), q = u.p; await q.evaluate(() => { const a = document.querySelectorAll(".ps5")[1]; a.scrollIntoView(); a.click(); }); await q.waitForFunction(() => location.pathname.startsWith("/game/")); ok(await soon(() => q.isVisible(".tabs")), "a poster opens its page, with the bar back");
      await q.goBack(); await u.at("/"); ok(await soon(() => q.evaluate(() => document.getElementById("wel").hidden && !document.querySelector("[inert]"))), "and going back finds home"); await u.done();
      const w = await visit("/"), r = w.p; await r.evaluate(() => { const s = document.querySelector(".wsc"); s.scrollTop = s.scrollHeight; }); await r.waitForTimeout(200); await r.reload(); ok(await r.evaluate(() => document.getElementById("wel").hidden), "reaching the last one counts as seen"); await w.done();
    } finally { P["/"] = was; }
  },
  async "back from another app, the page is where it was"() {
    const was = P["/"]; try {
      for (const [path, name, html] of [["/", "the welcome", "welcomeinvited"], ["/", "home", "home"], ["/news", "News"], ["/game/1", "a game"]]) {
        P["/"] = file(html ?? "home"); const t = await visit(path), { p } = t, away = (h) => p.evaluate((h) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); document.dispatchEvent(new Event("visibilitychange")); }, h), y = () => p.evaluate(() => { const w = document.getElementById("wel"); return Math.round(w && !w.hidden ? document.querySelector(".wsc").scrollTop : scrollY); }); await p.waitForTimeout(400);
        for (const [far, first] of [[0, true], [330, true], [330, false]]) { // `first` = told it is away before the size changes, or only after
          if (far) { await p.mouse.move(195, 400); await p.mouse.wheel(0, far); await p.waitForTimeout(700); } const from = await y(), ends = [];
          for (const [width, height] of [[844, 300], [390, 2000], [1, 1]]) { if (first) await away(true); await p.setViewportSize({ width, height }); await p.waitForTimeout(80); if (!first) await away(true); await p.setViewportSize({ width: 390, height: 740 }); await p.waitForTimeout(80); await away(false); await p.waitForTimeout(250); ends.push(await y()); }
          ok((far === 0 || from > 100) && ends.every((e) => Math.abs(e - from) < 4), `${name} from ${from}${first ? "" : ", size first"}`, ends.join());
        }
        const a = await y(); await p.mouse.move(195, 400); await p.mouse.wheel(0, -a); await p.waitForTimeout(800); ok(await y() < a - 60, `${name}: and it scrolls freely after`, `${a} to ${await y()}`); await t.done();
      }
    } finally { P["/"] = was; }
  },
  async "signing in brings you back"() {
    const was = P["/"]; P["/"] = file("guesthome"); try {
      const t = await visit("/"), { p } = t, link = await p.evaluate(() => [...document.querySelectorAll(".vm")].at(-1).querySelector('a[href^="/game/"]').getAttribute("href")), id = link.split("/")[2]; taps = []; starts = [];
      const place = () => p.evaluate((l) => Math.round(document.querySelector(`a[href="${l}"]`).getBoundingClientRect().top), link); await p.evaluate((l) => document.querySelector(`a[href="${l}"]`).scrollIntoView({ block: "center" }), link); await p.waitForTimeout(150); const y = await p.evaluate(() => scrollY);
      const hurt = p.locator(".vm .ij").first(); await hurt.click(); ok(await p.locator("#sheet[open]").isVisible() && !(await p.locator("#sheet[open] [data-google]").count()), "an injured name beside a ball opens his injury, not the sign-in card"); await p.locator("#sheet .grab").click(); await p.locator("#sheet[open]").waitFor({ state: "detached" }).catch(() => {}); await p.waitForTimeout(350); await p.evaluate((l) => document.querySelector(`a[href="${l}"]`).scrollIntoView({ block: "center" }), link); await p.waitForTimeout(150); starts = [];
      await p.locator(".vm").last().locator(".hit[data-sheet]").click(); await p.locator("#sheet[open] [data-google]").waitFor(); ok(await soon(() => starts.length === 1 && starts[0].ready), "the person check runs while the card is read", JSON.stringify(starts));
      await p.click("#sheet [data-google]"); await p.locator(".vt").first().waitFor(); ok(await soon(async () => Math.abs((await p.evaluate(() => scrollY)) - y) < 3), `back at the same spot (${y}, ${await p.evaluate(() => scrollY)}, row at ${await place()})`);
      ok(await soon(() => taps.some((x) => x.id === id && x.tap === 1)) && taps.length === 1, "the ball that was tapped is marked by itself, once", JSON.stringify(taps)); const m = await p.evaluate((g) => { const r = document.querySelector(`.vt[data-g="${g}"]`); return [r.classList.contains("lit"), r.querySelector("em").textContent].join(); }, id); ok(m === "true,Daston", "and shows whose it is", m);
      taps = []; await p.reload(); await p.waitForTimeout(400); ok(!taps.length, "a reload doesn't mark it again"); await t.done();
    } finally { P["/"] = was; }
  },
  async "a way out of other apps"() {
    const was = P["/"]; P["/"] = file("guestinapp"); try {
      const t = await visit("/"), { p } = t; await p.locator("#sheet[open]").waitFor(); const s = await p.textContent("#sheet"); ok(/Google can’t sign you in inside Instagram\. Open the site in Safari and sign in there\./.test(s) && /Open in Safari/.test(s) && !/Continue with Google/.test(s), "the card says why and offers Safari", s);
      ok((await p.evaluate(() => location.pathname)).startsWith("/join/"), "the address stays the invite, for the app's own menu"); ok(!(await p.evaluate(() => [...document.querySelectorAll("template")].some((t) => t.content.querySelector("[data-google]")))), "no card on the page still offers Google"); await t.done();
    } finally { P["/"] = was; }
  },
  async "quick thumbs"() {
    const t = await visit("/", { motion: true }), { p } = t; for (let i = 0; i < 12; i++) await p.evaluate((i) => document.querySelectorAll(".tabs a")[[1, 2, 0][i % 3]].click(), i); await p.evaluate(() => document.querySelectorAll(".tabs a")[1].click());
    ok(await t.at("/news") && await t.on() === "News" && await p.locator("main").count() === 1, "the last tap wins"); await t.tab("Games"); await t.at("/"); await p.locator('main a[href^="/game/"]').first().click(EDGE); await p.waitForFunction(() => location.pathname.startsWith("/game/")); await p.click("main .back"); await t.at("/"); await p.waitForTimeout(500);
    ok(await soon(() => p.evaluate(() => !document.documentElement.dataset.go)) && await p.isVisible("#days"), "the slide finishes and cleans up"); for (let i = 0; i < 15; i++) { await p.evaluate(() => document.querySelector('main a[href^="/game/"],main .back').click()); await p.waitForTimeout(30); } ok(await t.same(), "and many pages in a row never reload"); await t.done();
  },
};
/** Real finger movements and the space behind the clock need Chromium's own controls: Playwright can't do either in Safari's engine. */
const chromiumOnly = (f) => /newCDPSession|icon: true/.test(String(f));
const arg = process.argv[3] ?? "", [part, parts] = (/^--part=(\d+)\/(\d+)$/.exec(arg) ?? [0, 1, 1]).slice(1).map(Number), only = arg.startsWith("--") ? "" : arg;
const todo = Object.entries(tests).filter(([k]) => k.includes(only)).filter(([k, f]) => { const skip = engine !== "chromium" && chromiumOnly(f); if (skip && part === 1) console.log(`not in ${engine}: ${k}`); return !skip; }).filter((_, i) => i % parts === part - 1);
// What fails gets one more try by itself: a machine that stalls for a moment doesn't stall twice, and a page that is broken fails again. The first try is still printed, so a check that needs it often gets noticed
const attempt = async (name, f) => { wrong = []; try { await f(); } catch (e) { wrong.push(`${name} ${String(e).split("\n")[0]} (at ${/app-check\.mjs:[\d:]+/.exec(e.stack ?? "")?.[0]})`); } return wrong; };
for (const [name, f] of todo) { const first = await attempt(name, f); if (!first.length) continue; const again = await attempt(name, f); if (again.length) { bad += again.length; for (const w of again) console.log("FAIL", w); } else console.log(`second try passed: ${name} (first: ${first.join("; ").slice(0, 300)})`); }
await browser.close(); server.close(); server.closeAllConnections();
console.log(bad ? `${bad} of ${n} FAILED` : `${n}/${n} passed`); process.exit(bad ? 1 : 0);
