import type { Env } from "./types";
import type { Learned } from "./score";

export async function saveSnapshots(env: Env, date: string, raw: Record<string, unknown>) {
  const at = new Date().toISOString();
  const stmts = Object.entries(raw).filter(([, v]) => v != null).map(([kind, v]) =>
    env.DB.prepare("INSERT INTO snapshots (date, kind, fetched_at, payload) VALUES (?,?,?,?)").bind(date, kind, at, JSON.stringify(v)));
  if (stmts.length) await env.DB.batch(stmts);
  return at;
}

export async function latestSnapshot(env: Env, date: string, kind: string) {
  return env.DB.prepare("SELECT fetched_at, payload FROM snapshots WHERE kind=? AND date=? ORDER BY id DESC LIMIT 1")
    .bind(kind, date).first<{ fetched_at: string; payload: string }>();
}

export async function learned(env: Env): Promise<Learned> {
  const { results } = await env.DB.prepare("SELECT vote, feature_keys FROM votes").all<{ vote: string; feature_keys: string }>();
  const net: Learned = {};
  for (const r of results) for (const f of JSON.parse(r.feature_keys) as string[]) net[f] = (net[f] ?? 0) + (r.vote === "up" ? 1 : -1);
  return net;
}

export async function myVotes(env: Env, date: string) {
  const { results } = await env.DB.prepare("SELECT game_id, vote FROM votes WHERE date=?").bind(date).all<{ game_id: string; vote: string }>();
  return Object.fromEntries(results.map((r) => [r.game_id, r.vote]));
}

export async function saveVote(env: Env, v: { game_id: string; date: string; vote: "up" | "down"; feature_keys: string[] }) {
  await env.DB.prepare(
    "INSERT INTO votes (game_id,date,vote,feature_keys,voted_at) VALUES (?,?,?,?,?) ON CONFLICT(game_id) DO UPDATE SET vote=excluded.vote, feature_keys=excluded.feature_keys, voted_at=excluded.voted_at",
  ).bind(v.game_id, v.date, v.vote, JSON.stringify(v.feature_keys), new Date().toISOString()).run();
}
