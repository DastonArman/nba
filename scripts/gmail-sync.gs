/**
 * Gmail -> NBA library sync (Google Apps Script, runs inside your Google account).
 * Read-only use: it only searches and reads mail. It never sends, labels or deletes.
 *
 * Setup: run backfill() once (last 60 days), then run install() once (hourly sync).
 */
const WORKER_URL = "__WORKER_URL__";
const INGEST_TOKEN = "__INGEST_TOKEN__";
// Gmail search terms for senders. Must also match a row in the Worker's `sources` table.
const SENDERS = ["zachlowe@substack.com", "truehoop@substack.com", "duncdonprime"];

function sync() { run_("newer_than:3d"); }
function backfill() { run_("newer_than:60d"); }

function install() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("sync").timeBased().everyHours(1).create();
}

function run_(range) {
  const q = "(" + SENDERS.map(function (s) { return "from:" + s; }).join(" OR ") + ") " + range;
  const batch = [];
  let sent = 0, added = 0, dup = 0, skipped = 0;
  const flush = function () {
    if (!batch.length) return;
    const res = UrlFetchApp.fetch(WORKER_URL + "/api/ingest", {
      method: "post", contentType: "application/json",
      headers: { Authorization: "Bearer " + INGEST_TOKEN },
      payload: JSON.stringify({ messages: batch }), muteHttpExceptions: true,
    });
    if (res.getResponseCode() !== 200) throw new Error("Worker said " + res.getResponseCode() + ": " + res.getContentText());
    const r = JSON.parse(res.getContentText());
    added += r.added; dup += r.duplicate; skipped += r.skipped; sent += batch.length;
    batch.length = 0;
  };
  for (let start = 0; ; start += 50) {
    const threads = GmailApp.search(q, start, 50);
    if (!threads.length) break;
    threads.forEach(function (t) {
      t.getMessages().forEach(function (m) {
        batch.push({ id: m.getId(), from: m.getFrom(), subject: m.getSubject(), date: m.getDate().toISOString(), body: m.getPlainBody() });
        if (batch.length >= 10) flush();
      });
    });
  }
  flush();
  console.log("sent " + sent + ", new " + added + ", already had " + dup + ", skipped " + skipped);
}
