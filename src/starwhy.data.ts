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
const s = (name: string, why: string, text: string, show: string, day: string): Said => ({ name, why, text, show, day: day.length > 2 ? day : `2026-12-${day}` });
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
  // Victor Wembanyama
  476: { team: "24", title: "The best defender now scores like a star", say: "#{#epm} in the league by EPM.", if: "#def<=3 pts>=28 #epm<=3", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "He gets to the basket more", text: "{rimA} shots a game at the rim, up from {rimA-}. He makes {rimP}.", if: "p.rimA>=90 rimA>=7.5" }, { title: "He gets to the line more too", text: "{fta} free throws a game, up from {fta-}.", if: "p.fta>=93 fta>=8" }],
    ask: "Can he win it all without a co-star?", verdict: "The Spurs are the favorites. He closes games himself now.",
    said: [s("Jason Timpf", "He can score late in close games now", "By Christmas he made 59% of those shots, up from 44% last season. In last season’s Finals he looked far from ready for it.", ALLNBA, "26"), s("Nate Duncan", "Alone, he can be slowed", "On Christmas the Knicks kept him from the basket. He had no assists, and only one other Spur reached 10 points.", DUNC, "26")] },
  // Nikola Jokic
  134: { team: "7", title: "He isn’t scoring like he did a year ago", say: "He still sets up teammates better than almost anyone.", if: "p.made>=90 pts<=25.5 pts->=27", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "He gets fewer shots at the rim", text: "{rimA} a game, down from {rimA-}. He still makes {rimP} of them.", if: "rimA<=4.3" }, { title: "His three isn’t falling", text: "He makes {tp}, down from {tp-} last season.", if: "tp<=34.4" }],
    ask: "Can he get back to that?", verdict: "The Nuggets need it to beat the best teams.",
    said: [s("Nate Duncan", "If he scores 30 again, they can beat anyone", "They’ve put enough around him now, and Jamal Murray is playing well. Jokic hasn’t had a huge game like last season’s.", DUNC, "26"), s("Zach Lowe", "He gets the ball near the basket less", "He gets fewer passes in the post, and his defense isn’t good either. So far Murray has made up for a lot of it.", LOWE, "2027-01-01")] },
  // Karl-Anthony Towns
  354: { team: "18", title: "He rarely wastes a shot, and he defends now", say: "{reb} rebounds a game too. Hardly anyone gets more.", if: "p.ts>=90 ts>=64.5 p.reb>=94 #def<=60", nums: { cap: "TS%", key: "ts" },
    rows: [{ title: "He got much better from midrange", text: "He makes {midP} of his twos away from the rim, up from {midP-}.", if: "p.midP>=80 midP>=50" }, { title: "The numbers like his defense", text: "#{#def} in the league by Def. EPM.", if: "#def<=60" }],
    ask: "Will it last?", verdict: "That depends on his defense.",
    said: [s("Jason Timpf", "He defends better, but forgets to run back", "He guards the basket far better than two years ago. But he still chases rebounds when he’s the last man back, and that ends in dunks.", ALLNBA, "31"), s("Sam Vecenie", "It depends on how well he still moves", "He moves well on defense this season. He’ll age well if he can keep that up.", "Game Theory", "28")] },
  // LeBron James
  401: { team: "20", title: "He scores less and still sets everyone up", say: "{ast} assists a game, about as many as last season.", if: "p.made>=88 pts<=19.5 ast>=6.2", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "His three goes in", text: "He makes {tp}, up from {tp-} last season.", if: "p.tp>=75 tp>=37" }, { title: "More of his baskets come off a pass", text: "Only {self} of his points from the field come without one, down from {self-}.", if: "self<=42" }],
    ask: "How much do the Sixers need him?", verdict: "A lot, above all as a passer.",
    said: [s("Nate Duncan", "Let him stand still and pass", "He’s the only real passer they have, and one of the best ever at finding open threes. It hardly costs him energy.", DUNC, "26"), s("Zach Lowe", "They’re better when he plays", "By early December they were three points better per 100 possessions with him on the floor.", LOWE, "10")] },
  // Stephen Curry
  163: { team: "9", title: "At 38, he’s still one of the best on offense", say: "#{#off} in the league by Off. EPM.", if: "#off<=5 p.ts>=93 pts>=25", nums: { cap: "TS%", key: "ts" },
    rows: [{ title: "He gets to the line far more", text: "{fta} free throws a game, up from {fta-}. He makes {ft}.", if: "fta>=6.2 p.fta>=88" }, { title: "He has missed a lot of games", text: "{gp} played so far, at {min} minutes each.", if: "gp<=25" }],
    ask: "Can his body hold up?", verdict: "That’s the worry with these Warriors.",
    said: [s("Mo Dakhil", "His elbow, knee and ankles all need care", "He has had heat packs on his elbow and his knee, and his ankles are always an issue.", REAL, "30"), s("Nate Duncan", "He probably won’t play two nights in a row", "Neither will Jimmy Butler. On those nights the rest play like one of the worst teams.", DUNC, "30")] },
  // Alperen Sengun
  186: { team: "10", title: "He gets all the way to the rim now", say: "And {ast} assists a game, up from {ast-}.", if: "p.rimA>=92 rimA>=7.3 ast>=6.6", nums: { cap: "Shots at the rim a game", key: "rimA" },
    rows: [{ title: "He scores more and misses less", text: "{pts} points a game, up from {pts-}. His TS% is {ts}, up from {ts-}.", if: "pts>=21.5 ts>=59.5" }, { title: "The numbers don’t like his defense", text: "#{#def} of the league’s regulars by Def. EPM.", if: "#def>=110" }],
    ask: "Is this who he is now?", verdict: "Mostly, yes. Late help can still fool him.",
    said: [s("Nate Duncan", "It comes from getting closer", "He isn’t shooting much better from the same spots. Far more of the shots he makes for himself are at the rim.", PRIME, "15"), s("Nekias Duncan", "He has to see the late help coming", "He reads a double team well before he dribbles. It goes wrong when a defender shows up after he starts his move.", DUNKER, "15")] },
  // Luka Doncic
  233: { team: "13", title: "Hardly anyone carries more of an offense", say: "He makes most of his shots without anyone’s pass.", if: "p.load>=96 p.self>=94 self>=57 pts>=33", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "He takes even more threes", text: "{tpa} a game, up from {tpa-}. He makes {tp}.", if: "p.tpa>=96 tpa>=12.5" }, { title: "The numbers call his defense average", text: "#{#def} of the league’s regulars by Def. EPM.", if: "#def>=60 #def<=140" }],
    ask: "Can the Lakers win with his defense?", verdict: "So far, yes. Teams with many scorers may test him.",
    said: [s("Tim MacMahon", "He has never defended better", "He gets help too: the Lakers keep changing how they defend, and Walker Kessler protects the rim behind him.", HOOP, "23"), s("Nate Duncan", "Some teams give him nobody easy to guard", "Against the Wolves he had to stay with Ayo Dosunmu, and that’s part of how he got in foul trouble.", PRIME, "17")] },
  // Kevin Durant
  183: { team: "10", title: "At 38, he does less, and it still goes in", say: "His TS% is {ts}, about the same as last season.", if: "p.ts>=78 pts<=23.5 ts>=61 ts<=67", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "More of his baskets come off a pass", text: "Only {self} of his points from the field come without one, down from {self-}.", if: "self<=39" }, { title: "He hardly misses at the rim", text: "He makes {rimP} there, up from {rimP-}.", if: "p.rimP>=90 rimP>=80" }],
    ask: "Is he doing too little?", verdict: "On some nights, the experts say.",
    said: [s("Zach Lowe", "He stands in the corner and watches", "About 15 times in one game against the Raptors he didn’t move at all. Standing there keeps a defender busy, but he does it too much.", LOWE, "24"), s("Mo Dakhil", "He needs the ball late in close games", "The Rockets run everything through Alperen Sengun then. In the playoffs they’ll need Durant’s shot too.", LOWE, "21")] },
  // Joel Embiid
  398: { team: "20", title: "He gets to the line, but misses more of the rest", say: "{fta} free throws a game, and he makes {ft} of them.", if: "p.fta>=90 p.ts<=38 ts<=56.5", nums: { cap: "TS%", key: "ts" },
    rows: [{ title: "He misses more at the rim", text: "He makes {rimP}, down from {rimP-} last season.", if: "p.rimP<=40 rimP<=64" }, { title: "The three is gone", text: "He takes {tpa} a game and makes {tp}, down from {tp-}.", if: "tp<=26" }],
    ask: "Is this who he is now?", verdict: "It may be. His body isn’t what it was.",
    said: [s("Tim MacMahon", "He has lost a lot of his athleticism", "Next to his old highlights it’s shocking. And he was always the first option. Now he may be the fourth.", HOOP, "16"), s("Jason Timpf", "He steps out and then won’t shoot", "After a screen he waits far from the basket and passes up the three, so the play dies.", ALLNBA, "14")] },
  // Jalen Brunson
  343: { team: "18", title: "He gets to the rim, but misses more there", say: "Few players carry more of an offense.", if: "p.load>=90 p.rimP<=20 rimP<=60", nums: { cap: "Shots made at the rim", key: "rimP" },
    rows: [{ title: "His threes are down too", text: "He makes {tp} of them, down from {tp-} last season.", if: "tp<=36" }, { title: "He gets to the line more", text: "{fta} free throws a game, up from {fta-}.", if: "p.fta>=88 fta>=6.2" }],
    ask: "Can he turn it around?", verdict: "Probably. The worry is how open he gets.",
    said: [s("Ben Taylor", "He’s probably as good as he was", "Few players take tougher shots, and those come and go for anyone. Teams still send their best defenders at him.", TB, "29"), s("Sam Quinn", "He doesn’t get as open as he did", "In last season’s playoffs he got further away from his defender. Some of his drop is only bad luck, though.", "Third Apron", "20")] },
  // Giannis Antetokounmpo
  270: { team: "14", title: "The Heat changed how they use him", say: "He sets more screens now, and more of his baskets come off a pass.", if: "self<=46 p.rimA>=95", nums: { cap: "Baskets without a pass", key: "self" },
    rows: [{ title: "Hardly anyone gets to the rim more", text: "{rimA} shots a game there, and he makes {rimP} of them.", if: "p.rimA>=95 rimP>=69" }, { title: "The numbers like his defense", text: "#{#def} in the league by Def. EPM.", if: "#def<=40" }],
    ask: "How far can he take the Heat?", verdict: "They’re in the mix in the East, but it rests on him.",
    said: [s("Nate Duncan", "They struggle to defend and rebound without him", "They could use a big man to do that job while he rests, and one more man who can create a shot.", HOOP, "23"), s("Danny Leroux", "They have five good players, then little", "So they need to stay healthy more than any other team in the East.", PRIME, "22")] },
};
