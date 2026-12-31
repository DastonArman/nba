/**
 * The Account pages: Daston's and Deanna's, and a friend's. His pick "Build the rest as drawn" (Dec 29 2026): one short list, each row a page of its own.
 * Every change is a POST and asks who is signed in, never the form. Nothing here is reachable without a sign-in: src/index.ts sends the two of them, src/visitor.ts a friend.
 */
import { accessMode, cameThrough, DOOR, googleMode } from "./access";
import { ALERT_CSS, alertPanel } from "./alerts";
import { checkLogin, endEverything, endOne, endOthers, endSession, offerOf, passwordOn, setPassword, signIns, startSession, stopPassword, TOO_MANY, USERS, userById, type SignIn } from "./auth";
import { googleReady, start } from "./google";
import { linkOf } from "./homelink";
import type { Env } from "./ingest";
import { linkForm, NOPASS_JS, offForm } from "./nopass";
import { appsOf, disconnect, type App } from "./connect";
import { block, erase, everyone, friendsPages, letIn, linkPath, makeLink, openLinks, personById, questionsOf, SEATS, stopLink, waiting, type Friend, type Link, type Person } from "./people";
import { bodyOf, FACE_JS, faceAccount, faceAsk, faceCheck, faceName, faceSite, facesOf, proven, type Passkey } from "./passkey";
import { WIDE_CSS } from "./signin";
import { starsRoute } from "./mystars";
import { back, emptyPage, esc, goRows, nav, page } from "./ui";

const CSS = `${WIDE_CSS}.acl{margin-top:22px}.acl+.acl{margin-top:36px}.er>span:first-child{flex:none}.er .v{margin-left:auto;margin-right:10px;padding-left:12px;color:var(--mut)}.er .v.n{color:var(--fg);font-weight:600}.er.pl:after{display:none}.er.dl{color:var(--warn)}.acl>.er:last-of-type,.rows>:last-child{border-bottom:1px solid var(--line)}
.rw{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:64px;padding:8px 0;border-top:1px solid var(--line);font-size:16px;text-decoration:none}.rw>span{min-width:0}.rw b{font-weight:600}.rw small{display:block;font-size:14px;color:var(--mut);margin-top:1px}.rw [data-send]{width:92px;padding:0}.rw form,.rw .bs{display:flex;gap:8px;flex:none;margin:0}a.rw:after{content:"";flex:none;width:8px;height:8px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:5px}a.rw:active{opacity:.55}
.sb{min-height:44px;padding:0 18px}.sb.lt{background:var(--pale);color:var(--fg)}.sb:active{opacity:.6}.rows{margin:22px 0 10px}
.st{display:flex;align-items:center;justify-content:space-between;margin:18px 0 10px}.st button{width:56px;height:56px;border-radius:28px;padding:0;background:var(--pale);color:var(--fg);font-size:28px;font-weight:400;line-height:1}.st span{text-align:center;font-size:16px;color:var(--mut)}.st b{display:block;font-size:44px;line-height:1;letter-spacing:-.04em;color:var(--fg)}
.pf .fine{min-height:40px}.pf input[type=password]{height:52px;border-radius:16px;margin-top:12px}.qq{border-top:1px solid var(--line);padding:14px 0;line-height:1.4}.qq small{display:block;color:var(--mut);font-size:14px;margin-top:2px}.big{font-size:18px;color:var(--body);margin:6px 0 10px}`;
const show = (title: string, up: string, body: string, more: { script?: string; css?: string } = {}) => page(title, `${nav("none")}${up === "/" ? back(up, "Back").replace("<a ", "<a data-any ") : back(up, "Back")}<h1>${esc(title)}</h1>${body}`, { css: CSS + (more.css ?? ""), script: more.script });
const row = (href: string, label: string, v = "", loud = false, id = "") => `<a class="er" href="${href}"><span>${label}</span><span class="v${loud ? " n" : ""}"${id ? ` id="${id}"` : ""}>${esc(v)}</span></a>`;
const OUT = `<a class="er pl" href="/logout">Sign out</a>`;
const sheet = (button: string, card: string) => `${button}<template>${card}</template>`;
const post = (action: string, fields: Record<string, string>, buttons: string) => `<form method="post" action="${action}">${Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join("")}${buttons}</form>`;
/** The way back is the black one and stands on top, what can't be taken back is gray under it (his pick of the box, Dec 31 2026). */
const keep = (words: string) => `<button type="button" class="wd" data-shut>${words}</button>`;
const shut = (words: string) => `<button type="button" class="wd lt" data-shut>${words}</button>`;
/** "Keep" closes its card. */
const SHUT_JS = `when(document,"click",e=>{if(e.target.closest?.("[data-shut]"))document.querySelector("#sheet .grab").click()});`;

