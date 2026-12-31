/** The stories on top of Team rankings, Season in chapters, How teams play and Everyone who’s hurt, on real numbers of Dec 30 and 31 2026. Add each one that reads wrong. `--html <dir>` writes the pages. */
import * as fs from "node:fs";
import {gunzipSync} from "node:zlib";
import {teamsHtml} from "../src/statspage";
import {leagueHtml} from "../src/chapterspage";
import {stylesHtml} from "../src/stylespage";
import {hurtHtml} from "../src/hurtlist";
import {rankStories} from "../src/rankstories";
import {styleStories} from "../src/stylestories";
import {backSaid,hurtStories} from "../src/hurtstories";
import {paceOf} from "../src/gamelog";
import {stylesOf} from "../src/styles";
import {withWhy,SAID} from "../src/stylewhy";
import {teamNumbers} from "../stats/src/teamnums";
import {chapterStories} from "../src/chapterstories";
import {chaptersOf} from "../src/chapters";
import {worth} from "../src/teamrating";
import { pairSay } from "../src/pairsay";
import { pairHtml } from "../src/pairpage";
import { FONT_PATH, fontFile } from "../src/font";
import type { TopStory } from "../src/topstories";
const J=(f:string)=>JSON.parse(fs.readFileSync(f,"utf8")),now=new Date("2026-12-31T18:10:00Z"),X=J("scripts/fixtures/topstories-dec31.json"),R=X.rank,O=X.odds,N=X.now,B=J("scripts/fixtures/before-dec30.json"),men=X.hurt;
const F=JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/chapters-dec30.json.gz")).toString()),abbr=new Map<string,string>(F.teams.map((t:any)=>[t[1],t[2]])),idOf=new Map([...abbr].map(([a,b])=>[b,a])),rates=new Map<number,any>(F.men.map((m:any)=>[m[0],[m[4],m[5]]]));
const stars:any={...B.stars,...F.stars};if(!stars["30"]?.length)stars["30"]=[{pid:64,espn:"4433241",name:"Brandon Miller"}];
const D=chaptersOf({games:F.games.map((g:any)=>({id:g[0],night:g[1],home:g[2],away:g[3],hs:g[4],aws:g[5],d:g[6],luck:g[7]===null?null:g[7]-g[8],...(g[0]==="401909456"?{off:true}:{}),men:g[9].split(";").map((x:string)=>{const [e,s,m,p]=x.split(":");return [e,s,+m,+p]})})),teams:F.teams.map((t:any)=>({id:t[1],abbr:t[2],name:t[3]})),rating:new Map(F.rank.teams.map((t:any)=>[t.abbr,t.rating])),men:new Map(F.men.map((m:any)=>[m[1],{pid:m[0],name:m[2]}])),worth:(p:number,m:number)=>worth(...(rates.get(p)??[null,null]) as [any,any],m),stars:new Map(Object.entries(F.stars).map(([id,l])=>[abbr.get(id)!,l as any])),swings:{},luck:true,notes:new Map()} as any);
const T:any={v:2,at:now.toISOString(),season:"2026-27",teams:N.map((t:any)=>({abbr:t[0],full:t[1],now:t[2],off:t[3],def:t[4],fullOff:t[5],fullDef:t[6],men:t[7].map((m:any)=>({pid:m[0],name:m[1],worth:m[2],cost:m[3],avail:m[4]}))}))};
const [H,...Q]=fs.readFileSync("scripts/fixtures/styles-dec30.csv","utf8").trim().split("\n").map(l=>l.split(",")),own=new Map<string,any>(),opp=new Map<string,any>(),ID:any={};for(const [a,id,s,...v] of Q){ID[a]=id;(s==="t"?own:opp).set(a,Object.fromEntries(H.slice(3).map((k,i)=>[k,+v[i]])));}
const S=withWhy(stylesOf([...own].map(([abbr,c])=>({abbr,n:teamNumbers(c,opp.get(abbr)!),pace:paceOf(c)!,fast:c.Fast})),"2026-12-30")!,new Map(Object.entries(SAID).flatMap(([a,e])=>(e.men??[]).map(m=>[m,a] as [string,string]))),now);
const off=new Map(R.teams.map((t:any)=>[t.abbr,t.off])),sides:any=Object.fromEntries(B.teams.map((t:any)=>[t.abbr,{nick:({"Timberwolves":"Wolves","Trail Blazers":"Blazers","Mavericks":"Mavs","Cavaliers":"Cavs"} as any)[t.short]??t.short,id:ID[t.abbr],pid:stars[ID[t.abbr]]?.[0]?.pid??null,off:off.get(t.abbr)}]));

