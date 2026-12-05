// Transcript sync. Runs on a machine that can reach YouTube/podcast hosts (e.g. your Mac), then POSTs to the Worker.
//   BASE=https://nba-kb.nba-kb-sh4q6.workers.dev INGEST_TOKEN=... node scripts/transcripts/sync.mjs [--dry] [--limit 5] [--show "Thinking Basketball"] [--whisper]
// Order per episode: YouTube captions (free) -> Whisper (only with --whisper). Never invents text: no transcript = skipped and reported.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseFeed, parseYtFeed, toParagraphs, json3ToSegs } from "./lib.mjs";

const BASE = process.env.BASE, TOKEN = process.env.INGEST_TOKEN;
const args = process.argv.slice(2);
const flag = (n) => args.includes(n), val = (n) => args[args.indexOf(n) + 1];
const dry = flag("--dry"), limit = Number(val("--limit") ?? 1e9), only = val("--show"), useWhisper = flag("--whisper");
if (!dry && (!BASE || !TOKEN)) { console.error("Set BASE and INGEST_TOKEN (or use --dry)."); process.exit(1); }
const cfg = JSON.parse(readFileSync(new URL("./shows.json", import.meta.url)));
const since = new Date(Date.now() - cfg.days * 864e5);
const get = async (u, o) => { const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0" }, ...o }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };

async function ytCaptions(videoId) {
  const r = await get("https://www.youtubei.googleapis.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST", headers: { "content-type": "application/json", "user-agent": "com.google.android.youtube/19.09.37 (Linux; U; Android 14)" },
    body: JSON.stringify({ videoId, context: { client: { clientName: "ANDROID", clientVersion: "19.09.37", androidSdkVersion: 34 } } }),
  });
  const tracks = (await r.json())?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  const t = tracks.find((x) => x.languageCode?.startsWith("en") && x.kind !== "asr") ?? tracks.find((x) => x.languageCode?.startsWith("en"));
  if (!t) return null;
  const j = await (await get(t.baseUrl + "&fmt=json3")).json();
  return { text: toParagraphs(json3ToSegs(j)), kind: t.kind === "asr" ? "auto" : "human" };
}

// Whisper backend: WHISPER_CMD is run as `<cmd> <audio file>` and must print JSON {"segments":[{"start":sec,"text":"..."}]}.
// Local Mac example: a small wrapper around whisper.cpp / mlx-whisper. Cloudflare Workers AI is NOT wired up (spend not approved).
async function whisper(audioUrl) {
  if (!process.env.WHISPER_CMD) throw new Error("WHISPER_CMD not set");
  const dir = mkdtempSync(join(tmpdir(), "pod-")), f = join(dir, "a.mp3");
  writeFileSync(f, Buffer.from(await (await get(audioUrl)).arrayBuffer()));
  const out = JSON.parse(execFileSync(process.env.WHISPER_CMD, [f], { maxBuffer: 1 << 28 }).toString());
  return { text: toParagraphs(out.segments.map((s) => ({ startMs: s.start * 1000, text: s.text }))), kind: "whisper" };
}

const post = (path, body) => fetch(BASE + path, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

const tally = { added: 0, duplicate: 0, noTranscript: 0, failed: 0 };
for (const show of cfg.shows.filter((s) => !only || s.name === only)) {
  const eps = [];
  if (show.youtube) for (const v of parseYtFeed(await (await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${show.youtube}`)).text(), since))
    eps.push({ id: `yt:${v.id}`, title: v.title, date: v.date, url: `https://www.youtube.com/watch?v=${v.id}`, yt: v.id });
  if (show.feed) for (const e of parseFeed(await (await get(show.feed)).text(), since))
    eps.push({ id: `pod:${e.guid}`, title: e.title, date: e.date, url: e.link, audio: e.audio });
  const have = new Set(dry ? [] : (await post("/api/known", { ids: eps.map((e) => e.id) })).known);
  console.log(`${show.name}: ${eps.length} episodes in window, ${have.size} already in library`);
  const batch = [];
  for (const e of eps.filter((e) => !have.has(e.id)).slice(0, limit)) {
    try {
      // Podcast episodes: try the matching YouTube video by title only if configured later; for now captions only exist for yt: ids.
      let t = e.yt ? await ytCaptions(e.yt) : null;
      if (!t && e.audio && useWhisper) t = await whisper(e.audio);
      if (!t || !t.text) { tally.noTranscript++; console.log(`  no transcript: ${e.title}`); continue; }
      console.log(`  ${dry ? "would add" : "ready"} [${t.kind}] ${e.title} (${t.text.length} chars)`);
      batch.push({ source: show.name, external_id: e.id, title: e.title, url: e.url, published_at: e.date, body: t.text, via: t.kind === "whisper" ? "whisper" : "youtube-captions" });
    } catch (err) { tally.failed++; console.log(`  FAILED ${e.title}: ${err.message}`); }
  }
  if (!dry) for (let i = 0; i < batch.length; i += 10) {
    const r = await post("/api/ingest-items", { items: batch.slice(i, i + 10) });
    tally.added += r.added; tally.duplicate += r.duplicate;
  }
}
console.log("done", tally);
