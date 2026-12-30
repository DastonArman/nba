// Teams by season (PBPStats, one request per team) and head coaches (ESPN). Synthetic fixtures, real payload shapes.
import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { fillPlayerTeams, nextSeasons, parseCoach, runPlayerTeams, saveCoaches } from "../src/teamhist";

let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const db = makeDb(["0001_init", "0008_teams_by_season"].map((f) => readFileSync(`migrations/${f}.sql`, "utf8")).join("\n")), rows = (q: string) => db.raw.prepare(q).all() as any[];
for (let t = 1; t <= 30; t++) db.raw.prepare("INSERT INTO teams(team_id,espn_id,nba_id,abbr,name,updated_at) VALUES(?,?,?,?,?,'x')").run(t, String(t), "T" + t, "A" + t, "Team " + t);
for (let p = 1; p <= 300; p++) db.raw.prepare("INSERT INTO players(player_id,name,name_norm,nba_id,active,updated_at) VALUES(?,?,?,?,1,'x')").run(p, "P" + p, "p" + p, "N" + p);
const team = (t: number, extra: any[] = []) => ({ multi_row_table_data: [...Array.from({ length: 10 }, (_, i) => ({ EntityId: "N" + ((t - 1) * 10 + i + 1), TeamId: "T" + t, Name: "x", Minutes: 100, GamesPlayed: 5, Points: 9, Assists: 1, Rebounds: 1 })), ...extra] });
const traded = { EntityId: "N1", TeamId: "T2", Name: "x", Minutes: 50, GamesPlayed: 3, Points: 9, Assists: 1, Rebounds: 1 };
let asked = 0; const get = (over: Record<number, any> = {}) => async (u: string) => { asked++; const t = +u.match(/TeamId=T(\d+)$/)![1]; return over[t] ?? team(t, t === 2 ? [traded] : []); };

let r: any = await runPlayerTeams({ DB: db }, get(), { season: "2025-26" });
ok(r.ok && r.rows === 301 && rows("SELECT team_id t, games g FROM player_teams WHERE player_id=1 ORDER BY 1").map((x) => `${x.t}:${x.g}`).join() === "1:5,2:3", "a traded player has a row for each team");
await runPlayerTeams({ DB: db }, get(), { season: "2025-26" }); ok(rows("SELECT COUNT(*) n FROM player_teams")[0].n === 301, "running a season again adds nothing twice");
r = await runPlayerTeams({ DB: db }, get({ 7: { multi_row_table_data: [] } }), { season: "2003-04" }); ok(r.ok, "29 teams is a full league before 2004");
r = await runPlayerTeams({ DB: db }, get({ 7: { multi_row_table_data: [] }, 8: { multi_row_table_data: [] } }), { season: "2010-11" });
ok(!r.ok && !rows("SELECT 1 FROM player_teams WHERE season='2010-11'").length && rows("SELECT note n FROM snapshots WHERE status='rejected'")[0].n.includes("only 28"), "missing teams: nothing is saved, and it says why");
r = await runPlayerTeams({ DB: db }, get({ 3: team(4) }), { season: "2011-12" }); ok(!r.ok && /got another/.test(r.error), "an answer for the wrong team is refused");

const now = new Date("2026-12-26T12:00:00Z"), n = await nextSeasons(db, now, 4); ok(n.join() === "2026-27,2024-25,2023-24,2022-23", "this season first, then the newest one missing");
asked = 0; await fillPlayerTeams({ DB: db }, get(), 2, 0, now); ok(asked === 60 && !(await nextSeasons(db, now, 99)).includes("2026-27"), "a season costs 30 requests and is not asked again");
ok((await nextSeasons(db, new Date("2027-01-04T12:00:00Z"), 1))[0] === "2026-27", "this season is refreshed after a week");
{ const two = new Date("2026-12-28T12:00:00Z"), has = async (at: string) => { db.raw.prepare("UPDATE players SET updated_at=?").run(at); return (await nextSeasons(db, two, 99)).includes("2026-27"); };
  ok(!(await has("2026-12-20T00:00:00Z")) && (await has("2026-12-27T00:00:00Z")), "and a day after a roster changed, so a man traded twice in a week keeps his games in between"); }
for (let i = 0; i < 3; i++) await runPlayerTeams({ DB: db }, get({ 3: team(4) }), { season: "2022-23" }, now.toISOString()); ok(!(await nextSeasons(db, now, 99)).includes("2022-23"), "three failures in a day: wait for tomorrow");

ok(parseCoach({ coach: [{ id: "2529241", firstName: "Jamahl", lastName: "Mosley", experience: 5 }] })?.name === "Jamahl Mosley" && parseCoach({ coach: [] }) === null && parseCoach({}) === null, "head coach from the team page, or nobody");
await saveCoaches(db, new Map([["3", { espn_id: "9", name: "A B" }]]), "2026-12-01"); await saveCoaches(db, new Map([["3", { espn_id: "9", name: "A B" }]]), "2026-12-26"); const c = rows("SELECT * FROM coaches"); ok(c.length === 1 && c[0].first_seen === "2026-12-01" && c[0].last_seen === "2026-12-26", "a coach's first and last day are kept");
console.log(fails ? fails + " FAILED" : "ALL PASS"); if (fails) process.exit(1);
