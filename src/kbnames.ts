/** Display labels: transcript speaker/show strings can carry labeler noise ("Daily Dunks (news read)", "Coach Daniel (Daniel Li)", "(audio)"). */
export function cleanSpeaker(v: string | null): string | null {
  if (!v) return v;
  if (/news read/i.test(v)) return "News read";
  const m = v.match(/^(.+?)\s*\((.+)\)$/);
  return m ? m[2].trim() : v.replace(/[()]/g, "").trim();
}
export const cleanShow = (v: string | null) => (v ? v.replace(/\s*\((?:audio|video)\)\s*$/i, "").replace(/\s*\(.+\)$/, "").trim() : v);
export const cleanSrc = <T extends { speaker: string | null; show: string | null }>(s: T): T => ({ ...s, speaker: cleanSpeaker(s.speaker), show: cleanShow(s.show) });
