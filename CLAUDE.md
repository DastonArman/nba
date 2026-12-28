# NBA knowledge site

Three Workers: `src/` is `nba-kb` (the site; merging to `main` deploys it), `stats/` is `nba-stats` (writes the stats database; deploys on merge when `stats/` changes, after its own tests) and `guard/` is `nba-guard` (nightly backups, alert emails, see `guard/README.md`; deploys on merge). `src/` may import from `stats/src/`, and only reads the stats database.

## One home for each fact

Two features that show the same fact call the same code. Before computing a number, look here. If the fact is missing, add its home and a row in the same change.

| Fact | Home |
| --- | --- |
| Team season numbers (offense, defense, turnovers, rebounding, shot shares) | `teamNumbers` in `stats/src/teamnums.ts` |
| A speaker's rating | `ratingsFrom` + `personKey` in `src/answerpack.ts` (never match `person` by exact name: transcripts drop "Jr.") |
| Which team a player is on | `players.team_espn_id` in the stats database (never typed into a prompt) |
| A finished game: score, team comparison, reasons, big games, margin over time | `readReport` / `findReports` in `src/gamereport.ts` (saved once when it ends; the `GameReport` comment explains the fields) |
| When a finished game was decided early, and the margin then | `decidedAt` in `src/decided.ts` (Cleaning the Glass's rule), saved as `GameReport.decided` |
| The headline over a game's reasons | `topLines` in `src/livewhy.ts` (built from the score on the page and `why.edges`, never from the play list, which can be a basket behind) |
| What is said about a game in progress on home, whether it is unexpected, and which group it goes in (Watch, Unexpected, Going as expected, Also later) | `nowOf` / `groupsOf` in `src/gamenow.ts`, drawn by `onNow` in `src/gamelist.ts` (his pick "Scores and stars", Dec 28 2026). A finished game follows `surpriseOf`. Before the first tip home is still the plain list. Never print our expected margin, and never call a game without a saved one expected |
| Points off turnovers in a finished game | `LiveGame.teams.*.offTo` (box score), used by the table and the reasons alike |
| Second-chance points in a game | `boxFrom(...).second` in `src/livewhy.ts`, shown from `LiveGame.second` (counted from plays; ESPN has no such number) |
| The shooting luck-adjusted score (an estimate) | `luckScore` in `src/livewhy.ts`, shown from `LiveGame.luck`; its words are `luckText` / `luckVerdict` / `luckTake`. The number comes from the shot model (`src/luckmodel.ts`, next rows); `luckScore` (threes and free throws only) is the fallback when the model can't be read. `jobs_settings` `luck_score` = `off` hides it everywhere at once (`src/luckswitch.ts`). Never show how many shots "should" have gone in |
| What a shot was worth before it went in, and a finished game's score without shooting luck (the shot model behind the shooting luck-adjusted score) | `judge` in `stats/src/shotskill.ts`, league weights in `stats/src/shotleague.ts`, saved in `shot_luck` (stats database) after each game by `stats/src/skillrun.ts`. Early luck counts for less than late luck (`kept`). Changing the math or weights: raise `SKILL_V`, and every game is judged again; the worths, `BACK`, `TEAM` and the night sizes were each measured apart from the test, so retest before touching them |
| The shot model's score on a page, live or finished | `src/luckmodel.ts`: a finished game shows the saved `shot_luck` score, a live one is worked out from `shot_beliefs` with the same code. The switch is `SHOT_MODEL` there; flipping it needs `REPORT_V` raised in the same change. Its range is `luckRange` in `src/livewhy.ts` |
| What a player is called on a page ("KD", "Wemby", "Embiid") | `shortNames` (players shown together) / `shortName` (one) in `src/shortnames.ts`; `inShort` does it inside a sentence a model wrote, when it is drawn (quotes are left as said). A new player needs no entry: he is his last name, or his full name when the last name is shared. The names under "Daston's picks" are his |
| The same game in words, for a writer's notes | `gameText` / `gameLine` in `src/gamenotes.ts` |
| Why a finished game was won, in writing | `readStory` in `src/gamestory.ts` (written the next morning from the saved report, coach quotes and show clips; it never works out a number the report already has) |
| A link to one answer, and what it shows without a login | `shareLink` / `sharedRun` in `src/share.ts`, `sharedPage` in `src/chatui.ts` |
| The link to an episode or article | `sourceLink` in `src/kbnames.ts` (never show or return `items.url` directly: some are podcast feeds, and a paid feed's address holds a private key) |
| Which teams a player was on in a past season | `player_teams` in the stats database (`stats/src/teamhist.ts`, from PBPStats), read through `teamHistory` in `src/namelist.ts`; matching a name uses the team on the day it was said (`teamsOn` in `src/names.ts`) |
| Who joins the name list without being typed in | `findPeople` in `src/namefind.ts` (weekly: ESPN head coaches, writers named with their outlet in saved articles, Wikidata for names heard and not placed) |
| Who a name means (every person, team, league and college, with proof, and every spelling) | table `names`, read through `keyFor` in `src/namelist.ts`; the matcher is `src/names.ts`; people and spellings the stats database lacks go in `src/nameseed.ts`, each with proof |
| Who a voice or a credited source is | table `voices` (`linkVoices` in `src/namelist.ts`): a confirmed person, unnamed, or unsure |
| What a paid call costs, what each budget has left, and the stop itself | `src/spend.ts`. Every call to a paid company goes through `paidFetch` or `aiOf` there; never call one with plain `fetch` or `env.AI`. Raising a limit needs Daston's OK |
| What someone who isn't signed in may open | `visitorRoutes` in `src/visitor.ts`: a list, so a new page is private until it is added there. Whose question it is: `sameOwner` in `src/asking.ts`. What a visitor's answer may repeat from a show: `src/shortquotes.ts` |
| Big league news in the off-court brief, written up | `offTick` / `writeOff` in `src/briefoff.ts` (from `bigStories`; switch `jobs_settings` `brief_off`, shares the brief's monthly limit) |
| A piece of NBA news: what happened, what is only claimed, who it is about, how big it is, which rated experts discussed it | tables `stories`, `story_items`, `story_names`, filled and sized only by `src/bigstories.ts`, read through `bigStories` there. A headline or video title is never the fact; a story that is only talk needs a claim and what it rests on, and is worded as a claim |
| How good a team is in points (as it has played, and with everyone in), and what a missing regular is worth | `rateTeams` / `teamRatings` / `worth` in `src/teamrating.ts` (minutes after a game was decided are left out; tests in the file's comment). A net rating per 100 possessions is still `teamNumbers` |
| Where each team ranks out of 30, which records mislead, who has moved in four weeks, and the offense and defense map | `buildRankings` in `src/rankings.ts` (ratings from `teamRatings`, offense and defense places from `leagueOf`), saved by the cron in `kb_report` key `rankings:latest`, read through `readRankings`. A team's record is ESPN's after its last game: counting finished games would add the Cup final, which isn't in the standings |
| The margin we expected before tip, and what each absence takes away | `paperOf` / `manCost` in `src/livepack.ts`; saved before tip by `src/pregame.ts` in `pregame_estimates` (last save before tip, plus the first of the day). Raise `PAPER_V` when the formula changes |
| Who is out or in doubt tonight | `availOf` in `src/livepack.ts`, as rows in `buildPack(...).out`. Never show ESPN's own "Out" label: it can mean last night's game, or sit beside a note that says questionable. On the game page it is printed once, by `outRows` in `src/livepre.ts` |
| Keeping a written pregame read right until tip | `freshenTick` in `src/livepre.ts`: the list is updated for free, and the read is written again when the news changes what it says (at most `MAX_REWRITES` a game). Never add a note that text on the page is old: fix the text |
| Each team's 0 to 4 stars, biggest first, and whether each is playing today | `findStars` in `src/stars.ts`, read through `todaysStars` (saved every five minutes). Who counts and the order: points a night he adds when he plays (`worth` in `src/teamrating.ts`), then a little for honors with a source, scoring and games played, plus the few players Daston named himself (`NAMED`); add a year to `HONORS` each February and May. Never type a star's team or status anywhere |
| Today's games in time order (home): each team's stars in or out, the yes or no tap, the yellow edge, and the games you want | `comingUp` / `edged` in `src/gamelist.ts`. The edge is a game either of them said yes to, or our pick if nobody tapped it; every viewer sees it within the page's 20-second refresh, and a visitor never sees who tapped. Stars keep the order `src/stars.ts` gives them, never re-sorted. The bottom bar is `nav` in `src/ui.ts`: Games (`/`), News (the brief on top), Ask (`/ask`, past questions inside it) |
| Which of today's games are picks, and the short reason | `todaysPicks` / `pickGames` in `src/picks.ts`, from the margins saved before tip and the stars |
| How surprising a finished game was, the verdict ("Upset", "Blowout") and the order of Last night | `surpriseOf` / `bySurprise` in `src/surprise.ts`, from the margin saved before tip. When running away with a game is a surprise is `routAt`: an even game at 20, a favorite only 25 past what we expected, a team favored by about 10 never (his words, Dec 28 2026). Print the verdict, never our expected margin beside the result for the reader to compare (Daston, Dec 27 2026). A game without a saved margin is never called expected |
| "Want to watch" / "not for us" on a game, and what the picks learned from it | `src/taps.ts` (tables `game_taps`, `tap_nights`; saved by `tapRoute` in `src/live.ts`, signed-in people only). A game nobody tapped is never a no |
| Off-court news around a player or team in a broad answer | `src/offcourt.ts` (the library: `pickOff`, switch `chat_offcourt`; the web: `webStories`, switch `chat_web`). A video or post title is never a fact: each web story carries `basis` (reported, opinion or talk) |
| The order of stories on the News page, and the headline and link that stand for one | `newsRows` / `lead` in `src/news.ts` (size from `bigStories`, minus age; saved every five minutes by `newsTick`, so opening the page reads one row). A visitor gets headlines and links, never an article's own words |
| What players said, on the News page | `quotesTick` / `todaysQuotes` in `src/pquotes.ts` (table `quote_days`, one row a morning; switch `jobs_settings` `player_quotes`, $1.30 a month at most). A model picks from quotes already saved; `exact` puts the saved words on the page and `check` refuses a wrong speaker, number or name. Players on a roster only, 1 to 5, none on a dull day. A visitor sees them: each is under 33 words with a link |
| What NBA fans are watching on YouTube | `mostWatched` in `src/ytwatch.ts` (tables `yt_videos`, `yt_names`, filled each morning, rows gone within 30 days). On no page: he hated the list on the News page (Dec 27 2026: "just like highlights and jokes"). If used again, worded as talk, never counted in a story's size. Every YouTube call goes through `ytGet` in `src/youtube.ts` |
| Moving between pages without a reload, what is kept when you leave a page, the slide | `src/app.ts` (pages it handles: `INSIDE`). A page script runs through `app.run`: use its `when` and `every`, never a listener on `document` or `window` or a bare `setInterval`, because a page now outlives the tap that leaves it. A new page needs adding to `INSIDE`, or it loads in full |
| The site's name, the home screen icon and full screen | `NAME` and the rest of `src/appicon.ts` (raise `ICON_V` with a new picture) |
| The look: colors, type, bottom bar, slide-up card | `src/ui.ts`. A game in any list is `resultRow` / `names` / `rowLine` in `src/rows.ts`; the drawn line is `gameLine` in `src/gameline.ts`. Home has no graphs once games are on; they are on each game's page. Every lead graph, in a list or on a game's page, shows at least `LEAD_SPAN` points each way, so a close game looks flat (his ask, Dec 28 2026); a side grows only when a lead passes that, never cut off (his ask the same night). Win chance is always 0 to 100. A game's page has no switch: `gameChart` there draws the lead and a shorter win chance under it, on one clock, and one thumb reads both |
| One team against the other 29 on a season stat, as a chart | `leagueStrip` in `src/charts.ts`, the house charts' home (Daston's pick, Dec 27 2026). Pass numbers, never a finished drawing, so a better drawing reaches old pages too. A new kind of house chart goes in that file, after he has picked it from mocks |
| How a team or player has changed, as a chart | `trendChart` in `src/charts.ts` (game by game, or by season; his pick, Dec 27 2026). Chat decides when in `chartFor` (`src/answerchart.ts`) |
| Where a player shoots from and how well, as a chart | `shotChart` in `src/charts.ts` (his pick, Dec 27 2026), with its title `shotTitle`, line `shotSub` and words `shotsSaid`. Used by the brief (graph `shots:ID`) and chat |
| A player's shots by area with percentiles, and his spots on the floor | `mapsOf` in `stats/src/shotmap.ts`, saved nightly in `shot_maps` (stats database). Points per shot counts free throws from shooting fouls, a fouled miss being a shot. Changing the math: raise `MAP_V` |
| The colors of a percentile, any stat | `percentColor` in `src/charts.ts`: five colors, 20 points each. Where lower is better, turn the percentile around first, so 100 is always best |
| A team's or player's numbers game by game | `teamGames` / `playerGames` in `src/gamelog.ts`, from the saved game reports. Points per 100 possessions are scaled so the season matches `teamNumbers` |
| Answers to a question asked on a live game's page, and the facts behind them (who is on the floor, the score with and without a player, stretches on the bench) | `src/gameask.ts`: `factsOf` works them out, `answerOf` words them, `checkAnswer` drops a line with a number that isn't in them or belongs to another player. Season and news questions belong to Ask. Switch `jobs_settings` `live_ask`. The box is never redrawn by the page's updates (`put` in `src/live.ts`) |
| A game in progress | `loadGame` in `src/live.ts`, `explain` in `src/livewhy.ts` |

- A mention is saved as a key of `names`, as a topic, or as unsure, and the database refuses anything else (`migrations/0017_names.sql`). Never write a name as free text. `position_entities.heard` is what the extractor wrote: evidence, not a name to show.
- Turnover rate is the share of plays (shots + 0.44 x free throws + turnovers), not per 100 possessions.
- Shot counts come from the box score. ESPN's play list can miss plays, so use it for the story, not the totals.
- Changing what a report holds or how a game is read: raise `REPORT_V` in `src/gamereport.ts`. Every saved game is then reworked from its stored inputs, with no fetch.
- "Points from threes" and "threes above expected" are different facts. Label which one.

## Polish

Every part has a row in `docs/parts.json`: how good it is, what was looked at, what is still an estimate, what to improve next, and Daston's own words about it. Read the row before changing a part (`node scripts/parts.mjs show live.ts`) and update it in the same change. The minimum each part must clear is in `docs/polish.md`. "Done" is Daston's word, never yours.

## Tests

`npm run typecheck && npm test`, and the same in `stats/`. They run on each pull request, and again before each deploy (`scripts/gate.mjs`): if one fails, the site keeps the last good version.

- `scripts/sync-test.ts`: season numbers, ratings and rosters agree across features.
- `scripts/report-test.ts`: one saved real game goes through the page, chat and the brief, and the numbers must match. When a feature starts showing a fact another one shows, add it to one of these two.
- `scripts/names-test.ts`: sound-alikes and namesakes that went wrong before go to the right person or stay unsure, and random text can't be saved. Add each new mix-up here.
- `scripts/bigstories-test.ts`: which real headlines are big news, who they are about, and that one story is saved once. Add each headline it gets wrong.
- `scripts/rankings-test.ts`: the rankings use the shared ratings and places, and no team on the map covers another.
- `scripts/gamenow-test.ts`: what home says about a game in progress and where it puts it. Add each game it gets wrong.
- `scripts/parts.mjs check`: every source file and page has a row in `docs/parts.json`.
- `scripts/story-test.ts`: a written explanation can't hold a number, name or quote its notes don't.
- `npm run check:taps` (local, needs Chromium): taps every button on the main pages at 320 and 390 px and fails if the page moves under the thumb. Run it after changing a page or a button, and add a new page to `scripts/tap-pages.ts`.
- `npm run check:app` (local, needs Chromium): moves around the site and fails if a page reloads, loses its place, keeps polling after it is left, or drops a tap or an answer. Run it after changing `src/app.ts`, a page script or the bottom bar. `scripts/app-test.ts` (in `npm test`) catches a page script that would keep running.
- `scripts/visitor-test.ts` and `scripts/stranger-test.mjs` (local, against `wrangler dev`): what a stranger can reach, copy or spend. Run the second one after changing a route, sign-in or chat.
- `src/synccheck.ts`: the same idea every day on real games. Problems reach the watchdog's alerts; the full list is in `kb_report` key `sync:latest`.

Each pull request gets a private test copy of the site with its own data (`docs/test-copies.md`). Open it before merging a change people will see. A new binding in `wrangler.toml` also needs a `[previews]` one: `scripts/preview-test.mjs` checks.

## Errors

Work nobody is waiting on (cron, background writes) must not swallow a failure: use `.catch(caught("fixed name"))` from `src/log.ts`, never `.catch(() => undefined)`. It lands in Cloudflare's logs and error groups. Keep the name free of ids so repeats group together. Use `console.warn` for a failure that retries by itself: `console.error` three times in a day sends an email.
