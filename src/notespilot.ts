/**
 * Pilot (Daston's card, Dec 27 2026, about $1.50): what does Sonnet cost to write the notes (takes) for two episodes?
 * Idle unless jobs_settings notes_pilot = {"items":[<item id>,...]}. It sends the take-extraction step (p2) for every
 * saved topic block of those episodes to the Anthropic batch API with Sonnet, on the same prompt, speaker notes and gates as
 * the live Haiku run. Nothing is saved as a position: raw replies and the numbers go to kb_report notes_pilot:*, and
 * nothing on the site reads them. A guess above CAP_USD stops the run before any call. Result: kb_report notes_pilot:result.
 */
import type { Env } from "./ingest";
import { anthropicUrl, paidFetch, settleBatch } from "./spend";
import { getSetting, setSetting } from "./jobs";
import { buildP2, gatePosition, loadTurns, p2Sys, parseJson, type Block, type Prior } from "./kb";

export const MODEL = "claude-sonnet-5-5", CAP_USD = 2.5, MAX_ITEMS = 4;
/** Batch prices, USD per million tokens: half the Sonnet list price of $2 in and $10 out (Dec 16 2026). Haiku's batch price is $0.05 in and $0.25 out. */
export const BATCH_PRICE = { in: 1, out: 5 }, HAIKU_BATCH = { in: 0.05, out: 0.25 };
export const usdOf = (inTok: number, outTok: number, p = BATCH_PRICE) => (inTok * p.in + outTok * p.out) / 1e6;
/** Worst case before sending: input at 3.6 characters a token, every block answering with 8,000 output tokens. */
export const guess = (chars: number, blocks: number) => usdOf(chars / 3.6, blocks * 8000);

const KEY = "notes_pilot:state", RESULT = "notes_pilot:result";
const put = (env: Env, key: string, v: unknown) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(key, JSON.stringify(v)).run();
const get = async <T,>(env: Env, key: string): Promise<T | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(key).first<{ value: string }>(); return r ? (JSON.parse(r.value) as T) : null; };