/** A day begins at 6 AM in New York here, as on every page (`nightOf` in src/live.ts). */
const dayOf = (t: number) => new Date(t * 1000 - 6 * 3600_000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const ny = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t * 1000).toLocaleString("en-US", { ...o, timeZone: "America/New_York" });
/** "today", "yesterday", "Dec 12". */
export const dayWord = (t: number, now = Date.now() / 1000) => (dayOf(t) >= dayOf(now) ? "today" : dayOf(t) === dayOf(now - 86400) ? "yesterday" : ny(t, { month: "short", day: "numeric" }));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const askedWords = (f: Pick<Friend, "asked" | "week">) => (f.week ? `${plural(f.week, "question")} this week` : f.asked ? "No questions this week" : "No questions yet");
/** "Sam wants to join", kept with the dot on Daston's account button on home. "" when nobody is waiting. */
export const askersLine = (names: string[]) => (!names.length ? "" : names.length === 1 ? `${names[0].split(" ")[0]} wants to join` : `${names.length} want to join`);
export const askers = async (env: Env) => ((await friendsPages(env)) ? askersLine(await waiting(env)) : "");

/** When someone's Google account was linked, and last used to sign in. */
export interface Linked { made: number; used: number | null }
/** What stands after the "#" when someone comes back from Google (src/google.ts), each as a card. */
const backCards = (g: Linked | "none", other: string) => { const again = `<a class="wd" href="/account/google">Try again</a>`, no = shut("Close"); return Object.entries({
  ok: g !== "none" && g.used ? ["Google is connected", `<p>Sign in with that account from now on.</p><button type="button" class="wd" data-shut>OK</button>`] : ["Google is connected", `<p>Try it once: sign out, then come back in with Google.</p><a class="wd" href="/logout">Sign out and try it</a>${shut("Not now")}`],
  friend: ["That one is a friend’s account", `<p>Pick another Google account. To use this one, sign out, sign in with it, delete that account on its Account page, then try again here.</p><a class="wd" href="/account/google">Pick another</a>${no}`],
  taken: [`That one is ${esc(other)}’s`, `<p>It already signs ${esc(other)} in. Pick your own Google account.</p><a class="wd" href="/account/google">Pick another</a>${no}`],
  again: ["Google wasn’t connected", `<p>Nothing was changed.</p>${again}${no}`],
}).map(([k, [t, c]]) => `<button type="button" id="gb-${k}" data-sheet hidden style="display:none"></button><template><h3>${t}</h3>${c}</template>`).join(""); };
const BACK_JS = `when(document,"click",e=>{if(e.target.closest?.("#sheet [data-shut]"))document.querySelector("#sheet .grab").click()});{const h=/^#google-(ok|friend|taken|again)$/.exec(location.hash);if(h){history.replaceState(history.state,"",location.pathname);document.getElementById("gb-"+h[1]).click()}}`;

