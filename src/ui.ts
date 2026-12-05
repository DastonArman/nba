export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "never";

const CSS = `
:root{color-scheme:light dark;--bg:#fafaf7;--fg:#1d1d1b;--mut:#6b6b66;--line:#e4e3dc;--acc:#b4441c;--ac2:#2f5f8f}
@media(prefers-color-scheme:dark){:root{--bg:#161614;--fg:#ecebe5;--mut:#9a9990;--line:#2e2e2a;--acc:#e8825a;--ac2:#8db4dc}}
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
.sum{margin:28px 0 36px;padding:0;list-style:none}
.sum li{font-size:19px;line-height:1.5;padding:0 0 14px 18px;position:relative;margin-bottom:14px;border-bottom:1px solid var(--line)}
.sum li:last-child{border:0}.sum li:before{content:"";position:absolute;left:0;top:.7em;width:7px;height:7px;border-radius:50%;background:var(--ac2)}
.sum li.split:before{background:transparent;border:2px solid var(--ac2)}
a.c{font:600 11px system-ui,sans-serif;color:var(--ac2);text-decoration:none;vertical-align:super;margin-left:3px}
.grp{margin-bottom:26px}h3{font:600 15px system-ui,sans-serif;margin:0 0 4px}h3 span{font-weight:400;color:var(--mut)}
.ev{padding:4px 0 4px 14px;border-left:2px solid var(--line);margin:12px 0}.ev:target{border-left-color:var(--ac2)}
.ev blockquote{margin:0 0 4px;padding:0;border:0;font-size:16px}.ev .m{font:13px system-ui,sans-serif;color:var(--mut)}
.ev .n{font-weight:600;font-size:11px;color:var(--ac2);margin-right:6px}
details{margin:6px 0 0;font:13px system-ui,sans-serif;color:var(--mut)}summary{cursor:pointer}details .ev blockquote{font-size:15px;color:var(--mut)}
.foot{font:12px/1.5 system-ui,sans-serif;color:var(--mut);border-top:1px solid var(--line);padding-top:14px;margin-top:32px}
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
