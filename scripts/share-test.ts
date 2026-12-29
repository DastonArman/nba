/** Tests for links to one answer (src/share.ts, sharedPage in src/chatui.ts) against a real SQLite table. Run: npm run test:share */
import { DatabaseSync } from "node:sqlite";
import { hmac, shareSig } from "../src/auth";
import { questionPage, runJson, sharedPage } from "../src/chatui";
import { shareLink, sharedRun } from "../src/share";
import { cleanSrc, sourceLink } from "../src/kbnames";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string) => { n++; if (!c) { fails++; console.log("FAIL", msg); } };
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
  ok(html.includes("Barnes leads") && html.includes("From The Lowe Post") && html.includes('og:title" content="Top 10 &lt;raptors&gt;'), "it shows the question, the answer and the shows");
  ok(!/private-token|private quote|Secret Ep|Zach Lowe|Second answer/.test(html), "no source links, quotes, episodes or other answers");
  ok(!/Daston|Rockets|class="nav"/.test(html), "no name of who asked and no site menu");
  ok(html.includes('<a href="/">') && html.includes('href="/ask"') && !(await sharedPage((await sharedRun(env, good))!, false).text()).includes('href="/ask"'), "the name goes home, and asking is offered only when visitors may ask");
  ok(html.split("</script>").length === 3, "an answer can't close the page's script"); // the page's own and the one that hears errors (src/phone.ts)
  const f = await sharedPage((await sharedRun(env, `/s/11-${await shareSig("s", 11)}`))!).text();
  ok(f.includes("How good is Scottie Barnes on defense?") && !f.includes("what about his defense?") && !f.includes("Barnes leads"), "a short follow-up is titled with the full question and stands alone");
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