// ---- the pages ----
export const accountHtml = (name: string, o: { /** null = no Friends row */ friends: string | null; alerts: boolean; places: number; /** Face ID: what this device calls it, and how many are set up. Null = can't be had here */ face?: { name: string; n: number } | null; /** Google: when it was linked and last used, "none" = not linked. Left out = can't be had here */ google?: Linked | "none"; /** Whether there still is a password */ pw?: boolean; /** Deanna, on Daston's page */ other?: string; /** The new sign-in is ready to be tried on a phone (src/access.ts) */ cf?: boolean }) => show(name, "/", `<div class="acl">${o.friends === null ? "" : row("/account/friends", "Friends", o.friends, true)}${o.alerts ? row("/account/alerts", "Alerts on this phone", "", false, "alv") : ""}${row("/account/stars", "Each team’s stars")}</div><div class="acl">${o.google ? row("/account/google", "Google", o.google === "none" ? "Not connected" : "Connected") : ""}${o.face ? row("/account/face", big(o.face.name), o.face.n ? "On" : "Off") : ""}${o.pw === false ? "" : row("/account/password", "Password")}${row("/account/devices", "Where you’re signed in", plural(o.places, "device"))}${o.cf ? row(`${DOOR}?back=/account`, "Try the Cloudflare sign-in") : ""}${OUT}</div>${o.google ? backCards(o.google, o.other ?? "someone else") : ""}`,
  { script: `${o.alerts ? `window.pushManager?.getSubscription().then(s=>{document.getElementById("alv").textContent=s?"On":"Off"}).catch(()=>{});` : ""}${o.google ? BACK_JS : ""}` });
export const friendAccountHtml = (name: string, asked: number) => show(name, "/", `<div class="acl">${row("/history", "Your questions", String(asked))}${row("/privacy", "Privacy")}${OUT}</div><div class="acl">${sheet(`<button type="button" class="er pl dl" data-sheet aria-haspopup="dialog">Delete account</button>`, `<h3>Delete your account?</h3><p>Your marks and questions are erased. Backup copies are gone within 6 months.</p>${keep("Keep it")}${post("/account/delete", {}, `<button class="wd lt">Delete account</button>`)}`)}</div>`, { script: SHUT_JS });

