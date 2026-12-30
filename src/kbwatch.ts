import { awardsLate } from "./awards";
import { pageTimes, slowPages } from "./phone";
import { potRows, pots, potWarnings } from "./spend";
import type { NamesCheck } from "./namelist";
import type { Env } from "./ingest";
import { enqueue, type Handler } from "./jobs";
import { missingEstimates } from "./pregame";
import { syncCheck, type SyncResult } from "./synccheck";
import { runMonitors } from "./kbmonitor";
import { ELIGIBLE_SQL, INTAKE_DDL, notOnboarded } from "./kbintake";

/**
 * Watchdog (Dec 16 2026, after the Dec 13-15 silent stall). Runs every 30 minutes, $0 (D1 reads, a few writes, one optional push).
 * - Detects: intake paused too long, episodes ready for extraction but left waiting, no new episodes, the Mac daily job failing or going quiet,
 *   a self-re-enqueueing job chain that died, dead jobs, a stalled tranche, the kill switch.
 * - Auto-fixes only what is safe: revives dead chains (kb_intake, kb_embed, kb_passages, kb_judge, kb_monitor), retries a stalled
 *   tranche once, resumes intake when a pause reaches its intake_paused_until (never an integrity pause).
 * - Everything else becomes one alert with the exact fix, pushed to ntfy (env NTFY_TOPIC, optional) once a day while it lasts,
 *   plus one "resolved" push. Report rows: kb_report watch:latest, alert:state; Mac heartbeats: hb:<source>.
 * The runbook these fixes come from is in project memory (pipeline-runbook.md).
 */
const now = () => Math.floor(Date.now() / 1000);
const H = 3600;
export const STALE_H = 30;          // no episode ingested / extracted for this long = alert
export const PAUSE_ALERT_H = 24;    // a pause older than this without an expiry = alert
export const MAC_SILENT_H = 26;     // no Mac daily heartbeat for this long = alert
export const FEED_STALE_H = 24;      // a polled text feed failing for this long = alert (they run every 3-6 h)
const FEEDS = [["hoops", "Hoops Rumors"], ["fos", "Front Office Sports"], ["bn", "BasketNews"], ["isc", "In Street Clothes"], ["bsky", "The Bluesky accounts"]] as const;
const CHAINS = ["kb_intake", "kb_embed", "kb_passages", "kb_judge", "kb_monitor"] as const;

export interface Alert { key: string; msg: string; fix: string; critical?: boolean }
type WatchEnv = Env & { NTFY_TOPIC?: string; NTFY_BASE?: string };

const getS = async (env: Env, k: string) => (await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = ?").bind(k).first<{ value: string }>())?.value ?? "";
const putS = (env: Env, k: string, v: string) => env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES (?, ?)").bind(k, v).run();
const getR = async <T>(env: Env, k: string): Promise<T | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(k).first<{ value: string }>(); try { return r ? JSON.parse(r.value) as T : null; } catch { return null; } };
const putR = (env: Env, k: string, v: unknown) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(k, JSON.stringify(v)).run();

/** The only way code should pause intake: always records why, when, and (optionally) when it may resume by itself.
 *  reason starting "integrity" is never auto-resumed. untilSec = 0 means "until someone resumes it" (alerts after 24h). */
