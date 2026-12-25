import { backupTick, type Env } from "./backup";
import { restoreTick } from "./restore";

export default {
  async scheduled(_c: ScheduledController, env: Env): Promise<void> {
    const part = async (name: string, f: () => Promise<unknown>) => { try { const r = await f(); if (Array.isArray(r) ? r.length : r) console.log(name, JSON.stringify(r)); } catch (e) { console.error(`${name} failed:`, e); } };
    await part("backup", () => backupTick(env));
    await part("restore", () => restoreTick(env));
  },
} satisfies ExportedHandler<Env>;
