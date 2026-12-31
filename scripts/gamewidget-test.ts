/** The iPhone widget's two tools: they say what home says, a tap lands as home's would, and only a connection made by a signed-in person can save one. Run: npm run test:gamewidget */
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { setPassword, startSession } from "../src/auth";
import { appsOf, disconnect, testKey } from "../src/connect";
import { clockOf, gameGroups } from "../src/gamelist";
import { mark, tonight } from "../src/gamewidget";
import { fullGames, slateNow } from "../src/live";
import { mcpRoute } from "../src/mcp";
import { todaysPicks } from "../src/picks";
import { SIDE, faceSvg, pack } from "../src/widgetface";
import { oauthRoutes } from "../src/oauth";
import { tapsOn } from "../src/taps";
import { fakeKv } from "./stubs/kv";
let bad = 0, n = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { bad++; console.error("FAIL", m, got); } };

const db = new DatabaseSync(":memory:"), st = (sql: string, b: any[] = []): any => ({ bind: (...x: any[]) => st(sql, x), run: async () => { const r = db.prepare(sql).run(...b); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }, all: async () => ({ results: db.prepare(sql).all(...b) }), first: async () => db.prepare(sql).get(...b) ?? null });
db.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT)");
const env = { SESSION_SECRET: "s", OAUTH_KV: fakeKv().OAUTH_KV, DB: { prepare: (s: string) => st(s), batch: async (xs: any[]) => { const o = []; for (const x of xs) o.push(await x.run()); return o; } } } as any;

const noon = new Date("2026-12-28T17:00:00Z"), T = (id: string, short: string, record: string, score = "0") => ({ homeAway: "", score, records: [{ type: "total", summary: record }], team: { id, abbreviation: short.slice(0, 3).toUpperCase(), displayName: short, shortDisplayName: short, color: "1d428a", alternateColor: "c8102e" } });
const ev = (id: string, date: string, away: any, home: any, state = "pre", detail = "") => ({ id, date, competitions: [{ status: { type: { state, shortDetail: detail } }, competitors: [{ ...home, homeAway: "home" }, { ...away, homeAway: "away" }], broadcasts: [] }] });
const events = [ev("401910210", "2026-12-29T03:30Z", T("16", "Timberwolves", "21-12"), T("7", "Nuggets", "20-12")), ev("401910207", "2026-12-29T00:30Z", T("3", "Pelicans", "6-26"), T("28", "Raptors", "7-25")), ev("401910208", "2026-12-29T01:00Z", T("5", "Cavaliers", "9-22"), T("2", "Celtics", "21-10")), ev("401910206", "2026-12-28T17:00Z", T("20", "76ers", "10-20", "100"), T("12", "Clippers", "6-25", "90"), "post", "Final")];
const net = (async (u: any) => String(u).includes("/scoreboard") ? Response.json({ events }) : new Response("no", { status: 404 })) as typeof fetch;
const star = (short: string, playing: string) => ({ pid: 1, name: short, short, power: 6, followed: false, playing });
db.prepare("INSERT INTO kb_report VALUES ('stars:now', ?)").run(JSON.stringify({ at: noon.toISOString(), report: noon.toISOString(), teams: { "16": [star("Ant", "playing")], "7": [star("Jokic", "out")] } }));

