/** The hand-kept part of the confirmed name list (current and past NBA players and teams come from the stats database, see src/namelist.ts).
 *  To add a person: one line here with proof of who they are. A line without proof is refused. To add a spelling: SPELLINGS, only if it can mean nobody else. */

/** name|birth year|proof|role|team. A word in brackets after the name tells namesakes apart ("David Lee (writer)").
 *  Proof: Q… = Wikidata, nba:… = NBA.com id, item:… = the episode or article in the library that credits them, or a link.
 *  Role: C coach, E executive or owner, N college coach, M media, A agent, R referee, W WNBA, Y college or youth player, P former player. WC, WE = WNBA. */
export const PEOPLE = `Adam Silver|1962|Q4679786|E|NBA
Adam Caporn|1982|Q4678826|C|Washington Wizards
Alex McKechnie|1952|Q17183276|C|Toronto Raptors
Austin Ainge|1981|Q4822956|E|Utah Jazz
Bill Self|1962|Q862439|N|Kansas Jayhawks
Bob Knight|1940|Q888594|N|Indiana Hoosiers
Bob Myers|1975|Q4933485|E
Brad Stevens|1976|Q4954288|E|Boston Celtics
Brad Underwood|1963|Q16982565|N|Illinois Fighting Illini
Brenda Frese|1970|Q4960679|N|Maryland Terrapins
Brian Gregory|1966|Q4963891|E|Phoenix Suns
Bucky McMillan|1983|Q90690645|N|Texas A&M Aggies
Chip Engelland|1961|Q628846|C|Oklahoma City Thunder
Chris DeMarco|1985|Q131384562|C|New York Liberty
Danny Ainge|1959|Q918347|E|Utah Jazz
Dawn Plitzuweit|1972|Q86664439|N|Minnesota Golden Gophers
Dusty May|1976|Q50829158|N|Michigan Wolverines
Flynn Clayman|1988|Q100770149|N|High Point Panthers
Jake Diebler|1986|Q100779593|N|Ohio State Buckeyes
Jeff Bower|1961|Q3807772|E
Jeff Van Gundy|1962|Q2607858|C
Jesse Mermuys|1981|Q17183296|C
Joe Dumars|1963|Q348598|E|New Orleans Pelicans
John Hammond|1954|Q3181687|E
Johnnie Bryant|1985|Q98460932|C
Jose Fernandez|1971|Q21006773|C|Dallas Wings
Kevin Pritchard|1967|Q3814840|E|Indiana Pacers
Lawrence Frank|1970|Q1352098|E|Los Angeles Clippers
Marques Johnson|1956|Q1887670|M
Micah Nori|1974|Q124782408|C
Mike Woodson|1958|Q2504822|C
Mitch Kupchak|1954|Q616436|E
Nate Oats|1974|Q20031371|N|Alabama Crimson Tide
Nevada Smith|1981|Q30122887|C
Pat Riley|1945|Q335762|E|Miami Heat
Rick Pitino|1952|Q686052|N|St. John's Red Storm
Scott Brooks|1965|Q731502|C
Scott Perry|1963|Q7437037|E|Sacramento Kings
Sean Sweeney|1984|Q135185145|C
Stacey King|1967|Q112449|M
Steve Jones Jr.|1987|Q51046895|M
Tim Legler|1966|Q669892|M
Tyler Lashbrook|1992|Q130455527|C
Will Wade|1982|Q16983065|N
Alijah Arenas|2007|Q132168738|Y|USC Trojans
Amari Allen|2006|Q137259548|Y|Alabama Crimson Tide
Andrej Stojakovic|2004|Q112161163|Y|Illinois Fighting Illini
Austin Goosby|2007|Q140476491|Y
Billy Richmond III|2006|Q136333661|Y
Braylon Mullins|2006|Q130719984|Y|UConn Huskies
Bruce Branch III|2008|Q137042807|Y
Caleb Foster|2004|Q130239192|Y|Duke Blue Devils
Caleb Gaskins|2008|Q138298884|Y
Caleb Holt|2007|Q135103083|Y
Christian Collins|2007|Q132755978|Y
Dash Daniels|2007|Q135103081|Y
David Mirkovic|2006|Q135356833|Y|Illinois Fighting Illini
Deron Rippey Jr.|2007|Q137917369|Y
Ethan Brown|2007|Q142593169|Y
Hannah Hidalgo|2005|Q116408797|Y|Notre Dame Fighting Irish
Ivan Kharchenkov|2006|Q115322413|Y|Arizona Wildcats
JJ Andrews|2008|Q136436978|Y
Jason Crowe Jr.|2008|Q136428371|Y
Jeremy Fears Jr.|2005|Q116407928|Y|Michigan State Spartans
Joaquim Boumtje Boumtje|2009|Q139715536|Y
John Blackwell|2004|Q124365870|Y
Jordan Scott|2007|Q137892581|Y|Michigan State Spartans
Jordan Smith Jr.|2007|Q135103088|Y
JuJu Watkins|2005|Q115223054|Y|USC Trojans
Madison Booker|2005|Q116408606|Y|Texas Longhorns
Malachi Moreno|2006|Q134295900|Y|Kentucky Wildcats
Malik Reneau|2003|Q114798033|Y
Milan Momcilovic|2004|Q123702911|Y
Motiejus Krivas|2004|Q120998403|Y|Arizona Wildcats
Neoklis Avdalas|2006|Q108650400|Y
Quentin Coleman|2008|Q140128197|Y
Thomas Haugh|2003|Q134381129|Y|Florida Gators
Tomislav Ivisic|2003|Q61064300|Y|Illinois Fighting Illini
Zvonimir Ivisic|2003|Q124323024|Y|Illinois Fighting Illini
Trey McKenney|2006|Q131159929|Y|Michigan Wolverines
Tyler Tanner|2006|Q137476695|Y|Vanderbilt Commodores
Tyran Stokes|2007|Q123189918|Y
Mara Braun||Q119567201|Y|Minnesota Golden Gophers
Derek Dixon||Q137890660|Y
Alex Rodriguez|1975|Q558664|E|Minnesota Timberwolves
Marc Lore|1971|Q21062607|E|Minnesota Timberwolves
Bill Foley|1944|Q24902200|E
Bill Laurie|1952|Q19863948|E
Nancy Walton Laurie|1951|Q6963060|E
Bill Simmons|1969|Q4910873|M
Bob Iger|1951|Q532423|E
Bobby Marks|1973|Q23760830|M
Bobby Webster|1985|Q56705008|E|Toronto Raptors
Brian Windhorst|1978|Q4965665|M
Brian Wright|1983|Q106588830|E|San Antonio Spurs
Bryson Graham|1986|Q100796820|E|Chicago Bulls
Chris Haynes||Q79062159|M
Chris Mannix|1979|Q5107328|M
Clay Bennett|1959|Q5130186|E|Oklahoma City Thunder
Daryl Morey|1972|Q5226214|E
Dave McMenamin|1982|Q130221829|M
David Aldridge|1965|Q5230683|M
David Griffin|1973|Q16198682|E
David Stern|1942|Q347958|E|NBA
Don Van Natta Jr.|1964|Q3035929|M
Donald Sterling|1934|Q5295184|E
Doris Burke|1965|Q5297905|M
Ernie Johnson Jr.|1956|Q5394562|M
Gayle Benson|1947|Q53976393|E|New Orleans Pelicans
Gillian Zucker|1969|Q20880951|E|Los Angeles Clippers
Howard Beck|1968|Q18684683|M
Ian Eagle|1969|Q5981461|M
Jack McCallum|1949|Q6113951|M
Jackie MacMullan|1960|Q15500017|M
Jeff Peterson|1989|Q100899929|E|Charlotte Hornets
Jeff Schwartz|1964|Q6174924|A
Jeff Weltman||Q106543678|E|Orlando Magic
Jimmy Haslam|1954|Q6200312|E
Joe Cronin||Q123532507|E|Portland Trail Blazers
John Hollinger|1971|Q6239623|M
Jon Horst|1983|Q42211763|E|Milwaukee Bucks
Jon Rothstein||Q133464748|M
Josh Kroenke|1980|Q16221008|E|Denver Nuggets
Stan Kroenke|1947|Q945207|E|Denver Nuggets
Joshua Kushner|1985|Q6289985|E
Justin Zanik|1974|Q106595847|E|Utah Jazz
Kevin Harlan|1960|Q6396444|M
Kirk Goldsberry|1977|Q30323524|M
Lawrence Tanter|1947|Q16226665|M|Los Angeles Lakers
Leon Rose|1961|Q16875146|E|New York Knicks
Malika Andrews|1995|Q88463542|M
Marc Eversley|1969|Q92239410|E
Marc Lasry|1961|Q6755688|E
Mark Walter|1960|Q6770215|E|Los Angeles Lakers
Masai Ujiri|1970|Q1906701|E
Mat Ishbia|1980|Q100811627|E|Phoenix Suns
Michael Rubin|1972|Q6830474|E
Michael Winger|1980|Q106584489|E|Washington Wizards
Mike Breen|1961|Q6846125|M
Mike Tirico|1966|Q6849054|M
Monte McNair|1984|Q106568018|E
Monty McCutchen|1966|Q6906710|R
Nico Harrison|1972|Q100800761|E
Noah Eagle|1997|Q115751479|M
Onsi Saleh||Q134007215|E|Atlanta Hawks
Pablo Torre|1985|Q7121753|M
Rachel Nichols|1973|Q7279343|M
Rafael Stone|1972|Q105102317|E|Houston Rockets
Ramona Shelburne|1979|Q7289936|M
Rich Paul|1981|Q17612737|A
Rob Pelinka|1969|Q7340459|E|Los Angeles Lakers
Ryen Russillo|1975|Q7385020|M
Scott Foster|1967|Q116179373|R
Sean Fennessey|1982|Q136736002|M
Shams Charania|1994|Q48816340|M
Stephen A. Smith|1967|Q7608548|M
Steve Apostolopoulos||Q117321737|E
Taylor Rooks|1992|Q21063626|M
Ted Stepien|1925|Q3517051|E
Tim Connelly|1976|Q14556969|E|Minnesota Timberwolves
Tim Donaghy|1967|Q6112101|R
Tim Kawakami||Q22095681|M
Tim MacMahon||Q125225568|M
Todd Ramasar||Q100907561|A
Tom Dundon|1971|Q47333630|E|Portland Trail Blazers
Tom Gores|1964|Q1253454|E|Detroit Pistons
Tony Brothers|1964|Q17403009|R
Travis Schlenk|1976|Q32160798|E
Trent Redden|1983|Q100909406|E|Los Angeles Clippers
Troy Weaver|1968|Q100256794|E
Vince Goodwill||Q79057337|M
Vivek Ranadivé|1957|Q13121205|E|Sacramento Kings
Wes Edens|1961|Q20857914|E|Milwaukee Bucks
Will Dawkins||Q119543653|E|Washington Wizards
Zach Kleiman|1988|Q106512898|E|Memphis Grizzlies
Zach Lowe|1977|Q23018317|M
Jonathan Abrams||Q140264369|M
Keith O'Brien||Q134608131|M
James Dolan|1955|https://en.wikipedia.org/wiki/James_L._Dolan|E|New York Knicks
William Wesley|1964|https://en.wikipedia.org/wiki/William_Wesley|E|New York Knicks
Tuomas Iisalo|1982|Q4000509|C|Memphis Grizzlies
Quin Snyder|1966|Q3414516|C|Atlanta Hawks
Artūras Karnišovas|1971|Q716025|E
Colben Landrew|2008|Q140468367|Y
Luke Murray|1985|Q125635108|N
James Wade|1975|Q6144961|C
Samantha Holloway||https://www.nhl.com/kraken/team/front-office/samantha-holloway|E
Marcus Elliott||https://www.p3.md/project/team|M
Michael Joyner||https://en.wikipedia.org/wiki/Michael_Joyner|M
Jordan Dumars||https://intheno.substack.com/p/pelicans-confirm-jordan-dumars-as|E|New Orleans Pelicans
Sam Amick||https://muckrack.com/sam_amick|M
Bill Laimbeer|1957|nba:100263|C|New York Liberty
Corey Gaines|1965|nba:76770|C|Phoenix Mercury
Chris Jent|1970|nba:1137|C|Philadelphia 76ers
Mike Brown|1970|Q458065|C|New York Knicks
Nate McMillan|1964|nba:203|C|Atlanta Hawks
Michael Adams|1963|nba:149|C|Washington Mystics
Paul Silas|1943|nba:78151|C|Charlotte Hornets
Mike Budenholzer|1969|Q776784|C|Phoenix Suns
Michael Cooper|1956|nba:76444|C|Atlanta Dream
John Kuester|1955|nba:77320|C|Boston Celtics
John Shumate|1952|nba:78143|C|Phoenix Mercury
John Lucas II|1953|nba:77419|C|Philadelphia 76ers
Larry Staverman|1936|nba:78244|C|Indiana Pacers
Larry Bird|1956|nba:1449|C|Indiana Pacers
Darrell Walker|1961|nba:78437|C|Washington Mystics
Mike Dunleavy Sr.|1954|nba:76616|C|Los Angeles Lakers
Orlando Woolridge|1959|nba:78615|WC|Los Angeles Sparks
Derrick Alston|1972|nba:308|C|Houston Rockets
Rick Carlisle|1959|nba:76342|C|Indiana Pacers
Tree Rollins|1955|nba:78014|WC|Washington Mystics
John Paxson|1960|nba:77820|E|Chicago Bulls
Mel Daniels|1944|nba:76502|C|Indiana Pacers
George Irvine|1948|Q3760542|C|Indiana Pacers
Doc Rivers|1961|nba:470|C|Philadelphia 76ers
Bobby Leonard|1932|nba:77371|C|Indiana Pacers
Joe Bryant|1954|nba:76290|C|Los Angeles Sparks
Henry Bibby|1949|nba:76162|C|Los Angeles Sparks
Bill Russell|1934|nba:78049|C|Boston Celtics
Billy Donovan|1965|nba:76586|C|Chicago Bulls
Bob Weiss|1942|nba:78485|C|San Antonio Spurs
Kurt Rambis|1958|nba:77905|C|Minnesota Timberwolves
Billy McKinney|1955|nba:77547|E|Chicago Bulls
Larry Lewis|1969|Q3827152|C|Los Angeles Lakers
Mike D'Antoni|1951|nba:76505|C|New York Knicks
Eddie Jordan|1955|nba:77205|C|Juan Dixon
Conner Henry|1963|nba:77002|C|Orlando Magic
Magic Johnson|1959|nba:77142|E|Los Angeles Sparks
Cliff Hagan|1931|nba:76912|C|San Antonio Spurs
Mike Gansey|1982|Q3857394|E|Cleveland Cavaliers
Tom Meschery|1938|nba:77584|E|Golden State Warriors
T. R. Dunn|1955|nba:76618|P
Jackie Moore|1979|Q3805992|W
Brian Winters|1952|nba:78600|WC|Indiana Fever
Isiah Thomas|1961|nba:78318|C|New York Knicks
Charles Lee|1984|Q1065310|C|Charlotte Hornets
Alvin Gentry|1954|Q2575239|C|Sacramento Kings
Crystal Langhorne|1986|Q255597|W
Cynthia Cooper-Dyke|1963|Q271409|WC|Phoenix Mercury
Dalma Iványi|1976|Q274242|W
Noelle Quinn|1985|Q275350|WC|Seattle Storm
Sylvia Fowles|1985|Q433521|W
Lynette Woodard|1959|Q438960|W
Suzie McConnell-Serio|1966|Q451458|WCE|Minnesota Lynx
Nicole Powell|1982|Q452067|W
Shannon Johnson|1974|Q454550|W
Sancho Lyttle|1983|Q459258|W
Elisa Aguilar|1976|Q465783|W
Ann Wauters|1980|Q465968|W
Jennifer Lacy|1983|Q529331|W
Kristin Haynie|1983|Q529613|W
Sandora Irvin|1982|Q529627|W
Liz Cambage|1991|Q568295|W
Plenette Pierson|1981|Q731693|W
DeWanna Bonner|1987|Q866093|W
Lauren Ervin|1985|Q950353|W
Tamecka Dixon|1975|Q971891|W
Chamique Holdsclaw|1977|Q1060867|W
Tiffany Hayes|1989|Q1588042|W
Rachael Sporn|1968|Q2021635|W
Trisha Fallon|1972|Q2052557|W
Nykesha Sales|1976|Q2052835|W
Bridgette Gordon|1967|Q2053104|W
Janice Lawrence Braxton|1962|Q2304436|WE|Cleveland Rockers
Svetlana Abrosimova|1980|Q2336140|W
Natalia Vodopyanova|1981|Q2535039|W
Amisha Carter|1982|Q2843560|W
Bernice Mosby|1984|Q2899043|W
Debbie Black|1966|Q3020805|W
Jantel Lavender|1988|Q3162098|W
Jessica Breland|1988|Q3177648|W
Katryna Gaither|1975|Q3194210|W
Marie Ferdinand-Harris|1978|Q3292525|W
Matee Ajavon|1986|Q3298400|W
Natalie Achonwa|1992|Q3336392|W
Polina Tzekova|1968|Q3394249|W
Vedrana Grgin|1975|Q3445770|W
Shona Thorburn|1982|Q3482456|W
Slobodanka Maksimović|1977|Q3486750|W
Tammy Sutton-Brown|1978|Q3514846|W
Valeria Berezhynska|1986|Q3553737|W
Victoria Dunlap|1989|Q3557689|W
Zuzana Gudzaraidze|1979|Q3576312|W
Adia Barnes|1977|Q3605299|W
Adrienne Goodson|1966|Q3605818|W
Amy Herrig|1977|Q3614739|W
Andrea Congreaves|1970|Q3615621|W
Ashley Battle|1982|Q3625010|W
Caity Matter|1982|Q3649963|W
Chelsea Newton|1983|Q3667075|W
Franthea Price|1968|Q3752075|W
Jennifer Rizzotti|1974|Q3807891|W
Kamila Vodičková|1972|Q3812697|W
Kedra Holland-Corn|1974|Q3814222|W
Kelley Gibson|1976|Q3814383|W
Kelly Boucher|1968|Q3814390|W
Mfon Udoka|1976|Q3855901|W
Michelle Greco|1980|Q3856873|W
Oksana Zakaljužnaja|1977|Q3881407|W
Raffaella Masciadri|1980|Q3929220|W
Rita Williams|1976|Q3937251|W
Rushia Brown|1972|Q3942861|W
Scholanda Dorrell|1983|Q3952167|W
Sheri Sam|1974|Q3959392|W
Simone Edwards|1973|Q3961216|W
Tiffany Stansbury|1983|Q3991231|W
Andrea Riley|1988|Q4167944|W
Kim Williams|1974|Q5279077|W
Crystal Smith|1984|Q5283991|W
Tamara James|1984|Q5973708|W
Sheila Lambert|1980|Q5979645|W
Monica Maxwell|1976|Q5983524|W
Penny Moore|1969|Q5992968|W
Aiysha Smith|1980|Q6042941|W
Kasha Terry|1983|Q6374192|W
Katrina Hibbert|1977|Q6377941|W
Khadijah Whittington|1986|Q6398902|W
Lindsay Bowen|1983|Q6552657|W
Toccara Williams|1982|Q7811954|W
Kayla Alexander|1991|Q16020945|W
Wanda Guyton|1965|Q16196039|W
Marine Johannes|1995|Q16663089|W
Kayla McBride|1992|Q16732215|W
Asia Taylor|1991|Q16762410|W
Kamiko Williams|1991|Q17612493|W
Shey Peddy|1988|Q18631915|W
Nicole Kubik|1978|Q19561103|W
Raegan Scott|1975|Q19666050|W
Isabelle Harrison|1993|Q20676907|W
Reshanda Gray|1993|Q20708948|W
Denique Graves|1975|Q20736498|W
Courtney Coleman|1981|Q21005406|W
Usha Gilmore|1978|Q28810189|W
Jaclyn Johnson|1979|Q28927752|W
Shea Mahoney|1977|Q28927756|W
Makayla Epps|1995|Q29937952|W
Leilani Correa|2001|Q119563771|W
Shay Ciezki|2003|Q119562865|W
Alana Beard|1982|Q112847|W
Katie Douglas|1979|Q121637|W
Seimone Augustus|1984|Q202823|W
Tamera Young|1986|Q275745|W
Tanisha Wright|1983|Q276311|WC|Atlanta Dream
Maria Stepanova|1979|Q294004|W
Elena Tornikidou|1965|Q384196|W
Alessandra Santos de Oliveira|1973|Q427942|W
Suzy Batkovic|1980|Q433392|W
Ruthie Bolton|1967|Q452574|W
Amber Holt|1985|Q456859|W
Betty Lennox|1976|Q466192|W
Kara Braxton|1983|Q526067|W
Ashley Robinson|1982|Q529319|W
Monique Currie|1983|Q529421|W
Camille Little|1985|Q532629|W
Kristi Harrower|1975|Q622734|W
Kim Gaucher|1984|Q681595|W
Coco Miller|1978|Q788498|W
Zane Tamane|1983|Q892576|W
Sonja Henning|1969|Q946508|W
Jackie Stiles|1978|Q1117278|W
Katie Gearlds|1984|Q1736577|W
Eva Horáková|1972|Q2018643|W
Michelle Chandler|1974|Q2053095|W
Lindsay Taylor|1981|Q2053761|W
Jacinta Monroe|1988|Q2419611|W
Ilona Korstin|1980|Q2613206|W
Janeth Arcain|1969|Q2640666|W
Cayla George|1989|Q2943408|W
Erin Perperoglou|1979|Q3056630|W
Jia Perkins|1982|Q3178561|W
Kaayla Chones|1981|Q3191624|W
Karima Christmas|1989|Q3193231|W
Michelle Marciniak|1973|Q3311438|W
Monica Wright|1988|Q3320746|W
Nikki Teasley|1979|Q3341538|W
Vicki Hall|1969|Q3556965|W
Aneta Kaušaitė|1970|Q3616641|W
Crystal Kelly|1986|Q3698902|W
Elaine Powell|1975|Q3721123|W
Isabel Sánchez|1976|Q3802240|W
Jenni Benningfield|1981|Q3807869|W
Jennifer Derevjanik|1982|Q3807877|W
Katarina Lazić|1980|Q3813287|W
Katrina Colleton|1971|Q3813990|W
LaTonya Johnson|1975|Q3820611|W
Lady Grooms|1970|Q3825465|W
Lynn Pride|1978|Q3841023|W
Mactabene Amachree|1978|Q3842205|W
Michelle Edwards|1966|Q3856872|W
Nadine Malcolm|1975|Q3869849|W
Niele Ivey|1977|Q3876638|W
Petra Újhelyi|1980|Q3901030|W
Tausha Mills|1976|Q3981570|W
Tricia Bader Binford|1973|Q3998703|W
Vanessa Nygaard|1975|Q4008550|WC|Phoenix Mercury
Ana Dabović|1989|Q4153527|W
A'Quonesia Franklin|1985|Q4646798|W
Alexis Gray-Lawson|1987|Q4721453|W
Kristen Veal|1981|Q5283876|W
Coretta Brown|1980|Q5484734|W
Octavia Blue|1976|Q5827571|W
Kate Paye|1974|Q6009497|W
Tammi Reiss|1970|Q6041411|WE|Utah Jazz
Jacqueline Batteast|1983|Q6120053|W
Katelan Redmon|1988|Q6375915|W
Marcie Alberts|1975|Q6757172|W
Nyree Roberts|1976|Q7071255|W
Tanja Kostic|1972|Q7683363|W
Shaunzinski Gortman|1979|Q16605731|W
Trisha Stafford|1970|Q16617754|W
Natasha Howard|1991|Q16729933|W
Markeisha Gatling|1992|Q17708790|W
LaNeishea Caufield|1980|Q18921515|W
Camille Cooper|1979|Q18921576|W
Naomi Mulitauaopele|1976|Q19577345|W
Brittany Boyd|1993|Q20090330|W
Dearica Hamby|1993|Q20676886|W
Nikki Greene|1990|Q20707705|W
Olga Firsova|1976|Q21056452|W
Tina Nicholson|1973|Q21063787|W
Christy Smith|1975|Q21063975|W
Rehema Stephens|1969|Q21064271|W
Jannon Roland|1975|Q21066018|W
Paige Sauer|1977|Q21066149|W
Jonquel Jones|1994|Q24951394|W
Andrea Hoover|1992|Q28660836|W
Jasmine Lister|1992|Q28709870|W
Stacy Frese|1976|Q28927743|W
Susie Hopson-Shelton|1974|Q28927779|W
Brandi Davis|1983|Q40451025|W
Larecha Jones|1977|Q40451087|W
Michelle Reed|1973|Q40451122|W
Donna Harrington|1966|Q40451171|W
Sonia Chase|1976|Q40451242|W
Rebekah Gardner|1990|Q112045766|W
Angel Jackson|2001|Q119546108|W
Dyaisha Fair|2001|Q119560954|W
Marlies Askamp|1970|Q59619|W
Kristen Mann|1983|Q167665|W
Penny Taylor|1981|Q264440|W
Alison Bales|1985|Q275762|W
Roneeka Hodges|1982|Q275767|W
Lindsey Harding|1984|Q275788|W
Érika de Souza|1982|Q288575|W
DeLisha Milton-Jones|1974|Q291345|W
Angel McCoughtry|1986|Q291851|W
Ann Strother|1983|Q293240|W
Swin Cash|1979|Q433184|W
Ruth Riley|1979|Q459511|W
Iziane Castro Marques|1982|Q459883|W
Armintie Price|1985|Q465708|W
Chioma Nnamaka|1985|Q527189|W
Katie Feenstra-Mattera|1982|Q529387|W
Ivory Latta|1984|Q529434|W
LaToya Thomas|1981|Q529748|W
Stacey Lovelace-Tolbert|1974|Q532338|W
Céline Dumerc|1982|Q621841|W
Jamila Wideman|1975|Q740389|W
Yelena Leuchanka|1983|Q931288|W
Merlakia Jones|1973|Q962743|W
Carolyn Moos|1978|Q1031752|W
Kelly Miller|1978|Q1032247|W
Michelle Snow|1980|Q1911146|W
Samantha Prahalis|1990|Q1965300|W
Laurie Koehn|1982|Q2268567|W
Aneika Henry|1986|Q2269221|W
Elena Baranova|1972|Q2374701|W
Cláudia das Neves|1975|Q2474064|W
Courtney Paris|1987|Q2655623|W
Brigitte Ardossi|1987|Q2925389|W
Brittainey Raven|1988|Q2925770|W
Cathrine Kraayeveld|1981|Q2942175|W
Chasity Melvin|1976|Q2961341|W
Dan Hughes|1955|Q3013100|WC|Seattle Storm
Jasmine Thomas|1989|Q3162877|W
Ketia Swanier|1986|Q3195605|W
Nádia Colhado|1989|Q3346760|W
Tracy Reid|1976|Q3536356|W
Adrienne Johnson|1974|Q3605816|W
Alisa Burras|1975|Q3611831|W
Angelina Wolvert|1978|Q3616834|W
Darxia Morris|1989|Q3702874|W
Jenny Boucek|1973|Q3807904|WCE|Seattle Storm
Jessica Moore|1982|Q3808144|W
Kelly Mazzante|1982|Q3814402|W
Kristen Rasmussen|1978|Q3817027|W
Le'coe Willingham|1981|Q3828279|W
Levys Torres|1978|Q3831372|W
Mery Andrade|1975|Q3855242|W
Pollyanna Johns Kimbrough|1975|Q3907627|W
Sharon Manning|1969|Q3959210|W
Tamara Moore|1980|Q3980565|W
Amanda Thompson|1987|Q4739777|W
Brandi McCain|1979|Q4956693|W
Carla Cortijo|1987|Q5041046|W
Cindy Blodgett|1975|Q5120482|W
Shalee Lehning|1986|Q5262533|W
Marla Brumfield|1978|Q5487897|W
Lindsey Yamasaki|1980|Q6552912|W
Kellie Harper|1977|Q13562652|W
Jameka Jones|1978|Q21064586|W
Lisa Boyer|1957|Q52637467|W
Deanna Nolan|1979|Q124940|W
Wendy Palmer|1974|Q275776|W
Cappie Pondexter|1983|Q444781|W
Kara Lawson|1981|Q459016|W
Valerie Still|1961|Q599497|W
Emmeline Ndongue|1983|Q621502|W
Zuzana Žirková|1980|Q630817|W
Natalie Williams|1970|Q650311|W
Kayte Christensen|1980|Q951908|W
Romana Hamzová|1970|Q1122563|W
Shenise Johnson|1990|Q1659361|W
Sandra van Embricqs|1968|Q2000089|W
Sidney Spencer|1985|Q2001928|W
Carolyn Jones-Young|1969|Q2019517|W
Michelle Brogan|1973|Q2019536|W
Carla McGhee|1968|Q2019556|W
Lisa Harrison|1971|Q2020465|W
Mwadi Mabika|1976|Q2021459|W
Dominique Canty|1977|Q2052843|W
Michaela Pavlíčková|1977|Q2052957|W
Taj McWilliams-Franklin|1970|Q2052992|WCE|Dallas Wings
K. B. Sharp|1981|Q2396810|W
Margo Dydek|1974|Q2468364|W
Adriana Moisés Pinto|1978|Q2559530|W
Miao Lijie|1981|Q2626054|W
Albena Branzova|1971|Q2830854|W
Angie Bjorklund|1989|Q2849583|W
Bernadette Ngoyisa|1982|Q2897378|W
Julie Wojta|1989|Q3189285|W
Jurgita Štreimikytė-Virbickienė|1972|Q3190174|W
Laure Savasta|1974|Q3218797|W
Lucienne Berthieu|1978|Q3265759|W
Natasha Lacy|1985|Q3336466|W
Nneka Ogwumike|1990|Q3342371|W
Sue Wicks|1966|Q3502964|W
Amber Jacobs|1982|Q3613765|W
Barbara Farris|1976|Q3634625|W
Begoña García|1976|Q3637471|W
Beth Morgan|1975|Q3639111|W
Chantel Tremitiere|1969|Q3666244|W
Christi Thomas|1982|Q3675609|W
Deanna Jackson|1979|Q3704275|W
Edwina Brown|1978|Q3720096|W
Jae Kingi-Cross|1976|Q3806091|W
Jung Sun-min|1974|Q3811259|W
Kelly Schumacher|1977|Q3814412|W
Kisha Ford|1975|Q3815643|W
Linda Burgess|1969|Q3832596|W
Michele Van Gorp|1977|Q3856832|W
Nina Bjedov|1971|Q3877048|W
Penny Toler|1966|Q3894881|WCE|Los Angeles Sparks
Shanna Zolman|1983|Q3959158|W
Stacey Dales|1979|Q3967704|W
Tonya Washington|1977|Q3993328|W
Tynesha Lewis|1979|Q4001170|W
Ziomara Morrison|1989|Q4024558|W
Ashley Shields|1985|Q4805588|W
Chastity Reed|1989|Q5087453|W
Jessica Adair|1986|Q5208002|W
Keisha Anderson|1974|Q5345507|W
Sequoia Holmes|1986|Q7452545|W
Tasha Butts|1982|Q7687160|W
Tia Paschal|1969|Q7800017|W
Susan King Borchardt|1981|Q13562612|W
Tayler Hill|1990|Q15624114|W
Stefanie Dolson|1992|Q16440418|W
Cassandra Crumpton|1962|Q16537810|W
Stacey Ford|1969|Q16608373|W
Teana Miller|1980|Q16612470|W
Tracy Henderson|1974|Q16617282|W
Wanisha Smith|1985|Q18637911|W
Davalyn Cunningham|1980|Q18921591|W
Jaynetta Saunders|1979|Q19663408|W
Desiree Francis|1975|Q20979259|W
Trena Trice-Hill|1965|Q20979421|W
Madinah Slaise|1978|Q21066062|W
Monique Coker|1982|Q24577071|W
Katie Cronin|1977|Q28709869|W
Adrienne Shuler|1969|Q40448894|W
LaCharlotte Smith|1974|Q40451090|W
TaKeisha Lewis|1979|Q40451237|W
Stacy Stephens|1982|Q40451240|W
Diamond DeShields|1995|Q51844991|W
Eliška Joklová|2001|Q111983529|W
Taiyanna Jackson|2000|Q119540270|W
Dalayah Daniels|2001|Q119568314|W
Kierstan Bell|2000|Q111869858|W
Sue Bird|1980|Q240672|W
Tamika Catchings|1979|Q255518|W
Lauren Jackson|1981|Q270653|W
Sheryl Swoopes|1971|Q270683|W
Nancy Lieberman|1958|Q271441|WE|Sacramento Kings
Tina Charles|1988|Q289172|W
Doneeka Lewis|1982|Q431004|W
Belinda Snell|1981|Q432797|W
Katie Smith|1974|Q435141|WC|New York Liberty
Teresa Weatherspoon|1965|Q452554|WC|Chicago Sky
Tully Bevilaqua|1972|Q456457|W
Candice Dupree|1984|Q468264|W
Laura Summerton|1983|Q622737|W
Catherine Joens|1981|Q780182|W
Sonja Vasić|1989|Q1158152|W
Vicky Bullett|1967|Q1634406|W
Brooke Smith|1984|Q1984496|W
Nikki McCray|1971|Q2017351|W
Skylar Diggins-Smith|1990|Q2113195|W
Cíntia Tuiú|1975|Q2474034|W
Carla Boyd|1975|Q2474605|W
Jana Veselá|1983|Q2553281|W
Razija Mujanović|1967|Q2642556|W
Abi Olajuwon|1988|Q2821600|W
Andrea Stinson|1967|Q2846422|W
Audrey Sauret|1976|Q2870875|W
Andrea Nagy|1971|Q2913404|W
Briann January|1987|Q2925054|W
Carolyn Swords|1989|Q2940096|W
Charlotte Smith|1973|Q2961020|W
Dawn Evans|1989|Q3019242|W
Dena Head|1970|Q3022283|W
Gordana Grubin|1972|Q3110860|W
Itoro Umoh-Coleman|1977|Q3155984|W
Jolene Anderson|1986|Q3183115|W
Kiesha Brown|1979|Q3196482|W
Lindsay Wisdom-Hylton|1986|Q3241459|W
Mistie Mims|1983|Q3316983|W
Nakia Sanford|1976|Q3335371|W
Nicole Ohlde|1982|Q3341095|W
Brandy Reed|1977|Q3643738|W
Cass Bauer-Bilodeau|1972|Q3661894|W
Catarina Pollini|1966|Q3663307|W
Clarisse Machanguana|1976|Q3679139|W
Crystal Robinson|1974|Q3698917|WE|Washington Mystics
Hajdana Radunović|1978|Q3782464|W
Heather Burge|1971|Q3783985|W
Iciss Tillis|1981|Q3791700|W
Jasmina Perazić|1960|Q3807375|W
Sherill Baker|1982|Q3959404|W
Tasha Humphrey|1985|Q3981265|W
Umeki Webb|1975|Q4003527|W
Amanda Zahui|1993|Q4990872|W
Chandi Jones|1982|Q5071048|W
Charmin Smith|1975|Q5086497|W
Tiffany Wait|1978|Q5278992|W
Dymond Simon|1989|Q5318862|W
Toni Foster|1971|Q5979010|W
Katasha Artis|1973|Q6375269|W
Porsha Phillips|1988|Q7230418|W
Jacki Gemelos|1988|Q13562614|W
Kelsey Bone|1991|Q15207321|W
Chucky Jeffery|1991|Q16025060|W
Courtney Clements|1989|Q16203931|W
Nekeshia Henderson|1973|Q16581827|W
Stephanie Talbot|1994|Q18166102|W
Jill Chapman|1979|Q18921530|W
Cara Consuegra|1979|Q19560280|W
Cierra Burdick|1993|Q20656783|W
Brianna Kiesel|1993|Q20657116|W
Tia Jackson|1972|Q20736440|W
Charisse Sampson|1974|Q21066059|W
Angelina Williams|1983|Q21066673|W
Vicki Baugh|1989|Q21207281|W
Jennifer Howard|1975|Q28810194|W
Amanda Wilson|1977|Q28927716|W
DeTrina White|1980|Q28927723|W
Tamara Bowie|1981|Q28927733|W
Sonja Mallory|1981|Q28927737|W
Rankica Šarenac|1974|Q30230980|W
Candace Futrell|1982|Q40451045|W
Trina Frierson|1979|Q40451047|W
Gwen Slaughter|1980|Q40451056|W
Mila Nikolich|1971|Q40451105|W
Kim Gessig|1970|Q40451140|W
Kamela Gissendanner|1985|Q40451146|W
Erin Alexander|1975|Q40451167|W
E.C. Hill|1971|Q40451170|W
Shantia Owens|1978|Q40451247|W
Monique Ambers|1970|Q43424022|W
Sophie Cunningham|1996|Q65161168|W
Haley Gorecki|1996|Q90932426|W
Haley Jones|2001|Q106424817|W
Ticha Penicheiro|1974|Q460370|W
Shameka Christon|1982|Q526796|W
Clarissa dos Santos|1988|Q582080|W
Allie Quigley|1986|Q655896|W
Chen Nan|1983|Q715431|W
Sasha Goodlett|1990|Q866684|W
Kristi Toliver|1987|Q955601|W
Elena Delle Donne|1989|Q2113902|W
Amanda Lassiter|1979|Q2841044|W
Carla Thomas|1985|Q2939046|W
Courtney Vandersloot|1989|Q3001534|W
Liz Moeggenberg|1984|Q3051262|W
Emma Meesseman|1993|Q3052471|W
Epiphanny Prince|1988|Q3055781|W
Erin Thorn|1981|Q3056633|W
Pokey Chatman|1969|Q3393944|WC|Indiana Fever
Brooke Wyckoff|1980|Q3645355|W
Shay Murphy|1985|Q3959252|W
Tye'sha Fluker|1984|Q4001127|W
Avery Warley|1987|Q4828412|W
Brooke Queenan|1984|Q4974473|W
Erica White|1986|Q5387931|W
Julie McBride|1982|Q6308378|W
Marlies Gipson|1987|Q6771820|W
Sharnee Zoll|1986|Q7489942|W
Sydney Carter|1990|Q7659857|W
Alex Bentley|1990|Q16209771|W
Shoni Schimmel|1992|Q16762769|W
Jordan Hooper|1992|Q17484458|W
Jamierra Faulkner|1992|Q17626636|W
Inga Orekhova|1989|Q17626722|W
Stephanie Raymond|1985|Q18158861|W
Gennifer Brandon|1990|Q18205285|W
Kia Nurse|1996|Q18211238|W
Samantha Logic|1992|Q19851236|W
Gabby Williams|1996|Q19867079|W
Victoria Macaulay|1990|Q20643172|W
Betnijah Laney|1993|Q20657151|W
Cheyenne Parker|1992|Q20709853|W
Adaora Elonu|1990|Q21063801|W
Adut Bulgak|1992|Q26036597|W
Aaryn Ellenberg|1992|Q28927769|W
Alaina Coates|1995|Q29617972|W
Brittney Sykes|1994|Q29841116|W
Anne Armstrong|1991|Q30088082|W
Bria Holmes|1994|Q30902858|W
Alexis Prince|1994|Q43424226|W
Monique Billings|1996|Q56043636|W
Natisha Hiedeman|1997|Q64875538|W
Maite Cazorla|1997|Q64875549|W
Rhyne Howard|2000|Q83681308|W
Naz Hillmon|2000|Q104985490|W
Aari McDonald|1998|Q105834672|W
Laeticia Amihere|2001|Q107493640|W
Angel Reese|2002|Q111698612|W
Isobel Borlase|2004|Q124216554|W
Madina Okot|2004|Q135226037|W
Gergana Branzova|1976|Q42228|W
Danielle McCray|1987|Q128243|W
Teresa Edwards|1964|Q240741|W
Lisa Leslie|1972|Q257980|W
Linda Fröhlich|1979|Q273747|W
Tamika Whitmore|1977|Q275305|W
Tan White|1982|Q275326|W
Janel McCarville|1982|Q275738|W
Candice Wiggins|1987|Q275795|W
Helen Luz|1972|Q282565|W
Latasha Byears|1973|Q367332|W
Jayne Appel|1988|Q368543|W
Anna Cruz|1986|Q425613|W
Janell Burse|1979|Q432836|W
Cheryl Ford|1981|Q455835|W
Florina Pașcalău|1982|Q532484|W
Émilie Gomis|1983|Q621843|W
Ashley Walker|1987|Q726072|W
Olympia Scott|1976|Q742261|W
Marta Fernández|1981|Q945979|W
Nuria Martínez|1984|Q1150367|W
Annie La Fleur|1969|Q2053066|W
Tammy Jackson|1962|Q2472606|W
Sandrine Gruda|1987|Q2502348|W
Danielle Adams|1989|Q3014953|W
Ebony Hoffman|1982|Q3046866|W
Gergana Slavčeva|1979|Q3104041|W
Grace Daley|1978|Q3112995|W
Lenae Williams|1979|Q3229426|W
Shekinna Stricklen|1990|Q3481775|W
Tangela Smith|1977|Q3515100|W
Adrian Williams-Strong|1977|Q3605643|W
Ayana Walker|1979|Q3631354|W
Daliborka Vilipić|1975|Q3701056|W
Danielle McCulley|1975|Q3702127|W
DeMya Walker|1977|Q3703890|W
Jamie Carey|1981|Q3806792|W
Pauline Jordan|1968|Q3898208|W
Shalonda Enis|1974|Q3959065|W
Sophia Witherspoon|1969|Q3964944|W
Stacey Thomas|1978|Q3967707|W
Tamika Williams|1980|Q3980621|W
Vanessa Hayden|1982|Q4008547|W
Ambrosia Anderson|1984|Q4741883|W
Andrea Gardner|1979|Q4755090|W
Rhonda Blades|1972|Q5396868|W
Jamie Redd|1977|Q6041514|W
Jessica Brungo|1982|Q6187110|W
Tajama Abraham|1975|Q7676769|W
Lindsey Moore|1991|Q11840068|W
Nadirah McKenith|1991|Q16148472|W
Keisha Hampton|1990|Q16333107|W
La'Shawn Brown|1972|Q16570126|W
Ryneldi Becenti|1971|Q18808524|W
Jennifer O'Neill|1990|Q20643182|W
Nadine Domond|1975|Q20807395|W
Nicole Levandusky|1979|Q21066287|W
Shereka Wright|1981|Q27553648|W
Tawona Alhaleem|1974|Q28810188|W
Shanece McKinney|1992|Q28810190|W
Rachel Hollivay|1993|Q28810196|W
Giuliana Mendiola|1982|Q28927727|W
Brittany Wilkins|1983|Q28927758|W
Evelyn Akhator|1995|Q29840925|W
Nicole Levesque|1972|Q31569561|W
Angela Jackson|1976|Q40448895|W
Eugenia Rycraw|1968|Q40451070|W
Renee Robinson|1978|Q40451100|W
Margo Graham|1970|Q40451127|W
Yvette Angel|1963|Q40451208|W
Yolanda Paige|1983|Q40451211|W
Kalani Brown|1997|Q61764911|W
Megan Huff|1996|Q98079282|W
Raina Perez|1998|Q111982243|W
Lou Lopez Sénéchal|1998|Q116462032|W
McKenzie Forbes|2000|Q119537164|W
Amaya Battle|2003|Q119539122|W
Madi Williams|1999|Q119541574|W
Marquesha Davis|2001|Q119545713|W
Nikki Moody|1993|Q119546002|W
Ashten Prechtel|2001|Q119569459|W
Noémie Brochant|1999|Q123669747|W
Becky Hammon|1977|Q240690|WC|Las Vegas Aces
Jessica Davenport|1985|Q275774|W
Essence Carson|1986|Q276326|W
Nikki Blue|1984|Q301356|WC|Phoenix Mercury
Rebecca Lobo|1973|Q459371|W
Shay Doron|1985|Q461764|W
Loree Moore|1983|Q527262|W
Tiffany Jackson|1985|Q529274|W
Lisa Willis|1984|Q529352|W
Edwige Lawson-Wade|1979|Q621757|W
Martina Weber|1982|Q1905533|W
Vickie Johnson|1972|Q2016227|WC|Dallas Wings
Venus Lacy|1967|Q2019651|W
Kelley Cain|1989|Q2036262|W
Kalana Greene|1987|Q2053552|W
Alex Montgomery|1988|Q2834247|W
Charde Houston|1986|Q2957695|W
Erlana Larkins|1986|Q3056687|W
Felicia Chester|1988|Q3068091|W
Kia Vaughn|1987|Q3196297|W
Sydney Colson|1989|Q3506812|W
Ta'Shia Phillips|1989|Q3512654|W
Tari Phillips|1970|Q3515693|W
Alicia Thompson|1976|Q3611734|W
Bethany Donaphin|1980|Q3639115|W
Christelle N'Garsanet|1983|Q3675602|W
Coquese Washington|1971|Q3693250|W
Elisabeth Cebrián|1971|Q3723178|W
Kym Hampton|1962|Q3817672|W
Marina Ferragut|1972|Q3848035|W
Megan Duffy|1984|Q3853932|W
Olha Fyrsova|1977|Q3881436|W
Sviatlana Volnaya|1979|Q3978504|W
Jennifer Smith|1982|Q14322421|W
Toni Young|1991|Q16025314|W
Li Yueru|1999|Q34635844|W
Marina Mabrey|1996|Q63967101|W
Ruthy Hebard|1998|Q83719342|W
Stephanie Watts|1997|Q106860659|W
Hailey Van Lith|2001|Q108189269|W
Sparkle Taylor|1995|Q111902432|W
Kamilla Cardoso|2001|Q115760765|W
Sammie Puisis|2000|Q119570759|W
Diana Taurasi|1982|Q240726|W
Alexis Hornbuckle|1985|Q434152|W
Jennifer Gillom|1964|Q461694|WC|Los Angeles Sparks
Erin Phillips|1985|Q635785|W
Evanthia Maltsi|1978|Q775971|W
Andrea Kuklová|1971|Q1112239|W
Chay Shegog|1990|Q2036273|W
Chante Black|1985|Q2956336|W
Danielle Page|1986|Q3015019|W
Kayla Pedersen|1989|Q3194403|W
Kelsey Griffin|1987|Q3194939|W
Mamignan Touré|1994|Q3285000|W
Bahar Öztürk|1984|Q3634696|W
Jessie Hicks|1971|Q3808157|W
Kerri Gardin|1984|Q3814757|W
Curt Miller|1968|Q5195414|WC|Connecticut Sun
Kamesha Hairston|1985|Q6357029|W
Kelly Faris|1991|Q6386023|W
Kristi Cirone|1987|Q6437846|W
Chiney Ogwumike|1992|Q13562617|W
Alyssa Thomas|1992|Q16762819|W
Chelsea Gray|1992|Q17708794|W
Briana Gilbreath|1990|Q18223516|W
Elizabeth Williams|1993|Q20710856|W
Rachel Banham|1993|Q23884014|W
Lexie Brown|1994|Q28743053|W
Brionna Jones|1995|Q29847260|W
Kariata Diaby|1995|Q41711164|W
Feyonda Fitzgerald|1995|Q43424062|W
Tahnee Robinson|1988|Q61161057|W
Veronica Burton|2000|Q111585576|W
Nia Clouden|2000|Q111585588|W
Jordan Lewis|1998|Q111585594|W
Jacy Sheldon|2000|Q114943755|W
Helena Pueyo|2001|Q119543528|W
Pascal Angillis|1972|Q132197068|W
Zheng Haixia|1967|Q197616|W
Marion Jones|1975|Q209396|W
Candace Parker|1986|Q242278|W
Dawn Staley|1970|Q267636|W
Shyra Ely|1983|Q275782|W
Helen Darling|1978|Q389506|W
Sophia Young|1983|Q451740|W
Anna DeForge|1976|Q451759|W
Amaya Valdemoro|1976|Q455970|W
Allison Feaster|1976|Q747185|W
Kristen O’Neill|1983|Q1294696|W
Irina Osipova|1981|Q2118422|W
Ewelina Kobryn|1982|Q2160511|W
Odyssey Sims|1992|Q2268963|W
Rebekkah Brunson|1981|Q2419936|W
Amber Harris|1988|Q2842012|W
Brittney Griner|1990|Q2925780|W
Francesca Zara|1976|Q3080887|W
Gabriela Mărginean|1987|Q3094046|W
Jeanette Pohlen|1989|Q3175889|W
Miranda Ayim|1988|Q3315888|W
Korie Hlede|1975|Q3446303|W
Sabrina Palie|1981|Q3460751|W
Shannon Bobbitt|1985|Q3481432|W
Shavonte Zellous|1986|Q3481597|W
Ukari Figgs|1977|Q3547869|W
Astou Ndiaye-Diatta|1973|Q3627597|W
Kristin Folkl|1975|Q3817046|W
Krystyna Szymańska-Lara|1969|Q3817206|W
Laura Macchi|1979|Q3827802|W
Megan Compain|1975|Q3853931|W
Marlelynn Lange-Harris|1969|Q3855178|W
Stephanie White|1977|Q3973153|WC|Connecticut Sun
Susanna Bonfiglio|1974|Q3978247|W
La'Tangela Atkinson|1984|Q4936911|W
Britany Miller|1987|Q4969323|W
Christina Wirth|1987|Q5110888|W
Heidi Burge|1971|Q5482108|W
Georgia Schweitzer|1979|Q6019502|W
Jené Morris|1987|Q6180034|W
Megan Frazee|1987|Q6808655|W
Niesa Johnson|1973|Q7031834|W
Shanele Stires|1972|Q7488338|W
Angie Potthoff|1974|Q16526846|W
Beverly Williams|1965|Q16532342|W
Chelsea Poppens|1991|Q16538859|W
Debra Williams|1972|Q16549002|W
Judy Mosley|1968|Q16568076|W
Sonja Tate|1971|Q16607635|W
Travesa Gant|1971|Q16617595|W
Davellyn Whyte|1991|Q17612230|W
Tierra Ruffin-Pratt|1991|Q18120989|W
Leticia Romero|1995|Q18211334|W
LaQuanda Barksdale|1979|Q18222716|W
Jewell Loyd|1993|Q19819883|W
Natasha Cloud|1992|Q20109554|W
Keitha Dickerson|1978|Q21005623|W
Tara Williams|1974|Q21063963|W
Shae Kelley|1991|Q21621669|W
Tiffany Mitchell|1994|Q24005657|W
Charel Allen|1986|Q28660858|W
Texlin Quinney|1974|Q28927755|W
Willnett Crockett|1984|Q28927776|W
Adrianne Ross|1984|Q40448866|W
Heather Owen|1976|Q40451157|W
Claire Coggins|1985|Q40451175|W
Chelsea Hopkins|1990|Q40451181|W
Wendi Willits|1978|Q40451214|W
Arike Ogunbowale|1997|Q51858305|W
Anastasiia Kosu|2005|Q67603313|W
Amy Okonkwo|1996|Q107567861|W
Aisha Sheppard|1998|Q111585573|W
Aaronette Vonleh|2003|Q119540277|W
Jessica Timmons|2003|Q119546558|W
Ka-Deidre Simmons|1992|Q119551926|W
Ajša Sivka|2005|Q129350428|W
Abby Bishop|1988|Q306872|W
Devereaux Peters|1989|Q323746|W
Marissa Coleman|1987|Q431920|W
Tina Thompson|1975|Q434518|W
Lindsay Whalen|1982|Q438416|W
Yolanda Griffith|1970|Q445748|W
Anna Montañana|1980|Q524509|W
Asjha Jones|1980|Q609837|W
Marlous Nieuwveen|1980|Q2017143|W
Clarissa Davis|1967|Q2017373|W
Daedra Charles|1968|Q2019565|W
Sandy Brondello|1968|Q2019603|WC|New York Liberty
Jennifer Azzi|1968|Q2472629|W
Pamela McGee|1962|Q2475483|W
Fran Harris|1965|Q3080451|W
Glory Johnson|1990|Q3109154|W
Isabelle Fijalkowski|1972|Q3154926|W
Kim Perrot|1967|Q3196787|W
Natalie Novosel|1989|Q3336408|W
Nicky Anosike|1986|Q3339843|W
Valériane Ayayi|1994|Q3554207|W
Bridget Pettis|1971|Q3644588|W
Chantelle Anderson|1981|Q3666245|W
La'Keshia Frett|1975|Q3820585|W
Marta Xargay|1990|Q3849968|W
Mikiko Hagiwara|1970|Q3857510|W
Semeka Randall-Lay|1979|Q3954994|W
Tiffani Johnson|1975|Q3991225|W
Tora Suber|1974|Q3993586|W
Alison Lacey|1987|Q4727116|W
Amber Hall|1977|Q4741246|W
Angie Braziel|1976|Q4763188|W
Val Whiting|1972|Q5278969|W
Markita Aldridge|1973|Q5351597|W
Gwen Jackson|1980|Q5623432|W
Maylana Martin|1978|Q5981877|W
Tamara Stocks|1979|Q7680836|W
Melisa Can|1984|Q8987860|W
Sugar Rodgers|1989|Q13562619|W
A'dia Mathies|1991|Q16226406|W
Felicia Ragland|1980|Q16658108|W
Joslyn Tinkle|1990|Q16738980|W
Danielle Crockrom|1981|Q17180721|W
Jasmine Hassell|1991|Q17496938|W
Brittany Hrynko|1993|Q20707230|W
Deborah Carter|1972|Q20807127|W
Andrea Garner|1979|Q21057319|W
Tiffany Woosley|1973|Q21064408|W
Karen Booker|1965|Q27553633|W
Cornelia Gayden|1971|Q27835154|W
Cori Chambers|1985|Q28660870|W
Maren Walseth|1978|Q28810192|W
Reshea Bristol|1978|Q28927741|W
Jamie Cassidy|1978|Q28927750|W
Alexis Jones|1994|Q29439719|W
Anita Maxwell|1974|Q40450966|W
Greta Koss|1974|Q40451068|W
Lesley Brown|1977|Q40451084|W
Milena Flores|1977|Q40451107|W
Milica Vukadinovic|1968|Q40451112|W
Margo Clark|1971|Q40451129|W
Leslie Johnson|1975|Q40451132|W
Keri Chaconas|1974|Q40451144|W
Joy Holmes|1969|Q40451147|W
Jasmine James|1991|Q40451151|W
Robin Threatt|1970|Q43424269|W
Christyn Williams|2000|Q51754609|W
Chelsea Dungee|1997|Q106512897|W
Caitlin Clark|2002|Q106298476|W
Victaria Saxton|1999|Q118779929|W
Okako Adika|1996|Q118251866|W
Renee Montgomery|1986|Q299943|W
Anete Jēkabsone-Žogota|1983|Q434178|W
LaToya Bond|1984|Q1798578|W
Tonya Edwards|1968|Q3531943|W
Summer Erb|1977|Q3976925|W
Felicity Willis|1978|Q5441811|W
Tiffany Travis|1978|Q7801258|W
Kiah Stokes|1993|Q18158499|W
Satou Sabally|1998|Q19308493|W
Rhonda Mapp|1969|Q19666076|W
Erica Wheeler|1991|Q21030815|W
Nayo Raincock-Ekunwe|1991|Q23702839|W
Ameryst Alston|1994|Q28660824|W
Lindsay Allen|1995|Q38459860|W
Sabrina Ionescu|1997|Q50425487|W
Mercedes Russell|1995|Q51876726|W
Jazmine Jones|1996|Q91028819|W
Michaela Onyenwere|1999|Q91247687|W
Kylee Shook|1998|Q92750902|W
Leaonna Odom|1998|Q92898111|W
Morgan Green|1996|Q117248156|W
Maya Moore|1989|Q609527|W
Endéné Miyem|1988|Q616572|W
Rachel Jarry|1991|Q622733|W
Kathrin Ress|1985|Q1149588|W
Andrea Lloyd|1965|Q2053081|W
Damiris Dantas|1992|Q2065779|W
Cheryl Reeve|1966|Q2962821|WC|Minnesota Lynx
Hamchétou Maïga|1978|Q3126374|W
LaToya Sanders|1986|Q3206275|W
Vanessa Gidden|1985|Q4008544|W
Rashanda McCants|1986|Q6004173|W
Navonda Moore|1984|Q6982548|W
Shelley Patterson|2000|Q7493811|W
Jenny Mowe|1978|Q18749106|W
Nevriye Yılmaz|1980|Q1151997|W
Lynetta Kizer|1990|Q1708640|W
Laura Harper|1986|Q2067023|W
Anastasia Kostaki|1978|Q2282966|W
Allison Hightower|1988|Q2838336|W
Ashley Houts|1987|Q2866546|W
Danielle Robinson|1989|Q3015040|W
Edna Campbell|1968|Q3048175|W
Ify Ibekwe|1989|Q3148111|W
Jelena Milovanović|1989|Q3176873|W
Dana Wynne|1975|Q3701415|W
Danielle Viglione|1975|Q3702134|W
Murriel Page|1975|Q3867446|W
Nicky McCrimmon|1972|Q3876066|W
Bria Hartley|1992|Q4962893|W
Chanel Mokango|1988|Q5071536|W
Corissa Yasen|1973|Q5170722|W
Monica Lamb-Powell|1964|Q6899982|W
Whitney Boddie|1987|Q7996676|W
Taylor Lilley|1988|Q13407959|W
Angela Aycock|1973|Q16526601|W
Pat Luckey|1975|Q16587525|W
Tianna Hawkins|1991|Q16680106|W
Rebecca Allen|1992|Q17418367|W
Meighan Simmons|1992|Q18157975|W
Jocelyn Penn|1979|Q19578208|W
Kim Mestdagh|1990|Q19587753|W
Crystal Bradford|1993|Q20676082|W
Alex Harden|1993|Q21621434|W
Cierra Bravard|1989|Q24940698|W
Shaquala Williams|1980|Q27553645|W
Allisha Gray|1995|Q29617945|W
Nia Coffey|1995|Q29840948|W
Shatori Walker-Kimbrough|1995|Q29841112|W
Sydney Wiese|1995|Q29850769|W
Yvonne Anderson|1990|Q30537650|W
Molly Tuter|1975|Q40451118|W
Heather Butler|1991|Q40451158|W
Chrissy Givens|1985|Q40451177|W
Robyn Parks|1992|Q48846023|W
Marie Gülich|1994|Q51843986|W
Bridget Carleton|1997|Q59828766|W
Park Ji-hyun|2000|Q60191585|W
Sevgi Uzun|1997|Q61725605|W
Kennedy Burke|1997|Q63154659|W
Pauline Astier|2002|Q105709929|W
Ashley Owusu|2001|Q106901309|W
Stephanie Jones|1998|Q107012615|W
Olivia Nelson-Ododa|2000|Q108203260|W
Jovana Nogić|1997|Q109587550|W
Rori Harmon|2003|Q111253638|W
Mya Hollingshed|1999|Q111585582|W
Michelle Campbell|1974|Q111907493|W
Dominique Malonga|2005|Q113149945|W
Sonia Citron|2003|Q115869992|W
Alisia Jenkins|1994|Q117188182|W
Georgia Amoore|2001|Q117289169|W
Kate Martin|2000|Q117428822|W
Rayah Marshall|2003|Q119541854|W
Harmoni Turner|2001|Q119547234|W
Aaliyah Nye|2002|Q119548912|W
Alexa Held|1999|Q119554010|W
Serah Williams|2004|Q119560001|W
Taylor Thierry|2003|Q119560793|W
Liatu King|2002|Q119562639|W
Adja Kane|2005|Q133880204|W
Seehia Ridard|2002|Q134029224|W
Eszter Rátkai|2006|Q135339008|W
Jenna O'Hea|1987|Q622730|W
Katy Steding|1967|Q2017038|WE|Atlanta Dream
Breanna Stewart|1994|Q2654539|W
Angel Robinson|1987|Q2849402|W
Krystal Thomas|1989|Q3200031|W
Molly Goodenbour|1972|Q3319620|W
Kate Starbird|1975|Q3813333|W
Alysha Clark|1987|Q4738724|W
Stacy Clinesmith|1978|Q5979199|W
Rhonda Banchero|1973|Q16596116|W
Temeka Johnson|1982|Q275307|W
Kelly Santos|1979|Q443856|W
Kendra Wecker|1982|Q527595|W
Kara Wolters|1975|Q585199|W
Leila Sobral|1974|Q748547|W
Cindy Brown|1965|Q980432|W
Sui Feifei|1979|Q2053461|W
Elen Shakirova|1970|Q2470933|W
Agnieszka Bibrzycka|1982|Q2737819|W
Leigh Aziz|1979|Q3229158|W
Leilani Mitchell|1985|Q3229189|W
Marianna Tolo|1989|Q3291280|W
Jessica Bibby|1979|Q3808133|W
Megan Mahoney|1983|Q3853935|W
Sylvia Crawley|1972|Q3979084|W
Tamicha Jackson|1978|Q3980619|W
Yvonne Nicole Turner|1987|Q4468155|W
Amy Sanders|1983|Q4749370|W
Dee Davis|1984|Q5249893|W
Tai Dillard|1981|Q5979104|W
Joy Cheek|1988|Q6297063|W
Morenike Atunrase|1986|Q6911378|W
Tanae Davis-Cain|1987|Q7682203|W
Tess Madgen|1990|Q7705571|W
Tyresa Smith|1985|Q7861502|W
Ramu Tokashiki|1991|Q11561907|W
Mandisa Stevenson|1982|Q13562620|W
Farhiya Abdi|1992|Q15063562|W
Alex Wilson|1994|Q16228343|W
Cecilia Zandalasini|1996|Q16658170|W
Jordan Adams|1981|Q17298399|W
Theresa Plaisance|1992|Q20709920|W
Angela Hamblin|1976|Q21064389|W
Erin Grant|1984|Q27553640|W
Alanna Smith|1996|Q27922414|W
Pietra Gay|1974|Q28927731|W
Cisti Greenwalt|1983|Q28927777|W
Chandra Johnson|1981|Q40451049|W
Edniesha Curry|1979|Q40451169|W
Waltiea Rolle|1990|Q40451217|W
Tera Bjorklund|1982|Q40451234|W
Jennie Simms|1994|Q43424254|W
Victoria Vivians|1994|Q51253276|W
Paige Bueckers|2001|Q67202319|W
Emily Engstler|2000|Q110587267|W
Abby Meyers|1999|Q117532052|W
Leigha Brown|2000|Q117536779|W
Sania Feagin|2003|Q119537361|W
Bailey Maupin|2003|Q119544367|W
Liz Dixon|2000|Q119547411|W
Reigan Richardson|2003|Q119547520|W
Jessika Carter|1999|Q119550776|W
Lauren Okafor|1992|Q119555568|W
Raegan Beers|2003|Q119561417|W
Alissa Pili|2001|Q116812541|W
Brian Agler|1958|Q911754|WCE|Los Angeles Sparks
April Sykes|1990|Q2113620|W
Jennifer Hamson|1992|Q16729605|W
Yang Liwei|1995|Q18208453|W
Kelsey Plum|1994|Q20657581|W
Whitney Knight|1993|Q40451213|W
Julie Rousseau|1965|Q47091323|WC|Los Angeles Sparks
Karlie Samuelson|1995|Q53869138|W
Leonie Fiebich|2000|Q57693334|W
Lauren Cox|1998|Q83688427|W
Rhonda Windham|1964|Q95683209|W
Jasmine Walker|1998|Q106708040|W
Cameron Brink|2001|Q108175240|W
Rae Burrell|2000|Q111585585|W
Rickea Jackson|2001|Q115104686|W
Michele Timms|1965|Q2019543|WE|Phoenix Mercury
Yuko Oga|1982|Q2021449|W
Olayinka Sanni|1986|Q3350167|W
Tiffany Bias|1992|Q17708732|W
Brianna Turner|1996|Q50777712|W
Megan DiLeo|1996|Q62088343|W
Arica Carter|1996|Q66462176|W
Te'a Cooper|1997|Q92979981|W
Marta Suárez|2002|Q119552078|W
Marcedes Walker|1986|Q3845437|W
Jenni Dant|1982|Q6177891|W
Tombi Bell|1979|Q16209377|W
Tricia Liston|1992|Q16731551|W
Shao Ting|1989|Q18207622|W
Jillian Alleyne|1994|Q22078042|W
Napheesa Collier|1996|Q23882821|W
Jessica Shepard|1996|Q63314355|W
Mikiah Herbert Harrigan|1998|Q91040775|W
Erica Ogwumike|1997|Q91948782|W
Kayla Jones|1999|Q111585593|W
Olivia Miles|2003|Q113641976|W
Jenny Whittle|1973|Q2474080|W
Aya Traoré|1983|Q2874840|W
Tatum Brown|1978|Q9355875|W
Rui Machida|1993|Q11578328|W
Ally Malott|1992|Q20657249|W
Wes Unseld Jr.|1975|Q33133736|WC|Washington Wizards
Krystal Vaughn|1986|Q40451137|W
Kayla Thornton|1992|Q43422347|W
Myisha Hines-Allen|1996|Q56224090|W
Kiara Leslie|1995|Q64581222|W
Jaylyn Agnew|1997|Q93927158|W
Aaliyah Edwards|2002|Q107493673|W
Kiki Iriafen|2003|Q119548084|W
Lin Dunn|1947|Q510036|WC|Seattle Storm
Ashley Earley|1983|Q4805418|W
Kaleena Mosqueda-Lewis|1993|Q6351914|W
Maggie Lucas|1991|Q17461971|W
Bernadett Határ|1994|Q21208341|W
Blake Dietrick|1993|Q24276396|W
Alexis Peterson|1995|Q43424212|W
Jordin Canada|1995|Q55081382|W
Teaira McCowan|1996|Q61713329|W
Stephanie Mavunga|1995|Q63959156|W
Paris Kea|1996|Q64746536|W
Aliyah Boston|2001|Q88598610|W
Joyner Holmes|1998|Q93140363|W
Kimberly Beck|1985|Q1741626|W
Jelena Dubljević|1987|Q3176864|W
Julie Vanloo|1993|Q3189280|W
Kitija Laksa|1996|Q13460940|W
Moriah Jefferson|1994|Q16236230|W
Hind Ben Abdelkader|1995|Q16382755|W
Nirra Fields|1993|Q18206776|W
Sami Whitcomb|1988|Q20744786|W
Laura Juškaitė|1997|Q21063950|W
A'ja Wilson|1996|Q21623331|W
Katie Lou Samuelson|1997|Q24060555|W
Erica McCall|1995|Q29446162|W
Iliana Rupert|2001|Q36296866|W
Azurá Stevens|1996|Q54165535|W
Han Xu|1999|Q59828188|W
Brooke McCarty-Williams|1995|Q66314375|W
Justė Jocytė|2005|Q74320801|W
Beatrice Mompremier|1996|Q83664313|W
Destiny Slocum|1997|Q85247219|W
Sug Sutton|1998|Q98519411|W
Shakira Austin|2000|Q102043028|W
Morgan Bertsch|1997|Q102212623|W
Matilde Villa|2004|Q103831237|W
Dana Evans|1998|Q106515412|W
Kamila Borkowska|2002|Q106587773|W
Arella Guirantes|1997|Q106866476|W
Teana Muldrow|1995|Q107213686|W
Oderah Chidom|1995|Q107552893|W
Costanza Verona|1999|Q107594966|W
Yarden Garzon|2003|Q109767826|W
Jade Melbourne|2002|Q110183553|W
Janelle Salaün|2001|Q110255140|W
Kianna Smith|1999|Q110292138|W
Awa Fam|2006|Q110768864|W
Sika Koné|2002|Q110905460|W
Aneesah Morrow|2003|Q111459120|W
Hannah Sjerven|1998|Q111741115|W
Amy Atwell|1998|Q111889716|W
Katie Benzan|1998|Q111982248|W
Maya Caldwell|1998|Q112110342|W
Deja Kelly|2001|Q112277890|W
Khayla Pointer|1998|Q112584123|W
Meshya Williams-Holliday|1997|Q114653704|W
Frieda Bühner|2004|Q116894480|W
Raigyne Louis|1994|Q117213346|W
Dorka Juhász|1999|Q118591697|W
Leïla Lacan|2004|Q118816422|W
Caitlin Bickle|2000|Q119538228|W
Laila Phelia|2002|Q119538636|W
Brianna Fraser|1997|Q119539485|W
Jaelyn Brown|1998|Q119541563|W
Ugonne Onyiah|2002|Q119545957|W
Saniya Rivers|2003|Q119546390|W
Makayla Timpson|2002|Q119547423|W
Megan McConnell|2001|Q119547480|W
Yvonne Ejim|2002|Q119548135|W
Chance Gray|2004|Q119548466|W
Esmery Martinez|2000|Q119549014|W
Saylor Poffenbarger|2003|Q119549607|W
Grace VanSlooten|2004|Q119550404|W
TI'lan Boler||Q119550595|W
Aicha Coulibaly|2001|Q119551738|W
Charlise Dunn|2003|Q119553624|W
Maria Gakdeng|2003|Q119558281|W
Zaay Green|2000|Q119558350|W
Jordan Hobbs|2003|Q119558792|W
Aziaha James|2002|Q119561345|W
Janiah Barker|2003|Q119565670|W
Emani Jefferson|2002|Q119567000|W
Kayana Traylor|1999|Q119568216|W
Ny'Ceara Pryor|2004|Q119570826|W
Annika Soltau|2005|Q120187138|W
Shaneice Swain|2003|Q126187974|W
Ran Kejia|2006|Q135359202|W
Manuela Puoch|2006|Q136381576|W
Megan Nestor|2002|Q137897317|W
Fred Williams|1957|Q5496564|WC|Atlanta Dream
Natalie Nakase|1980|Q11323824|WC|Los Angeles Clippers
Aerial Powers|1994|Q26738909|W
Breanna Lewis|1994|Q43424180|W
Awak Kuier|2001|Q60035092|W
Jackie Young|1997|Q63101251|W
Crystal Dangerfield|1998|Q83739317|W
Mai Yamamoto|1999|Q84546398|W
Azzi Fudd|2002|Q87469439|W
Maddy Siegrist|2000|Q111491054|W
Teonni Key|2003|Q119542140|W
Evgeniya Belyakova|1986|Q377124|W
Riquna Williams|1990|Q3433073|W
Morgan Tuck|1994|Q6911897|W
Layshia Clarendon|1991|Q13562635|W
Yolanda Moore|1974|Q16623688|W
Astou Ndour|1994|Q16889197|W
Angel Goodrich|1990|Q18223558|W
Ruth Hamblin|1994|Q23883504|W
Haley Peters|1992|Q24951463|W
Maimouna Diarra|1991|Q26483240|W
Kahleah Copper|1994|Q28660885|W
Bashaara Graves|1994|Q28927742|W
Saniya Chong|1994|Q29990372|W
Kyara Linskens|1996|Q30331377|W
Leah Rush|1984|Q40451082|W
Kym Hope|1977|Q40451092|W
Gillian Goring|1983|Q40451161|W
Ornella Bankolé|1997|Q41673320|W
Julie Allemand|1996|Q42894095|W
Sophie Brunner|1995|Q43424036|W
Lanay Montgomery|1993|Q43424196|W
Kadiatou Sissoko|1999|Q44741996|W
Jamie Nared|1995|Q51874820|W
Ariel Atkins|1996|Q56254723|W
Anna Makurat|2000|Q65167064|W
Alexandra Fowler|2001|Q66049369|W
Brittany Brewer|1997|Q90933650|W
Bella Alarie|1998|Q90934327|W
DiDi Richards|1999|Q91212834|W
Stella Johnson|1998|Q98079131|W
Angela Dugalić|2001|Q107387819|W
Zia Cooke|2001|Q108162788|W
Brea Beal|2000|Q111524064|W
Sam Thomas|1999|Q112045775|W
Courtney Range|1995|Q118193138|W
Nadia Fingall|1998|Q118591566|W
Carla Leite|2004|Q118809525|W
Sha Carter|2000|Q119540821|W
Maddy Westbeld|2002|Q119541808|W
Gianna Kneepkens|2003|Q119542017|W
Lexi Rydalch|1993|Q119543094|W
Carolyn Davis|1991|Q119544167|W
Kiki Jefferson|2001|Q119552615|W
Kaitlyn Davis|2001|Q119554324|W
Madison Conner|2003|Q119556131|W
Abbey Hsu|2001|Q119558017|W
Latasha Lattimore|2003|Q119560004|W
JJ Quinerly|2002|Q119560878|W
Bree Hall|2003|Q119562099|W
Sydney Taylor|2001|Q119565437|W
Ndjakalenga Mwenentanda|2003|Q119565918|W
JoJo Lacey|2001|Q119570193|W
Justine Pissott|2004|Q119570584|W
Shyanne Sellers|2003|Q119570774|W
Nyadiew Puoch|2004|Q125498790|W
Nell Angloma|2006|Q135358760|W
Amelia Hassett|2004|Q137899894|W
Olivia Époupa|1994|Q3350725|W
Temi Fagbenle|1992|Q3517451|W
Zoi Dimitrakou|1987|Q3561322|W
Antonia Delaere|1994|Q17177082|W
Marième Badiane|1994|Q17485836|W
Li Meng|1995|Q18206839|W
Mariya Vadeyeva|1998|Q20201968|W
Linnae Harper|1995|Q20631184|W
Emma Cannon|1989|Q20752038|W
Mariella Fasoula|1997|Q21207975|W
Courtney Williams|1994|Q23884729|W
Imani McGee-Stafford|1994|Q23907449|W
Chloe Bibby|1998|Q24852573|W
Jazmon Gwathmey|1993|Q26405873|W
Kristy Wallace|1996|Q27922490|W
Park Ji-su|1998|Q27953994|W
Anneli Maley|1998|Q28051428|W
Kristine Anigwe|1997|Q28921816|W
Kaela Davis|1995|Q29617933|W
María Conde|1997|Q30348852|W
Tina Krajišnik|1991|Q31271087|W
Maddison Rocci|1998|Q45921245|W
Kelsey Mitchell|1995|Q50282206|W
Khaalia Hillsman|1996|Q56191938|W
Asia Durr|1997|Q61685431|W
Kenisha Bell|1996|Q63339608|W
Lorela Cubaj|1999|Q65127319|W
Kaila Charles|1998|Q83664254|W
Chennedy Carter|1998|Q83664355|W
Murjanatu Musa|2000|Q84569372|W
Kathleen Doyle|1998|Q87010968|W
Luisa Geiselsöder|2000|Q88408657|W
Jocelyn Willoughby|1998|Q91027577|W
Tima Pouye|1999|Q94538407|W
Charlisse Leger-Walker|2001|Q100977795|W
Cate Reese|1999|Q110551618|W
CeCe Hooks|1999|Q110999027|W
Caliya Robinson|1996|Q112259380|W
Kiki Rice|2004|Q112810862|W
Ta'Niya Latson|2003|Q115257446|W
Miela Sowah|2000|Q119100186|W
Sacha Washington|2002|Q119536553|W
Tonie Morgan|2004|Q119541424|W
Jordan Obi|2002|Q119541711|W
Ra Shaya Kyle|2002|Q119542184|W
Sakima Walker|2002|Q119543049|W
Taylor Bigby|2003|Q119544019|W
Ashlon Jackson|2004|Q119546432|W
Kyla Oldacre|2004|Q119549164|W
Lani White|2004|Q119549691|W
Kara Dunn|2003|Q119550661|W
Christeen Iwuala|2003|Q119551431|W
Dara Mabrey|1999|Q119553507|W
Bella Fontleroy|2004|Q119555824|W
Gabriela Jaquez|2003|Q119556661|W
Grace Sullivan|2004|Q119558488|W
Moriah Mack||Q119559826|W
Nyla Harris|2003|Q119560328|W
Darianna Littlepage-Buggs|2003|Q119562472|W
Jalyn Brown|2003|Q119563816|W
Zee Spearman|2004|Q119566243|W
Taina Mair|2003|Q119567314|W
Indya Nivar|2004|Q119567734|W
Sidney Cooks|1998|Q119569370|W
Raven Johnson|2003|Q120484419|W
Iyana Martín Carrión|2006|Q124424082|W
Kokoro Tanaka|2006|Q130612702|W
Emma Čechová|2004|Q134731487|W
Alicia Flórez|2004|Q135347509|W
Saffron Shiels|2006|Q135357510|W
Ines Pitarch-Granel|2006|Q135358848|W
Kyra Lambert|1996|Q135917194|W
Elle Ladine|2004|Q119555768|W
Frida Eldebrink|1988|Q3087638|W
Ivana Dojkić|1997|Q22084558|W
Eziyoda Magbegor|1999|Q25324868|W
Jamie Scott|1994|Q28709871|W
Teja Oblak|1990|Q31271251|W
Brene Moseley|1993|Q40451031|W
Ezinne Kalu|1992|Q40674490|W
Ivana Raca|1999|Q61131936|W
Chloe Jackson|1996|Q63041952|W
Nikolina Milić|1994|Q65182309|W
Shyla Heal|2001|Q66084566|W
Gabrielle Ortiz|1996|Q81210384|W
Stephanie Soares|2000|Q85877427|W
Tyasha Harris|1998|Q90728463|W
Megan Walker|1998|Q90996795|W
Derin Erdoğan|2002|Q97320363|W
Charli Collier|1999|Q105062312|W
Kysre Gondrezick|1997|Q106512805|W
Natasha Mack|1997|Q106512895|W
NaLyssa Smith|2000|Q106623070|W
Kamiah Smalls|1998|Q106623152|W
Rennia Davis|1999|Q106812045|W
Kiana Williams|1999|Q106838172|W
Aaliyah Wilson|1998|Q106844373|W
Chelsey Perry|1999|Q106866493|W
Ashley Joens|2000|Q106869466|W
DiJonai Carrington|1998|Q106873495|W
Aleah Goodman|1998|Q106873526|W
Elissa Cunane|2000|Q106898737|W
Jordan Horston|2001|Q106934982|W
Jaz Shelley|2000|Q109767988|W
Destanni Henderson|1999|Q110248346|W
Diamond Johnson|2002|Q110486187|W
Lexie Hull|1999|Q110510329|W
Nyara Sabally|2000|Q111585258|W
Jasmine Dickey|2000|Q111901998|W
Diamond Miller|2001|Q111908764|W
Evina Westbrook|1998|Q111984667|W
Emese Hof|1996|Q112113356|W
Dulcy Fankam|1999|Q112133692|W
Lash Legend|1997|Q112135178|W
Lauren Betts|2003|Q112843440|W
Elizabeth Kitley|2001|Q113265870|W
Kiara Smith|1998|Q114653669|W
Grace Berger|1999|Q115043824|W
Cyesha Goree|1993|Q115607102|W
Nika Mühl|2001|Q115908231|W
Mackenzie Holmes|2000|Q115958141|W
Taylor Mikesell|1999|Q115974332|W
Cotie McMahon|2004|Q116448249|W
Celeste Taylor|2001|Q116821074|W
Flau'jae Johnson|2003|Q118132650|W
Kiah Gillespie|1997|Q119538637|W
Cassandre Prosper|2005|Q119538644|W
Paige Robinson|2000|Q119539254|W
Kobi Thornton|1998|Q119540064|W
Aubrey Griffin|2001|Q119540453|W
Sarah Ashlee Barker|2001|Q119542558|W
Camryn Taylor|2000|Q119542647|W
Jade Masogayo|2004|Q119542802|W
Maggie Doogan|2004|Q119544412|W
Jordan Harrison|2004|Q119545929|W
Charisma Osborne|2001|Q119548171|W
Brynna Maxwell|2000|Q119550682|W
Lucy Olsen|2003|Q119551566|W
Temira Poindexter|2003|Q119552203|W
Caroline Ducharme|2002|Q119552287|W
Serena Sundell|2002|Q119553097|W
Te-Hina Paopao|2002|Q119555304|W
Kathryn Westbeld|1996|Q119555369|W
Laura Ziegler|2002|Q119555457|W
Kaitlyn Chen|2002|Q119555712|W
Taylor Soule|2000|Q119556621|W
Madison Hayes|2001|Q119557683|W
Jaylyn Sherrod|2001|Q119559247|W
Julia Ayrault|2001|Q119561298|W
DeYona Gaston|2000|Q119562557|W
Kaylynne Truong|2001|Q119563834|W
Ajae Petty|2002|Q119564161|W
Khadijiah Cave|1995|Q119564677|W
Jakia Brown-Turner|2001|Q119567610|W
Imani Wright|1995|Q119713075|W
Monique Akoa Makani|2001|Q124609370|W
Madison Scott|2001|Q125107098|W
Nastja Claessens|2004|Q125504079|W
Dwane Casey|1957|Q660606|C|Dallas Mavericks
Charlie Parker|1948|Q5085347|C|Dallas Mavericks
Dave Love||Q142261524|C|Dallas Mavericks
Tom Thibodeau|1958|Q586579|C|New York Knicks
Joe Mazzulla|1988|Q96100106|C|Boston Celtics
Nick Nurse|1967|Q3339779|C|Toronto Raptors
Rashaun Broadus|1984|Q7294812|C|Toronto Raptors
Darko Rajaković|1979|Q16548646|C|Toronto Raptors
Tom Sterner|1956|Q19518748|C|Toronto Raptors
Tyler Marsh|1987|Q100879811|C|Toronto Raptors
John Kundla|1916|Q557910|C|Los Angeles Lakers
Jim Boylen|1965|Q3178740|C|Chicago Bulls
Dan D'Antoni|1947|Q13673375|C|Los Angeles Lakers
John Calipari|1959|Q629973|C|Philadelphia 76ers
Brett Brown|1961|Q2924590|C|Philadelphia 76ers
Mike Dunlap|1957|Q2759621|C|Charlotte Hornets
Steve Clifford|1961|Q13460814|C|Charlotte Hornets
James Borrego|1975|Q19119569|C|Charlotte Hornets
Joe Prunty|1969|Q3180160|C|Atlanta Hawks
Lloyd Pierce|1976|Q17183534|C|Atlanta Hawks
Tyrone Ellis|1977|Q529767|C|Phoenix Suns
Jay Triano|1958|Q2454488|CE|Phoenix Suns
Frank Vogel|1973|Q2456047|C|Phoenix Suns
Igor Kokoškov|1971|Q2467522|C|Phoenix Suns
Jordan Ott|1985|Q134693412|C|Phoenix Suns
Vance Walberg|1956|Q7914062|C|Sacramento Kings
David Joerger|1974|Q13564942|C|Sacramento Kings
John Welch|1963|Q17184019|C|Sacramento Kings
Jordi Fernández|1982|Q18170767|C|Sacramento Kings
Tony Barone|1946|Q3993191|C|Memphis Grizzlies
Taylor Jenkins|1984|Q64747466|C|Memphis Grizzlies
Flip Saunders|1955|Q1428911|C|Washington Wizards
Brian Keefe|1976|Q4964294|C|Washington Wizards
Chuck Daly|1930|Q176263|C|Orlando Magic
Stan Van Gundy|1959|Q608639|C|Orlando Magic
Jamahl Mosley|1978|Q96574144|C|Orlando Magic
Stephen Silas|1973|Q7610525|C|Houston Rockets
Erik Spoelstra|1970|Q440324|C|Miami Heat
Terry Stotts|1957|Q2348679|C|Portland Trail Blazers
Chad Kammerer|1967|Q8992309|C|Miami Heat
Dan Panaggio|1955|Q59656931|C|Portland Trail Blazers
Bob Hill|1948|Q283758|C|San Antonio Spurs
Jerry Tarkanian|1930|Q336104|C|San Antonio Spurs
Larry Brown|1940|Q380013|C|San Antonio Spurs
Gregg Popovich|1949|Q456730|C|Golden State Warriors
Matthew Nielsen|1978|Q717284|C|San Antonio Spurs
Babe McCarthy|1923|Q797610|C|San Antonio Spurs
Stan Albeck|1931|Q1119624|C|San Antonio Spurs
Cotton Fitzsimmons|1931|Q1136778|C|San Antonio Spurs
Doug Moe|1938|Q2328935|C|San Antonio Spurs
Tom Nissalke|1932|Q2566775|C|San Antonio Spurs
Bill Blakeley|1934|Q3639951|C|San Antonio Spurs
Morris McHone|1943|Q3863185|C|San Antonio Spurs
Rex Hughes|1938|Q3934005|CE|San Antonio Spurs
Chad Forcier|1973|Q5066238|C|San Antonio Spurs
Dave Brown|1933|Q5228421|C|San Antonio Spurs
Max Williams|1938|Q18524254|C|San Antonio Spurs
Bruce Fraser|1964|Q22004418|C|Golden State Warriors
Mitch Johnson|1986|Q100847636|C|San Antonio Spurs
Bob Bass||Q100980157|C|San Antonio Spurs
Anne Donovan|1961|Q270947|C|New York Liberty
Richie Adubato|1937|Q988438|C|New York Liberty
John Whisenant|1945|Q3182727|C|New York Liberty
Kevin Eastman|1955|Q3195694|C|Los Angeles Clippers
Nancy Darsch|1951|Q6962627|C|New York Liberty
Pat Coyle|1960|Q7143328|C|New York Liberty
Walt Hopkins|1985|Q63341470|C|New York Liberty
Marynell Meadors|1943|Q3296306|C|Atlanta Dream
Gary Williams|1945|Q3758560|C|Obinna Ekezie
Karl Smesko|1970|Q16213187|C|Atlanta Dream
Nicki Collen|1975|Q55625189|C|Atlanta Dream
Darius Taylor|1978|Q100933189|C|Atlanta Dream
Mike Petersen|1958|Q109172079|C|Atlanta Dream
Jack Ramsay|1925|Q1677183|C|Indiana Pacers
Jack McKinney|1935|Q2328118|C|Indiana Pacers
Charles Wolf|1926|Q3666622|C|Detroit Pistons
Dick Versace|1940|Q3706973|C|Indiana Pacers
Jim O'Brien|1949|Q3808366|C|Indiana Pacers
Nate Bjorkgren|1975|Q16657847|C|Indiana Pacers
J. B. Bickerstaff|1979|Q18921436|C|Detroit Pistons
Cheryl Miller|1964|Q267765|C|Phoenix Mercury
Paul Westhead|1939|Q1609483|C|Phoenix Mercury
Carrie Graf|1967|Q2940246|C|Phoenix Mercury
Mike Thibault|1950|Q3313566|CE|Connecticut Sun
Carol Ross|1959|Q5044531|C|Los Angeles Sparks
Carolyn Peck|1966|Q5045442|C|Connecticut Sun
Russ Pennell|1960|Q7381208|C|Phoenix Mercury
Ryan Weisenberg|1975|Q7384632|C|Los Angeles Sparks
Linda Sharp|1950|Q16227620|C|Phoenix Mercury
Nate Tibbetts|1977|Q16581348|C|Phoenix Mercury
Rachid Meziane|1980|Q16672004|C|Connecticut Sun
Lynne Roberts|1975|Q16735292|C|Los Angeles Sparks
Karleen Thompson|1968|Q47091319|C|Los Angeles Sparks
Steve Smith||Q140609529|C|Connecticut Sun
David Blatt|1959|Q557587|C|Cleveland Cavaliers
Kenny Atkinson|1967|Q6390964|C|Cleveland Cavaliers
Mike Malone|1971|Q6847779|C|Denver Nuggets
Mike Gerrity|1986|Q100794962|C|Cleveland Cavaliers
David Adelman|1981|Q106647240|C|Denver Nuggets
Tom Maher|1952|Q1049104|C|Washington Mystics
Marianne Stanley|1954|Q3291325|CE|Washington Mystics
Sydney Johnson|1974|Q3979058|C|Washington Mystics
Carolyn Jenkins|1969|Q5045391|C|Minnesota Lynx
Cathy Parson|1961|Q5053481|C|Washington Mystics
Don Zierden|1958|Q5293766|C|Minnesota Lynx
Julie Plank|1961|Q6308466|C|Washington Mystics
Trudi Lacey|1958|Q7847259|C|Washington Mystics
Heidi VanDerveer|1964|Q16886297|C|Minnesota Lynx
Jessie Kenlaw|1953|Q47091315|C|Washington Mystics
Jim Lewis|1946|Q47091330|C|Washington Mystics
Eric Thibault|1987|Q115688597|C|Washington Mystics
Nell Fortner|1959|Q3337903|C|Indiana Fever
Gary Kloppenburg|1953|Q5525374|C|Seattle Storm
Carlos Knox|1974|Q19975682|C|Indiana Fever
Christie Sides|1977|Q115315475|C|Indiana Fever
Latricia Trammell|1968|Q115615288|C|Dallas Wings
Kay James|1947|Q121380038|C|Seattle Storm
Chris Koclanes||Q131546760|C|Dallas Wings
Frank Layden|1932|Q1443642|C|Las Vegas Aces
Shell Dailey||Q47091309|C|Las Vegas Aces
Candi Harvey|1954|Q47091314|C|Las Vegas Aces
Denise Taylor|1962|Q47091322|C|Las Vegas Aces
Chris Finch|1969|Q2964717|C|Minnesota Timberwolves
Fotis Katsikaris|1967|Q331362|C|Utah Jazz
Will Hardy|1988|Q112827349|C|Utah Jazz
Anthony Grant|1966|Q4772615|C|Oklahoma City Thunder
Mike Terpstra|1961|Q17183885|C|Oklahoma City Thunder
Mark Daigneault|1985|Q18223149|C|Oklahoma City Thunder
Jerry Krause|1939|Q1607503|E|Chicago Bulls
Jerry Reinsdorf|1936|Q2662152|E|Chicago Bulls
Jeanie Buss|1961|Q5127792|E|Los Angeles Lakers
Dan Hurley|1973|Q5213719|E|Los Angeles Lakers
Dancing Barry|1950|Q5215455|E|Los Angeles Lakers
Dick Klein|1920|Q5273097|E|Chicago Bulls
Neil Funk|1946|Q6988592|E|Chicago Bulls
Drew Cannon|1990|Q16220869|E|Boston Celtics
Alex Kline||Q126963632|E|New York Knicks
BREK.ONE||Q142202200|E|Boston Celtics
Bryan Colangelo|1965|Q2660201|E|Toronto Raptors
Mark Cuban|1958|Q318503|E|Dallas Mavericks
Miriam Adelson|1945|Q55950925|E|Dallas Mavericks
Cynt Marshall|1959|Q106504592|E|Dallas Mavericks
Patrick Dumont|1974|Q125179471|E|Dallas Mavericks
Josh Harris|1964|Q6289885|E|Philadelphia 76ers
David Blitzer|1969|Q16209431|E|Philadelphia 76ers
Bruce Levenson|1949|Q19879848|E|Atlanta Hawks
Charles Belk||Q142084492|E|Atlanta Hawks
G. Garvin|1966|Q142305551|E|Atlanta Hawks
Peter Guber|1942|Q970867|E|Golden State Warriors
Peter Holt|1948|Q4499483|E|San Antonio Spurs
Joe Lacob|1956|Q6210825|E|Golden State Warriors
David Taylor||Q100453702|E|Golden State Warriors
Fred Kast|1939|Q100868985|E|Golden State Warriors
Lacy Thibodeaux-Fields|1980|Q105809479|E|Golden State Warriors
Matt de Nesnera||Q137101626|E|Golden State Warriors
Rudy D'Amico|1940|Q2907300|E|Orlando Magic
Keith Jones||Q140610152|E|Orlando Magic
Leslie Alexander|1943|Q4060849|E|Houston Rockets
Tilman J. Fertitta|1957|Q7802933|E|Houston Rockets
Bob Breitbard|1919|Q57239180|E|Houston Rockets
Dan Gilbert|1962|Q3290675|E|Cleveland Cavaliers
Koby Altman|1982|Q33527305|E|Cleveland Cavaliers
Antonio Pérez Caínzos|1974|Q56753916|E|Denver Nuggets
Liron Fanan||Q142202602|E|Cleveland Cavaliers
Robert L. Johnson|1946|Q464962|E|Charlotte Hornets
George Shinn|1941|Q4524076|E|Charlotte Hornets
Ryan Frazier|1993|Q100792778|E|Charlotte Hornets
Robert Sarver|1961|Q7349577|E|Phoenix Suns
Paul Allen|1953|Q162005|E|Portland Trail Blazers
Micky Arison|1949|Q920620|E|Miami Heat
Craig Thompson|1956|Q63304194|E|Sacramento Kings
Judy Holland-Burton||Q97168138|E|Washington Wizards
Joseph Sill||Q130546420|E|Washington Wizards
DJ Lady Kate||Q142362786|E|Sacramento Kings
Jim Larrañaga|1949|Q4025946|E|Detroit Pistons
Jon Bailey|1998|Q124328139|E|Milwaukee Bucks
Glen Taylor|1941|Q4453744|E|Minnesota Timberwolves
Herb Simon|1934|Q5735576|E|Indiana Pacers
Chad Buchanan|1972|Q55363765|E|Indiana Pacers
Connor McCaffery|1998|Q100881344|E|Indiana Pacers
Marc Stad||Q141144164|E|Minnesota Timberwolves
Tom Benson|1927|Q7814941|E|New Orleans Pelicans
Dan Maffei|1968|Q1159112|E|Bill Bradley
Sam Presti|1976|Q7408037|E|Oklahoma City Thunder
Kalyssa Alynn|1997|Q67145844|E|Oklahoma City Thunder
Ryan Gallo|1972|Q100793859|E|Oklahoma City Thunder
Jennifer L Russell||Q101342213|E|Oklahoma City Thunder
Mikhail Prokhorov|1965|Q233581|E|Brooklyn Nets
Linda Hill-MacDonald|1948|Q6551643|E|Cleveland Rockers
Joseph Tsai|1964|Q18165291|E|Brooklyn Nets
Amelia Arundale||Q57072251|E|Brooklyn Nets
Barry G. Fisher|1950|Q95882660|E|Brooklyn Nets
Pete Gallagher||Q116288733|E|Brooklyn Nets
Karen Bryant|1967|Q17631374|E|Seattle Storm
Adam Ringler||Q141803363|E|Indiana Fever
Tom Brady|1977|Q313381|E|Las Vegas Aces
Mark Davis|1955|Q6767288|E|Las Vegas Aces
Ohemaa Nyanin|1987|Q119568781|E|Golden State Valkyries
Carol Blazejowski|1956|Q439621|E|New York Liberty
Melissa McFerrin|1960|Q6812801|E|New York Liberty
Kelly Loeffler|1970|Q76570207|E|Atlanta Dream
Angela Taylor||Q98318620|E|Atlanta Dream
Steve Ballmer|1956|Q181162|E|Los Angeles Clippers
Amber Cox||Q105593424|E|Phoenix Mercury
Jerry Buss|1933|Q1509908|E|Los Angeles Sparks
Ted Leonsis|1957|Q6381629|E|Washington Mystics
Paula Williams Madison|1953|Q26251303|E|Los Angeles Sparks
Carla Christofferson||Q116532670|E|Los Angeles Sparks
Eric Holoman|1960|Q122676984|E|Los Angeles Sparks
Courtney M. Cox||Q133818821|E|Los Angeles Sparks
A. J. English|1967|nba:76672|P
A. J. Wynder|1964|nba:78627|P
A. W. Holt|1946|nba:77046|P
Aamir Simms|1999|nba:1630603|P
Aaron Estrada|2001|nba:1642401|P
Aaron James|1952|nba:77115|P
Aaron Swinson|1971|nba:78286|P
Abdul Gaddy|1992|nba:203583|P
Abdul Jeelani|1954|nba:77126|P
Adonis Jordan|1970|nba:1817|P
Adrian Branch|1963|nba:76237|P
Adrian Caldwell|1966|nba:154|P
Adrian Dantley|1956|nba:76504|P
Adrian Smith|1936|nba:78178|P
Al Attles|1936|nba:76070|P
Al Cervi|1917|nba:76373|P
Al Jackson|1943|nba:77099|P
Al Lucas|1922|nba:77417|P
Al Lujack|1920|nba:77423|P
Al Miksis|1928|nba:77594|P
Al Tucker|1943|nba:78372|P
Alaa Abdelnaby|1968|nba:76001|P
Alan Hardy|1957|nba:76947|P
Alec Kessler|1967|nba:77251|P
Aleksandar Đorđević|1967|nba:1059|P
Alex English|1954|nba:76673|P
Alex Groza|1926|nba:76897|P
Alex Hannum|1923|nba:76937|P
Alex O’Connell|1999|nba:1631499|P
Alex Schumacher|2001|nba:1642607|P
Alex Toohey|2004|nba:1642893|P
Alexander Volkov|1964|nba:78421|P
Allan Bristow|1951|nba:76257|P
Allen Murphy|1952|nba:77668|P
Allie McGuire|1951|nba:77535|P
Alphonso Ford|1971|nba:76732|P
Alton Lister|1958|nba:175|P
Alvan Adams|1954|nba:76011|P
Alvin Heggs|1967|nba:76987|P
Alvin Robertson|1962|nba:926|P
Aminu Mohammed|2001|nba:1631198|P
Anderson|1964|nba:246|P
Andre Turner|1964|nba:78377|P
Andrew Carr|2002|nba:1642972|P
Andrew Gaze|1965|nba:1845|P
Andrew Toney|1957|nba:78351|P
Andy Phillip|1922|nba:77853|P
Andy Tonkovich|1922|nba:78353|P
Andy Toolson|1966|nba:342|P
Andy Walker|1955|nba:78433|P
Angelo Allegri|1999|nba:1641874|P
Aniwaniwa Tait-Jones|2001|nba:1643092|P
Anthony Avent|1969|nba:138|P
Anthony Bonner|1968|nba:41|P
Anthony Duruji|1998|nba:1631347|P
Anthony Frederick|1964|nba:76752|P
Anthony Pritchard|2003|nba:1643208|P
Anthony Tarke|1997|nba:1630697|P
Antoine Carr|1961|nba:156|P
Antoine Davis|1998|nba:1641784|P
Archie Clark|1941|nba:76397|P
Archie Dees|1936|nba:76546|P
Armaan Franklin|2000|nba:1641848|P
Armand Cure|1919|nba:76489|P
Armen Gilliam|1964|nba:288|P
Arnie Johnson|1920|nba:77132|P
Art Collins|1954|nba:76416|P
Art Harris|1947|nba:76956|P
Art Heyman|1941|nba:77015|P
Art Hillhouse|1916|nba:77027|P
Art Williams|1939|nba:78539|P
Artis Gilmore|1949|nba:600014|P
Arvid Kramer|1956|nba:77306|P
Ashraf Amaya|1971|nba:732|P
Au'Diese Toney|1999|nba:1631421|P
Audie Norris|1960|nba:77731|P
Augustas Marčiulionis|2002|nba:1643051|P
Austin Carr|1948|nba:76348|P
B. J. Armstrong|1967|nba:769|P
Bailey Howell|1937|nba:77070|P
Barry Orms|1946|nba:77768|P
Barry Stevens|1963|nba:78251|P
Barry Sumpter|1965|nba:78654|P
Ben Coleman|1961|nba:76412|P
Ben Coupet|1998|nba:1631408|P
Ben Goldfaden|1913|nba:76829|P
Ben Humrichous|2002|nba:1643750|P
Ben McDonald|1962|nba:77524|P
Ben Scharnus|1917|nba:78073|P
Ben Warley|1936|nba:78458|P
Bennie Boatwright|1996|nba:1629594|P
Bennie Swain|1933|nba:78283|P
Benoit Benjamin|1964|nba:104|P
Bernard King|1956|nba:77264|P
Bernard Thompson|1962|nba:78323|P
Bernie Harris|1950|nba:76957|P
Bevo Nordmann|1939|nba:77727|P
Bill Bradley|1943|nba:76233|P
Bill Bridges|1939|nba:76253|P
Bill Calhoun|1927|nba:76331|P
Bill Cartwright|1957|nba:76362|P
Bill Ebben|1935|nba:76633|P
Bill Edwards|1971|nba:76646|P
Bill Garnett|1960|nba:76785|P
Bill Hanzlik|1957|nba:76944|P
Bill Hewitt|1944|nba:77013|P
Bill Hosket|1946|nba:77061|P
Bill Kennedy|1938|nba:77245|P
Bill Kenville|1930|nba:77247|P
Bill McGill|1939|nba:77531|P
Bill Melchionni|1944|nba:77576|P
Bill Mlkvy|1931|nba:77619|P
Bill Roberts|1925|nba:77979|P
Bill Robinzine|1953|nba:77997|P
Bill Sharman|1926|nba:78126|P
Bill Smith|1939|nba:78209|P
Bill Stricker|1948|nba:78269|P
Bill Walton|1952|nba:78450|P
Billy Cunningham|1943|nba:76487|P
Billy Gabor|1922|nba:76768|P
Billy Knight|1952|nba:77290|P
Billy Paultz|1948|nba:77817|P
Billy Reid|1957|nba:77937|P
Bingo Smith|1946|nba:78202|P
Bird Averitt|1952|nba:76076|P
Bison Dele|1969|nba:183|P
Blaine Denning|1930|nba:76557|P
Blue Edwards|1965|nba:898|P
Bo Kimble|1966|nba:77260|P
Bo Lamar|1951|nba:77330|P
Bob Allen|1946|nba:76028|P
Bob Boozer|1937|nba:76206|P
Bob Brannum|1925|nba:76238|P
Bob Brown|1923|nba:76284|P
Bob Carney|1932|nba:76345|P
Bob Cousy|1928|nba:600003|P
Bob Dandridge|1947|nba:76500|P
Bob Davies|1920|nba:76514|P
Bob Davis|1950|nba:76533|P
Bob Faught|1921|nba:76696|P
Bob Feerick|1920|nba:76698|P
Bob Ferry|1937|nba:76712|P
Bob Gantt|1922|nba:76776|P
Bob Greacen|1947|nba:76865|P
Bob Gross|1953|nba:76895|P
Bob Hahn|1925|nba:76914|P
Bob Hansen|1961|nba:76942|P
Bob Harrison|1927|nba:76962|P
Bob Houbregs|1932|nba:77062|P
Bob Hubbard|1922|nba:77072|P
Bob Kauffman|1946|nba:77227|P
Bob Knight|1929|nba:77287|P
Bob Lanier|1948|nba:600005|P
Bob Love|1942|nba:77412|P
Bob McAdoo|1951|nba:77498|P
Bob Miller|1956|nba:77603|P
Bob Naber|1929|nba:77681|P
Bob Nash|1950|nba:77688|P
Bob O'Brien|1927|nba:77744|P
Bob Pettit|1932|nba:77847|P
Bob Rensberger|1921|nba:77942|P
Bob Rule|1944|nba:78042|P
Bob Santini|1932|nba:78061|P
Bob Shea|1924|nba:78130|P
Bob Sims|1938|nba:78160|P
Bob Wood|1921|nba:78612|P
Bobby Cook|1923|nba:76438|P
Bobby Jones|1951|nba:77193|P
Bobby Phills|1969|nba:184|P
Bobby Smith|1937|nba:78203|P
Bobby Wanzer|1921|nba:78453|P
Bones McKinney|1919|nba:77546|P
Boo Buie III|1999|nba:1642486|P
Boo Ellis|1936|nba:76658|P
Boris Nachamkin|1933|nba:77682|P
Brad Branson|1958|nba:76239|P
Brad Daugherty|1965|nba:921|P
Brad Davis|1955|nba:76516|P
Brad Holland|1956|nba:77040|P
Brad Sellers|1962|nba:78110|P
Brandon Randolph|1997|nba:1629801|P
Brandon Slater|1999|nba:1641994|P
Brant Weidner|1960|nba:78484|P
Breein Tyree|1998|nba:1630254|P
Brett Szabo|1968|nba:1136|P
Brett Vroman|1955|nba:78425|P
Brian Oliver|1968|nba:1680|P
Brian Taylor|1951|nba:78296|P
Brice Williams|2001|nba:1642924|P
Bruce Douglas|1964|nba:76588|P
Bryan Warrick|1959|nba:78462|P
Bryce Alford|1995|nba:1628576|P
Bryce Brown|1997|nba:1629596|P
Bryce Hamilton|2000|nba:1631289|P
Bryson Warren|2004|nba:1641985|P
Bryson Williams|1998|nba:1631258|P
Buck Williams|1960|nba:433|P
Bud Grant|1927|nba:76850|P
Buddy Jeannette|1917|nba:77125|P
Bumper Tormohlen|1937|nba:78358|P
Butch Beard|1947|nba:76130|P
Butch Carter|1958|nba:76355|P
Butch Lee|1956|nba:77356|P
Byron Beck|1945|nba:76134|P
Byron Houston|1969|nba:780|P
Byron Scott|1961|nba:2|P
Cal Ramsey|1937|nba:77906|P
Caldwell Jones|1950|nba:77175|P
Caleb Daniels|1999|nba:1641915|P
Caleb Grill|2000|nba:1642934|P
Caleb Homesley|1996|nba:1630258|P
Calvin Garrett|1956|nba:76786|P
Calvin Murphy|1948|nba:77669|P
Calvin Natt|1957|nba:77691|P
Cameron Brown|2001|nba:1642637|P
Campy Russell|1952|nba:78047|P
Carey Scurry|1962|nba:78102|P
Carl Bailey|1958|nba:76084|P
Carl Braun|1927|nba:76243|P
Carl Henry|1960|nba:77001|P
Carl Herrera|1966|nba:61|P
Carl McNulty|1930|nba:77563|P
Carl Meinhold|1926|nba:77574|P
Carl Thomas|1969|nba:1063|P
Carlos Clark|1960|nba:76398|P
Casey Shaw|1975|nba:1745|P
Cazzie Russell|1944|nba:78045|P
Cedric Ball|1968|nba:76090|P
Cedric Hunter|1965|nba:77083|P
Cedric Lewis|1969|nba:736|P
Cedric Maxwell|1955|nba:77487|P
Chance McMillian|2001|nba:1642943|P
Chandler Vaudrin|1997|nba:1631341|P
Charles Barkley|1963|nba:787|P
Charles Claxton|1970|nba:1127|P
Charles Davis|1958|nba:76518|P
Charles Dudley|1950|nba:76607|P
Charles Johnson|1949|nba:77133|P
Charles Jones|1962|nba:77178|P
Charles Pittman|1958|nba:77864|P
Charles Shackleford|1966|nba:1593|P
Charles Smith|1965|nba:293|P
Charles Smith|1967|nba:78179|P
Charley Shipp|1913|nba:78653|P
Charlie Parsley|1925|nba:77804|P
Charlie Scott|1948|nba:78097|P
Chase Audige|1999|nba:1641914|P
Chase Hunter|2001|nba:1642936|P
Chase Jeter|1997|nba:1631485|P
Chase Ross|2003|nba:1643732|P
Chet Carlisle|1916|nba:76341|P
Chet McNabb|1920|nba:77557|P
Chet Walker|1940|nba:78435|P
Chick Halbert|1919|nba:76918|P
Chick Reiser|1914|nba:77938|P
Chris Anstey|1975|nba:1512|P
Chris Engler|1959|nba:76670|P
Chris Harris|1933|nba:76958|P
Chris King|1969|nba:12|P
Chris Morris|1966|nba:356|P
Chris Munk|1967|nba:77664|P
Chris Smith|1999|nba:1630607|P
Chris Welp|1964|nba:1846|P
Chubby Cox|1955|nba:76463|P
Chuck Connors|1921|nba:76432|P
Chuck Cooper|1926|nba:76442|P
Chuck Grigsby|1928|nba:76891|P
Chuck Mrazovich|1924|nba:77657|P
Chuck Nevitt|1959|nba:77707|P
Chuck Noble|1931|nba:77722|P
Chuck Osborne|1939|nba:77772|P
Chuck Person|1964|nba:456|P
Clarence Kea|1959|nba:77229|P
Clark Kellogg|1961|nba:77236|P
Clay Johnson|1956|nba:77135|P
Clemon Johnson|1956|nba:77136|P
Cliff Barker|1921|nba:76098|P
Cliff Levingston|1961|nba:77377|P
Cliff Williams|1945|nba:78543|P
Clifford Lett|1965|nba:77374|P
Clifford Ray|1949|nba:77917|P
Clifford Rozier|1972|nba:32|P
Clint Richardson|1956|nba:77950|P
Clint Wager|1920|nba:78427|P
Clinton Wheeler|1959|nba:78504|P
Clyde Drexler|1962|nba:17|P
Clyde Lee|1944|nba:77357|P
Clyde Lovellette|1929|nba:77414|P
Coleman Hawkins|2001|nba:1641746|P
Connie Dierking|1936|nba:76566|P
Connie Hawkins|1942|nba:76972|P
Connie Simmons|1925|nba:78153|P
Corey Beck|1971|nba:1133|P
Corky Calhoun|1950|nba:76330|P
Cornelius Cash|1952|nba:76364|P
Corny Thompson|1960|nba:78325|P
Cory Blackwell|1963|nba:76177|P
Craig Dykema|1959|nba:76625|P
Craig Ehlo|1961|nba:378|P
Craig Hodges|1960|nba:77034|P
Curtis Jerrells|1987|nba:201998|P
Curtis Kitchen|1964|nba:77280|P
Curtis Rowe|1949|nba:78028|P
D.J. Stewart Jr.|1999|nba:1630597|P
DJ Rodman|2001|nba:1642485|P
DJ Steward|2001|nba:1630569|P
Dale Ellis|1960|nba:107|P
Dale Wilkinson|1960|nba:78538|P
Dallas Comegys|1964|nba:76426|P
Damien Jefferson|1997|nba:1630808|P
Dan Issel|1948|nba:77097|P
Dan King|1931|nba:77266|P
Dan Kraus|1923|nba:77309|P
Dan Roundfield|1953|nba:78025|P
Dan Swartz|1934|nba:78285|P
Dane Goodwin|1999|nba:1641863|P
Danny Doyle|1940|nba:76595|P
Danny Schayes|1959|nba:7|P
Danny Vranes|1958|nba:78423|P
Danny Young|1962|nba:78633|P
Darin Green Jr.|2001|nba:1642544|P
Darius McGhee|1999|nba:1641849|P
Darnell Hillman|1949|nba:77028|P
Darnell Valentine|1959|nba:78395|P
Darrall Imhoff|1938|nba:77093|P
Darrel Brown|1923|nba:76270|P
Darrell Allums|1958|nba:76030|P
Darrell Griffith|1958|nba:76890|P
Darren Daye|1960|nba:76543|P
Darren Morningstar|1969|nba:77644|P
Darryl Dawkins|1957|nba:76539|P
Darryl Johnson|1965|nba:683|P
Darryl Morsell|1999|nba:1631458|P
Darwin Cook|1958|nba:76435|P
Dave Batton|1956|nba:76124|P
Dave Bing|1943|nba:76166|P
Dave Budd|1938|nba:76297|P
Dave Corzine|1956|nba:76453|P
Dave Cowens|1948|nba:76462|P
Dave DeBusschere|1940|nba:76545|P
Dave Deutsch|1945|nba:76560|P
Dave Fedor|1940|nba:76697|P
Dave Gambee|1937|nba:76774|P
Dave Gunther|1937|nba:76906|P
Dave Jamerson|1967|nba:77114|P
Dave Meyers|1953|nba:77586|P
Dave Scholz|1948|nba:78088|P
Dave Sorenson|1948|nba:78220|P
Dave Stallworth|1941|nba:78238|P
Dave Twardzik|1950|nba:78387|P
Dave Wohl|1949|nba:78606|P
David Britton|1958|nba:76261|P
David Greenwood|1957|nba:76881|P
David Muoka|2000|nba:1641987|P
David Rivers|1965|nba:77970|P
David Singleton|1998|nba:1641934|P
David Thirdkill|1960|nba:78314|P
David Thompson|1954|nba:78326|P
Davion Mintz|1998|nba:1631293|P
Dawson Garcia|2001|nba:1630615|P
DeMarco Johnson|1975|nba:1746|P
Dean Meminger|1948|nba:77578|P
Dedric Willoughby|1974|nba:2000|P
Dee Gibson|1923|nba:76808|P
Del Beshore|1956|nba:76159|P
Dell Demps|1970|nba:725|P
Demetrius Calip|1969|nba:76332|P
Dennis Awtrey|1948|nba:76078|P
Dennis Boyd|1954|nba:76221|P
Dennis Hopson|1965|nba:77054|P
Dennis Johnson|1954|nba:77141|P
Dennis Rodman|1961|nba:23|P
Dennis Scott|1968|nba:192|P
Dennis Stewart|1947|nba:78253|P
Derek Grimm|1974|nba:1575|P
Derrek Dickey|1951|nba:76564|P
Derrick Alston Jr.|1997|nba:1630247|P
Derrick Phelps|1972|nba:74|P
Devon Higgs|2000|nba:1642045|P
Devontae Shuler|1998|nba:1630675|P
Dexter Boney|1970|nba:1121|P
Dexter Shouse|1963|nba:78140|P
Dick Barnett|1936|nba:76107|P
Dick Cunningham|1946|nba:76485|P
Dick Farley|1932|nba:76693|P
Dick Fitzgerald|1920|nba:76719|P
Dick Garmaker|1932|nba:76783|P
Dick Garrett|1947|nba:76788|P
Dick Groat|1930|nba:76894|P
Dick Knostman|1931|nba:77292|P
Dick Ricketts|1933|nba:77955|P
Dick Schnittker|1928|nba:78086|P
Dick Schulz|1917|nba:78092|P
Dick Snyder|1944|nba:78213|P
Dick Van Arsdale|1943|nba:78398|P
Dickie Hemric|1933|nba:76989|P
Dino Rađa|1967|nba:129|P
Dolph Schayes|1928|nba:78076|P
Dominic Pressley|1964|nba:77880|P
Dominique Wilkins|1960|nba:1122|P
Don Ackerman|1930|nba:76008|P
Don Anielak|1930|nba:76049|P
Don Asmonga|1928|nba:76068|P
Don Barksdale|1923|nba:76102|P
Don Bielke|1932|nba:76164|P
Don Boven|1925|nba:76214|P
Don Eliason|1918|nba:76653|P
Don Grate|1923|nba:76854|P
Don Kojis|1939|nba:77295|P
Don Meineke|1930|nba:77573|P
Don Nelson|1940|nba:77700|P
Don Ohl|1936|nba:77751|P
Don Ray|1921|nba:77918|P
Don Smith|1920|nba:78185|P
Don Sunderlage|1929|nba:78278|P
Donnie Boyce|1973|nba:671|P
Donnie Freeman|1944|nba:76754|P
Donta Scott|2000|nba:1642429|P
Doug Bolstorff|1931|nba:76197|P
Doug Collins|1951|nba:76421|P
Doug Holcomb|1925|nba:77039|P
Doug Kistler|1938|nba:77279|P
Doug Sims|1943|nba:78159|P
Doug Smith|1969|nba:475|P
Doyle Parrack|1921|nba:77803|P
Dražen Petrović|1964|nba:77845|P
Dre Davis|2001|nba:1643105|P
Drew Barry|1973|nba:1003|P
Duane Cooper|1969|nba:1030|P
Dudley Bradley|1957|nba:76231|P
Dwayne Polee|1963|nba:77866|P
Dwayne Schintzius|1968|nba:368|P
Dwight Davis|1949|nba:76521|P
Dwight Eddleman|1922|nba:76636|P
Dwight Jones|1952|nba:77182|P
Dwight Murray Jr.|2000|nba:1642605|P
Dwight Waller|1945|nba:78444|P
Dylan Disu|2000|nba:1642463|P
Dyron Nix|1967|nba:77720|P
E. C. Coleman|1950|nba:76413|P
E.J. Montgomery|1999|nba:1630272|P
Earl Cureton|1957|nba:940|P
Earl Dodd|1924|nba:76580|P
Earl Evans|1955|nba:76685|P
Earl G. Graves, Jr.|1962|nba:76855|P
Earl Lloyd|1928|nba:77394|P
Earl Monroe|1944|nba:600006|P
Earl Shannon|1921|nba:78123|P
Earnie Killum|1948|nba:77257|P
Ed Dahler|1926|nba:76496|P
Ed Earle|1927|nba:76630|P
Ed Gray|1975|nba:1516|P
Ed Kasid|1923|nba:77225|P
Ed Leede|1927|nba:77366|P
Ed Macauley|1928|nba:77429|P
Ed Nealy|1960|nba:77697|P
Ed Peterson|1924|nba:77841|P
Ed Pinckney|1963|nba:291|P
Ed Ratleff|1950|nba:77914|P
Ed Sadowski|1917|nba:78050|P
Ed Searcy|1952|nba:78105|P
Ed Stanczak|1921|nba:78240|P
Ed Stokes|1971|nba:1055|P
Eddie Hughes|1960|nba:77077|P
Eddie Johnson|1955|nba:77144|P
Eddie Johnson|1959|nba:698|P
Eddie Lee Wilkins|1962|nba:78534|P
Eddie Mast|1948|nba:77483|P
Eddie Miles|1940|nba:77596|P
Eddie Miller|1931|nba:77599|P
Eddie Owens|1953|nba:77782|P
Eddie Phillips|1961|nba:77854|P
Edgar Jones|1956|nba:77184|P
Edmund Lawrence|1952|nba:77348|P
Elgin Baylor|1934|nba:76127|P
Eli Ndiaye|2004|nba:1642947|P
Elmer Behnke|1929|nba:76141|P
Elmer Bennett|1970|nba:1120|P
Elmer Gainer|1918|nba:76769|P
Elmore Morgenthaler|1922|nba:77642|P
Elmore Smith|1949|nba:78188|P
Elmore Spencer|1969|nba:771|P
Elston Turner|1959|nba:78378|P
Elvin Hayes|1945|nba:76979|P
Em Bryant|1938|nba:76289|P
Ennis Whatley|1962|nba:941|P
Eric Anderson|1970|nba:944|P
Eric Dixon|2001|nba:1642915|P
Eric Fernsten|1953|nba:76707|P
Eric Leckner|1966|nba:287|P
Eric McWilliams|1950|nba:77567|P
Eric Mobley|1970|nba:211|P
Eric Money|1955|nba:77627|P
Eric Murdock|1968|nba:785|P
Eric Washington|1974|nba:1540|P
Eric White|1965|nba:78507|P
Erik Stevenson|1999|nba:1641907|P
Ernie Barrett|1929|nba:76114|P
Ernie Beck|1931|nba:76136|P
Ernie Calverley|1924|nba:76335|P
Ernie DiGregorio|1951|nba:76568|P
Ernie Grunfeld|1955|nba:76899|P
Ernie Vandeweghe|1928|nba:78405|P
Essie Hollis|1955|nba:77044|P
Everette Stephens|1966|nba:78247|P
Evers Burns|1971|nba:76308|P
Evric Gray|1969|nba:1026|P
Fabian White Jr.|1998|nba:1631261|P
Fanbo Zeng|2003|nba:1630855|P
Fat Lever|1960|nba:77376|P
Fennis Dembo|1966|nba:76552|P
Fernando Martín|1962|nba:77472|P
Fletcher Loyer|2003|nba:1643630|P
Floyd Volker|1921|nba:78420|P
Flynn Robinson|1941|nba:77988|P
Foots Walker|1951|nba:78436|P
Forrest McKenzie|1963|nba:77542|P
Fran Curran|1925|nba:76492|P
Francis Mahoney|1927|nba:77444|P
Frank Brian|1923|nba:76250|P
Frank Brickowski|1959|nba:783|P
Frank Fucarino|1920|nba:76762|P
Frank Gates|1920|nba:76794|P
Frank Johnson|1958|nba:77146|P
Frank Kendrick|1950|nba:77242|P
Frank Kornet|1967|nba:77301|P
Frank Kudelka|1925|nba:77319|P
Frank Mangiapane|1925|nba:77453|P
Frank Oleynick|1955|nba:77759|P
Frank Radovich|1938|nba:77899|P
Frank Ramsey|1931|nba:77907|P
Frank Reddout|1931|nba:77925|P
Frank Russell|1949|nba:78046|P
Frank Saul|1924|nba:78063|P
Frank Selvy|1932|nba:78113|P
Frankie King|1972|nba:701|P
Franklin Edwards|1959|nba:76641|P
Fred Boyd|1950|nba:76222|P
Fred Carter|1945|nba:76356|P
Fred Christ|1930|nba:76393|P
Fred Cofield|1962|nba:76411|P
Fred Diute|1929|nba:76578|P
Fred Foster|1946|nba:76740|P
Fred Hetzel|1942|nba:7|P
Fred Hilton|1948|nba:77029|P
Fred LaCour|1938|nba:77327|P
Fred Lewis|1921|nba:77379|P
Fred Paine|1925|nba:77790|P
Fred Saunders|1951|nba:78065|P
Fred Schaus|1925|nba:78075|P
Fred Scolari|1922|nba:78094|P
Fred Sheffield|1923|nba:78131|P
Fred Taylor|1948|nba:78298|P
Fred Vinson|1971|nba:1844|P
Freddie Crawford|1941|nba:76466|P
Freddie Lewis|1943|nba:77380|P
Frido Frey|1921|nba:76757|P
Fritz Nagy|1924|nba:77684|P
Gabe Levin|1994|nba:1629792|P
Gabe McGlothan|1999|nba:1642440|P
Gabe Osabuohien|1998|nba:1631436|P
Gail Goodrich|1943|nba:76832|P
Gale Bishop|1922|nba:76171|P
Galen Robinson Jr.|1997|nba:1629955|P
Garfield Smith|1945|nba:78189|P
Garland O'Shields|1921|nba:77774|P
Garrison Brooks|1999|nba:1631365|P
Garry Witts|1959|nba:78605|P
Gary Bergen|1932|nba:76156|P
Gary Bradds|1942|nba:76227|P
Gary Brokaw|1954|nba:76263|P
Gary Freeman|1948|nba:76755|P
Gary Garland|1957|nba:76781|P
Gary Gray|1945|nba:76859|P
Gary Gregor|1945|nba:76883|P
Gary Hill|1941|nba:77026|P
Gary Leonard|1967|nba:77370|P
Gary Melchionni|1951|nba:77575|P
Gary Plummer|1962|nba:77865|P
Gary Suiter|1945|nba:78277|P
Gary Voce|1965|nba:78419|P
Gary Zeller|1947|nba:78641|P
Gaylon Nickerson|1969|nba:1093|P
Geert Hammink|1969|nba:903|P
Gene Banks|1959|nba:76093|P
Gene Dyker|1930|nba:76626|P
Gene Englund|1917|nba:76677|P
Gene Gillette|1921|nba:76813|P
Gene Guarilia|1937|nba:76900|P
Gene James|1925|nba:77116|P
Gene Ollrich|1922|nba:77764|P
Gene Rhodes|1927|nba:77947|P
Gene Rock|1921|nba:78001|P
Gene Short|1953|nba:78138|P
Gene Shue|1931|nba:78142|P
Gene Stump|1923|nba:78275|P
Gene Vance|1923|nba:78402|P
Gene Wiley|1937|nba:78526|P
Geoff Crompton|1955|nba:76474|P
Geoff Petrie|1948|nba:77844|P
George Blaney|1939|nba:76182|P
George Bon Salle|1935|nba:76203|P
George Brown|1935|nba:76273|P
George C. Lee|1936|nba:77359|P
George Carter|1944|nba:76357|P
George Conditt IV|2000|nba:1642022|P
George E. Johnson|1947|nba:77147|P
George Feigenbaum|1928|nba:76702|P
George Gervin|1952|nba:76804|P
George Grimshaw|1919|nba:76893|P
George Kaftan|1928|nba:77218|P
George Karl|1951|nba:77223|P
George L. Johnson|1956|nba:77148|P
George Lehmann|1941|nba:77369|P
George McGinnis|1950|nba:77532|P
George Mearns|1922|nba:77568|P
George Mikan|1924|nba:600012|P
George Pastushok|1922|nba:77807|P
George Patterson|1939|nba:77811|P
George Pearcy|1919|nba:77825|P
George Ratkovicz|1922|nba:77913|P
George Reynolds|1947|nba:77945|P
George Senesky|1922|nba:78115|P
George T. Johnson|1948|nba:77149|P
George Thompson|1947|nba:78327|P
George Trapp|1948|nba:78366|P
George Wilson|1942|nba:78579|P
George Yardley|1928|nba:78628|P
Gerald Calabrese|1925|nba:76326|P
Gerald Henderson|1956|nba:76993|P
Gerald Madkins|1969|nba:1666|P
Gerald Paddio|1965|nba:77789|P
Gerald Wilkins|1963|nba:786|P
Gerry Ward|1941|nba:78455|P
Gheorghe Mureșan|1971|nba:49|P
Giff Roux|1923|nba:78026|P
Gil McGregor|1949|nba:77534|P
Gino Sovran|1924|nba:78221|P
Giorgi Bezhanishvili|1998|nba:1630793|P
Glen Gondrezick|1955|nba:76830|P
Glenn Hagan|1955|nba:76913|P
Glenn Hansen|1952|nba:76940|P
Glenn McDonald|1952|nba:77525|P
God Shammgod|1976|nba:1539|P
Goo Kennedy|1949|nba:77243|P
Gorham Getchell|1920|nba:76805|P
Grady Lewis|1917|nba:77381|P
Grady O'Malley|1948|nba:77766|P
Grant Golden|1998|nba:1631371|P
Grant Gondrezick|1963|nba:76831|P
Granville Waiters|1961|nba:78430|P
Grayson Murphy|1999|nba:1642438|P
Greg Ballard|1955|nba:76091|P
Greg Butler|1966|nba:76320|P
Greg Deane|1957|nba:76544|P
Greg Dreiling|1962|nba:1068|P
Greg Fillmore|1947|nba:76715|P
Greg Grant|1966|nba:285|P
Greg Jackson|1952|nba:77101|P
Greg Kelser|1957|nba:77239|P
Greg Kite|1961|nba:1123|P
Greg Minor|1971|nba:65|P
Gus Johnson|1938|nba:77150|P
Gus Williams|1953|nba:78549|P
Guy Morgan|1960|nba:77640|P
Guy Rodgers|1935|nba:78003|P
Hal Greer|1936|nba:76882|P
Hal Lear|1935|nba:77352|P
Hank Biasatti|1922|nba:76161|P
Hank Finkel|1942|nba:76716|P
Hank Lefkowitz|1923|nba:77367|P
Hank McDowell|1959|nba:77527|P
Happy Hairston|1942|nba:76916|P
Harold Crisler|1923|nba:76470|P
Harold Fox|1949|nba:76746|P
Harold Miner|1971|nba:114|P
Harry Davis|1956|nba:76523|P
Harry Gallatin|1927|nba:76773|P
Harthorne Wingo|1947|nba:78596|P
Harvey Grant|1965|nba:265|P
Harvey Marlatt|1948|nba:77464|P
Hason Ward|2000|nba:1642508|P
Haywoode Workman|1966|nba:906|P
Henry Akin|1944|nba:76018|P
Henry Turner|1966|nba:78379|P
Herb Williams|1958|nba:1006|P
Herm Fuetsch|1918|nba:76763|P
Herm Gilliam|1947|nba:76815|P
Herm Hedderick|1930|nba:76986|P
Howard Komives|1941|nba:77297|P
Howard Nathan|1972|nba:77690|P
Howard Porter|1948|nba:77875|P
Howie Dallmar|1922|nba:76498|P
Howie Janotta|1924|nba:77122|P
Howie Schultz|1922|nba:78091|P
Howie Shannon|1923|nba:78124|P
Ian Schieffelin|2003|nba:1643867|P
Ibi Watson|1998|nba:1630801|P
Igor Miličić Jr.|2002|nba:1642945|P
Irv Rothenberg|1921|nba:78023|P
Isaac McKneely|2003|nba:1643724|P
Isaac Walthour|1928|nba:78448|P
Isaiah Miller|1997|nba:1630627|P
Isaiah Whaley|1998|nba:1631348|P
Isaih Moore|2000|nba:1642072|P
Ismaël Kamagate|2001|nba:1631130|P
Iverson Molinar|1999|nba:1631129|P
J. J. Anderson|1960|nba:76043|P
J. R. Sakuragi|1976|nba:1764|P
Ja'Vier Francis|2003|nba:1643025|P
Jack Coleman|1924|nba:76414|P
Jack Foley|1939|nba:76729|P
Jack George|1928|nba:76800|P
Jack Kayil|2006|nba:1643583|P
Jack Kerris|1925|nba:77249|P
Jack Marin|1944|nba:77463|P
Jack McCloskey|1925|nba:77512|P
Jack McMahon|1928|nba:77551|P
Jack Molinas|1931|nba:77624|P
Jack Nichols|1926|nba:77713|P
Jack Sikma|1955|nba:78149|P
Jack Twyman|1934|nba:78388|P
Jaden Shackelford|2001|nba:1631455|P
Jaedon LeDee|1999|nba:1642405|P
Jaelen House|2001|nba:1642409|P
Jahlil Tripp|1997|nba:1630261|P
Jake Bornheimer|1927|nba:76207|P
Jake Stephens|1999|nba:1641868|P
Jalen Adaway|1998|nba:1631286|P
Jalen Lewis|2005|nba:1642395|P
Jalon Moore|2003|nba:1642922|P
Jamaal Wilkes|1953|nba:78532|P
Jameer Nelson Jr.|2001|nba:1642392|P
James Akinjo|2000|nba:1631231|P
James Bailey|1957|nba:76085|P
James Banks III|1998|nba:1630791|P
James Donaldson|1957|nba:76583|P
James Edwards|1955|nba:229|P
James Garvin|1950|nba:76793|P
James Ray|1957|nba:77920|P
James Silas|1949|nba:78150|P
James Worthy|1961|nba:1460|P
Jamie Watson|1972|nba:320|P
Jared Brownridge|1994|nba:1628876|P
Jarkel Joiner|1999|nba:1641935|P
Jarod Lucas|1999|nba:1642480|P
Jason Miskiri|1975|nba:1954|P
Jason Sasser|1974|nba:987|P
Javan Johnson|1999|nba:1641881|P
Jay Arnette|1938|nba:76063|P
Jay Carty|1941|nba:76363|P
Jay Edwards|1969|nba:76643|P
Jay Guidinger|1969|nba:76904|P
Jay Humphries|1962|nba:77081|P
Jay Miller|1994|nba:77601|P
Jay Murphy|1962|nba:77670|P
Jay Taylor|1967|nba:78297|P
Jay Vincent|1959|nba:78418|P
Jayce Johnson|1997|nba:1631384|P
Jaylin Galloway|2002|nba:1641945|P
Jaylin Williams|2000|nba:1642444|P
Jayson Williams|1968|nba:420|P
Jeff Grayer|1965|nba:81|P
Jeff Hornacek|1963|nba:204|P
Jeff Malone|1961|nba:117|P
Jeff Martin|1967|nba:77474|P
Jeff Mullins|1942|nba:77662|P
Jeff Nordgaard|1973|nba:999|P
Jeff Ruland|1958|nba:78041|P
Jeff Sheppard|1974|nba:1852|P
Jeff Slade|1941|nba:78170|P
Jeff Turner|1962|nba:78381|P
Jeff Webster|1971|nba:1067|P
Jerald Honeycutt|1974|nba:1532|P
Jeriah Horne|1998|nba:1641499|P
Jerome Allen|1973|nba:706|P
Jerome Anderson|1953|nba:76040|P
Jerome Lane|1966|nba:77335|P
Jerrod Mustaf|1969|nba:1054|P
Jerry Chambers|1943|nba:76376|P
Jerry Fowler|1927|nba:76745|P
Jerry Grote|1940|nba:76896|P
Jerry Lucas|1940|nba:77418|P
Jerry Paulson|1935|nba:77816|P
Jerry Sichting|1956|nba:78146|P
Jerry Sloan|1942|nba:78173|P
Jerry West|1938|nba:78497|P
Jim Ard|1948|nba:76055|P
Jim Bostic|1953|nba:76211|P
Jim Brewer|1951|nba:76248|P
Jim Chones|1949|nba:76392|P
Jim Cleamons|1949|nba:76402|P
Jim Holstein|1930|nba:77045|P
Jim King|1941|nba:77270|P
Jim Lampley|1960|nba:77333|P
Jim Les|1963|nba:77372|P
Jim Loscutoff|1930|nba:77409|P
Jim Marsh|1946|nba:77466|P
Jim Nolan|1927|nba:77724|P
Jim Paxson|1957|nba:77819|P
Jim Phelan|1929|nba:77849|P
Jim Pollard|1922|nba:77867|P
Jim Price|1949|nba:77883|P
Jim Ray|1934|nba:77919|P
Jim Reid|1945|nba:77935|P
Jim Rowinski|1961|nba:78029|P
Jim Smith|1958|nba:78191|P
Jim Springer|1926|nba:78234|P
Jim Spruill|1923|nba:78235|P
Jim Tucker|1932|nba:78374|P
Jim Walsh|1930|nba:78446|P
Jimmy Carruth|1969|nba:1131|P
Jimmy Darrow|1937|nba:76511|P
Jimmy Jones|1945|nba:77186|P
Jimmy King|1973|nba:728|P
Jimmy Oliver|1969|nba:1429|P
Jimmy Walker|1944|nba:78439|P
Jo Jo White|1946|nba:78510|P
Joe Arlauckas|1965|nba:76057|P
Joe Barry Carroll|1958|nba:76353|P
Joe Bradley|1928|nba:76232|P
Joe Buckhalter|1937|nba:76293|P
Joe Caldwell|1941|nba:76329|P
Joe Cooke|1948|nba:76440|P
Joe Cooper|1957|nba:76443|P
Joe Dolhon|1927|nba:76581|P
Joe Ellis|1944|nba:76661|P
Joe Graboski|1930|nba:76838|P
Joe Hassett|1955|nba:76966|P
Joe Hutton|1928|nba:77090|P
Joe Kennedy|1947|nba:77244|P
Joe Kleine|1962|nba:170|P
Joe McNamee|1926|nba:77559|P
Joe Meriweather|1953|nba:77582|P
Joe Mullaney|1924|nba:77659|P
Joe Pace|1953|nba:77788|P
Joe Wolf|1964|nba:341|P
Joel Soriano|2000|nba:1642531|P
Joey Hauser|1999|nba:1641792|P
John Austin|1944|nba:76073|P
John Barber|1927|nba:76096|P
John Barnhill|1938|nba:76108|P
John Block|1944|nba:76187|P
John Brown|1951|nba:76276|P
John Chaney|1920|nba:76380|P
John Drew|1954|nba:76598|P
John Gianelli|1950|nba:76806|P
John Greig|1961|nba:76885|P
John Havlicek|1940|nba:76970|P
John Hazen|1927|nba:76982|P
John Janisch|1920|nba:77120|P
John Johnson|1947|nba:77152|P
John Long|1956|nba:1381|P
John McConathy|1930|nba:77513|P
John Murphy|1924|nba:77671|P
John O'Boyle|1928|nba:77742|P
John Petty Jr.|1998|nba:1630566|P
John Pilch|1925|nba:77859|P
John Rennicke|1929|nba:77941|P
John Richter|1937|nba:77954|P
John Rudometkin|1940|nba:78037|P
John Salley|1964|nba:927|P
John Schweitz|1960|nba:78093|P
John Stroud|1957|nba:78274|P
John Thompson|1941|nba:78328|P
John Trapp|1945|nba:78367|P
John Tresvant|1939|nba:78651|P
John Tschogl|1950|nba:78370|P
John Vallely|1948|nba:78397|P
John Warren|1947|nba:78461|P
John Wetzel|1944|nba:78501|P
John Williams|1962|nba:73|P
John Williams|1966|nba:78554|P
John Williamson|1951|nba:78575|P
John Windsor|1940|nba:78591|P
Johnny Bach|1924|nba:76080|P
Johnny Baum|1946|nba:76125|P
Johnny Cox|1936|nba:76464|P
Johnny Davis|1955|nba:76526|P
Johnny Dawkins|1963|nba:1008|P
Johnny Egan|1939|nba:76647|P
Johnny Ezersky|1922|nba:76689|P
Johnny Green|1933|nba:76867|P
Johnny Hamilton|1994|nba:1629148|P
Johnny Horan|1932|nba:77055|P
Johnny Jones|1943|nba:77187|P
Johnny Kerr|1932|nba:77248|P
Johnny Logan|1921|nba:77403|P
Johnny Macknowski|1923|nba:77436|P
Johnny McCarthy|1934|nba:77506|P
Johnny Moore|1958|nba:77633|P
Johnny Neumann|1951|nba:77705|P
Johnny Norlander|1921|nba:77728|P
Johnny Orr|1927|nba:77769|P
Johnny Payak|1926|nba:77821|P
Johnny Rogers|1963|nba:78007|P
Johnny Simmons|1924|nba:78154|P
Johnny Taylor|1974|nba:1511|P
Johnson|1921|nba:77139|P
Johnson|1957|nba:77159|P
Joirdon Nicholas|1999|nba:1642053|P
Jon Elmore|1995|nba:1631399|P
Jon Koncak|1963|nba:402|P
Jon McGlocklin|1943|nba:77533|P
Jon Sundvold|1961|nba:78279|P
Jonathan Kerner|1974|nba:1801|P
Jordan Bowden|1997|nba:1630275|P
Jordan Burns|1997|nba:1630650|P
Jordan Tucker|1998|nba:1630733|P
Jordan Walker|1999|nba:1641948|P
Jose Slaughter|1960|nba:78172|P
Josh Grant|1967|nba:76852|P
Josiah Allick|2001|nba:1643251|P
José Ortiz|1963|nba:77771|P
João Vianna|1966|nba:78416|P
Juan Núñez|2004|nba:1642361|P
Judah Mintz|2003|nba:1641758|P
Julius Erving|1950|nba:76681|P
Junior Bridgeman|1953|nba:76252|P
Junior Burrough|1973|nba:675|P
Justin Bean|1996|nba:1631368|P
Justin Tillman|1996|nba:1629460|P
Justus Thigpen|1947|nba:78313|P
K. C. Jones|1932|nba:77188|P
K.J. Jones II|2001|nba:1642428|P
Kaleb Wesson|1999|nba:1629700|P
Kannard Johnson|1965|nba:77153|P
Kareem Abdul-Jabbar|1947|nba:76003|P
Keandre Cook|1997|nba:1630269|P
Kebu Stewart|1973|nba:1529|P
Keith Booth|1974|nba:1522|P
Keith Closs|1976|nba:1569|P
Keith Edmonson|1960|nba:76638|P
Keith Erickson|1944|nba:76680|P
Keith Herron|1956|nba:77010|P
Keith Jennings|1968|nba:24|P
Keith Lee|1962|nba:77361|P
Keith McCord|1957|nba:77515|P
Keith Owens|1969|nba:77785|P
Keith Smith|1964|nba:78192|P
Keith Starr|1954|nba:78243|P
Keith Tower|1970|nba:700|P
Kellan Grady|1997|nba:1631242|P
Kelly McCarty|1975|nba:1820|P
Kelly Tripucka|1959|nba:78369|P
Kelvin Ransey|1958|nba:77911|P
Kelvin Upshaw|1963|nba:78394|P
Ken Austin|1961|nba:76074|P
Ken Boyd|1952|nba:76223|P
Ken Charles|1951|nba:76383|P
Ken Corley|1921|nba:76451|P
Ken Durrett|1948|nba:76622|P
Ken Green|1959|nba:76868|P
Ken Johnson|1962|nba:77154|P
Ken Keller|1922|nba:77234|P
Ken Mayfield|1948|nba:77494|P
Ken McBride|1929|nba:77499|P
Ken Menke|1922|nba:77581|P
Ken Norman|1964|nba:80|P
Ken Rohloff|1939|nba:78011|P
Ken Sailors|1921|nba:78051|P
Ken Wilburn|1944|nba:78524|P
Kendric Davis|1999|nba:1630660|P
Kennard Winchester|1966|nba:78589|P
Kennedy McIntosh|1949|nba:77540|P
Kenny Battle|1964|nba:76123|P
Kenny Carr|1955|nba:76350|P
Kenny Dennard|1958|nba:76556|P
Kenny Gattison|1964|nba:930|P
Kenny Hasbrouck|1986|nba:202238|P
Kenny Higgs|1955|nba:77021|P
Kenny Natt|1958|nba:77692|P
Kenny Payne|1966|nba:77822|P
Kenny Rollins|1923|nba:78012|P
Kenny Smith|1965|nba:181|P
Kenny Walker|1964|nba:78440|P
Kenny Williams|1969|nba:78555|P
Kenny Wooten|1998|nba:1629624|P
Kent Benson|1954|nba:76154|P
Kenton Edelin|1962|nba:76637|P
Kermit Washington|1951|nba:78467|P
Keshawn Justice|1999|nba:1641864|P
Kevin Brooks|1969|nba:76265|P
Kevin Duckworth|1964|nba:404|P
Kevin Gamble|1965|nba:333|P
Kevin Grevey|1953|nba:76887|P
Kevin Henderson|1964|nba:76994|P
Kevin Johnson|1966|nba:134|P
Kevin Kunnert|1951|nba:77323|P
Kevin Loder|1959|nba:77401|P
Kevin Loughery|1940|nba:77411|P
Kevin Lynch|1968|nba:77426|P
Kevin Obanor|1999|nba:1641893|P
Kevin Porter|1950|nba:77876|P
Kevin Restani|1951|nba:77944|P
Kevin Salvadori|1970|nba:1089|P
Kevin Stacom|1951|nba:78237|P
Kevin Thompson|1971|nba:78329|P
Kevin Williams|1961|nba:78556|P
Keylan Boone|2000|nba:1643394|P
Keyshawn Bryant|1999|nba:1641990|P
Khalid Reeves|1972|nba:234|P
Kiki VanDeWeghe|1958|nba:78404|P
Kim Anderson|1955|nba:76041|P
Kim Hughes|1952|nba:77078|P
Kiwane Garris|1974|nba:1619|P
Kleggie Hermsen|1923|nba:77007|P
Kobe Johnson|2003|nba:1642937|P
Korleone Young|1978|nba:1748|P
Kurk Lee|1967|nba:77362|P
Kurt Nimphius|1958|nba:77719|P
Kyle Macy|1957|nba:77438|P
Kyle Mangas|1999|nba:1630667|P
Kyler Edwards|1999|nba:1631266|P
LJ Figueroa|1998|nba:1630835|P
LaBradford Smith|1969|nba:78194|P
LaRue Martin|1950|nba:77475|P
LaSalle Thompson|1961|nba:78|P
Lamar Green|1947|nba:600011|P
Lamont Butler|2002|nba:1642966|P
Lamont Strothers|1968|nba:78273|P
Lanard Copeland|1965|nba:76448|P
Lancaster Gordon|1962|nba:76834|P
Lance Blanks|1966|nba:76183|P
Landers Nolley II|2000|nba:1641805|P
Larry Cannon|1947|nba:76339|P
Larry Comley|1939|nba:76427|P
Larry Costello|1931|nba:76454|P
Larry Demic|1957|nba:76553|P
Larry Fogle|1953|nba:76728|P
Larry Foust|1928|nba:76744|P
Larry Friend|1935|nba:76758|P
Larry Hennessy|1929|nba:76998|P
Larry Jones|1942|nba:77200|P
Larry Kenon|1952|nba:77246|P
Larry Krystkowiak|1964|nba:1474|P
Larry McNeill|1951|nba:77561|P
Larry Micheaux|1960|nba:77588|P
Larry Mikan|1948|nba:77591|P
Larry Moffett|1954|nba:77621|P
Larry Nance|1959|nba:77685|P
Larry Smith|1958|nba:78195|P
Larry Spriggs|1959|nba:78233|P
Larry Steele|1949|nba:78245|P
Larry Stewart|1969|nba:1125|P
Larry Sykes|1973|nba:1132|P
Larry Wright|1954|nba:78623|P
Latrell Wrightsell Jr.|2002|nba:1643767|P
Lawrence Boston|1956|nba:76212|P
Lawrence Moten|1972|nba:734|P
LeRoy Ellis|1940|nba:76663|P
Ledell Eackles|1966|nba:289|P
Lee Hyun-jung|2000|nba:1643876|P
Lee Knorek|1921|nba:77291|P
Lee Robbins|1922|nba:77972|P
Lee Shaffer|1939|nba:78121|P
Lee Winfield|1947|nba:78592|P
Len Chappell|1941|nba:76382|P
Len Elmore|1952|nba:600010|P
Len Kosmalski|1951|nba:77302|P
Lennie Rosenbluth|1933|nba:78018|P
Lenny Wilkens|1937|nba:78530|P
Leo Barnhorst|1924|nba:76110|P
Leo Gottlieb|1920|nba:76836|P
Leo Klier|1923|nba:77283|P
Leo Mogus|1921|nba:77622|P
Leo Rautins|1960|nba:77916|P
Leon Benbow|1950|nba:76146|P
Leon Brown|1919|nba:76278|P
Leon Douglas|1954|nba:76590|P
Leon Wood|1962|nba:78611|P
Leonard Gray|1951|nba:76860|P
Leonard Taylor|1966|nba:78301|P
Leroy Chollet|1925|nba:76391|P
Leroy Combs|1961|nba:76425|P
Les Hunter|1942|nba:77084|P
Les Jepsen|1967|nba:77129|P
Les Pugh|1923|nba:77888|P
Lester Conner|1959|nba:76431|P
Levi Fontaine|1948|nba:76731|P
Lew Hitch|1929|nba:77032|P
Lewis Brown|1955|nba:76279|P
Lewis Lloyd|1959|nba:77395|P
Lindsay Hairston|1951|nba:76917|P
Linton Townes|1959|nba:78364|P
Lionel Hollins|1953|nba:77043|P
Lionel Simmons|1968|nba:1489|P
Litterial Green|1970|nba:1036|P
Lloyd Neal|1950|nba:77696|P
Lloyd Walton|1953|nba:78449|P
Lonnie Eggleston|1918|nba:76648|P
Lonnie Shelton|1955|nba:78133|P
Lorenzo Charles|1963|nba:76384|P
Lou Hudson|1944|nba:77074|P
Lou Roe|1972|nba:691|P
Lou Spicer|1922|nba:78230|P
Louie Dampier|1944|nba:76499|P
Louie Nelson|1951|nba:77701|P
Louis Orr|1958|nba:77770|P
Lucious Jackson|1941|nba:77103|P
Lucius Allen|1947|nba:76027|P
Luther Green|1946|nba:76872|P
M. L. Carr|1951|nba:76351|P
MaCio Teague|1997|nba:1630617|P
Mack Calvin|1947|nba:76336|P
Makur Maker|2000|nba:1630588|P
Mal Graham|1945|nba:76843|P
Malcolm Mackey|1970|nba:1635|P
Malik Ellison|1996|nba:1630707|P
Malik Sealy|1970|nba:907|P
Manute Bol|1962|nba:76195|P
Marc Iavaroni|1956|nba:77092|P
Marcus Bingham Jr.|2000|nba:1631234|P
Marcus Brown|1974|nba:992|P
Marcus Domask|2000|nba:1642452|P
Marcus Foster|1995|nba:1630837|P
Marcus Mann|1973|nba:986|P
Marcus Zegarowski|1998|nba:1630681|P
Mark Acres|1962|nba:76009|P
Mark Aguirre|1959|nba:76016|P
Mark Armstrong|2004|nba:1642378|P
Mark Baker|1969|nba:1858|P
Mark Eaton|1957|nba:76631|P
Mark Jones|1961|nba:90000|P
Mark McNamara|1959|nba:77558|P
Mark Minor|1950|nba:77612|P
Mark Price|1964|nba:899|P
Mark West|1960|nba:770|P
Mark Workman|1930|nba:78616|P
Marko Milič|1977|nba:1527|P
Marlon Garnett|1975|nba:1831|P
Marlon Maxey|1969|nba:77486|P
Marlon Taylor|1997|nba:1630260|P
Marquel Sutton|2003|nba:1643806|P
Marqus Blakely|1988|nba:202392|P
Martin Müürsepp|1974|nba:982|P
Marty Byrnes|1956|nba:76321|P
Marvin Webster|1952|nba:78481|P
Matt Coleman|1998|nba:1630645|P
Matt Guokas|1915|nba:76909|P
Matt Guokas|1944|nba:76908|P
Matt Lewis|1998|nba:1630665|P
Matt Othick|1969|nba:77777|P
Matt Wenstrom|1970|nba:78492|P
Matt Zunic|1919|nba:78650|P
Maurice Cheeks|1956|nba:76385|P
Maurice King|1934|nba:77272|P
Maurice Lucas|1952|nba:77420|P
Maurice Martin|1964|nba:77476|P
Maurice Stokes|1933|nba:600016|P
Max Abmas|2001|nba:1630546|P
Max Fiedler|2001|nba:1642499|P
Max Heidegger|1997|nba:1641972|P
Max Zaslofsky|1925|nba:78638|P
McKinley Singleton|1961|nba:78162|P
Med Park|1933|nba:77799|P
Mel Counts|1941|nba:76458|P
Mel Hutchins|1928|nba:77089|P
Mel Peterson|1938|nba:77842|P
Mel Thurston|1919|nba:78340|P
Melvin Booker|1972|nba:511|P
Melvin Turpin|1960|nba:78386|P
Michael Ansley|1967|nba:76050|P
Michael Brooks|1958|nba:76266|P
Michael Cage|1962|nba:262|P
Michael Devoe|1999|nba:1631238|P
Michael Smith|1965|nba:78197|P
Micheal Ray Richardson|1955|nba:77952|P
Micheal Williams|1966|nba:52|P
Mickey Dillard|1958|nba:76569|P
Mickey Rottner|1919|nba:78024|P
Mike Bantom|1951|nba:76095|P
Mike Bytzura|1922|nba:76323|P
Mike Champion|1964|nba:76378|P
Mike Davis|1946|nba:76531|P
Mike Evans|1955|nba:76686|P
Mike Gale|1950|nba:76771|P
Mike Gibson|1960|nba:76810|P
Mike Gminski|1959|nba:76826|P
Mike Green|1951|nba:76873|P
Mike Harper|1957|nba:76954|P
Mike Iuzzolino|1968|nba:77098|P
Mike Kearns|1929|nba:77230|P
Mike Lynn|1945|nba:77427|P
Mike Macaluso|1951|nba:77428|P
Mike McCarron|1922|nba:77503|P
Mike McGee|1959|nba:77530|P
Mike Morrison|1967|nba:77649|P
Mike Newlin|1949|nba:77710|P
Mike Niles|1955|nba:77718|P
Mike Novak|1915|nba:77736|P
Mike O'Koren|1958|nba:77754|P
Mike O'Neill|1928|nba:77767|P
Mike Peplowski|1970|nba:46|P
Mike Price|1948|nba:77884|P
Mike Ratliff|1951|nba:77915|P
Mike Riordan|1945|nba:77966|P
Mike Sanders|1960|nba:78059|P
Mike Silliman|1944|nba:78152|P
Mike Smrek|1962|nba:1091|P
Mike Sojourner|1953|nba:78217|P
Mike Williams|1963|nba:78558|P
Miles Simon|1975|nba:1750|P
Miller Kopp|1998|nba:1642046|P
Milo Komenich|1920|nba:77296|P
Milos Uzan|2002|nba:1642870|P
Milt Schoon|1922|nba:78089|P
Milt Williams|1945|nba:78560|P
Milton Wagner|1963|nba:78429|P
Mirsad Türkcan|1976|nba:1726|P
Mitch Ballock|1998|nba:1630642|P
Mitchell Wiggins|1959|nba:78523|P
Mo Howard|1954|nba:77067|P
Mo Layton|1948|nba:77350|P
Moe Barr|1944|nba:76113|P
Moe Becker|1917|nba:76137|P
Moe Radovich|1929|nba:77900|P
Mojave King|2002|nba:1631340|P
Monte Towe|1953|nba:78361|P
Monti Davis|1958|nba:76520|P
Morlon Wiley|1966|nba:78528|P
Moses Malone|1955|nba:77449|P
Moses Wood|1999|nba:1642473|P
Murray Mitchell|1923|nba:77616|P
Murray Wier|1926|nba:78521|P
Mychal Thompson|1955|nba:78331|P
Myer Skoog|1926|nba:78169|P
Myles Patrick|1954|nba:77808|P
Myron Brown|1969|nba:76277|P
Myron Jackson|1964|nba:77105|P
Nat Militzok|1923|nba:77598|P
Nate Archibald|1948|nba:76054|P
Nate Blackwell|1965|nba:76179|P
Nate Bowman|1943|nba:76219|P
Nate Driggers|1973|nba:1041|P
Nate Hawthorne|1951|nba:76978|P
Nate Johnson|2003|nba:1643992|P
Nate Johnston|1966|nba:77170|P
Nate Pierre-Louis|1998|nba:1630321|P
Nate Renfro|1996|nba:1630317|P
Nate Sestina|1997|nba:1630276|P
Nate Thurmond|1941|nba:600001|P
Nathaniel Clifton|1922|nba:76404|P
Neal Walk|1948|nba:78432|P
Ned Endress|1918|nba:76669|P
Negele Knight|1967|nba:1861|P
Neil Johnson|1943|nba:77161|P
Neil Johnston|1929|nba:77169|P
Nelson Bobb|1924|nba:76190|P
Nick Jones|1945|nba:77195|P
Nick Mantis|1935|nba:77457|P
Nick Muszynski|1998|nba:1642697|P
Nick Ongenda|2000|nba:1641861|P
Nick Shaback|1918|nba:78118|P
Nick Vanos|1963|nba:78407|P
Nick Weatherspoon|1950|nba:78475|P
Nikita Wilson|1964|nba:78582|P
Nikola Đurišić|2004|nba:1642365|P
Nimari Burnett|2001|nba:1643718|P
Nino Johnson|1993|nba:1629379|P
Noah Kirkwood|1999|nba:1631452|P
Noble Jorgensen|1925|nba:77212|P
Nojel Eastern|1999|nba:1630705|P
Norm Baker|1923|nba:76089|P
Norm Cook|1955|nba:76437|P
Norm Grekin|1930|nba:76886|P
Norm Mager|1926|nba:77441|P
Norm Nixon|1955|nba:77721|P
Norm Stewart|1935|nba:78256|P
Norm Swanson|1930|nba:78284|P
Norm Van Lier|1947|nba:78406|P
Norman Black|1957|nba:76174|P
Normie Glick|1927|nba:76823|P
Norris Coleman|1961|nba:76415|P
Norton Barnhill|1953|nba:76109|P
Nuni Omot|1994|nba:1629245|P
Obadiah Noel|1999|nba:1630750|P
Odie Spears|1925|nba:78225|P
Odis Allison|1949|nba:76029|P
Oliver Mack|1957|nba:77432|P
Oliver Robinson|1960|nba:77994|P
Ollie Johnson|1949|nba:77162|P
Omari Moore|2000|nba:1641760|P
Orlando Graham|1965|nba:76841|P
Oscar Robertson|1938|nba:600015|P
Ossie Schectman|1919|nba:78078|P
Otega Oweh|2003|nba:1642923|P
Otis Birdsong|1955|nba:76170|P
Otis Howard|1956|nba:77069|P
Otis Smith|1964|nba:78198|P
Otto Moore|1946|nba:77636|P
Otto Schnellbacher|1923|nba:78085|P
Owen Wells|1950|nba:78488|P
Ozell Jones|1960|nba:77191|P
Pace Mannion|1960|nba:77456|P
Pat Cummings|1956|nba:76483|P
Pat Dunn|1931|nba:76617|P
Pat Frink|1945|nba:76759|P
Patrick Eddie|1967|nba:76635|P
Patrick Gardner|1999|nba:1641918|P
Paul Arizin|1928|nba:76056|P
Paul Cloyd|1920|nba:76407|P
Paul Dawkins|1957|nba:76541|P
Paul Gordon|1927|nba:76835|P
Paul Graham|1967|nba:76842|P
Paul Griffin|1954|nba:76889|P
Paul Hogue|1940|nba:77038|P
Paul Huston|1925|nba:77088|P
Paul Long|1944|nba:77406|P
Paul McCracken|1950|nba:77517|P
Paul Mokeski|1957|nba:77623|P
Paul Neumann|1938|nba:77706|P
Paul Noel|1924|nba:77723|P
Paul Nolen|1929|nba:77725|P
Paul Pressey|1958|nba:77879|P
Paul Ruffner|1948|nba:78039|P
Paul Seymour|1928|nba:78117|P
Paul Stovall|1948|nba:78267|P
Paul Walther|1927|nba:78447|P
Paul Westphal|1950|nba:78500|P
Perry Moss|1958|nba:77654|P
Perry Warbington|1952|nba:78454|P
Perry Young|1963|nba:78635|P
Pete Brennan|1936|nba:76245|P
Pete Chilcutt|1968|nba:432|P
Pete Cross|1948|nba:76477|P
Pete Darcey|1930|nba:76506|P
Pete Lalich|1920|nba:77329|P
Pete Maravich|1947|nba:77459|P
Pete Myers|1963|nba:939|P
Pete Williams|1965|nba:78566|P
Peter Aluma|1973|nba:1824|P
Peter Thibeaux|1961|nba:78311|P
Peter Verhoeven|1959|nba:78414|P
Petey Rosenberg|1918|nba:78017|P
Phil Bond|1954|nba:76198|P
Phil Chenier|1950|nba:76386|P
Phil Farbman|1924|nba:76692|P
Phil Ford|1956|nba:76736|P
Phil Hankinson|1951|nba:76936|P
Phil Hicks|1953|nba:77017|P
Phil Hubbard|1956|nba:77071|P
Phil Jackson|1945|nba:77106|P
Phil Lumpkin|1951|nba:77424|P
Phil Martin|1928|nba:77477|P
Phil Rollins|1934|nba:78013|P
Phil Sellers|1953|nba:78111|P
Phil Smith|1952|nba:78199|P
Phil Walker|1956|nba:78441|P
Phil Zevenbergen|1964|nba:78644|P
Philip Alston|2001|nba:1642521|P
Plummer Lott|1945|nba:77410|P
Pooh Richardson|1966|nba:71|P
Pop Goodwin|1920|nba:76833|P
Porter Meriwether|1940|nba:77583|P
Predrag Danilović|1970|nba:390|P
Press Maravich|1915|nba:77458|P
Price Brookfield|1920|nba:76264|P
Priest Lauderdale|1973|nba:968|P
Purvis Short|1957|nba:78139|P
Quincy Guerrier|1999|nba:1630663|P
Quintin Dailey|1961|nba:76497|P
Quinton Rose|1998|nba:1629051|P
RJ Luis Jr.|2002|nba:1642961|P
Radisav Ćurčić|1965|nba:76488|P
RaeQuan Battle|2001|nba:1642446|P
Rafael Addison|1964|nba:912|P
Ralph Beard|1927|nba:76131|P
Ralph Davis|1938|nba:76532|P
Ralph Drollinger|1954|nba:76604|P
Ralph Hamilton|1921|nba:76927|P
Ralph Jackson|1962|nba:77107|P
Ralph Lewis|1963|nba:77383|P
Ralph O'Brien|1928|nba:77743|P
Ralph Ogden|1948|nba:77748|P
Ralph Polson|1929|nba:77868|P
Ralph Sampson|1960|nba:78055|P
Ralph Siewert|1923|nba:78148|P
Ralph Simpson|1949|nba:78157|P
Ralph Wells|1940|nba:78489|P
Randell Jackson|1976|nba:1872|P
Randolph Childress|1972|nba:719|P
Randolph Keys|1966|nba:705|P
Randy Breuer|1960|nba:76247|P
Randy Denton|1949|nba:76558|P
Randy Smith|1948|nba:78200|P
Randy White|1967|nba:1839|P
Randy Wittman|1959|nba:1456|P
Rashaun Agee|2000|nba:1643772|P
Rastko Cvetković|1970|nba:687|P
Ray Blume|1958|nba:76189|P
Ray Corley|1928|nba:76452|P
Ray Ellefson|1927|nba:76655|P
Ray Epps|1956|nba:76678|P
Ray Felix|1930|nba:76704|P
Ray Kuka|1922|nba:77322|P
Ray Owes|1972|nba:1077|P
Ray Radziszewski|1935|nba:77901|P
Ray Ragelis|1928|nba:77902|P
Ray Ramsey|1921|nba:77908|P
Ray Scott|1938|nba:78100|P
Ray Tolbert|1958|nba:78348|P
Ray Wertis|1922|nba:78494|P
Rayshaun Hammonds|1998|nba:1630262|P
Red Davis|1932|nba:76524|P
Red Dehnert|1924|nba:76548|P
Red Holzman|1920|nba:77050|P
Red Mihalik|1916|nba:77589|P
Red Morrison|1932|nba:77648|P
Red Owens|1925|nba:77783|P
Red Rocha|1923|nba:77999|P
Red Wallace|1918|nba:78443|P
Reggie Carter|1957|nba:76360|P
Reggie Geary|1973|nba:1002|P
Reggie Hanson|1968|nba:1682|P
Reggie Harding|1942|nba:76945|P
Reggie Johnson|1957|nba:77163|P
Reggie Jordan|1969|nba:674|P
Reggie King|1957|nba:77273|P
Reggie Lewis|1965|nba:77384|P
Reggie Smith|1970|nba:78201|P
Reggie Theus|1957|nba:78310|P
Reggie Williams|1964|nba:199|P
Reid Travis|1995|nba:1630687|P
Rex Chapman|1967|nba:364|P
Rex Morgan|1948|nba:77641|P
Rex Walters|1970|nba:777|P
Rich Eichhorst|1933|nba:76651|P
Rich Jones|1946|nba:77192|P
Rich Kelley|1953|nba:77235|P
Rich King|1969|nba:1101|P
Rich Laurel|1954|nba:77344|P
Rich Manning|1970|nba:316|P
Rich Yonakor|1958|nba:78632|P
Richard Anderson|1960|nba:76045|P
Richard Coffey|1965|nba:76410|P
Richard Dumas|1969|nba:30|P
Richard Morton|1966|nba:77652|P
Richard Petruška|1969|nba:77846|P
Richard Rellford|1964|nba:77939|P
Richard Rinaldi|1949|nba:77965|P
Richard Washington|1955|nba:78468|P
Richie Guerin|1932|nba:76902|P
Richie Niemiera|1921|nba:77717|P
Richie Regan|1930|nba:77932|P
Rick Adelman|1946|nba:76015|P
Rick Barry|1944|nba:600013|P
Rick Calloway|1966|nba:76334|P
Rick Mahorn|1958|nba:328|P
Rick Roberson|1947|nba:77973|P
Rick Robey|1956|nba:77984|P
Rick Weitzman|1946|nba:78486|P
Rick Wilson|1956|nba:78583|P
Rickey Brown|1958|nba:76283|P
Rickey Green|1954|nba:76874|P
Rickey Williams|1957|nba:78563|P
Ricky Blanton|1966|nba:76184|P
Ricky Grace|1966|nba:76839|P
Ricky Marsh|1954|nba:77465|P
Ricky Sobers|1953|nba:78215|P
Ricky Wilson|1964|nba:78584|P
Rienk Mast|2001|nba:1643792|P
Rik Smits|1966|nba:22|P
Rob Williams|1961|nba:78565|P
Robert Baker|1998|nba:1630312|P
Robert Churchwell|1972|nba:928|P
Robert Hawkins|1954|nba:76975|P
Robert Parish|1953|nba:305|P
Robert Reid|1955|nba:77936|P
Robert Rose|1964|nba:78016|P
Robert Vaden|1985|nba:201987|P
Robert Werdann|1970|nba:438|P
Robin Jones|1954|nba:77194|P
Rock Lee|1955|nba:77363|P
Rod Derline|1952|nba:76559|P
Rod Foster|1960|nba:76742|P
Rod Hundley|1934|nba:77082|P
Rod Knowles|1946|nba:77293|P
Rod Thorn|1941|nba:78335|P
Rodney McCray|1961|nba:1622|P
Rodrick Rhodes|1973|nba:1518|P
Roger Burkman|1958|nba:76304|P
Roger Jorgensen|1920|nba:77213|P
Roger Strickland|1940|nba:78270|P
Roland Taylor|1946|nba:78302|P
Roland West|1944|nba:78499|P
Rolando Blackman|1959|nba:76176|P
Rollen Hans|1931|nba:76939|P
Romaro Gill|1994|nba:1630265|P
Romeo Weems|2001|nba:1630651|P
Ron Behagen|1951|nba:76140|P
Ron Bonham|1942|nba:76201|P
Ron Boone|1946|nba:76204|P
Ron Brewer|1955|nba:76249|P
Ron Feiereisel|1931|nba:76701|P
Ron Lee|1952|nba:77364|P
Ron Livingstone|1925|nba:77392|P
Ron Riley|1950|nba:77964|P
Ron Watts|1943|nba:78474|P
Ronnie Lester|1959|nba:77373|P
Ronnie MacGilvray|1930|nba:77430|P
Ronnie Shavlik|1933|nba:78128|P
Rony Seikaly|1965|nba:938|P
Rory Sparrow|1958|nba:600009|P
Roy Hinson|1961|nba:77030|P
Roy Hurley|1922|nba:77086|P
Roy Tarpley|1964|nba:78293|P
Rudy LaRusso|1937|nba:77340|P
Rudy Tomjanovich|1948|nba:78350|P
Rudy White|1953|nba:78513|P
Rumeal Robinson|1966|nba:716|P
Russ Lee|1950|nba:77365|P
Russ Schoene|1960|nba:78087|P
Russell Cross|1961|nba:76478|P
Sacha Killeya-Jones|1998|nba:1630248|P
Saint Thomas|2003|nba:1643148|P
Saliou Niang|2004|nba:1643008|P
Sam Bowie|1961|nba:76217|P
Sam Jones|1933|nba:77196|P
Sam Lacey|1948|nba:77326|P
Sam Peek|1999|nba:1642071|P
Sam Sibert|1949|nba:78144|P
Sam Vincent|1963|nba:78417|P
Satch Sanders|1938|nba:78060|P
Scooter McCray|1960|nba:77518|P
Scott Hastings|1960|nba:76968|P
Scott May|1954|nba:77490|P
Scott Skiles|1964|nba:101|P
Scott Wedman|1952|nba:78482|P
Scottie Lindsey|1996|nba:1629204|P
Sean East II|1999|nba:1642398|P
Sean Higgins|1968|nba:925|P
Sedale Threatt|1961|nba:9|P
Sedric Toney|1962|nba:78352|P
Sergei Bazarevich|1965|nba:76128|P
Setric Millner Jr.|2000|nba:1641982|P
Shareef O'Neal|2000|nba:1631202|P
Sharone Wright|1973|nba:412|P
Shea Seals|1975|nba:1578|P
Shelton Jones|1966|nba:2652|P
Sherell Ford|1972|nba:726|P
Sherwin Raiken|1928|nba:77903|P
Sidney Moncrief|1957|nba:77626|P
Sidney Wicks|1949|nba:78520|P
Sihugo Green|1933|nba:76877|P
Simisola Shittu|1999|nba:1629679|P
Sir'Jabari Rice|1998|nba:1641811|P
Skippy Whitaker|1930|nba:78506|P
Slater Martin|1925|nba:77480|P
Sleepy Floyd|1960|nba:76726|P
Slick Watts|1951|nba:78473|P
Souley Boum|1999|nba:1641859|P
Spencer Haywood|1949|nba:76981|P
Spud Webb|1963|nba:892|P
Stacey Arceneaux|1936|nba:76053|P
Stan Kimbrough|1966|nba:77261|P
Stan Miasek|1924|nba:77587|P
Stan Washington|1952|nba:78470|P
Stanley Jackson|1970|nba:77109|P
Stanley Roberts|1970|nba:914|P
Stephen Thompson|1968|nba:78333|P
Steve Bardo|1968|nba:76097|P
Steve Bracey|1950|nba:76226|P
Steve Bucknall|1966|nba:76294|P
Steve Burtt Sr.|1962|nba:76316|P
Steve Downing|1950|nba:76594|P
Steve Hamilton|1935|nba:76929|P
Steve Hayes|1955|nba:76980|P
Steve Johnson|1957|nba:77134|P
Steve Kuberski|1947|nba:77316|P
Steve Mix|1947|nba:77618|P
Steve Scheffler|1967|nba:88|P
Steve Settle III|2001|nba:1643121|P
Steve Sheppard|1954|nba:78135|P
Steve Stipanovich|1960|nba:78257|P
Stojko Vranković|1964|nba:1037|P
Stu Lantz|1946|nba:77338|P
Stuart Gray|1963|nba:76861|P
Swen Nater|1950|nba:77689|P
Taevion Kinsey|2000|nba:1641795|P
Taran Armstrong|2002|nba:1642379|P
Tarik Phillip|1993|nba:1629341|P
Tate Armstrong|1955|nba:76059|P
Tate George|1968|nba:76801|P
Taylor Funk|1997|nba:1641917|P
Ted Luckenbill|1939|nba:77421|P
Terence Stansbury|1961|nba:78241|P
Terrell Brown Jr.|1998|nba:1631474|P
Terrence Hargrove Jr.|2001|nba:1643075|P
Terrico White|1990|nba:202358|P
Terry Crosby|1957|nba:76475|P
Terry Cummings|1961|nba:187|P
Terry Dehere|1971|nba:143|P
Terry Duerod|1956|nba:76608|P
Terry Tyler|1956|nba:78390|P
Tevian Jones|2000|nba:1641856|P
Thales McReynolds|1943|nba:77566|P
Tito Horford|1966|nba:77057|P
Toby Bailey|1975|nba:1753|P
Toby Kimball|1942|nba:77259|P
Tom Boerwinkle|1945|nba:76192|P
Tom Boswell|1953|nba:76213|P
Tom Chambers|1959|nba:1472|P
Tom Heinsohn|1934|nba:76988|P
Tom Henderson|1952|nba:76996|P
Tom Kelly|1924|nba:77238|P
Tom LaGarde|1955|nba:77328|P
Tom McMillen|1952|nba:77553|P
Tom Scheffler|1954|nba:78080|P
Tom Sewell|1962|nba:78116|P
Tom Thacker|1939|nba:78309|P
Tom Van Arsdale|1943|nba:78399|P
Tommy Burleson|1952|nba:76305|P
Tommy Kearns|1936|nba:77231|P
Tommy Kuhse|1998|nba:1631339|P
Tommy O'Keefe|1928|nba:77753|P
Tony Brown|1960|nba:76268|P
Tony Campbell|1962|nba:76338|P
Tony Gaffney|1984|nba:202070|P
Tony Harris|1970|nba:76961|P
Tony Jackson|1958|nba:77100|P
Tony Lavelli|1926|nba:77346|P
Tony Price|1957|nba:77882|P
Tony Windis|1933|nba:78590|P
Tracy Moore|1965|nba:929|P
Travis Mays|1968|nba:77496|P
Trent Tucker|1959|nba:78375|P
Trevion Williams|2000|nba:1630652|P
Trevon Bluiett|1994|nba:1629129|P
Trevor Winter|1974|nba:1868|P
Trey Kaufman-Renn|2002|nba:1643626|P
Troy Baxter|1996|nba:1630844|P
Truck Robinson|1951|nba:77993|P
Tucker DeVries|2002|nba:1643620|P
Tyler Polley|1999|nba:1642552|P
Tyrese Samuel|2000|nba:1642487|P
Tyson Wheeler|1975|nba:1755|P
Uwe Blab|1962|nba:76172|P
Vern Fleming|1962|nba:313|P
Vern Gardner|1925|nba:76779|P
Vern Mikkelsen|1928|nba:77593|P
Viktor Lakhin|2001|nba:1642940|P
Vince Boryla|1927|nba:76210|P
Vincent Valerio-Bodon|2001|nba:1641941|P
Vinnie Johnson|1956|nba:77167|P
Wali Jones|1942|nba:77198|P
Walker Russell|1960|nba:78048|P
Wallace Jones|1926|nba:77199|P
Wally Osterkorn|1928|nba:77775|P
Wally Walker|1954|nba:78442|P
Walt Bellamy|1939|nba:76144|P
Walt Davis|1931|nba:76536|P
Walt Frazier|1945|nba:76750|P
Walt Hazzard|1942|nba:76983|P
Walt Kirk|1924|nba:77278|P
Walt Miller|1915|nba:77604|P
Walt Wesley|1945|nba:78495|P
Walter Berry|1964|nba:76158|P
Walter Bond|1969|nba:1603|P
Walter Davis|1954|nba:1453|P
Walter Dukes|1930|nba:76611|P
Walter Palmer|1968|nba:77794|P
Warren Washington|2000|nba:1642514|P
Wayman Britt|1952|nba:76259|P
Wayman Tisdale|1964|nba:47|P
Wayne Cooper|1956|nba:76441|P
Wayne Embry|1937|nba:76668|P
Wayne Kreklow|1957|nba:77312|P
Wayne Stevens|1936|nba:78252|P
Wes Matthews|1959|nba:77484|P
Wes Unseld|1946|nba:78392|P
Whitey Bell|1932|nba:76143|P
Wibs Kautz|1915|nba:77228|P
Wilbert Frazier|1942|nba:76751|P
Will Richardson|1999|nba:1642019|P
William Bedford|1963|nba:76138|P
Willie Anderson|1967|nba:335|P
Willie Burton|1968|nba:416|P
Willie Somerset|1942|nba:78219|P
Willie Wise|1947|nba:78602|P
Willis Reed|1942|nba:77929|P
Wilson Washington|1955|nba:78471|P
Wilt Chamberlain|1936|nba:76375|P
Win Wilfong|1933|nba:78529|P
Winford Boynes|1957|nba:76225|P
Winston Bennett|1965|nba:76152|P
Winston Crite|1965|nba:76472|P
World B. Free|1953|nba:76753|P
Worthy Patterson|1931|nba:77814|P
Xavier McDaniel|1963|nba:1365|P
Yinka Dare|1972|nba:212|P
Yoeli Childs|1998|nba:1630213|P
Yvon Joseph|1957|nba:77214|P
Zach Freemantle|2000|nba:1643021|P
Zaid Abdul-Aziz|1946|nba:76002|P
Zeke Mayo|2002|nba:1643083|P
Zelmo Beaty|1939|nba:76133|P
Šarūnas Marčiulionis|1964|nba:36|P
Žarko Paspalj|1966|nba:1097|P
Nate Duncan||item:1588|M
Ben Taylor||item:1440|M
Jackson Gatlin||item:1583|M
Danny Leroux||item:1588|M
Chuck Walter||item:1590|M
Joe Vardon||item:217|M
Eric Woodyard||item:245|M
Owen Pence||item:667|M
Myles Ehrlich||item:667|M
Derek Rucker||item:243|M
Luke Paul||https://africa.espn.com/nbl/story/_/id/50076457/nbl-point-guard-cairns-taipans-luke-paul-commits-duke-blue-devils-2027-2028|Y
Dan Favale||item:1589|M
Matt Kolsky||item:1463|M
Wes Goldberg||item:1464|M
Adam Mares||item:1431|M
Nekias Duncan||item:1399|M
Sam Vecenie||item:1424|M
Henry Abbott||item:1591|M
Yossi Gozlan||item:1587|M
Grant Hughes||item:1589|M
Sam Quinn||item:1587|M
Mo Dakhil||item:1544|M
Jason Timpf||item:1528|M
Jared Dubin||item:1478|M
Madison Moore||item:1154|M
Mike Shearer||item:1464|M
Jon Krawczynski||item:1521|M
Brandon Scott||item:675|M
Michael Connor||item:1447|M
Daniel Li||item:1493|M
David Thorpe||item:1172|M
Casey Viera||item:1573|M
Devin Brown (host)||item:1573|M
Jim Souhan||item:1521|M
Tom Haberstroh||item:1542|M
Rob Mahoney||item:683|M
Amin Elhassan||item:1542|M
Kylen Mills||item:597|M
Anthony Mayes||item:1538|M
Dave DuFour||item:1360|M
J. Kyle Mann||item:1082|M
Joanna Robinson||item:185|M
Reginald Adetula||item:583|M
Matt Moore||item:1478|M
Tyler Britton||item:1086|M
Justin Verrier||item:446|M
Jovan Buha||item:1202|M
Fred Katz||item:1535|M
Anthony Slater||item:233|M
Marc Stein||item:635|M
Michael Shapiro||item:1583|M
Michael Pina||item:209|M
Keith Smith (writer)||item:1207|M
Caitlin Cooper||item:1104|M
Greg Finberg||item:1388|M
Lucas Kaplan||item:1099|M
Mike Richman||item:1103|M
Noa Dalzell||item:664|M
Kostya Medvedovsky||item:412|M
Blake Murphy||item:369|M
Bryan Toporek||item:1152|M
Bryce Simon||item:1063|M
Samson Folk||item:1110|M
Chris Fedor||item:392|M
Grant Liffmann||item:1064|M
Chris Herrington||item:385|M
Jordan Dyer||item:1225|M
Ben Golliver||item:671|M
Steve Terry||item:1519|M
Luke Adams||item:1490|M
Kyle Theige||item:1091|M
Dieter Kurtenbach||item:1404|M
Rob Flom||item:1111|M
David Locke||item:103|M
Michael Scotto||item:1085|M
Adam Finkelstein||item:1067|M
Frank Madden||item:644|M
Kirk Henderson||item:1090|M
Matthew Tynan||item:1124|M
Derek Bodner||item:107|M
Andrew Claudio||item:1101|M
Sam Cooper||item:1095|M
Will Gottlieb||item:1448|M
Christian Clark||item:375|M
Dan Feldman||item:663|M
James Plowright||item:94|M
Lazarus Jackson||item:1107|M
Caleb Wilson (writer)||item:643|M
Es Baraheni||item:1065|M
Mark Titus||item:1080|M
Seth Partnow||item:1208|M
Joe Mussatto||item:381|M
Mort Jensen||item:1138|M
James Edwards III||item:389|M
Keith Parish||item:1089|M
Mike Vigil||item:1095|M
Danny Funt||item:954|M
Law Murray||item:379|M
Andrew Schlecht||item:1073|M
David Lee (writer)||item:554|M
Michael Schwartz||item:382|M
Nate Jones||item:130|M
Couper Moorhead||item:95|M
Michael McCann||item:1533|M
Dan Woike||item:1537|M
Brandon Payne||item:1532|M
Tony Xypteras||item:1102|M
Will Griffith||item:1102|M
Nick Angstadt||item:512|M
Katy Winge||item:662|M
Neil Johnson (writer)||item:408|M
Aris Barkas||item:250|M
Mike Schur||item:191|M
Yaron Weitzman||item:951|M
Jake Madison||item:1176|M
Grant Afseth||item:1178|M
Brett Siegel||item:1238|M
Chris Ryan||item:188|M
Joe House||item:188|M
Nick Maddox||item:1511|M
Roosh Williams||item:441|M
Justin Rowan||item:555|M
Jonathan Givony||item:212|M
Matt Issa||item:1233|M
Kevin Gray||item:641|M
Sean Patrick Griffin||https://seanpatrickgriffin.net/gaming-the-game-the-story-behind-the-nba-betting-scandal-and-the-gambler-who-made-it-happen/|M
Terrence Oglesby||item:1068|M
Luca Evans||item:315|M
Andy Kamenetzky||https://podcasts.apple.com/us/podcast/locked-on-lakers-daily-podcast-on-the-los-angeles-lakers/id1034379593|M
Brian Kamenetzky||https://podcasts.apple.com/us/podcast/locked-on-lakers-daily-podcast-on-the-los-angeles-lakers/id1034379593|M
Ben Strober||https://podcasts.apple.com/us/podcast/locked-on-wizards-daily-podcast-on-the-washington-wizards/id1170624505|M
Abdullah Ayubi||https://podcasts.apple.com/us/podcast/locked-on-wizards-daily-podcast-on-the-washington-wizards/id1170624505|M
Carter Rodriguez||item:555|M
Alan Hahn||item:235|M
Chao Meng||item:239|M
Ian Begley||item:1528|M
James Surowiecki||item:193|M
Andy Miller (writer)||item:233|M
Jimmy Alapag||item:1540|M
Jared Weiss||item:213|M
John Wallace (host)||item:1552|M
Cody Houdek||item:90|M
Arthur Hill||item:1170|M
Ben Beecken||item:1582|M
Chris Sacchi||item:1552|M
Dana Gauruder||item:960|M
Eli Cohen||item:1351|M
Jack Borman||item:1574|M
Jacob Kniffen||item:1093|M
Jeff Stotts||item:615|M
Logan Murdock||item:273|M
Luke Inman||item:1574|M
Nick Crain||item:1093|M
Raja Bell||item:273|M
Rory Maher||item:1035|M
Shamit Dua||item:377|M
Tayler Peterson||item:1093|M`;

