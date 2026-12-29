// A private test copy must never reach live data, and must not miss a binding the site uses. Reads wrangler.toml only.
import { experimental_readRawConfig } from "wrangler";
const { rawConfig: c } = experimental_readRawConfig({ config: "wrangler.toml" }), p = c.previews;
/** Bindings a test copy leaves out on purpose, and why. */
const LEFT_OUT = { COPIES: "reads the real backups" };
const KINDS = { d1_databases: ["database_id", "database_name"], r2_buckets: ["bucket_name"], vectorize: ["index_name"], services: ["service"], kv_namespaces: ["id"], queues: ["queue"], hyperdrive: ["id"] };
const bad = [], list = (v) => Array.isArray(v) ? v : v?.bindings ?? v?.producers ?? [];
if (!p) bad.push("no [previews] block");
for (const [kind, ids] of Object.entries(KINDS)) {
  const live = list(c[kind]), test = list(p?.[kind]);
  for (const b of live) if (!LEFT_OUT[b.binding] && !test.some((t) => t.binding === b.binding)) bad.push(`${kind} ${b.binding}: test copies do not have it`);
  for (const t of test) for (const id of ids) if (live.some((b) => b[id] && b[id] === t[id])) bad.push(`${kind} ${t.binding}: test copies would use the live ${t[id]}`);
}
for (const b of c.ratelimits ?? []) { const t = (p?.ratelimits ?? []).find((x) => x.name === b.name); if (!t) bad.push(`ratelimits ${b.name}: test copies do not have it`); else if ((c.ratelimits ?? []).some((x) => x.namespace_id === t.namespace_id)) bad.push(`ratelimits ${b.name}: test copies would share the live counter`); }
for (const b of list(c.durable_objects)) if (!list(p?.durable_objects).some((t) => t.name === b.name)) bad.push(`durable object ${b.name}: test copies do not have it`);
for (const k of ["ai", "version_metadata"]) if (c[k] && !p?.[k]) bad.push(`${k}: test copies do not have it`);
if (p?.vars?.TEST_COPY !== "1") bad.push("TEST_COPY is not set, so a test copy would look like the live site");
for (const b of bad) console.error("FAIL", b);
console.log(bad.length ? `${bad.length} problems` : "test copies: own data, nothing missing");
process.exit(bad.length ? 1 : 0);
