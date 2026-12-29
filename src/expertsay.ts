/**
 * "What experts say" on a player's and a team's page: up to three short quotes from the last two weeks, word for word, each from a different voice (his poster page, Dec 28 2026).
 * Rules pick them, never a model, so it costs nothing: people Daston rates first, about how he or they play, and only a line that makes sense alone. Fewer beats a weak one, and none is fine.
 * At most MOST_WORDS words each, so a visitor may see them too (src/shortquotes.ts allows a copied run of 25). The words are the transcript's with names spelled right, a capital in front and a period at the end.
 */
import { OFF_COURT, showName, TRADE } from "./briefdata";
import { personKey, ratingsFrom } from "./answerpack";
import type { Q } from "./answerpack";
import { applyGlossary } from "./kbglossary";
import { cleanSpeaker } from "./kbnames";
import { fixSpelling } from "./livepack";
import { shortName } from "./shortnames";

export interface Said { text: string; who: string; show: string; on: string }
export interface SaidRow { speaker: string; facet: string; centrality: string; conviction: string; said_at: string; show: string; quote: string | null }
export const MOST_WORDS = 25, SAID_DAYS = 14;
const LEAST_WORDS = 7, MOST = 3, DAY = 86400_000;

/** Starts that lean on the sentence before, once a filler word is off. */
export const LEANS = /^(?:because|but|and|or|so|is|are|was|were|has|have|had|how|who|which|that|than|with|to|of|in|on|for|if|when|where|while|like|as|then|also|just|not|though|although|even|then|certainly|probably|roster|this|those|these|what|will|would|could|can)\b/i;
const FILLER = /^(?:(?:yeah|yes|well|no|okay|ok|look|listen|right|again|um|uh|oh|you know|i mean|but|and|so|like|honestly|frankly|obviously|because),?\s+)+/i;
/** Talk about the talk, a hedge that says nothing, or a word that doesn't belong on the page. */
export const EMPTY = /\b(?:fuck\w*|shit\w*|bullshit|asshole\w*|podcast|episode|listeners?|sponsor\w*|um|uh)\b|\?$|\b(?:light at the end|we'll see|we will see|i don't know|i guess|whatever|and stuff|about that|that one|on that|this matchup|this trade|this game|this deal|with you)\b/i;
const count = (s: string) => s.split(/\s+/).filter(Boolean).length;
const reg = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const near = (a: string, b: string) => { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const nx = [i]; for (let j = 1; j <= b.length; j++) nx[j] = Math.min(row[j] + 1, nx[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = nx; } return row[b.length]; };
/** Names a transcript hears wrong and the general fix leaves alone: "Flag" (Flagg), "Asar" (Ausar), "Nicole Jokic" (Nikola Jokic). `names`: the player, or everyone on the team, in full. */
export function heardRight(q: string, names: string[]): string {
  for (const full of names) {
    const [first, ...more] = full.replace(/\s+(?:Jr\.?|Sr\.?|II|III|IV)$/, "").split(" "), last = more.join(" "), called = shortName(full); if (!last) continue;
    q = q.replace(new RegExp(`(?<![\\p{L}])(${reg(first[0])}[\\p{L}]{2,}) (?=${reg(last)}(?![\\p{L}]))`, "gu"), (m, w) => (w !== first && near(w.toLowerCase(), first.toLowerCase()) <= 3 ? `${first} ` : m));
    if (/^[A-Z][a-z]{4,}$/.test(called)) q = q.replace(new RegExp(`(?<![\\p{L}])${called[0]}[a-z]{3,}(?![\\p{L}])`, "gu"), (w) => (w !== called && !COMMON.has(w) && w.length < called.length && near(w, called) === 1 ? called : w));
  }
  return q;
}
/** Real words and names one letter short of a player's. */
const COMMON = new Set(["Green", "Brown", "Hard", "Butte", "Bridge", "Brook", "Hart", "Wells", "Well", "Kris", "Mark", "Mars", "Game", "Hill", "Bane"]);

/** The quote as it can stand on a page, or null when it can't stand alone. `about`: the names that mean this player or team. */
export function standsAlone(quote: string, about: string[], team: boolean, names: string[] = []): string | null {
  let q = heardRight(fixSpelling(applyGlossary(quote.replace(/\s+/g, " ").trim()).text, names), names).replace(/^["“]|["”]$/g, "");
  const bare = q.replace(FILLER, ""); if (LEANS.test(bare)) return null;
  // a word or two of throat-clearing is part of what was said, so it stays unless the line starts with a loose "and" or "but"
  if (/^(?:and|but|so|because)\b/i.test(q)) q = bare;
  const n = count(q); if (n < LEAST_WORDS || n > MOST_WORDS || EMPTY.test(q)) return null;
  const him = new RegExp(`(?<![\\p{L}])(?:${[...about.map(reg), ...(team ? ["they", "they're", "their", "them"] : ["he", "he's", "his", "him"])].join("|")})(?![\\p{L}])`, "iu"); if (!him.test(q)) return null;
  if (!team && /\b(?:they|she)\b/i.test(q) && !/\b(?:he|his|him|he's)\b/i.test(q) && !new RegExp(about.map(reg).join("|"), "i").test(q)) return null;
  q = q[0].toUpperCase() + q.slice(1);
  return `${q.replace(/[,;:\s–—-]+$/, "")}${/[.!?…]$/.test(q) ? "" : "."}`.replace(/'/g, "’");
}

export function pickSaid(rows: SaidRow[], rated: (speaker: string) => string | null, about: string[], team: boolean, now: Date, names: string[] = []): Said[] {
  const best = rows.flatMap((r) => {
    const who = cleanSpeaker(r.speaker); if (!r.quote || !who || !/\s/.test(who) || OFF_COURT.test(r.facet) || TRADE.test(r.facet) || /label|history|trivia|officiat|injury_news/i.test(r.facet)) return [];
    const text = standsAlone(r.quote, about, team, names); if (!text) return [];
    const iq = rated(r.speaker), named = about.some((a) => new RegExp(`(?<![\\p{L}])${reg(a)}(?![\\p{L}])`, "iu").test(text)), n = count(text);
    return [{ text, who, show: showName(r.show), on: r.said_at.slice(0, 10), z: (iq === "Gold" ? 3 : iq === "Expert" ? 2 : 0) + (r.centrality === "headline" ? 1 : 0) + (r.conviction === "firm" ? 0.5 : 0) + (named ? 1 : 0) + (n >= 11 ? 1 : 0) - (+now - Date.parse(r.said_at)) / DAY / 7 }];
  }).sort((a, b) => b.z - a.z);
  const out: Said[] = [], seen = new Set<string>();
  for (const { z, ...s } of best) { if (out.length >= MOST || seen.has(s.who)) continue; seen.add(s.who); out.push(s); }
  return out;
}

/** `key`: who it is in table `names`. Someone said to be compared with another player is left out: "he" could be either. */
export async function expertsSay(qk: Q, who: { key: string; about: string[]; team: boolean; names?: string[] }, now = new Date()): Promise<Said[]> {
  const [rows, rates] = await Promise.all([
    qk(`SELECT p.speaker, p.facet, p.centrality, p.conviction, p.said_at, s.name show, (SELECT q.quote FROM position_quotes q WHERE q.position_id = p.id AND q.role = 'thesis' LIMIT 1) quote
      FROM position_entities e JOIN positions p ON p.id = e.position_id JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id
      WHERE e.who = ?1 AND e.role = 'primary' AND p.variant = 'main' AND p.status != 'held' AND i.ep_status = 'live' AND p.speech_act = 'genuine' AND p.holder_kind = 'speaker' AND p.attribution = 'verified' AND p.centrality != 'passing' AND p.said_at >= ?2
        AND NOT EXISTS (SELECT 1 FROM position_entities x WHERE x.position_id = p.id AND x.role != 'context' AND x.who IS NOT NULL AND x.who != ?1) ORDER BY p.said_at DESC LIMIT 120`, [who.key, new Date(+now - SAID_DAYS * DAY).toISOString().slice(0, 10)]),
    qk("SELECT person, strength, rating FROM source_ratings WHERE strength = 'iq'")]);
  const m = ratingsFrom(rates as any);
  return pickSaid(rows as SaidRow[], (s) => m.get(personKey(s))?.iq ?? null, who.about, who.team, now, who.names);
}
