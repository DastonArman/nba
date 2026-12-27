import { USERS } from "./auth";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "never";

/** Site look (Dec 22, Daston's pick X1 + R1): stone page, off-white reading surfaces, walnut for structure only,
 * dark brown for tonight's facts, gray for context, team colors only for teams, red (--call) only for a judgment call. */
const CSS = `
:root{color-scheme:light;--bg:#e6e2d9;--card:#fbfaf7;--fg:#2b2520;--mut:#6e655c;--line:#d3ccbf;--acc:#3b2f26;--acc2:#3b2f26;--call:#b3301f;--warn:#b3301f;--live:#3b2f26;--chip:#efebe3}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{overflow-wrap:anywhere;margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 "Helvetica Neue",Arial,system-ui,sans-serif}
main{max-width:720px;margin:0 auto;padding:22px 18px 90px}
h1,h2.serif{font:700 26px/1.2 Georgia,ui-serif,serif;margin:0 0 4px;letter-spacing:-.01em}
h1{font-size:24px}h2{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--acc);margin:30px 0 8px;font-weight:700}
.sub,.meta,footer{color:var(--mut);font-size:13px}
a{color:inherit}a:hover{color:var(--acc);text-decoration-thickness:2px}
table{width:100%;border-collapse:collapse;font-size:14px}th{text-align:left;font-weight:500;color:var(--mut);font-size:12px}
td,th{padding:7px 8px 7px 0;border-bottom:1px solid var(--line)}td.n,th.n{text-align:right}
form.s{display:flex;gap:8px;margin:18px 0 0}
input[type=text],input[type=password],select,textarea{width:100%;padding:11px 13px;font:inherit;font-size:16px;border:1px solid var(--acc);border-radius:2px;background:var(--card);color:inherit}
textarea{resize:vertical;min-height:58px}
button,.btn{padding:10px 18px;border:0;border-radius:2px;background:var(--acc);color:#fff;font:700 14px "Helvetica Neue",Arial,system-ui;letter-spacing:.02em;cursor:pointer;text-decoration:none;display:inline-block}
button,.btn,.chip,.tag,.tvc,.wt,.op{white-space:nowrap;overflow-wrap:normal;word-break:normal;flex:none}
button.ghost,.btn.ghost{background:transparent;color:var(--acc);border:1px solid var(--line)}button:disabled{opacity:.5;cursor:default}
.item{padding:12px 0;border-bottom:1px solid var(--line)}.item a.t{font-size:17px;text-decoration:none}
.snip{font-size:14px;color:var(--mut);margin-top:4px}mark{background:#e9dfc9;color:inherit;border-radius:0}
.nav{display:flex;align-items:center;gap:16px;font:600 13px "Helvetica Neue",Arial,system-ui;letter-spacing:.04em;text-transform:uppercase;margin-bottom:26px;overflow-x:auto}.nav a{text-decoration:none;color:var(--mut);white-space:nowrap;overflow-wrap:normal}.nav a.on{color:var(--fg);font-weight:600}
.nav .mk{flex:none;width:14px;height:14px;border-radius:0;background:var(--acc);margin-right:4px}.nav .sp{flex:1}@media(max-width:420px){.nav{gap:11px}}
blockquote{margin:6px 0 0;padding-left:12px;border-left:3px solid var(--line);font-size:14px;color:var(--mut)}.claim{padding:14px 0;border-bottom:1px solid var(--line)}.none{padding:16px;border:1px solid var(--line);border-radius:2px;background:var(--card)}
.scroll{overflow-x:auto}.body{white-space:pre-wrap}.warn{color:var(--warn)}footer{margin-top:40px}
.card{background:var(--card);border:1px solid var(--line);border-top:3px solid var(--acc);border-radius:0;padding:16px 18px;margin:14px 0}
.who{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--mut);margin-bottom:6px}
.shr{margin:-13px -14px -13px auto;padding:13px 14px;background:none;color:var(--mut);line-height:0;border-radius:0;-webkit-tap-highlight-color:transparent}.cp{margin-left:auto;align-self:center;font-size:12px;color:var(--mut)}.cp+.shr{margin-left:0}.shr:hover{color:var(--acc)}.shr svg{width:18px;height:18px;display:block}
.tag{padding:1px 6px;border-radius:0;background:none;border:1px solid var(--line);color:var(--fg);font-weight:700;font-size:11px;letter-spacing:.05em;text-transform:uppercase}.tag.d2{color:var(--mut)}.tag:empty{display:none}
.q{font:700 19px/1.3 Georgia,ui-serif,serif;margin:0 0 10px}
.ans h3{font:700 18px/1.3 "Helvetica Neue",Arial,system-ui;color:var(--fg);margin:18px 0 6px}.ans .tw{overflow-x:auto;margin:6px 0 12px}.ans table{font-size:13px;min-width:480px}.ans th{padding-right:10px}.ans p{margin:0 0 10px}.ans ul{margin:0 0 10px;padding-left:20px}.ans li{margin:7px 0;line-height:1.45}
.chip{display:inline-block;font:12px/1.5 "Helvetica Neue",Arial,system-ui;padding:0 6px;margin:0 2px;border-radius:0;background:var(--chip);color:var(--fg);text-decoration:none;white-space:nowrap;vertical-align:1px}
.chip:hover{background:var(--acc);color:#fff}
.card{min-width:0;overflow:hidden}.stat{font-size:13px;color:var(--mut);min-height:18px}
details.srcs{margin-top:10px;font-size:13px}details.srcs summary{cursor:pointer;color:var(--mut)}details.srcs li{margin:12px 0;list-style:none}details.srcs a.open{display:inline-block;margin-top:6px;font-size:12px;color:var(--acc)}details.srcs ul{padding-left:0}
.acts{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
.row{display:flex;gap:8px;margin-top:8px;align-items:center}.row select{width:auto;padding:8px 12px;font-size:14px}.row .sp{flex:1}
.hist a{display:block;text-decoration:none;padding:12px 0;border-bottom:1px solid var(--line)}.hist .t{font:700 16px/1.35 Georgia,ui-serif,serif}
.starters{display:flex;flex-direction:column;gap:8px;margin-top:16px;align-items:flex-start}.starters button.st{text-align:left;font-weight:500;border-radius:2px;background:var(--card);color:var(--fg);border:1px solid var(--line)}
.pick{display:flex;gap:8px;margin:10px 0}.pick label{flex:1;text-align:center;padding:10px;border:1px solid var(--line);border-radius:2px;cursor:pointer;background:var(--card)}
.pick input{display:none}.pick input:checked+span{color:var(--acc);font-weight:700}.pick label:has(input:checked){border-color:var(--acc)}`;