/** kind|name|other spellings */
export const ORGS = `league|NBA|national basketball association
league|WNBA|
league|G League|nba g league;gleague
league|EuroLeague|euro league
league|NFL|national football league
league|MLB|major league baseball
league|NHL|
league|NCAA|
league|FIBA|
league|Philippine Basketball Association|pba
league|Unrivaled|
league|Big Ten|
org|NBPA|national basketball players association;players association;nba players association
team|Golden State Valkyries|valkyries
team|Atlanta Dream|
team|New York Liberty|liberty
team|Las Vegas Aces|aces
team|Indiana Fever|
team|Minnesota Lynx|lynx
team|Dallas Wings|
team|Washington Mystics|mystics
team|Los Angeles Sparks|la sparks
team|Phoenix Mercury|
team|Portland Fire|
team|Toronto Tempo|
team|Chicago Sky|
team|Seattle Storm|
team|Connecticut Sun|
team|Seattle SuperSonics|sonics;supersonics
team|G League Ignite|ignite
team|Sioux Falls Skyforce|
team|Lunar Owls BC|lunar owls
team|Breeze BC|breeze
team|Phantom BC|
team|Laces BC|
team|Rose BC|
team|Vinyl BC|
team|Mist BC|miss bc
team|New York Mets|mets
team|New York Yankees|yankees
team|New York Jets|
team|Los Angeles Dodgers|dodgers
team|Boston Red Sox|
team|Houston Astros|
team|Milwaukee Brewers|
team|Minnesota Twins|
team|Tampa Bay Rays|
team|New Orleans Saints|
team|Cleveland Browns|
team|Baltimore Ravens|
team|Washington Commanders|
team|Seattle Kraken|
team|Real Madrid|
team|USA Basketball|team usa
college|Kentucky Wildcats|
college|USC Trojans|
college|Miami Hurricanes|university of miami
college|Ohio State Buckeyes|ohio state
college|Illinois Fighting Illini|
college|Michigan State Spartans|michigan state
college|Michigan Wolverines|
college|Duke Blue Devils|duke
college|Florida State Seminoles|florida state
college|Florida Gators|
college|Wake Forest Demon Deacons|wake forest
college|Notre Dame Fighting Irish|notre dame
college|UConn Huskies|uconn
college|UCLA Bruins|ucla
college|BYU Cougars|byu
college|Boston College Eagles|boston college
college|Texas Tech Red Raiders|texas tech
college|Texas Longhorns|
college|Virginia Tech Hokies|virginia tech
college|North Carolina Tar Heels|north carolina
college|Penn State Nittany Lions|penn state
college|Indiana Hoosiers|hoosiers
college|Indiana State Sycamores|indiana state
college|Vanderbilt Commodores|vanderbilt
college|Villanova Wildcats|villanova
college|St. John's Red Storm|st johns
college|Alabama Crimson Tide|
college|Arizona Wildcats|
college|Kansas Jayhawks|
college|Maryland Terrapins|
college|Minnesota Golden Gophers|
college|High Point Panthers|high point
college|Texas A&M Aggies|
college|Pittsburgh Panthers|
college|Oregon Ducks|
college|Central Michigan Chippewas|central michigan
college|Santa Clara Broncos|santa clara
college|Rutgers Scarlet Knights|rutgers`;

