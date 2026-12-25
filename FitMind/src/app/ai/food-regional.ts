/**
 * Regionálne jedlá a potraviny pre AI trénera: Slovensko, Česko, Poľsko,
 * Maďarsko a Rakúsko – domáca kuchyňa, pečivo, sladkosti z obchodu a bežné
 * veci z domácnosti, ktoré vlastná databáza (food-db.ts) nepoznala.
 *
 * Hodnoty sú orientačné priemery na 100 g (nápoje na 100 ml). Aliasy sú
 * bez diakritiky; pádové koncovky rieši stemmer, takže stačí základný tvar.
 *
 * REGIONAL_FOODS sa vkladajú pred základnú databázu, takže pri zhode majú
 * prednosť (napr. „buchty“ sú pečené buchty, nie šúľance).
 * EXTRA_ALIASES pridávajú české, poľské a ďalšie názvy k jedlám, ktoré už
 * v food-db.ts sú („rohlík“ → Rožok, „schabowy“ → Vyprážaný rezeň).
 */

/** [názov, aliasy, kcal, bielkoviny, sacharidy, tuky, porcia g/ml, voľby] */
export type RegionalRow = [string, string, number, number, number, number, number, RegionalOpts?];
/** pc = kus v g, sl = plátok alebo kocka v g, sd = množstvo ako príloha, d = nápoj */
export interface RegionalOpts { pc?: number; sl?: number; sd?: number; d?: boolean; }

