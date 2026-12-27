/** What players are called on the site. Run: npm run test:shortnames */
import { inShort, shortName, shortNames } from "../src/shortnames";
let fails = 0, n = 0;
const is = (full: string, want: string) => { n++; const got = shortName(full); if (got !== want) { fails++; console.log("FAIL", full, "is called", got, "not", want); } };
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };

// Daston's own picks, Dec 27 2026
for (const [full, s] of [["Kevin Durant", "KD"], ["Victor Wembanyama", "Wemby"], ["Damian Lillard", "Dame"], ["Nikola Jokić", "Jokic"], ["Nikola Jokic", "Jokic"], ["LeBron James", "LeBron"], ["Shai Gilgeous-Alexander", "SGA"], ["Joel Embiid", "Embiid"], ["Tyrese Maxey", "Maxey"],
  ["Jayson Tatum", "Tatum"], ["Jaylen Brown", "JB"], ["Amen Thompson", "Amen"], ["Alperen Sengun", "Sengun"], ["Luka Dončić", "Luka"], ["Cooper Flagg", "Flagg"], ["Kyrie Irving", "Kyrie"]]) is(full, s);
// suffixes, accents, particles, double names
is("Kelly Oubre Jr.", "Oubre"); is("Jaren Jackson Jr.", "JJJ"); is("Tristan da Silva", "Da Silva"); is("Nickeil Alexander-Walker", "Alexander-Walker"); is("P.J. Washington", "PJ Washington"); is("De'Aaron Fox", "Fox"); is("Nene", "Nene"); is("?", "?");
// a namesake never borrows a star's name, on the list or not
is("Bronny James", "Bronny"); is("Mikal Bridges", "Bridges"); is("Miles Bridges", "Miles Bridges"); is("Sion James", "Sion James"); is("Justin Edwards", "Justin Edwards"); is("Seth Curry", "Seth Curry"); is("Thanasis Antetokounmpo", "Thanasis Antetokounmpo"); is("Jamal Murray", "Jamal Murray"); is("Michael Porter Jr.", "MPJ"); is("Tari Eason", "Tari"); is("Jabari Smith Jr.", "Jabari"); is("Jabari Walker", "Jabari Walker"); is("Brandin Podziemski", "Podz"); is("Keegan Murray", "Keegan Murray"); is("Donovan Mitchell", "Mitchell"); is("Ajay Mitchell", "Ajay Mitchell"); is("Mitchell Robinson", "Mitchell Robinson");
// someone nobody has heard of yet
is("Jalen Williams", "J-Dub"); is("Jaylin Williams", "Jaylin Williams"); is("Mark Williams", "Mark Williams"); is("Bennett Stirtz", "Stirtz"); is("Some Johnson", "Some Johnson");

const m = shortNames(["Jalen Williams", "Jaylin Williams", "Ace Sengun", "Alperen Sengun", "Kevin Durant", "Pat Newguy", "Pat Newguy Jr."]);
ok(m.get("Ace Sengun") === "Ace Sengun" && m.get("Alperen Sengun") === "Alperen Sengun", "two with the same last name in one game show both names", [...m]);
ok(new Set(m.values()).size === m.size, "nobody in a game shares a name with anyone else in it", [...m]);
const game = ["Luka Doncic", "Austin Reaves", "LeBron James", "Jaylen Brown", "Klay Thompson", "Jalen Williams", "Jaylin Williams", "Michael Porter Jr.", "Kevin Durant"], says = (t: string, want: string) => { const got = inShort(t, game); ok(got === want, t, got); };
says("Doncic's doubt shifts the load. If Doncic sits, Austin Reaves scores more.", "Luka's doubt shifts the load. If Luka sits, Reaves scores more.");
says("James and Brown ran with Michael Porter Jr. Then Kevin Durant came in.", "LeBron and JB ran with MPJ. Then KD came in.");
says("Coach Mike Brown called James Harden over. Williams and Klay Thompson watched.", "Coach Mike Brown called James Harden over. Williams and Klay watched.");
says('Redick said "Doncic is fine" and “Durant was great.” Durant agreed.', 'Redick said "Doncic is fine" and “Durant was great.” KD agreed.');
says("Brownsville and Durant-like shots stay as they are.", "Brownsville and Durant-like shots stay as they are.");
ok(inShort("Losing James hurts. Bronny James sat.", ["LeBron James", "Bronny James"]) === "Losing LeBron hurts. Bronny sat.", "James is LeBron, even with Bronny in the game");
ok(inShort("Both missed stars: Luka Doncic and Joel Embiid. Doncic’s absence hurt.", ["Austin Reaves"]) === "Both missed stars: Luka and Joel Embiid. Luka’s absence hurt.", "a star who sat is in no box score and still gets his name");
ok(inShort("Luka Doncic’s 30 and Michael Porter Jr.'s 20", ["Luka Dončić", "Michael Porter Jr."]) === "Luka’s 30 and MPJ's 20", "one player spelled two ways is one player", inShort("Luka Doncic’s 30 and Michael Porter Jr.'s 20", ["Luka Dončić", "Michael Porter Jr."]));
console.log(`${n - fails}/${n} short name checks passed`); if (fails) process.exit(1);
