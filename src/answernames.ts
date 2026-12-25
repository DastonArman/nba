/**
 * How the transcripts really spell people. Speech-to-text writes "Shingun" three times as often as "Sengun" and "Missoula" for Mazzulla,
 * so a search for the right spelling alone never sees most of what was said (Dec 25 2026: 19 of 36 missed passages on JJ Redick said only "Reddick").
 * Each list was read off this season's transcripts by sound, then picked by hand: only spellings that mean this person and nobody else in the league. Lower case, no accents.
 */
const HEARD: Record<string, string> = {
  // coaches and executives
  "jj redick": "reddick jj", "joe mazzulla": "missoula mazzula mazzullo mazula mizzoula", "erik spoelstra": "spolstra spolster spo", "ime udoka": "yudoka ime", "tuomas iisalo": "isolo",
  "mark daigneault": "dagnalt", "rob pelinka": "palenka polinka", "tim connelly": "connolly",
  // players
  "victor wembanyama": "wemby wambanyama", "alperen sengun": "shingun shengun shangoon shungun shingoon shingon shangguin", "luka doncic": "donchic donchich", "yaxel lendeborg": "lindeborg lindoborg lindborg lindenborg lendenborg lindenburg landenberg",
  "nikola jokic": "jokicc", "reed sheppard": "shepard", "tyrese haliburton": "halliburton halberton", "tyrese maxey": "maxie", "paolo banchero": "bancaro banqueiro bencaro boncaro bankero", "austin reaves": "reeves",
  "og anunoby": "ananobi anobi", "jonathan kuminga": "kaminga kamingo", "landry shamet": "shamit shammett", "ivica zubac": "zubach", "keaton wagler": "wogler waggler", "julius randle": "randall", "lauri markkanen": "markkinen markanen",
  "clint capela": "capella", "zach lavine": "levine", "josh giddey": "giddy", "pelle larsson": "larson", "ayo dosunmu": "desunmu dasumu desumu", "deandre ayton": "aiton", "matas buzelis": "buzelas bozelis bozellis buzellis boozelis boozellis",
  "kon knueppel": "knipple knieppel", "matisse thybulle": "theibel thibel thiebel teibel thibble tybal", "oso ighodaro": "iguodaro iguodoro", "onyeka okongwu": "okongu okungwu", "bennedict mathurin": "matherin", "julian champagnie": "champagny",
  "jusuf nurkic": "nerkic", "kevin huerter": "herter", "dennis schroder": "schroeder", "aaron nesmith": "neesmith", "max strus": "struess struis strews", "bennett stirtz": "sturtz sturts", "donovan clingan": "klingin klingen klingon klingan",
  "aj dybantsa": "debansa debonsa debonse debonso debonce", "maxime raynaud": "reynaud", "khaman maluach": "malawac malawak malawach", "tyler kolek": "kolick kolik", "jakob poeltl": "poltl", "collin murray-boyles": "boyles", "joan beringer": "berenger berenje berenjay",
};
const SPELT = new Map(Object.entries(HEARD).map(([full, xs]) => [full, xs.split(" ")]));
const key = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\./g, "").replace(/\s+(jr|sr|ii|iii)$/, "").trim();
/** Other ways the transcripts write this person's name, given any stored spelling of the full name. */
export const heardAs = (names: string[]): string[] => [...new Set(names.flatMap((n) => SPELT.get(key(n)) ?? []))];