export const REGIONAL_FOODS: RegionalRow[] = [
  // --- Sladkosti a tyčinky zo slovenských a českých obchodov ---
  ['Kofila', 'kofila|kofily|kofilu', 528, 4.2, 58.8, 29.5, 35, { pc: 35 }],
  ['Margot', 'margot|margotka|margotku', 456, 7.8, 58.3, 19.9, 90, { pc: 90 }],
  ['Horalky', 'horalky|horalka|horalek', 530, 7, 56, 30, 50, { pc: 50 }],
  ['Tatranka', 'tatranka|tatranky', 520, 7, 60, 27, 47, { pc: 47 }],
  ['Mila', 'mila|mila oblatka|mila rez', 540, 6, 54, 33, 50, { pc: 50 }],
  ['Deli tyčinka', 'deli|deli tycinka|deli tycinky', 470, 7, 55, 24, 35, { pc: 35 }],
  ['Študentská pečať', 'studentska pecat|studentska pecet|studentska cokolada', 520, 7, 55, 30, 45],
  ['Kinder čokoláda', 'kinder cokolada|kinder cokoladu|kinder chocolate|kinder tycinka', 566, 8.7, 53, 35, 12.5, { pc: 12.5 }],
  ['Snickers', 'snickers|snikers|snickersku|snikersku', 488, 9, 60, 24, 50, { pc: 50 }],
  ['Mars', 'mars|mars tycinka', 450, 4, 70, 17, 51, { pc: 51 }],
  ['Twix', 'twix', 495, 4.5, 65, 24, 50, { pc: 50 }],
  ['Bounty', 'bounty', 487, 3.7, 59, 26, 57, { pc: 57 }],
  ['KitKat', 'kitkat|kit kat', 518, 7, 59, 27, 41.5, { pc: 41.5 }],
  ['Corny tyčinka', 'corny|corny tycinka|corny big', 430, 6, 64, 16, 25, { pc: 25 }],
  ['Bebe sušienky', 'bebe|bebe susienky|bebe dobre rano|dobre rano|opavia', 460, 7, 70, 16, 50, { pc: 12 }],
  ['Túró Rudi', 'turo rudi|tvarohova tycinka', 380, 9, 35, 22, 30, { pc: 30 }],
  ['Pringles', 'pringles|chio|chio chips|bohemia chips|crunchips', 530, 4.5, 51, 33, 40, { pc: 2 }],
  ['Bake Rolls', 'bake rolls|bakerolls', 440, 11, 68, 13, 40],
  ['Slané tyčinky', 'slane tycinky|paluszki|slane preclicky|krekry|krekery', 390, 11, 75, 4, 40],

  // --- Pečivo a koláče ---
  ['Pagáč', 'pagac|pagace|pagacik|pagaciky|oskvarkovy pagac|skvarkovy pagac|syrovy pagac|pogacsa', 420, 9, 42, 24, 40, { pc: 40 }],
  ['Buchty (pečené)', 'buchta|buchty|buchticky|bukta|kolacik|kolaciky', 330, 7, 52, 10, 70, { pc: 70 }],
  ['Makovník', 'makovnik|makovy zavin|makovy kolac|makovec|makownik', 400, 8, 52, 18, 70, { pc: 70 }],
  ['Orechovník', 'orechovnik|orechovy zavin|orechovy kolac|orechovec', 430, 8, 48, 23, 70, { pc: 70 }],
  ['Štrúdľa', 'strudla|strudl|jablkova strudla|jablkovy zavin|jablecny zavin|apfelstrudel|zavin|strudel', 250, 3, 35, 11, 120, { pc: 120 }],
  ['Bábovka', 'babovka|babovku|babka|gugelhupf|biskupsky chlebicek', 380, 6, 52, 16, 80, { pc: 80 }],
  ['Veterník', 'veternik|veterniky', 380, 5, 38, 23, 90, { pc: 90 }],
  ['Krémeš', 'kremes|kremesy|kremrole|napoleonka|karpatka|kremowka|esterhazy|esterhazy rez', 300, 4, 30, 18, 120, { pc: 120 }],
  ['Laskonka', 'laskonka|laskonky', 450, 6, 55, 23, 50, { pc: 50 }],
  ['Medovník', 'medovnik|medovy dort|medovnik torta|marlenka', 400, 6, 50, 20, 100],
  ['Lievance', 'lievance|lievanec|livance|lievancek|vdolky|vdolek|placuszki|racuchy', 280, 7, 42, 9, 150, { pc: 50 }],
  ['Šiška / pączek', 'siska|sisky|paczek|paczki|paczka|krapfen|kobliha|koblihy|berliner', 400, 6, 48, 20, 70, { pc: 70 }],
  ['Sernik (tvarohový koláč)', 'sernik|tvarohovy kolac|tvarohovnik|tvarohovy dort|tvarohova torta|tvarohova satocka|satocka s tvarohom|tvarohova taska|taska s tvarohom|satocka tvarohova', 280, 8, 28, 15, 120, { pc: 120 }],
  ['Szarlotka (jablkový koláč)', 'szarlotka|jablecnik|jablkovy kolac|jablkovy kolac s posypkou', 280, 3, 40, 12, 120, { pc: 120 }],
  ['Preclík', 'brezel|preclik|precle|precel|obwarzanek|pretzel', 340, 9, 68, 4, 80, { pc: 80 }],
  ['Chlebíček', 'chlebicek|chlebicky|oblozeny chlebicek|obložené chlebíčky', 200, 7, 18, 11, 70, { pc: 70 }],
  ['Zapiekanka', 'zapiekanka|zapekana bageta', 230, 9, 28, 9, 250, { pc: 250 }],

  // --- Hlavné jedlá ---
  ['Bigos', 'bigos', 120, 7, 5, 8, 300],
  ['Holubky (plnená kapusta)', 'holubky|holubok|holubce|golabki|plnena kapusta|plnene kapustove listy', 130, 7, 10, 7, 300, { pc: 180 }],
  ['Kurací paprikáš', 'kuraci paprikas|kureci paprika|kureci paprikas|paprikas s haluskami|kuraci perkelt|paprykarz', 140, 13, 4, 8, 300],
  ['Plnené knedle', 'plnene knedle|knedle plnene udenym|knedle plnene masom|moravske knedle', 230, 9, 30, 8, 300],
  ['Zemiakové knedle', 'zemiakove knedle|bramborove knedliky|bramborovy knedlik|kluski slaskie|kopytka', 150, 3, 30, 1, 200, { pc: 50 }],
  ['Kaiserschmarrn', 'kaiserschmarrn|cisarsky trhanec|trhanec', 250, 7, 33, 10, 300],
  ['Germknödel', 'germknodel|kysnuta knedla|kynuty knedlik|parena buchta s makom', 300, 7, 48, 9, 200, { pc: 200 }],
  ['Leberkäse', 'leberkase|leberkas|lebersyr', 300, 12, 2, 27, 150],
  ['Utopenec', 'utopenec|utopence', 220, 13, 4, 17, 150, { pc: 150 }],
  ['Tlačenka', 'tlacenka|tlacenky|huspenina|sulc|salceson', 190, 15, 1, 14, 100],
  ['Škvarky', 'skvarky|oskvarky|skwarki|tepertő|tepertyu', 600, 30, 0, 53, 30],
  ['Kabanos', 'kabanos|kabanosy|kabanosik', 450, 25, 2, 38, 50],
  ['Vyprážaný kapor / ryba', 'vyprazany kapor|smazeny kapr|smazena ryba|vyprazana ryba|ryba v cestickku|karp smazony', 230, 15, 10, 14, 150],
  ['Rybí šalát', 'rybi salat|rybaci salat|rybací šalát|salatka sledziowa', 250, 8, 4, 22, 100],
  ['Vlašský šalát', 'vlassky salat|pochoutkovy salat|salatka jarzynowa|parizsky salat|parizsky salat', 250, 4, 10, 21, 150],

  // --- Polievky ---
  ['Gulášová polievka', 'gulasova polievka|gulasovka|gulasova polevka|gulyasleves|gulyas leves', 70, 5, 6, 3, 350],
  ['Halászlé (rybacia polievka)', 'halaszle|rybacia polievka|rybia polievka|rybi polevka|rybacka', 60, 7, 3, 2.5, 350],
  ['Žurek', 'zurek|zur|zurek z jajkiem|zur slaski', 80, 4, 5, 5, 350],
  ['Boršč', 'barszcz|borsc|borscht|bors|cervena polievka', 45, 1.5, 6, 1.5, 350],
  ['Cesnačka', 'cesnacka|cesnakova polievka|cesnecka|cesnekova polevka|oukrop|zupa czosnkowa', 50, 2, 6, 2, 350],
  ['Hubová polievka', 'hubova polievka|kulajda|houbova polevka|zupa grzybowa|grzybowa', 70, 2, 6, 4, 350],
  ['Kyselica', 'kyselica|kapustova polievka s klobasou|zelna polevka', 75, 4, 5, 4.5, 350],
  ['Zemiaková polievka', 'zemiakova polievka|bramboracka|bramborova polevka|zupa ziemniaczana|demikat', 60, 1.5, 8, 2.5, 350],

  // --- Omáčky a prílohy ---
  ['Koprová omáčka', 'koprovka|koprova omacka|koprova polievka|sos koperkowy', 110, 3, 9, 7, 250],
  ['Hubová omáčka', 'hubova omacka|hribova omacka|houbova omacka|sos grzybowy', 110, 2.5, 7, 8, 150],
  ['Krupicová kaša', 'krupicova kasa|krupicova kase|krupicova kasa s kakaom|griesbrei|kasza manna|grizova kasa', 110, 3.8, 17, 3, 300],
  ['Ryžový nákyp', 'ryzovy nakyp|rizovy nakyp|nakyp|zapekana ryza s ovocim', 150, 5, 24, 4, 300],
  ['Šošovica (varená)', 'sosovica|cocka|soczewica|cocka na kyselo|sosovicovy salat', 116, 9, 20, 0.4, 200],
  ['Cícer (varený)', 'cicer|cizrna|ciecierzyca|chickpeas|garbanzo', 164, 9, 27, 2.6, 150],
  ['Sójové mäso (suché)', 'sojove maso|sojove kocky|sojove platky|sojove maso suche|tvp', 330, 50, 30, 1, 50],
  ['Kyslá kapusta', 'kysla kapusta|kysane zeli|kiszona kapusta|sauerkraut|zeli', 20, 1, 3, 0.1, 150],
  ['Kyslé uhorky', 'kysle uhorky|sterilizovane uhorky|okurky|kysele okurky|ogorki kiszone|nakladane uhorky|cornichons', 15, 0.5, 2.5, 0.1, 80, { pc: 40 }],

  // --- Z domácnosti: suroviny, nátierky, dochucovadlá ---
  ['Múka', 'muka|mouka|hladka muka|polohruba muka|celozrnna muka', 350, 10, 72, 1.5, 50],
  ['Strúhanka', 'struhanka|strouhanka|bulka tarta', 360, 12, 72, 2, 30],
  ['Rastlinný olej', 'olej|slnecnicovy olej|repkovy olej|rastlinny olej|olej rzepakowy|fritovaci olej', 884, 0, 0, 100, 10],
  ['Masť', 'mast|bravcova mast|sadlo|smalec|husacia mast', 900, 0, 0, 99.5, 10],
  ['Horčica', 'horcica|horcice|musztarda|senf|plnotucna horcica', 70, 4, 5, 4, 15],
  ['Tatárska omáčka', 'tatarska omacka|tatarka|tatarska|sos tatarski', 520, 1, 5, 55, 30],
  ['Kyslá smotana', 'kysla smotana|zakysana smetana|smietana kwasna|creme fraiche|smotana na varenie', 190, 2.5, 3.5, 18, 30],
  ['Paštéta', 'pasteta|pastika|pasztet|majka|sunkova pena|sunkova pasteta|bravcova pasteta', 300, 10, 4, 27, 50],
  ['Niva (plesňový syr)', 'niva|modry syr|gorgonzola|roquefort|ser plesniowy', 350, 21, 1, 29, 40],
  ['Údený syr', 'udeny syr|udeny eidam|uzeny syr|ser wedzony|udeny ostiepok', 330, 25, 1, 25, 40],
  ['Oštiepok / oscypek', 'oscypek|oscypky|ostiepok|ostiepky', 340, 22, 2, 27, 50],
  ['Sirup s vodou', 'sirup|malinovka|sirup s vodou|limonada|sirup z vodou|sok z syropem', 30, 0, 7.5, 0, 300, { d: true }],
  ['Kofola', 'kofola|kofolu|kofola original', 33, 0, 8.3, 0, 500, { d: true }],
  ['Kofola bez cukru', 'kofola bez cukru|kofola zero|kofola light', 1, 0, 0.2, 0, 500, { d: true }],
  ['Toastový chlieb', 'toastovy chlieb|toustovy chleb|toust|chleb tostowy|toast z kauflandu|toastbrot', 265, 8, 49, 3.5, 50, { pc: 25 }]
];

