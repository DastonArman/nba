/** Tests for links to one answer (src/share.ts, sharedPage in src/chatui.ts) against a real SQLite table. Run: npm run test:share */
import { DatabaseSync } from "node:sqlite";
import { hmac, shareSig } from "../src/auth";
import { questionPage, runJson, sharedPage } from "../src/chatui";
import { shareLink, sharedRun } from "../src/share";
import { cleanSrc, sourceLink } from "../src/kbnames";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { cardOf, makeCard, noCard, readCard, SHARE_SYSTEM, type ShareCard } from "../src/sharecard";
import { drawable, layout, pictureSvg, wide } from "../src/sharepic";
import { artPath } from "../src/playerart";
import { pngOf } from "../src/png";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, ...saw: unknown[]) => { n++; if (!c) { fails++; console.log("FAIL", msg, ...saw.map((x) => JSON.stringify(x))); } };
const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE chat_runs (id INTEGER PRIMARY KEY, qid INT, user_id TEXT, team TEXT, question TEXT, model TEXT, deeper INT, at INT, status TEXT, answer TEXT, sources TEXT, usd REAL, error TEXT, trace TEXT)`);
const src = JSON.stringify([{ n: 1, seg: 9, show: "The Lowe Post", speaker: "Zach Lowe", episode: "Secret Ep", date: "2026-12-20", link: "https://feed.example/private-token", quote: "a private quote" }]);
const add = (id: number, qid: number, question: string, answer: string, status = "ok", trace = "[]") =>
  db.prepare("INSERT INTO chat_runs VALUES (?,?,'daston','Rockets',?,'claude-haiku-5-5',0,1798240000,?,?,?,0.05,NULL,?)").run(id, qid, question, status, answer, src, trace);
add(10, 10, "Top 10 <raptors> this season", "**Barnes leads.** </script> He guards⟦1⟧ everyone.");
add(11, 10, "what about his defense?", "Second answer.", "ok", JSON.stringify([{ step: "follow", asked: "How good is Scottie Barnes on defense?" }]));
add(12, 12, "Unfinished", "half", "running");
const env = { SESSION_SECRET: "s", DB: { prepare: (sql: string) => { let a: any[] = []; const o = { bind: (...x: any[]) => { a = x; return o; }, first: async () => db.prepare(sql).get(...a) ?? null }; return o; } } } as any;
const mode = (v: string) => db.prepare("INSERT OR REPLACE INTO jobs_settings VALUES ('chat_share', ?)").run(v);

/** The short version, the page made from it and the picture, on the site's real answers of Dec 29 2026. */
async function cards() {
  const X = JSON.parse(readFileSync("scripts/fixtures/shared-dec29.json", "utf8")), { run, card } = X.davis, names = new Set(["moody", "curry", "warriors", "davis"]), src = JSON.parse(run.sources), base = noCard({ question: "  what should i make  of the davis trade", asked: null });
  ok(base.q === "What should i make of the davis trade" && !base.done, "a question keeps the words it was typed in");
  const j = { q: "What should I make of the Davis trade?", a: card.a, takes: card.takes }, got = readCard(j, base, run.answer, src, names) as ShareCard;
  ok(typeof got !== "string" && got.done && got.q === j.q && got.takes.length === 3, "the short version, with its question tidied", got);
  ok((readCard({ ...j, q: "Is Moody worth 3 firsts?" }, base, "Davis helps.", [], names) as any).q !== "Is Moody worth 3 firsts?" && (readCard({ ...j, a: "Davis helps", q: "Is Moody good?" }, base, "Davis helps.", [], names) as ShareCard).q === base.q, "a tidied question can't bring in someone new");
  const alone = readCard({ ...j, a: "Davis helps" }, base, "Davis helps.", [], names) as ShareCard; ok(alone.a === "Davis helps" && !alone.takes.length && alone.note === "", "no expert named: the answer stands without them", alone);
  ok(typeof readCard({ ...j, a: "Davis for 47 firsts" }, base, run.answer, src, names) === "string", "a number it doesn't have is refused");
  ok(!(readCard({ ...j, takes: card.takes.slice(0, 1) }, base, run.answer, src, names) as ShareCard).takes.length, "one expert alone is not what the experts say");
  ok(noCard({ question: "is dolan cheap? why did they let him go? A friend is wondering", asked: null }).q === "Is dolan cheap?", "of several questions the first, and nobody who wondered");
  ok(/- q: /.test(SHARE_SYSTEM) && SHARE_SYSTEM.includes('{"q":"","a":""') , "the writer is asked for all of it");

  const at = new URL("https://dastonarman.com/s/132-abc"), h = await sharedPage(run, true, card, at).text(), body = h.slice(h.indexOf("<main>"));
  ok(h.includes(`og:title" content="${card.a}"`) && h.includes('og:image" content="https://dastonarman.com/s/132-abc.png?v=1"') && !h.includes("card-1.png"), "a text message gets the short answer under a picture of its own");
  ok(body.includes("Tim Legler, The ALL NBA Podcast") && body.includes("Dan Favale, Hardwood Knocks<") && body.includes(artPath(516, true)), "the experts with their shows, and the player");
  { const same = async (takes: { name: string; says: string }[]) => (await (await sharedPage(run, true, { ...card, takes }, at)).text()).match(/class="wv"><svg class="pl"[^>]*>.*?player-v\d+/g)?.length ?? 0; ok((await same(card.takes)) === card.takes.length && card.takes.length > 1 && (await same([...card.takes.slice(1), { name: "Nobody Known", says: "Likes it" }])) === 0, "a face beside each expert's take, or none when one of them has no drawing"); }
  ok(!/\b[Yy]our experts|you trust/.test(h) && !/\b[Yy]our experts/.test(await sharedPage({ ...run, answer: "## What your experts will say\nThe analysts you trust like it." }).text()), "a friend isn't told about their experts");
  const c = await sharedPage(X.rockets.run, true, X.rockets.card).text(); ok(c.indexOf("<figure") > 0 && c.indexOf("<figure") < c.indexOf('id="one"'), "without experts the chart stands on the card"); ok((c.match(/<figure/g) ?? []).length === (chartCount(X.rockets.run)), "and only there");
  const p = await sharedPage({ ...run, question: "ad trade?" }).text().then((h) => h.replace(/<script[\s\S]*?<\/script>/g, "")); ok(!p.includes('class="mid"') && !p.includes('class="wc"') && p.includes("<h1>Ad trade?</h1>"), "no short version yet: the question and the whole answer");

  // the picture
  const all = [card.q, X.rockets.card.q, "Şengün or Dončić?", "Why?", "word ".repeat(120), "Supercalifragilisticexpialidocious".repeat(3) + " or not", "Who’s “better”: LeBron & MJ <now>?", "…"];
  for (const q of all) for (const [pid, w] of [[516, 610], [null, 1080]] as const) { const l = layout(q, w); ok(l.lines.length && l.lines.length <= 5 && l.lines.every((x) => wide(x, l.size) <= w), `it fits: ${q.slice(0, 30)}`, l); const s = pictureSvg({ q, pid, team: pid ? "27" : "" }, pid ? "data:image/png;base64,AA==" : ""); ok(!/<text[^>]*>[^<]*[<&](?!#\d+;|\/text)/.test(s), "nothing typed can become markup"); }
  ok(drawable("Şengün, Dončić, Đ") === "Sengün, Doncic, D", "letters the typeface lacks lose their accent", drawable("Şengün, Dončić, Đ"));
  const png = await pngOf(new Uint8Array([255, 0, 0, 255, 0, 255, 0, 128]), 2, 1); ok(png[1] === 80 && inflateSync(png.subarray(41, 41 + new DataView(png.buffer).getUint32(33))).join() === "0,255,0,0,255,0,255,0,128", "the PNG holds the pixels it was given");

  // making it: once, by whoever may, and paid from the right budget
  const k = new DatabaseSync(":memory:"), sx = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => sx(q, b), first: async () => k.prepare(q).get(...a) ?? null, all: async () => ({ results: k.prepare(q).all(...a) }), run: async () => ({ meta: { changes: Number(k.prepare(q).run(...a).changes) } }) }), DB = { prepare: (q: string) => sx(q) };
  k.exec(`CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE game_reports (night TEXT, status TEXT, facts TEXT); CREATE TABLE players (player_id INTEGER, name TEXT, team_espn_id TEXT, active INTEGER); INSERT INTO players VALUES (516, 'Anthony Davis', '27', 1);
    CREATE TABLE chat_runs (id INTEGER PRIMARY KEY, qid INT, user_id TEXT, team TEXT, question TEXT, model TEXT, deeper INT, at INT, status TEXT, answer TEXT, sources TEXT, usd REAL, error TEXT, trace TEXT)`);
  for (const id of [1, 2, 3]) k.prepare("INSERT INTO chat_runs VALUES (?, 1, 'daston', '', ?, 'terra', 0, 1, 'ok', ?, ?, 0, NULL, '[]')").run(id, "what should i make of the ad trade", run.answer, run.sources);
  const E = { DB, STATS_DB: DB, SESSION_SECRET: "s" } as any, pots: string[] = [], write = (async (e: any) => { pots.push(e.POT); return { ...j, q: "What should I make of the AD trade?" }; }) as any, t0 = new Date("2026-12-29T20:00:00Z"), later = (s: number) => new Date(+t0 + s * 1000), row = (id: number) => ({ id, question: "typed", asked: null }) as any;
  ok((await cardOf(E, row(1))).q === "Typed", "nothing made yet: the page doesn't wait");
  const two = await Promise.all([makeCard(E, 1, "daston", write, t0), makeCard(E, 1, "daston", write, t0)]); ok(two.filter(Boolean).length === 1 && !(await makeCard(E, 1, "v:x", write, later(999))) && pots.join() === "home", "made once, from home's budget", [two, pots]);
  const mine = await cardOf(E, row(1), () => +t0); ok(mine.done && mine.pid === 516 && mine.team === "27" && mine.q === "What should I make of the AD trade?", "and read back", mine);
  const broken = (async (e: any) => { pots.push(e.POT); throw new Error("timed out"); }) as any, err = console.error; console.error = () => {};
  const tries = []; for (const s of [0, 5, 100, 200, 300, 400]) tries.push(await makeCard(E, 2, "v:abc", broken, later(s))); console.error = err; ok(pots.join() === "home,visitor,visitor,visitor", "a failure is tried three times in all, a minute apart, from the visitors' budget", pots);
  const half = await cardOf(E, row(2), () => +later(500)); ok(!half.done && half.pid === 516 && !half.a, "and still has the player", half);
  let clock = +t0, waits = 0; k.exec("INSERT INTO share_cards (run, at) VALUES (3, " + +t0 / 1000 + ")"); const slow = await cardOf(E, row(3), () => clock, async (ms) => { clock += ms; if (++waits === 4) k.prepare("UPDATE share_cards SET card = ?, done = 1 WHERE run = 3").run(JSON.stringify(card)); }); ok(slow.done && waits === 4, "one being made is waited for");
  k.exec("UPDATE share_cards SET card = NULL, done = 0 WHERE run = 3"); clock = +t0; ok(!(await cardOf(E, row(3), () => clock, async (ms) => { clock += ms; })).done && clock - +t0 < 10_000, "but not for long");
  ok(!(await makeCard(E, 77, "v:f:x", write, t0)) && !k.prepare("SELECT 1 FROM share_cards WHERE run = 77").get(), "nothing is kept for an answer that is gone");
  { k.exec("INSERT INTO chat_runs SELECT 4, 1, 'v:f:x', '', question, 'terra', 0, 1, 'ok', answer, sources, 0, NULL, '[]' FROM chat_runs WHERE id = 1"); const gone = (async () => { k.exec("DELETE FROM share_cards WHERE run = 4; DELETE FROM chat_runs WHERE id = 4"); return j; }) as any; await makeCard(E, 4, "v:f:x", gone, t0); ok(!k.prepare("SELECT 1 FROM share_cards WHERE run = 4").get(), "nor when it goes while the short version is being written"); }
  k.prepare("INSERT INTO kb_report VALUES ('ask:friends', ?)").run(JSON.stringify([{ run: 9, day: "2026-12-29", ...card }])); ok((await cardOf(E, row(9))).a === card.a, "the site's own daily question brings its own"); k.exec("DELETE FROM kb_report"); ok((await cardOf(E, row(9))).a === card.a, "and keeps it after that list has moved on");
}
const chartCount = (r: any) => (r.chart ? 1 : 0);

