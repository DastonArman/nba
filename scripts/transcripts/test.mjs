import assert from "node:assert/strict";
import { parseFeed, parseYtFeed, toParagraphs, json3ToSegs } from "./lib.mjs";
const since = new Date("2026-01-01");
const feed = `<rss><channel><item><title><![CDATA[Ep &amp; 1]]></title><pubDate>Fri, 04 Dec 2026 07:31:16 +0000</pubDate><guid isPermaLink="false">g1</guid><enclosure url="https://x.test/a.mp3?a=1&amp;b=2" type="audio/mpeg"/></item>
<item><title>Old</title><pubDate>Mon, 01 Jan 2024 00:00:00 +0000</pubDate><enclosure url="https://x.test/o.mp3"/></item></channel></rss>`;
const eps = parseFeed(feed, since);
assert.equal(eps.length, 1); assert.equal(eps[0].title, "Ep & 1"); assert.equal(eps[0].audio, "https://x.test/a.mp3?a=1&b=2");
const yt = parseYtFeed(`<feed><entry><yt:videoId>abc123</yt:videoId><title>T</title><published>2026-11-30T10:00:00+00:00</published></entry></feed>`, since);
assert.deepEqual(yt.map((v) => v.id), ["abc123"]);
const segs = json3ToSegs({ events: [{ tStartMs: 0, segs: [{ utf8: "[Music]" }] }, { tStartMs: 65000, segs: [{ utf8: "Wemby's rim protection is " }, { utf8: "elite." }] }] });
assert.equal(toParagraphs(segs), "[1:05] Wemby's rim protection is elite.");
console.log("transcripts lib: all passed");
