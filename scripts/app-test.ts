/** The home screen files, and the rule that a page's script never listens or repeats by itself (src/app.ts). How moving between pages behaves in a real browser: npm run check:app. */
import { APP_JS, INSIDE } from "../src/app";
import { appFile, CARD_PATH, iconPath, launchLinks, manifest, MANIFEST_PATH, TAB_PATH } from "../src/appicon";
import { askPage, historyPage, questionPage, sharedPage } from "../src/chatui";
import { GAME_JS, gameLink, homeHtml, POLL } from "../src/live";
import { MOTION_CSS, MOTION_JS } from "../src/motion";
import { NO_WORKER, offlineFile, offlinePage, WORKER, WORKER_PATH } from "../src/offline";
import { newsHtml } from "../src/news";
import { awardsNow } from "./award-world";
import { awardsHtml, playersHtml, statsHtml, teamsHtml } from "../src/statspage";
import { playerHtml, type PlayerView } from "../src/playerpage";
import { teamHtml, type TeamView } from "../src/teampage";
import { emptyPage, loginPage, nav, page, TEXT_SIZES } from "../src/ui";
import * as fs from "fs";
import { lion } from "../src/lion";
import { LION_ALONE, LION_JS, TAIL_JS } from "../src/lionlive";

let n = 0, bad = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { bad++; console.log("FAIL", m); } };
/** Listeners on document or window, and repeating timers, that outlive the page. A pair that is added and removed inside one function is fine, and so is a timer kept in a name to be stopped. */
const loose = (js: string) => [...js.matchAll(/(?<![\w$.])(?:(document|window)\.)?addEventListener\("(\w+)"|(?<![\w$.=])setInterval\(/g)].filter((m) => !(m[2] && js.includes(`${m[1] ?? "window"}.removeEventListener("${m[2]}"`))).map((m) => m[0]);
const run = { id: 1, qid: 1, user_id: "daston", team: null, question: "Why?", model: "terra", deeper: 0, at: 1798300000, status: "ok", answer: "Because.", sources: null, usd: 0, error: null } as any;

(async () => {
  // every text size in a page's styles is one of the seven
  for (const f of fs.readdirSync("src").filter((f) => f.endsWith(".ts"))) { const src = fs.readFileSync(`src/${f}`, "utf8"), odd = [...src.matchAll(/font-size:([\d.]+)px|(?<![-\w])font:[^;}`"]*?([\d.]+)px/g)].map((x) => +(x[1] ?? x[2])).filter((x) => !TEXT_SIZES.includes(x)); ok(!odd.length, `${f} uses a text size outside the seven: ${[...new Set(odd)].join(", ")} px`); }
  const m = manifest();
  ok(m.display === "standalone" && m.start_url === "/" && m.scope === "/" && m.id === "/", "it opens full screen on the games");
  ok(APP_JS.includes('scrollRestoration="auto"') && !APP_JS.includes('scrollRestoration="manual"'), "an iPhone keeps its picture of the last page for the swipe back");
  ok(m.short_name.length <= 12, "the name fits under the icon");
  for (const i of [...m.icons, ...[...launchLinks().matchAll(/launch-(\d+x\d+)-\d+\.png/g)].map((x) => ({ src: `/f/${x[0]}`, sizes: x[1] })), { src: TAB_PATH, sizes: "96x96" }, { src: CARD_PATH, sizes: "1200x630" }, { src: iconPath(180), sizes: "180x180" }]) {
    const r = appFile(i.src), b = r && new DataView(await r.arrayBuffer());
    ok(b && b.getUint32(0) === 0x89504e47 && `${b.getUint32(16)}x${b.getUint32(20)}` === i.sizes, `${i.src} is a picture of the size it says`);
  }
  ok(appFile(MANIFEST_PATH)?.headers.get("content-type")?.includes("manifest") && appFile("/f/icon-1.png") === null, "only the real files are served");

  const budget = { deeper_ok: true, haiku_ok: true, follow: true }, d = { rows: [], checked: null, quotes: [] } as any;
  const someone: PlayerView = { pid: 0, name: "A Player", team: { id: "6", abbr: "DAL", nick: "Mavs" }, games: [], missed: 0, status: null, part: "", shots: null, season: "2026-27", seasons: [], cuts: {} };
  const aTeam: TeamView = { id: "6", abbr: "DAL", nick: "Mavs", record: "1-0", rank: null, next: null, games: [], men: [], stars: [], season: "2026-27", seasons: [], log: [], others: [] };
  const pages: Record<string, Response> = { home: await homeHtml("<div></div>", "", "2026-12-27"), game: page("Game", `${nav("games")}<div id="live"></div>`, { script: POLL }), ask: askPage({ id: "daston", name: "D", team: "" }, budget, true), answer: questionPage([run], budget, "D"), history: historyPage([], "", null), news: newsHtml(d, new Date(), false), happened: newsHtml(d, new Date(), false, undefined, "happened"), stats: statsHtml(null, null), teams: teamsHtml(null), players: playersHtml(null, null), awards: awardsHtml(await awardsNow()), player: playerHtml(someone), team: teamHtml(aTeam) };
  for (const [k, r] of Object.entries(pages)) {
    const h = await r.text(), js = /<script data-page[^>]*>([\s\S]*?)<\/script>/.exec(h)?.[1] ?? "", bare = h.replace(/<script[\s\S]*?<\/script>/g, "");
    ok(/<\/main><div class="nav">/.test(bare) && bare.split('class="nav"').length === 2, `${k}: the bottom bar sits outside the part that is swapped`);
    ok((bare.match(/<style data-page>/g) ?? []).length === 1 && (bare.match(/id="sheet"/g) ?? []).length === 1, `${k}: one page style and one slide-up card`);
    ok(h.includes('rel="manifest"') && h.includes('rel="apple-touch-icon"'), `${k}: can go on a home screen`);
    ok(!js || js.startsWith("app.run("), `${k}: its script runs through app.run`);
    ok(!loose(js).length, `${k}: nothing keeps running after the page is left: ${loose(js).join(", ")}`);
  }
  ok(loose(`setInterval(x,1);document.addEventListener("click",f)`).length === 2 && !loose(`el.addEventListener("click",f);every(x,1)`).length, "that check can fail, and leaves the page's own elements alone");
<<<<<<< HEAD
  for (const p of ["/", "/games", "/games/2026-12-26", "/game/401910178", "/news", "/news/happened", "/news/hurt", "/news/said", "/hurt", "/brief", "/brief/off", "/brief/off/2026-12-26", "/stats", "/stats/teams", "/stats/players", "/stats/awards", "/stats/with", "/stats/changed", "/stats/rim", "/stats/chapters", "/team/gs/season", "/award/mvp", "/award/6moy", "/award/nba", "/award/stars", "/player/5041939", "/team/dal", "/pair/3945274-4066457", "/ask", "/history", "/q/12", "/account", "/account/password", "/account/friends/abcdefghijklmnop"]) ok(INSIDE.test(p), `${p} opens without a reload`);
=======
  for (const p of ["/", "/games", "/games/2026-12-26", "/game/401910178", "/news", "/news/happened", "/news/hurt", "/news/said", "/hurt", "/idea", "/idea/2026-12-28", "/brief", "/brief/off", "/brief/off/2026-12-26", "/stats", "/stats/teams", "/stats/players", "/stats/awards", "/stats/with", "/stats/changed", "/stats/rim", "/award/mvp", "/award/6moy", "/award/nba", "/award/stars", "/player/5041939", "/team/dal", "/pair/3945274-4066457", "/ask", "/history", "/q/12", "/account", "/account/password", "/account/friends/abcdefghijklmnop"]) ok(INSIDE.test(p), `${p} opens without a reload`);
>>>>>>> origin/main
  for (const p of ["/login", "/logout", "/account/delete", "/join/abc", "/auth/google", "/admin", "/s/abc", "/item/1", "/api/share/1", "/authorize", "/f/wix-12.woff2"]) ok(!INSIDE.test(p), `${p} loads normally`);
  for (const [k, r] of [["sign in", loginPage()], ["shared answer when visitors may not ask", sharedPage({ ...run, asked: null } as any, false)]] as const) ok(!(await r.text()).includes("const app="), `${k}: stands alone`);
  // a link in a text message: her picture, the name, and a title that says what it is
  const tag = (h: string, k: string) => [...h.matchAll(new RegExp(`property="og:${k}" content="([^"]*)"`, "g"))].map((x) => x[1]);
  for (const [k, r, title] of [["home", homeHtml("", "", ""), "Tonight’s NBA games"], ["sign in", loginPage(), "Lion’s NBA"], ["shared answer", sharedPage({ ...run, asked: null } as any), "Why?"], ["news", newsHtml(d, new Date(), true), "News"]] as const) {
    const h = await r.text(), pic = tag(h, "image");
    ok(tag(h, "title").join() === title && tag(h, "site_name").join() === "Lion’s NBA" && pic.length === 1 && pic[0] === `https://dastonarman.com${CARD_PATH}`, `${k}: one title and her picture in a text message: ${tag(h, "title")}`);
  }
  const g = { home: { short: "Celtics" }, away: { short: "Cavs" }, state: "pre", start: "2026-12-29T01:00:00Z" } as any, noon = new Date("2026-12-28T17:00:00Z");
  for (const [x, want] of [[g, "Cavs vs Celtics, 8:00 tonight"], [{ ...g, start: "2026-12-28T20:30:00Z" }, "Cavs vs Celtics, 3:30 today"], [{ ...g, start: "2026-12-30T00:30:00Z" }, "Cavs vs Celtics, 7:30 on Dec 29"], [{ ...g, state: "in" }, "Cavs vs Celtics, Dec 28"], [{ ...g, state: "post" }, "Cavs vs Celtics, Dec 28"]] as const) ok(gameLink(x, noon) === want, `${gameLink(x, noon)} should be ${want}`);
  ok(gameLink(g, new Date("2026-12-28T06:30:00Z")) === "Cavs vs Celtics, 8:00 on Dec 28", "at 1:30 AM the coming evening is not tonight");
  const gone = emptyPage("Not found", `${nav("none")}<h1>There’s no page here</h1>`), gh = await gone.text();
  ok(gone.status === 404 && gh.includes('class="lz"') && /<\/main><div class="nav">/.test(gh), "a page with nothing on it still answers 404, with her asleep and the bar in place");
  ok(/\.lion\{[^}]*pointer-events:none/.test(gh), "her picture never covers a link or a button above it");
  // the strip behind the iPhone's clock: a real, solid, fixed element outside the swapped part, or iOS lays a blur over the first heading (src/app.ts, CLOCK)
  for (const [k, r] of [["home", homeHtml("", "", "")], ["news", newsHtml(d, new Date(), true)], ["sign in", loginPage()]] as const) ok(/<\/main>[\s\S]*<div id="clock" aria-hidden="true"><\/div>/.test(await r.text()), `${k}: has the strip behind the clock`);
  ok(/#clock\{position:fixed;z-index:3;top:0;left:0;right:0;height:env\(safe-area-inset-top\);background:var\(--bg\)\}/.test(gh) && !/body:{1,2}before/.test(gh), "that strip is solid, full width and not a :before, which WebKit can't see");
  ok(/display-mode:standalone\)\{#clock\{[^}]*\}@supports\(animation-timeline:scroll\(\)\)\{#clock:after\{[^}]*height:1px;background:var\(--line\);pointer-events:none/.test(gh) && !/mask-image/.test(gh.split("#clock:after{")[1].split("}")[0]), "its lower edge is the bottom bar's thin line and never a fade, on the home screen only, and never takes a tap");
  ok(!loose(MOTION_JS).length && !/<\/script/i.test(MOTION_JS) && !/infinite/.test(MOTION_CSS + MOTION_JS) && MOTION_JS.includes("prefers-reduced-motion"), "small animations run once, leave nothing running, and are off with Reduce Motion");
  ok(!/<\/script/i.test(APP_JS), "the page kept for no signal can't end the script it sits in");
  // opening with no signal (src/offline.ts; how it behaves: npm run check:app)
  const env = (v: string | null) => ({ DB: { prepare: () => ({ first: async () => { if (v === "broken") throw Error("no database"); return v && { value: v }; } }) } }) as any, sw = async (v: string | null) => (await offlineFile(env(v), WORKER_PATH))!;
  for (const [k, js] of [["the no-signal worker", WORKER], ["the one that switches it off", NO_WORKER]] as const) { try { new Function("self", js); ok(true, ""); } catch (e) { ok(false, `${k} can't be read: ${e}`); } ok(!/addEventListener\("(push|notification)|unregister|pushManager/.test(js), `${k} takes no part in alerts`); }
  ok((await (await sw(null)).text()) === WORKER && (await (await sw("off")).text()) === NO_WORKER && (await (await sw("broken")).text()) === WORKER && (await sw(null)).headers.get("cache-control") === "no-cache", "it is on unless switched off, and a phone always asks for the newest");
  const lost = await offlinePage().text(); ok(lost.includes("data-off") && lost.includes('class="lz"') && !/Daston|Deanna/.test(lost), "the page for one that was never saved has nothing private on it");
  for (const [k, h] of [["home", await (await homeHtml("<div></div>", "", "")).text()]] as const) ok(h.includes("<!--live--><div></div><!--/live-->"), `${k}: marks the part that renews itself`);
  // Lion moving (src/lionlive.ts)
  const lionJs = /<script data-page[^>]*>([\s\S]*?)<\/script>/.exec(gh)?.[1] ?? "", homeJs = await (await homeHtml("<div></div>", "", "")).text();
  ok(lionJs.startsWith("app.run(") && lionJs.includes(LION_JS) && homeJs.includes(LION_JS) && !loose(LION_JS).length && !/<\/script/i.test(LION_JS), "she moves on a page that draws her and on home, inside app.run, and stops with the page");
  ok(/^\{const root=[^;]+;if\(root&&!matchMedia\("\(prefers-reduced-motion:reduce\)"\)\.matches\)\{/.test(LION_JS), "with Reduce Motion on, nothing of it runs");
  try { new Function("when", LION_JS); new Function(LION_ALONE); ok(true, ""); } catch (e) { ok(false, `her script can't be read: ${e}`); }
  ok((await (await askPage({ id: "daston", name: "D", team: "" }, budget, true)).text()).includes("lionTail($(\".ln b\",stat),60)") && POLL !== GAME_JS && GAME_JS.includes("const lionTail=") && !loose(TAIL_JS).length && TAIL_JS.includes("prefers-reduced-motion"), "her tail waits on Ask and on a live game's ask box, and stands still with Reduce Motion on");
  ok(!(await (await newsHtml(d, new Date(), false)).text()).includes("class Cat"), "a page without her doesn't carry her script");
  ok(lion("sniff", 48).split("<svg").length === 3 && /^<svg class="lion" data-pose="sniff"/.test(lion("sniff", 48)) && lion("sniff", 48).includes('<svg class="lion alt" data-pose="reach"') && lion("watch", 48).split("<svg").length === 2, "her stretch comes only with the sniff, unseen, after her own picture");
  console.log(bad ? `${bad} of ${n} FAILED` : `${n}/${n} passed`); process.exit(bad ? 1 : 0);
})();
