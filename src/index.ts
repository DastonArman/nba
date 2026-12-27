import { iscTick, bskyTick, feedFailed } from "./kbbsky";
import { hoopsTick } from "./kbhoops";
import { checkTick, checkAnswers } from "./kbanswercheck";
import { glossaryTick } from "./kbglossary";
import { playbookTick, playbookCheck, playbookSummary } from "./kbplaybook";
import { linkTick } from "./kblinks";
import { namesTick } from "./namelist";
import { sourceLink } from "./kbnames";
import { usageDigestTick } from "./kbusage";
import { USERS, checkLogin, clearCookie, hasPassword, makeSessionCookie, safeEqual, sessionUser, setPassword } from "./auth";
import { calibrateTick, tasteTick } from "./answerrun";
import { writerTestTick } from "./writertest";
import { briefHome, briefPage, briefTick } from "./brief";
import { headroomJudgeTick, headroomTick } from "./headroom";
import { notesPilotTick } from "./notespilot";
import { chatSelftestTick, oldAnswer, chatBudget, chatStream, ensureChat, recentQuestions, runsOf, runStatus, traceOf } from "./chat";
export { ChatRun } from "./chatrun";
import { accountPage, askPage, historyPage, questionPage, runJson, sharedPage } from "./chatui";
import { sharedRun, shareLink } from "./share";
import { Env, InItem, InMessage, InSegItem, MAX_SEGMENTS_PER_CALL, ingest, ingestItems, ingestSegments, knownIds } from "./ingest";
import { WhisperEnv, claim, complete, scan, status as whisperStatus, step as whisperStep } from "./whisper";
import { searchClaims, searchSegments } from "./contract";
import { recordFact, expireClaims, type FactIn } from "./claims";
import { adminPage } from "./admin";
import { oauthRoutes } from "./oauth";
import { enqueue, getSetting, setSetting, status as jobStatus, tick as jobTick, HANDLERS } from "./jobs";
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
import { caught } from "./log";
import { build, esc, fmtDate, loginPage, nav, page } from "./ui";
import { reportTick } from "./gamereport";
import { storyTick } from "./gamestory";
import { boardFragment, gameFragment, gamePage, gamesPage, nightPage, liveReadTick, queuedReadTick, startGame } from "./live";
const TEAMS = ["Rockets", "Warriors", "Knicks", "Spurs", "Timberwolves", "76ers", "Cavaliers", "Celtics", "Nuggets", "Pistons"];