/** The right name = spellings that mean them and nobody else, in lower case without punctuation. */
export const SPELLINGS = `philadelphia 76ers=philadelphia sixers;sixers
portland trail blazers=portland trailblazers;blazers
cleveland cavaliers=cavs
dallas mavericks=mavs
minnesota timberwolves=wolves
los angeles lakers=la lakers
oklahoma city thunder=oklahoma city;okc
golden state warriors=golden state
san antonio spurs=san antonio
new orleans pelicans=new orleans
giannis antetokounmpo=yannis adetokounmpo;giannis;the greek freak
stephen curry=steph curry;steph
shai gilgeous alexander=sga;shea gilgeous alexander
kentavious caldwell pope=kcp
luguentz dort=lou dort;lu dort
royce oneale=royce oneal
nickeil alexander walker=nikhil alexander walker;nikola alexander walker;alexander walker
yaxel lendeborg=yaxel lindeborg;yaxel lindenborg;jaxel lindeberg;jaxel lindeborg;yaxo lendenborg;yaxel lindenburg;yaxal lindenburg;yaxel lindemore;yaxa lindelborg;jaxa lendeborg;jox lindeborg;yaxel lindsey;axel lendenberg;axel lindgren;yaxel
aj dybantsa=aj debansa;aj debonce;aj debonsa;aj debonta;aj debrincat;aj debrito;aj debanza;aj devansa;aj devance;debansa
khaman maluach=kaman malawaj;kamon malawaj;kaman malawac;kamaru malawach;common malawatch;kaman malawach
joan beringer=yohan berenje;yanic berenje;johan berenje;yon berenje;jean berenger
egor demin=yegor demin;yegor joman;jaegor joman;yegor common
thomas sorber=tommy sorber
yanic konan niederhauser=yannick konan niederhauser;yannick konaniederhauser;yannick niederhauser;yannick koneiterhauser
vit krejci=veit krejci
moussa cisse=musa cisse;mustafa chum
moussa diabate=musa diabate;musa dieabate
trey murphy iii=troy murphy iii
scotty pippen jr=scottie pippen jr
mikel brown jr=mike brown jr;michael brown jr;mikael brown jr
bub carrington=bob carrington
miles mcbride=deuce mcbride;caleb mcbride
vj edgecombe=vijay edgecombe;bj edgecombe
gradey dick=grady dick
kelel ware=kalel ware;kal el ware;khalil ware
kris dunn=chris dunn
tristan da silva=da silva
sergio de larrea=sergio de la rea;sergio de la rosa;mike de la rosa
labaron philon jr=labaron philon;lebaron phylon jr;lebaron phylon;lebron phylon;lebaron filion jr
collin murray boyles=colin murray boyles;callum murray boyles;colin murray boyle
tyronn lue=ty lue;teron lue
quin snyder=quinn snyder
jamahl mosley=jamal mosley
gregg popovich=greg popovich;pop
mark daigneault=mark dagnall
mike brown=mike l brown;mike brown
mike malone=michael malone
jb bickerstaff=jb bickerstaff
tom thibodeau=tibbs
david joerger=dave joerger;dave jaeger
ime udoka=emeo duk;imeh udoka;immanuel udoka;immanuel doka
jordi fernandez=jordy fernandez
chip engelland=chip england;chip engeland
johnnie bryant=johnny bryant
darko rajakovic=darko rakovic;darko ryakovich
cheryl reeve=cheryl reeves
becky hammon=becky hammond
jon horst=john horst
james dolan=jim dolan
jeanie buss=jeannie buss
mat ishbia=matt ishbia
joshua kushner=josh kushner
gayle benson=gail benson
rafael stone=raphael stone
tim connelly=tim connolly;tim conley
tilman j fertitta=tilman fertitta
joseph tsai=joe tsai
koby altman=kobe altman
daryl morey=darryl morey
arturas karnisovas=arturas karnisovas
steve jones jr=steve jones
michael scotto=mike scotto
vince goodwill=vincent goodwill
william wesley=world wide wes
aja wilson=asia wilson
allisha gray=alicia gray
alysha clark=alicia clark
aliyah boston=aaliyah boston
breanna stewart=brianna stewart
rhyne howard=ryan howard
satou sabally=satu sabally
napheesa collier=nafisa collier
kiah stokes=kia stokes
jordin canada=jordan canada
azzi fudd=az fudd
paige bueckers=paige beckers
marina mabrey=marina mabry
dominique malonga=dominique malanga
arike ogunbowale=arike ungamowale
brenda frese=brenda oldfield
dawn plitzuweit=dawn plitzawhite
nate oats=nate oates
tyran stokes=tyron stokes
alijah arenas=elijah arenas
colben landrew=colbin landrieu
motiejus krivas=mateus krivas;mateusz kriviz
ivan kharchenkov=ivan karchenkov
deron rippey jr=darren rippey
trey mckenney=trey mckinney
billy richmond iii=billy richmond
jeremy fears jr=jeremy fears
thomas haugh=thomas houck;tommy houck;tommy haugh
joaquim boumtje boumtje=joaquim boumtje
ajay mitchell=aj mitchell
allen graves=alan graves
tarris reed jr=terrence reed;terrence reed jr
morez johnson jr=merez johnson;merez johnson jr;morris johnson;morris johnson jr
trevon brazile=trevin brazil;trevon brazil
aday mara=ajay mara;dai mara;adem mara;dylan mara
tidjane salaun=tijan salon
jusuf nurkic=yusuf nurkic;yusef nurkic
ebuka okorie=ibuka okori;ajay okori;ibuka okorie
zuby ejiofor=zubby ejiofor;zubi ejiofor;zaccharie ejiofor
toumani camara=tumani kamara;tumani camara;kumani kamara;tamani kamara;tomas kamara
Bob Knight=bobby knight;bob knight
LA Clippers=la clippers;los angeles clippers;clips
dwyane wade=dwyane wade
scottie pippen=scottie pippen
mike dunleavy=mike dunleavy;mike dunleavy jr
josh howard=josh howard
scottie barnes=scotty barnes
jerami grant=jeremy grant
brandin podziemski=brandon podziemski;brandon pajemski;podz;pods
donte divincenzo=dante divincenzo
naz reid=nas reid;nas reed;naz reed
jaxson hayes=jackson hayes
desmond bane=desmond bain
trae young=trey young
deni avdija=denny avdija;denny avdia
christian braun=christian brown
derik queen=derrick queen;derek queen
jaylon tyson=jalen tyson
jarrett allen=jared allen
shaedon sharpe=shaden sharp
julius randle=julius randall
zach edey=zack eadie;zach eadie;zach edie;zach eady
derrick jones jr=derek jones jr;derek jones
dereck lively ii=derek lively ii;derek lively;derrick lively ii;derrick lively
karl anthony towns=carl anthony towns
kris murray=chris murray
pelle larsson=pell larson;pella larson;pelle larson
paolo banchero=paulo banchero
jakob poeltl=jakob poltl
mitchell robinson=mitch robinson
dylan harper=dillon harper
stephon castle=stefan castle;stefon castle;steph castle
matisse thybulle=matisse theibel;matisse dibal;theibel
Ja'Kobe Walter=jacob walter;jacoby walter
coby white=kobe white
dalton knecht=dalton connect
nique clifford=nick clifford;nate clifford
jarace walker=jairus walker
cason wallace=kaysen wallace;kacen wallace
gg jackson=gigi jackson
max strus=max struess;max strews
De'Anthony Melton=anthony melton;danthony melton;d anthony melton
ayo dosunmu=io desumo;io;io dosunmu;io dosumu;io desunmu;ayodosunmu;dusumu
mohamed diawara=mo diawara
deandre ayton=deandre eaton
wally szczerbiak=wally zerbiak
adam caporn=brian caporn
brian keefe=brian o'keefe
milwaukee bucks=bucs
Day'Ron Sharpe=daron sharpe;dayron sharp
dalen terry=daylon terry
ousmane dieng=usman jang
moritz wagner=mo wagner
enes freedom=enes kanter
seattle supersonics=seattle supersonics
kon knueppel=conker knipple
jaime jaquez jr=jaime haukes
ja morant=john morant;john moran
quinten post=quentin post
anfernee simons=anthony simons
dillon brooks=dylan brooks
sidy cissoko=cd sissoko;cj sissoko
robert williams iii=rob williams;rob williams iii
wesley matthews=wes matthews
zaccharie risacher=zach risacher;zachary risacher
jonathan kuminga=kaminga;kenneth kuminga
fred vanvleet=fred van vliet;fred van vleet
onyeka okongwu=yeku okongwu
brayden burries=brandon burries;braden burries;braden bell;braden buries
jrue holiday=drew holiday
payton sandfort=peyton sanford
nicolas batum=nick batum;nic batum
richard hamilton=rip hamilton
anfernee hardaway=penny hardaway
metta world peace=ron artest;artest
shawn marion=sean marion
sandro mamukelashvili=sasha mamukelashvili;mamu
oso ighodaro=osi iguodaro;osoe ighodaro
zaza pachulia=zaza pachulio
ariel hukporti=huck porty;ariel huck porty
joe mazzulla=joe mazzula
dailyn swain=dylan swain;daylon swain
alex toohey=alex tuohy
naz hillmon=nas hillman
isobel borlase=izzy borlase
madina okot=medina okot
charlisse leger walker=charisse ledger walker
emily engstler=emily engelbrecht
marc lore=mark lore
todd ramasar=todd ramazar
patrick ewing=patrick ewing
daniss jenkins=dennis jenkins
zyon pullin=zion pullen
justin champagnie=justin champagny
jaylen brown=jalen brown
payton pritchard=peyton pritchard
cooper flagg=cooper flag
donovan clingan=donovan klingan;donovan klingon;donovan klingin
ziaire williams=zaire williams
Jalen Williams=jdub;j dub
Kevin Durant=kd
Anthony Edwards=ant;ant man;antman
LeBron James=lebron
Luka Dončić=luka
Nikola Jokić=joker;jokic
Victor Wembanyama=wemby;wembe;wembi;wembanyama
Meleek Thomas=malik thomas
Cedric Coward=cedric coleman
Dru Smith=drew smith
Dominick Barlow=don barlow;dom barlow
Cecilia Zandalasini=zandalasini
Bryan Toporek=bryant toporek
Mike Schur=fan mike schur
Mo Dakhil=mo dakhil thursday;mo dekil;moe dekil
Shams Charania=sham sharani;shams
Tim MacMahon=tim mcmahon
Erik Spoelstra=eric spoelstra;spo
Tuomas Iisalo=thomas isolo;tomas isolo
Micah Nori=mike inori;mike anori;mike acori;mike imori;micah norrie
Shamit Dua=shemit dua;shamit duo
Michael Pina=michael pena
Marc Stein=mark stein
Monty McCutchen=monty mccutcheon`;

