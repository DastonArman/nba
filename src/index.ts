import { iscTick, bskyTick, feedFailed } from "./kbbsky";
import { bigStoriesTick, gameStoriesTick } from "./bigstories";
import { hoopsTick } from "./kbhoops";
import { basketnewsTick } from "./kbbn";
import { fosTick } from "./kbfos";
import { coverTick } from "./dailylion";
import { newsPage, partOf, newsTick, savedNews } from "./news";
import { hurtPage, hurtTick } from "./hurtlist";
import { seasonCostTick } from "./hurtseason";
import { missedPart } from "./hurtseasonview";
import { offNewsTick } from "./offnews";
import { quotesTick } from "./pquotes";
import { ytTick } from "./ytwatch";
import { checkTick, checkAnswers } from "./kbanswercheck";
import { glossaryTick } from "./kbglossary";
import { playbookTick, playbookCheck, playbookSummary } from "./kbplaybook";
import { linkTick } from "./kblinks";
import { namesTick } from "./namelist";
import { itemPage } from "./transcript";
import { usageDigestTick } from "./kbusage";
import { checkLogin, endSession, network, renewed, safeEqual, sessionUser, setPassword, startSession, whoMark } from "./auth";
import { crossSite, seal, tooFast, wrongDoor } from "./door";
import { calibrateTick, tasteTick } from "./answerrun";
import { briefPage, briefTick } from "./brief";
import { offTick } from "./briefoff";
import { tradeTick } from "./tradepage";
import { tradePage } from "./tradeview";
import { chatSelftestTick, closeStuck, oldAnswer, chatBudget, ensureChat, readsOk, recentQuestions, runsOf } from "./chat";
export { ChatRun } from "./chatrun";
import { alertRoute, alertTick, sawGame } from "./alerts";
import { askPage, historyPage, questionPage, sharedPage } from "./chatui";
import { accountRoutes } from "./account";
import { faceButton, faceLogin, faceName } from "./passkey";
import { stepOf, withStep } from "./nopass";
import { accountsOn, sweepGone } from "./people";
import { privacyPage, signInPage } from "./signin";
import { sharedRun } from "./share";
import { cardOf } from "./sharecard";
import { facePixels, sharedPicture } from "./sharedraw";
import { answerRoutes, askRoute } from "./asking";
import { homeSql } from "./house";
import { gameAskRoute } from "./gameask";
import { signInWays, visitorRoutes, visitorsOpen } from "./visitor";
import { phoneRoute } from "./phone";
import { Env, InItem, InMessage, InSegItem, MAX_SEGMENTS_PER_CALL, ingest, ingestItems, ingestSegments, knownIds } from "./ingest";
import { WhisperEnv, claim, complete, scan, status as whisperStatus, step as whisperStep } from "./whisper";
import { searchClaims, searchSegments } from "./contract";
import { recordFact, expireClaims, type FactIn } from "./claims";
import { accessDoor, adminOk, DOOR, FRIENDS, googleMode, wayOut } from "./access";
import { adminPage } from "./admin";
import { partsPage } from "./partslist";
import { offlineFile } from "./offline";
import { oauthRoutes } from "./oauth";
import { enqueue, getSetting, setSetting, status as jobStatus, tick as jobTick, HANDLERS } from "./jobs";
import { KB_HANDLER, REFILL_HANDLER, KB_DDL, advance as kbAdvance, kbReport } from "./kb";
import { INTAKE_HANDLER, intakeStep } from "./kbintake";
import { EMBED_HANDLER, embedBatch, embedStatus } from "./kbembed";
import { JUDGE_HANDLER, judgeStatus } from "./kbjudge";
import { STAGE1_HANDLER, SHOWGATE_HANDLER } from "./kbstage0";
import { promoteStep, putArtifact, getArtifact, ARTIFACT_KINDS, MAX_ARTIFACT_BYTES } from "./kbchange";
import { runKbTool } from "./kbtools";
const ALL_HANDLERS = { ...HANDLERS, kb_advance: KB_HANDLER, kb_refill: REFILL_HANDLER, kb_intake: INTAKE_HANDLER, kb_embed: EMBED_HANDLER, kb_judge: JUDGE_HANDLER, kb_stage1: STAGE1_HANDLER, kb_showgate: SHOWGATE_HANDLER, kb_passages: PASSAGE_HANDLER, kb_monitor: MONITOR_HANDLER, kb_watch: WATCH_HANDLER };
import { PASSAGE_HANDLER } from "./kbpassages";
import { MONITOR_HANDLER } from "./kbmonitor";
import { WATCH_HANDLER, recordHeartbeat, watchSlot } from "./kbwatch";
import { mcpRoute } from "./mcp";
import { revalTick, ensureReplay } from "./kbreplay";
import { replayTick, createRun, refreshRealSet } from "./kbmodelreplay";
import { scoreTick, calibrate, digest } from "./kbscore";
import { caught } from "./log";
import { pregameTick } from "./pregame";
import { nowTick } from "./teamsnow";
import { titleTick } from "./titleodds";
import { awardPage, awardTick, saveAwards } from "./awards";
import { teamsTick } from "./awardteams";
import { trialTick } from "./playersfirst";
import { nextTick, seasonTick } from "./nextgame";
import { weekTick } from "./week";
import { playerPage, starPage } from "./playerpage";
import { rankTick } from "./rankings";
import { recordsTick } from "./records";
import { peopleTick, statsPage, viewPage } from "./statspage";
import { breaksTick } from "./breaks";
import { normsTick } from "./norms";
import { seasonOf } from "./live";
import { pairPage } from "./pairpage";
import { pairsTick } from "./pairs";
import { storiesTick } from "./pairstories";
import { withPage } from "./withpage";
import { chaptersTick } from "./chapters";
import { chaptersPage, seasonPage } from "./chapterspage";
import { rimTick } from "./rim";
import { coachPage, coachesPage } from "./coachpage";
import { coachTick } from "./coaches";
import { signTick } from "./coachsigns";
import { rimPage } from "./rimpage";
import { stylesPage } from "./stylespage";
import { recordsPage } from "./recordspage";
import { ideaPage, ideaTick } from "./weekidea";
import { skillsTick } from "./bestat";
import { changedTick } from "./changed";
import { insightsTick } from "./insights";
import { bestPage } from "./bestpage";
import { changedPage } from "./changedpage";
import { youngTick } from "./young";
import { youngPage } from "./youngpage";
import { teamPage, whyPage } from "./teampage";
import { bestTick } from "./bestfive";
import { nightStoriesTick } from "./nightstories";
import { gameNewsTick } from "./gamenews";
import { faceTick } from "./facegaps";
import { starsTick } from "./stars";
import { askFacts, askTick } from "./askstart";
import { SEEN, welcomeTick } from "./welcome";
import { friendTick } from "./friendfill";
import { build, emptyPage, goRows, loginPage, nav } from "./ui";
import { logoFile } from "./teamlogo";
import { jerseysFile } from "./playerart";
import { findRoute } from "./findmeaning";
import { scores, searchPage } from "./search";
import { FONT_EXT_PATH, FONT_PATH, fontFile } from "./font";
import { appFile } from "./appicon";
import { reportTick } from "./gamereport";
import { storyTick } from "./gamestory";
import { CALLBACK, callback, callbackCf, standIn, standInPage } from "./google";
import { codePage } from "./homelink";
import { hasNames, loadMen, withNames } from "./nametap";
import { tapRoute, boardFragment, weekBoards, gameFragment, gamePage, previewPage, gamesPage, nightPage, keepReadsFresh, liveReadTick, queuedReadTick, readyReadTick } from "./live";

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /api/\nDisallow: /q/\nDisallow: /game\n", { headers: { "content-type": "text/plain" } });
    const named = req.method === "GET" && hasNames(url.pathname); if (named) await loadMen(env); // players' names open their pages (src/nametap.ts)
    const got = wrongDoor(req, env, url) ?? (await handle(req, env, ctx)), r = named ? await withNames(got, url.pathname) : got, html = req.method === "GET" && (r.headers.get("content-type") ?? "").includes("text/html");
    const out = seal(r, url, html ? await whoMark(req, env) : null);
    if (html && !out.headers.has("set-cookie")) for (const c of await renewed(req, env)) out.headers.append("set-cookie", c);
    return out;
  },
  scheduled,
} satisfies ExportedHandler<Env>;

