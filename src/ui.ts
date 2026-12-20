import { USERS } from "./auth";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "never";

/** Calm mid-century: warm paper, teal ink accent, mustard highlight, serif headings, generous rounding. */
const CSS = `
:root{color-scheme:light dark;--bg:#f3eee3;--card:#fbf8f1;--fg:#2a2824;--mut:#6f6a5f;--line:#ddd5c4;--acc:#2f6b66;--acc2:#c4811c;--warn:#b4502d;--chip:#e6efec}
@media(prefers-color-scheme:dark){:root{--bg:#191815;--card:#211f1b;--fg:#ebe7dc;--mut:#9d978a;--line:#34312a;--acc:#6fb3aa;--acc2:#e0a54a;--warn:#e8825a;--chip:#25332f}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{overflow-wrap:anywhere;margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,sans-serif}
main{max-width:720px;margin:0 auto;padding:22px 18px 90px}
h1,h2.serif{font:600 26px/1.2 ui-serif,Georgia,serif;margin:0 0 4px;letter-spacing:-.01em}
h1{font-size:24px}h2{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);margin:30px 0 8px;font-weight:600}
.sub,.meta,footer{color:var(--mut);font-size:13px}
a{color:inherit}a:hover{color:var(--acc)}
table{width:100%;border-collapse:collapse;font-size:14px}th{text-align:left;font-weight:500;color:var(--mut);font-size:12px}
td,th{padding:7px 8px 7px 0;border-bottom:1px solid var(--line)}td.n,th.n{text-align:right}
form.s{display:flex;gap:8px;margin:18px 0 0}
input[type=text],input[type=password],select,textarea{width:100%;padding:11px 13px;font:inherit;font-size:16px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:inherit}
textarea{resize:vertical;min-height:58px}
button,.btn{padding:10px 18px;border:0;border-radius:999px;background:var(--acc);color:var(--bg);font:600 14px system-ui;cursor:pointer;text-decoration:none;display:inline-block}
button.ghost,.btn.ghost{background:transparent;color:var(--acc);border:1px solid var(--line)}button:disabled{opacity:.5;cursor:default}
.item{padding:12px 0;border-bottom:1px solid var(--line)}.item a.t{font-size:17px;text-decoration:none}
.snip{font-size:14px;color:var(--mut);margin-top:4px}mark{background:#f3d9a4;color:#000;border-radius:2px}
.nav{display:flex;align-items:center;gap:16px;font:14px system-ui;margin-bottom:26px;overflow-x:auto}.nav a{text-decoration:none;color:var(--mut);white-space:nowrap;overflow-wrap:normal}.nav a.on{color:var(--fg);font-weight:600}
.nav .mk{width:14px;height:14px;border-radius:50%;background:var(--acc2);box-shadow:7px 0 0 -2px var(--acc);margin-right:10px}.nav .sp{flex:1}
blockquote{margin:6px 0 0;padding-left:12px;border-left:3px solid var(--acc2);font-size:14px;color:var(--mut)}.claim{padding:14px 0;border-bottom:1px solid var(--line)}.none{padding:16px;border:1px solid var(--line);border-radius:12px}
.scroll{overflow-x:auto}.body{white-space:pre-wrap}.warn{color:var(--warn)}footer{margin-top:40px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px 18px;margin:14px 0}
.who{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--mut);margin-bottom:6px}
.tag{padding:2px 9px;border-radius:999px;background:var(--chip);color:var(--acc);font-weight:600;font-size:12px}.tag.d2{background:#f3e3c4;color:#8a5a0c}
.q{font:600 19px/1.3 ui-serif,Georgia,serif;margin:0 0 10px}
.ans h3{font:600 12px system-ui;letter-spacing:.08em;text-transform:uppercase;color:var(--acc);margin:18px 0 6px}.ans .tw{overflow-x:auto;margin:6px 0 12px}.ans table{font-size:13px;min-width:480px}.ans th{padding-right:10px}.ans p{margin:0 0 10px}.ans ul{margin:0 0 10px;padding-left:20px}.ans li{margin:3px 0}
.chip{display:inline-block;font:12px/1.5 system-ui;padding:0 8px;margin:0 2px;border-radius:999px;background:var(--chip);color:var(--acc);text-decoration:none;white-space:nowrap;vertical-align:1px}
.chip:hover{background:var(--acc);color:var(--bg)}
.card{min-width:0;overflow:hidden}.stat{font-size:13px;color:var(--mut);min-height:18px}
details.srcs{margin-top:10px;font-size:13px}details.srcs summary{cursor:pointer;color:var(--mut)}details.srcs li{margin:12px 0;list-style:none}details.srcs a.open{display:inline-block;margin-top:6px;font-size:12px;color:var(--acc)}details.srcs ul{padding-left:0}
.acts{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
.row{display:flex;gap:8px;margin-top:8px;align-items:center}.row select{width:auto;padding:8px 12px;font-size:14px}.row .sp{flex:1}
.hist a{display:block;text-decoration:none;padding:12px 0;border-bottom:1px solid var(--line)}.hist .t{font:600 16px/1.35 ui-serif,Georgia,serif}
.starters{display:flex;flex-direction:column;gap:8px;margin-top:16px;align-items:flex-start}.starters button.st{text-align:left;font-weight:500;border-radius:14px}
.pick{display:flex;gap:8px;margin:10px 0}.pick label{flex:1;text-align:center;padding:10px;border:1px solid var(--line);border-radius:12px;cursor:pointer;background:var(--card)}
.pick input{display:none}.pick input:checked+span{color:var(--acc);font-weight:700}.pick label:has(input:checked){border-color:var(--acc)}`;

export const nav = (on: "ask" | "games" | "explore" | "history" | "library" | "account") =>
  `<div class="nav"><span class="mk"></span><a href="/" class="${on === "ask" ? "on" : ""}">Ask</a><a href="/games" class="${on === "games" ? "on" : ""}">Games</a><a href="/explore" class="${on === "explore" ? "on" : ""}">Explore</a><a href="/history" class="${on === "history" ? "on" : ""}">History</a><a href="/library" class="${on === "library" ? "on" : ""}">Library</a><span class="sp"></span><a href="/account" class="${on === "account" ? "on" : ""}">Account</a></div>`;

export const page = (title: string, inner: string, extra: { script?: string; css?: string } = {}) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}${extra.css ?? ""}</style></head><body><main>${inner}</main>${extra.script ? `<script>${extra.script}</script>` : ""}</body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );

export const loginPage = (err = "") =>
  page("Sign in", `<h1>NBA</h1><p class="sub">Private.</p>
<form method="post" action="/login"><div class="pick">${USERS.map((u, i) => `<label><input type="radio" name="user" value="${u.id}" ${i === 0 ? "checked" : ""}><span>${u.name}</span></label>`).join("")}</div>
<input type="password" name="pw" placeholder="Password" autofocus required><div class="row"><button>Sign in</button></div></form>
${err ? `<p class="warn">${esc(err)}</p>` : ""}`);
