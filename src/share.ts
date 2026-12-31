import type { Env } from "./ingest";
import { safeEqual, shareSig } from "./auth";
import { COVER_SQL, dressRuns } from "./answertop";
import type { RunRow } from "./chat";
import { getSetting } from "./jobs";

/** Links to one answer (one chat_runs row: a question and its answer, never the rest of the thread).
 *  jobs_settings chat_share = "public": anyone with the link can read that answer without a login. Any other value: the link is the
 *  normal /q/ page, which needs one, and every public link stops working. The code in the link is signed, so it can't be guessed from the id. */
const isPublic = async (env: Env) => (await getSetting(env, "chat_share")) === "public";
/** `asked` is the full question a short follow-up was understood as ("what about his defense?" means little alone). */
export type SharedRun = RunRow & { asked?: string | null };

export const readRun = (env: Env, id: number) => env.DB.prepare(`SELECT id, qid, user_id, team, question, model, deeper, at, status, answer, sources, usd, error,
  CASE WHEN json_valid(trace) THEN (SELECT json_extract(value,'$.chart') FROM json_each(trace) WHERE json_extract(value,'$.step') = 'chart') END chart,
  CASE WHEN json_valid(trace) THEN (SELECT json_extract(value,'$.asked') FROM json_each(trace) WHERE json_extract(value,'$.step') = 'follow') END asked, ${COVER_SQL}
  FROM chat_runs WHERE id = ? AND status = 'ok'`).bind(id).first<SharedRun>();

/** The link the share button hands out, or null when there is no finished answer to share. */
export async function shareLink(env: Env, id: number): Promise<string | null> {
  const r = await readRun(env, id);
  if (!r) return null;
  return (await isPublic(env)) ? `/s/${id}-${await shareSig(env.SESSION_SECRET, id)}` : `/q/${r.qid}`;
}

/** The answer behind a public link, or null when sharing is off, the link is wrong, or the answer is gone. */
export async function sharedRun(env: Env, path: string): Promise<SharedRun | null> {
  const m = path.match(/^\/s\/(\d{1,12})-([0-9a-f]{32})$/);
  if (!m || !safeEqual(m[2], await shareSig(env.SESSION_SECRET, Number(m[1]))) || !(await isPublic(env))) return null;
  const r = await readRun(env, Number(m[1])); return r && (await dressRuns(env, [r]))[0];
}
