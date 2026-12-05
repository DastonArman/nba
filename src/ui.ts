export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "never";

const CSS = `
:root{color-scheme:light dark;--bg:#fafaf7;--fg:#1d1d1b;--mut:#6b6b66;--line:#e4e3dc;--acc:#b4441c}
@media(prefers-color-scheme:dark){:root{--bg:#161614;--fg:#ecebe5;--mut:#9a9990;--line:#2e2e2a;--acc:#e8825a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 ui-serif,Georgia,serif}
main{max-width:760px;margin:0 auto;padding:40px 20px 80px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--mut);font-family:system-ui,sans-serif;margin:32px 0 8px}
.sub,.meta,table,footer,input,button{font-family:system-ui,sans-serif}.sub,.meta,footer{color:var(--mut);font-size:13px}
a{color:inherit}a:hover{color:var(--acc)}
table{width:100%;border-collapse:collapse;font-size:14px}th{text-align:left;font-weight:500;color:var(--mut);font-size:12px}
td,th{padding:7px 8px 7px 0;border-bottom:1px solid var(--line)}td.n,th.n{text-align:right}
form.s{display:flex;gap:8px;margin:20px 0 0}input[type=text],input[type=password]{flex:1;padding:10px 12px;font-size:15px;border:1px solid var(--line);border-radius:8px;background:transparent;color:inherit}
button{padding:10px 16px;border:0;border-radius:8px;background:var(--fg);color:var(--bg);font-size:14px;cursor:pointer}
.item{padding:12px 0;border-bottom:1px solid var(--line)}.item a.t{font-size:17px;text-decoration:none}
.snip{font-size:14px;color:var(--mut);margin-top:4px}mark{background:#f3d9a4;color:#000;border-radius:2px}
.nav{display:flex;gap:16px;font:14px system-ui,sans-serif;margin-bottom:28px}.nav a{text-decoration:none;color:var(--mut)}.nav a.on{color:var(--fg);font-weight:600}
blockquote{margin:8px 0 0;padding-left:12px;border-left:3px solid var(--line);font-size:15px}.claim{padding:14px 0;border-bottom:1px solid var(--line)}.none{padding:16px;border:1px solid var(--line);border-radius:8px}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:#3f8f5f}.dot.w{background:var(--acc)}.scroll{overflow-x:auto}
.body{white-space:pre-wrap;font-size:16px}.warn{color:var(--acc)}footer{margin-top:40px}`;

export const nav = (on: "ask" | "library") =>
  `<div class="nav"><a href="/" class="${on === "ask" ? "on" : ""}">Ask</a><a href="/library" class="${on === "library" ? "on" : ""}">Library</a></div>`;

export const page = (title: string, inner: string) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body><main>${inner}</main></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );

export const loginPage = (err = "") =>
  page("Sign in", `<h1>NBA library</h1><p class="sub">Private.</p>
<form class="s" method="post" action="/login"><input type="password" name="pw" placeholder="Password" autofocus required><button>Sign in</button></form>
${err ? `<p class="warn">${esc(err)}</p>` : ""}`);
