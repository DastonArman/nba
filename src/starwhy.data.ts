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
  // Jamal Murray
  137: { team: "7", title: "He makes shots from everywhere", say: "#{#off} in the league by Off. EPM.", if: "#off<=12 p.ts>=82 p.tp>=82 tp>=39.5",
    rows: [{ title: "Hardly anyone this busy shoots threes this well", text: "He takes {tpa} a game and makes {tp}. From midrange he makes {midP}.", if: "tp>=39.5 p.tpa>=65 midP>=43" }, { title: "He blocks more shots, too", text: "{blk} a game, up from {blk-}. That’s a lot for a guard.", if: "blk>=0.8 p.blk>=65" }],
    ask: "Is he their best player now?", verdict: "Some would say so. Jokic’s quieter season is part of it.",
    said: [s("Nekias Duncan", "He has been better than Jokic so far", "He shoots as well as almost anyone ever has, drives well and helps on defense. Jokic is good, but below what he usually is.", DUNKER, "18"), s("Jack Borman", "Defenses have no answer to his screens", "On 17 screens he used against the Wolves, the Nuggets scored 29 points. And the Wolves usually defend well.", "Locked On Timberwolves", "2027-01-01")], men: [134] },
  // Jayson Tatum
  32: { team: "2", title: "He does everything for the Celtics again", say: "A torn Achilles held him to {gp-} games last season.", if: "pts>=25 p.pts>=92 #epm<=20 gp->=1", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "He gets to the line far more", text: "{fta} free throws a game, up from {fta-}.", if: "fta>=7 p.fta>=92" }, { title: "He sets up teammates and defends", text: "{ast} assists a game, and #{#def} in the league by Def. EPM.", if: "#def<=50 ast>=6.2" }],
    ask: "Is he good enough to win a title?", verdict: "Right now, yes, as long as he stays healthy.",
    said: [s("Adam Mares", "He’s the star they were missing", "They don’t get to the rim much. But they defend and shoot well, and right now he’s as good as Luka.", ALLNBA, "26"), s("John Karalis", "They have no second star to save them", "If he’s out, or a team takes him away in the playoffs, nobody knows if the others can do it.", REAL, "29")] },
  // James Harden
  94: { team: "5", title: "He needs the ball less now, and shoots well", say: "More of his baskets come off a teammate’s pass.", if: "self<=63 tp>=37.5 p.tp>=75", nums: { cap: "Baskets without a pass", key: "self" },
    rows: [{ title: "He makes his threes", text: "{tp} of them, on {tpa} tries a game.", if: "tp>=37.5" }, { title: "At the rim he misses a lot", text: "He makes {rimP} there, down from {rimP-}. Few regulars do worse.", if: "p.rimP<=12 rimP<=57" }],
    ask: "Can he and Mitchell win together?", verdict: "It looks better lately. They need to stop taking turns.",
    said: [s("Zach Lowe", "They’re starting to feed each other", "He passes, Mitchell drives, and the ball comes back to him for an open three. They need much more of that to win in the playoffs.", LOWE, "2027-01-01"), s("Brian Windhorst", "Don’t blame him for the Cavs’ bad start", "He came in out of shape and admitted it. But injuries, too little size and bad defense hurt them more.", HOOP, "28")], men: [97] },
  // Evan Mobley
  98: { team: "5", title: "His three goes in now", say: "He also takes more of them than last season.", if: "tp>=38 p.tp>=80 tpa>=3.7", nums: { cap: "Threes that go in", key: "tp" },
    rows: [{ title: "He gets to the rim less", text: "{rimA} shots a game there, down from {rimA-}.", if: "rimA<=5.3" }, { title: "He blocks fewer shots", text: "{blk} a game, down from {blk-}. Zach Lowe says he hasn’t defended like one of the very best.", if: "blk<=1.2" }],
    ask: "Could he do more with the ball?", verdict: "The experts think so. The Cavs rarely ask him to.",
    said: [s("Jason Timpf", "The Cavs only let him finish plays", "Their guards run so many pick and rolls that he waits for the ball. Nobody has really tried letting him start with it.", LOWE, "24"), s("Nekias Duncan", "He could bring the ball up himself", "He decides well. An early screen or handoff from him would take work off James Harden and Donovan Mitchell.", DUNKER, "29")], men: [94, 97] },
  // Dyson Daniels
  3: { team: "1", title: "He can’t shoot, but does nearly everything else", say: "{stl} steals a game. Hardly anyone has more.", if: "p.stl>=94 tp<=28 #epm<=35",
    rows: [{ title: "Very few defend better", text: "#{#def} in the league by Def. EPM.", if: "#def<=12" }, { title: "He gets the ball back after misses", text: "{oreb} offensive rebounds a game, more than most big men get.", if: "p.oreb>=85 oreb>=2.8" }],
    ask: "Can you win a title with him?", verdict: "The experts don’t agree. It comes down to his shot.",
    said: [s("Michael Pina", "He gets the Hawks extra shots", "He steals the ball and grabs his own team’s misses, so they get more tries. And he’s the best defender in the East.", LOWE, "28"), s("Nate Duncan", "Everything has to be built around his weakness", "The Hawks’ offense is bad, and he’s the main reason. In a playoff win last season they benched him at the end.", DUNC, "18")] },
  // Devin Booker
  409: { team: "21", title: "He gets his own shot, and scores a lot", say: "{pts} points a game, and most of his baskets come without a pass.", if: "p.pts>=92 p.self>=88 self>=52.5",
    rows: [{ title: "He goes to the line all night", text: "{fta} free throws a game.", if: "p.fta>=92 fta>=7.2" }, { title: "His defense doesn’t match his offense", text: "#{#off} in the league by Off. EPM, and #{#def} of the regulars by Def. EPM.", if: "#off<=20 #def>=120" }],
    ask: "What does he need most?", verdict: "Someone who can set him up.",
    said: [s("Mo Dakhil", "He’s at his best next to a passer", "His numbers went up when Dejounte Murray arrived. For years the Suns have often had nobody to set him up.", REAL, "28"), s("Zach Lowe", "The Suns lose his minutes, but not through him", "Other teams just make their threes when he’s on the floor. And the starters around him don’t fit together.", LOWE, "28")] },
  // Damian Lillard
  436: { team: "22", title: "The Blazers are a different team with him", say: "At 36, he’s #{#off} in the league by Off. EPM.", if: "#off<=14",
    rows: [{ title: "He keeps shooting threes", text: "{tpa} tries a game. Hardly anyone takes more.", if: "p.tpa>=94 tpa>=8.5" }, { title: "He takes care of the ball", text: "{tov} turnovers a game, few for someone who has it this often.", if: "p.tov>=72 tov<=2.3 p.load>=80" }],
    ask: "Why do they need him so much?", verdict: "Defenders have to follow him far outside, so others get room.",
    said: [s("Mike Shearer", "He calms everyone down", "They turn the ball over less with him out there. They won 13 of 19 with him, and 5 of 14 without.", REAL, "31"), s("Nate Duncan", "Their offense falls apart without him", "By late December they scored 12 more points per 100 possessions when he was on the floor.", PRIME, "30")] },
  // Deni Avdija
  426: { team: "22", title: "He gets to the rim a lot, but misses more there", say: "{rimA} shots a game at the rim, and {fta} free throws.", if: "p.rimA>=88 p.fta>=93 rimP<=63.5", nums: { cap: "Shots made at the rim", key: "rimP" },
    rows: [{ title: "He’s better from midrange", text: "He makes {midP} of his twos away from the rim, up from {midP-}.", if: "midP>=44 p.midP>=60" }, { title: "He passes a lot, and not always well", text: "{ast} assists a game, and {tov} turnovers.", if: "tov>=3.3 ast>=5.5" }],
    ask: "Can he run a team?", verdict: "He’s better when Damian Lillard runs it with him.",
    said: [s("Daniel Li", "With two men on his teammate, he attacks", "Teams still double Damian Lillard. When Lillard passes, Avdija drives at a defense that’s a man short.", "Coach Daniel", "29"), s("Mike Shearer", "He sees the pass but throws it wild", "He gets deep into the paint and finds the open man. Too often the pass misses, and the other team runs off to score.", REAL, "31")], men: [436] },
  // Rudy Gobert
  312: { team: "16", title: "He still defends, but misses right at the rim", say: "#{#def} in the league by Def. EPM.", if: "#def<=15 rimP<=65 p.rimP<=40", nums: { cap: "Shots made at the rim", key: "rimP" },
    rows: [{ title: "His free throws don’t go in", text: "He gets {fta} a game and makes {ft}.", if: "ft<=52 fta>=4.8" }, { title: "Almost nobody rebounds better", text: "{reb} a game, {oreb} of them off his own team’s misses.", if: "p.reb>=92 oreb>=3" }],
    ask: "Does his offense cost too much?", verdict: "Some nights. The Wolves go smaller late in games more often now.",
    said: [s("Nekias Duncan", "It nearly cancels out his great defense", "The Wolves score almost 12 fewer points per 100 possessions with him out there. It was never this bad before.", LOWE, "2027-01-01"), s("Dan Favale", "His point guard doesn’t trust his hands", "If Gobert is more than a certain distance away, LaMelo Ball won’t throw him the ball.", "Hardwood Knocks", "29")], men: [304] },
  // OG Anunoby
  341: { team: "18", title: "He misses more at the rim, and from three", say: "He makes {tp} of his threes, down from {tp-}.", if: "rimP<=64 tp<=35.5", nums: { cap: "Shots made at the rim", key: "rimP" },
    rows: [{ title: "He gets fewer steals", text: "{stl} a game, down from {stl-}.", if: "stl<=1.35" }, { title: "He does get to the line", text: "{fta} free throws a game, up from {fta-}.", if: "fta>=3.9" }],
    ask: "Is he hurt?", verdict: "Several experts think so. The Knicks haven’t said.",
    said: [s("Andrew Claudio", "He lost his burst after a calf strain", "He missed a couple of games in November, and since then he can’t go hard to the basket like he used to.", "Game Theory", "28"), s("Nate Duncan", "He can’t get off the ground", "He’s had calf and hamstring trouble. By Christmas a quarter of his shots in the paint had been blocked.", DUNC, "26")] },
  // Franz Wagner
  391: { team: "19", title: "He runs the Magic’s offense now", say: "{pts} points a game too, up from {pts-}.", if: "ast>=6.5 p.ast>=88 pts>=23", nums: { cap: "Assists a game", key: "ast" },
    rows: [{ title: "He still can’t shoot threes", text: "He makes {tp}, among the lowest in the league. At the rim he makes {rimP}.", if: "p.tp<=10 tp<=29 rimP>=68" }, { title: "He defends, too", text: "#{#def} in the league by Def. EPM.", if: "#def<=25" }],
    ask: "So how does he score?", verdict: "He’s patient, and tall enough to shoot over people.",
    said: [s("Daniel Li", "He’s never in a rush", "He waits for a small gap and rises over his man. And he buys time with his dribble until someone gets open.", "Coach Daniel", "29"), s("Nekias Duncan", "He always gets where he wants to go", "He keeps his dribble after the screen. If the big man steps up, he throws the lob or finds someone in the corner.", DUNKER, "18")] },
  // Fred VanVleet
  194: { team: "10", title: "He scores little, and the offense needs him", say: "{ast} assists a game, and he almost never loses the ball.", if: "p.tov>=85 p.ast>=85 pts<=14",
    rows: [{ title: "He stays outside, and shoots well", text: "He makes {tp} of his threes and {midP} of his twos away from the rim.", if: "p.midP>=75 p.rimA<=12 tp>=33.5" }, { title: "The numbers see more than his points", text: "#{#epm} in the league by EPM, with {pts} points a game.", if: "#epm<=45 pts<=14" }],
    ask: "Do the Rockets use him too much?", verdict: "On some nights. But they missed him badly last season.",
    said: [s("Daniel Li", "Big men can’t guard him right", "If they stay back, he walks into a jumper. If they step up, someone else is open. Before, only Kevin Durant hit jumpers like that.", "Coach Daniel", "29"), s("Jason Timpf", "They lean on his pick and roll too much", "Some nights he just keeps shooting, and Kevin Durant gets too little of the ball.", LOWE, "24")], men: [183] },
  // Walker Kessler
  238: { team: "13", title: "He covers for everyone on the Lakers’ defense", say: "{blk} blocks a game. Hardly anyone has more.", if: "p.blk>=95 #def<=30",
    rows: [{ title: "He rarely misses at the rim", text: "{rimA} shots a game at the rim, and he makes {rimP}.", if: "p.rimA>=92 rimP>=68" }, { title: "His free throws could hurt them", text: "He makes {ft}, so teams may foul him on purpose in the playoffs.", if: "ft<=60" }],
    ask: "Can he handle the biggest centers?", verdict: "That’s the doubt. Against everyone else he has been great.",
    said: [s("Steve Jones", "He’s there when Luka gets beaten", "Kessler always gets to the rim in time. And he can defend any way the Lakers ask, in a zone too.", DUNKER, "22"), s("Wes Goldberg", "Strong centers push him off his spot", "Nikola Jokic and Alperen Sengun can lean a shoulder into him. He’s much better against someone smaller.", REAL, "29")], men: [233] },
  // Zach Edey
  252: { team: "29", title: "He doesn’t play much, but he changes a lot", say: "{reb} rebounds and {blk} blocks a game, in only {min} minutes.", if: "p.reb>=90 p.blk>=88 min<=25",
    rows: [{ title: "The numbers love his defense", text: "#{#def} in the league by Def. EPM.", if: "#def<=45" }, { title: "He rarely wastes a shot", text: "His TS% is {ts}. Most of his shots are at the rim.", if: "p.ts>=86 ts>=62 p.rimA>=90" }],
    ask: "Could he play more?", verdict: "Nobody knows yet, above all in the playoffs.",
    said: [s("Zach Lowe", "They rebound so much better with him", "With him out there the Grizzlies grab 77% of the other team’s misses. Without him it’s 65%.", LOWE, "24"), s("Jason Timpf", "He doesn’t even have to move", "Giannis tried everything on him once. He just stood there with his arms out, and Giannis took a bad jumper.", LOWE, "24")] },
  // Ausar Thompson
  159: { team: "8", title: "He passes now, and very few defend better", say: "#{#def} in the league by Def. EPM.", if: "ast>=4.8 p.ast>=85 #def<=12", nums: { cap: "Assists a game", key: "ast" },
    rows: [{ title: "He makes his free throws now", text: "{ft} of them, up from {ft-}.", if: "ft>=67" }, { title: "He scores without a jump shot", text: "{rimA} of his shots a game are at the rim. He almost never takes a three.", if: "p.rimA>=90 tpa<=1" }],
    ask: "Can an offense run through him?", verdict: "So far, yes, even with Cade Cunningham out.",
    said: [s("Nekias Duncan", "With him, they win without Cade", "By mid-December the Pistons were almost 8 points per 100 possessions better than the other team then.", DUNKER, "18"), s("Nate Duncan", "They start plays with him at the free throw line", "He handles the ball better and finishes better. He could be the league’s most improved player.", HOOP, "23")], men: [143] },
  // Bam Adebayo
  269: { team: "14", title: "He takes fewer threes, and scores better", say: "{tpa} tries a game, down from {tpa-} last season.", if: "tpa<=4.3 ts>=58.5", nums: { cap: "TS%", key: "ts" },
    rows: [{ title: "His midrange shot goes in", text: "He makes {midP} of his twos away from the rim, up from {midP-}.", if: "midP>=47.5 p.midP>=75" }, { title: "He gets to the line more", text: "{fta} free throws a game, up from {fta-}.", if: "fta>=6.4 p.fta>=90" }],
    ask: "How do the Heat use him now?", verdict: "They give him the ball near the basket again.",
    said: [s("Tyler Britton", "They clear space for him inside", "Last season he stood outside or drove. Now he gets to his turnaround jumper whenever he wants.", "Game Theory", "14"), s("Sam Vecenie", "He keeps them going while Giannis sits", "He and Giannis play together less than in October. The Heat hold on while he’s out there alone, and that wins them games.", "Game Theory", "14")], men: [270] },
  // Pascal Siakam
  206: { team: "11", title: "The Pacers can count on him every night", say: "{pts} points a game, and he hardly ever loses the ball.", if: "p.pts>=86 p.tov>=82",
    rows: [{ title: "He misses less than last season", text: "His TS% is {ts}, up from {ts-}.", if: "ts>=57.6" }, { title: "He’s better from midrange", text: "He makes {midP} of his twos away from the rim, up from {midP-}.", if: "midP>=46 p.midP>=70" }],
    ask: "Can he be a team’s best player?", verdict: "He’s at his best as the second or third scorer.",
    said: [s("Steve Jones", "He can beat his man by himself", "He attacks a smaller defender, and when help comes he finds the pass. The Pacers have needed that all season.", DUNKER, "29"), s("Cody", "He scores in too many ways to stop", "He runs, drives, shoots threes and has a midrange shot. You don’t build an offense on him alone, but next to a star he’s perfect.", TB, "16")] },
  // Stephon Castle
  463: { team: "24", title: "He shoots threes now, and they go in", say: "He makes {tp}, up from {tp-} last season.", if: "tp>=36 tpa>=5.2", nums: { cap: "Threes tried a game", key: "tpa" },
    rows: [{ title: "He gets to the rim less", text: "{rimA} shots a game there, down from {rimA-}. He makes {rimP}.", if: "rimA<=3.8 rimP<=61" }, { title: "He sets up teammates, too", text: "{ast} assists a game.", if: "p.ast>=90 ast>=6" }],
    ask: "What if the three is real?", verdict: "Then he may be the best partner for Wembanyama.",
    said: [s("Ben Taylor", "Wembanyama gets more room", "He already throws him lobs all the time. If defenders have to guard his three as well, there’s space for both.", TB, "23"), s("Mike Shearer", "Nobody saw this coming so soon", "He takes a lot of them and still makes them. If it lasts, he can score from anywhere, even if he never becomes a full point guard.", REAL, "16")], men: [476] },
  // Shai Gilgeous-Alexander
  360: { team: "25", title: "He scores as much as ever, but misses more", say: "{pts} points a game, among the most in the league.", if: "pts>=29 p.pts>=95 ts<=61", nums: { cap: "TS%", key: "ts" },
    rows: [{ title: "His midrange shot isn’t automatic anymore", text: "He makes {midP} of his twos away from the rim, down from {midP-}.", if: "midP<=49.5" }, { title: "Few players help their team more", text: "#{#epm} in the league by EPM. And he loses the ball only {tov} times a game.", if: "#epm<=8 p.tov>=88" }],
    ask: "Why does he miss more?", verdict: "Defenses crowd him more than they did last season.",
    said: [s("Nate Duncan", "He shoots in traffic now", "Last season he shook off his defender so well that many of his twos were open. This season someone is there.", DUNC, "26"), s("Nekias Duncan", "Help comes before he even starts", "A big defender is on him, a second one leans his way early, and then they double him. Teams accept that someone else is open.", DUNKER, "15")] },
  // Donovan Mitchell
  97: { team: "5", title: "He’s good, but not as good as last season", say: "Still #{#off} in the league by Off. EPM.", if: "pts<=26.5 #off<=17", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "Few shoot better from midrange", text: "He makes {midP} of his twos away from the rim.", if: "p.midP>=88 midP>=50" }, { title: "His threes go in less", text: "{tp} of them, down from {tp-}.", if: "tp<=35.8" }],
    ask: "Does he fit with James Harden?", verdict: "The experts don’t agree. So far they take turns too much.",
    said: [s("Sam Vecenie", "When Harden takes over, Mitchell wants his turn", "One has the ball, then the other, and neither helps the other score. By mid-December the Cavs were outscored with both out there.", "Game Theory", "16"), s("Zach Lowe", "Next to Harden they need a scorer", "Someone like Jamal Murray passes better than Mitchell. But Harden already does that, so a man who wants to score fits better.", LOWE, "14")], men: [94] },
  // Derrick White
  34: { team: "2", title: "He misses a lot, and still helps like a star", say: "#{#epm} in the league by EPM, with only {pts} points a game.", if: "#epm<=20 pts<=15.5 p.ts<=35",
    rows: [{ title: "His three doesn’t go in", text: "He makes {tp}, on {tpa} tries a game.", if: "tp<=34.8 tpa>=5" }, { title: "Very few defend better", text: "#{#def} in the league by Def. EPM.", if: "#def<=18" }],
    ask: "How does he help without scoring?", verdict: "Mostly on defense, by helping his teammates.",
    said: [s("Ben Taylor", "White is the one they want near the basket", "In the Cup final he and Paul George were about to trade places. George told him to stay, since White helps better there.", TB, "16"), s("Nekias Duncan", "They still need him to make threes", "He sets up plays, sets screens and defends well. But many of those plays end with his shot.", DUNKER, "2026-12-01")] },
  // Tyrese Maxey
  403: { team: "20", title: "His three isn’t falling, but he finishes better", say: "He makes {rimP} at the rim, up from {rimP-}.", if: "tp<=33 rimP>=67.3", nums: { cap: "Threes that go in", key: "tp" },
    rows: [{ title: "He gets to the line more", text: "{fta} free throws a game, up from {fta-}.", if: "fta>=6.6 p.fta>=88" }, { title: "He scores less", text: "{pts} points a game, down from {pts-}. He also plays {min} minutes instead of {min-}.", if: "pts<=26.3 min<=36.7" }],
    ask: "Should he take the most shots?", verdict: "Yes. He’s the hardest one to guard.",
    said: [s("Tim Legler", "Scoring is what sets him apart", "He isn’t their best passer or defender. So he should take the most shots on most nights, and the others can rebound and defend.", ALLNBA, "18"), s("Zach Lowe", "Some nights he just stands in the corner", "The Sixers know how their offense should look. But that takes work, and some nights they don’t do it and he waits.", LOWE, "14")] },
  // Kyrie Irving
  116: { team: "6", title: "He misses a lot, and Dallas still needs him", say: "His TS% is {ts}. Most regulars do better.", if: "p.ts<=36 ts<=57",
    rows: [{ title: "He almost never loses the ball", text: "{tov} turnovers a game. Very few who have it this much lose it less.", if: "p.tov>=92" }, { title: "He shoots from far away", text: "{tpa} threes a game, and only {rimA} shots at the rim.", if: "p.tpa>=85 p.rimA<=50" }],
    ask: "What does Dallas lose without him?", verdict: "Someone defenders follow everywhere, even when he misses.",
    said: [s("Mike Shearer", "Without him they can’t score in the half court", "That’s offense without a fast break. By mid-December they scored 9 more points per 100 of those possessions with him.", REAL, "17"), s("Nekias Duncan", "He can’t get all the way to the rim", "He drives less than he did two years ago. Defenses crowd the paint against him and Cooper Flagg, so his shots are harder.", DUNKER, "2026-12-04")], men: [113] },
  // De'Aaron Fox
  465: { team: "24", title: "He scores far less, and still helps a lot", say: "#{#epm} in the league by EPM.", if: "pts<=15.5 #epm<=27", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "His threes don’t go in", text: "He makes {tp} of them, on {tpa} tries a game.", if: "tp<=29 tpa<=4.5" }, { title: "He sets up teammates and defends", text: "{ast} assists a game, and #{#def} in the league by Def. EPM.", if: "p.ast>=84 #def<=33" }],
    ask: "How much do the Spurs need him?", verdict: "A lot, even if he’s not the scorer he was.",
    said: [s("Tim MacMahon", "They lose the ball less with him", "He gives their offense order. You don’t see that in his own numbers, but without him they turn it over much more.", HOOP, "23"), s("Jason Timpf", "He isn’t the athlete he was", "In his old Kings highlights he looks like a different player. So late in games, Victor Wembanyama may be the one to shoot.", ALLNBA, "14")], men: [476] },
  // Jalen Johnson
  10: { team: "1", title: "His three doesn’t go in anymore", say: "He still tries {tpa} a game.", if: "tp<=27.5 tpa>=3.4", nums: { cap: "Threes that go in", key: "tp" },
    rows: [{ title: "He’s strong at the rim", text: "{rimA} shots a game there, and he makes {rimP}.", if: "p.rimA>=82 rimP>=65" }, { title: "He sets up teammates less", text: "{ast} assists a game, down from {ast-}.", if: "ast<=7.2" }],
    ask: "Can he be a good team’s best player?", verdict: "Maybe. First he has to score when there’s no fast break.",
    said: [s("Nekias Duncan", "He’s getting better at scoring that way", "Early on he missed a lot. By December his floaters and jumpers off the dribble looked much more comfortable.", DUNKER, "2026-12-08"), s("Nate Duncan", "His defense is a worry, too", "The Hawks rarely get confused on that end. When they do, he’s almost always the one involved.", PRIME, "2026-12-05")] },
  // Trae Young
  529: { team: "27", title: "He sets up everyone, but rarely gets to the rim", say: "{ast} assists a game. Hardly anyone has more.", if: "p.ast>=95 p.rimA<=14",
    rows: [{ title: "He misses a lot, but he gets fouled", text: "He makes {fg} of his shots, and takes {fta} free throws a game.", if: "p.fg<=14 p.fta>=82" }, { title: "The numbers don’t like his defense", text: "#{#def} of the league’s regulars by Def. EPM.", if: "#def>=165" }],
    ask: "Does he help the young Wizards?", verdict: "Not the way they hoped, the experts say.",
    said: [s("Grant Hughes", "He dribbles while they wait", "Half the shot clock is gone before anything happens, and AJ Dybantsa probably hasn’t touched the ball yet.", "Hardwood Knocks", "2026-12-02"), s("Dan Feldman", "He doesn’t push the ball anymore", "He was supposed to feed them on fast breaks. He does that far less now, and when he does, they rarely score.", DUNC, "10")], men: [517] },
  // Cade Cunningham
  143: { team: "8", title: "Everything the Pistons do starts with him", say: "{pts} points and {ast} assists a game.", if: "p.ast>=93 p.load>=92 pts>=22.5",
    rows: [{ title: "His midrange shot got better", text: "He makes {midP} of his twos away from the rim, up from {midP-}.", if: "midP>=46.7 p.midP>=72" }, { title: "His three got worse", text: "He makes {tp}, down from {tp-}.", if: "tp<=32.6" }],
    ask: "How good is he?", verdict: "One of the best, if his knee holds up.",
    said: [s("Nate Duncan", "He does more than Anthony Edwards", "He’s the better passer and defender, and he plays a position that matters more. Both have a bad knee, but Edwards needed surgery.", PRIME, "24"), s("Daniel Li", "Without the ball in his hands, they get stuck", "Most of the others are there to play off him. They need one more man who can hit tough jumpers and make the right pass.", "Coach Daniel", "29")] },
  // Jaylen Brown
  394: { team: "20", title: "He scores far less than he did in Boston", say: "He misses more at the rim, too: {rimP} go in, down from {rimP-}.", if: "pts<=24 rimP<=65.3", nums: { cap: "Points a game", key: "pts" },
    rows: [{ title: "His free throws go in less", text: "He makes {ft}, down from {ft-}.", if: "ft<=75" }, { title: "He sets up teammates less", text: "{ast} assists a game, down from {ast-}.", if: "ast<=4.2" }],
    ask: "What do the Sixers need from him?", verdict: "Good shots and hard defense, more than points.",
    said: [s("Zach Lowe", "He has to be great at a smaller job", "With so many stars, about 22 points on good shots are enough. Then he has the energy to defend and run.", LOWE, "24"), s("Jason Timpf", "He can look too relaxed", "Against the Suns he stood there and didn’t box out. The ball bounced long, and the Suns hit the three that won it.", ALLNBA, "31")] },
  // Desmond Bane
  375: { team: "19", title: "He shoots far more threes now, and makes them", say: "{tp} go in. Hardly anyone does better.", if: "tpa>=8.3 tp>=40.5 p.tp>=90", nums: { cap: "Threes tried a game", key: "tpa" },
    rows: [{ title: "He hardly goes to the rim", text: "{rimA} shots a game there, down from {rimA-}.", if: "rimA<=2.4" }, { title: "Others set him up more", text: "{self} of his baskets come without a pass, down from {self-}.", if: "self<=28" }],
    ask: "Why does he shoot so many?", verdict: "The Magic have a new coach who gets him open.",
    said: [s("Mike Shearer", "The new plays find him good shots", "The last coach couldn’t get his shooters open. Sean Sweeney can, so Bane traded his twos for threes.", REAL, "16"), s("Zach Lowe", "Only Curry has ever shot like this", "Nine threes a game for a whole season, and at least 43% of them in: Steph Curry did it twice, and nobody else did.", LOWE, "24")] },
  // Lauri Markkanen
  505: { team: "26", title: "He hardly goes to the rim anymore", say: "{pts} points a game, down from {pts-}.", if: "rimA<=3 pts<=22.5", nums: { cap: "Shots at the rim a game", key: "rimA" },
    rows: [{ title: "His threes do go in", text: "He makes {tp}, on {tpa} tries a game.", if: "tp>=37.2 p.tpa>=88" }, { title: "He gets fewer free throws", text: "{fta} a game, down from {fta-}.", if: "fta<=5.3" }],
    ask: "Is it him, or the Jazz?", verdict: "A bit of both, and he has been hurt.",
    said: [s("Dan Favale", "The Jazz play too slowly for him", "He’s best on the run, or when the ball moves fast. Their best passer is Keyonte George, and that isn’t enough.", "Hardwood Knocks", "26"), s("Zach Lowe", "He and Jackson haven’t worked yet", "In their first 112 minutes together, he and Jaren Jackson Jr. were outscored by 20.", LOWE, "21")], men: [500, 504] },
  // Immanuel Quickley
  490: { team: "28", title: "He passes more, but his shots don’t go in", say: "{ast} assists a game, up from {ast-}.", if: "ast>=6.5 ts<=56.8", nums: { cap: "TS%", key: "ts" },
    rows: [{ title: "He almost never gets to the rim", text: "He makes {rimP} of the few shots he takes there.", if: "p.rimA<=16 rimP<=58" }, { title: "He takes care of the ball", text: "{tov} turnovers a game, few for someone who has it this often.", if: "p.tov>=86" }],
    ask: "Can he run their offense?", verdict: "He hasn’t shown it yet this season.",
    said: [s("Nate Duncan", "He can’t finish near the basket", "With a defender on him he makes only 37% there. And the Raptors have almost nobody else who gets that close.", DUNC, "21"), s("Nekias Duncan", "He picks the wrong moment to shoot or pass", "His points and assists look better than he has played, and he misses his threes.", LOWE, "2027-01-01")] },
};
