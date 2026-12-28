/**
 * Visitors may read answers, not the paid shows behind them. This cuts any stretch of a visitor's answer that repeats a passage word for word:
 * at most MAX_RUN words in a row, and at most MAX_TOTAL such words in one answer. It works on the finished words, so no prompt can talk it out of it.
 */
const SEED = 8, MAX_RUN = 25, MAX_TOTAL = 120;
const WORD = /[\p{L}\p{N}]+/gu;
const words = (s: string) => [...s.matchAll(WORD)].map((m) => ({ w: m[0].toLowerCase(), at: m.index!, end: m.index! + m[0].length }));

export function quoteLimiter(passages: string[]) {
  const corpus = passages.map((p) => ` ${words(p).map((x) => x.w).join(" ")} `).join("\n");
  /** `used` counts copied words so far in this answer. */
  return (text: string, state: { used: number }): string => {
    const T = words(text); let out = "", from = 0, i = 0;
    const has = (a: number, b: number) => corpus.includes(` ${T.slice(a, b).map((x) => x.w).join(" ")} `);
    while (i + SEED <= T.length) {
      if (!has(i, i + SEED)) { i++; continue; }
      let j = i + SEED; while (j < T.length && has(i, j + 1)) j++;
      const keep = Math.max(0, Math.min(j - i, MAX_RUN, MAX_TOTAL - state.used)); state.used += keep;
      if (keep < j - i) { out += text.slice(from, keep ? T[i + keep - 1].end : T[i].at) + "…"; from = T[j - 1].end + (/[.,;]/.test(text[T[j - 1].end] ?? "") ? 1 : 0); }
      i = j;
    }
    return out + text.slice(from);
  };
}

type Ev = Record<string, unknown>;
/** Sits between a visitor's run and their screen: text goes out a finished line at a time, after the cut; sources go out as show, speaker and date only. */
export function visitorGuard(send: (o: Ev) => void) {
  let cut: ReturnType<typeof quoteLimiter> | null = null, buf = "", state = { used: 0 };
  const whole = (t: string) => (cut ? cut(t, { used: 0 }) : t);
  return {
    /** Called as soon as the passages are known. Before that, no text is sent at all. */
    passages(p: string[]) { cut = quoteLimiter(p); },
    whole,
    send(o: Ev) {
      if (o.t === "text") {
        buf += String(o.d); const at = buf.lastIndexOf("\n");
        if (cut && at >= 0) { const line = buf.slice(0, at + 1); buf = buf.slice(at + 1); send({ t: "text", d: cut(line, state) }); }
      } else if (o.t === "fix") { buf = ""; state = { used: 0 }; send({ t: "fix", d: whole(String(o.d)) }); }
      else if (o.t === "src") send({ t: "src", s: bareSource(o.s as BareIn) });
      else if (o.t === "nuggets") return; // the "found so far" lines are a show's own words, up to 90 of them, and would not count toward the limit above
      else send(o);
    },
  };
}
interface BareIn { n?: number; show?: string | null; speaker?: string | null; date?: string | null }
export const bareSource = (s: BareIn) => ({ n: s.n, show: s.show ?? null, speaker: s.speaker ?? null, date: s.date ?? null });
