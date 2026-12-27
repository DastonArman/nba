/** What players are called on the site. Run: npm run test:shortnames */
import { shortName, shortNames } from "../src/shortnames";
let fails = 0, n = 0;
const is = (full: string, want: string) => { n++; const got = shortName(full); if (got !== want) { fails++; console.log("FAIL", full, "is called", got, "not", want); } };
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };

// Daston's own picks, Dec 27 2026
for (const [full, s] of [["Kevin Durant", "KD"], ["Victor Wembanyama", "Wemby"], ["Damian Lillard", "Dame"], ["Nikola Jokić", "Jokic"], ["Nikola Jokic", "Jokic"], ["LeBron James", "LeBron"], ["Shai Gilgeous-Alexander", "SGA"], ["Joel Embiid", "Embiid"], ["Tyrese Maxey", "Maxey"],
  ["Jayson Tatum", "Tatum"], ["Jaylen Brown", "JB"], ["Amen Thompson", "Amen"], ["Alperen Sengun", "Sengun"], ["Luka Dončić", "Luka"], ["Cooper Flagg", "Flagg"], ["Kyrie Irving", "Kyrie"]]) is(full, s);
// suffixes, accents, particles, double names
is("Kelly Oubre Jr.", "Oubre"); is("Jaren Jackson Jr.", "Jaren Jackson"); is("Tristan da Silva", "Da Silva"); is("Nickeil Alexander-Walker", "Alexander-Walker"); is("P.J. Washington", "PJ Washington"); is("De'Aaron Fox", "Fox"); is("Nene", "Nene"); is("?", "?");
// a namesake never borrows a star's name, on the list or not
is("Bronny James", "Bronny"); is("Mikal Bridges", "Bridges"); is("Miles Bridges", "Miles Bridges"); is("Sion James", "Sion James"); is("Justin Edwards", "Justin Edwards"); is("Seth Curry", "Seth Curry"); is("Thanasis Antetokounmpo", "Thanasis Antetokounmpo"); is("Jamal Murray", "Jamal Murray"); is("Michael Porter Jr.", "MPJ"); is("Tari Eason", "Tari"); is("Jabari Smith Jr.", "Jabari"); is("Jabari Walker", "Jabari Walker"); is("Brandin Podziemski", "Podz"); is("Keegan Murray", "Keegan Murray"); is("Donovan Mitchell", "Mitchell"); is("Ajay Mitchell", "Ajay Mitchell"); is("Mitchell Robinson", "Mitchell Robinson");
// someone nobody has heard of yet
is("Bennett Stirtz", "Stirtz"); is("Some Johnson", "Some Johnson");

const m = shortNames(["Jalen Williams", "Jaylin Williams", "Ace Sengun", "Alperen Sengun", "Kevin Durant", "Pat Newguy", "Pat Newguy Jr."]);
ok(m.get("Ace Sengun") === "Ace Sengun" && m.get("Alperen Sengun") === "Alperen Sengun", "two with the same last name in one game show both names", [...m]);
ok(new Set(m.values()).size === m.size, "nobody in a game shares a name with anyone else in it", [...m]);
console.log(`${n - fails}/${n} short name checks passed`); if (fails) process.exit(1);
