import { COVER_BLOCK, withCover } from "../src/answerwriter";
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log("FAIL", m); } };
ok(withCover("base") === "base" && withCover("base", false) === "base", "no cover block unless asked: real questions never get it");
ok(withCover("base", true) === "base\n\n" + COVER_BLOCK && COVER_BLOCK.includes("600 to 900 words"), "cover adds the block after the normal instructions");
console.log(bad ? `${bad} failed` : "cover: all ok"); process.exit(bad ? 1 : 0);
