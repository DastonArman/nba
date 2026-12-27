/** The home screen files, and the rule that a page's script never listens or repeats by itself (src/app.ts). How moving between pages behaves in a real browser: npm run check:app. */
import { INSIDE } from "../src/app";
import { appFile, iconPath, manifest, MANIFEST_PATH } from "../src/appicon";
import { askPage, historyPage, questionPage, sharedPage } from "../src/chatui";
import { homeHtml, POLL } from "../src/live";
import { newsHtml } from "../src/news";
import { rankingsHtml } from "../src/rankings";
import { loginPage, nav, page } from "../src/ui";

let n = 0, bad = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { bad++; console.log("FAIL", m); } };
/** Listeners on document or window, and repeating timers, that outlive the page. A pair that is added and removed inside one function is fine, and so is a timer kept in a name to be stopped. */
const loose = (js: string) => [...js.matchAll(/(?<![\w$.])(?:(document|window)\.)?addEventListener\("(\w+)"|(?<![\w$.=])setInterval\(/g)].filter((m) => !(m[2] && js.includes(`${m[1] ?? "window"}.removeEventListener("${m[2]}"`))).map((m) => m[0]);
const run = { id: 1, qid: 1, user_id: "daston", team: null, question: "Why?", model: "terra", deeper: 0, at: 1798300000, status: "ok", answer: "Because.", sources: null, usd: 0, error: null } as any;

(async () => {
  const m = manifest(false);
  ok(m.display === "standalone" && m.start_url === "/" && m.scope === "/" && m.id === "/", "it opens full screen on the games");
  ok(manifest(true).name !== m.name, "a test copy has its own name on the home screen");
  for (const i of [...m.icons, { src: iconPath(180), sizes: "180x180" }]) {
    const r = appFile(i.src, false), b = r && new DataView(await r.arrayBuffer());
    ok(b && b.getUint32(0) === 0x89504e47 && `${b.getUint32(16)}x${b.getUint32(20)}` === i.sizes, `${i.src} is a picture of the size it says`);
  }
  ok(appFile(MANIFEST_PATH, false)?.headers.get("content-type")?.includes("manifest") && appFile("/f/icon-1.png", false) === null, "only the real files are served");

  const budget = { sonnet_ok: true, haiku_ok: true, follow: true }, d = { rows: [], checked: null, quotes: [] } as any;
  const pages: Record<string, Response> = { home: await homeHtml("<div></div>", "", "Last night"), game: page("Game", `${nav("games")}<div id="live"></div>`, { script: POLL }), ask: askPage({ id: "daston", name: "D", team: "" }, budget, true, true), answer: questionPage([run], budget, "D"), history: historyPage([], "", null), news: newsHtml(d, new Date(), false), rankings: rankingsHtml(null as any) };
  for (const [k, r] of Object.entries(pages)) {
    const h = await r.text(), js = /<script data-page>([\s\S]*?)<\/script>/.exec(h)?.[1] ?? "", bare = h.replace(/<script[\s\S]*?<\/script>/g, "");
    ok(/<\/main><div class="nav">/.test(bare) && bare.split('class="nav"').length === 2, `${k}: the bottom bar sits outside the part that is swapped`);
    ok((bare.match(/<style data-page>/g) ?? []).length === 1 && (bare.match(/id="sheet"/g) ?? []).length === 1, `${k}: one page style and one slide-up card`);
    ok(h.includes('rel="manifest"') && h.includes('rel="apple-touch-icon"'), `${k}: can go on a home screen`);
    ok(!js || js.startsWith("app.run("), `${k}: its script runs through app.run`);
    ok(!loose(js).length, `${k}: nothing keeps running after the page is left: ${loose(js).join(", ")}`);
  }
  ok(loose(`setInterval(x,1);document.addEventListener("click",f)`).length === 2 && !loose(`el.addEventListener("click",f);every(x,1)`).length, "that check can fail, and leaves the page's own elements alone");
  for (const p of ["/", "/games", "/games/2026-12-26", "/game/401910178", "/news", "/brief", "/brief/off", "/brief/off/2026-12-26", "/rankings", "/ask", "/history", "/q/12"]) ok(INSIDE.test(p), `${p} opens without a reload`);
  for (const p of ["/login", "/logout", "/account", "/admin", "/s/abc", "/item/1", "/api/share/1", "/authorize", "/f/wix-12.woff2"]) ok(!INSIDE.test(p), `${p} loads normally`);
  for (const [k, r] of [["sign in", loginPage()], ["shared answer", sharedPage({ ...run, asked: null } as any)]] as const) ok(!(await r.text()).includes("const app="), `${k}: stands alone`);
  console.log(bad ? `${bad} of ${n} FAILED` : `${n}/${n} passed`); process.exit(bad ? 1 : 0);
})();
