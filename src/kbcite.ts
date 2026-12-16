/** Ready-made citation line so answers cite show, episode and date without assembling them. */
export function cite(r: { speaker?: string | null; probably?: boolean; show?: string | null; episode?: string | null; published?: string | null }): string {
  const who = r.speaker ? r.speaker + (r.probably ? " (probable speaker)" : "") : "Unknown speaker";
  return `${who}, ${r.show ?? "unknown show"}, "${r.episode ?? "untitled"}", ${String(r.published ?? "").slice(0, 10)}`;
}
export const BLOCK_NOTE = "Topic outlines are machine summaries for finding the right moment. They are NOT quotes: never quote or cite them as what anyone said; open the episode with get_context or quote a hit that has `text`.";