const rw = (name: string, sub: string, right: string) => `<div class="rw"><span><b>${esc(name)}</b><small>${esc(sub)}</small></span>${right}</div>`;
const tail = (id: string) => id.replace(/^v:f:/, "");
export function friendsHtml(all: Friend[], links: (Link & { url: string })[], now = Date.now() / 1000): Response {
  const by = (s: string) => all.filter((f) => f.state === s), wait = by("waiting"), inn = by("in"), off = by("blocked"), rows = (h: string) => (h ? `<div class="rows">${h}</div>` : "");
  const left = (l: Link) => { const d = Math.max(1, Math.ceil((l.expires_at - now) / 86400)); return `${l.taken} of ${l.seats} joined, ${plural(d, "day")} left`; };
  const body = `${rows(wait.map((f) => rw(f.name, "Wants to join", post(`/account/friends/${tail(f.id)}`, {}, `<button class="sb lt" name="do" value="block">No</button><button class="sb" name="do" value="in">Let in</button>`))).join(""))}
${rows(inn.map((f) => `<a class="rw" href="/account/friends/${tail(f.id)}"><span><b>${esc(f.name)}</b><small>${askedWords(f)}</small></span></a>`).join(""))}
${rows(links.map((l) => rw("Invite link", left(l), `<span class="bs">${post("/account/friends/link", { stop: l.id }, `<button class="sb lt">Stop</button>`)}<button type="button" class="sb lt" data-send="${esc(l.url)}">Send</button></span>`)).join(""))}
${all.length || links.length ? "" : `<p class="big">Send a link, and a friend can mark games and ask questions.</p>`}
${sheet(`<button type="button" class="wd" data-sheet aria-haspopup="dialog">Invite friends</button>`, `<h3>How many can join?</h3><div class="st"><button type="button" data-n="-1" aria-label="Fewer">−</button><span aria-live="polite"><b id="seats">${SEATS.usual}</b><i id="seatw" style="font-style:normal">people</i></span><button type="button" data-n="1" aria-label="More">+</button></div><button type="button" class="wd" id="mk">Send link</button><p class="fine" id="mks" role="status">The link works for 7 days.</p>${shut("Not now")}`)}
${off.length ? `<h2>Removed</h2>${rows(off.map((f) => rw(f.name, "Can’t sign in", post(`/account/friends/${tail(f.id)}`, {}, `<button class="sb lt" name="do" value="in">Let in</button>`))).join(""))}` : ""}`;
  // a link is made first and shared after, so one that was sent always works. If the phone won't open its share sheet that late, the new link's own Send button does it straight from a tap
  const script = `const share=async(url,b)=>{if(!navigator.share){const w=b.dataset.w??=b.textContent;try{await navigator.clipboard.writeText(url);b.textContent="Copied"}catch(e){b.textContent="Failed"}setTimeout(()=>{b.textContent=w},1500);return}try{await navigator.share({url})}catch(e){}};let made=0;
when(document,"click",async e=>{const t=e.target.closest?.("[data-send],[data-n],#mk");if(!t)return;if(t.dataset.send)return share(t.dataset.send,t);const b=document.querySelector("#sheet #seats"),s=document.querySelector("#sheet #mks");
if(t.dataset.n){const n=Math.min(${SEATS.most},Math.max(${SEATS.least},+b.textContent+ +t.dataset.n));b.textContent=n;b.nextElementSibling.textContent=n===1?"person":"people";return}
if(made)return;made=1;t.disabled=true;s.classList.remove("bad");try{const r=await fetch("/account/friends/link",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({seats:+b.textContent})}),j=await r.json().catch(()=>({}));if(!r.ok||!j.url)throw Error(j.error||"That didn’t work. Try again.");await share(j.url,t);location.reload()}catch(x){s.textContent=x instanceof TypeError?"Couldn’t reach the site. Check your signal.":x.message;s.classList.add("bad");made=0;t.disabled=false}});`;
  return show("Friends", "/account", body, { script });
}
export const friendHtml = (p: Person, asked: { question: string; at: number }[], now = Date.now() / 1000) => { const first = esc(p.name.split(" ")[0]); return show(p.name, "/account/friends", `<p class="sub">Joined ${ny(p.at, { month: "short", day: "numeric" })}</p><h2>Questions</h2>${asked.length ? `<div class="rows" style="margin-top:0">${asked.map((q) => `<div class="qq">${esc(q.question)}<small>${dayWord(q.at, now).replace(/^./, (c) => c.toUpperCase())}, ${ny(q.at, { hour: "numeric", minute: "2-digit" })}</small></div>`).join("")}</div>` : `<p class="sub">None yet.</p>`}
${sheet(`<button type="button" class="wd lt" data-sheet aria-haspopup="dialog" style="margin-top:28px">Remove ${first}</button>`, `<h3>Remove ${first}?</h3><p>${first} is signed out right away and can’t come back in with an old invite link.</p>${keep("Keep")}${post(`/account/friends/${tail(p.id)}`, { do: "block" }, `<button class="wd lt">Remove</button>`)}`)}`, { script: SHUT_JS }); };

/** Over a lone password box: why it is there. */
const WHY = `<p class="sub">Type your password, so we know it’s you.</p>`;
/** Which Google account opens this one. `keys` = Face ID is set up, `pw` = there still is a password. */
export function googleHtml(g: Linked | null, keys: boolean, pw: boolean): Response {
  const form = keys || pw ? `${keys ? "" : WHY}${linkForm(keys, g ? "Use another account" : undefined)}` : `<p class="sub">To use another one, <a href="/account/face">set up Face ID</a> first.</p>`;
  return show("Google", "/account", `${g ? `<div class="rows">${rw("Connected", g.used ? `Last used ${dayWord(g.used)}` : `Since ${dayWord(g.made)}, not used yet`, "")}</div><p class="sub">Whoever can open that Google account can sign in here as you.</p>` : `<p class="big">Sign in with your Google account, with nothing to remember.</p>`}${form}`, { script: `${FACE_JS}${NOPASS_JS}` });
}