/** Capitalised words that are topics, not names. */
export const TOPICS = "las vegas;nba cup;seattle;western conference;eastern conference;las vegas expansion franchise;nike;fanduel;espn;spectrum sportsnet;darko;charter communications;draftkings;nba teams;p3;las vegas expansion team;france;futures league;kalshi;polymarket;vegas expansion team;iqvia;seattle expansion team;fanatics;the odyssey;blue chips;daktronics;the lord of the rings;spain;nba europe;the athletic;jurassic park;heartland;hinkle fieldhouse;venetian arena;he got game;winning time;mexico city;yaxel lottery ticket;nba players;pineapple;haka;twg global;all nba;hoop dreams;las vegas summer league;china;clutch sports;the fellowship of the ring;germany;hungary;the onion;gaming the game;vip hosts;the prestige;eastern conference teams;madison square garden;above the rim;the sixth man;hustle;dunks and threes;nba officiating;european players;aspiration;vegas;nbacom;nba all star format;iqvia report;little women;nba all star game;one battle after another;banshees of inisherin;zoolander;dune;banana ball;nba finals;mutual option;coach of the year;nba board of governors;nba ownership groups;red panda;lion king;guggenheim partners;baseball tonight;nil;state farm arena;love and basketball;air bud;semi pro;come fly with me;coach carter;nba billionaire owners;nba central;amazon;nba referees;warriors fans;free throw percentage;rim attempts;american players;philippines;summer league;las vegas sands;nba salary cap;serbia;the two towers;i robot;the rehearsal;the matrix;the dark knight;chase center;genius sports;cookie crisp;honey nut cheerios;nba twitter;analytics movement;master of puppets;2001 a space odyssey;clarity act;officiating points of emphasis;seven seconds or less;regional identity";

