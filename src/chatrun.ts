// One Durable Object per chat question. It runs the question (runChat, unchanged) in its alarm, so the work does not depend on the
// phone's connection, and keeps a snapshot of the answer so any device can attach, drop, and attach again.
// Events are the same ones runChat already sends: start, status, text, fix, src, chart, nuggets (only while chat_modes = 1), done, error.
import { DurableObject } from "cloudflare:workers";
import { kindOf, runChat, type AskIn } from "./chat";
import type { Env } from "./ingest";
import { caught } from "./log";
import { ownerOf } from "./house";
import { steadyDb } from "./steady";

type Ev = Record<string, any>;
interface Snap {
  rid: string; status: "running" | "done" | "error"; text: string; step: string; srcs: Record<number, Ev>; chart: string; run: Ev | null; nuggets?: string[]; /** Who stands on top and the faces in its list (src/answertop.ts), drawn. */ cover?: unknown; faces?: Record<string, string>; voices?: Record<string, string>; /** The players named in it (src/nametap.ts). */ names?: Record<string, string>;
  /** Which of the four steps it is on, what the question is about, and whether it takes longer than it was asked to (a ranking): src/chatui.ts draws them. */ n?: number; about?: string; long?: boolean; say?: string;
  t0: number; beat: number; attempted: boolean; final: Ev | null; user: { id: string; name: string; team: string }; ask: AskIn;
}
const PING_MS = 10_000, STALE_MS = 30_000, FLUSH_MS = 400, KEEP_MS = 24 * 3600_000;
const INTERRUPTED = "This answer was interrupted. Tap Retry.";

export class ChatRun extends DurableObject<Env> {
  private snap: Snap | null = null;
  private loaded = false;
  private running = false; // true only while this very instance is executing the run
  private readers = new Set<WritableStreamDefaultWriter<Uint8Array>>();
  private enc = new TextEncoder();
  private lastFlush = 0;
  private watching = false;

