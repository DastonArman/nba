import { BATCH_PRICE, CAP_USD, guess, usdOf } from "../src/notespilot";
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log("FAIL", m); } };
ok(Math.abs(usdOf(1e6, 0) - 1) < 1e-9 && Math.abs(usdOf(0, 1e6) - 5) < 1e-9, "batch price is $1 in, $5 out per million");
ok(BATCH_PRICE.in * 2 === 2 && BATCH_PRICE.out * 2 === 10, "half of the $2 / $10 list price");
// two episodes, 39k tokens of text, 18 blocks: the real size of the pilot
const g = guess(39000 * 4 * 1.3, 18);
ok(g < CAP_USD && g > 0.4, "the pilot's worst case sits under the cap: " + g.toFixed(2));
ok(guess(39000 * 4 * 1.3, 200) > CAP_USD, "a big job is refused");
console.log(bad ? `${bad} failed` : "notespilot: all ok"); process.exit(bad ? 1 : 0);
