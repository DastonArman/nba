/**
 * What is going on with a star this season, written by hand from the expert takes saved in the library (his card "Yes, teams then stars", then "1. Poster with the number", Dec 31 2026). Read by src/starwhy.ts, which fills in every number.
 * NO NUMBER ABOUT THIS SEASON IS TYPED: `{pts}` is his average a game now, `{pts-}` last season's (the keys are `MarkKey`; a percentage comes with its sign), `{#epm}` `{#off}` `{#def}` his places by EPM, `{share:pts:233}` / `{alone:pts:233}` what he does per 75 possessions with and without teammate 233, last season counted too.
 * `if` says what must hold for the words to be true: `rimP>=65` (the number), `p.rimP>=80` (its percentile), `#def<=60` (the place), `gain:pts:233>=5` (more without that teammate), each with room to spare, because one row that lapses can take the whole poster with it (the Jazz, Dec 31 2026).
 * The experts' rows follow src/teamwhy.data.ts: his argument first, what it rests on, his name last; read in the transcript, in our words.
 */
import type { If, Said } from "./teamwhy.data";
export interface StarRow { title: string; text: string; if?: If }
export interface Star {
  /** ESPN's id of his team: the entry leaves when he is traded */ team: string; title: string; say: string; if?: If;
  /** the poster's number, last season and now, only when it carries the title */ nums?: { cap: string; key: string; /** beside a typical regular instead of last season, when the story is a weakness he has had all along */ typical?: true };
  rows: StarRow[]; ask: string; verdict: string; said: Said[]; /** teammates named, who must still be there */ men?: number[];
}
const s = (name: string, why: string, text: string, show: string, day: string): Said => ({ name, why, text, show, day: `2026-12-${day}` });
const DUNC = "Dunc’d On", PRIME = "Dunc’d On Prime", LOWE = "The Zach Lowe Show", DUNKER = "The Dunker Spot", ALLNBA = "The ALL NBA Podcast", HOOP = "The Hoop Collective", REAL = "RealGM Radio", TB = "Thinking Basketball";

