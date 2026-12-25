import { backupTick, type Env } from "./backup";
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
