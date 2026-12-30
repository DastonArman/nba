// The way back in for Daston or Deanna when Google and Face ID are both lost (docs/security.md, "If something goes wrong"). Prints a one-time code and the line that makes it count. Run it yourself: the code is a key to the site for one hour.
//   node scripts/home-code.mjs daston
import { createHash, randomBytes } from "node:crypto";
const who = process.argv[2]; if (!["daston", "deanna"].includes(who)) { console.error("Whose? daston or deanna"); process.exit(1); }
const code = randomBytes(32).toString("base64url"), hash = createHash("sha256").update(code).digest("hex");
console.log(`1. In Cloudflare: Storage & databases, D1, nba-kb, Console. Paste this and run it:\n\nINSERT INTO home_codes (id, who, made_at) VALUES ('${hash}', '${who}', unixepoch());\n\n2. Within an hour, open https://dastonarman.com/login/code and type this. It works once:\n\n${code}\n\n3. Then set up Face ID and link Google again on the Account page.`);