export const nav = (on: "ask" | "brief" | "games" | "history" | "account" | "none") =>
  `<div class="nav"><span class="mk"></span><a href="/" class="${on === "ask" ? "on" : ""}">Ask</a><a href="/brief" class="${on === "brief" ? "on" : ""}">Brief</a><a href="/games" class="${on === "games" ? "on" : ""}">Games</a><a href="/history" class="${on === "history" ? "on" : ""}">History</a><span class="sp"></span><a href="/account" class="${on === "account" ? "on" : ""}">Account</a></div>`;

/** Id of the deployed version, set per request. Pages carry it so an open page can tell when a newer one is live. */
export const build = { id: "dev", test: false };

export const page = (title: string, inner: string, extra: { script?: string; css?: string; head?: string } = {}) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="build" content="${esc(build.id)}"><title>${build.test ? "[Test] " : ""}${esc(title)}</title>${extra.head ?? ""}<style>${CSS}${extra.css ?? ""}</style></head><body><main>${inner}</main>${extra.script ? `<script>${extra.script}</script>` : ""}</body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );

export const loginPage = (err = "", open = false) =>
  page("Sign in", `<h1>NBA</h1><p class="sub">${open ? `For Daston and Deanna. <a href="/">Everyone else can go straight in.</a>` : "Private."}</p>
<form method="post" action="/login"><div class="pick">${USERS.map((u, i) => `<label><input type="radio" name="user" value="${u.id}" ${i === 0 ? "checked" : ""}><span>${u.name}</span></label>`).join("")}</div>
<input type="password" name="pw" placeholder="Password" autofocus required><div class="row"><button>Sign in</button></div></form>
${err ? `<p class="warn">${esc(err)}</p>` : ""}`);