async function main() {
  const good = `/s/10-${await shareSig("s", 10)}`;
  ok(await shareLink(env, 10) === "/q/10" && await sharedRun(env, good) === null, "public links are off until the setting says public");
  mode("public");
  ok(await shareLink(env, 10) === good, "the share button hands out the signed link");
  ok((await sharedRun(env, good))?.id === 10, "the signed link opens its answer");
  ok(await shareLink(env, 12) === null && await sharedRun(env, `/s/12-${await shareSig("s", 12)}`) === null, "an unfinished answer has no link");
  for (const bad of ["/s/10", "/s/10-", `/s/11-${await shareSig("s", 10)}`, `/s/10-${"0".repeat(32)}`, `/s/10-${await shareSig("other", 10)}`, good + "0", good + "/x"]) ok(await sharedRun(env, bad) === null, `a wrong link opens nothing: ${bad}`);
  ok((await shareSig("s", 10)) !== (await hmac("s", "10")).slice(0, 32), "a link's code can't be made from anything else that is signed");

  const res = sharedPage((await sharedRun(env, good))!), html = await res.text();
  ok(res.headers.get("x-robots-tag")?.includes("noindex") && html.includes('name="robots" content="noindex"'), "search engines are told not to list it");
  ok(html.includes("Barnes leads") && html.includes("from The Lowe Post and season stats") && html.includes("<h1>Top 10 &lt;raptors&gt; this season</h1>") && html.includes('og:title" content="Barnes leads"'), "it shows the question, the answer and the shows, and the text message says the answer");
  ok(!/private-token|private quote|Secret Ep|Zach Lowe|Second answer/.test(html), "no source links, quotes, episodes or other answers");
  ok(!/Daston|Rockets/.test(html) && html.includes('class="nav"'), "no name of who asked, and the bottom bar leads to the rest");
  ok(html.includes('class="lg" href="/"') && html.includes('href="/ask"') && !(await sharedPage((await sharedRun(env, good))!, false).text()).includes('href="/ask"'), "the name goes home, and asking is offered only when visitors may ask");
  ok(!html.includes("</script> He guards") && html.includes("\\u003c/script> He guards"), "an answer can't close the page's script");
  const f = await sharedPage((await sharedRun(env, `/s/11-${await shareSig("s", 11)}`))!).text();
  ok(f.includes("How good is Scottie Barnes on defense?") && !f.includes("what about his defense?") && !f.includes("Barnes leads"), "a short follow-up is titled with the full question and stands alone");
  await cards();
  // a paid show's feed address holds the subscriber's key
  const feed = "https://show.supportingcast.fm/content/private-token.rss?t=private-token";
  for (const u of [feed, feed + "&t=31", "https://feeds.megaphone.fm/x", "https://rss.art19.com/x", "https://a.example/pod.xml", "javascript:alert(1)", null]) ok(sourceLink(u, 31) === null, `not a link: ${u}`);
  ok(sourceLink("https://www.youtube.com/watch?v=a", 31.7) === "https://www.youtube.com/watch?v=a&t=31" && sourceLink("https://a.example/p/1") === "https://a.example/p/1", "an episode link keeps its time, an article link is unchanged");
  const old = { ...(await sharedRun(env, good))!, sources: JSON.stringify([{ n: 1, seg: 9, show: "Dunc'd On Prime (audio)", speaker: "Nate Duncan", episode: "Ep", date: "2026-12-20", link: feed + "&t=31", quote: "q" }]) };
  ok(![await questionPage([old], { deeper_ok: true }).text(), JSON.stringify(runJson(old)), await sharedPage(old).text()].some((h) => h.includes("private-token")), "an answer saved with a feed link never shows it");
  ok(cleanSrc({ speaker: "A", show: "B", link: "https://a.example/p/1" }).link === "https://a.example/p/1", "other saved links stay");
  mode("0");
  ok(await sharedRun(env, good) === null, "turning it off closes links already sent");
  console.log(fails ? `${fails} of ${n} FAILED` : `share: ${n}/${n} ok`); process.exit(fails ? 1 : 0);
}
main();
