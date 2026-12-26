/** New people for the confirmed name list, found once a week without anyone typing them in:
 *  - head coaches, from ESPN's team pages (stats database, table `coaches`);
 *  - writers, from the articles the library already holds ("Baxter Holmes of ESPN");
 *  - former players, coaches, executives and referees, from Wikidata, but only for names the library has heard and could not place.
 *  A name somebody on the list already has, or that could be a slip of a current player's name, is never added: those stay unsure. */
import type { Env } from "./ingest";
import { nameIndex } from "./namelist";
import { bareOf, nameNorm, slipOf, type NameIndex } from "./names";

export interface Found { name: string; role: string; birth: number | null; proof: string; why: string }
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
const chunks = <T>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

// ---------- writers ----------
/** Outlets whose people are writers or broadcasters. Agencies ("Klutch Sports") are not here on purpose. */
const OUTLETS = "ESPN|Athletic|Ringer|Yahoo Sports|Yahoo|CBS Sports|Fox Sports|Bleacher Report|Sports Illustrated|SI\\.com|Associated Press|Stein Line|Front Office Sports|Sportico|Sports Business Journal|NBC Sports[A-Z a-z]{0,20}|Sportsnet(?:\\.ca)?|SportsNet(?:\\.ca)?|TSN|SNY|HoopsHype|Hoops Hype|ClutchPoints|BasketNews(?:\\.com)?|Eurohoops|Sportando|RealGM|Rose Garden Report|DNVR(?: Sports)?|PHLY(?: Sports)?|PHNX(?: Sports)?|ArizonaSports\\.com|Newsday|MassLive|Oregonian|Tennessean|Commercial Appeal|Times-Picayune|(?:[A-Z][\\w.]+ ){1,3}(?:Post|Times|Tribune|Globe|Herald|Star|Star-Tribune|Journal|Journal[- ]Sentinel|Journal-Constitution|Chronicle|News|Daily News|Morning News|Free Press|Express-News|Gazette|Republic|Sun-Times|Inquirer|Bee|Dispatch|Sun|Register)|Star Tribune";
const WORD = "[A-Z][\\w'’-]*[a-z][\\w'’-]*", BYLINE = new RegExp(`(?<![\\w.'’-])((?:${WORD}|(?:[A-Z]\\.){1,2}) (?:(?:${WORD}|[A-Z]\\.) )?${WORD}(?: (?:Jr\\.|II|III|IV))?),? of (?:the |The )?(${OUTLETS})(?![\\w-])`, "g");
const LEAD = /^(?:As|And|While|With|But|Per|Both|According|However|Meanwhile|Like|When|After|Since|Although|Though|If|Also|Via|From|Source|Sources|Reporter|Insider|Coach|Guard|Forward|Center) /;
export function writersIn(text: string): { name: string; outlet: string }[] {
  return [...text.replace(/[ \t\u00a0]+/g, " ").matchAll(BYLINE)].map((m) => ({ name: m[1].replace(LEAD, ""), outlet: m[2].trim() })).filter((w) => w.name.includes(" "));
}
/** One article can misspell a name, so a writer needs two, or one plus the library having heard the same name. */
export function pickWriters(items: { id: number; text: string }[], heard: Set<string>): Found[] {
  const by = new Map<string, { name: string; outlet: string; items: Set<number> }>();
  for (const it of items) for (const w of writersIn(it.text)) { const k = nameNorm(w.name), g = by.get(k) ?? { ...w, items: new Set<number>() }; g.items.add(it.id); by.set(k, g); }
  return [...by].filter(([k, g]) => g.items.size >= 2 || heard.has(k)).map(([, g]) => ({ name: g.name, role: "M", birth: null, proof: `item:${Math.min(...g.items)}`, why: `${g.outlet}, ${g.items.size} article${g.items.size > 1 ? "s" : ""}` }));
}

