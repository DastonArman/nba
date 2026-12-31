# How polished is each part

`docs/parts.json` has one row for every part of the site, the pipeline and the ideas Daston approved. This page holds the minimum they are judged against.

**Why.** Daston, Dec 27 2026: "never forget the progress and status on polish of every single feature in our site and backend", and hold "a strong and rising minimum standard". Early versions with estimates may go live "at some reasonable bar for quality". None may be forgotten there.

## When you change a part

1. `node scripts/parts.mjs show <file or id>` prints its row. Read `next` and `estimates` first.
2. If you changed what the row says, change the row in the same pull request. A new part, page or source file needs a row: `npm test` fails without one.
3. A pull request that changes how a page looks names it (`Looks different: home`): the picture check fails on any other page that changed (`scripts/pictures.mjs`).
4. Move `state` up only after looking: the rendered page at phone width, or the real stored output. Put what you looked at in `proof` and the day in `checked`. The code alone is not proof. **Not looked at = "not checked".**
5. Better: have a fresh thread that didn't build it do the grading.
6. When Daston reports a flaw, fix it and add the check that would have caught it. If it can happen elsewhere, raise the bar below.

## States

| State | Means |
| --- | --- |
| not built | Approved, waiting |
| not checked | Live, but nobody has looked against the current bar |
| below | Misses at least one line of the minimum. `misses` says which |
| meets | Clears every line. `next` still says what would improve it most |
| strong | Clears every line, has been re-checked by someone who didn't build it, has tests of its own, and has no open estimate |

**"Done" and "done for now" are Daston's words, never a state you set.** They go in `daston`, quoted, with the day and what they were about. Mark such an entry `"done": true`. Never edit or delete an entry there; add a newer one. A part they called done comes back on the list when its code changes or after 60 days, for a look, not a downgrade.

## The minimum (version 2, Dec 31 2026)

**Every part**
- E1. Every number, name and quote is real, and the same fact reads the same everywhere (CLAUDE.md, "One home for each fact").
- E2. An automatic test covers the way it would most likely break.
- E3. If it stops or fails, an alarm or the page itself says so.
- E4. An estimate says it is one, where it is shown.

**A page**
- P1. At 390 px wide nothing is cut off, overlaps, scrolls sideways or breaks inside a word. `node scripts/layout-check.mjs <page>` finds overlapping and runaway text at 320 and 390 px.
- P1c. Nothing looks sloppy though nothing overlaps: two facts that read as one, a word alone on the last line, neighbors out of line, two teams laid out differently, straight quotes, dashes, all capitals, gray too faint. `node scripts/look-check.mjs <page>` measures it on every pull request, and on the real site every morning. What code can't judge is in `docs/look.md`: a fresh reader is asked "what is wrong here?" before Daston gets any mock, picture or card (his ask, Dec 31 2026: "Can you be finding these sorts of things yourself without me having to show you each time?").
- P1b. A tap never moves the button or what is above it, and an on/off button moves nothing at all, so a second tap in the same spot always undoes the first (Daston, Dec 27 2026: "i hate that kind of jankiness"). One exception, his pick (Dec 30 2026): the ball of a game on home carries the game to its group; the second tap in the same spot still undoes it. Give anything that appears after a tap its space from the start. `npm run check:taps` taps every button on the main pages at both widths; every pull request runs it, in Safari's engine too.
- P2. A friend opening it for the first time understands it: a fan's words, no internal terms, no raw times or codes.
- P3. It has the site's look, "The line" (his pick, Dec 27 2026): white, one typeface (Wix Madefor Display), text in one of seven sizes from 14 px up (`TEXT_SIZES` in `src/ui.ts`), one look for a switch (the gray pill), no boxes inside boxes. A team's color means only that team, soft gray behind a word or two only our own judgment, red only something broken. The rest of what makes it ours is in `docs/brand.md`. The home team is on the bottom wherever two teams are stacked, on the right wherever they sit side by side, and below the middle of every lead and win chance graph. Explanations open in the slide-up card (`opens` in `src/ui.ts`). Anything to tap is at least 44 px tall.
- P4. Empty, waiting, failed and not-found states say what is going on and what to do next.
- P5. Nobody waits for something that could have been prepared.

**A written answer or read**
- A1. The first sentence is the answer.
- A2. Every claim follows from its notes, and the reasoning holds up when read slowly.
- A3. It is analysis, not a list of who said what.
- A4. It doesn't say "unknown" when the library holds the reason.

**A data job**
- D1. It is caught up, or the backlog is known and shrinking.
- D2. Running it twice does no harm.
- D3. Its output has been sampled by eye or by a second method.

**A safety part**
- S1. Proven by attacking it or restoring from it, not by reading it.
- S2. When it can't decide, it stops rather than lets through.

## How the minimum rises

- Add a line above, raise `bar` in `parts.json` by one, and write the date and reason below. Every row checked against the old bar then shows as due for a new look, so the whole site has to meet it, not only the newest part.
- Reasons to raise it: the same flaw turned up in two parts, or one part does something so well the rest should match it.
- Never lower it to make a row pass. Only Daston can remove a line.

| Version | Day | What changed |
| --- | --- | --- |
| 1 | Dec 27 2026 | First version, from Daston's own rules in the project notes and the CLAUDE.md rules |
| 2 | Dec 31 2026 | P1c, after Daston found three flaws in one evening that every check had passed |

## The regular pass

`node scripts/parts.mjs` lists what is due, weakest first: below the bar, changed since it was checked, called done but changed since, checked against an old bar, estimates older than 30 days, not looked at for 60 days.

The Sunday site review runs it, looks at the top five on screen, fixes clear bugs once tests pass, updates the rows, and brings Daston at most 3 design ideas with mocks. It is part of the learning loop, not a second system.
