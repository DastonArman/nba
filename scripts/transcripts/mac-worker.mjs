// Runs on your Mac. Pulls podcast jobs from the Worker, transcribes locally with mlx-whisper (free), posts the result back.
//   pip install mlx-whisper    (and: brew install ffmpeg)
//   BASE=https://nba-kb.nba-kb-sh4q6.workers.dev INGEST_TOKEN=... node scripts/transcripts/mac-worker.mjs [--max 5]
// Safe to stop any time: unfinished jobs are re-offered after 6 hours. Never invents text: failures are reported and skipped.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeCorrector, buildPrompt, toParagraphObjs, parseWhisperJson } from "./lib.mjs";
const names = JSON.parse(readFileSync(new URL("./names.json", import.meta.url))).players;
const vocab = JSON.parse(readFileSync(new URL("./vocab.json", import.meta.url)));
const correct = makeCorrector(names, vocab.aliases);
const { BASE, INGEST_TOKEN: TOKEN } = process.env;
if (!BASE || !TOKEN) { console.error("Set BASE and INGEST_TOKEN."); process.exit(1); }
const max = Number(process.argv[process.argv.indexOf("--max") + 1]) || Infinity;
const MODEL = process.env.WHISPER_MODEL ?? "mlx-community/whisper-large-v3-mlx";
const post = (p, b) => fetch(BASE + p, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(b ?? {}) }).then((r) => r.json());
let n = 0;
while (n < max) {
  const job = await post("/api/whisper/next");
  if (job.idle) { console.log("queue empty"); break; }
  console.log(`[${job.source}] ${job.title}`);
  try {
    const dir = mkdtempSync(join(tmpdir(), "pod-")), audio = join(dir, "a.mp3");
    const r = await fetch(job.audio_url); if (!r.ok) throw new Error(`audio ${r.status}`);
    writeFileSync(audio, Buffer.from(await r.arrayBuffer()));
    execFileSync("mlx_whisper", [audio, "--model", MODEL, "--output-format", "json", "--output-dir", dir, "--language", "en", "--initial-prompt", buildPrompt(names, vocab, job.title)], { stdio: "inherit" });
    const out = parseWhisperJson(readFileSync(join(dir, "a.json"), "utf8"));
    const paras = toParagraphObjs(out.segments.map((s) => ({ start: s.start, text: s.text })));
    const changes = [];
    const fixed = paras.map((p) => { const r = correct(p.text); changes.push(...r.changes); return { start: p.start, text: r.text }; });
    console.log(` name fixes: ${changes.length}`, changes.slice(0, 8).map((c) => c.join("->")).join("; "));
    console.log(" ->", JSON.stringify(await post("/api/whisper/complete", { id: job.id, segments: fixed })));
  } catch (e) { console.log(" FAILED:", e.message); }
  n++;
}
