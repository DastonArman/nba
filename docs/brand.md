# The brand, on one page

Check a new screen, picture or sentence against this before showing it. Quotes and picks are Daston's, Dec 27 and 28 2026; the rest is ours and can change.

**The idea.** The site is Lion's NBA. Lion is his real cat, and she watches the games. "Uniquely branded… just unique to me."

**The test.** Could another NBA app have the same thing? If yes, it is plumbing: keep it plain. If it is meant to be ours, make it more hers.

## Lion

- She always says something. Standing up for the ball: watch this. Stretched out to sniff it: unexpected. Asleep: going as expected, or nothing here. The words beside her say the same thing. If she tells the reader nothing, leave her out.
- She is long only when she stands or stretches. Lying down she is "a cute cinnamon roll".
- Each pose is drawn from its own photos of her, never one body bent into another. The photos stay out of the repo.
- Her ball is the one mark for a game worth watching. Never a second sign for the same thing.
- One Lion for each group of games, and never more than one anywhere else.
- She moves like the real one: "Playful, plus a little sassy, and sometime sweet." She breathes, flicks her tail, has one big stretch; a tap plays, a head scratch purrs, her back end or too much gets a snap. She always settles back into her pose, a touch never moves the page, and the only things that appear around her are one heart and her z's.
- Code: `src/lion.ts`, and `src/lionlive.ts` for how she moves.

## Players

- Our own drawings: a calm cut-paper poster, head and shoulders, on his team's color (his pick, Dec 28 2026, over signature moves and comic faces). Large on his own page and his team's; a hurt player is drawn in gray.
- A face must be recognizable and respectful. No logos, numbers, photos, grins or frowns.
- On Stats every tile is a color poster with one man on it, the one its page opens with (his pick, Dec 31 2026). `starOf` in `src/statspage.ts`.
- A number or a chart that says something goes first. A poster is for a story that has neither, each man once among the stories, and for whoever said a quote.
- A quote is a small press conference: the words on a wall in his team's color, himself with three mics, his name on the table (his pick, Dec 29 2026). `src/pressquotes.ts`.
- No poster yet: leave the space out, never a gray stand-in.
- The look: crisp flat planes of light and shadow, real texture in hair and beards, a three-quarter turn, a calm face with at most a trace of a smile. Richer, never simpler: he turned down three simpler looks (Dec 28 2026).
- Everyone else is drawn in the same style: a coach in a zip top, an owner or executive in a blazer, media in a plain top. A plain circle, with the team's color behind them, or light blue `#bfe1f6` for someone without a team (his picks, Dec 31 2026). Nothing else goes behind a face, Lion's stripes included. Hair and beard as they are this season.
- Code: `src/playerart.ts`.

## Name and logo

- **Lion's NBA**, with a curly apostrophe. `NAME` in `src/appicon.ts`; never typed anywhere else.
- The logo is Lion asleep around a ball (his pick). On light blue where it meets the world: the phone icon and texted links. On white when the app opens, and with no square in a browser tab.
- The morning's read is **The Daily Lion** (his pick, Dec 29 2026), never "the brief" on a page. It opens as a poster: the team's color, the headline, the player it is about. `DAILY` in `src/dailylion.ts`.
- A texted link shows her picture and a title that says what it is. Never a score.
- No tagline and no sign-off.

## Color

| Color | Means |
| --- | --- |
| Ink `#0c1220` on white | everything we say |
| Lion's orange | Lion and her ball, nothing else |
| A team's color | that team, nothing else |
| Soft gray `#eef1f5`, black words | our own judgment in a word or two ("above his usual", "just talk"), and quiet buttons |
| Red | something is broken |
| Light blue `#bfe1f6` | behind the logo, outside the site only |

No yellow: Deanna laughed at the yellow bars, and he picked soft gray for the last labels.

## Numbers

| Kind | Looks like |
| --- | --- |
| A percentile | **98th** with **Elite** under it, and "Percentile" once over the list or in the switch over the table, the number on a pastel: blue is low, orange is high, the lighter steps lie between, and an average one is plain. The word is one of six: Elite, Great, Good, Average, Below average, Weak. What a percentile is stands in the card a tap opens. In a full table it is the number alone on its color, and on the shot table over its dot |
| A place | **#8**, colored the same way. #1 is always best |
| A real number | plain ink with its unit: 28 points, 38%, +5.9. On a color only where the color says how it compares: a game’s unusual numbers, two teammates, a team’s seasons, EPM, his teammates’ shots |

A color behind a number always means where it stands, never decoration. Plain means normal, or that high is neither good nor bad.

His picks, Dec 29 2026. Never mix them: a percentile has no % sign, and a place is never "8th" beside percentiles.

## Type and layout

- One typeface, Wix Madefor Display, in seven sizes: 14, 16, 18, 22, 28, 36 and 44 px. No all caps.
- One drawn line does the work: it divides, it turns into Lion, and it is a game's lead. No boxes inside boxes.
- "Don't add visuals for no reason." A picture or chart stays only if it tells the reader something the words don't.
- A tap never moves the page.
- Home follows the moment: before games, during, right after, the next morning. The buttons keep their places, and only the words and what Lion does change. Nothing changes order while you look at it, except the game you tapped.

## Voice: plain, with a rare dry joke

- The answer first, in a fan's words. "Big upset: Thunder won without SGA and Chet."
- A joke only now and then, best when we were wrong. "We had the Rockets. Oops." Never about an injury.
- Say it once. Don't explain the site, and don't add a note that something is old: fix it.
- Write for an ordinary night first. "Almost every night has at least one game."
- An empty page says what to do next, and Lion sleeps.