export function devicesHtml(places: SignIn[], apps: App[], /** How they come back in after signing out everywhere */ ways = "your password"): Response {
  const others = places.filter((p) => !p.here).length;
  const list = places.map((p) => rw(p.device ?? "Another device", p.here ? "This one" : `Last used ${dayWord(p.seen)}`, p.here ? "" : post("/account/devices", { ref: p.ref }, `<button class="sb lt">Sign out</button>`))).join("");
  return show("Where you’re signed in", "/account", `<div class="rows">${list}</div>${others > 1 ? post("/account/devices", { others: "1" }, `<button class="wd lt">Sign out everywhere else</button>`) : ""}${apps.length ? `<h2>Connected apps</h2><div class="rows" style="margin-top:0">${apps.map((a) => rw(`“${a.name}”`, `Connected ${dayWord(a.at)}, last used ${dayWord(a.used)}`, post("/account/devices", { app: a.ref }, `<button class="sb lt">Disconnect</button>`))).join("")}</div>` : ""}${sheet(`<button type="button" class="wd lt" data-sheet aria-haspopup="dialog" style="margin-top:28px">Sign out everywhere</button>`, `<h3>Sign out everywhere?</h3><p>Every phone and app is signed out, this one too, and Face ID is turned off. You come back in with ${ways}.</p>${ways.includes("Google") ? "<p>If someone else got into your Google account, take that back first.</p>" : ""}${keep("Cancel")}${post("/account/everywhere", {}, `<button class="wd lt">Sign out everywhere</button>`)}`)}`, { script: SHUT_JS });
}

export const SAVED = "Saved. Every other phone and connected app was signed out. This one stays.", SAVED_FACE = "Saved. Everything else was signed out, and Face ID needs setting up again.", WRONG = "That’s not the password you use now. Nothing was changed.", SHORT = "Use 8 characters or more.", LONG = "Use 200 characters or fewer.";
/** The answer stands under the boxes and what was typed stays in them, so a mistake in one box doesn't cost the other. Without a script the form still works, and the answer is `msg`. */
export function passwordHtml(me: string, target: { id: string; name: string }, other: { id: string; name: string } | null, msg: { ok: boolean; text: string } | null = null, /** Google and Face ID both work, so it can go */ canStop = false): Response {
  const own = me === target.id, note = own ? "Saving signs you out everywhere else." : `Saving signs ${target.name} out everywhere.`;
  const script = `{const f=document.querySelector(".pf"),s=f.querySelector(".fine"),b=f.querySelector("button"),say=(t,bad)=>{s.textContent=t;s.classList.toggle("bad",bad)};f.addEventListener("submit",async e=>{e.preventDefault();if(b.disabled)return;const n=f.elements.pw.value.length;if(n<8)return say(${JSON.stringify(SHORT)},true);b.disabled=true;
try{const r=await fetch(f.action,{method:"POST",headers:{accept:"application/json"},body:new URLSearchParams(new FormData(f))}),j=await r.json();say(j.text,!j.ok);if(j.ok){f.elements.now.value=f.elements.pw.value="";document.activeElement?.blur()}}catch(x){say("Couldn’t reach the site. Check your signal.",true)}b.disabled=false})}`;
  return show(own ? "Password" : `${target.name}’s password`, own ? "/account" : "/account/password", `<form class="pf" method="post" action="/account/password" novalidate><input type="hidden" name="for" value="${esc(target.id)}"><input type="text" name="username" autocomplete="username" value="${esc(own ? me : target.id)}" hidden>
<input type="password" name="now" placeholder="${own ? "Password you use now" : "Your own password"}" aria-label="${own ? "Password you use now" : "Your own password"}" required autocomplete="current-password"><input type="password" name="pw" placeholder="New password, 8+ characters" aria-label="New password, 8 characters or more" required autocomplete="new-password">
<button class="wd" style="margin-top:18px">Save</button><p class="fine${msg && !msg.ok ? " bad" : ""}" role="status">${esc(msg?.text ?? note)}</p></form>${other ? `<div class="acl">${row(`/account/password?for=${other.id}`, `Set ${other.name}’s password`)}</div>` : ""}${canStop ? `<h2>You don’t need it any more</h2><p class="sub">Google and Face ID both work.</p>${offForm.replace('class="wd"', 'class="wd lt"')}` : ""}`, { script: script + (canStop ? `${FACE_JS}${NOPASS_JS}` : "") });
}