// ---------- Wikidata ----------
const NBA = "Q155223", BASKETBALL = "Q5372", COACH = "Q5137571", PLAYER = "Q3665646";
export interface Wiki { id: string; name: string; birth: number | null; died: number | null; about: string; nbaId: boolean; jobs: Set<string>; basketball: boolean; ties: Set<string> }
/** Who a heard name is, out of everyone on Wikidata with exactly that name. Null when more than one could be meant. */
export function pickWiki(all: Wiki[]): { w: Wiki; role: string; why: string } | null {
  const role = (w: Wiki) => (/referee/i.test(w.about) || w.ties.has("referee") ? "R" : w.ties.has("gm") || w.ties.has("owner") || w.ties.has("chair") ? "E" : w.ties.has("coach") || w.jobs.has(COACH) ? "C" : w.nbaId || w.ties.has("team") || w.ties.has("league") ? "P" : w.ties.has("employer") ? "E" : "P");
  const nba = all.filter((w) => w.nbaId || w.ties.size), ball = all.filter((w) => !nba.includes(w) && (w.basketball || /basketball/i.test(w.about)));
  // a common name says little about who was meant
  if (nba.length === 1 && all.length <= 8 && !ball.some((w) => w.jobs.has(COACH))) return { w: nba[0], role: role(nba[0]), why: `${nba[0].about || "NBA"}; ${nba[0].nbaId ? "NBA player id" : [...nba[0].ties].join(", ")}` };
  // no NBA record: only somebody known for basketball whose name hardly anyone else has
  if (!nba.length && ball.length === 1 && all.length <= 2 && ball[0].birth && (ball[0].jobs.has(COACH) || ball[0].jobs.has(PLAYER))) return { w: ball[0], role: ball[0].jobs.has(COACH) ? "C" : "P", why: ball[0].about };
  return null;
}
/** Wikidata writes initials apart: "R. C. Buford". */
export const labelsOf = (name: string): string[] => { const m = name.match(/^([A-Z])\.? ?([A-Z])\.? (.+)$/); return m ? [name, `${m[1]}. ${m[2]}. ${m[3]}`, `${m[1]}.${m[2]}. ${m[3]}`, `${m[1]}${m[2]} ${m[3]}`] : [name]; };
const id = (x: any) => String(x?.value ?? "").split("/").pop()!, year = (x: any) => { const m = String(x?.value ?? "").match(/^(\d{4})-/); return m ? +m[1] : null; };
async function sparql(q: string, get: Fetch): Promise<any[]> {
  for (let i = 0; ; i++) {
    const r = await get("https://query.wikidata.org/sparql", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/sparql-results+json", "user-agent": "nba-kb/1.0 (personal reading list; weekly)" }, body: "query=" + encodeURIComponent(q) });
    if (r.ok) return ((await r.json()) as any).results.bindings;
    if (i >= 2 || (r.status < 500 && r.status !== 429)) throw new Error(`wikidata answered ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 5000 * (i + 1)));
  }
}
export async function askWikidata(names: string[], get: Fetch = (u, i) => fetch(u, i)): Promise<Map<string, Wiki[]>> {
  const out = new Map<string, Wiki[]>(), esc = (s: string) => JSON.stringify(s);
  for (const part of chunks(names, 80)) {
    const asked = new Map(part.flatMap((n) => labelsOf(n).map((l) => [l, n] as const)));
    const hit = await sparql(`SELECT DISTINCT ?p ?l WHERE { VALUES ?l { ${[...asked.keys()].flatMap((l) => [esc(l) + "@en", esc(l) + "@mul"]).join(" ")} } ?p rdfs:label ?l. ?p wdt:P31 wd:Q5 }`, get);
    const who = new Map<string, Wiki>(); for (const b of hit) { const n = asked.get(b.l.value); if (n) who.set(id(b.p), { id: id(b.p), name: n, birth: null, died: null, about: "", nbaId: false, jobs: new Set(), basketball: false, ties: new Set() }); }
    for (const c of chunks([...who.keys()], 250)) {
      const V = `VALUES ?p { ${c.map((x) => "wd:" + x).join(" ")} }`;
      const [bio, own, team] = [
        await sparql(`SELECT ?p ?b ?d ?n ?x WHERE { ${V} OPTIONAL{?p wdt:P569 ?b} OPTIONAL{?p wdt:P570 ?d} OPTIONAL{?p wdt:P3647 ?n} OPTIONAL{?p schema:description ?x FILTER(lang(?x)="en")} }`, get),
        await sparql(`SELECT DISTINCT ?p ?rel ?t ?nba WHERE { ${V} VALUES (?rel ?a) { ("coach" wdt:P6087) ("employer" wdt:P108) ("team" wdt:P54) ("job" wdt:P106) ("sport" wdt:P641) ("position" wdt:P39) ("league" wdt:P118) } ?p ?a ?t. OPTIONAL{ ?t wdt:P118 wd:${NBA}. BIND(1 AS ?nba) } }`, get),
        await sparql(`SELECT DISTINCT ?p ?rel WHERE { ${V} VALUES (?rel ?a) { ("gm" wdt:P505) ("owner" wdt:P127) ("coach" wdt:P286) ("chair" wdt:P488) } ?t ?a ?p. ?t wdt:P118 wd:${NBA} }`, get)];
      for (const b of bio) { const w = who.get(id(b.p))!; w.birth ??= year(b.b); w.died ??= year(b.d); w.nbaId ||= !!b.n; w.about ||= b.x?.value ?? ""; }
      for (const b of own) { const w = who.get(id(b.p))!, r = b.rel.value, t = id(b.t); if (r === "job") w.jobs.add(t); else if (r === "sport") w.basketball ||= t === BASKETBALL; else if (r === "league") { if (t === NBA) w.ties.add("league"); } else if (b.nba && r !== "position") w.ties.add(r); }
      for (const b of team) who.get(id(b.p))!.ties.add(b.rel.value);
    }
    for (const w of who.values()) out.set(w.name, [...(out.get(w.name) ?? []), w]);
  }
  return out;
}

// ---------- the weekly search ----------
/** Why a name found automatically may not join the list, or null. */
export function refuse(f: { name: string }, ix: NameIndex): string | null {
  const n = nameNorm(f.name), bare = bareOf(n); if (n.split(" ").length < 2) return "not a full name";
  if (ix.byNorm.has(n) || ix.byBare.has(bare) || ix.spell.has(n)) return "somebody on the list has this name";
  const slip = slipOf(f.name, ix); return slip ? `could be a slip of ${slip}` : null;
}
export interface FindReport { at: string; asked: number; add: Found[]; refused: string[] }
export async function findPeople(env: Env, now = new Date(), get?: Fetch): Promise<FindReport> {
  const q = async (sql: string, a: unknown[] = []) => (await env.DB.prepare(sql).bind(...a).all<any>()).results, ix = await nameIndex(env);
  // unsure full names, as the extractor or the voice list wrote them
  const raw = [...await q("SELECT MAX(raw_mention) n FROM position_entities WHERE who IS NULL AND topic = 0 AND how = 'not on the list' AND raw_mention GLOB '[A-Z]*[ ]*' GROUP BY heard"), ...await q("SELECT label n FROM voices WHERE who IS NULL AND how = 'not on the list'")].map((r) => String(r.n).trim());
  const heard = [...new Map(raw.filter((n) => /^\S+ \S+( \S+)?$/.test(n) && !/[^\p{L} .'’-]/u.test(n) && n.split(" ").every((w) => /^\p{Lu}/u.test(w) || /^(de|van|von|der|la|di|da|del)$/.test(w))).map((n) => [nameNorm(n), n])).values()];
  const texts = (await q("SELECT i.id, i.body text FROM items i JOIN sources s ON s.id = i.source_id WHERE i.published_at >= ? AND (s.kind = 'email' OR s.kind LIKE '%rss' OR s.kind = 'bluesky' OR s.kind = 'insider-news')", [new Date(now.getTime() - 120 * 86400_000).toISOString().slice(0, 10)])) as { id: number; text: string }[];
  const heads = env.STATS_DB ? (await env.STATS_DB.prepare("SELECT name, team_espn_id t FROM coaches").all<{ name: string; t: string }>()).results : [];
  const found: Found[] = [...heads.map((h) => ({ name: h.name, role: "C", birth: null, proof: `https://www.espn.com/nba/team/roster/_/id/${h.t}`, why: "head coach on ESPN's team page" })), ...pickWriters(texts, new Set(heard.map(nameNorm)))];
  const done = new Set(found.map((f) => nameNorm(f.name))), ask = heard.filter((n) => !done.has(nameNorm(n)) && !refuse({ name: n }, ix));
  for (const [name, all] of await askWikidata(ask, get)) { const p = pickWiki(all); if (p) found.push({ name, role: p.role, birth: p.w.birth, proof: "wikidata:" + p.w.id, why: p.why }); }
  const add: Found[] = [], refused: string[] = [], seen = new Set<string>();
  for (const f of found) { const k = bareOf(nameNorm(f.name)); if (seen.has(k)) continue; seen.add(k); const no = refuse(f, ix); if (!no) add.push(f); else if (!/on the list/.test(no)) refused.push(`${f.name}: ${no}`); }
  return { at: now.toISOString(), asked: ask.length, add, refused };
}
