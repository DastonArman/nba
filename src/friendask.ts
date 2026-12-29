/**
 * Finished answers on Ask for a friend with no account (his pick "Box on top, answers under it", Dec 29 2026): he wants a friend to see that Ask is "highly intentionally curated" before asking anything.
 * Saved as a list, newest first, in `kb_report` key `ask:friends`; opening the page reads that one row. What puts one in it is src/friendfill.ts, one a day; until there are two, Ask looks as it always has.
 * An answer is one `chat_runs` row, opened by its public link (src/share.ts). Never add one a person asked without his say. The names are the experts in the answer, from their shows: never worded as if they take part here.
 */
import { shareSig } from "./auth";
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { poster } from "./playerart";
import { esc, typo } from "./ui";
import type { Poster } from "./welcome";

export interface FriendAnswer {
  /** chat_runs id */ run: number; /** YYYY-MM-DD it was answered */ day: string; q: string; /** the answer in a few words */ a: string;
  /** what each expert has said, in our words */ takes: { name: string; says: string }[]; /** when they said it, if news came after */ note: string; pid: number | null; team: string;
}
export type FriendRow = FriendAnswer & { href: string };
export const KEY = "ask:friends";
const DAYS = 7, MOST = 6;
/** Fewer than this looks like leftovers, not a page. */
const FEWEST = 2;

/** The ones worth showing now, with their links. None when answers can't be opened without a login, or until the switch is `on` (src/friendfill.ts). */
export async function friendAnswers(env: Env, now = new Date()): Promise<FriendRow[]> {
  const [r, open, sw] = await Promise.all([env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), getSetting(env, "chat_share"), getSetting(env, "ask_friends")]); if (!r || open !== "public" || sw !== "on") return [];
  const since = new Date(+now - DAYS * 86400_000).toISOString().slice(0, 10), l = (JSON.parse(r.value) as FriendAnswer[]).filter((x) => x.day >= since).sort((a, b) => b.day.localeCompare(a.day)).slice(0, MOST);
  return Promise.all(l.map(async (x) => ({ ...x, href: `/s/${x.run}-${await shareSig(env.SESSION_SECRET, x.run)}` })));
}
export const enough = (l: FriendRow[]) => l.length >= FEWEST;

export const friendList = (l: FriendRow[]): string => `<div id="done"><h2>What analysts Daston trusts have said</h2>${l.map((x) => `<a href="${esc(x.href)}">${poster({ pid: x.pid, team: x.team }, 64, true, true)}<span><b>${typo(x.q)}</b>${x.takes.length ? `<small>${esc(x.takes.slice(0, 2).map((t) => t.name).join(", "))}</small>` : ""}</span></a>`).join("")}</div>`;
/** The box is the same one, shorter, so two answers show under it. */
export const FRIEND_CSS = `#new.fr #f{height:236px;min-height:0}.fr .tx{height:88px}#done{margin-top:4px}#done a{display:flex;align-items:center;gap:14px;padding:15px 0;border-top:1px solid var(--line);color:inherit;text-decoration:none}#done h2+a{border-top:0}#done .st{display:block;flex:none}#done span{flex:1;min-width:0}#done b{display:block;font-size:22px;line-height:1.14;letter-spacing:-.03em;text-wrap:balance}#done small{display:block;margin-top:5px;font-size:16px;line-height:1.3;color:var(--mut)}@media(max-width:360px){.fr #q,.fr #gh{font-size:min(var(--fs),28px)}}`;

/** The newest one as the welcome's poster. */
export function askPoster(l: FriendRow[]): Poster | null {
  const x = l.find((r) => r.takes.length >= 2); if (!x) return null;
  return { tag: "Ask your own", q: x.q, a: x.a, pid: x.pid, team: x.team, href: x.href, piece: { kind: "takes", takes: x.takes.slice(0, 3), note: x.note } };
}