async function itemPage(env: Env, id: number): Promise<Response> {
  const r = await env.DB.prepare(
    `SELECT i.*, s.name source FROM items i JOIN sources s ON s.id = i.source_id WHERE i.id = ?`,
  ).bind(id).first<{ title: string; author: string; url: string | null; published_at: string; ingested_at: string; body: string; source: string }>();
  if (!r) return page("Not found", `<p><a href="/">← Ask</a></p><p>No such item.</p>`);
  return page(r.title, `<p class="meta"><a href="/">← Ask</a></p><h1>${esc(r.title)}</h1>
<div class="meta">${r.author && r.author !== r.source ? `${esc(r.author)} · ` : ""}${esc(r.source)} · ${fmtDate(r.published_at)}${sourceLink(r.url) ? ` · <a href="${esc(r.url)}">original</a>` : ""} · ingested ${esc(r.ingested_at)} UTC</div>
<h2>Full text</h2><div class="body">${esc(r.body)}</div>`);
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    build.id = env.CF_VERSION_METADATA?.id ?? "dev"; build.test = env.TEST_COPY === "1"; // a private test copy says so in the tab title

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
      const d = (await req.json().catch(() => null)) as { items?: InSegItem[] } | null;
      const n = (d?.items ?? []).reduce((a, i) => a + (Array.isArray(i?.segments) ? i.segments.length : 0), 0);
      if (!Array.isArray(d?.items) || d!.items!.length > 3 || n > MAX_SEGMENTS_PER_CALL) return new Response(`bad request (max 3 items and ${MAX_SEGMENTS_PER_CALL} segments per call)`, { status: 400 });
      return Response.json(await ingestSegments(env, d!.items!));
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
      if (op === "playbook" && req.method === "POST") { const c = await playbookCheck(env, Number(d.max) || 100); return Response.json({ ...c, summary: await playbookSummary(env, Math.floor(Date.now() / 1000) - (Number(d.days) || 7) * 86400) }); }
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
      if (op === "promote" && req.method === "POST") return Response.json(await promoteStep(env, url.searchParams.has("budget_ms") ? Number(url.searchParams.get("budget_ms")) : undefined));
      if (op === "tool" && req.method === "POST") {
        const d = (await req.json().catch(() => null)) as { name?: string; args?: Record<string, unknown> } | null;
        if (!d?.name) return new Response("bad request", { status: 400 });
        try { return Response.json(await runKbTool(env, d.name, d.args ?? {})); } catch (e) { return Response.json({ error: String(e) }, { status: 400 }); }
      }
      if (op === "backup") { // the newest nightly backup, for the weekly copy to the Mac: no key = the list of files
        const key = url.searchParams.get("key");
        if (!key) return Response.json({ files: await env.COPIES.list() });
        const f = await env.COPIES.file(key);
        return f ? new Response(f, { headers: { "content-type": "application/octet-stream" } }) : new Response("not found", { status: 404 });
      }
      if (op === "artifact") {
        const ext = url.searchParams.get("id") ?? "", kind = url.searchParams.get("kind") ?? "";
        if (!ext || !ARTIFACT_KINDS.includes(kind)) return new Response("bad request (id and kind=" + ARTIFACT_KINDS.join("|") + ")", { status: 400 });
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

    if (url.pathname === "/api/chat/export" || url.pathname === "/api/chat/password") { // for the answer-quality loop and first-time setup; same token as the other ops routes
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (!env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      if (url.pathname === "/api/chat/password") {
        const d = (await req.json().catch(() => null)) as { user?: string; password?: string } | null;
        try { await setPassword(env, String(d?.user), String(d?.password)); return Response.json({ ok: true }); } catch (e) { return Response.json({ error: String(e) }, { status: 400 }); }
      }
      await ensureChat(env);
      const since = Number(url.searchParams.get("since")) || 0, lim = Math.min(Number(url.searchParams.get("limit")) || 50, 200);
      return Response.json((await env.DB.prepare("SELECT * FROM chat_runs WHERE at >= ? AND status != 'running' ORDER BY id LIMIT ?").bind(since, lim).all()).results);
    }

    if (url.pathname === "/login" && req.method === "POST") {
      const f = await req.formData(), uid = String(f.get("user") ?? ""), pw = String(f.get("pw") ?? "");
      const r = await checkLogin(env, req, uid, pw);
      if (r.ok) return new Response(null, { status: 302, headers: { location: "/", "set-cookie": await makeSessionCookie(env.SESSION_SECRET, uid) } });
      return loginPage(r.reason);
    }
    if (url.pathname === "/logout") return new Response(null, { status: 302, headers: { location: "/", "set-cookie": clearCookie() } });

    if (url.pathname.startsWith("/s/")) { // the one page that opens without a login: a single shared answer (src/share.ts)
      const r = await sharedRun(env, url.pathname);
      if (r) return sharedPage(r);
    }

    const user = await sessionUser(req, env);
    if (!user) return url.pathname.startsWith("/api/") ? new Response("unauthorized", { status: 401 }) : loginPage();

    if (url.pathname === "/api/chat" && req.method === "POST") {
      if (!(req.headers.get("content-type") ?? "").includes("application/json")) return new Response("bad request", { status: 400 });
      const d = (await req.json().catch(() => null)) as { question?: string; deeper?: boolean; qid?: number; lens?: string; mode?: string } | null;
      if (!d) return new Response("bad request", { status: 400 });
      let question = String(d.question ?? ""), qid = 0;
      if (d.deeper) { // Go deeper re-asks the stored question, never client text
        const first = await traceOf(env, Number(d.qid)) as { question?: string; qid?: number } | null;
        if (!first?.question) return new Response("unknown question", { status: 404 });
        question = first.question; qid = Number(first.qid);
      } else if (Number(d.qid) > 0 && (await getSetting(env, "chat_follow")) === "1") { // a reply under an answer: runChat looks up what was said before it
        const first = await traceOf(env, Number(d.qid)) as { qid?: number } | null;
        if (!first) return new Response("unknown question", { status: 404 });
        qid = Number(first.qid);
      }
      const ask = { question, deeper: d.deeper === true, qid, lens: d.lens, ...(d.mode === "quick" ? { mode: "quick" as const } : d.mode === "deep" ? { mode: "deep" as const } : d.mode === "research" ? { mode: "research" as const } : {}) };
      const rid = String((d as { rid?: string }).rid ?? "");
      // jobs_settings chat_transport=do: the question runs inside its own Durable Object and the page attaches to it; anything else = the old single stream
      if (/^[0-9a-f-]{36}$/.test(rid) && env.CHAT_RUN && (await getSetting(env, "chat_transport")) === "do") {
        const r = await env.CHAT_RUN.get(env.CHAT_RUN.idFromName(rid)).fetch("https://run/start", { method: "POST", body: JSON.stringify({ rid, user, ask }) });
        return Response.json({ rid, ...(await r.json() as object) }, { headers: { "cache-control": "no-store" } });
      }
      return chatStream(env, ctx, user, ask);
    }
    if (url.pathname === "/api/chat/events" && req.method === "GET") {
      const rid = url.searchParams.get("rid") ?? "";
      if (!/^[0-9a-f-]{36}$/.test(rid) || !env.CHAT_RUN) return new Response("bad request", { status: 400 });
      return env.CHAT_RUN.get(env.CHAT_RUN.idFromName(rid)).fetch("https://run/events");
    }
    const rm = url.pathname.match(/^\/api\/chat\/run\/(\d+)$/);
    if (rm && req.method === "GET") { const r = await runStatus(env, Number(rm[1])); return r ? Response.json(runJson(r), { headers: { "cache-control": "no-store" } }) : new Response("not found", { status: 404 }); }
    const sm = url.pathname.match(/^\/api\/share\/(\d{1,12})$/);
    if (sm && req.method === "GET") { const path = await shareLink(env, Number(sm[1])); return path ? Response.json({ path }, { headers: { "cache-control": "no-store" } }) : new Response("not found", { status: 404 }); }
    if (url.pathname === "/api/chat/budget") return Response.json(await chatBudget(env));
    if (url.pathname === "/history") {
      const before = Number(url.searchParams.get("before")) || 4e9, q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
      const rows = await recentQuestions(env, q, before, 30);
      return historyPage(rows.map((r) => ({ ...r, qid: r.qid })), q, rows.length === 30 ? rows[rows.length - 1].at : null);
    }
    const qm = url.pathname.match(/^\/q\/(\d+)$/);
    if (qm) {
      const runs = await runsOf(env, Number(qm[1]));
      if (!runs.length) return page("Not found", `${nav("history")}<p>No such question.</p>`);
      return questionPage(runs, await chatBudget(env), user.name);
    }
    if (url.pathname === "/account" && req.method === "GET") {
      const has = await Promise.all(USERS.map(async (u) => ({ ...u, has: await hasPassword(env, u.id) })));
      return accountPage(user, has, url.searchParams.get("m") ?? "");
    }
    if (url.pathname === "/account/password" && req.method === "POST") {
      const f = await req.formData(), target = String(f.get("for") ?? ""), pw = String(f.get("pw") ?? "");
      if (target !== user.id && user.id !== "daston") return new Response("forbidden", { status: 403 });
      try { await setPassword(env, target, pw); } catch (e) { return new Response(null, { status: 302, headers: { location: "/account?m=" + encodeURIComponent(String(e).replace("Error: ", "")) } }); }
      // a new password ends that person's older sessions, so whoever changed their own gets a fresh one here
      return new Response(null, { status: 302, headers: { location: "/account?m=" + encodeURIComponent("Saved."), ...(target === user.id ? { "set-cookie": await makeSessionCookie(env.SESSION_SECRET, target) } : {}) } });
    }

    const m = url.pathname.match(/^\/item\/(\d+)$/);
    if (m) return itemPage(env, Number(m[1]));
    if (url.pathname === "/api/search") {
      const q = url.searchParams;
      const params = { query: (q.get("q") ?? "").slice(0, 300), show: q.get("show") ?? undefined, since: q.get("since") ?? undefined, limit: Number(q.get("limit")) || undefined, cursor: q.get("cursor") ?? undefined, as_of: q.get("as_of") ?? undefined };
      return Response.json(q.get("tool") === "segments" ? await searchSegments(env, params) : await searchClaims(env, params));
    }
    const liveOpts = { waitUntil: (p: Promise<unknown>) => ctx.waitUntil(p), budgetOk: async () => (await chatBudget(env)).haiku_ok, peek: url.searchParams.get("story") === "1" };
    const bm = url.pathname.match(/^\/brief(?:\/(\d{4}-\d{2}-\d{2}))?$/);
    if (bm) return briefPage(env, bm[1]);
    if (url.pathname === "/games") return gamesPage(env, liveOpts.peek);
    const gn = url.pathname.match(/^\/games\/(\d{4}-\d{2}-\d{2})$/);
    if (gn) return nightPage(env, gn[1], liveOpts.peek);
    const gm = url.pathname.match(/^\/game\/(\d{6,12})$/);
    if (gm) return gamePage(env, gm[1], liveOpts);
    const frag = (html: string) => new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-build": build.id } });
    if (url.pathname === "/api/live/board") return frag(await boardFragment(env));
    const ls = url.pathname.match(/^\/api\/live\/start\/(\d{6,12})$/);
    if (ls && req.method === "POST") { await startGame(env, ls[1], user.id); return Response.json({ ok: true }); }
    const lg = url.pathname.match(/^\/api\/live\/game\/(\d{6,12})$/);
    if (lg) return frag(await gameFragment(env, lg[1], liveOpts));
    if (url.pathname === "/admin") return adminPage(env);
    if (url.pathname === "/") {
      const recent = (await recentQuestions(env, "", 4e9, 5)).map((r) => ({ qid: r.qid, question: r.question, user_id: r.user_id, at: r.at }));
      return askPage(user, recent, await chatBudget(env), TEAMS, await boardFragment(env), await briefHome(env), (await getSetting(env, "chat_modes")) === "1", (await getSetting(env, "chat_research")) === "1");
    }
    return new Response("not found", { status: 404 });
  },
  async scheduled(_e: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(whisperStep(env as WhisperEnv).catch(caught("cron whisperStep")));
    ctx.waitUntil(chatSelftestTick(env).catch(caught("cron chatSelftestTick")));
    ctx.waitUntil(headroomTick(env).catch(caught("cron headroomTick")));
    ctx.waitUntil(notesPilotTick(env).catch(caught("cron notesPilotTick")));
    ctx.waitUntil(headroomJudgeTick(env).catch(caught("cron headroomJudgeTick")));
    ctx.waitUntil(calibrateTick(env).catch(caught("cron calibrateTick")));
    ctx.waitUntil(tasteTick(env, (q) => oldAnswer(env, q)).catch(caught("cron tasteTick")));
    ctx.waitUntil(writerTestTick(env).catch(caught("cron writerTestTick")));
    ctx.waitUntil(briefTick(env).catch(caught("cron briefTick")));
    ctx.waitUntil(reportTick(env).catch(caught("cron reportTick")));
    ctx.waitUntil(storyTick(env).catch(caught("cron storyTick")));
    ctx.waitUntil(queuedReadTick(env, async () => (await chatBudget(env)).haiku_ok).catch(caught("cron queuedReadTick")));
    ctx.waitUntil(liveReadTick(env, async () => (await chatBudget(env)).haiku_ok).catch(caught("cron liveReadTick")));
    ctx.waitUntil(usageDigestTick(env).catch(caught("cron usageDigestTick")));
    ctx.waitUntil(checkTick(env).catch(caught("cron checkTick")));
    ctx.waitUntil(playbookTick(env).catch(caught("cron playbookTick")));
    ctx.waitUntil(linkTick(env).catch(caught("cron linkTick")));
    ctx.waitUntil(namesTick(env).catch(caught("cron namesTick")));
    ctx.waitUntil(revalTick(env).catch(caught("cron revalTick")));
    ctx.waitUntil(replayTick(env).catch(caught("cron replayTick")));
    ctx.waitUntil(scoreTick(env).catch(caught("cron scoreTick")));
    ctx.waitUntil(glossaryTick(env).catch(caught("cron glossaryTick")));
    ctx.waitUntil(iscTick(env).catch((e) => feedFailed(env, "isc", e)).catch(caught("cron isc feedFailed")));
    ctx.waitUntil(hoopsTick(env).catch((e) => feedFailed(env, "hoops", e)).catch(caught("cron hoops feedFailed")));
    ctx.waitUntil(bskyTick(env).catch((e) => feedFailed(env, "bsky", e)).catch(caught("cron bsky feedFailed")));
    // the watchdog is re-created from the cron every half hour (idempotent slot), so it cannot die with a failed job
    ctx.waitUntil(enqueue(env, "kb_watch", "main", watchSlot()).catch(caught("cron kb_watch enqueue")).then(() => jobTick(env, ALL_HANDLERS)).catch(caught("cron jobTick")));
  },
} satisfies ExportedHandler<Env>;