export const STARS: Record<number, Star> = {
  // Cooper Flagg
  113: { team: "6", title: "At 20, he passes like a point guard", say: "{pts} points a game too, up from {pts-}.", if: "p.ast>=88 p.load>=90 ast>=6.5 pts>=25", nums: { cap: "Assists a game", key: "ast" },
    rows: [{ title: "He lives at the free throw line", text: "{fta} free throws a game, up from {fta-}. Hardly anyone in the league takes more.", if: "p.fta>=93 fta>=7.5" }, { title: "He does it without a good three", text: "He makes {tp} of them. At the rim he makes {rimP}, up from {rimP-} last season.", if: "p.tp<=40 rimP>=68" }],
    ask: "How good can he get?", verdict: "Maybe one of the very best. His jump shot decides how far.",
    said: [s("Nate Duncan", "He gets to the rim and finishes", "Only LeBron and Luka carried an offense like this at 20. It may be the best season anyone that age has had.", DUNC, "31"), s("Danny Leroux", "His jump shot is still a question", "So it’s possible, but not likely, that he can be the best man on offense for a team that wins the title.", PRIME, "24")] },
  // Anthony Davis
  516: { team: "9", title: "He scores like a star again, but does he defend?", say: "He played only {gp-} games last season. The Warriors traded for him in December.", if: "p.pts>=82 pts>=21.5 gp->=1", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "Almost everything at the rim goes in", text: "He makes {rimP} of his shots there, and few players shoot there more often.", if: "p.rimP>=85 p.rimA>=85" }, { title: "The numbers like his defense", text: "He’s #{#def} in the league by Def. EPM. Not every expert who watched him agrees.", if: "#def<=50" }],
    ask: "Will it work with Curry?", verdict: "The fit looks good. His defense is the open question.",
    said: [s("Zach Lowe", "Curry gets a big man who dives to the rim", "They’ve rarely had one this good at it. But he has never played in an offense where everyone reads and moves.", LOWE, "30"), s("Sam Vecenie", "He hasn’t defended as well as his numbers look", "If he goes all in on that end in the playoffs, he’s a superstar again. He hasn’t done it this season.", "Game Theory", "30")] },
  // Ty Jerome
  256: { team: "29", title: "Almost nobody needs less help to score", say: "Three of every four points he scores from the field come without a pass.", if: "p.self>=97 self>=72 self<=79",
    rows: [{ title: "He almost never gets to the rim", text: "About {rimA} shot a game there. He lives on floaters and short jumpers, and makes {midP}.", if: "p.rimA<=25 rimA<=1.45 p.midP>=70" }, { title: "He scores and sets others up", text: "{pts} points and {ast} assists a game, in only {min} minutes.", if: "pts>=18 min<=32" }],
    ask: "Should he start?", verdict: "Maybe not. Cam Spencer has played well while he’s been hurt.",
    said: [s("Nate Duncan", "The ball moves faster with Spencer", "Spencer passes better and shoots on the move, which suits their young players. And Jerome keeps getting hurt.", PRIME, "30"), s("Ben Taylor", "In the playoffs, teams can take his spots away", "The Grizzlies’ system gets him where he likes to shoot. Bigger, quicker defenders will make that harder.", TB, "16")] },
  // LaMelo Ball
  304: { team: "16", title: "A great passer who struggles at the rim", say: "It was the same in Charlotte last season.", if: "p.ast>=85 p.rimP<=35 p.rimP-<=35 rimP<=63", nums: { cap: "Shots made at the rim", key: "rimP", typical: true },
    rows: [{ title: "The passes make up for a lot", text: "{ast} assists a game in {min} minutes. The Wolves didn’t have a passer like him.", if: "p.made>=85" }, { title: "He gives the ball away more", text: "{tov} turnovers a game, up from {tov-} last season.", if: "tov>=3" }],
    ask: "Does it get easier with Ant back?", verdict: "It should. He won’t have to force as many shots.",
    said: [s("Nate Duncan", "He doesn’t use his body at the rim", "So defenders push through him and bother the shot. With Edwards back he may rush fewer shots late in games.", PRIME, "17"), s("Tim Legler", "On a bad night, he may sit more", "He’s been great. With Edwards back they have enough guards to bench him when he forces shots.", ALLNBA, "23")], men: [310] },
  // Dylan Harper
  467: { team: "24", title: "He gets to the rim and makes it. The three isn’t falling", say: "Few guards go there as often, and almost nobody his size makes more.", if: "p.rimA>=80 p.rimP>=80 rimP>=69 p.tp<=35", nums: { cap: "Shots made at the rim", key: "rimP" },
    rows: [{ title: "His three went the wrong way", text: "He makes {tp}, down from {tp-} as a rookie.", if: "tp<=32" }, { title: "He rarely loses the ball", text: "{tov} turnovers a game, though he drives all night.", if: "p.tov>=70 tov<=2.3" }],
    ask: "Is he a star already?", verdict: "On some nights. His drives are that good.",
    said: [s("Danny Leroux", "He finishes like a big man", "Of the 30 who shoot the most twos, only five made 60% by mid-December. The other four are big men.", DUNC, "18"), s("Nate Duncan", "Small guards can still bother him", "On Christmas Jose Alvarado pressured him, and he couldn’t push past. The Spurs still lack a second star, and he isn’t one every night.", DUNC, "26")] },
  // Paul George
  23: { team: "2", title: "At 36, he does far more than score", say: "Few players steal the ball more, and he chases shooters around every screen.", if: "p.stl>=88 stl>=1.6",
    rows: [{ title: "The threes go in, and he takes a lot", text: "He makes {tpm} a game, and {tp} of his tries.", if: "p.tpm>=80 p.tp>=65" }, { title: "He’s been better than the man they gave up", text: "George is #{#epm} in the league by EPM. Jaylen Brown, who has been hurt, is well behind him.", if: "#epm<=60" }],
    ask: "Can he do it in the playoffs?", verdict: "On defense, yes. As the second scorer, maybe not every night.",
    said: [s("Mike Shearer", "They crush teams with him and lose without him", "It’s true even with Jayson Tatum on the bench. He helps like a role player, but can still get his own shot.", REAL, "31"), s("Ben Taylor", "He doesn’t scare a defense every night", "In two or three games of a series his shots fall. In the others Tatum needs someone who drives and pulls defenders in.", TB, "16")] },
  // Cedric Coward
  251: { team: "29", title: "He takes a lot of threes now, and they go in", say: "{tpa} tries a game, up from {tpa-} as a rookie, and he makes {tp}.", if: "p.tpm>=70 tpm>=2.1 tp>=35", nums: { cap: "Threes made a game", key: "tpm" },
    rows: [{ title: "He rebounds like a big man", text: "{reb} a game, and he’s 6’5”.", if: "p.reb>=75" }, { title: "At the rim he misses more than he did", text: "{rimP} there, down from {rimP-}. Nate Duncan expects that to come back, since he’s strong and finished well before.", if: "rimP<=66 p.rimP<=45" }],
    ask: "Can he be a team’s best player?", verdict: "Probably not, but he fits next to anyone.",
    said: [s("John Hollinger", "He may be the perfect third-best player", "He shoots, defends and plays on the wing, so he fits everywhere. Creating shots in the half court is the open question.", DUNC, "18"), s("Nekias Duncan", "He took on more and still defends", "He throws passes across the court he didn’t use to throw, and still gets hard jobs on defense.", DUNKER, "18")] },
  // Zion Williamson
  338: { team: "3", title: "He gets to the rim at will, and misses more there", say: "Hardly anyone shoots there as often.", if: "p.rimA>=93 rimP<=67", nums: { cap: "Shots made at the rim", key: "rimP" },
    rows: [{ title: "He doesn’t get the other team’s misses", text: "{dreb} defensive rebounds a game, fewer than many guards.", if: "p.dreb<=45 dreb<=4" }, { title: "He hurts them on defense", text: "#{#def} of the league’s regulars by Def. EPM. On offense he’s #{#off}.", if: "#def>=170 #off<=80" }],
    ask: "Can you build a team around him?", verdict: "The experts doubt it.",
    said: [s("Grant Hughes", "He scores, but he doesn’t run an offense", "Give him the ball and he drives left, hard. That isn’t the same as getting everyone a good shot each time.", "Hardwood Knocks", "31"), s("Nekias Duncan", "But he tries harder on defense now", "And he has been there almost every night. The team’s record hides how well he has played.", DUNKER, "18")] },
  // Austin Reaves
  244: { team: "13", title: "Luka’s helper, until Luka sits", say: "Then the whole offense is his.", if: "gain:pts:233>=6 p.pts>=85", men: [233],
    rows: [{ title: "He scores far more when Luka sits", text: "{alone:pts:233} points per 75 possessions, about a full night, and {share:pts:233} when they play together. That’s over two seasons.", if: "gain:pts:233>=8 gain:pts:233<=13" }, { title: "He misses more at the rim, but not from midrange", text: "{rimP} at the rim, down from {rimP-}. From there out to the three he makes {midP}.", if: "rimP<=66 p.midP>=80" }],
    ask: "Will it hold up in the playoffs?", verdict: "The experts are split.",
    said: [s("Tim MacMahon", "He punishes teams that send two at Luka", "Luka gives up the ball, and he takes over. He can run the show or play off someone else.", HOOP, "21"), s("Nate Duncan", "In the playoffs he has been worse than hoped", "He was good in 2023, and hasn’t reached that level since. He was hurt for some of it last season.", HOOP, "23")] },
  // Scottie Barnes
  478: { team: "28", title: "He went from helper to carrying the offense", say: "The Raptors lost Kawhi Leonard to an injury after two games. Barnes does far more now.", if: "p.pts>=90 pts>=25 load>=45", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "He does it from midrange, not from three", text: "He makes {midP} of his twos away from the rim, and only {tp} of his threes.", if: "p.midP>=60 p.tp<=25" }, { title: "And he still defends", text: "#{#def} in the league by Def. EPM.", if: "#def<=45" }],
    ask: "Can he keep carrying this much?", verdict: "That’s the worry.",
    said: [s("Nate Duncan", "Nobody can do this much for long", "He uses almost a third of their plays, guards one of the best scorers each night and helps everyone else.", DUNC, "21"), s("Mike Shearer", "A 14-foot jumper can’t be the plan", "He has made them, and it has worked. But an offense that hunts that shot for one man won’t last.", REAL, "16")] },
};
