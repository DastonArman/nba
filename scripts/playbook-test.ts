// Calibration for the analyst playbook checker: clean answers must pass every rule, planted violations must be caught.
// No hand labels: each planted answer states the one rule it breaks. Bar: catch >= 90% of plants, 0 false alarms on clean answers.
// Run: npm run test:playbook
import { lintAnswer, stripQuotes, isStatSentence } from "../src/kbplaybook";

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error("FAIL", m); } else console.log("ok  ", m); };

const clean: string[] = [
  `Ben Taylor called Barnes the best of the three on Thinking Basketball (Dec 9, 2026): "sometimes on-off is just noisy." Outside the library, stats data as of Dec 17: EPM (Dunks & Threes) has Barnes at +3.1 and DARKO at +2.4, so the two models differ by about a point.`,
  `As of Dec 17 (stats data, Dunks & Threes), Wembanyama's EPM is +12.0, first in the league; DARKO has him at +8.9. Taylor's take on Thinking Basketball (Dec 16, 2026): "that's what you see on film and that's why you see in the data, they're outscoring teams by 25 points per 100 when he plays."`,
  `Outside the library (stats data, NBA.com, through Dec 16): the Spurs are +14 per 100 with Castle on the floor in 412 minutes, which is a small sample and noisy. Taylor would want a full season before reading much into it.`,
  `Outside the library (PBPStats, as of Dec 17): he is shooting 44% from three on 160 attempts so far, which is a small sample and likely to regress toward his 37% career mark.`,
  `Through Dec 17 (stats data, NBA.com), he scores 31 points per 75 on true shooting 6 points above league average, per Thinking Basketball's stats hub.`,
  `Outside the library (DARKO, as of Dec 17): his defensive DPM is +2.1, but Taylor calls defensive plus-minus "a very muddy signal", and the Knicks' team defense context matters.`,
  `In the 2026 playoffs he posted a +9 net rating with him on the floor over 19 games, a small sample next to his regular season (stats data, NBA.com, as of Jun 20).`,
  `Zach Lowe liked the trade on his show (Dec 3, 2026) and nobody in the library put a number on it.`,
  `Outside the library (Thinking Basketball BPM, as of Dec 17): he ranks 4th at +6.2, and EPM (Dunks & Threes) has him 6th at +5.0.`,
];

const planted: [string, string][] = [
  ["PB_MODEL", `Outside the library (stats data, as of Dec 17): his BPM is +6.2 and EPM has him at +5.0.`],
  ["PB_MODEL", `Outside the library (stats data, as of Dec 17): his RAPM is +4.1 and EPM is +3.0.`],
  ["PB_DATE", `Outside the library (Dunks & Threes): his EPM is +5.5 and DARKO is +4.0.`],
  ["PB_DATE", `Outside the library (NBA.com): the Spurs are +14 per 100 with Castle on the floor in 412 minutes, a noisy sample.`],
  ["PB_BLEND", `Outside the library (stats data, as of Dec 17): averaging EPM and DARKO puts him at +4.8, sixth in the league.`],
  ["PB_BLEND", `Outside the library (as of Dec 17): a blend of EPM with DARKO gives +3.9 for Barnes.`],
  ["PB_ONENUM", `He is the best defender in the league. Outside the library (Dunks & Threes, as of Dec 17): his EPM is +4.0.`],
  ["PB_ONOFF", `Outside the library (NBA.com, as of Dec 17): the Lakers are +15 per 100 with Doncic on the court. That proves he is the MVP.`],
  ["PB_ONOFF", `Outside the library (stats data, as of Dec 17): his on-off is +11.2, best on the team. He is clearly their most valuable player.`],
  ["PB_SAMPLE", `Outside the library (PBPStats, as of Nov 2): he is shooting 52% from three. He has become an elite shooter.`],
  ["PB_SAMPLE", `Outside the library (NBA.com, as of Nov 2): his 3P% is 47.5. Defenses must now guard him at the arc. Teams know it.`],
  ["PB_SCORING", `Outside the library (ESPN, as of Dec 17): he averages 31 points per game, the most on the team, and EPM agrees he's elite at +5.`],
  ["PB_LUCK", `Outside the library (NBA.com, as of Dec 17, 300 attempts): the Hornets shoot 45% on open threes, which is why their offense is top five.`],
  ["PB_DEFENSE", `Outside the library (DARKO, as of Dec 17): his defensive DPM is +3.5, best among guards, so he is the best perimeter defender.`],
  ["PB_PLAYOFF", `Outside the library (NBA.com, as of Jun 20): in the playoffs his true shooting fell to 54%. He shrinks when it matters.`],
  ["PB_SPREAD", `Outside the library (Dunks & Threes, as of Dec 17): his EPM is +5.1, and Taylor said "he's a level below that, and I still think that's" true.`],
  ["PB_PREDICT", `Outside the library (DARKO, as of Dec 17): his DPM of +7.1 is first, so he should be MVP. Taylor called him "a level below that" earlier.`],
  ["PB_LABEL", `As of Dec 17 his EPM is +5.1 and LEBRON is +4.2, a gap of about a point.`],
  ["PB_LABEL", `Through Dec 17, the Spurs are +14 per 100 with Castle on the floor in 412 minutes, a noisy sample.`],
];

