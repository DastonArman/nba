// Runs before every deploy (wrangler.toml [build]). On Cloudflare's build machine a failed typecheck or test stops the deploy and the site keeps running the last good version.
// Locally (wrangler dev) it does nothing.
import { spawnSync } from "node:child_process";
if (!process.env.WORKERS_CI) process.exit(0);
for (const args of [["run", "typecheck"], ["test"]]) {
  const r = spawnSync("npm", args, { stdio: "inherit" });
  if (r.status !== 0) { console.error(`Not deployed: npm ${args.join(" ")} failed.`); process.exit(1); }
}