/** Ďalšie názvy (české, poľské, maďarské, nemecké) pre jedlá z food-db.ts. Kľúč = presný názov jedla. */
export const EXTRA_ALIASES: Record<string, string> = {
  'Rožok': 'rohlik|rohliky|rohliku|bulka|bulki|bulke|kifli',
  'Žemľa': 'houska|housky|kaiserka|semmel|zemla',
  'Knedľa': 'knedlik|knedliky|houskovy knedlik|hruskovy knedlik|houskove knedliky|knodel',
  'Vyprážaný rezeň': 'kuraci rezen|kuracieho rezna|kuracim reznom|kuracie rezne|kuracich reznov|vyprazaneho rezna|rizek|rizky|smazeny rizek|schabowy|kotlet schabowy|schnitzel|wiener schnitzel|wienerschnitzel|snitzel|bécsi szelet',
  'Pirohy': 'pierogi|pierogi ruskie|pirohy s bryndzou|pierogi z miesem|varenyky',
  'Klobása': 'kielbasa|kielbasy|kielbaska|bratwurst|wurst|currywurst|kolbasz',
  'Guláš': 'gulyas|porkolt|gulas s knedlikom|gulas s knedlikem',
  'Hranolky': 'frytki|pommes|pommes frites',
  'Zemiaky (varené)': 'brambory|brambor|bramborem|bramborami|ziemniaki|krumple|burgonya',
  'Zemiakové placky': 'bramborak|bramboraky|placki ziemniaczane|harula|haruly|tocne|cigan',
  'Palacinky': 'palacinky|palacinka|nalesniki|nalesnik|palatschinken|palacsinta|crepes',
  'Chlieb': 'chleba|chleb|kenyer|brot|krajic chleba',
  'Smotana': 'smetana|smietana|slehacka|sahne',
  'Tvaroh': 'twarog|twarozek|quark|topfen|turo',
  'Syr eidam': 'eidamu|eidamom|ser zolty|zolty ser|sajt|eidam syr|edam',
  'Mlieko': 'mleko|mliko|milch',
  'Vajce': 'vejce|vejcia|jajko|jajka|jajek|tojas',
  'Praženica': 'jajecznica|michana vejce|vajecina|rantotta',
  'Kuracie stehno': 'kuracieho stehna|kuracim stehnom|kuracich stehien',
  'Kuracie krídla': 'kuracich kridel|kuracich kridelok|kuracimi kridlami',
  'Bravčové rebrá': 'rebier|rebrami',
  'Krevety': 'kreviet',
  'Rybie prsty': 'rybacie prsty',
  'Parené buchty': 'parenych buchiet|parena buchta',
  'Pečené kura': 'peceneho kurata|peceneho kurcata',
  'Keksy': 'keksik|keksiky|keksikov',
  'Cukor': 'cukru|cukrom',
  'Quinoa': 'quinou',
  'Kiwi': 'kivi',
  'Pečená kačica': 'kacacie|kacacieho|kacacie prsia',
  'Hermelín': 'encian|encianu',
  'Oblátky': 'wafle',
  'Veterník': 'vencek|venceky|vencekov',
  'Kuracie prsia': 'kurata|kuratom|kurcata|kurcatom|kuracieho|kuracim|kureci prsa|kureci maso|piers z kurczaka|kurczak|kurczaka',
  'Hovädzie mäso': 'hovadzieho|hovadzim|hovadzina|hovezi|hovezi maso|wolowina|marhahus',
  'Bravčové mäso': 'bravcoveho|bravcovym|veprove|veprove maso|wieprzowina|schab|karkowka|sertes',
  'Šunka': 'szynka|schinken|sonka',
  'Slanina': 'boczek|speck|szalonna',
  'Párky': 'parkami|parek|parky|parecky|parowki|parowka|frankfurtky|wurstel|virsli',
  'Ryža (varená)': 'ryze|ryz|rizs',
  'Cestoviny (varené)': 'testoviny|makaron|teszta|nudle|nudli',
  'Kapustnica': 'zelnacka|zelnicka|kwasnica|kapustnicu',
  'Slepačí vývar': 'rosol|kureci vyvar|hovezi vyvar|polevka s nudlemi|husleves',
  'Paradajková polievka': 'rajska polevka|pomidorowa|zupa pomidorowa',
  'Fazuľová polievka': 'fazolova polevka|fasolowa|zupa fasolowa|bableves',
  'Paradajková omáčka': 'rajska|rajska omacka|rajska s knedlikem',
  'Koláč': 'kolac|kolace|ciasto|placek|kalacs',
  'Torta': 'dort|dorty|tort|sacher|sachertorte|torte',
  'Čokoláda': 'cokolada|czekolada|csokolade|milka|orion|figaro|schogetten',
  'Zmrzlina': 'lody|eis|fagylalt|kornutok',
  'Pivo': 'piwo|bier|sor|plzen|kozel|bazant|smadny mnich|radler',
  'Víno': 'wino|bor|wein|vino strek|strek|frizzante',
  'Hot dog': 'parek v rohliku|parok v rozku|parok v rohliku',
  'Vyprážaný syr': 'smazak|smazeny syr|smazeny syr s hranolky|ser smazony|rantott sajt',
  'Pohánka': 'pohankova kasa|kasza gryczana|gryczana|pohankove krupky',
  'Kefír': 'maslanka|cmar|podmasli|acidko',
  'Uhorkový šalát': 'mizeria|okurkovy salat',
  'Cottage cheese': 'serek wiejski|zrnity tvaroh|lucina zrnita',
  'Trdelník': 'kurtoskalacs|trdlo',
  'Káva (čierna)': 'lungo|turek|turecka kava|zalievana kava|filtrovana kava|prekvapkavana kava|cold brew|cierna kava bez cukru|kava bez cukru|kava bez mlieka',
  'Čaj': 'caj bez cukru|nesladeny caj|puer|oolong|rooibos',
  'Voda': 'mineralka|mineralna voda|mattoni|budis|rajec|perliva voda|sodovka|woda|viz',
  'Kakao': 'granko|kakao s mliekom|kakao s mlekem',
  'Orechy': 'arasidy|burske orisky|orzeszki|pistacie|kesu|mandle|vlasske orechy',
  'Tvrdý alkohol': 'slivovica|slivovice|borovicka|becherovka|wodka|palinka|palenka|tuzemak|zubrowka|fernet|jagermeister',
  'Sekaná': 'sekana pecene|klops|fasirt'
};
