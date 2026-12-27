import type { Env } from "./ingest";
export interface BigStory { id: string; title: string; size: number; standing: "confirmed" | "reported" | "talk"; kind: string; firstAt: string; itemIds: number[]; court: "on" | "off" }
export async function bigStories(_env: Env, _from: Date, _to: Date): Promise<BigStory[]> { return []; }
