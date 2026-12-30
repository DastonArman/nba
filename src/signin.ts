/**
 * What someone without an account sees when they need one: the cards that slide up, the sign-in page, and the button they share. His picks, Dec 29 2026: Google only; asked on a tap on a ball or on the first question, never before;
 * and every card says that Daston can read what is asked here. Copy rule, his words the same day on a line that counted shows: "I don't like focusing on random numbers like that, that is very AI slop".
 * `withSignIn` adds the cards to a visitor's page. A page's own script calls `signIn("ask")`, and only a page that needs it has that function.
 */
import { iconPath, NAME } from "./appicon";
import { TOO_MANY, USERS, type UserId } from "./auth";
import { PERSON_JS } from "./chatui";
import { FACE_JS, type Face } from "./passkey";
import { back, CORNER, esc, nav, page } from "./ui";

/** Google's own mark, in its own colors: their rules for this button ask for it. */
export const G = `<svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.400 38 47 32 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-7.900-6.200a24 24 0 0 0 0 21.600l7.900-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.200C6.500 42.600 14.600 48 24 48z"/></svg>`;
export const FINE = "Daston can read the questions you ask here.";
/** The button, and the small line under it that says what is happening or what went wrong, so nothing moves. `look` = a way past it. */
export const googleButton = (kind: string, look = false) => `<button type="button" class="wd g" data-google="${kind}">${G}Continue with Google</button>${look ? `<button type="button" class="lk" data-shut>Not now</button>` : ""}<p class="fine stat" role="status">${FINE}</p>`;

/** Buttons and rows shared by the cards and the account pages. */
export const WIDE_CSS = `[id^=sg-]{display:none}.wd{box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:52px;border-radius:26px;font-size:16px;font-weight:600;margin-top:12px;padding:0 18px;text-decoration:none;background:var(--fg);color:#fff}.wd.g{background:#fff;color:var(--fg);border:1px solid #c9cfd8}.wd.lt{background:var(--pale);color:var(--fg)}.wd:active{opacity:.6}
.lk{display:block;width:100%;min-height:48px;margin-top:4px;background:none;color:var(--mut);font-size:16px;font-weight:400;line-height:48px;padding:0;text-align:center;text-decoration:none}main .fine,#sheet .fine{text-wrap:balance;font-size:14px;line-height:20px;min-height:20px;color:var(--mut);text-align:center;margin:14px 0 0;max-width:none}main .fine.bad,#sheet .fine.bad{color:var(--warn)}@media(max-width:350px){main .fine.stat,#sheet .fine.stat{min-height:40px}}`;
export const WEL_CSS = `main:has(.wel){padding-bottom:calc(20px + env(safe-area-inset-bottom))}.wel{display:flex;flex-direction:column;min-height:calc(100dvh - 36px - env(safe-area-inset-top) - env(safe-area-inset-bottom))}.wel h1{font-size:36px;line-height:1.12;margin:26px 0 10px}.wel p:not(.fine){font-size:18px;color:var(--body);margin:0}.wel .dn{margin-top:auto;padding-top:28px}.lg{width:132px;height:132px;border-radius:30px;margin-top:min(92px,10vh);display:block}.wel .pick{margin:0 0 12px}.wel p.bad:not(.fine){color:var(--warn);font-size:16px;margin-top:12px}@media(max-height:620px){.lg{width:88px;height:88px;border-radius:20px;margin-top:4vh}.wel h1{margin-top:18px}}`;

export const CORNER_CSS = `.cin{flex:none;height:40px;line-height:40px;padding:0 18px;border-radius:20px;background:var(--fg);color:#fff;font-size:16px;font-weight:600;text-decoration:none;white-space:nowrap}.cin:active{opacity:.6}.top>.cin{color:#fff}#name .cin{pointer-events:auto}.cinr{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:44px;margin-bottom:6px}.cinr h1,#f .cinr label{margin:0}#f .cinr{flex:none;margin:-8px 0 4px}`;
/** Puts it beside a page's heading, in a whole page or in the part of home that renews itself. A page with no such heading stays as it was. */
export const cornered = (html: string): string => html.replace(/(<div class="top"><h1>[^<]*<\/h1>)(?:<span>[^<]*<\/span>)?(?=<\/div>)/, (_, h) => h + CORNER).replace(/<h1>(?:News|Stats)<\/h1>|<label for="q">[^<]*<\/label>/, (h) => `<div class="cinr">${h}${CORNER}</div>`);
/** A phone that has used Face ID here is asked for it first (kept by FACE_JS in src/passkey.ts). */
const FACED = `const faced=()=>{try{return localStorage.getItem("nbaFace")==="1"}catch(x){return false}};`;

