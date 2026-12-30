# Security

What the site protects, from whom, what stops them, and what is still open. Change this file in the same pull request that changes a protection. A claim here needs a test or a live check next to it.

## What is worth protecting

1. **The two home sign-ins.** They can ask on the home budget, open `/admin`, and read past questions.
2. **Private things.** Past questions, marks on games, saved pages on a phone, private feed addresses, keys.
3. **Money.** Every question and every background job costs something.
4. **The library.** Full episode transcripts and articles belong to their makers. A visitor gets our words, short quotes and links.
5. **Being up during a game.**

## Who might try, and what stops them

| Threat | What stops it | Tested in |
| --- | --- | --- |
| Guessing a password | PBKDF2 hashes. 8 wrong tries per network, counted exactly in the database (`auth_tries`), and 60 per person from everywhere. A network they already use is exempt from the 60, so guessing can't lock them out at home. 20 wrong in an hour, from anywhere, mails us | `security-test.mjs`, `watchdog-test.ts` |
| Getting past Face ID, or adding a key to our accounts | Passkeys for the two of us (`src/passkey.ts`): the phone keeps the secret half and signs only for this site, so there is nothing to guess, steal from the database or type into a look-alike page. Each try is one random challenge, for one browser, one purpose, once, within 5 minutes. The origin, the site's name, the person being recognized and the signature are all checked. Adding a key asks for the password in use and mails us. A new password removes every key of that person, one being added or used at that very moment included. At most 300 tries in 5 minutes from places that never signed in | `passkey-test.ts`, `passkey-check.mjs` |
| Copying a sign-in cookie | `__Host-` cookie: https only, unreadable by scripts, never sent to another host. The database holds only its hash. Signing out ends it on the server, so a copy stops working too. A new password ends every sign-in of that person, and every app they connected. A cookie from before Dec 29 2026 works once, is swapped, and is then spent | `security-test.mjs` |
| Another website using a signed-in phone | Every change must come from our own pages (`crossSite` in `src/door.ts`), and cookies are SameSite | `door-test.ts`, `security-test.mjs` |
| Script slipped into a page through a title, a quote or an answer | Text is escaped. If one got through, the page's rules (`CSP`) run only scripts with that page's own nonce, on a tap inside the site too, and send data nowhere else. A blocked script on our own phones goes on the morning check's list | `door-test.ts`, `npm run check:app` runs the pages under the real rules |
| A stranger opening a private page or someone else's question | `visitorRoutes` is a list: a new page is closed until added. Whose question it is: `sameOwner`, and who counts as home: a fixed list of two (`src/house.ts`) A shared answer, and the picture beside it in a text message (`.png`), open only by a link we signed; the picture is drawn once and kept, whatever is added to its address | `visitor-test.ts`, `stranger-test.mjs` |
| Strangers or bots making accounts | Only Daston lets someone in: by a link for 1 to 10 people that ends after 7 days, or by hand from a waiting list of at most 50. The place is taken and counted in one database statement. A bot check and 20 starts per network come before Google. Links are signed, so the database holds none that work. While the switch says `try`, Google sign-in answers only a browser that opened a signed link with a place left | `accounts-test.ts` |
| Forging or stealing a Google sign-in | Code flow with PKCE, `state` and `nonce`, all in one record that works once, for 10 minutes, and only with this browser's cookie. Google's note is checked in full (signature, sender, site, age, nonce). The way back is always a path on this site. The pretend Google needs a test copy and another host than ours | `accounts-test.ts` |
| A friend reaching what belongs to the two of us | A friend's sign-in is a kind of its own and is never a home one. Friends get the visitors' list of pages plus their own marks, questions and account. Removing someone ends their sign-ins in the same step | `accounts-test.ts`, `friends-check.mjs` |
| The next person on a shared phone | Saved pages are thrown away when the person signed in changes, however that happened (`claim` in `src/offline.ts`) | `check:app` |
| Running up the bill | `src/spend.ts` books the worst cost before each paid call and refuses past a limit. Visitors have their own small pot. Turnstile and exact counters before a question | `test:spend`, `stranger-test.mjs` |
| Bots and scrapers | Cloudflare's network counter, then ours for people not signed in (`STRANGERS`), and transcripts are never served to a visitor. No page is offered to search engines | `security-test.mjs` |
| Going around Cloudflare's rules by the workers.dev address | People are sent to the real address, changes are refused; only routes with their own key answer (`wrongDoor`) | `door-test.ts` |
| Connecting an app to the library as one of us | OAuth with PKCE, one-use codes, short tokens, reuse of an old refresh token ends the connection. Always needs that person's own password, signed in or not. A new connection mails us | `oauth-test.mjs`, `watchdog-test.ts` |
| A question that tries to talk the model into something | The model that answers can only read the library and stats. It holds no key, can't send anything, and its words are escaped | `visitor-test.ts` |
| Bad code reaching the site | `main` takes changes only by a pull request whose checks `test` and `guard` passed; no force push, no deleting, and no exceptions, Daston included (GitHub ruleset "main stays tested"). Tests again before every deploy (`scripts/gate.mjs`), few dependencies with a lock file, build actions fixed to an exact version | GitHub |
| Losing the data | Nightly backups in a private bucket, restored once in full to prove it (`guard/README.md`) | `guard` tests |