const set = (cookies: string[]) => cookies.map((c): [string, string] => ["set-cookie", c]);
async function handle(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    build.id = env.CF_VERSION_METADATA?.id ?? "dev"; build.test = env.TEST_COPY === "1"; // a private test copy says so in the tab title

    if (crossSite(req, url)) return url.pathname === "/logout" ? new Response(null, { status: 302, headers: { location: "/" } }) : new Response("forbidden", { status: 403 });
    if (url.pathname === "/oauth/register") { const wait = await tooFast(env, "CONNECT", await network(req, env.SESSION_SECRET)); if (wait) return wait; }
    const oa = await oauthRoutes(req, env, ctx);
    if (oa) return oa;
    if (url.pathname === "/mcp") return mcpRoute(req, env, facePixels);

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

    if (url.pathname === "/api/ingest-awards") { // his Mac sends the season awards' odds once a day (scripts/mac-ops/award_odds.py)
      const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      if (req.method !== "POST" || !env.INGEST_TOKEN || !safeEqual(tok, env.INGEST_TOKEN)) return new Response("unauthorized", { status: 401 });
      if (Number(req.headers.get("content-length") ?? 0) > 8e6) return new Response("too large", { status: 413 });
      const r = await saveAwards(env, await req.json().catch(() => null)); return typeof r === "string" ? new Response(r, { status: 400 }) : Response.json(r);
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
      if (op === "intake/step" && req.method === "POST") return Response.json(await intakeStep(env));
      if (op === "intake/start" && req.method === "POST") return Response.json({ created: await enqueue(env, "kb_intake", "main", String(Math.floor(Date.now() / 1000)), {}) });
      if (op === "embed/step" && req.method === "POST") return Response.json(await embedBatch(env));
      if (op === "embed/status") return Response.json(await embedStatus(env));
      if (op === "judge/step" && req.method === "POST") return Response.json(await JUDGE_HANDLER.run(env, {}, null as any));
      if (op === "judge/status") return Response.json(await judgeStatus(env));
      if (op === "judge/start" && req.method === "POST") return Response.json({ created: await enqueue(env, "kb_judge", "main", String(Math.floor(Date.now() / 1000)), {}) });
      if (op === "embed/start" && req.method === "POST") return Response.json({ created: await enqueue(env, "kb_embed", "main", String(Math.floor(Date.now() / 1000)), {}) });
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
        if (env.TEST_COPY !== "1") return new Response("forbidden", { status: 403 }); // test copies only: this key sits in several scripts, and may not open anyone's account
        const d = (await req.json().catch(() => null)) as { user?: string; password?: string } | null;
        try { await setPassword(env, String(d?.user), String(d?.password), true); return Response.json({ ok: true }); } catch (e) { return Response.json({ error: String(e) }, { status: 400 }); }
      }
      await ensureChat(env);
      const since = Number(url.searchParams.get("since")) || 0, lim = Math.min(Number(url.searchParams.get("limit")) || 50, 200);
      return Response.json((await env.DB.prepare(`SELECT * FROM chat_runs WHERE at >= ? AND status != 'running' AND ${homeSql("user_id")} ORDER BY id LIMIT ?`).bind(since, lim).all()).results);
    }

    if (url.pathname === FONT_PATH) return fontFile();
    const js = jerseysFile(url.pathname); if (js) return js;
    if (req.method === "GET") { const lg = await logoFile(url.pathname); if (lg) return lg; }
    if (url.pathname === FONT_EXT_PATH) return fontFile(true);
    const af = req.method === "GET" || req.method === "HEAD" ? appFile(url.pathname) ?? (await offlineFile(env, url.pathname)) : null; if (af) return af;
    if (url.pathname.startsWith("/login/face")) { const wait = await tooFast(env, "STRANGERS", await network(req, env.SESSION_SECRET)), r = wait ?? (await faceLogin(req, env, url)); if (r) return r; }
    if (url.pathname === "/login/code") { const wait = await tooFast(env, "STRANGERS", await network(req, env.SESSION_SECRET)), r = wait ?? (await codePage(req, env)); if (r) return r; }
    if (url.pathname === DOOR || url.pathname === FRIENDS) { const wait = await tooFast(env, "STRANGERS", await network(req, env.SESSION_SECRET)), r = wait ?? (await accessDoor(req, env, url)) ?? (await callbackCf(req, env, url)); if (r) return r; }
    if (url.pathname === "/login" && req.method === "POST") {
      const f = await req.formData().catch(() => null); if (!f) return new Response("bad request", { status: 400 }); // a bot posting something that isn't a form
      const uid = String(f.get("user") ?? ""), pw = String(f.get("pw") ?? "");
      const r = await checkLogin(env, req, uid, pw), cookies = r.ok ? await startSession(req, env, "home", uid, { hash: r.hash }) : null, err = r.ok ? "Wrong name or password." : r.reason; // null after a right password = it was changed that very moment
      if (cookies) return new Response(null, { status: 302, headers: [["location", "/"], ...set(cookies)] });
      const [open, ways] = await Promise.all([visitorsOpen(env, url), signInWays(req, env, url)]);
      return open && (await accountsOn(env)) ? signInPage({ pw: true, err, who: uid, ...ways }) : loginPage(err, open, ways.face);
    }
    if (url.pathname === "/logout") { const out = wayOut(req, env); return new Response(null, { status: 302, headers: [["location", out.to], ...set([...(await endSession(req, env)), ...out.cookies, SEEN])] }); } // the way back in is right there, and the welcome is for someone new

    if (url.pathname.startsWith("/s/")) { // the one page that opens without a login: a single shared answer (src/share.ts)
      const pic = url.pathname.endsWith(".png"), r = await sharedRun(env, pic ? url.pathname.slice(0, -4) : url.pathname);
      if (r) { const [open, card] = await Promise.all([visitorsOpen(env, url), cardOf(env, r)]); return pic ? sharedPicture(env, ctx, url, card) : sharedPage(r, open, card, url); }
    }

    const user = await sessionUser(req, env);
    if (!user) { const wait = await tooFast(env, "STRANGERS", await network(req, env.SESSION_SECRET)); if (wait) return (req.headers.get("accept") ?? "").includes("text/html") ? emptyPage("One moment", `<h1>One moment</h1><p class="sub">That was a lot of pages at once. Try again in a minute.</p>`, 429) : wait; }
    if (url.pathname === "/api/phone") return phoneRoute(req, env, user?.id ?? null); // before the visitor rules: a sign-in page can break too
    if (!user && (await visitorsOpen(env, url))) return visitorRoutes(req, env, ctx, url);
    if (!user) return url.pathname.startsWith("/api/") ? new Response("unauthorized", { status: 401 }) : loginPage("", false, await faceButton(req, env, url));

    if (url.pathname === "/api/chat" && req.method === "POST") return askRoute(req, env, ctx, user);
    const answer = await answerRoutes(req, env, url, user, (p) => ctx.waitUntil(p)); if (answer) return answer;
    if (url.pathname === "/api/live/ask") return gameAskRoute(req, env, user);
    if (url.pathname === "/api/taps") return tapRoute(req, env, user.id);
    if (url.pathname === "/api/chat/budget") return Response.json(await chatBudget(env));
    if (url.pathname === "/history") {
      const before = Number(url.searchParams.get("before")) || 4e9, q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
      const rows = await recentQuestions(env, user.id, q, before, 30);
      return historyPage(rows.map((r) => ({ ...r, qid: r.qid })), q, rows.length === 30 ? rows[rows.length - 1].at : null);
    }
    const qm = url.pathname.match(/^\/q\/(\d+)$/);
    if (qm) {
      const runs = await runsOf(env, Number(qm[1]), user.id);
      if (!runs.length) return emptyPage("Not found", `${nav("ask")}<h1>There’s no such question</h1>${goRows(["/history", "Past questions"], ["/ask", "Ask a new one"])}`);
      return questionPage(runs, await chatBudget(env), user.name);
    }
    const account = await accountRoutes(req, env, url, user); if (account) return account;
    if (req.method === "GET" && url.pathname === CALLBACK) return callback(req, env, url); // back from linking their own Google account
    if (req.method === "GET" && url.pathname === "/auth/stand-in" && standIn(env, url)) return standInPage(url);
    if (url.pathname === "/privacy") return privacyPage((await googleMode(env)) === "on");
    if (url.pathname.startsWith("/join/")) return new Response(null, { status: 302, headers: { location: "/" } });
    if (url.pathname === "/api/alerts") return alertRoute(req, env, user.id);
    const m = url.pathname.match(/^\/item\/(\d+)$/);
    if (m) return itemPage(env, Number(m[1]));
    if (url.pathname === "/api/find" && req.method === "GET") return findRoute(env, url);
    if (url.pathname === "/api/search") {
      const q = url.searchParams;
      const params = { query: (q.get("q") ?? "").slice(0, 300), show: q.get("show") ?? undefined, since: q.get("since") ?? undefined, limit: Number(q.get("limit")) || undefined, cursor: q.get("cursor") ?? undefined, as_of: q.get("as_of") ?? undefined };
      return Response.json(q.get("tool") === "segments" ? await searchSegments(env, params) : await searchClaims(env, params));
    }
    const liveOpts = { waitUntil: (p: Promise<unknown>) => ctx.waitUntil(p), budgetOk: () => readsOk(env), peek: url.searchParams.get("story") === "1" };
    const bm = url.pathname.match(/^\/brief(\/off)?(?:\/(\d{4}-\d{2}-\d{2}))?$/);
    if (bm) return briefPage(env, bm[2], new Date(), !!bm[1]);
    if (url.pathname === "/stats") return statsPage(env);
    const sv = url.pathname.match(/^\/stats\/(teams|players|awards)$/); if (sv) return viewPage(env, sv[1]);
    const aw = url.pathname.match(/^\/award\/(\w{3,6})$/); if (aw) return awardPage(env, aw[1]);
    if (url.pathname === "/rankings") return Response.redirect(new URL("/stats/teams", url).href, 302); // where the rankings were until Dec 29 2026
    const pp = url.pathname.match(/^\/player\/(\d{1,12})$/); if (pp) return playerPage(env, pp[1]);
    const sy = url.pathname.match(/^\/player\/(\d{1,12})\/why$/); if (sy) return starPage(env, sy[1]);
    const tp = url.pathname.match(/^\/team\/([a-z]{2,4})$/i); if (tp) return teamPage(env, tp[1]);
    const ts = url.pathname.match(/^\/team\/([a-z]{2,4})\/season$/i); if (ts) return seasonPage(env, ts[1]);
    const ty = url.pathname.match(/^\/team\/([a-z]{2,4})\/why$/i); if (ty) return whyPage(env, ty[1]);
    const pr = url.pathname.match(/^\/pair\/(\d{1,12})-(\d{1,12})$/); if (pr) return pairPage(env, pr[1], pr[2]);
    if (url.pathname === "/stats/with") return withPage(env);
    if (url.pathname === "/stats/chapters") return chaptersPage(env);
    if (url.pathname === "/stats/rim") return rimPage(env);
    if (url.pathname === "/stats/coaches") return coachesPage(env);
    const cp = url.pathname.match(/^\/coach\/(\d{1,12})$/); if (cp) return coachPage(env, cp[1]);
    const wk = url.pathname.match(/^\/idea(?:\/(\d{4}-\d{2}-\d{2}))?$/); if (wk) return ideaPage(env, wk[1]);
    if (url.pathname === "/stats/styles") return stylesPage(env);
    if (url.pathname === "/stats/records") return recordsPage(env);
    if (url.pathname === "/stats/changed") return changedPage(env);
    const bs = url.pathname.match(/^\/stats\/best(?:\/([\w-]{1,20}))?$/); if (bs) return bestPage(env, bs[1]);
    if (url.pathname === "/stats/next") return youngPage(env);
    if (url.pathname === "/with") return Response.redirect(new URL("/stats/with", url).href, 302); // the address he was given before the page had its tile
    if (url.pathname === "/news") return newsPage(env, false);
    if (url.pathname === "/news/hurt") return Response.redirect(new URL("/hurt", url).href, 302); // the short list, until Dec 31 2026
    const np = partOf(url.pathname); if (np) return newsPage(env, false, np);
    const td = url.pathname.match(/^\/trade\/(\d{1,9})$/); if (td) return tradePage(env, td[1], false);
    if (url.pathname === "/hurt") return hurtPage(env, false);
    { const m = /^\/hurt\/missed\/([A-Z]{2,4})$/.exec(url.pathname); if (m) return missedPart(env, m[1]); }
    if (url.pathname === "/search") return searchPage(env);
    if (url.pathname === "/api/live/scores") return scores();
    if (url.pathname === "/games") return gamesPage(env, user.id, liveOpts.peek);
    const gn = url.pathname.match(/^\/games\/(\d{4}-\d{2}-\d{2})$/);
    if (gn) return nightPage(env, gn[1], liveOpts.peek, user.id);
    const gm = url.pathname.match(/^\/game\/(\d{6,12})$/);
    if (gm) return gamePage(env, gm[1], liveOpts);
    const pm = url.pathname.match(/^\/game\/(\d{6,12})\/preview$/); if (pm) return previewPage(env, pm[1], liveOpts);
    const frag = (html: string) => new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-build": build.id } });
    if (url.pathname === "/api/live/board") return frag(await boardFragment(env, user.id, fetch, new Date(), url.searchParams.get("day")));
    if (url.pathname === "/api/live/week") return Response.json(await weekBoards(env, user.id), { headers: { "cache-control": "no-store" } });
    const lg = url.pathname.match(/^\/api\/live\/game\/(\d{6,12})$/);
    if (lg) { ctx.waitUntil(sawGame(env, user.id, lg[1]).catch(caught("alerts: game open"))); return frag(await gameFragment(env, lg[1], liveOpts)); }
    if (url.pathname === "/login") return new Response(null, { status: 302, headers: { location: "/" } });
    if (url.pathname.startsWith("/admin") && user.id === "daston" && (await adminOk(req, env))) {
      if (url.pathname === "/admin") return adminPage(env);
      if (url.pathname === "/admin/parts") return partsPage();
      if (url.pathname === "/admin/visitors" && req.method === "POST") { // the pause button: visitors' questions stop at once, pages stay open
        const f = await req.formData().catch(() => null); if (!f) return new Response("bad request", { status: 400 });
        await setSetting(env, "visitor_asking", f.get("asking") === "paused" ? "paused" : "on");
        return new Response(null, { status: 303, headers: { location: "/admin" } });
      }
    }
    if (url.pathname === "/") { const [home, step] = await Promise.all([gamesPage(env, user.id, liveOpts.peek), stepOf(req, env, url, user.id)]); return withStep(home, step, faceName(req)); }
    if (url.pathname === "/ask") {
      const [budget, modes, start, past] = await Promise.all([chatBudget(env), getSetting(env, "chat_modes"), askFacts(env), recentQuestions(env, user.id, "", 4e9, 12)]);
      return askPage(user, budget, modes === "1", start, past);
    }
    if (req.method !== "GET" || url.pathname.startsWith("/api/")) return new Response("not found", { status: 404 });
    return emptyPage("Not found", `${nav("none")}<h1>There’s no page here</h1>${goRows(["/", "Tonight’s games"], ["/ask", "Ask a question"])}`);
}
async function scheduled(_e: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(whisperStep(env as WhisperEnv).catch(caught("cron whisperStep")));
    ctx.waitUntil(chatSelftestTick(env).catch(caught("cron chatSelftestTick")));
    ctx.waitUntil(closeStuck(env).catch(caught("cron closeStuck")));
    ctx.waitUntil(calibrateTick(env).catch(caught("cron calibrateTick")));
    ctx.waitUntil(tasteTick(env, (q) => oldAnswer(env, q)).catch(caught("cron tasteTick")));
    ctx.waitUntil(briefTick(env).catch(caught("cron briefTick")));
    ctx.waitUntil(offTick(env).catch(caught("cron offTick")));
    ctx.waitUntil(reportTick(env).catch(caught("cron reportTick")));
    ctx.waitUntil(pregameTick(env).catch(caught("cron pregameTick")));
    ctx.waitUntil(nowTick(env).catch(caught("cron nowTick")));
    ctx.waitUntil(titleTick(env).catch(caught("cron titleTick")));
    ctx.waitUntil(awardTick(env).catch(caught("cron awardTick")));
    ctx.waitUntil(teamsTick(env).catch(caught("cron teamsTick")));
    ctx.waitUntil(trialTick(env).catch(caught("cron trialTick")));
    ctx.waitUntil(bestTick(env).catch(caught("cron bestTick")));
    ctx.waitUntil(gameNewsTick(env).catch(caught("cron gameNewsTick")));
    ctx.waitUntil(nightStoriesTick(env).catch(caught("cron nightStoriesTick")));
    ctx.waitUntil(faceTick(env).catch(caught("cron faceTick")));
    ctx.waitUntil(rankTick(env).catch(caught("cron rankTick")));
    ctx.waitUntil(recordsTick(env).catch(caught("cron recordsTick")));
    ctx.waitUntil(peopleTick(env).catch(caught("cron peopleTick")));
    ctx.waitUntil(breaksTick(env, seasonOf(new Date())).catch(caught("cron breaksTick")));
    ctx.waitUntil(normsTick(env, seasonOf(new Date())).catch(caught("cron normsTick")));
    ctx.waitUntil(pairsTick(env).then(() => storiesTick(env)).catch(caught("cron pairsTick")));
    ctx.waitUntil(rimTick(env).catch(caught("cron rimTick")));
    ctx.waitUntil(signTick(env).catch(caught("cron signTick")));
    ctx.waitUntil(coachTick(env).catch(caught("cron coachTick")));
    ctx.waitUntil(ideaTick(env).catch(caught("cron ideaTick")));
    ctx.waitUntil(changedTick(env).catch(caught("cron changedTick")));
    ctx.waitUntil(skillsTick(env).catch(caught("cron skillsTick")));
    ctx.waitUntil(chaptersTick(env).catch(caught("cron chaptersTick")));
    ctx.waitUntil(youngTick(env).catch(caught("cron youngTick")));
    ctx.waitUntil(insightsTick(env).catch(caught("cron insightsTick")));
    ctx.waitUntil(nextTick(env).catch(caught("cron nextTick")));
    ctx.waitUntil(seasonTick(env).catch(caught("cron seasonTick")));
    ctx.waitUntil(weekTick(env).catch(caught("cron weekTick")));
    ctx.waitUntil(sweepGone(env).catch(caught("cron sweepGone")));
    ctx.waitUntil(alertTick(env).catch(caught("cron alertTick")));
    ctx.waitUntil(starsTick(env).catch(caught("cron starsTick")));
    ctx.waitUntil(storyTick(env).catch(caught("cron storyTick")));
    ctx.waitUntil(readyReadTick(env, () => readsOk(env)).catch(caught("cron readyReadTick")));
    ctx.waitUntil(queuedReadTick(env, () => readsOk(env)).catch(caught("cron queuedReadTick")));
    ctx.waitUntil(keepReadsFresh(env, () => readsOk(env)).catch(caught("cron keepReadsFresh")));
    ctx.waitUntil(liveReadTick(env, () => readsOk(env)).catch(caught("cron liveReadTick")));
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
    ctx.waitUntil(fosTick(env).catch((e) => feedFailed(env, "fos", e)).catch(caught("cron fos feedFailed")));
    ctx.waitUntil(basketnewsTick(env).catch((e) => feedFailed(env, "bn", e)).catch(caught("cron bn feedFailed")));
    ctx.waitUntil(bigStoriesTick(env).catch(caught("cron bigStoriesTick")));
    ctx.waitUntil(gameStoriesTick(env).catch(caught("cron gameStoriesTick")));
    ctx.waitUntil(seasonCostTick(env).catch(caught("cron seasonCostTick")));
    ctx.waitUntil(hurtTick(env).catch(caught("cron hurtTick")));
    ctx.waitUntil(newsTick(env).catch(caught("cron newsTick")));
    ctx.waitUntil(offNewsTick(env).catch(caught("cron offNewsTick")));
    ctx.waitUntil(tradeTick(env).catch(caught("cron tradeTick")));
    ctx.waitUntil(coverTick(env).catch(caught("cron coverTick")));
    ctx.waitUntil(askTick(env).catch(caught("cron askTick")));
    ctx.waitUntil(welcomeTick(env).catch(caught("cron welcomeTick")));
    ctx.waitUntil(friendTick(env).catch(caught("cron friendTick")));
    ctx.waitUntil(quotesTick(env, async () => (await savedNews(env)).rows.slice(0, 12).map((r) => r.title)).catch(caught("cron quotesTick")));
    ctx.waitUntil(ytTick(env).catch(caught("cron ytTick")));
    ctx.waitUntil(bskyTick(env).catch((e) => feedFailed(env, "bsky", e)).catch(caught("cron bsky feedFailed")));
    // the watchdog is re-created from the cron every half hour (idempotent slot), so it cannot die with a failed job
    ctx.waitUntil(enqueue(env, "kb_watch", "main", watchSlot()).catch(caught("cron kb_watch enqueue")).then(() => jobTick(env, ALL_HANDLERS)).catch(caught("cron jobTick")));
}