const main = async () => {
  const see = (who: string | null) => tonight(env, who, net, noon), on = async (who: string | null) => (await see(who)).games.filter((g) => g.on).map((g) => g.id).join();
  const a = await see("daston"), w = a.games.find((g) => g.id === "401910210")!;
  ok(a.games.map((g) => g.id).join() === "401910206,401910207,401910208,401910210", "every game, in time order", a.games.map((g) => g.id));
  ok(w.away.name === "Wolves" && w.away.score === null && w.tip === "10:30" && w.home.stars[0].status === "out" && /^#/.test(w.home.color), "names, times, stars and colors as home shows them", w);
  const f = a.games[0]; ok(f.clock === "Final" && f.away.score === 100 && f.group !== "watch" && f.group !== "later", "a finished game has its score", f);
  const clock = (detail: string) => clockOf({ state: "in", detail } as any);
  ok(["0.0 - 1st", "0.0 - 2nd", "0:00 - 3rd", "End of 3rd", "Halftime", "10:01 - 4th", "0:00.4 - 4th", "10.0 - 1st"].map(clock).join("|") === "End 1st|Half|End 3rd|End 3rd|Half|4th, 10:01|4th, 0:00.4|1st, 10.0 sec", "a quarter that ran out reads as over, never as 0.0", ["0.0 - 1st", "0:00.4 - 4th"].map(clock));
  ok(!/margin/.test(JSON.stringify(a)), "our expected margin never leaves the site");
  ok(a.games.filter((g) => g.group === "later").every((g) => g.on) && a.games.filter((g) => g.group === "also").every((g) => !g.on), "orange exactly where home says Watch");

  const taps = async (id: string) => JSON.stringify((await tapsOn(env, [id], "home")).get(id) ?? {}), start = await on("daston"), id = "401910207", was = start.includes(id);
  await mark(env, "daston", { id, on: !was }, net, noon); ok((await on("daston")).includes(id) === !was && (await taps(id)) === `{"daston":${was ? -1 : 1}}`, "a tap turns the ball and is saved as his", await taps(id));
  await mark(env, "daston", { id, on: !was }, net, noon); ok((await on("daston")).includes(id) === !was, "the same tap twice changes nothing: a widget can send it again");
  ok((await on(null)) === start, "a connection that belongs to nobody sees what a visitor sees");
  await mark(env, "daston", { id, on: was }, net, noon); ok((await on("daston")) === start && (await taps(id)) === "{}", "taking it back leaves nothing behind", await taps(id));
  await mark(env, "deanna", { id, on: true }, net, noon); await mark(env, "daston", { id, on: false }, net, new Date(+noon + 3e4)); ok(!(await on("daston")).includes(id) && !(await on("deanna")).includes(id), "the last tap counts for both of them");
  await mark(env, "deanna", { id, on: true }, net, new Date(+noon + 6e4)); ok((await on("daston")).includes(id) && (await on("deanna")).includes(id), "and the next one after it"); await mark(env, "deanna", { id, on: false }, net, new Date(+noon + 12e4)); ok(!(await on("daston")).includes(id), "off again for both");
  const no = async (who: string | null, x: Record<string, unknown>) => mark(env, who, x, net, noon).then(() => "", (e) => String(e));
  ok(/connect it again/.test(await no(null, { id, on: true })), "nobody can't mark"); ok(/today's list/.test(await no("daston", { id: "401910999", on: true })) && /required/.test(await no("daston", { id: "1 OR 1", on: true })) && /required/.test(await no("daston", { id, on: "yes" })), "only a game on the list, and only on or off");

  /* ---- a change on home reaches the widget ---- */
  // Home's list is read back as text: every heading, row and word on it has to be in the widget's answer. A new kind of thing on home's row fails here, so it can't be forgotten: add it to `WidgetGame`, and to the widget if it needs a place
  const text = (h: string) => h.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const fresh = (t: Date) => db.prepare("UPDATE kb_report SET value = json_set(value, '$.at', ?, '$.report', ?) WHERE key = 'stars:now'").run(t.toISOString(), t.toISOString());
  const same = async (what: string, evs: any[], now: Date) => { fresh(now);
    const f = (async (u: any) => String(u).includes("/scoreboard") ? Response.json({ events: evs }) : new Response("no", { status: 404 })) as typeof fetch, { games } = await slateNow(f, now), today = await todaysPicks(env, games, now, "home"), full = await fullGames(env, games, f, now);
    const html = gameGroups(games, today, full, "daston").replace(/<template[\s\S]*$/, ""), w = await tonight(env, "daston", f, now), rows = html.split('<div class="ongame').slice(1), ids = rows.map((r) => /href="\/game\/(\d+)"/.exec(r)![1]);
    ok(ids.join() === w.sections.flatMap((x) => x.ids).join() && ids.length === evs.length, `${what}: the same games in the same order`, [ids, w.sections]);
    const heads = [...html.matchAll(/<h2 class="gh"[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]), mine = w.sections.map((x) => x.title), k = /data-line/.test(html) ? 1 : 0; ok(mine.every((t) => t) && heads.length === mine.length && heads.slice(k).join() === mine.slice(k).join(), `${what}: the same headings`, [heads, mine]);
    rows.forEach((r, i) => { const g = w.games.find((x) => x.id === ids[i])!, rec = games.find((x) => x.id === g.id)!, line = text(/<span class="tl">([\s\S]*?)<span class="duo">/.exec(r)![1]);
      ok(line === [g.state === "pre" ? g.tip : g.clock, g.note, g.tv].filter(Boolean).join(" "), `${what}: the line over ${g.away.name} at ${g.home.name}`, line);
      let left = text(r.replace(/<h2[\s\S]*$/, "").replace(/<span class="tl">[\s\S]*?<span class="duo">/, "").replace(/<span class="ln">[\s\S]*?<\/span>/, "")); const take = (x: string) => { ok(left.includes(x), `${what}: ${x} is on home`, left); left = left.replace(x, ""); };
      for (const t of [g.away, g.home]) { take(t.name); if (t.score !== null) take(String(t.score)); for (const m of t.stars) take(m.name + ({ playing: "", out: " out", doubtful: " doubtful" }[m.status] ?? " in doubt")); ok(r.includes(`class="t" style="background:${t.color}"`), `${what}: ${t.name} has home's color`, t.color); }
      for (const x of [rec.away.record, rec.home.record]) left = left.replace(x, ""); // left out on the widget on purpose: no room for a team's record
      ok(!/[a-z0-9]/i.test(left.replace(/^[^>]*>/, "").replace(/\b(Daston|Deanna)\b/g, "")), `${what}: nothing on home's row that the widget doesn't get`, left); });
    return w; };
  await same("the morning", events.map((e, i) => (i < 3 ? e : ev(e.id, "2026-12-29T02:00Z", T("20", "76ers", "10-20"), T("12", "Clippers", "6-25")))), noon);
  const live = await same("games on", [ev("401910210", "2026-12-29T03:30Z", T("16", "Timberwolves", "21-12", "31"), T("7", "Nuggets", "20-12", "22"), "in", "4:10 - 2nd"), ...events.slice(1)], new Date(+noon + 36e5)); ok(live.sections.at(-1)!.title === "Finished", "and the finished ones come last", live.sections);
  await same("the night is over", events.map((e, i) => ev(e.id, e.date, T(["16", "3", "5", "20"][i], ["Timberwolves", "Pelicans", "Cavaliers", "76ers"][i], "1-1", "100"), T(["7", "28", "2", "12"][i], ["Nuggets", "Raptors", "Celtics", "Clippers"][i], "1-1", "90"), "post", "Final")), new Date(+noon + 72e5));

  /* ---- faces ---- */
  { let drawn = 0; const later = new Date(+noon + 108e5); fresh(later); const px = async () => { drawn++; const o = new Uint8Array(SIDE * SIDE * 4); for (let i = 0; i < SIDE * SIDE; i++) o.set(i < 60 ? [222, 180, 70, 255] : [i % 251, (i * 7) % 253, (i * 13) % 241, 255], i * 4); return o; };
    await mark(env, "daston", { id: "401910210", on: true }, net, later); const t = await tonight(env, "daston", net, later, px), f = Object.values(t.faces!), first = drawn; ok(!("faces" in (await tonight(env, "daston", net, later))), "faces only when the widget asks");
    ok(f.length && f.every((x) => /^([0-9a-f]{6}){2,40}\|[0-9a-zA-Z]+$/.test(x) && x.split("|")[1].length === SIDE * SIDE && x.startsWith("deb446") && x.split("|")[1][0] === "0"), "a face is its colors and one letter a point, his team's color first", f[0]?.slice(0, 60));
    await tonight(env, "daston", net, later, px); ok(drawn === first && first > 0, "each is drawn once", [first, drawn]); ok(!Object.keys((await tonight(env, "daston", net, later, async () => { throw new Error("x"); })).faces!).some((k) => !t.faces![k]), "a drawing that fails breaks nothing");
    ok(/^<svg [^>]*><rect[^>]*fill="#[0-9a-f]{6}"/.test(faceSvg({ pid: 1, team: "16" })) && pack(new Uint8Array(SIDE * SIDE * 4)).startsWith("000000000000|0"), "the team's color to the corners, and a plain square works"); }

  /* ---- whose connection ---- */
  const B = "https://x.test", CB = "https://claude.ai/api/mcp/auth_callback", v = "v".repeat(43), ch = createHash("sha256").update(v).digest("base64url"), form = (o: Record<string, string>, cookie = "") => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...(cookie ? { cookie } : {}) }, body: new URLSearchParams(o) });
  const go = async (path: string, init: any = {}) => (await oauthRoutes(new Request(B + path, init), env))!;
  const cid = (await (await go("/oauth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [CB] }) })).json() as any).client_id;
  const q = { response_type: "code", client_id: cid, redirect_uri: CB, code_challenge: ch, code_challenge_method: "S256", state: "s" }, cookie = (await startSession(new Request(B), env, "home", "deanna")).pop()!.split(";")[0];
  const connect = async (o: Record<string, string>, c = "") => { const code = new URL((await go("/oauth/authorize", form({ ...q, decision: "allow", ...o }, c))).headers.get("location")!).searchParams.get("code")!; return (await (await go("/oauth/token", form({ grant_type: "authorization_code", code, client_id: cid, redirect_uri: CB, code_verifier: v }))).json()) as { access_token: string; refresh_token: string }; };
  const rpc = async (t: string, method: string, params = {}) => (await (await mcpRoute(new Request(`${B}/mcp`, { method: "POST", headers: { authorization: `Bearer ${t}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }), env)).json()) as any, tools = async (t: string) => (await rpc(t, "tools/list")).result.tools.map((x: any) => x.name) as string[];
  const rpcStatus = async (t: string) => (await mcpRoute(new Request(`${B}/mcp`, { method: "POST", headers: { authorization: `Bearer ${t}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }) }), env)).status;
  await setPassword(env, "daston", "daston-pass-1"); await setPassword(env, "deanna", "deanna-pass-1"); const hers = { user: "deanna", pw: "deanna-pass-1" }, typed = await connect({ user: "daston", pw: "daston-pass-1" }), mine = await connect(hers, cookie), lib = { access_token: (await testKey(env)).token }; // a connection that belongs to nobody: only our own tests of the library have one
  ok((await tools(typed.access_token)).includes("mark_game"), "connected by signing in right there: can mark");
  ok((await tools(mine.access_token)).includes("mark_game"), "connected while signed in: can mark"); { const l = await tools(lib.access_token); ok(l.includes("tonight_games") && !l.includes("mark_game"), "a connection that belongs to nobody: reads only", l); }
  { const r = await rpc(lib.access_token, "tools/call", { name: "mark_game", arguments: { id, on: true } }); ok(r.result.isError && /connect it again/.test(r.result.content[0].text), "and is refused when it asks anyway", r); }
  const next = (await (await go("/oauth/token", form({ grant_type: "refresh_token", refresh_token: mine.refresh_token, client_id: cid }))).json()) as any; ok((await tools(next.access_token)).includes("mark_game"), "still hers after the token renews itself");
  const ask = async (c = "") => (await go(`/oauth/authorize?${new URLSearchParams(q)}`, c ? { headers: { cookie: c } } : {})).text(); const signed = (await startSession(new Request(B), env, "home", "deanna")).pop()!.split(";")[0]; ok(/mark games in your name/.test(await ask()) && /value="deanna" checked/.test(await ask(signed)) && /type="password"/.test(await ask(signed)), "the page that asks says what it can do, and wants the password even from someone signed in");
  ok((await go("/oauth/authorize", form({ ...q, decision: "allow" }, signed))).status === 200, "one tap by someone signed in connects nothing");
  { const dee = await appsOf(env, "deanna"), das = await appsOf(env, "daston"); ok(dee.length === 1 && das.length === 1 && Math.abs(dee[0].at - Date.now() / 1000) < 60 && dee[0].used >= dee[0].at - 5, "each sees the apps they connected, with the day", { dee, das });
    ok(!(await disconnect(env, "deanna", das[0].ref)) && !(await disconnect(env, "daston", "%")) && (await tools(typed.access_token)).includes("mark_game"), "nobody can cut off someone else's app");
    const extra = await connect({ user: "daston", pw: "daston-pass-1" }), two = await appsOf(env, "daston"); ok(two.length === 0, "connecting the same app again waits for its first visit", two); await tools(extra.access_token); const ref = (await appsOf(env, "daston"))[0].ref; ok(ref !== das[0].ref && (await disconnect(env, "daston", ref)) && !(await appsOf(env, "daston")).length && (await rpcStatus(extra.access_token)) === 401, "a disconnected app is off the list and out at once"); }
  const his = await connect({ user: "daston", pw: "daston-pass-1" }); await setPassword(env, "deanna", "another-pass-2"); ok((await rpcStatus(next.access_token)) === 401 && (await rpcStatus(his.access_token)) === 200, "a new password cuts off the apps that person connected, and nobody else's");
  console.log(bad ? `${bad} of ${n} FAILED` : `${n}/${n} passed`); process.exit(bad ? 1 : 0);
};
main();