const big = (s: string) => (s === "a passkey" ? "Passkey" : s);
/** Face ID for the person signed in: set it up on this device, and every device that has it. The checks are in src/passkey.ts. */
export function faceHtml(name: string, me: string, keys: Passkey[], /** What setting one up asks for: the password, nothing right after signing in with Google, or that sign-in */ asks: "password" | "nothing" | "google" = "password"): Response {
  const list = keys.map((k) => rw(k.device ?? "Another device", k.used ? `Last used ${dayWord(k.used)}` : `Added ${dayWord(k.made)}`, `<button type="button" class="sb lt" data-drop="${esc(k.ref)}">Remove</button>`)).join("");
  const script = `${FACE_JS}{const f=document.querySelector(".pf");if(f){const s=f.querySelector(".fine"),b=f.querySelector("button"),n=f.elements.now,say=(t,bad)=>{s.textContent=t;s.classList.toggle("bad",!!bad)};if(!face.can){b.disabled=true;say("This browser can’t do it. Try Safari.",1)}
f.addEventListener("submit",async e=>{e.preventDefault();if(b.disabled)return;if(n&&!n.value)return say("Type your password first.",1);b.disabled=true;say("");const t=await face.add(n?.value);if(t===""){location.reload();return}say(t||"",!!t);b.disabled=false})}
for(const d of document.querySelectorAll("[data-drop]"))d.addEventListener("click",async()=>{d.disabled=true;const t=await face.drop(d.dataset.drop);if(t){const l=document.getElementById("dr");l.textContent=t;l.classList.add("bad");d.disabled=false}else location.reload()})}`;
  return show(big(name), "/account", `<p class="sub">The quickest way to sign in.</p>${list ? `<div class="rows">${list}</div>` : ""}${asks === "google" ? `<p class="sub">To set it up ${list ? "on another device" : "here"}, sign ${list ? "in there" : "out and in again"} with Google. It asks you right after.</p>${list ? "" : `<a class="wd" href="/logout">Sign out and set it up</a>`}` : `${list ? `<details class="add"><summary class="wd lt">Set up ${name} here too</summary>` : ""}<form class="pf" method="post" action="/account/face" novalidate>${asks === "nothing" ? "" : `${WHY}<input type="text" name="username" autocomplete="username" value="${esc(me)}" hidden><input type="password" name="now" placeholder="Your password" aria-label="Your password" required autocomplete="current-password">`}<button class="wd" style="margin-top:18px">Set up ${name}</button><p class="fine" role="status"></p></form>${list ? "</details>" : ""}`}<p class="fine" id="dr" role="status"></p>`, { script, css: ".add>summary{list-style:none;cursor:pointer}.add>summary::-webkit-details-marker{display:none}" });
}

// ---- the routes ----
const to = (path: string, cookies: string[] = []) => new Response(null, { status: 303, headers: [["location", path], ...cookies.map((c): [string, string] => ["set-cookie", c])] });
const NOT = () => emptyPage("Not found", `${nav("none")}<h1>There’s no page here</h1>${goRows(["/account", "Your account"])}`);
const formOf = async (req: Request) => new Map([...((await req.formData().catch(() => null)) ?? [])].map(([k, v]) => [k, String(v)]));

