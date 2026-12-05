import { latestSnapshot, learned, myVotes, saveSnapshots, saveVote } from "./db";
import { etDate, fetchLive, parseInjuries, parseScoreboard, SOURCES, type Live } from "./espn";
import { scoreGame, sortBest } from "./score";
import type { Env } from "./types";
import { PAGE } from "./ui";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function fromSnapshot(env: Env, date: string): Promise<{ live: Live; at: string } | null> {
  const sb = await latestSnapshot(env, date, "scoreboard");
  if (!sb) return null;
  const inj = await latestSnapshot(env, date, "injuries");
  const ro = await latestSnapshot(env, date, "rosters");
  const injuries = inj ? parseInjuries(JSON.parse(inj.payload)) : null;
  return {
    at: sb.fetched_at,
    live: { games: parseScoreboard(JSON.parse(sb.payload)), injuries, injuryError: inj ? null : "No injury snapshot", rosters: ro ? JSON.parse(ro.payload) : {}, raw: { scoreboard: null, injuries: null, rosters: null, form: null } },
  };
}

async function board(env: Env) {
  const date = etDate();
  const banners: string[] = [];
  let live: Live | null = null, snapAt = new Date().toISOString(), source: "live" | "snapshot" = "live";
  try { live = await fetchLive(date); }
  catch (e) {
    const s = await fromSnapshot(env, date);
    if (!s) return { date, error: `ESPN fetch failed and no snapshot for ${date}: ${(e as Error).message}` };
    live = s.live; snapAt = s.at; source = "snapshot";
    banners.push(`ESPN is unreachable. Showing snapshot from ${s.at}.`);
  }
  if (live.injuries === null) banners.push(`Injuries unavailable (${live.injuryError}). Scores below ignore injuries.`);
  const l = await learned(env);
  const votes = await myVotes(env, date);
  const games = sortBest(live.games.map((g) => ({ g, scored: scoreGame(g, live!.injuries, live!.rosters, l) })))
    .map(({ g, scored }) => ({ ...g, scored, myVote: votes[g.id] ?? null }));
  return { date, snapshotAt: snapAt, source, banners, sources: SOURCES, games };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url);
    try {
      if (u.pathname === "/api/board") return json(await board(env));
      if (u.pathname === "/api/vote" && req.method === "POST") {
        const b = (await req.json()) as any;
        const ok = typeof b.game_id === "string" && /^\d{1,20}$/.test(b.game_id) && /^\d{4}-\d{2}-\d{2}$/.test(b.date) &&
          (b.vote === "up" || b.vote === "down") && Array.isArray(b.feature_keys) && b.feature_keys.length <= 40 &&
          b.feature_keys.every((k: unknown) => typeof k === "string" && k.length <= 60);
        if (!ok) return json({ error: "bad vote" }, 400);
        await saveVote(env, b);
        return json({ ok: true });
      }
      if (u.pathname === "/") return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8" } });
      return new Response("Not found", { status: 404 });
    } catch (e) { return json({ error: (e as Error).message }, 500); }
  },
  async scheduled(_c: ScheduledController, env: Env) {
    const date = etDate();
    const live = await fetchLive(date); // throws → cron failure visible in logs; nothing fabricated
    await saveSnapshots(env, date, live.raw as Record<string, unknown>);
  },
};
