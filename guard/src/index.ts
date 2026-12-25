import { WorkerEntrypoint } from "cloudflare:workers";
import { backupTick, base, days, DATABASES, type Env } from "./backup";
import { restoreTick } from "./restore";
import { tail, watchTick } from "./watch";

export default {
  async scheduled(_c: ScheduledController, env: Env): Promise<void> {
    const part = async (name: string, f: () => Promise<unknown>) => { try { const r = await f(); if (Array.isArray(r) ? r.length : r) console.log(name, JSON.stringify(r)); } catch (e) { console.error(`${name} failed:`, e); } };
    await part("watch", () => watchTick(env));   // first: it takes a second, the others can take minutes
    await part("backup", () => backupTick(env));
    await part("restore", () => restoreTick(env));
  },
  tail: (events: TraceItem[], env: Env) => tail(events, env),
} satisfies ExportedHandler<Env>;

/** What the site may do with the backups: read the newest finished one, for the weekly copy to the Mac. It cannot change or delete anything. */
export class Copies extends WorkerEntrypoint<Env> {
  async list(): Promise<{ key: string; size: number }[]> {
    const out: { key: string; size: number }[] = [];
    for (const db of Object.keys(DATABASES)) {
      const day = (await days(this.env.BACKUPS, db)).pop();
      if (!day) continue;
      let cursor: string | undefined;
      do { const r = await this.env.BACKUPS.list({ prefix: base(db, day), cursor }); out.push(...r.objects.map((o) => ({ key: o.key, size: o.size }))); cursor = r.truncated ? r.cursor : undefined; } while (cursor);
    }
    return out;
  }
  async file(key: string): Promise<ReadableStream | null> { return key.startsWith("db/") ? (await this.env.BACKUPS.get(key))?.body ?? null : null; }
}
