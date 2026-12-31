# Looking at a page the way Daston does

He asked, Dec 31 2026: "Can you be finding these sorts of things yourself without me having to show you each time?" So before he sees a mock, a picture or a changed page:

1. **Measure.** `node scripts/look-check.mjs <page>` finds what a ruler can: facts run together, a word alone on the last line, neighbors out of line, two teams laid out differently, how it is typed, gray too faint. It runs on every pull request. Don't ask an AI for these: on screenshots models are close to guessing (UI-Lens, CVPR 2026).
2. **Look close.** Photograph the page at 390 px and twice the size, look at it whole and then in pieces about half a screen tall, with the questions below in mind.
3. **Point at the spot.** Each finding says where it is, what a first-time friend would take wrong, and the fix. Look at that spot again before writing it down. Nothing wrong is a fine answer: don't invent problems, and white space is not one.
4. **Use someone who didn't make it, before every mock, picture or card he gets.** A fresh reader gets only the pictures and the question "what is wrong here?", never "which is best?" and never the maker's reasons. Tried Dec 31 2026 on the five pictures he had just complained about, his words left out: each of four fresh readers found four of his five complaints (the fifth, the cramped "End" line, none did; the ruler does). The page before tip had passed a reader who was asked to compare.
   Which model reads matters little: the same night Fable and Opus each looked at 83 pictures and found about the same number of real flaws, half of them the same, so two readers find more than one better one.

## The questions, each from something he had to point out

**Whose is it, and who is this?**
- Cover the names. Can you still tell which person, number and color belongs to which team? Is anything between two teams that could belong to either?
- Is each face the right man, and is anybody a jersey, a blank or hidden behind someone else though we have his picture?
- Does one team have the same color everywhere on the screen?

**Does what you see match what it says?**
- Is the bigger, bolder, longer or more colored thing really the more important one? Does an area's size match the number written on it?
- Do two parts of the page say different things, or the same thing twice?
- Does the same team or person go by two names on one page (San Antonio and Spurs)?
- Is something listed as normal that a fan would call news, or the other way round?

**Can a friend read it cold?**
- Does every number say what it counts, and whether that is a lot?
- Read each label alone. Is it a word fans use, and could it mean something else?
- Two facts side by side: would you read them as one phrase?
- Is it plain what can be tapped, what is picked, and which day it is?

**Is it calm and even?**
- Are rows that hold the same kind of thing the same height and laid out the same way?
- Is anything cut, touching, squeezed or nearly touching (hair at an edge, a name under a line)?
- Does every line, icon and color do a job? What could go without a loss?

**Is the picture real?** Test data with a wrong team or face looks like a mistake to him. Say so beside the picture, or use a real night.

**Does a friend see the same page?** Someone who isn't signed in gets the sign-in cards' styles on every page. Look at a visitor's version too (`playervisitor`, `teamvisitor`): on Dec 31 2026 only friends saw a player's seasons on a black block.

## When he still finds one

Add it here as a question, or as a rule with a line in `scripts/fixtures/look.html` when it can be measured. Fix it everywhere, not only where he saw it.
