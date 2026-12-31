/** Names that open player pages (src/nametap.ts): who gets a link, who doesn't, and that nothing already tappable changes. Add each wrong link here. Run: npm run test:nametap */
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { goFace, hasNames, linkNames, manPage, namesIn, setMen, withNames } from "../src/nametap";
const A = (id: string, w: string) => `<a class="toman" href="/player/${id}">${w}</a>`;
assert.equal(linkNames("<p>Stephen Curry</p>"), "<p>Stephen Curry</p>", "no list yet: plain text"); assert.equal(manPage(1, "x"), "x");
setMen([["1", "Stephen Curry"], ["2", "Scottie Barnes"], ["3", "Harrison Barnes"], ["4", "Jaren Jackson Jr."], ["5", "De'Aaron Fox"], ["6", "Kevin Durant"], ["7", "Jalen Williams"], ["8", "Jaylin Williams"], ["9", "Luka Dončić"], ["10", "Luka Garza"], ["11", "Twin Name"], ["12", "Twin Name"], ["13", "Cooper Flagg"], ["14", "Shai Gilgeous-Alexander"]].map(([espn, name]) => ({ espn, name, pid: +espn + 100 })));
const same = (h: string, why: string) => assert.equal(linkNames(h), h, why);
assert.equal(linkNames("<p>Stephen Curry’s 30 points</p>"), `<p>${A("1", "Stephen Curry")}’s 30 points</p>`);
assert.equal(linkNames("<p>Jaren Jackson Jr. and Jaren Jackson</p>"), `<p>${A("4", "Jaren Jackson Jr.")} and ${A("4", "Jaren Jackson")}</p>`);
for (const n of ["De’Aaron Fox", "De&#39;Aaron Fox", "De'Aaron Fox"]) assert.equal(linkNames(`<b>${n}</b>`), `<b>${A("5", n)}</b>`);
same("<p>Barnes had 30 and Flagg sat</p>", "a last name alone, nobody known on the page");
assert.equal(linkNames("<p>Cooper Flagg scored. With Flagg out, Matt Flagg played.</p>"), `<p>${A("13", "Cooper Flagg")} scored. With ${A("13", "Flagg")} out, Matt Flagg played.</p>`);
assert.equal(linkNames(`<a href="/player/6">x</a><p>KD now out</p>`), `<a href="/player/6">x</a><p>${A("6", "KD")} now out</p>`, "a link to him says he is on the page");
assert.equal(linkNames("<p>Luka Garza</p>"), `<p>${A("10", "Luka Garza")}</p>`);
assert.equal(linkNames("<p>Curaçao: Stephen Currÿ, Luka Doncic, Luka Dončić é</p>"), `<p>Curaçao: ${A("1", "Stephen Currÿ")}, ${A("9", "Luka Doncic")}, ${A("9", "Luka Dončić")} é</p>`, "accents don't matter, and stay as written");
assert.deepEqual(namesIn("**Cooper Flagg leads.** De’Aaron Fox⟦3⟧ and Flagg, not Barnes. 1. **Shai Gilgeous-Alexander**: <b>"), { "Cooper Flagg": "13", "De’Aaron Fox": "5", Flagg: "13", "Shai Gilgeous-Alexander": "14" }, "the players in an answer");
assert.deepEqual(namesIn("**Steph is shooting less.** Curry’s minutes are down, and KD noticed. Matt Curry didn’t."), { Steph: "1", Curry: "1", KD: "6" }, "nicknames, and a last name once he was named");
const only = "**The big change is availability: Curry is out again.** Duncan thought he was taking too many shots.";
assert.deepEqual(namesIn(only), {}, "Curry alone could be Seth");
assert.equal(namesIn(only, "What has changed for Steph?").Curry, "1", "a real answer (Dec 31 2026, /q/139) said only Curry: the question says which");
assert.deepEqual(namesIn(only, "whats changed for curry", 101), { Curry: "1" }, "or the man who stands on top");
assert.equal(linkNames("<p>Luka had 30. Steph Curry sat, Luka Samanic didn’t.</p>"), `<p>${A("9", "Luka")} had 30. ${A("1", "Steph Curry")} sat, Luka Samanic didn’t.</p>`, "a first name only he goes by");
same("<p>Curry had 30</p>", "a last name alone"); assert.equal(linkNames("<p>Harrison Barnes. Barnes had 30.</p>"), `<p>${A("3", "Harrison Barnes")}. Barnes had 30.</p>`, "Barnes is Scottie to most"); same("<p>Seth Steph Smith</p>", "someone else's middle");
same("<p>Twin Name</p>", "two men, one name"); same("<p>Stephen Curryson and Stephen Curry-Smith</p>", "part of a longer name");
for (const t of ["a", "button", "svg", "summary", "script", "style", "textarea"]) same(`<${t}><b>Kevin Durant</b></${t}>`, `inside <${t}>`);
same(`<span role="button" tabindex="0"><s>Kevin Durant</s></span>`, "an injured man's name opens his card"); same(`<i data-x="Kevin Durant"></i><img alt="Kevin Durant > all">`, "inside a tag");
assert.equal(linkNames("<button>x</button><template><h3>Kevin Durant</h3></template>"), `<button>x</button><template><h3>${A("6", "Kevin Durant")}</h3></template>`, "in the card behind a button");
assert.equal(linkNames("<h1>Kevin Durant</h1><p>KD and Stephen Curry</p>", "6"), `<h1>Kevin Durant</h1><p>KD and ${A("1", "Stephen Curry")}</p>`, "his own page");
const once = linkNames("<p>Shai Gilgeous-Alexander, SGA</p>"); assert.equal(linkNames(once), once, "twice is the same as once"); assert.match(once, />SGA<\/a>/);
assert.equal(goFace(101, "<svg class=\"pl\"></svg>"), `<svg data-man="/player/1" class="pl"></svg>`); assert.equal(goFace(999, "<svg></svg>"), "<svg></svg>");
for (const p of ["/", "/game/401", "/games/2026-12-28", "/news", "/news/said", "/hurt", "/brief", "/stats/with", "/player/1", "/team/bos", "/api/live/board", "/api/live/week", "/api/live/game/4"]) assert.ok(hasNames(p), p);
for (const p of ["/ask", "/q/1", "/account", "/login", "/api/chat", "/s/1-x", "/oauth/authorize", "/admin"]) assert.ok(!hasNames(p), p);
(async () => {
  const html = { "content-type": "text/html; charset=utf-8", "set-cookie": "a=b" }, r = await withNames(new Response("<title>Kevin Durant</title><main><p>Kevin Durant</p></main><nav>Kevin Durant</nav>", { headers: html }), "/news");
  assert.equal(await r.text(), `<title>Kevin Durant</title><main><p>${A("6", "Kevin Durant")}</p></main><nav>Kevin Durant</nav>`); assert.equal(r.headers.get("set-cookie"), "a=b");
  const w = await withNames(Response.json({ "20270101": "<p>Kevin Durant</p>" }), "/api/live/week"); assert.deepEqual(await w.json(), { "20270101": `<p>${A("6", "Kevin Durant")}</p>` });
  const ask = new Response("<main>Kevin Durant</main>", { headers: html }); assert.equal(await withNames(ask, "/ask"), ask);
  // coaches (his ask, Dec 31 2026: "you should be able to tap on his name and go to his coach page"): full names only
  setMen([{ espn: "1", pid: 1, name: "Jaylen Brown" }, { espn: "2", pid: 2, name: "Twin Name" }], [{ id: "31", name: "Mike Brown" }, { id: "32", name: "J.B. Bickerstaff" }, { id: "33", name: "Twin Name" }, { id: "34", name: "Jordi Fernandez" }]); const C = (id: string, w: string) => `<a class="toman" href="/coach/${id}">${w}</a>`;
  assert.equal(linkNames("<p>Mike Brown sat Jaylen Brown. Brown was angry. JB Bickerstaff, J. B. Bickerstaff and Jordi Fernández’s Nets.</p>"), `<p>${C("31", "Mike Brown")} sat ${A("1", "Jaylen Brown")}. Brown was angry. ${C("32", "JB Bickerstaff")}, ${C("32", "J. B. Bickerstaff")} and ${C("34", "Jordi Fernández")}’s Nets.</p>`, "Brown alone could be either");
  same("<p>Twin Name and Bickerstaff</p>", "a coach and a player with one name, and a coach's last name alone"); assert.equal(linkNames("<h1>Mike Brown</h1>", "c31"), "<h1>Mike Brown</h1>", "his own page");
  assert.deepEqual(namesIn("**Mike Brown trusts Jaylen Brown.**"), { "Mike Brown": "c31", "Jaylen Brown": "1" }, "in an answer, for tapNames in src/chatui.ts");
  const own = await withNames(new Response("<main><p>Mike Brown, Jaylen Brown</p></main>", { headers: html }), "/coach/31"); assert.equal(await own.text(), `<main><p>Mike Brown, ${A("1", "Jaylen Brown")}</p></main>`);
  // a long page and a whole league: this runs on every open
  setMen(Array.from({ length: 540 }, (_, i) => ({ espn: String(i), pid: i, name: `First${String.fromCharCode(97 + (i % 26))} Last${i}` }))); const long = "<p>The Celtics and Knicks played in New York and Firsta Last0 scored.</p>".repeat(4000), t = performance.now(); linkNames(long); const ms = performance.now() - t;
  assert.ok(ms < 1000, `${Math.round(ms)} ms`); console.log(`nametap: ok (${Math.round(long.length / 1000)} KB in ${Math.round(ms)} ms)`);
})();