/** What an account is not needed for: the way past sign-in says it (his pick "Continue without an account", Dec 30 2026, after "The "Look around" text is kinda confusing"). */
const PAST = "Continue without an account", OK = `<button type="button" class="wd" data-shut>OK</button>`, ANYWAY = `<p>Sign in anyway, and Daston can let you in.</p>`;
export const CARDS: Record<string, [title: string, card: string]> = {
  ball: ["Sign in to mark games", `<p>Your marks stay on every phone you use.</p>${googleButton("ball")}`],
  ask: ["Sign in to get your answer", `<p>Your question is saved. The answer starts as soon as you’re in.</p>${googleButton("ask")}`],
  page: [`Sign in to ${NAME}`, `<p>Mark games to watch and ask anything about the NBA.</p>${googleButton("page")}`],
  invited: ["Daston invited you", `<p>Mark games to watch and ask anything about the NBA.</p>${googleButton("invited", true)}`],
  full: ["This invite is used up", ANYWAY + googleButton("invited", true)],
  ended: ["This invite has ended", ANYWAY + googleButton("invited", true)],
  wait: ["Daston has your request", `<p>Games, news and stats are open to you now. You can mark games and ask questions once Daston lets you in.</p>${OK}<form method="post" action="/account/delete"><button class="lk">Take back your request</button></form>`],
  gone: ["This account was removed", `<p>Games, news and stats are still open to you.</p>${OK}`],
  busy: ["Too many people are waiting", `<p>Try again in a few days. Games, news and stats are open without an account.</p>${OK}`],
};
/** Google refuses to sign anyone in inside another app's own browser ("403 disallowed_useragent"), so there the button leads out to the phone's real one. Which app it is, from what it calls itself; "" = one that doesn't say. Null = a real browser. Checked Dec 29 2026; Telegram on an iPhone names nothing, only Safari's "Version/" is missing. */
export function insideApp(ua: string): { app: string; ios: boolean } | null {
  const ios = /iPhone|iPad|iPod/.test(ua), app = ([[/Barcelona/, "Threads"], [/Instagram/, "Instagram"], [/Messenger|Orca-Android/, "Messenger"], [/FBA[NV]|FB_IAB|IABMV/, "Facebook"], [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"], [/LinkedInApp/, "LinkedIn"], [/Snapchat/, "Snapchat"], [/Twitter for/, "X"], [/Viber/, "Viber"]] as [RegExp, string][]).find(([re]) => re.test(ua))?.[1];
  if (app) return { app, ios };
  if (ios ? !/Version\/|CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|Brave/.test(ua) : /; wv\)/.test(ua)) return { app: "", ios };
  return null;
}
/** What a page needs to lead someone out: the app they are in, and the address to open instead (the invite again, because the other browser doesn't know about it). */
export interface Out { app: string; ios: boolean; to: string }
/** Turns every Google button on the page, the ones in cards included, into the way out. An app on the home screen looks the same as such a browser but signs in fine, so it is left alone. The link is copied by the same tap: some apps let nothing open Safari. */
const outJs = (o: Out | null) => !o ? "" : `if(navigator.standalone!==true){const O=${JSON.stringify(o).replace(/</g, "\\u003c")},there=O.ios?"Safari":"your browser",why="Google can’t sign you in inside "+(O.app||"this app")+". Open the site in "+there+" and sign in there.";
const swap=r=>r.querySelectorAll("[data-google]").forEach(b=>{b.removeAttribute("data-google");b.dataset.out="";b.textContent="Open in "+there;const p=b.previousElementSibling;if(p&&p.localName==="p")p.textContent=why});swap(document);document.querySelectorAll("template").forEach(t=>swap(t.content));
when(document,"click",async e=>{if(!e.target.closest?.("[data-out]"))return;const u=location.origin+(O.to||location.pathname);let ok=0;try{await navigator.clipboard.writeText(u);ok=1}catch(x){}
setTimeout(()=>{if(!document.hidden)say(ok?"Didn’t open? Link copied, paste it in "+there+".":"Didn’t open? Use this app’s menu to open it in "+there+".")},1500);location.href=O.ios?"x-safari-"+u:"intent://"+u.split("//")[1]+"#Intent;scheme=https;end"})}
`;
/** `signIn(kind)` opens a card. What stands after the "#" of the address says how a sign-in ended (src/google.ts). A visitor's ball opens "ball" instead of the card it has without accounts (src/gamelist.ts). */
const signJs = (waiting: boolean, out: Out | null = null) => `const signIn=(()=>{${PERSON_JS}const WAIT=${waiting},line=()=>document.querySelector("#sheet[open] .fine")||document.querySelector("main .fine"),say=(t,bad)=>{const f=line();if(f){f.textContent=t;f.classList.toggle("bad",!!bad)}},FAIL="Google didn’t finish signing you in. Try again.";
const show=(k,bad)=>{const w=k==="invited"&&document.getElementById("wel");if(w&&!w.hidden&&!bad)return; // the welcome has its own Sign in, which opens this card (src/welcome.ts)
const b=document.getElementById("sg-"+(WAIT&&k!=="gone"&&k!=="busy"?"wait":k));if(b)b.click();if(bad)say(FAIL,1)};let busy=0,early=null;
when(document,"click",e=>{if(e.target.id?.startsWith("sg-"))setTimeout(warm)}); // whoever opened the card
${FACED}when(document,"click",e=>{if(!e.target.closest?.("a.cin"))return;e.preventDefault();if(faced()){location.href="/login";return}document.getElementById(e.target.closest("#wel[data-join]")?"sg-invited":"sg-page").click()});
const go=o=>fetch("/auth/google",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(o)});
// the person check runs while the card is being read, so the tap goes straight to Google. It is quiet: if it can't finish, the tap itself tries again and says so
const warm=()=>{const b=[...document.querySelectorAll("[data-google]")].find(b=>b.offsetParent);if(!b||early||busy)return;const f=b.parentNode.querySelector(".fine"),d=document.createElement("div");d.innerHTML='<i class="stat" hidden></i>';if(f)f.after(d);
early=(async()=>{try{const j=await(await go({ready:1})).json();if(j.check&&!(await person(j.check,d)))early=null}catch(x){early=null}d.remove()})()};
// coming back from Google is a new page: it opens where this one was (src/app.ts), and what was tapped is done then (src/gamelist.ts)
const leave=()=>{try{sessionStorage.setItem("back",JSON.stringify({p:location.pathname,y:Math.round(scrollY),at:Date.now()}))}catch(x){}};
when(document,"click",async e=>{if(e.target.closest?.("[data-shut]"))return document.querySelector("#sheet .grab").click();const b=e.target.closest?.("[data-google]");if(!b||busy)return;busy=1;b.disabled=true;const was=${JSON.stringify(FINE)};
const ask=()=>go({kind:b.dataset.google,back:location.pathname});
try{const slow=setTimeout(()=>{if(early)say("Checking that you’re a person")},500);await early;clearTimeout(slow);say(was);leave();let r=await ask(),j=await r.json().catch(()=>({}));if(j.check){const ok=await person(j.check,b.parentNode);say(was);if(ok){r=await ask();j=await r.json().catch(()=>({}))}else j={error:"Couldn’t check that you’re a person. Try again."}}if(j.to){location.href=j.to;return}say(j.error||"Something went wrong. Try again.",1)}catch(x){say("Couldn’t reach the site. Check your signal.",1)}busy=0;b.disabled=false});
when(window,"pageshow",()=>{busy=0;document.querySelectorAll("[data-google]").forEach(b=>{b.disabled=false})});
document.querySelector("main").addEventListener("click",e=>{const v=e.target.closest(".vm .hit[data-sheet]");if(v){e.stopPropagation();const g=/\\/game\\/(\\d+)/.exec(v.closest(".vm").querySelector('a[href^="/game/"]')?.getAttribute("href")||"");try{localStorage.setItem("nbaBall",JSON.stringify({g:g?g[1]:"",day:document.getElementById("live")?.dataset.day||"",at:Date.now()}))}catch(x){}show("ball")}});
for(const k of["nbaRun","nbaWait"])try{localStorage.removeItem(k)}catch(x){} // these cards mean nobody is signed in: a question still open belonged to whoever used the phone before
const h=/^#(?:(fail)-)?(ball|ask|invited|page|full|ended|wait|gone|busy)$/.exec(location.hash);if(h){history.replaceState(history.state,"",location.pathname+location.search);show(h[2],h[1])}
${outJs(out)}warm();
return show})();`;

/** A page with cards added to it, each opened by its button `#id`. The page's own script and rules (src/door.ts) stay as they were: `js` joins it, under the same nonce. A page without the bar is left alone. */
export async function withCards(res: Response, cards: [id: string, title: string, card: string][], o: { js: string; css?: string; change?: (html: string) => string }): Promise<Response> {
  const html = await res.text(), nonce = /'nonce-([^']+)'/.exec(res.headers.get("content-security-policy") ?? "")?.[1]; if (!nonce || !html.includes('<div class="nav">')) return new Response(html, res);
  const all = cards.map(([id, t, c]) => `<button type="button" id="${id}" data-sheet hidden></button><template><h3>${t}</h3>${c}</template>`).join(""), open = `<script data-page nonce="${nonce}">app.run(({when,every,redo})=>{`, at = html.lastIndexOf(open);
  const body = at < 0 ? html.replace(/<\/body><\/html>$/, () => `${open}${o.js}\n})</script></body></html>`) : html.slice(0, at + open.length) + o.js + html.slice(at + open.length);
  return new Response((o.change?.(body) ?? body).replace("</style></head>", () => `${WIDE_CSS}${o.css ?? ""}</style></head>`).replace("</main>", () => `${all}</main>`), res);
}
/** A visitor's page with the cards that ask for an account. */
export const withSignIn = (res: Response, waiting: boolean, out: Out | null = null): Promise<Response> => withCards(res, Object.entries(CARDS).map(([k, [t, c]]) => [`sg-${k}`, t, c]), { js: signJs(waiting, out), css: CORNER_CSS, change: waiting ? undefined : cornered });
/** The page an invite opens: home with a card on it, at home's own address, so the invite isn't left in the address bar or in the next link someone copies. `keep` = the invite's address stays: inside another app, "open in browser" opens what the address says. */
export async function invited(res: Response, card: "invited" | "full" | "ended", keep = ""): Promise<Response> {
  const html = await res.text(), nonce = /'nonce-([^']+)'/.exec(res.headers.get("content-security-policy") ?? "")?.[1] ?? "";
  const r = new Response(html.replace('<meta charset="utf-8">', () => `<meta charset="utf-8"><script nonce="${nonce}">history.replaceState(null,"","${keep || "/"}#${card}")</script>`).replace(/(<meta property="og:title" content=")[^"]*/, (_, a) => `${a}Daston invited you to ${NAME}`), res);
  r.headers.set("referrer-policy", "no-referrer"); return r;
}

