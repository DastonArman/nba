import { checkTick, checkAnswers } from "./kbanswercheck";
import { usageDigestTick } from "./kbusage";
import { hasSession, makeSessionCookie, safeEqual } from "./auth";
import { Env, InItem, InMessage, InSegItem, MAX_SEGMENTS_PER_CALL, ingest, ingestItems, ingestSegments, knownIds } from "./ingest";
import { answer } from "./ask";
import { WhisperEnv, claim, complete, scan, status as whisperStatus, step as whisperStep } from "./whisper";
import { searchClaims, searchSegments } from "./contract";
import { recordFact, expireClaims, type FactIn } from "./claims";
import { adminPage } from "./admin";
import { oauthRoutes } from "./oauth";
import { enqueue, setSetting, status as jobStatus, tick as jobTick, HANDLERS } from "./jobs";
import { KB_HANDLER, KB_DDL, advance as kbAdvance, kbReport } from "./kb";
import { E2E_HANDLER, e2eReport } from "./kbe2e";
import { INTAKE_HANDLER, intakeStep } from "./kbintake";
import { EMBED_HANDLER, embedBatch, embedStatus } from "./kbembed";
import { JUDGE_HANDLER, judgeStatus } from "./kbjudge";
import { STAGE1_HANDLER, SHOWGATE_HANDLER } from "./kbstage0";
import { promoteStep, putArtifact, getArtifact, ARTIFACT_KINDS, MAX_ARTIFACT_BYTES } from "./kbchange";
import { runKbTool } from "./kbtools";
const ALL_HANDLERS = { ...HANDLERS, kb_advance: KB_HANDLER, kb_e2e: E2E_HANDLER, kb_intake: INTAKE_HANDLER, kb_embed: EMBED_HANDLER, kb_judge: JUDGE_HANDLER, kb_stage1: STAGE1_HANDLER, kb_showgate: SHOWGATE_HANDLER, kb_passages: PASSAGE_HANDLER, kb_monitor: MONITOR_HANDLER, kb_watch: WATCH_HANDLER };
import { PASSAGE_HANDLER } from "./kbpassages";
import { MONITOR_HANDLER } from "./kbmonitor";
import { WATCH_HANDLER, recordHeartbeat, watchSlot } from "./kbwatch";
import { mcpRoute } from "./mcp";
import { revalTick, ensureReplay } from "./kbreplay";
import { replayTick, createRun, refreshRealSet } from "./kbmodelreplay";
import { scoreTick, calibrate, digest } from "./kbscore";
import { esc, fmtDate, loginPage, nav, page } from "./ui";

interface SourceRow { id: number; name: string; kind: string; items: number; latest: string | null; synced: string | null }
interface ItemRow { id: number; title: string; author: string; published_at: string; source: string }