/** A show's label for a voice -> the person, where the label is not the full name. */
export const VOICES: Record<string, string> = { Cody: "Cody Houdek" };

/** Single words: the right one = what the transcripts write instead. For searching only; a word alone never decides who somebody is. */
export const WORDS = `kornet=coronet cornett
clingan=klingin klingan klingon
wembanyama=wemby wemenyama wembenyama weminyama wembedyama wambanyama wimanyama weminiyama webanyama webinyama wapanyama womanyama
jokic=yokic yokich
antetokounmpo=giannis
gilgeous-alexander=sga
anunoby=ananobi
haliburton=halliburton halberton
shamet=shamit
wagler=wogler
champagnie=champagny
coulibaly=koulibaly
buzelis=buzelas boozelis
kuminga=kaminga
lamelo=lomelo lamello lamella
shead=shedd
toumani=tumani
huerter=herter
ayton=aiton
philon=phylon
keyonte=keontae
stirtz=sturtz
kyshawn=keyshawn
mathurin=matherin
capela=capella
strus=struess struis
nesmith=neesmith
schroder=schroeder
javonte=javante
markkanen=markkinen markanen
thiero=thero
mamukelashvili=mamukalashvili
ziaire=zaire
beringer=berenger
alperen=alperin
neemias=nemius
okogie=okoge
zikarsky=zekarski
lendeborg=landeborg lindenborg lendenborg lindenburg lendenberg
strawther=strother
podziemski=podjemski
bogdanovic=bogdanovi
barnhizer=barnheiser
holiday=holliday`;