const SHIM = "const when=(t,e,f)=>t.addEventListener(e,f);";
/** A page of its own with Lion on top and the buttons at the bottom, where a thumb is: signing in, and letting an app in. */
export const tall = (h1: string, more: string, buttons: string) => `<div class="wel"><img class="lg" src="${iconPath(180)}" alt=""><h1>${h1}</h1>${more}<div class="dn">${buttons}</div></div>`;
/** Face ID on that page: shown on a phone that has used it here, or when asked for (`always`). What went wrong stands in the line under the Google button. */
const faceTop = (f: Face, always: boolean) => ({ html: `<button type="button" class="wd" id="fc" hidden>Sign in with ${f.name}</button>`,
  js: `${FACE_JS}{const b=document.getElementById("fc"),s=document.querySelector("main .fine");b.hidden=!face.can||!(${always}||faced());b.addEventListener("click",async()=>{b.disabled=true;s.textContent=${JSON.stringify(FINE)};s.classList.remove("bad");const t=await face.in();if(t===""){location.replace("/");return}if(t){s.textContent=t;s.classList.add("bad")}b.disabled=false})}` });
/** The sign-in page once friends have accounts: Google for everyone, Face ID above it where it has been used. `pw` = the page for a password, for as long as Daston or Deanna still has one (`users`). His card "Yes, build it", Dec 29 2026: no passwords. */
export function signInPage(o: { pw?: boolean; err?: string; who?: string; out?: Out | null; face?: Face | null; users?: { id: UserId; name: string }[] } = {}): Response {
  const css = WIDE_CSS + WEL_CSS, link = NAME, users = o.users ?? USERS;
  if (o.err === TOO_MANY) return page("Sign in", tall("Too many tries", "<p>Wait 15 minutes, then try again.</p>", `<a class="wd" href="/">${PAST}</a>`), { css, link, status: 429 });
  if (!o.pw || !users.length) {
    const f = o.face && faceTop(o.face, !!o.pw);
    return page("Sign in", tall(`Sign in to ${NAME}`, "<p>You only need an account to mark games and ask questions.</p>", `${f?.html ?? ""}${googleButton("page")}<a class="wd lt" href="/">${PAST}</a>${users.length ? `<a class="lk" href="/login?pw=1#password">Use a password</a>` : ""}<a class="lk" href="/privacy">Privacy</a>`), { css, link, script: `${SHIM}${signJs(false, o.out)}${f ? FACED + f.js : ""}` });
  }
  return page("Sign in", tall(`Sign in to ${NAME}`, "", `${o.face?.html ?? ""}<form method="post" action="/login"><div class="pick">${users.map((u, i) => `<label><input type="radio" name="user" value="${u.id}"${(users.some((x) => x.id === o.who) ? o.who === u.id : !i) ? " checked" : ""}><span>${u.name}</span></label>`).join("")}</div><input type="password" name="pw" placeholder="Password" aria-label="Password" autocomplete="current-password"${o.face ? "" : " autofocus"} required>${o.err ? `<p class="bad" role="alert">${esc(o.err)}</p>` : ""}<button class="wd">Sign in</button></form><a class="lk" href="/login">Continue with Google</a>`), { css, link, script: o.face?.script });
}