function ftsQuery(q: string): string | null {
  const t = q.match(/[\p{L}\p{N}']+/gu);
  return t && t.length ? t.map((w) => `"${w.replace(/"/g, "")}"`).join(" ") : null;
}

async function library(env: Env, q: string): Promise<Response> {
  const sources = (await env.DB.prepare(
    `SELECT s.id, s.name, s.kind, COUNT(i.id) items, MAX(i.published_at) latest, MAX(i.ingested_at) synced
     FROM sources s LEFT JOIN items i ON i.source_id = s.id GROUP BY s.id ORDER BY s.name`,
  ).all<SourceRow>()).results;
  const total = sources.reduce((a, s) => a + s.items, 0);
  const lastSync = sources.map((s) => s.synced).filter(Boolean).sort().pop() ?? null;

  const srcTable = `<h2>Sources</h2><table><tr><th>Source</th><th>Via</th><th class="n">Items</th><th>Newest</th></tr>${sources
    .map((s) => `<tr><td>${esc(s.name)}</td><td>${s.kind === "email" ? "Gmail" : s.kind === "whisper" ? "Podcast (Whisper)" : s.kind === "youtube-captions" ? "YouTube captions" : "Transcript"}</td><td class="n">${s.items}</td><td>${fmtDate(s.latest)}</td></tr>`)
    .join("")}</table>
    <p class="meta">Only items listed here are in the library. Last sync: ${lastSync ? esc(lastSync) + " UTC" : "never"}.</p>`;

  let list = "";
  const fq = ftsQuery(q);
  if (q && fq) {
    const rows = (await env.DB.prepare(
      `SELECT i.id, i.title, i.published_at, s.name source, snippet(chunks_fts, 0, '<mark>', '</mark>', ' … ', 24) snip
       FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid JOIN items i ON i.id = c.item_id JOIN sources s ON s.id = i.source_id
       WHERE chunks_fts MATCH ? ORDER BY rank LIMIT 40`,
    ).bind(fq).all<ItemRow & { snip: string }>()).results;
    list = `<h2>${rows.length} match${rows.length === 1 ? "" : "es"} for “${esc(q)}”</h2>` + rows.map((r) =>
      `<div class="item"><a class="t" href="/item/${r.id}">${esc(r.title)}</a><div class="meta">${esc(r.source)} · ${fmtDate(r.published_at)}</div>
       <div class="snip">${esc(r.snip).replace(/&lt;(\/?)mark&gt;/g, "<$1mark>")}</div></div>`).join("");
  } else {
    const rows = (await env.DB.prepare(
      `SELECT i.id, i.title, i.author, i.published_at, s.name source FROM items i JOIN sources s ON s.id = i.source_id
       ORDER BY i.published_at DESC LIMIT 100`,
    ).all<ItemRow>()).results;
    list = `<h2>Newest ${rows.length} of ${total}</h2>` + (rows.length
      ? rows.map((r) => `<div class="item"><a class="t" href="/item/${r.id}">${esc(r.title)}</a><div class="meta">${esc(r.source)} · ${fmtDate(r.published_at)}</div></div>`).join("")
      : `<p class="meta">Nothing ingested yet.</p>`);
  }

  return page("NBA library", `${nav("library")}<h1>NBA library</h1><div class="sub">${total} items from ${sources.filter((s) => s.items).length} sources</div>
<form class="s" method="get" action="/library"><input type="text" name="q" value="${esc(q)}" placeholder="Search your library"><button>Search</button></form>
${list}${srcTable}<footer>Sources: your Gmail (Apps Script sync) and show transcripts. Text is for your own use only.</footer>`);
}

async function askPage(env: Env, q: string): Promise<Response> {
  let body = "";
  if (q) {
    const { result: a, excerpts } = await answer(env, q);
    const snap = (await env.DB.prepare("SELECT MAX(ingested_at) m, COUNT(*) n FROM items").first<{ m: string | null; n: number }>()) ?? { m: null, n: 0 };
    if (a.status === "ok") {
      body = a.claims.map((c) => `<div class="claim">${esc(c.claim)}<blockquote>“${esc(c.quote)}”</blockquote>
<div class="meta">${esc(c.excerpt.source)}${c.excerpt.author && c.excerpt.author !== c.excerpt.source ? ` · ${esc(c.excerpt.author)}` : ""} · ${fmtDate(c.excerpt.published_at)} · <a href="/item/${c.excerpt.item_id}">${esc(c.excerpt.title)}</a>${c.excerpt.url ? ` · <a href="${esc(c.excerpt.url)}">original</a>` : ""}</div></div>`).join("");
    } else if (a.status === "error") {
      body = `<div class="none warn">Couldn't answer: ${esc(a.error)}</div>`;
    } else {
      body = `<div class="none"><b>Not in your library.</b><div class="meta">${a.retrieved ? `Found ${a.retrieved} loosely related excerpts, but none supported a quotable answer.` : "No excerpts matched."} Nothing outside your library is used.</div></div>`;
    }
    body += `<p class="meta">${a.retrieved} excerpts searched${a.dropped ? `, ${a.dropped} unverifiable claim${a.dropped === 1 ? "" : "s"} dropped` : ""}. Library snapshot: ${snap.n} items, last sync ${esc(snap.m ?? "never")} UTC. Model: ${esc(a.model)}. Every quote is checked word-for-word against the cited text.</p>`;
    void excerpts;
  }
  return page("Ask", `${nav("ask")}<h1>Ask your library</h1><div class="sub">Answers come only from Lowe, TrueHoop and Dunc'd On items you've ingested.</div>
<form class="s" method="get" action="/" onsubmit="var b=this.querySelector('button');b.textContent='Asking…';b.disabled=true"><input type="text" name="q" value="${esc(q)}" placeholder="What do people think of Wemby this season?" autofocus><button>Ask</button></form>${body}`);
}

async function itemPage(env: Env, id: number): Promise<Response> {
  const r = await env.DB.prepare(
    `SELECT i.*, s.name source FROM items i JOIN sources s ON s.id = i.source_id WHERE i.id = ?`,
  ).bind(id).first<{ title: string; author: string; url: string | null; published_at: string; ingested_at: string; body: string; source: string }>();
  if (!r) return page("Not found", `<p><a href="/library">← Library</a></p><p>No such item.</p>`);
  return page(r.title, `<p class="meta"><a href="/library">← Library</a></p><h1>${esc(r.title)}</h1>
<div class="meta">${r.author && r.author !== r.source ? `${esc(r.author)} · ` : ""}${esc(r.source)} · ${fmtDate(r.published_at)}${r.url ? ` · <a href="${esc(r.url)}">original</a>` : ""} · ingested ${esc(r.ingested_at)} UTC</div>
<h2>Full text</h2><div class="body">${esc(r.body)}</div>`);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);

    const oa = await oauthRoutes(req, env);
    if (oa) return oa;
    if (url.pathname === "/mcp") return mcpRoute(req, env);

    if (url.pathname === "/api/ingest" && req.method === "POST") {
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (!env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      const data = (await req.json().catch(() => null)) as { messages?: InMessage[] } | null;
      if (!data?.messages || !Array.isArray(data.messages)) return new Response("bad request", { status: 400 });
      return Response.json(await ingest(env, data.messages));
    }

    if (url.pathname === "/api/ingest-items" || url.pathname === "/api/known") {
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (req.method !== "POST" || !env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      const data = (await req.json().catch(() => null)) as { items?: InItem[]; ids?: string[] } | null;
      if (url.pathname === "/api/known") {
        if (!Array.isArray(data?.ids)) return new Response("bad request", { status: 400 });
        return Response.json({ known: await knownIds(env, data!.ids!) });
      }
      if (!Array.isArray(data?.items) || data!.items!.length > 20) return new Response("bad request (max 20 items)", { status: 400 });
      return Response.json(await ingestItems(env, data!.items!));
    }

    if (url.pathname.startsWith("/api/jobs/")) {
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (!env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      const op = url.pathname.slice(10);
      if (op === "status") return Response.json(await jobStatus(env));
      if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
      const d = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      if (op === "tick") return Response.json(await jobTick(env, ALL_HANDLERS));
      if (op === "enqueue") {
        if (typeof d.kind !== "string" || typeof d.target !== "string" || typeof d.slot !== "string") return new Response("bad request", { status: 400 });
        return Response.json({ created: await enqueue(env, d.kind, d.target, d.slot, d.payload ?? {}, { max_attempts: Number(d.max_attempts) || undefined }) });
      }
      if (op === "control") { // kill switch and caps; caps default to 0, so nothing spends until set on purpose
        if (typeof d.kill === "boolean") await setSetting(env, "kill", d.kill ? "1" : "0");
        for (const k of ["monthly_cap_usd", "daily_cap_usd"]) if (typeof d[k] === "number" && d[k] as number >= 0) await setSetting(env, k, String(d[k]));
        return Response.json(await jobStatus(env));
      }
      return new Response("not found", { status: 404 });
    }

    if (url.pathname === "/api/heartbeat") { // Mac daily job reports start/ok/failed; a failure triggers the watchdog within a minute
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (req.method !== "POST" || !env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      const r = await recordHeartbeat(env, ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>);
      return typeof r === "string" ? new Response(r, { status: 400 }) : Response.json({ ok: true, at: r.at });
    }

    if (url.pathname === "/api/ingest-segments") {
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (req.method !== "POST" || !env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      const d = (await req.json().catch(() => null)) as { items?: InSegItem[]; aliases?: { alias: string; canonical: string }[] } | null;
      const n = (d?.items ?? []).reduce((a, i) => a + (Array.isArray(i?.segments) ? i.segments.length : 0), 0);
      if (!Array.isArray(d?.items) || d!.items!.length > 3 || n > MAX_SEGMENTS_PER_CALL) return new Response(`bad request (max 3 items and ${MAX_SEGMENTS_PER_CALL} segments per call)`, { status: 400 });
      return Response.json(await ingestSegments(env, d!.items!, d!.aliases ?? []));
    }

    if (url.pathname.startsWith("/api/replay/")) {
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (!env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      await ensureReplay(env);
      const op = url.pathname.slice(12), d = (req.method === "POST" ? await req.json().catch(() => ({})) : {}) as any;
      if (op === "seed" && req.method === "POST") { // {qs:[{qid,set_name,question,speaker?,expected_seg?,claim_terms?,frozen?,split?}]}
        const qs = Array.isArray(d.qs) ? d.qs.slice(0, 300) : [];
        for (const q of qs) await env.DB.prepare("INSERT OR REPLACE INTO replay_qs (qid, set_name, question, speaker, expected_seg, claim_terms, frozen, split, active) VALUES (?,?,?,?,?,?,?,?,1)").bind(String(q.qid), String(q.set_name), String(q.question), q.speaker ?? null, q.expected_seg ?? null, q.claim_terms ?? null, q.frozen ?? null, q.split ?? null).run();
        return Response.json({ seeded: qs.length });
      }
      if (op === "start" && req.method === "POST") return Response.json({ run: await createRun(env, { kind: String(d.kind ?? "adhoc"), model: d.model, sets: Array.isArray(d.sets) ? d.sets : ["dev", "lockbox"], note: d.note }) });
      if (op === "real" && req.method === "POST") return Response.json({ real_questions: await refreshRealSet(env) });
      if (op === "check" && req.method === "POST") return Response.json(await checkAnswers(env, Number(d.max) || 60));
      if (op === "calibrate" && req.method === "POST") return Response.json(await calibrate(env));
      if (op === "digest" && req.method === "POST") return Response.json(await digest(env, String(d.run)));
      return new Response("not found", { status: 404 });
    }
    if (url.pathname.startsWith("/api/kb/")) {
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (!env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      const op = url.pathname.slice(8);
      if (op === "init" && req.method === "POST") { for (const s of KB_DDL) await env.DB.prepare(s).run(); return Response.json({ ok: true, statements: KB_DDL.length }); }
      if (op === "start" && req.method === "POST") {
        const d = (await req.json().catch(() => null)) as { items?: { item_id: number; show: string }[] } | null;
        if (!Array.isArray(d?.items) || !d!.items!.length || d!.items!.length > 12) return new Response("bad request (1-12 items)", { status: 400 });
        for (const i of d!.items!) await env.DB.prepare("INSERT OR IGNORE INTO kb_test_items (item_id, show) VALUES (?,?)").bind(Number(i.item_id), String(i.show)).run();
        return Response.json({ created: await enqueue(env, "kb_advance", "test1", "0000", { n: 0 }) });
      }
      if (op === "advance" && req.method === "POST") return Response.json(await kbAdvance(env));
      if (op === "report") return Response.json(await kbReport(env));
      if (op === "e2e/start" && req.method === "POST") return Response.json({ created: await enqueue(env, "kb_e2e", "e2e1", "000", { n: 0 }) });
      if (op === "intake/step" && req.method === "POST") return Response.json(await intakeStep(env));
      if (op === "intake/start" && req.method === "POST") return Response.json({ created: await enqueue(env, "kb_intake", "main", String(Math.floor(Date.now() / 1000)), {}) });
      if (op === "embed/step" && req.method === "POST") return Response.json(await embedBatch(env));
      if (op === "embed/status") return Response.json(await embedStatus(env));
      if (op === "judge/step" && req.method === "POST") return Response.json(await JUDGE_HANDLER.run(env, {}, null as any));
      if (op === "judge/status") return Response.json(await judgeStatus(env));
      if (op === "judge/start" && req.method === "POST") return Response.json({ created: await enqueue(env, "kb_judge", "main", String(Math.floor(Date.now() / 1000)), {}) });
      if (op === "embed/start" && req.method === "POST") return Response.json({ created: await enqueue(env, "kb_embed", "main", String(Math.floor(Date.now() / 1000)), {}) });
      if (op === "e2e/report") return Response.json(await e2eReport(env));
      if (op === "promote" && req.method === "POST") return Response.json(await promoteStep(env));
      if (op === "tool" && req.method === "POST") {
        const d = (await req.json().catch(() => null)) as { name?: string; args?: Record<string, unknown> } | null;
        if (!d?.name) return new Response("bad request", { status: 400 });
        try { return Response.json(await runKbTool(env, d.name, d.args ?? {})); } catch (e) { return Response.json({ error: String(e) }, { status: 400 }); }
      }
      if (op === "artifact") {
        const ext = url.searchParams.get("id") ?? "", kind = url.searchParams.get("kind") ?? "";
        if (!ext || !ARTIFACT_KINDS.includes(kind)) return new Response("bad request (id and kind=asr|labels)", { status: 400 });
        if (req.method === "PUT") {
          const len = Number(req.headers.get("content-length") ?? 0);
          if (len > MAX_ARTIFACT_BYTES) return new Response("too large", { status: 413 });
          try { return Response.json(await putArtifact(env, ext, kind, await req.arrayBuffer())); } catch (e) { return Response.json({ error: String(e) }, { status: 400 }); }
        }
        if (req.method === "GET") { const o = await getArtifact(env, ext, kind); return o ? new Response(o.body, { headers: { "content-type": "application/json", "x-sha256": o.customMetadata?.sha256 ?? "" } }) : new Response("not found", { status: 404 }); }
      }
      return new Response("not found", { status: 404 });
    }

    if (url.pathname === "/api/ingest-claims") {
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (req.method !== "POST" || !env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      const d = (await req.json().catch(() => null)) as { facts?: FactIn[] } | null;
      if (!Array.isArray(d?.facts) || d!.facts!.length > 50) return new Response("bad request (max 50 facts per call)", { status: 400 });
      const out = [];
      for (const f of d!.facts!) out.push(await recordFact(env, f));
      return Response.json({ results: out, expired: await expireClaims(env, new Date().toISOString().slice(0, 10)) });
    }

    if (url.pathname.startsWith("/api/whisper/")) {
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (!env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      const w = env as WhisperEnv, op = url.pathname.slice(13);
      if (op === "status") return Response.json(await whisperStatus(w));
      if (op === "next" && req.method === "POST") return Response.json(await claim(env));
      if (op === "complete" && req.method === "POST") {
        const d = (await req.json().catch(() => null)) as { id?: number; segments?: { start: number; text: string }[] } | null;
        if (!d?.id || !Array.isArray(d.segments)) return new Response("bad request", { status: 400 });
        return Response.json(await complete(env, d.id, d.segments));
      }
      if (op === "step" && req.method === "POST") return Response.json(await whisperStep(w));
      if (op === "scan" && req.method === "POST") {
        const d = (await req.json().catch(() => null)) as { shows?: { name: string; feed: string }[]; days?: number } | null;
        if (!d?.shows) return new Response("bad request", { status: 400 });
        return Response.json(await scan(env, d.shows, d.days ?? 365));
      }
      return new Response("not found", { status: 404 });
    }

    if (url.pathname === "/login" && req.method === "POST") {
      const pw = String((await req.formData()).get("pw") ?? "");
      if (env.APP_PASSWORD && safeEqual(pw, env.APP_PASSWORD)) {
        return new Response(null, { status: 302, headers: { location: "/", "set-cookie": await makeSessionCookie(env.SESSION_SECRET) } });
      }
      return loginPage("Wrong password.");
    }

    if (!(await hasSession(req, env.SESSION_SECRET))) return loginPage();

    const m = url.pathname.match(/^\/item\/(\d+)$/);
    if (m) return itemPage(env, Number(m[1]));
    if (url.pathname === "/api/search") {
      const q = url.searchParams;
      const params = { query: (q.get("q") ?? "").slice(0, 300), show: q.get("show") ?? undefined, since: q.get("since") ?? undefined, limit: Number(q.get("limit")) || undefined, cursor: q.get("cursor") ?? undefined, as_of: q.get("as_of") ?? undefined };
      return Response.json(q.get("tool") === "segments" ? await searchSegments(env, params) : await searchClaims(env, params));
    }
    if (url.pathname === "/admin") return adminPage(env);
    if (url.pathname === "/library") return library(env, (url.searchParams.get("q") ?? "").trim());
    if (url.pathname === "/") return askPage(env, (url.searchParams.get("q") ?? "").trim().slice(0, 300));
    return new Response("not found", { status: 404 });
  },
  async scheduled(_e: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(whisperStep(env as WhisperEnv));
    ctx.waitUntil(usageDigestTick(env).catch(() => undefined));
    ctx.waitUntil(checkTick(env).catch(() => undefined));
    ctx.waitUntil(revalTick(env).catch(() => undefined));
    ctx.waitUntil(replayTick(env).catch(() => undefined));
    ctx.waitUntil(scoreTick(env).catch(() => undefined));
    // the watchdog is re-created from the cron every half hour (idempotent slot), so it cannot die with a failed job
    ctx.waitUntil(enqueue(env, "kb_watch", "main", watchSlot()).catch(() => false).then(() => jobTick(env, ALL_HANDLERS)).catch(() => undefined));
  },
} satisfies ExportedHandler<Env>;