/** Daston's and Deanna's. Only Daston sees friends and may set the other password. Null = not an account page. */
export async function accountRoutes(req: Request, env: Env, url: URL, me: { id: string; name: string }): Promise<Response | null> {
  const path = url.pathname, posting = req.method === "POST", boss = me.id === "daston"; if (!/^\/account(\/|$)/.test(path)) return null;
  if (!posting && req.method !== "GET" && req.method !== "HEAD") return new Response("not found", { status: 404 });
  if (path === "/account" && !posting) {
    const [on, panel, places, keys, pw, google, cf, button] = await Promise.all([boss ? friendsPages(env) : false, alertPanel(env), signIns(req, env, "home", me.id), faceSite(env, url) ? facesOf(env, me.id) : null, passwordOn(env, me.id), googleReady(env, url) ? linkOf(env, me.id).then((l) => l ?? ("none" as const)) : undefined, accessMode(env), googleMode(env)]), n = on ? (await waiting(env)).length : 0;
    return accountHtml(me.name, { friends: on ? (n ? `${n} waiting` : "") : null, alerts: !!panel, places: Math.max(1, places.length), face: keys && { name: faceName(req), n: keys.length }, pw, google: button === "on" ? undefined : google, other: USERS.find((u) => u.id !== me.id)?.name, cf: cf === "try" && button !== "on" && boss }); // with Cloudflare behind the Google button, its own list says which account opens this one: a row about our older link would say nothing true
  }
  if (path === "/account/stars") return starsRoute(req, env, me.id);
  if (path === "/account/alerts" && !posting) { const a = await alertPanel(env); return a ? show("Alerts on this phone", "/account", a.html, { css: ALERT_CSS, script: a.script }) : NOT(); }
  if (path.startsWith("/account/face")) { if (posting) return (await faceAccount(req, env, url, me)) ?? NOT(); if (path !== "/account/face" || !faceSite(env, url)) return NOT(); const [keys, pw, offer] = await Promise.all([facesOf(env, me.id), passwordOn(env, me.id), offerOf(req, env, me.id)]); return faceHtml(faceName(req), me.id, keys, offer ? "nothing" : pw ? "password" : "google"); }
  // Proof for one thing, then the thing: `about` is what the Face ID is asked for, and it opens nothing else
  if (path === "/account/check" && posting) { const about = (await bodyOf(req)).about; return about === "add" || about === "link" || about === "nopw" ? faceAsk(req, env, url, me.id, about) : new Response("bad request", { status: 400 }); }
  if (path === "/account/google" && !posting) { if (!googleReady(env, url)) return NOT(); const [l, keys, pw] = await Promise.all([linkOf(env, me.id), facesOf(env, me.id), passwordOn(env, me.id)]); return googleHtml(l, keys.length > 0, pw); }
  if (path === "/account/google" && posting) {
    if (!googleReady(env, url)) return NOT();
    const d = await bodyOf(req), keys = await facesOf(env, me.id), no = (error: string, status = 403) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
    if (keys.length && !d.face) return no("Use Face ID for this."); // whoever knows only the password can't tie their own Google account to this one
    const p = await proven(req, env, url, me.id, d, "link"); if ("error" in p) return no(p.error);
    const s = await start(req, env, url, { back: "/account" }, { who: me.id, proof: p.proof }); if (!s) return no("Too many tries. Wait 10 minutes.", 429);
    return Response.json({ to: s.to }, { headers: [["cache-control", "no-store"], ["set-cookie", s.cookie]] });
  }
  if (path === "/account/password/stop" && posting) { const p = await faceCheck(req, env, url, (await bodyOf(req)).face, me.id, "nopw"), ok = !!p && (await stopPassword(env, me.id, p.proof.key, await cameThrough(env, me.id))); return Response.json(ok ? { ok } : { error: "Not yet. Sign in once with Google and once with Face ID first." }, { status: ok ? 200 : 403, headers: { "cache-control": "no-store" } }); }
  if (path === "/account/everywhere" && posting) { const cookies = await endSession(req, env); await endEverything(env, me.id); return to("/login", cookies); } // asks for no proof: whoever does it only ends things
  if (path === "/account/password") {
    const [mineOn, theirs, l, keys, came] = await Promise.all([passwordOn(env, me.id), boss ? passwordOn(env, USERS.find((u) => u.id !== me.id)!.id) : false, linkOf(env, me.id), facesOf(env, me.id), cameThrough(env, me.id)]), other = theirs ? USERS.find((u) => u.id !== me.id) ?? null : null; if (!mineOn && !posting) return NOT();
    if (!posting) { const t = url.searchParams.get("for") === other?.id && other ? other : me; return passwordHtml(me.id, t, t === me ? other : null, null, t === me && (!!l?.used || came) && keys.length > 0); }
    const f = await formOf(req), target = userById(f.get("for") ?? ""), pw = f.get("pw") ?? "", json = (req.headers.get("accept") ?? "").includes("application/json");
    if (!target || (target.id !== me.id && !boss)) return new Response("forbidden", { status: 403 });
    if (!(await passwordOn(env, target.id))) return new Response("forbidden", { status: 403 }); // stopped for good: a new one would be a way in nobody needs
    const say = (ok: boolean, text: string, cookies: string[] = []) => { const r = json ? Response.json({ ok, text }, { status: ok ? 200 : 400, headers: { "cache-control": "no-store" } }) : passwordHtml(me.id, target, target.id === me.id ? other : null, { ok, text }); for (const c of cookies) r.headers.append("set-cookie", c); return r; };
    if (pw.length < 8) return say(false, SHORT); if (pw.length > 200) return say(false, LONG);
    const mine = await checkLogin(env, req, me.id, f.get("now") ?? ""); // an unlocked phone is not enough to take the account over
    if (!mine.ok) return say(false, mine.reason === TOO_MANY ? TOO_MANY : WRONG);
    const had = target.id === me.id && (await facesOf(env, me.id)).length > 0; if (!(await setPassword(env, target.id, pw))) return new Response("forbidden", { status: 403 }); // stopped that very moment
    // a new password ends that person's older sign-ins, so whoever changed their own gets a fresh one here
    return target.id === me.id ? say(true, had ? SAVED_FACE : SAVED, await startSession(req, env, "home", me.id)) : say(true, `Saved. ${target.name} signs in with the new one.`);
  }
  if (path === "/account/devices") {
    if (!posting) { const [places, apps, l, pw, came] = await Promise.all([signIns(req, env, "home", me.id), appsOf(env, me.id), linkOf(env, me.id), passwordOn(env, me.id), cameThrough(env, me.id)]); return devicesHtml(places, apps, [(l || came) && "Google", pw && "your password"].filter(Boolean).join(" or ") || "a one-time code"); }
    const f = await formOf(req); if (f.has("others")) await endOthers(req, env, "home", me.id); else if (f.has("app")) await disconnect(env, me.id, f.get("app")!); else if (f.has("ref")) await endOne(env, "home", me.id, f.get("ref")!);
    return to("/account/devices");
  }
  if (!boss || !(await friendsPages(env))) return NOT();
  if (path === "/account/friends" && !posting) { const [all, links] = await Promise.all([everyone(env), openLinks(env)]); return friendsHtml(all, await Promise.all(links.map(async (l) => ({ ...l, url: url.origin + (await linkPath(env.SESSION_SECRET, l.id)) })))); }
  if (path === "/account/friends/link" && posting) {
    if (!(req.headers.get("content-type") ?? "").includes("json")) { await stopLink(env, (await formOf(req)).get("stop") ?? ""); return to("/account/friends"); }
    const id = await makeLink(env, me.id, ((await req.json().catch(() => null)) as { seats?: unknown } | null)?.seats);
    return id ? Response.json({ url: url.origin + (await linkPath(env.SESSION_SECRET, id)) }, { headers: { "cache-control": "no-store" } }) : Response.json({ error: "Too many links are open. Stop one first." }, { status: 400 });
  }
  const one = path.match(/^\/account\/friends\/([\w-]{16})$/), p = one && (await personById(env, `v:f:${one[1]}`)); if (!p || p.state === "gone") return NOT();
  if (!posting) return p.state === "in" ? friendHtml(p, await questionsOf(env, p.id)) : to("/account/friends");
  const act = (await formOf(req)).get("do"); if (act === "in") await letIn(env, p.id); else if (act === "block") await block(env, p.id); else return new Response("bad request", { status: 400 });
  return to("/account/friends");
}
/** A friend's: their questions, sign out, and deleting the account. */
export async function friendRoutes(req: Request, env: Env, url: URL, p: Person): Promise<Response | null> {
  if (url.pathname === "/account" && p.state === "in" && (req.method === "GET" || req.method === "HEAD")) return friendAccountHtml(p.name, (await questionsOf(env, p.id)).length);
  if (url.pathname === "/account/delete" && req.method === "POST") // someone waiting takes their request back the same way
    { const cookies = await endSession(req, env); await erase(env, p.id); return to("/", cookies); }
  return null;
}
