// What an outside writer costs, and how its reply is read (src/writers.ts). Every budget for the brief, stories, quotes and pregame reads leans on this.
import { costOf, readChat, WRITERS } from "../src/writers";
let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error("FAIL", m); } else console.log("ok  ", m); };
ok(Math.abs(costOf("terra", 1e6, 1e6) - 6.3) < 1e-9 && Object.keys(WRITERS).every((w) => costOf(w, 1000, 1000) > 0), "every writer has a price, in dollars a million tokens");
const r = readChat({ choices: [{ message: { content: "hi" }, finish_reason: "length" }], usage: { prompt_tokens: 10, completion_tokens: 3 } });
ok(r.text === "hi" && r.inTok === 10 && r.outTok === 3 && r.stop === "length", "a reply's words, tokens and why it stopped");
ok(readChat({}).text === "" && readChat(null).stop === "none", "an empty reply is empty, not a crash");
process.exit(fails ? 1 : 0);