const hf=(espn:string,pid:number,name:string,on:number[],off:number[],n:number):any=>{const o=(x:number[])=>({load:x[0],pts:x[1],fga:x[2],fta:x[3],ast:x[4]});return{espn,pid,name,on:o(on),off:o(off),n}};
const c=(l:any[])=>l.map(([min,...p])=>({min,place:p.length?p:null})), SE=["2026-27","2025-26"];
const L:[string,string,string,any][]=[["luka","Lakers","LAL",{"team": "13", "seasons": ["2026-27", "2025-26"], "a": {"espn": "3945274", "pid": 233, "name": "Luka Doncic", "on": {"load": 59.1, "pts": 32.558, "fga": 23.14, "fta": 8.605, "ast": 7.512}, "off": {"load": 67.1, "pts": 35.67, "fga": 24.21, "fta": 10.76, "ast": 8.807}, "n": 3219}, "b": {"espn": "4066457", "pid": 244, "name": "Austin Reaves", "on": {"load": 33.2, "pts": 20.256, "fga": 13.837, "fta": 4.767, "ast": 4.605}, "off": {"load": 56.6, "pts": 31.007, "fga": 20.67, "fta": 10.235, "ast": 7.148}, "n": 2235}, "cells": [{"min": 1553, "place": [4, 1, 9]}, {"min": 1552, "place": [14, 8, 20]}, {"min": 1105, "place": [15, 11, 18]}, {"min": 984, "place": [18, 21, 9]}]}],
["shai","Thunder","OKC",{team:"25",seasons:SE,a:hf("4278073",360,"Shai Gilgeous-Alexander",[46.6,28.04,19.23,7.19,5.87],[56,34.27,22.95,9.34,6.82],1252),b:hf("4593803",371,"Jalen Williams",[35,17.37,14.8,3.12,6.77],[47.9,25.92,19.82,7.11,6.52],897),cells:c([[594,1,2,1],[2676,1,2,1],[434,3,10,1],[1490,5,17,1]])}],
["cade","Pistons","DET",{team:"8",seasons:SE,a:hf("4432166",143,"Cade Cunningham",[55.7,25.47,19.46,5.99,10.6],[56,24.92,20.35,5.98,9.61],1983),b:hf("3157465",157,"Duncan Robinson",[21.8,15.88,11.93,1.84,2.28],[27,17.64,12.83,2.77,3.46],2385),cells:c([[1700,1,1,4],[987,4,11,2],[1175,4,8,3],[1499,8,24,1]])}],
["steph","Warriors","GSW",{team:"9",seasons:["2026-27"],a:hf("3975",163,"Stephen Curry",[44.9,31.57,18.81,7.73,4.25],[57.4,38.05,23.39,8.89,6.08],481),b:hf("5175737",167,"Yaxel Lendeborg",[32.2,19.59,14.43,3.74,4.12],[42.2,21.47,17.54,5.56,5.22],582),cells:c([[279],[240],[782,22,23,19],[223]])}],
["wemby","Spurs","SAS",{team:"24",seasons:SE,a:hf("5104157",476,"Victor Wembanyama",[47.6,33,21.84,8.87,3.73],[48.6,31.74,22.88,8.77,3.46],2472),b:hf("4066259",465,"De'Aaron Fox",[34.6,16.3,12.55,3.07,7.41],[45.7,24.37,19.18,5.34,6.62],2628),cells:c([[1646,1,1,1],[1224,1,4,1],[1255,5,6,6],[1335,5,11,3]])}]];