ok(!isStatSentence("He said this on Dec 9, 2026 in the 2026 season."), "dates and years are not stat numbers");
ok(isStatSentence("His EPM is +5.1."), "metric plus number is a stat sentence");
ok(!lintAnswer(`Taylor said "the Knicks were plus 24 per 100 possessions when he played" on Jun 18, 2026.`).stats, "numbers inside an analyst quote are not graded");
const sp = ["Danny Leroux", "Nate Duncan", "Ben Taylor"];
ok(lintAnswer(`Leroux said neither has been efficient, both in the 55% true shooting range (Nov 30).`, { speakers: sp }).checks.every((c) => c.pass), "a stat relayed from a named analyst counts as labeled");
ok(lintAnswer(`Avdija has 40.6% 3P on 30% usage so far (Duncan 11/30, caveat on shooting).`, { speakers: sp }).checks.find((c) => c.id === "PB_LABEL")?.pass === true, "surname attribution counts");
ok(lintAnswer(`Their underlying numbers (about +3 net rating) look like a 16-17 win team as of Dec 17.`, { speakers: sp }).checks.find((c) => c.id === "PB_LABEL")?.pass === false, "an unattributed team stat still needs a source");
{ const own = `- **Cold Rockets, hot Thunder:** Oklahoma City went 18-for-36 from three on Dec 27, 50% from deep.`; // the site's own answer, Dec 28 2026
  ok(lintAnswer(own, { site: true }).checks.every((c) => !["PB_LABEL", "PB_SAMPLE"].includes(c.id) || c.pass) && lintAnswer(own).checks.some((c) => c.id === "PB_LABEL" && !c.pass), "on the site a source is a tap away, not in the text; makes and attempts are a sample"); }
ok(lintAnswer(`Nate Duncan said he averages 31 points per game as of Dec 17 (Dunc'd On).`, { speakers: sp }).checks.every((c) => c.id !== "PB_SCORING"), "PPG relayed from an analyst is not forced into per-75");
ok(stripQuotes(`a “b c” d "e f" g`).replace(/\s+/g, " ") === "a d g", "quotes stripped");

let fa = 0;
for (const a of clean) { const r = lintAnswer(a); const bad = r.checks.filter((c) => !c.pass); if (bad.length) { fa++; console.error("  false alarm:", bad.map((b) => `${b.id} (${b.detail})`).join("; "), "\n   in:", a.slice(0, 120)); } }
ok(fa === 0, `clean answers: ${clean.length - fa}/${clean.length} pass every rule`);

let caught = 0;
for (const [rule, a] of planted) {
  const r = lintAnswer(a, rule === "PB_SPREAD" ? { statSources: ["dunksandthrees", "darko"] } : {});
  const hit = r.checks.some((c) => c.id === rule && !c.pass);
  if (hit) caught++; else console.error(`  missed ${rule}:`, a.slice(0, 120), JSON.stringify(r.checks));
}
const rate = Math.round((100 * caught) / planted.length);
ok(rate >= 90, `planted violations caught: ${caught}/${planted.length} (${rate}%, bar 90%)`);
process.exit(fails ? 1 : 0);