## Still open, and known

- **A very large flood.** Cloudflare absorbs attacks on the network. A big enough crowd of real-looking page views would still add to its bill, about $30 for 100 million of them. The account's Workers spending limit ($10 a billing month, set Dec 29 2026 under Billing > Spend limits) caps that. Reaching it stops every Worker with error 1103, the site and the alarms included, until the limit is raised or the next period starts. Cloudflare says it can run over a little, and it doesn't cover the database or storage.
- **Passwords are hashed 100,000 times,** the most Workers allow, against the 600,000 OWASP asks for. Guessing on the site is stopped by the counters; a stolen copy of the database would be easier to crack than it should be. Long passwords help. Face ID doesn't change this, because the password still works as a backup.
- **The counters in `src/door.ts` are rough.** They are kept per Cloudflare location. That is enough against a script, not against a large botnet. Anything that costs money has an exact counter as well.
- **One key for all programs.** `INGEST_TOKEN` opens every machine route, so whoever holds it can write to the library. Splitting it into narrower keys is next.
- **An old cookie copied before it was swapped** works until its owner next visits, and never after January 20 2027.
- **The password still opens the door.** Face ID is offered first, but someone who learns a password can still sign in with it. Connecting an app and changing a password ask for the password, never Face ID.
- **Face ID keys sync** between a person's own devices through Apple. Whoever takes over that Apple account, and passes Apple's own checks, has the key too.
- **A friend picks their own Google name.** A stranger can wait to be let in as "Deanna". Someone who asks to join without your link may not be who the name says: check with them first. A home sign-in never comes from Google, so the name opens nothing by itself.
- **Someone Daston removed** stays on his list with their name, questions and the hash of their Google id, so that they can't walk back in. They have no button that erases it.
- **A deleted account** is gone from the site's database at once. An answer can stay in its own chat object for up to 24 hours, and the nightly backups keep a copy for up to 6 months (`guard/README.md`). The card says so.
- **Someone who deletes their account can come back by the same link** while it has places and hasn't ended. Each time takes another place, so a link never lets in more than it was made for.
- **What a friend was about to do** (a question or a ball, kept on the phone while they are at Google) waits up to 15 minutes. On a shared phone the next person to sign in within that time would send it as their own.
- **Inline styles are allowed.** They can't run code; they could change how a page looks if escaping failed.
- **A stolen, unlocked phone** is signed in, but can't change a password without knowing the one in use. Changing it from any other device ends the phone's sign-in.

## If something looks wrong

1. Close the site to strangers: `jobs_settings` `visitors` = `off`. Stop their questions only: the button on `/admin`.
2. End someone's sign-ins: change the password on the Account page, which also removes their Face ID keys. By hand: delete their rows from `sessions` and `passkeys`.
3. Cut off connected apps: `UPDATE oauth_tokens SET revoked = 1`.
4. Replace a key: `npx wrangler secret put NAME`. A new `SESSION_SECRET` signs everyone out who still has an old cookie. It also makes every friend a stranger, because Google's id is hashed with it: they sign in again and wait to be let in, every invite link stops working, and someone Daston removed is no longer recognized. Look at who is asking before letting anyone in, and send new links only to people you mean.
5. A bad deploy: revert the commit with a pull request to `main`. The gate runs again and puts the last good version back.
6. The whole site answers with error 1103: the spending limit was reached. Raise it under Billing > Spend limits.
