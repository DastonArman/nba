/** Who a team is, on top of its page: all 30 teams as they stood on Dec 31 2026 (stars, title odds and records of that night). Add each sentence that reads wrong. Run: npm run test:whoarethey */
import * as fs from "node:fs";
import { textWidth } from "../src/charts";
import { stay, whereTheyStand, whoAreThey, type Team } from "../src/whoarethey";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, JSON.stringify(x)); } };
const X: Record<string, Team> = JSON.parse(fs.readFileSync("scripts/fixtures/whoarethey-dec31.json", "utf8")), say = (t: string, o: Partial<Team> = {}) => whoAreThey({ ...X[t], ...o });
for (const t of Object.keys(X)) {
  const s = say(t), wide = textWidth(s, 18, 700) / 344; console.log(` ${t.padEnd(5)}${wide.toFixed(1)}  ${s}`);
  ok(s && wide <= 2.6 && !/undefined|null|NaN|\.\.|[–—]| a (8|11|18)%/.test(s), `${t}: three lines at most, and clean`, s);
  const lead = X[t].leads[0]; if (/^Built around/.test(s)) ok(!lead.hurt || /now hurt/.test(s), `${t}: a team built around a hurt man says he is hurt`, s);
  if (/^Led by/.test(s)) ok(!X[t].leads.some((l) => l.hurt && s.includes(l.name)) || /injured|both hurt/.test(s), `${t}: nor does a pair hide it`, s);
}
ok(Object.keys(X).length === 30, "all 30 teams");
const is = (t: string, w: string) => ok(say(t) === w, `${t} reads as agreed`, say(t));
is("SA", "Built around Victor Wembanyama, the favorite for MVP. Bettors give them the best title chance: 28%.");
is("MIL", "Starting over after 13 seasons with Giannis Antetokounmpo. The second worst record in the NBA.");
is("PHI", "LeBron James and Jaylen Brown joined Maxey and Embiid. Bettors give them an 8% title chance.");
is("SAC", "Building around Darius Acuff Jr., the favorite for Rookie of the Year. The worst record in the NBA.");
is("TOR", "Led by Scottie Barnes and Kawhi Leonard, both hurt. Bettors call them a long\u00a0shot: a 2% title chance.");
ok(/^Giannis Antetokounmpo’s first season here/.test(say("MIA")), "a star who just arrived comes first", say("MIA"));
ok(/A top 10 record, but bettors give them under a 1% title chance/.test(say("MEM")), "a good record the odds don't believe says both", say("MEM"));
ok(whereTheyStand({ ...X.SA, title: null, favorite: false }) === "A top 10 record in the NBA.", "without the odds, the record stands alone");
ok(whoAreThey({ ...X.SA, leads: [], title: null, favorite: false, byRecord: null }) === "", "nothing known, nothing said");
ok(stay([2019, 2020, 2022, 2023, 2024, 2025]) === 7 && stay([2014, 2015, 2020, 2021]) === 2 && stay([]) === 0, "a year lost to injury still counts, an earlier stay doesn't");
console.log(`whoarethey: ${n - bad} of ${n} passed`); if (bad) process.exit(1);