/**
 * How the transcripts really spell people. Speech-to-text writes "Shingun" three times as often as "Sengun" and "Missoula" for Mazzulla,
 * so a search for the right spelling alone never sees most of what was said (Dec 25 2026: 19 of 36 missed passages on JJ Redick said only "Reddick").
 * Each list was read off this season's transcripts by sound, then picked by hand: only spellings that mean this person and nobody else in the league. Lower case, no accents.
 */
export const HEARD: Record<string, string> = {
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

/** Spellings so far off that the stored text itself is corrected (src/kbglossary.ts keeps a log to undo it). Full name first, so a nickname rule never sees a half-fixed word. */
export const FIXES: [string[], string][] = [
  [["Wembenyama", "Wembany", "Wembeny", "Wimbyama", "Wimbanyama", "Wimbenyama", "Wembedyama", "Wimbaniama", "Wimbignan", "Wembeleama", "Wimbanyam", "Wembeama", "Wimbunyama", "Wembiama", "Wemby[- ]?Yama", "Wembe-?Yama", "Wimbayama", "Wimbeny", "Wimbany"], "Wembanyama"],
  [["Wembe", "Wimby", "Wemmy"], "Wemby"],
  [["Yaxl", "Yaxle", "Yaxal", "Yaksel", "Yaxell"], "Yaxel"],
];
