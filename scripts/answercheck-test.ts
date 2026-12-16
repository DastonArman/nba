// Unit tests for the quote checker's pure helpers. Run: npm run test:answercheck
import { extractQuotes, containment, absenceClaims, datesNear, dateOk, isTitle, titlesInTrace } from "../src/kbanswercheck";
let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error("FAIL", m); } else console.log("ok  ", m); };
const turn = "Look, I think Amen Thompson is the best young defender in the league right now, and the on-off numbers back it up. He changes every shot at the rim.";
const q = extractQuotes('Nate said “I think Amen Thompson is the best young defender in the league right now … He changes every shot at the rim.” on 2026-09-10. Short “too short”.');
ok(q.length === 1 && q[0].pieces.length === 2, "extracts one long quote, splits on ellipsis, ignores short quotes");
ok(q[0].pieces.every((p) => containment(p, turn) >= 0.95), "verbatim pieces pass at >=0.95");
ok(containment("I think Amen Thompson is the worst young defender in the league right now", turn) < 0.95, "one swapped word fails");
ok(containment("Amen Thompson, is THE best   young defender in the league right now!", turn) >= 0.95, "case and punctuation are ignored");
ok(absenceClaims("He never said anything about Giannis. He loves the Heat.").length === 1, "absence claim flagged");
ok(absenceClaims("He said the Heat are good.").length === 0, "plain claim not flagged");
ok(datesNear("on 2026-09-10 and Sept"). length === 1 && dateOk("2026-09-10", "2026-09-10") && !dateOk("2026-09-11", "2026-09-10") && dateOk("09-10", "2026-09-10"), "dates: iso and month-day");
ok(datesNear("on March 18, 2026").join() === "2026-03-18", "month name date");
ok(isTitle("Point Differential Day! ATL @ BOS; LAL @ SAS", ["Point Differential Day! ATL @ BOS; LAL @ SAS; MEM @ MIN"]) && !isTitle("I think Amen Thompson is the best young defender", ["Point Differential Day"]), "quoted episode titles are not treated as quotes");
ok(titlesInTrace('{"episode":"Cup QFs: PHI @ ATL; SAS @ DAL","x":1}{"episode":"A \\"B\\" C"}').length === 2, "titles pulled from a tool result");
process.exit(fails ? 1 : 0);
