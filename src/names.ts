/** Who a name in the library means. One confirmed list (table `names`), one spelling list (`name_spellings`), one matcher.
 *  A mention becomes a person's (or team's) key, or stays "unsure" with the words that were heard. Never the closest guess. */

export type NameKind = "person" | "team" | "league" | "college" | "org";
export interface NameRow { key: string; name: string; kind: NameKind; active: number; team: string | null }
export interface Mention { text: string; raw: string | null }
/** What else is in the same passage and episode, used as evidence. `block` and `item` hold keys that matched exactly. */
/** `on` is the day it was said: teams and teammates are the ones of that season. Without a day, today's. */
export interface Ctx { block: Set<string>; item: Set<string>; showTeam?: string | null; on?: string | null }
export type How = "exact" | "spelling" | "sound" | "surname";
export type Match = { who: string; how: How } | { tag: string } | { unsure: string; why: string };

const SUFFIX = /\s(jr|sr|ii|iii|iv|v)$/;
/** Display name to list key: lowercase, no accents. This is the text stored on a mention. */
export const nameKey = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[‘’`]/g, "'").toLowerCase().replace(/ı/g, "i").replace(/đ/g, "d").replace(/ł/g, "l").replace(/ø/g, "o").replace(/\s+/g, " ").trim();
/** Key to compare form: no punctuation, initials joined ("J.B." and "JB" are the same). */
export const nameNorm = (s: string) => {
  const w = nameKey(s).replace(/[.']/g, "").replace(/[^a-z0-9& ]/g, " ").split(" ").filter(Boolean);
  const out: string[] = []; let run = "";
  for (const x of w) { if (x.length === 1 && x !== "&") run += x; else { if (run) { out.push(run); run = ""; } out.push(x); } }
  if (run) out.push(run);
  return out.join(" ");
};
/** Short first names the library uses. Deliberately not mike, chris, will or joe: those collide with coaches and execs who share a surname with a player. */
export const SHORT_FIRST: Record<string, string[]> = {
  steph: ["stephen", "stephon"], cam: ["cameron"], ant: ["anthony"], herb: ["herbert"], ron: ["ronald"], norm: ["norman"], nic: ["nicolas", "nicholas"], nik: ["nikola", "nikolai"], mitch: ["mitchell"],
  rob: ["robert"], pat: ["patrick"], wes: ["wesley"], ben: ["benjamin", "bennedict"], max: ["maxime", "maximilian"], andre: ["andrei"],
};
const suffixOf = (n: string) => n.match(SUFFIX)?.[1] ?? "";
export const bareOf = (n: string) => n.replace(SUFFIX, "");

/** A rough sound of a word: letters that sound alike share one, vowels after the first letter dropped. */
export function soundOf(w: string): string {
  const swaps: [RegExp, string][] = [[/ph/g, "f"], [/ck/g, "k"], [/kn/g, "n"], [/wr/g, "r"], [/sch/g, "sh"], [/gh/g, ""], [/x/g, "ks"], [/q/g, "k"], [/z/g, "s"], [/c/g, "k"], [/y/g, "i"], [/v/g, "b"], [/dt/g, "t"], [/d/g, "t"], [/j/g, "g"]];
  for (const [a, b] of swaps) w = w.replace(a, b);
  w = w.replace(/(.)\1+/g, "$1");
  return w.slice(0, 1) + w.slice(1).replace(/[aeiouhw]/g, "");
}
/** Share of letters two words have in common, in order (0 to 1). */
export function alike(a: string, b: string): number {
  const m = (al: number, ah: number, bl: number, bh: number): number => {
    let best = 0, bi = al, bj = bl;
    for (let i = al; i < ah; i++) for (let j = bl; j < bh; j++) { let k = 0; while (i + k < ah && j + k < bh && a[i + k] === b[j + k]) k++; if (k > best) { best = k; bi = i; bj = j; } }
    return best ? best + m(al, bi, bl, bj) + m(bi + best, ah, bj + best, bh) : 0;
  };
  return a.length + b.length ? (2 * m(0, a.length, 0, b.length)) / (a.length + b.length) : 1;
}

interface P extends NameRow { norm: string; bare: string; suffix: string; first: string; last: string }
/** Heard in this many episodes, a spelling stops counting as a slip. */
export const OFTEN = 5;
/** `exactOnly` turns off sound and surname matches (the daily check sets it when too many go wrong).
 *  `frequent` holds the compare forms heard in OFTEN or more episodes: fill it from the mentions already saved. */
export interface NameIndex { byNorm: Map<string, P[]>; byBare: Map<string, P[]>; byLast: Map<string, P[]>; byKey: Map<string, P>; players: P[]; spell: Map<string, string>; near: Map<string, Near[]>; tags: Set<string>; frequent: Set<string>; exactOnly: boolean;
  /** key -> season's first year -> teams played for (a traded player has two). Empty: only today's teams are known. */ seasons: Map<string, Map<number, Set<string>>> }

const push = <T>(m: Map<string, T[]>, k: string, v: T) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
export function buildIndex(names: NameRow[], spellings: { spelling: string; key: string }[], tags: string[] = []): NameIndex {
  const ix: NameIndex = { byNorm: new Map(), byBare: new Map(), byLast: new Map(), byKey: new Map(), players: [], spell: new Map(), near: new Map(), tags: new Set(tags), frequent: new Set(), exactOnly: false, seasons: new Map() };
  for (const r of names) {
    const norm = nameNorm(r.name), bare = bareOf(norm), w = bare.split(" ");
    const p: P = { ...r, norm, bare, suffix: suffixOf(norm), first: w.slice(0, -1).join(" "), last: w[w.length - 1] };
    ix.byKey.set(r.key, p); push(ix.byNorm, norm, p);
    if (r.kind !== "person") continue;
    push(ix.byBare, bare, p); push(ix.byLast, p.last, p);
    if (r.active && r.team) ix.players.push(p);
  }
  for (const s of spellings) if (ix.byKey.has(s.key)) ix.spell.set(s.spelling, s.key);
  return ix;
}

/** The seasons a day belongs to, by first year. From June to September the season just played and the coming one both count: the talk is about trades. */
export function seasonsOn(day: string): number[] { const y = +day.slice(0, 4), m = +day.slice(5, 7); return m >= 10 ? [y] : m >= 6 ? [y - 1, y] : [y - 1]; }
/** The teams a player was on when it was said. A season with no record of him (a rookie, or not fetched yet) falls back to today's team. */
export function teamsOn(p: { key: string; team: string | null }, on: string | null | undefined, ix: Pick<NameIndex, "seasons">): Set<string> {
  const by = on ? ix.seasons.get(p.key) : undefined, out = new Set<string>();
  if (by) for (const y of seasonsOn(on!)) for (const t of by.get(y) ?? []) out.add(t);
  // his latest season on record: he may have been traded since the record was made
  if (p.team && (!out.size || seasonsOn(on!).some((y) => y >= Math.max(...by!.keys())))) out.add(p.team);
  return out;
}
/** Does this passage, episode or show place the player: his team, or a teammate? */
function placed(p: P, ctx: Ctx, ix: NameIndex, wide = false): boolean {
  if (!p.team) return false;
  if (wide && ctx.item.has(p.key)) return true;
  const mine = teamsOn(p, ctx.on, ix);
  for (const t of mine) if (ctx.block.has(t) || ctx.showTeam === t) return true;
  for (const k of ctx.block) { const q = k === p.key ? undefined : ix.byKey.get(k); if (q?.active && q.team && q.kind === "person") for (const t of teamsOn(q, ctx.on, ix)) if (mine.has(t)) return true; }
  return false;
}

interface Near { p: P; score: number; strong: boolean }
/** Current players whose name sounds like this one, best first. */
function nearPlayers(norm: string, ix: NameIndex): Near[] {
  const had = ix.near.get(norm); if (had) return had;
  const bare = bareOf(norm), w = bare.split(" "); if (w.length < 2) return [];
  const first = w.slice(0, -1).join(" "), last = w[w.length - 1], out: Near[] = [], sl = soundOf(last), sf = soundOf(w[0]);
  for (const p of ix.players) {
    if (soundOf(p.last)[0] !== sl[0]) continue;
    const l = alike(last, p.last); if (l < 0.6) continue;
    const f = alike(first, p.first); if (f < 0.5) continue;
    const s1 = soundOf(p.last) === sl, s2 = soundOf(p.first.split(" ")[0]) === sf;
    out.push({ p, score: (l + f) / 2 + (s1 ? 0.08 : 0) + (s2 ? 0.08 : 0), strong: (s1 && s2 && Math.min(l, f) >= 0.6) || (l + f) / 2 >= 0.87 });
  }
  out.sort((a, b) => b.score - a.score); ix.near.set(norm, out);
  return out;
}
/** A current player this name could be a slip of. Someone found automatically never gets a name like that. */
export const slipOf = (name: string, ix: NameIndex): string | null => { const n = nearPlayers(nameNorm(name), ix)[0]; return n && (n.strong || n.score >= 0.78) ? n.p.key : null; };

/** "Herb Jones": people whose full first name the short one stands for, same rest of the name. */
function shortFor(norm: string, ix: NameIndex): P[] {
  const w = bareOf(norm).split(" "), full = SHORT_FIRST[w[0]], suf = suffixOf(norm); if (!full || w.length < 2) return [];
  const rest = w.slice(1).join(" ");
  return (ix.byLast.get(w[w.length - 1]) ?? []).filter((p) => full.includes(p.bare.split(" ")[0]) && p.bare.split(" ").slice(1).join(" ") === rest && (!suf || suf === p.suffix));
}

const TOPIC_WORDS = new Set("the a an of in on at to for with and or vs versus by from about how why what late early rule rules game games season draft class format proposal offense defense defensive offensive officiating roster rotation lottery trade trades contract contracts culture team teams players player owners coaches coaching fans front office expansion free throw percentage rim attempts three point shooting award awards finals all star playoffs playoff cap salary option apron market media analytics movement identity schedule injury injuries era lineup lineups unit center staff index contest twitter".split(" "));
/** Plain words rather than a name: written in lowercase by the extractor, or made of ordinary words. */
export function isTopic(m: Mention, tags?: Set<string>): boolean {
  if (tags?.has(nameNorm(m.text))) return true;
  if (m.raw != null) return m.raw === m.raw.toLowerCase() || /^\d{2,4}\b/.test(m.raw);
  const w = m.text.split(" "); return /\d/.test(m.text) || w.length > 4 || w.some((x) => TOPIC_WORDS.has(x));
}

export function matchName(m: Mention, ctx: Ctx, ix: NameIndex): Match {
  const r = match(m, ctx, ix);
  return ix.exactOnly && "who" in r && (r.how === "sound" || r.how === "surname") ? { unsure: m.text, why: "guessing by sound is paused" } : r;
}
function match(m: Mention, ctx: Ctx, ix: NameIndex): Match {
  const norm = nameNorm(m.text); if (!norm) return { unsure: m.text, why: "empty" };
  const no = (why: string): Match => ({ unsure: m.text, why });
  const sp = ix.spell.get(norm); if (sp) return { who: sp, how: "spelling" };

  // 1. The full name, exactly.
  let c = ix.byNorm.get(norm) ?? [];
  if (!c.length && norm.includes(" ")) {
    const suf = suffixOf(norm), b = ix.byBare.get(bareOf(norm)) ?? [];
    // "Jaime Jaquez" may mean Jaime Jaquez Jr.; "Troy Murphy III" can not mean a Troy Murphy without the III.
    c = suf ? b.filter((p) => p.suffix === "" && p.active) : b;
    if (!c.length) c = shortFor(norm, ix);
  } else if (c.length && c[0].kind === "person" && !suffixOf(norm)) {
    // "Gary Payton" may be the father or the son: every bearer of the bare name counts.
    c = [...new Set([...c, ...(ix.byBare.get(norm) ?? [])])];
  }
  const isPerson = !c.length || c[0].kind === "person";
  if (!isPerson) return c.length === 1 ? { who: c[0].key, how: "exact" } : no("shared name");
  // A key in brackets ("david lee (writer)") says somebody else has this name too. If only that one is left, the name alone settles nothing.
  if (c.length === 1 && c[0].key.includes("(")) return no("shared name");
  const near = nearPlayers(norm, ix).filter((n) => !c.includes(n.p));
  if (c.length) {
    const act = c.filter((p) => p.active);
    if (c.length > 1) {
      if (act.length !== 1) { const pl = c.filter((p) => placed(p, ctx, ix)); return pl.length === 1 ? { who: pl[0].key, how: "exact" } : no("shared name"); }
      // An exact spelling that belongs to someone else needs the current player's team or teammate in the passage.
      if (act[0].norm !== norm && c.some((p) => p.norm === norm) && !placed(act[0], ctx, ix)) return no("shared name");
      return { who: act[0].key, how: "exact" };
    }
    // A retired or little-known name that sounds like a current player ("Troy Murphy" for Trey Murphy III): the passage decides, or nobody does.
    const rival = near.find((n) => n.strong) ?? shortFor(norm, ix).filter((p) => p.active && !c.includes(p)).map((p) => ({ p, score: 1, strong: true }))[0];
    if (!c[0].active && rival) {
      const close = near.some((n) => n.p !== rival.p && rival.score - n.score < 0.1);
      return !close && placed(rival.p, ctx, ix, true) ? { who: rival.p.key, how: "sound" } : no("sounds like a current player");
    }
    return { who: c[0].key, how: "exact" };
  }

  // 2. A sound-alike of a current player, only with his team, teammate or show in the passage.
  if (norm.includes(" ")) {
    const suf = suffixOf(norm), b = near[0];
    if (b && b.strong) {
      const rivals = near.slice(1, 6).filter((n) => b.score - n.score < 0.1 || (n.p.team === b.p.team && b.score - n.score < 0.2));
      if (rivals.length) return no("two people sound like this");
      if (suf && b.p.suffix && suf !== b.p.suffix) return no("different suffix");
      // Heard the same way in episode after episode: more likely a real person missing from the list than a slip. Someone checks it and adds a spelling or a person.
      if (ix.frequent.has(norm)) return no("heard often, not on the list");
      if (placed(b.p, ctx, ix, true)) return { who: b.p.key, how: "sound" };
      return no("sounds like " + b.p.name + ", nothing in the passage places him");
    }
    return isTopic(m, ix.tags) ? { tag: m.text } : no("not on the list");
  }

  // 3. A last name alone: one bearer named in full in this passage, or one current player this passage places.
  const same = ix.byLast.get(norm) ?? [];
  const named = same.filter((p) => ctx.block.has(p.key));
  if (named.length === 1) return { who: named[0].key, how: "surname" };
  if (!named.length) {
    const here = same.filter((p) => p.active && placed(p, ctx, ix, true));
    if (here.length === 1 && norm.length > 3) return { who: here[0].key, how: "surname" };
  }
  return isTopic(m, ix.tags) ? { tag: m.text } : no(same.length ? "last name only" : "not on the list");
}

const NONE: Ctx = { block: new Set(), item: new Set(), showTeam: null };
/** Keys a set of mentions names without any help from context. They are the evidence for the rest. */
export const certain = (ms: Mention[], ix: NameIndex): Set<string> => new Set(ms.flatMap((m) => { const r = matchName(m, NONE, ix); return "who" in r ? [r.who] : []; }));
/** Match every mention of one passage. `item` holds what the whole episode names for certain. */
export const matchNames = (ms: Mention[], ctx: Omit<Ctx, "block">, ix: NameIndex): Match[] => { const block = certain(ms, ix); return ms.map((m) => matchName(m, { ...ctx, block }, ix)); };

export interface Passage { ms: Mention[]; item: Set<string>; showTeam: string | null; on?: string | null }
/** The honesty test: take the right person off the list, match his mentions again, and count how often somebody else gets them. */
export function holdOut(ps: Passage[], ix: NameIndex): { n: number; wrong: number; guessed: number; worst: [string, number][] } {
  const by = new Map<string, { m: Mention; block: Set<string>; p: Passage }[]>();
  for (const p of ps) { const block = certain(p.ms, ix); for (const m of p.ms) { const r = matchName(m, { ...p, block }, ix); if ("who" in r && ix.byKey.get(r.who)!.kind === "person" && m.text.includes(" ")) push(by, r.who, { m, block, p }); } }
  let n = 0, wrong = 0, guessed = 0; const worst = new Map<string, number>();
  for (const [key, ms] of by) {
    const p = ix.byKey.get(key)!, drop = (m: Map<string, P[]>, k: string) => new Map(m).set(k, (m.get(k) ?? []).filter((x) => x !== p));
    const less: NameIndex = { ...ix, byNorm: drop(ix.byNorm, p.norm), byBare: drop(ix.byBare, p.bare), byLast: drop(ix.byLast, p.last), players: ix.players.filter((x) => x !== p), spell: new Map([...ix.spell].filter(([, k]) => k !== key)), near: new Map() };
    const no = (s: Set<string>) => { const c = new Set(s); c.delete(key); return c; };
    for (const x of ms) {
      n++; const r = matchName(x.m, { block: no(x.block), item: no(x.p.item), showTeam: x.p.showTeam, on: x.p.on }, less);
      if (!("who" in r)) continue;
      wrong++; if (r.how === "sound" || r.how === "surname") guessed++; const e = `${x.m.text} > ${r.who}`; worst.set(e, (worst.get(e) ?? 0) + 1);
    }
  }
  return { n, wrong, guessed, worst: [...worst].sort((a, b) => b[1] - a[1]).slice(0, 12) };
}
