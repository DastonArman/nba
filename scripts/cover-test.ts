import { COVER_BLOCK, LEDGER_BLOCK, finalOf, withCover, withLedger } from "../src/answerwriter";
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log("FAIL", m); } };
ok(withCover("base") === "base" && withCover("base", false) === "base", "no cover block unless asked: real questions never get it");
ok(withCover("base", true) === "base\n\n" + COVER_BLOCK && COVER_BLOCK.includes("600 to 900 words"), "cover adds the block after the normal instructions");
ok(withLedger("base") === "base" && withLedger("base", true) === "base\n\n" + LEDGER_BLOCK, "ledger only when asked");
ok(finalOf("<evidence_ledger>\n- a [1]\n</evidence_ledger>\n<final_answer>\nThe answer.\n</final_answer>") === "The answer.", "ledger is cut off before anything is shown");
ok(finalOf("<evidence_ledger>x [1]</evidence_ledger>\nJust the answer") === "Just the answer" && finalOf("Plain answer") === "Plain answer", "no tags: only a ledger is removed");
console.log(bad ? `${bad} failed` : "cover: all ok"); process.exit(bad ? 1 : 0);
