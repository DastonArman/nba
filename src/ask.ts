const STOP = new Set(("what who whom whose which when where why how does did do doing done is are was were be been being has have had having " +
  "the and for with about from that this these those there their they them his her its you your our can could would should will just " +
  "think thinks thought thoughts people say says said saying talk talking lately recently season seasons year years new any some " +
  "tell give show me us all more most much many very really also than then into out over under up down off on in at by of to an a it as or if but not").split(" "));
const ALIASES: Record<string, string[]> = { wemby: ["wembanyama"], kd: ["durant"], giannis: ["antetokounmpo"], jokic: ["jokić"], luka: ["doncic", "dončić"] };

export function searchTerms(q: string): string[] {
  const out = new Set<string>();
  for (const w of q.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []) {
    const t = w.replace(/'s$/, "");
    if (t.length < 3 || STOP.has(t)) continue;
    out.add(t);
    for (const a of ALIASES[t] ?? []) out.add(a);
  }
  return [...out].slice(0, 12);
}
