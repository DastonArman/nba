// Unit tests for the ASR spelling glossary. Run: npm run test:glossary
import { applyGlossary, glossaryHits } from "../src/kbglossary";
let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error("FAIL", m); } else console.log("ok  ", m); };
const fx = (s: string) => applyGlossary(s).text;
ok(fx("compete with Wembe to be MVP") === "compete with Wemby to be MVP", "Wembe -> Wemby (the Dec 19 Thorpe case)");
ok(fx("Wembe's defense and Wimby's length") === "Wemby's defense and Wemby's length", "possessives");
ok(fx("Victor Wembenyama and Wembeny, Chet") === "Victor Wembanyama and Wembanyama, Chet", "full-name variants");
ok(fx("wimby is great") === "wemby is great", "lowercase kept lowercase");
ok(fx("Wemby-Yama and Wembe-Yama") === "Wembanyama and Wembanyama", "hyphenated splits");
const clean = "Victor Wembanyama, Wemby, Wembley Stadium, November, the Wimbledon final";
ok(fx(clean) === clean, "correct words and neighbours are untouched");
ok(applyGlossary("Wembe Wimby").changes.length === 2 && applyGlossary(clean).changes.length === 0, "change list");
ok(glossaryHits("quoted Wembe here").join() === "Wembe" && glossaryHits(clean).length === 0, "hits detects only mangled forms");
ok(fx(fx("Wembe Wembenyama")) === fx("Wembe Wembenyama"), "idempotent");
import { GLOSSARY_LIKES } from "../src/kbglossary";
ok(["Wemby-Yama", "Wembe", "Wimby"].every((w) => GLOSSARY_LIKES.some((l) => w.toLowerCase().includes(l.replace(/%/g, "")))), "sweep prefilters cover every rule trigger");
if (fails) { console.error(fails + " failed"); process.exit(1); } else console.log("glossary: all passed");