let n = 0, bad = 0; const ok = (c: boolean, what: string, got: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", what, got); } };
const text = (h: string) => h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "’").replace(/\s+/g, " "), at = (l: TopStory[], k: string) => l.find((x) => x.lesson === k)!;
/** What holds for every story on every page: a man in the picture, no team twice, five at most, room for its words, no dash, no reason nobody knows. */
const sane = (name: string, l: TopStory[], most = 5) => { ok(l.length <= most && new Set(l.map((x) => x.team)).size === l.length, `${name}: nobody twice, ${most} at most`, l.map((x) => x.title));
  ok(!!l[0].nums && !!l[0].nums.cap && l[0].nums.rows.length === 2 && l[0].nums.rows.some((q) => q[2]) && l[0].nums.rows.every((q) => q[0].length <= 18), `${name}: two lines on the poster, what they count over them`, l[0].nums);
  for (const x of l) { ok(x.pid > 0 && !!x.team && x.href.startsWith("/"), `${name}: a face and a page`, x); ok(x.title.length <= 58 && x.under.length <= 215, `${name}: fits`, [x.title.length, x.under.length, x]); ok(!/[–—]|because|\bdue\b|\bhot\b|\bcold\b|undefined|NaN|null/i.test(`${x.title} ${x.under} ${x.note ?? ""} ${JSON.stringify(x.nums ?? "")}`), `${name}: words`, x); } };