async function anth(env: Env, path: string, init: RequestInit = {}): Promise<Response> {
  const key = (env as any).ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY missing");
  const r = await paidFetch(env, anthropicUrl(env, path), { ...init, headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", ...(init.headers ?? {}) } });
  if (!r.ok) throw new Error(`anthropic ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r;
}

interface State { items: number[]; batch_id: string; blocks: number; guess_usd: number; at: string }

async function submit(env: Env, items: number[]): Promise<void> {
  const SYS = await p2Sys(env);
  const priors = (await env.DB.prepare("SELECT speaker, notes FROM speaker_priors").all<Prior>()).results;
  const reqs: { custom_id: string; params: unknown }[] = []; let chars = 0;
  for (const id of items) {
    const it = await env.DB.prepare("SELECT i.title, i.published_at, s.name show FROM items i JOIN sources s ON s.id = i.source_id WHERE i.id = ?").bind(id).first<{ title: string; published_at: string; show: string }>();
    if (!it) throw new Error(`notes pilot: no item ${id}`);
    const turns = await loadTurns(env, id);
    const bl = (await env.DB.prepare("SELECT * FROM topic_blocks WHERE item_id = ? ORDER BY idx").bind(id).all<any>()).results;
    const outline = bl.map((b) => `(${b.start_n}-${b.end_n}) ${b.outline || b.title}`).join(" | ").slice(0, 3000);
    for (const b of bl) {
      const blk: Block = { s: b.start_n, e: b.end_n, title: b.title, entities: JSON.parse(b.entities), concepts: JSON.parse(b.concepts), tone: b.tone ?? "", outline: b.outline ?? "" };
      const u = buildP2({ show: it.show, title: it.title, date: it.published_at.slice(0, 10) }, blk, turns, outline, priors);
      chars += u.length + SYS.length;
      reqs.push({ custom_id: `s${b.id}`, params: { model: MODEL, max_tokens: 16000, system: SYS, messages: [{ role: "user", content: u }] } });
    }
  }
  const g = guess(chars, reqs.length);
  if (!reqs.length) throw new Error("notes pilot: no blocks");
  if (g > CAP_USD) throw new Error(`notes pilot: worst case $${g.toFixed(2)} is over the $${CAP_USD} cap`);
  const j = (await (await anth(env, "/v1/messages/batches", { method: "POST", body: JSON.stringify({ requests: reqs }) })).json()) as { id: string };
  await put(env, KEY, { items, batch_id: j.id, blocks: reqs.length, guess_usd: +g.toFixed(3), at: new Date().toISOString() } satisfies State);
}

const tally = (xs: string[]) => xs.reduce<Record<string, number>>((a, x) => ((a[x] = (a[x] ?? 0) + 1), a), {});

async function finish(env: Env, st: State): Promise<void> {
  const lines = (await (await anth(env, `/v1/messages/batches/${st.batch_id}/results`)).text()).split("\n").filter(Boolean);
  let inTok = 0, outTok = 0, failed = 0, takes = 0, rejected = 0, quotes = 0;
  const cent: string[] = [], reasons: string[] = [], perBlock: unknown[] = [];
  for (const l of lines) {
    const x = JSON.parse(l), ok = x.result?.type === "succeeded", msg = x.result?.message, blockId = +String(x.custom_id).slice(1);
    const text = ok ? (msg.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("") : JSON.stringify(x.result).slice(0, 300);
    inTok += msg?.usage?.input_tokens ?? 0; outTok += msg?.usage?.output_tokens ?? 0;
    await put(env, `notes_pilot:raw:${blockId}`, { text });
    if (!ok) { failed++; continue; }
    const b = await env.DB.prepare("SELECT * FROM topic_blocks WHERE id = ?").bind(blockId).first<any>();
    if (!b) continue;
    const turns = await loadTurns(env, b.item_id), ps: any[] = Array.isArray(parseJson(text)?.positions) ? parseJson(text).positions : [];
    let n = 0, rej = 0;
    for (const raw of ps) { const g = gatePosition(raw, turns, { s: b.start_n, e: b.end_n }); if (g.ok) { n++; quotes += g.pos.quotes.length; cent.push(g.pos.centrality); } else { rej++; reasons.push(g.reason); } }
    const h = await env.DB.prepare("SELECT COUNT(*) n, SUM(centrality='headline') hl FROM positions WHERE block_id = ? AND variant = 'main'").bind(blockId).first<{ n: number; hl: number }>();
    takes += n; rejected += rej;
    perBlock.push({ block: blockId, item: b.item_id, words: b.words, sonnet: n, sonnet_rejected: rej, haiku: h?.n ?? 0, haiku_headline: h?.hl ?? 0 });
  }
  const haiku = await env.DB.prepare("SELECT COUNT(*) n FROM positions WHERE variant = 'main' AND item_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(st.items)).first<{ n: number }>();
  const usd = usdOf(inTok, outTok); await settleBatch(env, st.batch_id, usd);
  await put(env, RESULT, {
    at: new Date().toISOString(), model: MODEL, items: st.items, blocks: st.blocks, failed, in_tok: inTok, out_tok: outTok,
    usd_batch: +usd.toFixed(4), usd_per_1k_input_tok: +((usd / Math.max(1, inTok)) * 1000).toFixed(5), guess_usd: st.guess_usd,
    sonnet_takes: takes, sonnet_rejected_by_gates: rejected, haiku_takes: haiku?.n ?? 0, quotes_per_sonnet_take: takes ? +(quotes / takes).toFixed(2) : null,
    sonnet_centrality: tally(cent), reject_reasons: tally(reasons), per_block: perBlock,
    note: "Sonnet takes were NOT saved as positions. usd_batch uses batch prices (half of list). Haiku's own cost for the same blocks is in kb_batches (about $0.02 an episode).",
  });
  await setSetting(env, "notes_pilot", "0");
}

/** Cron hook, every minute: start the batch once, then check it until it ends. */
export async function notesPilotTick(env: Env): Promise<void> {
  const raw = await getSetting(env, "notes_pilot");
  if (!raw || raw === "0") return;
  const job = JSON.parse(raw) as { items?: number[] };
  const items = (job.items ?? []).map(Number).filter((n) => n > 0).slice(0, MAX_ITEMS);
  if (!items.length) { await setSetting(env, "notes_pilot", "0"); return; }
  const st = await get<State>(env, KEY);
  if (!st || JSON.stringify(st.items) !== JSON.stringify(items)) { await submit(env, items); return; }
  const j = (await (await anth(env, `/v1/messages/batches/${st.batch_id}`)).json()) as { processing_status: string };
  if (j.processing_status === "ended") await finish(env, st);
}
