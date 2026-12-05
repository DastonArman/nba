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

import { readFileSync } from "node:fs";
import { makeCorrector, buildPrompt } from "./lib.mjs";
const names = JSON.parse(readFileSync(new URL("./names.json", import.meta.url))).players;
const vocab = JSON.parse(readFileSync(new URL("./vocab.json", import.meta.url)));
const fix = makeCorrector(names, vocab.aliases);
const out = fix("Wemby-Nyama blocks it. Robert Ori hit it. Chris Epps Porzingis and Derek White and Jalen Johnson and Julian Champagny. Wemby is great. Mike Brown said white house.");
console.log(out.changes);
assert.ok(out.text.includes("Wembanyama blocks it"));
assert.ok(out.text.includes("Robert Horry"));
assert.ok(out.text.includes("Kristaps Porzingis"));
assert.ok(out.text.includes("Derrick White"));
assert.ok(out.text.includes("Julian Champagnie"));
assert.ok(out.text.includes("Wemby is great"), "nickname untouched");
assert.ok(out.text.includes("Mike Brown said white house"), "no false positives");
assert.ok(buildPrompt(names, vocab, "Interview with Dyson Daniels").includes("Dyson Daniels"));
console.log("name correction: all passed");
assert.ok(fix("Jalen Brunsen scored").text.includes("Jalen Brunson"), "fuzzy-only catch");
console.log("fuzzy ok");

{
  const { parseWhisperJson } = await import("./lib.mjs");
  const assert = (await import("node:assert/strict")).default;
  const raw = '{"segments":[{"start":1,"text":" he said \\"x\\": NaN, ok","avg_logprob": NaN, "compression_ratio": -Infinity}]}';
  assert.throws(() => JSON.parse(raw));
  const s = parseWhisperJson(raw).segments[0];
  assert.equal(s.avg_logprob, null); assert.equal(s.compression_ratio, null); assert.equal(s.text, ' he said "x": NaN, ok');
  console.log("whisper NaN json: all passed");
}
