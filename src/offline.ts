/**
 * Opening the app without a signal: Home, News, search and any game opened before come up as they were last seen, under a line that says when that was (Daston's pick "Last seen + its time", Dec 29 2026).
 *
 * How: a small service worker, a script the phone keeps and runs between the page and the network. It always asks the site first, so a new version arrives at once, and shows a saved
 * page only when the site can't be reached or hasn't answered within WAIT. A page never saved gets "Couldn’t load this page". Everything else (taps, Ask, sign in, account) goes past it untouched.
 *
 * - Home and a game renew themselves every 20 seconds, so each of those updates is saved too and put into the saved page: that is what was last seen.
 * - Signing in or out, or a new password, throws the saved pages away: they are one person's. So does any page marked as someone else's (`x-who`, src/door.ts): a sign-in that ended by itself, or a friend's.
 * - It has no part in alerts (src/push.ts): never give it a "push" listener, and never unregister it, because an iPhone ties alerts and service workers together.
 * - Off switch: jobs_settings `offline` = "off" hands every phone a worker that does nothing and forgets what was saved, the next time it opens the site.
 */
import { INSIDE, NO_LOAD_WORDS, SEEN_AT } from "./app";
import type { Env } from "./ingest";
import { LION_CSS, lionAsleep } from "./lion";
import { build, nav, page } from "./ui";

export const WORKER_PATH = "/sw.js", OFFLINE_PATH = "/offline";
/** Where the part of a page that renews itself begins and ends, so an update can be put into the saved page. */
export const livePart = (html: string) => `<!--live-->${html}<!--/live-->`;
/** How long the site may take before the saved page is shown, and before a page that was never saved counts as failed, in ms. The slowest 1% of openings took 1.8 seconds (Dec 22 to 29 2026). */
export const WAIT = 4000, GIVE_UP = 15000;
/** How many games and how many files (typeface, icons, players' pictures) are kept. */
const GAMES = 20, FILES = 400;