  private async load(): Promise<Snap | null> {
    if (!this.loaded) { this.snap = (await this.ctx.storage.get<Snap>("snap")) ?? null; this.loaded = true; }
    return this.snap;
  }
  private save() { this.lastFlush = Date.now(); this.ctx.storage.put("snap", this.snap).catch(caught("chat run save")); }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/start" && req.method === "POST") {
      const b = (await req.json()) as { rid: string; user: Snap["user"]; ask: AskIn };
      const cur = await this.load();
      if (cur) return Response.json({ ok: true, existing: true }); // same request id again (double tap, retry): never a second run
      this.snap = { rid: b.rid, status: "running", text: "", step: "Starting", srcs: {}, chart: "", run: null, t0: Date.now(), beat: Date.now(), attempted: false, final: null, user: b.user, ask: b.ask };
      this.save();
      await this.ctx.storage.setAlarm(Date.now());
      return Response.json({ ok: true, existing: false });
    }
    if (url.pathname === "/events") return this.events(url.searchParams.get("owner"), url.searchParams.has("state"));
    return new Response("not found", { status: 404 });
  }

  /** `state`: only how it is going, for the bar on other pages (src/askwait.ts). */
  private async events(owner: string | null, state = false): Promise<Response> {
    const s = await this.load();
    if (!s || ownerOf(s.user.id) !== owner) return new Response("unknown run", { status: 404 });
    // a run whose executor died (restart, kill) must say so quickly instead of showing "writing" forever
    if (s.status === "running" && !this.running && Date.now() - s.beat > STALE_MS) await this.finish({ t: "error", code: "interrupted", d: INTERRUPTED });
    if (state) return Response.json({ status: this.snap!.status, id: this.snap!.run?.id, qid: this.snap!.final?.qid ?? this.snap!.run?.qid }, { headers: { "cache-control": "no-store" } });
    this.watch();
    const { readable, writable } = new TransformStream<Uint8Array>(), w = writable.getWriter();
    w.write(this.enc.encode(`data: ${JSON.stringify({ t: "snap", ...this.view() })}\n\n`)).catch(() => undefined);
    if (this.snap!.final) { w.close().catch(() => undefined); } else this.readers.add(w);
    return new Response(readable, { headers: { "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no" } });
  }

  /** While someone is attached to a run that this instance is not executing (it restarted), end it as interrupted once it has been silent too long. */
  private watch() {
    const s = this.snap!;
    if (this.watching || s.status !== "running" || this.running) return;
    this.watching = true;
    const t = setInterval(() => {
      const cur = this.snap;
      if (!cur || cur.final || this.running || this.readers.size === 0) { clearInterval(t); this.watching = false; return; }
      if (Date.now() - cur.beat > STALE_MS) { clearInterval(t); this.watching = false; this.finish({ t: "error", code: "interrupted", d: INTERRUPTED }).catch(caught("chat run finish")); }
    }, 5000);
  }

  private view() { const s = this.snap!; return { rid: s.rid, status: s.status, text: s.text, step: s.step, srcs: Object.values(s.srcs), chart: s.chart, cover: s.cover, faces: s.faces, names: s.names, voices: s.voices, nuggets: s.nuggets ?? [], run: s.run, quick: s.ask.mode === "quick", mode: kindOf(s.ask), n: s.n, about: s.about, long: s.long, say: s.say, t0: s.t0, now: Date.now(), final: s.final }; }

  private broadcast(line: string) {
    const bytes = this.enc.encode(line);
    for (const w of this.readers) w.write(bytes).catch(() => this.readers.delete(w));
  }

  /** Apply one runChat event to the snapshot and push it to whoever is attached. */
  private apply(ev: Ev) {
    const s = this.snap!;
    if (s.final) return;
    if (ev.t === "start") { s.run = ev; this.env.DB.prepare("UPDATE chat_runs SET rid = ? WHERE id = ?").bind(s.rid, Number(ev.id)).run().catch(caught("chat run link")); }
    else if (ev.t === "status") { s.step = String(ev.d); if (ev.n !== undefined) s.n = Number(ev.n); if (ev.about) s.about = String(ev.about); if (ev.long) s.long = true; s.say = ev.say ? String(ev.say) : undefined; }
    else if (ev.t === "src") s.srcs[ev.s.n] = ev.s;
    else if (ev.t === "text") s.text += String(ev.d);
    else if (ev.t === "fix") s.text = String(ev.d);
    else if (ev.t === "chart") s.chart = String(ev.d);
    else if (ev.t === "cover") s.cover = ev.d;
    else if (ev.t === "face") (s.faces ??= {})[String(ev.n)] = String(ev.d);
    else if (ev.t === "names") s.names = ev.d as Record<string, string>;
    else if (ev.t === "voices") s.voices = ev.d as Record<string, string>;
    else if (ev.t === "nuggets") s.nuggets = (ev.d as string[]).slice(0, 8);
    s.beat = Date.now();
    if (ev.t === "done" || ev.t === "error") { s.final = ev; s.status = ev.t; }
    this.broadcast(`data: ${JSON.stringify(ev)}\n\n`);
    if (s.final || Date.now() - this.lastFlush > FLUSH_MS) this.save(); // text arrives in tiny pieces: save a few times a second, not on every piece
    if (s.final) this.closeReaders();
  }

  private async finish(ev: Ev) {
    const s = this.snap!;
    if (s.final) return;
    if (ev.code === "interrupted") console.error("chat run interrupted: it stopped midway");
    this.apply(ev);
    await this.close("Interrupted: the run stopped midway.");
    await this.ctx.storage.setAlarm(Date.now() + KEEP_MS); // cleanup later; history lives in D1
  }

  /** The phone was told it failed, so the saved row must say so too. A row that is already finished is left alone. */
  private async close(why: string) { await steadyDb(this.env.DB).prepare("UPDATE chat_runs SET status='error', error=? WHERE rid = ? AND status='running'").bind(why.slice(0, 300), this.snap!.rid).run().catch(caught("chat run failed, not saved")); }

  private closeReaders() { for (const w of this.readers) w.close().catch(() => undefined); this.readers.clear(); }

  async alarm(): Promise<void> {
    const s = await this.load();
    if (!s) return;
    if (s.final) { await this.ctx.storage.deleteAll(); this.snap = null; return; } // cleanup alarm
    if (s.attempted) { await this.finish({ t: "error", code: "interrupted", d: INTERRUPTED }); return; } // the first try died: never re-run (it would cost again)
    s.attempted = true; this.save(); this.running = true;
    const ping = setInterval(() => { s.beat = Date.now(); this.broadcast(": ping\n\n"); this.save(); }, PING_MS);
    try {
      await runChat(this.env, s.user as any, s.ask, (o) => this.apply(o));
    } catch (e) {
      console.error("chat run failed:", e);
      this.apply({ t: "error", d: "Couldn't answer that just now. Try again in a minute.", detail: String(e).slice(0, 200) });
      await this.close(String(e)); // runChat threw while saving, so its row still says "running"
    } finally { clearInterval(ping); this.running = false; }
    if (!s.final) await this.finish({ t: "error", code: "interrupted", d: INTERRUPTED });
    else await this.ctx.storage.setAlarm(Date.now() + KEEP_MS);
  }
}