(async () => {
  // Team rankings
  const rs = rankStories(R, T, stars, idOf, D.league); sane("rankings", rs); ok(rs.map((x) => x.lesson).join() === "best,record,healthy,climb,ends", "five lessons", rs);
  ok(rs[0].title === "The Spurs and Celtics are a step ahead" && rs[0].nums!.rows.map((q) => q.join(" ")).join() === "Spurs +9 true,Celtics +8 true" && at(rs, "record").title === "The 76ers aren’t as good as their record" && at(rs, "ends").under === "8th on offense, 28th on defense.", "Dec 31", rs);
  ok(at(rs, "climb").under === "From 29th to 22nd in four weeks. Most of it was shooting luck.", "a climb says when it was luck", at(rs, "climb")); ok(!/luck/.test(at(rankStories(R, T, stars, idOf, []), "climb").title), "and only then");
  const nudge = (d: number) => ({ ...R, teams: R.teams.map((t: any, i: number) => (i ? t : { ...t, rating: R.teams[1].rating + d })) }); ok(/neck and neck/.test(rankStories({ ...nudge(0.2), teams: nudge(0.2).teams.map((t: any, i: number) => (i === 2 ? { ...t, rating: R.teams[1].rating - 0.5 } : t)) }, null, stars, idOf)[0].title) && /step ahead of everyone/.test(rankStories(nudge(4), null, stars, idOf)[0].title), "the lead follows the gap");
  ok(!rankStories(R, null, stars, idOf).some((x) => x.lesson === "healthy") && rankStories({ ...R, teams: [] }, T, stars, idOf).length === 0, "without a list, without a story");
  const rp = text(await teamsHtml({ ...R, behind: false }, T, O, rs).text()); ok(rs.every((x) => rp.includes(x.title)) && rp.indexOf(rs[4].title) < rp.indexOf("Every team"), "stories over the map");
  // Season in chapters
  const cs = D.told!; sane("chapters", cs); ok(cs.map((x) => x.lesson).join() === "turn,won,odd,fine,lost" && cs[0].title === "The Hornets turned around, with a lot of luck" && at(cs, "won").title === "The Celtics have won 12 in a row", "Dec 30", cs.map((x) => x.title));
  ok(cs.every((x) => { const l = D.league.find((q) => abbr.get(x.team) === q.abbr)!; return [x.under, x.title].join(" ").includes(`${l.w}-${l.l}`) || x.title.includes(String(l.w + l.l)); }), "the records are the rows' own"); ok(chapterStories([]).length === 0, "none early in the season");
  const cp = text(await leagueHtml(D.league, cs).text()); ok(cs.every((x) => cp.includes(x.title)), "on the page");
  // How teams play
  const ss = styleStories(S, sides); sane("styles", ss); ok(ss[0].title === "The Pelicans get to the rim and the line" && ss[0].note === "The most in the league in both. Also 34 free throws for every 100 shots. Average: 27. Still, their offense ranks 27th." && ss[0].nums!.rows.map((q) => q[1]).join() === "27%,38%", "how often is not how well", ss[0]);
  ok(ss.slice(1).every((x) => /the (most|fewest|slowest|fastest) in the league\. Average: \d+%?\.$/.test(x.under)), "every number beside the average", ss.map((x) => x.under)); ok(new Set(ss.map((x) => x.lesson)).size === ss.length, "one habit each");
  // Everyone who's hurt
  const hs = hurtStories(men, T, now); sane("hurt", hs); ok(hs.map((x) => x.lesson).join() === "most,new,need,fine,next" && hs[0].title === "No team is missing more than the Raptors", "Dec 31", hs.map((x) => x.title));
  ok(!hs.some((x) => /Out:.*(Steph|Flagg|Quickley|KD)/.test(x.under + (x.note ?? ""))), "a man in doubt is not called out"); ok(at(hs, "fine").under.startsWith("11-2 without him, 18-4 with him.") && at(cs, "fine").under.startsWith("9-1 since Dec 13, 20-5 before."), "the Spurs are 29-6 on both pages"); ok(hurtStories([], null, now).length === 0, "nobody hurt, nothing said");
  for (const [b, want] of [["Jan 9 or later", "He is out until at least Jan 9."], ["Maybe Saturday", "He may play Saturday."], ["Weeks from Dec 14", "He is out for weeks."], ["Mid to late January", "He should be back in mid to late January."], ["Jan 9 to 16", "He should be back between Jan 9 and 16."], ["Next season", "He is out for the season."], ["All-Star or later", "He is out until at least the All-Star break."], ["Not tonight", "He won’t play tonight."]]) ok(backSaid(b) === want, b, backSaid(b));
  const hp = text(await hurtHtml({ at: 0, seen: "2026-12-31T18:00:47.549Z", men }, now, false, T).text()); ok(hs.every((x) => hp.includes(x.title)) && hp.indexOf(hs[4].title) < hp.indexOf("Stars first"), "stories over the list");
  // two teammates
  const say = L.map(([k, , , p]) => [k, pairSay(p, X.cuts)] as const), of = (k: string) => say.find((x) => x[0] === k)![1];
  ok(say.map(([, q]) => q.kind).join() === "one,both,none,one,one" && of("luka").title === "Reaves scores like a star without Luka" && of("cade").title === "Their scoring barely changes without each other" && of("steph").title === "Steph scores more without Yaxel", "five real pairs", say.map(([, q]) => q.title));
  ok(/Only 280 minutes together/.test(of("steph").under) && say.filter(([, q]) => /Only \d+ minutes/.test(q.under)).length === 1 && of("wemby").under.includes("Wemby scores about the same, 33 with Fox and 32 without."), "few minutes, and the one who stays the same", say.map(([, q]) => q.under));
  for (const [k, nick, ab, p] of L) { const html = await pairHtml(p, nick, ab, "2026-27", "2026-12-30", X.cuts).text(), gone = (html.match(/class="im i2 gone"/g) ?? []).length; ok(text(html).includes(of(k).title) && gone === (of(k).kind === "one" ? 1 : 0), `${k}: gray only for the man off the floor`, gone); }

  const w = process.argv.indexOf("--html"); if (w > 0) { const dir = process.argv[w + 1]; fs.mkdirSync(dir, { recursive: true }); const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`, pair = (k: string) => { const [, nick, ab, p] = L.find((x) => x[0] === k)!; return pairHtml(p, nick, ab, "2026-27", "2026-12-30", X.cuts); };
    for (const [f, r] of [["teamstories", teamsHtml({ ...R, behind: false }, T, O, rs)], ["hurtstories", hurtHtml({ at: 0, seen: "2026-12-31T18:00:47.549Z", men }, now, false, T)], ["stylestories", stylesHtml(S, sides)], ["pairgray", pair("luka")], ["pairboth", pair("shai")], ["pairsame", pair("cade")], ["pairlong", pair("wemby")], ["chapterstories", leagueHtml(D.league, cs)]] as const) fs.writeFileSync(`${dir}/${f}.html`, (await r.text()).replaceAll(FONT_PATH, font)); for (const l of [rs, cs, ss, hs]) console.log(l.map((x) => `${x.title} | ${x.under}`).join("\n") + "\n"); }
  console.log(`topstories: ${n} checks ${bad ? `, ${bad} FAILED` : "passed"}`); if (bad) process.exit(1);
})();