/** What we keep about a friend, in plain words. Google's sign-in needs a page like this that opens for everyone (read Dec 29 2026), so it doesn't wait for the accounts switch. Every line is checked against the code: change it when what we keep changes. No contact address, because that is Daston's to give. */
/** `cf`: signing in goes through Cloudflare (`googleMode` in src/access.ts), which keeps the email. */
export const privacyPage = (cf = false) => page("Privacy", `${nav("none")}${back("/", "Back")}<h1>Privacy</h1>
<p>Games, news and stats are open without an account. There are no ads.</p>
<h2>If you sign in</h2>${cf ? `<p>Google gives us your name and an ID, which we keep scrambled. Cloudflare runs the sign-in for us. It keeps your email, your name and a record of when you signed in. We don’t save your email, and we never see your password.</p>` : `<p>Google gives us your name and an ID, which we keep scrambled. We don’t ask for your email, and we never see your password.</p>`}<p>We keep your questions, their answers and the games you mark. Daston can read the questions.</p>
<h2>Who else gets your questions</h2><p>Your questions go to OpenAI or Anthropic, whose AI writes the answers. Cloudflare runs the site.</p>
<h2>Without an account</h2><p>A cookie with a random ID stays on your phone for up to 180 days. A question asked without an account is saved with that ID. We keep a scrambled network address for a short time, to stop abuse.</p>
<h2>Deleting your account</h2><p>You can do it on your Account page. Your name, marks, questions and answers leave the site, and backup copies are gone within 6 months. If Daston removed you, you can’t sign in to do it, so ask him. Still waiting to be let in? “Take back your request” erases it.</p>
<h2>Using the site</h2><p>It’s free, made by fans for friends, and not part of the NBA. Answers can be wrong.</p>
<p class="sub">Last changed Dec ${cf ? 30 : 29}, 2026</p>`, { link: `Privacy on ${NAME}` });