export const WORKER = `const PAGES="pages-1",STUFF="files-1",OURS=[PAGES,STUFF],INSIDE=${INSIDE},SAVE=/^\\/(?:search|news(?:\\/\\w+)?|game\\/\\d+)?$/,OFF="${OFFLINE_PATH}",WHO="/who";let owner=0,whose;
${SEEN_AT}
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(!OURS.includes(k))await caches.delete(k);await self.registration.navigationPreload?.enable().catch(()=>{});await self.clients.claim()})()));
const isPage=r=>r.status===200&&!r.redirected&&(r.headers.get("content-type")||"").includes("text/html");
const put=async(cache,key,body,more)=>(await caches.open(cache)).put(key,new Response(body,{headers:{"content-type":"text/html; charset=utf-8","x-at":String(Date.now()),...more}}));
// a page that belongs to someone else than the last one did: what is saved goes first
const claim=async r=>{const w=r.headers.get("x-who")||"";if(w===whose)return;const c=await caches.open(STUFF),had=await c.match(WHO);if(!had||await had.text()!==w){owner++;await caches.delete(PAGES)}whose=w;await c.put(WHO,new Response(w))};
// a sign-in page, or one saying the scores can't be read, is not what was last seen
const store=async(p,r,who)=>{if(!isPage(r)||who!==owner)return;await claim(r);who=owner;const html=await r.text();if(who!==owner||!html.includes('<div class="nav">')||html.includes('<div class="err">'))return;await put(PAGES,p,html,{"content-security-policy":r.headers.get("content-security-policy")||""});
const c=await caches.open(PAGES),games=(await c.keys()).map(k=>new URL(k.url).pathname).filter(k=>k.startsWith("/game/"));for(const g of games.slice(0,-${GAMES})){await c.delete(g);await c.delete("/part"+g)}};
const storePart=async(p,r,who)=>{if(!isPage(r)||who!==owner)return;await claim(r);who=owner;const html=await r.text();if(who!==owner||html.includes('<div class="err">'))return;await put(PAGES,"/part"+p,html,{"x-build":r.headers.get("x-build")||""})};
/** The page as last seen, with the line on top. */
const saved=async p=>{const c=await caches.open(PAGES),r=await c.match(p);if(!r)return null;let html=await r.text(),at=+r.headers.get("x-at");const n=await c.match("/part"+p),a=html.indexOf("<!--live-->"),b=html.lastIndexOf("<!--/live-->");
if(n&&a>0&&b>a&&+n.headers.get("x-at")>at&&html.includes('name="build" content="'+n.headers.get("x-build")+'"')){html=html.slice(0,a+11)+await n.text()+html.slice(b);at=+n.headers.get("x-at")}
const i=html.indexOf("<main>")+6;return new Response(html.slice(0,i)+'<p id="nosig" role="status">'+seenAt(p,at)+"</p>"+html.slice(i),{headers:{"content-type":"text/html; charset=utf-8","x-saved":String(at),"content-security-policy":r.headers.get("content-security-policy")||""}})};
const soon=(p,ms)=>{let t;return Promise.race([p,new Promise((_,no)=>{t=setTimeout(()=>no(new TypeError("no answer")),ms)})]).finally(()=>clearTimeout(t))};
// a request that is never answered may not hold on to this worker for good: Safari's engine lets no newer one, the off switch included, take over until it is done
const load=async(e,p,nav,keep)=>{const who=owner;let kept=null;const net=(async()=>{const r=(nav&&e.preloadResponse&&await e.preloadResponse.catch(()=>null))||await fetch(e.request);if(keep)kept=store(p,r.clone(),who);return r})();e.waitUntil(soon(net.then(()=>kept),${GIVE_UP}).catch(()=>{}));
const old=keep?await saved(p).catch(()=>null):null;try{return await soon(net,old?${WAIT}:${GIVE_UP})}catch(x){if(e.request.signal.aborted)throw x;if(old)return old;const o=nav&&await caches.match(OFF);if(o)return o;throw x}};
const file=async r=>{const c=await caches.open(STUFF),had=await c.match(r.url);if(had)return had;const n=await fetch(r);if(n.status===200)await c.put(r.url,n.clone()).catch(()=>{});return n};
self.addEventListener("fetch",e=>{const r=e.request,u=new URL(r.url);if(u.origin!==location.origin)return;const p=u.pathname==="/games"?"/":u.pathname;
if(p==="/logout"||p==="/login/cf"||p==="/login/google"||r.method==="POST"&&(p==="/login"||p==="/login/face"||p==="/login/code"||p==="/account/password"||p==="/account/everywhere")){owner++;e.waitUntil(caches.delete(PAGES));return}
if(r.method!=="GET"||r.headers.has("range"))return;if(p.startsWith("/f/"))return e.respondWith(file(r));
const m=/^\\/api\\/live\\/(?:board|game\\/(\\d+))$/.exec(p);if(m){if(u.searchParams.has("day")||u.searchParams.has("story"))return;const who=owner,net=fetch(r);e.waitUntil(soon(net.then(n=>storePart(m[1]?"/game/"+m[1]:"/",n.clone(),who)),${GIVE_UP}).catch(()=>{}));return e.respondWith(net)}
const nav=r.mode==="navigate";if(nav?INSIDE.test(p)||p==="/account":INSIDE.test(p)&&r.headers.get("accept")==="text/html")e.respondWith(load(e,p,nav,SAVE.test(p)&&!u.search))});
// the page that was open before this worker was there: saved now, so the very first visit already counts. Never a game: asking for one starts work on the server
self.addEventListener("message",e=>{const{seen,build,files}=e.data||{};if(typeof seen!=="string")return;e.waitUntil((async()=>{const who=owner,c=await caches.open(PAGES),s=await caches.open(STUFF);
if((seen==="/"||seen==="/news")&&!await c.match(seen))await store(seen,await fetch(seen,{cache:"no-store"}),who);
const o=await s.match(OFF);if(!o||o.headers.get("x-build")!==build){const r=await fetch(OFF,{cache:"no-store"});if(isPage(r))await put(STUFF,OFF,await r.text(),{"x-build":build,"content-security-policy":r.headers.get("content-security-policy")||""})}
for(const f of files||[])if(!await s.match(f)){const r=await fetch(f);if(r.status===200)await s.put(f,r)}
const k=(await s.keys()).filter(x=>!x.url.endsWith(OFF)&&!x.url.endsWith(WHO));for(const x of k.slice(0,-${FILES}))await s.delete(x)})().catch(()=>{}))});`;
/** What the off switch hands out instead. */
export const NO_WORKER = `self.addEventListener("install",()=>self.skipWaiting());self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())await caches.delete(k);await self.registration.navigationPreload?.disable().catch(()=>{});await self.clients.claim()})()));`;

/** The worker, and the page it shows for one that was never saved. Both open without a login and hold nothing private. */
export async function offlineFile(env: Env, path: string): Promise<Response | null> {
  if (path === OFFLINE_PATH) return offlinePage();
  if (path !== WORKER_PATH) return null;
  const off = await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = 'offline'").first<{ value: string }>().then((s) => s?.value === "off", (e) => { console.warn("offline switch not read:", e); return false; });
  return new Response(off ? NO_WORKER : WORKER, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
}
export const offlinePage = () => page("Couldn’t load", `${nav("none")}${NO_LOAD_WORDS}${lionAsleep()}`, { css: LION_CSS, script: `document.querySelector("main button").onclick=()=>location.reload();` });
