/** Asking a question and reading it back, for whoever is asking. Every route here checks whose question it is: a visitor reaches only their own, Daston and Deanna share theirs. */
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { chatStream, runStatus, traceOf } from "./chat";
import { runJson } from "./chatui";
import { shareLink } from "./share";
import { makeCard } from "./sharecard";
import { isVisitor, ownerOf } from "./house";

export interface Asker { id: string; name: string; team: string }
export { isVisitor, ownerOf };
export const sameOwner = (a: unknown, b: string) => typeof a === "string" && ownerOf(a) === ownerOf(b);

const noStore = { "cache-control": "no-store" };
const isRid = (s: string) => /^[0-9a-f-]{36}$/.test(s);

export async function askRoute(req: Request, env: Env, ctx: ExecutionContext, user: Asker): Promise<Response> {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return new Response("bad request", { status: 400 });
  const d = (await req.json().catch(() => null)) as { question?: string; deeper?: boolean; qid?: number; lens?: string; mode?: string; rid?: string } | null;
  if (!d) return new Response("bad request", { status: 400 });
  const visitor = isVisitor(user.id);
  if (visitor && d.deeper) return new Response("forbidden", { status: 403 });
  // "[selftest]" marks the site's own test questions, which are paid from another budget and left out of History: typed text can't claim it
  let question = String(d.question ?? "").replace(/^(\s*\[\s*(selftest|replay)\s*\])+/i, "").trim(), qid = 0;
  if (d.deeper || (Number(d.qid) > 0 && (await getSetting(env, "chat_follow")) === "1")) {
    const first = await traceOf(env, Number(d.qid)) as { question?: string; qid?: number; user_id?: string } | null;
    if (!first?.question || !sameOwner(first.user_id, user.id)) return new Response("unknown question", { status: 404 });
    qid = Number(first.qid); // runChat looks up what was said before a reply
    if (d.deeper) question = first.question; // Go deeper re-asks the stored question, never client text
  }
  const ask = { question, deeper: d.deeper === true, qid, lens: visitor ? "none" : d.lens, ...(d.mode === "quick" ? { mode: "quick" as const } : d.mode === "deep" ? { mode: "deep" as const } : {}) };
  const rid = String(d.rid ?? "");
  // jobs_settings chat_transport=do: the question runs inside its own Durable Object and the page attaches to it; anything else = the old single stream
  if (isRid(rid) && env.CHAT_RUN && (await getSetting(env, "chat_transport")) === "do") {
    const r = await env.CHAT_RUN.get(env.CHAT_RUN.idFromName(rid)).fetch("https://run/start", { method: "POST", body: JSON.stringify({ rid, user, ask }) });
    return Response.json({ rid, ...(await r.json() as object) }, { headers: noStore });
  }
  return chatStream(env, ctx, user, ask);
}

/** The read routes under an answer, or null when the path is none of them. */
export async function answerRoutes(req: Request, env: Env, url: URL, user: Asker, later: (p: Promise<unknown>) => void): Promise<Response | null> {
  if (req.method !== "GET") return null;
  const missing = () => new Response("not found", { status: 404 });
  if (url.pathname === "/api/chat/events") {
    const rid = url.searchParams.get("rid") ?? "";
    if (!isRid(rid) || !env.CHAT_RUN) return new Response("bad request", { status: 400 });
    return env.CHAT_RUN.get(env.CHAT_RUN.idFromName(rid)).fetch(`https://run/events?owner=${encodeURIComponent(ownerOf(user.id))}${url.searchParams.get("state") === "1" ? "&state=1" : ""}`);
  }
  const rm = url.pathname.match(/^\/api\/chat\/run\/(\d{1,12})$/);
  if (rm) { const r = await runStatus(env, Number(rm[1])); return r && sameOwner(r.user_id, user.id) ? Response.json(runJson(r), { headers: noStore }) : missing(); }
  const sm = url.pathname.match(/^\/api\/share\/(\d{1,12})$/);
  if (sm) {
    const r = await runStatus(env, Number(sm[1])), path = r && sameOwner(r.user_id, user.id) ? await shareLink(env, r.id) : null;
    if (r && path?.startsWith("/s/")) later(makeCard(env, r.id, user.id)); // its short version, ready before anyone texts it
    return path ? Response.json({ path }, { headers: noStore }) : missing();
  }
  return null;
}
