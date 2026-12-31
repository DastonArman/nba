# How polished is each part

`docs/parts.json` has one row for every part of the site, the pipeline and the ideas Daston approved. This page holds how they are graded and the minimum for data and safety; the lines for pages and answers are in `docs/standard.md`.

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

## The minimum (version 3, Dec 31 2026)

**Every part**
- E1. Every number, name and quote is real, and the same fact reads the same everywhere (CLAUDE.md, "One home for each fact").
- E2. An automatic test covers the way it would most likely break.
- E3. If it stops or fails, an alarm or the page itself says so.
- E4. An estimate says it is one, where it is shown.

**A page, and anything written**: every line of `docs/standard.md`, the guide all pages are held to. Its letters (B1, P2, A1) are the ones used in `misses`.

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
| 3 | Dec 31 2026 | The page and answer lines moved to `docs/standard.md` and got base principles on top, after Daston asked for something that can "enforce that standard" on every new feature. Old P1b is P2 there, P1c is in P1, old P2 is B7 |

## The regular pass

`node scripts/parts.mjs` lists what is due, weakest first: below the bar, changed since it was checked, called done but changed since, checked against an old bar, estimates older than 30 days, not looked at for 60 days.

The Sunday site review runs it, looks at the top five on screen, fixes clear bugs once tests pass, updates the rows, and brings Daston at most 3 design ideas with mocks. It is part of the learning loop, not a second system.