export async function pauseIntake(env: Env, reason: string, untilSec = 0) {
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_paused', '1')"),
    env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_paused_reason', ?)").bind(reason.slice(0, 300)),
    env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_paused_at', ?)").bind(String(now())),
    env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_paused_until', ?)").bind(String(untilSec)),
  ]);
}
async function resumeIntake(env: Env) {
  await env.DB.batch(["intake_paused_reason", "intake_paused_at", "intake_paused_until"].map((k) => env.DB.prepare("DELETE FROM jobs_settings WHERE key = ?").bind(k))
    .concat(env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_paused', '0')")));
}

/** Known Mac failure text -> the fix. First match wins; the runbook in memory has the same table. */
export const MAC_FIXES: [RegExp, string][] = [
  [/node|command not found|No such file or directory: '(node|ffmpeg|yt-dlp|python)/i, "A tool is missing from launchd's PATH. ops/preflight.sh exports PATH=/opt/homebrew/bin:/usr/local/bin; check that run_daily.sh is what launchd runs (launchctl print gui/$UID/com.dastonarman.nba-daily)."],
  [/disk|No space left/i, "Mac disk is low. Delete old pilot/*/a.mp3 of episodes that have posted.json (they are re-downloadable), then rerun ops/run_daily.sh."],
  [/network|resolve|timed out|URLError|feed|channel/i, "Network or a feed was down. run_daily.sh already retried 3 times; it will try again at the next scheduled run. If it repeats 2 days, check the feed URL in shows.json."],
  [/worker|401|403|unauthorized|token/i, "The Worker refused the Mac. Check ~/.config/nba-whisper/token matches the INGEST_TOKEN secret."],
  [/POST failed/i, "Posting an episode failed. Rerun ops/run_daily.sh; episodes without posted.json are retried. If the same key fails twice, read its error in pilot/daily.log."],
  [/labeling|NeMo|transcription|v2/i, "A model step failed. Rerun ops/run_daily.sh once; if it fails on the same episode, move that folder to pilot/_quarantine and rerun so the rest post."],
];
export const macFix = (detail: string) => MAC_FIXES.find(([re]) => re.test(detail))?.[1] ?? "Read the tail of ~/ClaudeNBA/pilot/daily.log, fix, then run ~/ClaudeNBA/speaker-fix/pipe/ops/run_daily.sh.";

export interface Heartbeat { source: string; status: "ok" | "failed" | "start" | "retrying"; at: number; detail?: string; stats?: Record<string, unknown>; last_ok?: number; last_failed?: number }

export async function recordHeartbeat(env: Env, b: { source?: unknown; status?: unknown; detail?: unknown; stats?: unknown }): Promise<Heartbeat | string> {
  const source = typeof b.source === "string" && /^[a-z0-9-]{1,40}$/.test(b.source) ? b.source : null;
  const status = typeof b.status === "string" && ["ok", "failed", "start", "retrying"].includes(b.status) ? b.status as Heartbeat["status"] : null;
  if (!source || !status) return "bad request: source ^[a-z0-9-]{1,40}$, status ok|failed|start|retrying";
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL)").run();
  const prev = await getR<Heartbeat>(env, `hb:${source}`);
  const t = now();
  const hb: Heartbeat = { source, status, at: t, detail: typeof b.detail === "string" ? b.detail.slice(-2000) : undefined,
    stats: b.stats && typeof b.stats === "object" ? b.stats as Record<string, unknown> : undefined,
    last_ok: status === "ok" ? t : prev?.last_ok, last_failed: status === "failed" ? t : prev?.last_failed };
  await putR(env, `hb:${source}`, hb);
  if (status === "failed") await enqueue(env, "kb_watch", "main", `hb-${t}`, {}, { run_after: t }); // alert within a minute, not at the next half hour
  return hb;
}

/** `up` runs after each daily job and `down` every Sunday, so 3 or 8.5 days without a good one means it was missed. A copy that never reported is not running yet. */
export function macCopyAlerts(job: "up" | "down", hb: Heartbeat | null, t: number): Alert[] {
  if (!hb) return [];
  const what = job === "down" ? "The weekly copy of the backup to the Mac" : "The copy of the Mac's transcripts to storage", fix = "On the Mac, run guard/mac/copies.py again and read its last line (guard/README.md, Copies outside Cloudflare).";
  if (hb.status === "failed") return [{ key: `mac_copy_failed:${job}`, msg: `${what} failed: ${(hb.detail ?? "").trim().split("\n").pop() || "no detail"}`.slice(0, 300), fix }];
  const days = (t - (hb.last_ok ?? hb.at)) / (24 * H);
  return days > (job === "down" ? 8.5 : 3) ? [{ key: `mac_copy_silent:${job}`, msg: `${what} has not run for ${Math.floor(days)} days.`, fix }] : [];
}

export const LEARN_SILENT_H = 50;   // the learning loop runs every day; two missed runs = alert
/** The learning loop (a scheduled Claude thread) writes hb:learn after each good run. No row yet = it isn't switched on. */
export function learnAlerts(hb: Heartbeat | null, t: number): Alert[] {
  if (!hb) return [];
  const fix = "Open Scheduled tasks in the NBA project and read the last run of the learning loop. How a run works: learning-loop in project memory.";
  if (hb.status === "failed") return [{ key: "learn_failed", msg: `The learning loop's last run failed: ${(hb.detail ?? "").trim().split("\n").pop() || "no detail"}`.slice(0, 300), fix }];
  const h = Math.floor((t - (hb.last_ok ?? hb.at)) / H);
  return h > LEARN_SILENT_H ? [{ key: "learn_silent", msg: `The learning loop has not had a good run for ${h}h`, fix }] : [];
}

export async function runWatch(env: WatchEnv, t = now()): Promise<{ at: string; alerts: Alert[]; fixed: string[]; checks: Record<string, unknown> }> {
  const alerts: Alert[] = [], fixed: string[] = [], checks: Record<string, unknown> = {};
  const one = async <T = any>(sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).first<T>()) as T;
  for (const d of [...INTAKE_DDL, "CREATE TABLE IF NOT EXISTS kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL)"]) await env.DB.prepare(d).run();
  let first = Number(await getS(env, "watch_first_run")); if (!first) { first = t; await putS(env, "watch_first_run", String(t)); }

  // 1. intake pause: must carry a reason; auto-resume at its expiry; alert when open too long
  if ((await getS(env, "intake_paused")) === "1") {
    let at = Number(await getS(env, "intake_paused_at")), reason = await getS(env, "intake_paused_reason");
    const until = Number(await getS(env, "intake_paused_until")) || 0;
    if (!at) { at = t; reason = "no reason recorded (set by hand or by old code)"; await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_paused_at', ?)").bind(String(t)),
      env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_paused_reason', ?)").bind(reason)]); }
    const integrity = /^integrity/i.test(reason);
    checks.intake_pause = { reason, hours: Math.round((t - at) / H), until: until || null };
    if (until && t >= until && !integrity) { await resumeIntake(env); fixed.push(`intake resumed: pause "${reason}" reached its expiry`); }
    else if (integrity) alerts.push({ key: "intake_integrity", critical: true, msg: `Intake halted by the monitors: ${reason}`, fix: "Read kb_report mon:latest checks.write; delete or re-extract the flagged episodes; then call pauseIntake's inverse: set jobs_settings intake_paused=0 and delete intake_paused_reason/at/until." });
    else if (!until && t - at > PAUSE_ALERT_H * H) alerts.push({ key: "intake_paused", msg: `Intake paused for ${Math.round((t - at) / H)}h: ${reason}`, fix: "If that reason is resolved, set jobs_settings intake_paused=0 (and delete intake_paused_reason/at/until). Next time, pause with an expiry (intake_paused_until)." });
  }

  // 2. extraction freshness: episodes intake would take, still waiting
  const elig = (await env.DB.prepare(ELIGIBLE_SQL).bind(JSON.stringify(await notOnboarded(env))).all<{ item_id: number }>()).results;
  // counted from the first check that found the episode ready: an old episode can become ready today (show unhidden, text replaced), and ingested_at would call that a two-week wait
  const seen = (await getR<Record<string, number>>(env, "watch:waiting")) ?? {}, ready = Object.fromEntries(elig.map((r) => [r.item_id, seen[r.item_id] ?? t]));
  await putR(env, "watch:waiting", ready);
  const waitH = elig.length ? Math.round((t - Math.min(...Object.values(ready))) / H) : 0;
  const lastDone = (await one<any>("SELECT MAX(done_at) m FROM kb_done_items WHERE tranche > 0"))?.m ?? 0;
  checks.extraction = { waiting: elig.length, oldest_wait_h: waitH, hours_since_tranche_done: lastDone ? Math.round((t - lastDone) / H) : null };
  // episodes with a transcript that intake will never take as they stand (a voice without a confirmed name, or too few turns): no alarm, but the report must not read as "nothing waiting"
  const held = (await env.DB.prepare("SELECT i.id FROM items i JOIN sources s ON s.id = i.source_id WHERE i.ep_status = 'live' AND i.id NOT IN (SELECT item_id FROM kb_done_items) AND s.name NOT IN (SELECT value FROM json_each(?)) AND EXISTS (SELECT 1 FROM segments g WHERE g.item_id = i.id) ORDER BY i.id")
    .bind(JSON.stringify(await notOnboarded(env))).all<{ id: number }>()).results.map((r) => r.id).filter((id) => !(id in ready));
  Object.assign(checks.extraction as object, { held_back: held.length, held_back_ids: held.slice(0, 40) });
  // a tranche that is running and was started recently is the fix in progress (e.g. a newly onboarded show's backlog), not a stall
  const advBusy = (await one<any>("SELECT COUNT(*) n FROM jobs WHERE kind = 'kb_advance' AND status IN ('pending','running')"))?.n ?? 0;
  const lastStart = Number(await getS(env, "intake_last_start")) || 0;
  (checks.extraction as Record<string, unknown>).tranche_running = !!advBusy;
  if (elig.length && waitH > STALE_H && !(advBusy && t - lastStart < 6 * H)) alerts.push({ key: "extract_stale", msg: `${elig.length} episodes waiting for extraction, oldest ${waitH}h`, fix: "Check intake: jobs kind kb_intake last result (paused? cap? stalled?). Paused -> see the pause alert; cap -> wait or raise caps by card; stalled -> the watchdog retries once, then see tranche alert." });

  // 3. ingest freshness (newest live episode)
  const ing = await one<any>("SELECT ROUND((julianday('now') - julianday(MAX(ingested_at))) * 24) h FROM items WHERE ep_status = 'live'");
  checks.hours_since_ingest = ing?.h ?? null;
  if (ing?.h != null && ing.h > STALE_H) alerts.push({ key: "ingest_stale", msg: `No new episode ingested for ${ing.h}h`, fix: "Look at the Mac heartbeat (kb_report hb:mac-daily). If ok, feeds may simply be quiet; if failed or silent, see that alert." });

  // 3b. text feeds the Worker polls itself: other sources keep "newest episode" fresh, so each feed needs its own check
  const feeds: Record<string, number | null> = {};
  for (const [k, name] of FEEDS) {
    const ok = await getR<{ at: number }>(env, `${k}:last`), bad = await getR<{ at: number; error: string }>(env, `${k}:error`);
    feeds[k] = ok ? Math.round((t - ok.at) / H) : null;
    if (bad && t - Math.max(ok?.at ?? 0, first) > FEED_STALE_H * H && bad.at > (ok?.at ?? 0)) alerts.push({ key: `feed_down:${k}`, msg: `${name} has not loaded for ${Math.round((t - Math.max(ok?.at ?? 0, first)) / H)}h: ${bad.error}`.slice(0, 300), fix: `Open the feed address in ${k === "hoops" ? "src/kbhoops.ts" : k === "fos" ? "src/kbfos.ts" : "src/kbbsky.ts"}. If it moved or blocks us, fix the address; if it is only down, it retries every 15 minutes.` });
  }
  checks.feed_hours = feeds;

  // 4. Mac daily heartbeat
  const hb = await getR<Heartbeat>(env, "hb:mac-daily");
  checks.mac = hb ? { status: hb.status, hours: Math.round((t - hb.at) / H), last_ok_h: hb.last_ok ? Math.round((t - hb.last_ok) / H) : null } : "no heartbeat yet";
  const lastBeat = Math.max(first, hb?.at ?? 0);
  if (hb?.status === "failed") alerts.push({ key: "mac_failed", critical: true, msg: `Mac daily run failed: ${(hb.detail ?? "").split("\n").filter(Boolean).slice(-1)[0] ?? "no detail"}`.slice(0, 300), fix: macFix(hb.detail ?? "") });
  else if (t - lastBeat > MAC_SILENT_H * H) alerts.push({ key: "mac_silent", msg: `No heartbeat from the Mac daily job for ${Math.round((t - lastBeat) / H)}h`, fix: "The Mac may be asleep, logged out, or launchd may not be running ops/run_daily.sh. Ask the Mac thread to check (do not assume it is off): launchctl print gui/$UID/com.dastonarman.nba-daily, then run ops/run_daily.sh." });

  // 4b. the Mac's own copies (guard/mac/copies.py)
  for (const job of ["up", "down"] as const) alerts.push(...macCopyAlerts(job, await getR<Heartbeat>(env, `hb:mac-copy-${job}`), t));

  // 4c. the learning loop: it runs in Claude, so only something outside Claude can notice it stopped
  alerts.push(...learnAlerts(await getR<Heartbeat>(env, "hb:learn"), t));

  // 5. job chains that re-enqueue themselves: a dead last link stops them forever. Revive (safe: each handler is idempotent per tick).
  const revives = (await getR<Record<string, number[]>>(env, "watch:revives")) ?? {};
  for (const k of CHAINS) {
    const live = await one<any>("SELECT COUNT(*) n FROM jobs WHERE kind = ? AND status IN ('pending','running')", k);
    if (live.n) continue;
    const ever = await one<any>("SELECT COUNT(*) n FROM jobs WHERE kind = ?", k);
    if (!ever.n) continue; // never started on purpose
    const recent = (revives[k] ?? []).filter((x) => t - x < 86400);
    if (recent.length >= 3) { alerts.push({ key: `chain_flapping:${k}`, msg: `${k} chain died ${recent.length} times in 24h`, fix: `Read the error of the last dead ${k} job (SELECT error FROM jobs WHERE kind='${k}' AND status='dead' ORDER BY updated_at DESC LIMIT 1) and fix the handler.` }); continue; }
    await enqueue(env, k, "main", `revive-${t}`, {}, { run_after: k === "kb_monitor" ? nextMonitor(t) : t });
    revives[k] = [...recent, t]; fixed.push(`revived the ${k} chain`);
  }
  await putR(env, "watch:revives", revives);

  // 6. stalled tranche: retry the kb_advance chain once, then alert
  const open = Number(await getS(env, "intake_open")) || 0;
  if (open > 0) {
    const busy = await one<any>("SELECT COUNT(*) n FROM jobs WHERE kind = 'kb_advance' AND status IN ('pending','running')");
    const last = await one<any>("SELECT id, status, payload, error, result, updated_at FROM jobs WHERE kind = 'kb_advance' ORDER BY rowid DESC LIMIT 1");
    // "done" without "all stages complete" and no next link also means the chain broke
    const broke = last?.status === "done" && t - last.updated_at > 1800 && !/all stages complete/.test(last.result ?? "");
    if (!busy.n && (last?.status === "dead" || broke)) {
      const tried = await getR<number>(env, `watch:adv_retry:${open}`);
      if (!tried) { let n = 0; try { n = Number(JSON.parse(last.payload).n) || 0; } catch { /* keep 0 */ }
        await enqueue(env, "kb_advance", "test1", `${String(n).padStart(4, "0")}-r${t}`, { n }, { run_after: t }); await putR(env, `watch:adv_retry:${open}`, t);
        fixed.push(`retried stalled tranche ${open} (${last.status} job ${last.id})`); }
      else alerts.push({ key: `tranche_stalled:${open}`, msg: `Tranche ${open} stalled again after one automatic retry: ${(last.error ?? last.result ?? "").slice(0, 160)}`, fix: "Read the kb_advance error. If it is a model/API outage, wait and re-enqueue kb_advance with the same n; if it is a data problem, mark the bad episode done with tranche -1 and set intake_open=0." });
    }
  }

  // 7. dead jobs in the last 24h (other than ones the steps above handle)
  const dead = (await env.DB.prepare("SELECT kind, COUNT(*) n, MAX(substr(error, 1, 120)) e FROM jobs WHERE status = 'dead' AND updated_at > ? AND kind NOT IN ('selftest', 'kb_advance') GROUP BY kind").bind(t - 86400).all<any>()).results;
  checks.dead_24h = dead;
  if (dead.length) alerts.push({ key: "dead_jobs", msg: `Dead jobs in 24h: ${dead.map((d: any) => `${d.kind} x${d.n} (${d.e})`).join("; ")}`.slice(0, 400), fix: "Chains are revived automatically; read each error and fix the handler if it repeats." });

  // 8. kill switch, daily monitors' own alerts
  if ((await getS(env, "kill")) === "1") alerts.push({ key: "kill_on", msg: "The spend kill switch is on: no paid job runs", fix: "If it was not on purpose: POST /api/jobs/control {\"kill\":false}." });
  // an open one is looked at again each time: on Dec 29 2026 four quotes fixed at 9 AM were still reported as broken at 6:30 PM, against a spending cap raised since
  let mon = await getR<{ at: string; alerts: string[] }>(env, "mon:latest");
  if (mon?.alerts.length) try { await runMonitors(env, true); mon = await getR(env, "mon:latest"); } catch (e) { console.warn("daily monitor not checked again", String(e).slice(0, 200)); }
  if (mon && t - Date.parse(mon.at) / 1000 < 26 * H) for (const a of mon.alerts) alerts.push({ key: "mon:" + a.replace(/[0-9.]+/g, "#").slice(0, 80), msg: "Daily monitor: " + a, fix: "See kb_report mon:latest checks." });

  // 9. do features that show the same fact agree? once a day after the overnight stats refresh, then every run until it is clean
  if (env.STATS_DB) {
    let sync = await getR<SyncResult & { error?: string }>(env, "sync:latest");
    const due = new Date(t * 1000).toISOString().slice(0, 10) !== sync?.at.slice(0, 10) && new Date(t * 1000).getUTCHours() >= 12;
    if (due || sync?.problems.length || sync?.error) { sync = await syncCheck(env, new Date(t * 1000)).catch((e) => ({ at: new Date(t * 1000).toISOString(), games: 0, teams: [], problems: [], error: String((e as Error).message).slice(0, 200) })); await putR(env, "sync:latest", sync); }
    checks.sync = sync ? { at: sync.at, games: sync.games, problems: sync.problems.length } : "not run yet";
    if (sync?.error) alerts.push({ key: "sync_check_failed", msg: `The check that features agree could not run: ${sync.error}`, fix: "Read src/synccheck.ts and kb_report sync:latest." });
    else if (sync?.problems.length) alerts.push({ key: "features_disagree", msg: `Features disagree in ${sync.problems.length} place${sync.problems.length > 1 ? "s" : ""}: ${sync.problems.slice(0, 3).join("; ")}`.slice(0, 400), fix: "kb_report sync:latest lists them all. CLAUDE.md names the one home for each fact." });
  }

  // 10. are names still going to the right people? (src/namelist.ts, daily)
  const names = await getR<NamesCheck>(env, "names:check");
  if (names) { checks.names = { at: names.at, wrong_share: names.wrong_share }; if (names.problems.length) alerts.push({ key: "names_wrong", msg: `Names: ${names.problems.slice(0, 3).join("; ")}`.slice(0, 400), fix: "kb_report names:check. Add the missing person or spelling in src/nameseed.ts, with proof." }); }

  // 11. an estimate not saved before tip is gone for good (src/pregame.ts)
  const noEst = await missingEstimates(env, new Date(t * 1000)); checks.pregame_missing = noEst.length;
  if (noEst.length) alerts.push({ key: "pregame_missing", msg: `No expected margin was saved before tip for ${noEst.length} game${noEst.length > 1 ? "s" : ""}: ${noEst.slice(0, 4).join("; ")}`.slice(0, 400), fix: "Cloudflare logs: 'pregame estimate not saved'. Past ones can't be made; fix it before tonight (src/pregame.ts)." });

  // 12. the one spending stop (src/spend.ts): a budget nearly or fully used
  const money = await pots(env, new Date(t * 1000));
  checks.spend = Object.fromEntries(potRows(money).map((p) => [p.pot, { today: p.today, month: p.spent, refused: p.refused }]));
  for (const w of potWarnings(money)) alerts.push({ key: `spend_${w.pot}`, msg: `Spending stop: ${w.msg}`, fix: "SELECT model, usd, calls, refused FROM spend_days for today shows what used it. If that is expected, it clears tomorrow (or next month); raising a limit in src/spend.ts needs Daston's OK." });

  // 13. pages that open slowly on his and her phones (src/phone.ts). Script errors there go straight to the guard
  const times = await pageTimes(env, t); checks.page_times = times; alerts.push(...slowPages(times));

  // 14. the award odds come from his Mac once a day (src/awards.ts); a day that isn't read can't be read later
  const late = await awardsLate(env, new Date(t * 1000)); checks.award_odds_days = late;
  if (late !== null && late >= 2) alerts.push({ key: "award_odds_late", msg: `No award odds from the Mac for ${late} days, and missed days can't be filled in later`, fix: "On the Mac: python3 -I ~/ClaudeNBA/speaker-fix/pipe/ops/award_odds.py prints why. If ESPN now refuses the Mac, tell Daston; don't work around it." });

  alerts.push(...(await doorAlerts(env, t)));

  const at = new Date(t * 1000).toISOString();
  const rep = { at, alerts, fixed, checks };
  await putR(env, "watch:latest", rep);
  await notify(env, alerts, fixed, t);
  return rep;
}

const GUESSES = 20; // wrong passwords in an hour. The two of them together mistype a few; each network is stopped after 8
/** Someone at the door: password guessing, a new Face ID key, a Google account newly linked, a one-time code used, and an app newly connected to the library (once per connection, so it is noticed when it wasn't them). */
async function doorAlerts(env: Env, t: number): Promise<Alert[]> {
  const out: Alert[] = [], none = (e: unknown) => { if (/no such table/.test(String(e))) return { results: [] }; throw e; };
  const g = (await env.DB.prepare("SELECT COUNT(*) n, COUNT(DISTINCT net) nets FROM auth_tries WHERE ok = 0 AND at > ?").bind(t - H).all<{ n: number; nets: number }>().catch(none)).results[0];
  if (g && g.n >= GUESSES) out.push({ key: "guessing", critical: true, msg: "Someone is guessing passwords on the site: many wrong ones in the last hour. Nobody has got in that way, and each network is stopped after 8 tries.", fix: "SELECT who, net, COUNT(*) FROM auth_tries WHERE ok = 0 GROUP BY who, net shows how many networks. If it goes on from many of them, add a Cloudflare rule that challenges POST /login." });
  const joined = (who: string) => `An app was just connected to the NBA library with ${who === "deanna" ? "Deanna" : "Daston"}'s sign-in. If that was one of you, all is well. If not, open Account and sign out everywhere now: it cuts off every app too.`;
  const c = (await env.DB.prepare("SELECT o.code_hash, p.who, c.client_name FROM oauth_codes o JOIN oauth_people p ON p.family = o.code_hash LEFT JOIN oauth_clients c ON c.client_id = o.client_id WHERE o.used = 1 AND o.expires_at > ?").bind(t - H).all<{ code_hash: string; who: string; client_name: string | null }>().catch(none)).results;
  for (const x of c) out.push({ key: `connected:${x.code_hash.slice(0, 12)}`, msg: joined(x.who), fix: "To cut it off: UPDATE oauth_tokens SET revoked = 1 WHERE family starts with the code in this alert's key." });
  const c2 = (await env.DB.prepare("SELECT ref, who FROM apps WHERE began > ?").bind(t - H).all<{ ref: string; who: string }>().catch(none)).results; // the same, connected by Cloudflare's library (src/connect.ts)
  for (const x of c2) out.push({ key: `connected:${x.ref.slice(0, 12)}`, msg: joined(x.who), fix: "To cut it off: UPDATE apps SET ended = 1 WHERE ref starts with the code in this alert's key." });
  const k = (await env.DB.prepare("SELECT ref, who, device FROM passkeys WHERE made_at > ?").bind(t - H).all<{ ref: string; who: string; device: string | null }>().catch(none)).results;
  for (const x of k) out.push({ key: `face:${x.ref}`, msg: `Face ID sign-in was just set up on ${x.device ? `an ${x.device}`.replace("an Mac", "a Mac").replace("an Windows", "a Windows computer") : "a new device"} for ${x.who === "deanna" ? "Deanna" : "Daston"}. If that was one of you, all is well. If not, open Account and sign out everywhere now: it removes every key and signs everyone out of that account.`, fix: "By hand: DELETE FROM passkeys WHERE who = '...'; DELETE FROM sessions WHERE who = '...'." });
  const named = (who: string) => (who === "deanna" ? "Deanna" : "Daston");
  const g2 = (await env.DB.prepare("SELECT who, made_at FROM home_links WHERE made_at > ?").bind(t - H).all<{ who: string; made_at: number }>().catch(none)).results;
  for (const x of g2) out.push({ key: `google:${x.who}:${x.made_at}`, msg: `A Google account was just linked to ${named(x.who)}'s sign-in: it can now open that account. If that was one of you, all is well. If not, link your own again on the Account page, then sign out everywhere.`, fix: "By hand: DELETE FROM home_links WHERE who = that person, then their rows in sessions and passkeys (docs/security.md, If something goes wrong)." });
  const o = (await env.DB.prepare("SELECT id, who FROM home_codes WHERE used = 1 AND used_at > ?").bind(t - H).all<{ id: string; who: string }>().catch(none)).results;
  for (const x of o) out.push({ key: `code:${x.id.slice(0, 12)}`, critical: true, msg: `Someone just signed in as ${named(x.who)} with a one-time code. Those are made by hand and only when everything else is lost. If you didn't make one, someone can write to the database: change the Cloudflare password now.`, fix: "docs/security.md, If something goes wrong." });
  return out;
}

/** Push new alerts, alerts still open after 24h, auto-fixes, and resolutions. One push per run at most. */
async function notify(env: WatchEnv, alerts: Alert[], fixed: string[], t: number) {
  const st = (await getR<Record<string, { first: number; sent: number; msg: string }>>(env, "alert:state")) ?? {};
  const lines: string[] = []; let critical = false;
  const next: typeof st = {};
  for (const a of alerts) {
    const s = st[a.key];
    if (!s || t - s.sent >= 86400) { lines.push(`⚠️ ${a.msg}\nFix: ${a.fix}`); critical ||= !!a.critical; next[a.key] = { first: s?.first ?? t, sent: t, msg: a.msg }; }
    else next[a.key] = s;
  }
  for (const [k, s] of Object.entries(st)) if (!next[k]) lines.push(`✅ resolved: ${s.msg}`);
  for (const f of fixed) lines.push(`🔧 auto-fixed: ${f}`);
  await putR(env, "alert:state", next);
  if (!lines.length || !env.NTFY_TOPIC) return;
  try {
    await fetch(`${env.NTFY_BASE ?? "https://ntfy.sh"}/${env.NTFY_TOPIC}`, { method: "POST", body: lines.join("\n\n").slice(0, 3900),
      headers: { Title: alerts.length ? `NBA pipeline: ${alerts.length} issue${alerts.length > 1 ? "s" : ""}` : "NBA pipeline: fixed itself", Priority: critical ? "high" : "default", Tags: alerts.length ? "warning" : "white_check_mark" } });
  } catch { /* the report row still has everything; next run retries resolutions only if still pending */ }
}

const nextMonitor = (t: number) => { const d = new Date(t * 1000); d.setUTCHours(13, 0, 0, 0); let n = Math.floor(d.getTime() / 1000); if (n <= t + 600) n += 86400; return n; };

/** Enqueued from the cron every minute with a half-hour slot, so the watchdog itself can never die. */
export const watchSlot = (t = now()) => String(Math.floor(t / 1800));
export const WATCH_HANDLER: Handler = {
  estimate: () => 0,
  async run(env) {
    const r = await runWatch(env as WatchEnv).catch(async (e) => { // a check that throws must not leave the last healthy report standing
      await putR(env, "watch:latest", { at: new Date().toISOString(), alerts: [{ key: "watch_broken", critical: true, msg: `The watchdog itself failed: ${String(e).slice(0, 200)}`, fix: "Read this error, fix runWatch in src/kbwatch.ts. Nothing else is being checked until then." }], fixed: [], checks: {} });
      throw e;
    });
    return { result: { alerts: r.alerts.map((a) => a.key), fixed: r.fixed }, usd: 0 }; },
};
