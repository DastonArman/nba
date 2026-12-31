/** The page for one episode or article (src/transcript.ts). `--html DIR` draws two for scripts/tap-check.mjs and scripts/layout-check.mjs. */
import * as fs from "fs";
import { DatabaseSync } from "node:sqlite";
import { saidSummary } from "../src/kbnames";
import { ITEM_CSS, paras, renderItem, type Item, type Turn } from "../src/transcript";
import { page } from "../src/ui";
let n = 0, fails = 0;
const ok = (c: unknown, what: string, got?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", what, got === undefined ? "" : JSON.stringify(got).slice(0, 600)); } };
const long = Array.from({ length: 30 }, (_, i) => `This is sentence ${i} about how a defense gives up threes in the corner.`).join(" ");
const ep: Item = { title: "Spurs&#8217; Big Night, Knicks Extension  And More", author: "A Show", source: "A Show", url: "https://feeds.example.com/private-key", published_at: "2026-12-28T23:04:00.000Z", body: "x" };
const T = (id: number, speaker: string | null, start_s: number | null, text: string, probably = 0): Turn => ({ id, speaker, start_s, text, probably });
const turns = [T(10, "Zach Lowe", 35.9, "Welcome back <b>everyone</b>."), T(11, null, 146, "Um..."), T(12, "Zach Lowe", 155, long), T(13, "Michael Pina", 3661, "I hope you had a good holiday.", 1), T(14, null, 3700, "A caller nobody named asks about the Knicks.")];
const html = renderItem(ep, turns, [{ title: "Western Conference standings", start_seg: 10 }, { title: "Knicks extend Karl-Anthony Towns and what the East looks like now", start_seg: 13 }, { title: "Gone", start_seg: 99 }]);
ok(html.includes('class="tabs"') && !/ingested|UTC/.test(html) && html.includes("Dec 28, 2026"), "the menu and a plain date");
ok(html.includes("<h1>Spurs’ Big Night, Knicks Extension And More</h1>".replace("'", "&#39;")), "a headline with codes in it reads as words", html.slice(html.indexOf("<h1>"), html.indexOf("<h1>") + 90));
ok(!html.includes("feeds.example.com"), "a feed's private address is never shown");
ok((html.match(/<a href="#t\d"/g) ?? []).length === 2 && html.includes('id="t1"') && html.includes("<i>1:01:01</i>") && !html.includes("Gone"), "topics to jump to, with their time, only ones that are there");
ok(html.includes('id="s12"') && !html.includes('id="s11"'), "every turn can be linked to; an um from nobody is left out");
ok((html.match(/<h3>Zach Lowe/g) ?? []).length === 1 && html.includes("Probably Michael Pina") && html.includes("Someone we can’t name"), "a name once per run of talk; a guess says so; nobody is invented");
ok(!html.includes("<b>everyone") && html.includes("&lt;b&gt;"), "what was said is never read as HTML");
ok(paras(long).length > 4 && paras(long).every((p) => p.split(" ").length < 100) && paras(long).join(" ") === long, "a long turn is cut into paragraphs, and no word is lost");
const mail = renderItem({ ...ep, url: "https://x.substack.com/p/a", source: "A Letter", author: "Zach Lowe" }, [T(1, "Zach Lowe", null, "Dunc’d On\n** Recent episodes\n-----------------\n* First point\nA line.")], []);
ok(!/\*\*|-----/.test(mail) && mail.includes("• First point") && !mail.includes("<h3>") && !mail.includes('class="toc"') && mail.includes("Open the original"), "a newsletter: no raw marks, no name on each paragraph, no list of one topic");
ok(renderItem({ ...ep, body: "Only the text." }, [], []).includes("<p>Only the text.</p>"), "an item saved before turns were kept still shows its text");
{ // a guest named after his takes were written is not "Guest A" in them (688 live takes, Dec 28 2026)
  const db = new DatabaseSync(":memory:"); db.exec("CREATE TABLE positions (speaker TEXT, summary TEXT)");
  const say = (speaker: string, summary: string) => { db.exec("DELETE FROM positions"); db.prepare("INSERT INTO positions VALUES (?,?)").run(speaker, summary); return (db.prepare(`SELECT ${saidSummary()} s FROM positions p`).get() as any).s; };
  ok(say("John Hollinger", "Guest A says the Cavaliers are fine but Guest A still worries.") === "John Hollinger says the Cavaliers are fine but John Hollinger still worries.", "a named guest's take carries his name");
  ok(say("Jared Dubin", "Guest A's view is mixed.") === "Jared Dubin's view is mixed." && say("Jared Dubin", "Guest A, a fan, is thrilled.").startsWith("Jared Dubin, a fan"), "his name before 's and a comma");
  ok(say("Guest A", "Guest A likes Boozer.") === "Guest A likes Boozer." && say("Mo Dakhil", "Mo says Guest A should worry.") === "Mo says Guest A should worry.", "someone still unknown stays unknown, and a guest named further in is left alone");
}
const d = process.argv[process.argv.indexOf("--html") + 1];
if (process.argv.includes("--html")) (async () => { fs.writeFileSync(`${d}/transcript.html`, await page("T", html, { css: ITEM_CSS }).text()); fs.writeFileSync(`${d}/newsletter.html`, await page("T", mail, { css: ITEM_CSS }).text()); })();
console.log(fails ? `${fails} of ${n} failed` : `transcript: ${n} checks passed`); process.exitCode = fails ? 1 : 0;
