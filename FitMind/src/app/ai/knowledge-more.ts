import { currentWeight, num } from './context';
import type { Topic } from './knowledge';

/**
 * Ďalšie témy, na ktoré sa ľudia pýtajú trénera: technika cvikov, jedenie vonku,
 * diéty, vybavenie, životné obdobia aj samotná appka. Odpovede sú všeobecné rady
 * pre zdravých dospelých; kde ide o zdravie, posielajú k lekárovi.
 */

/** Čím nahradiť surovinu: [čo hľadať v texte, názov, náhrady]. */
const SWAPS: Array<[RegExp, string, string[]]> = [
  [/smotan|slahack/, 'smotanu', ['do omáčok a polievok: smotana na varenie s 10–12 % tuku, grécky jogurt alebo rozmixovaný tvaroh s mliekom (pridaj až po stiahnutí z ohňa, inak sa zrazí)', 'na zahustenie: mlieko so lyžičkou škrobu, rozmixovaný karfiol, zemiak alebo cuketa', '100 ml smotany na šľahanie má okolo 300 kcal, 100 g bieleho jogurtu asi 60']],
  [/majonez|tatarsk/, 'majonézu', ['biely alebo grécky jogurt s horčicou, citrónom a soľou', 'pol na pol jogurt a majonéza, keď chceš chuť zachovať', 'hummus alebo roztlačené avokádo do sendviča']],
  [/\bcuk(?:or|ru|rom)|\bsladi|\bsladk\w* kav|\bmed\w?\b/, 'cukor', ['v pečení zrelý banán, jablkové pyré alebo ďatle, cukru stačí aj o tretinu menej', 'do kávy a čaju erytritol, stévia alebo postupne uberať po pol lyžičke, chuť si zvykne do dvoch týždňov', 'med a trstinový cukor majú takmer rovnako veľa kalórií ako biely']],
  [/\bmasl[oaeu]|margarin/, 'maslo', ['na chlieb tvarohová nátierka, cottage alebo hummus', 'na panvicu lyžička oleja alebo olej v spreji', 'v pečení časť masla nahraď jablkovým pyré alebo gréckym jogurtom']],
  [/\bmliek/, 'mlieko', ['do kaše a kávy ovsený, sójový alebo mandľový nápoj; najviac bielkovín má sójový', 'pri laktóze stačí bezlaktózové mlieko, má rovnaké živiny', 'vločky sa dajú uvariť aj vo vode a potom do nich primiešať jogurt alebo tvaroh']],
  [/\bvaj(?:c|ic|ec)/, 'vajce', ['do palaciniek a koláčov: pol banánu, 3 lyžice jablkového pyré alebo lyžica mletého ľanu s 3 lyžicami vody na jedno vajce', 'do fašírok: strúhanka, vločky alebo uvarený zemiak', 'na raňajky namiesto praženice: tofu na panvici alebo tvaroh']],
  [/\bmuk[auy]|\bmucn/, 'bielu múku', ['celozrnná múka, začni polovicou', 'rozmixované ovsené vločky na palacinky a lievance', 'pri celiakii len múka označená ako bezlepková']],
  [/\bcips|\bcipsy|\bchips|\bslan[ey] (?:tycink|pochutin)|\bbrambur/, 'čipsy', ['popcorn bez masla: 30 g má okolo 115 kcal a je ho plná misa', 'pečené zemiakové alebo mrkvové lupienky', 'pečený cícer s korením, ten pridá aj bielkoviny']],
  [/\bcokolad|\bsladkost|\bkolac|\bzakusk/, 'sladkosť', ['kúsok horkej čokolády (2 kocky, asi 100 kcal) a k tomu ovocie', 'tvaroh s kakaom a banánom', 'mrazené ovocie rozmixované s jogurtom namiesto zmrzliny']],
  [/\bryz[aeuy]/, 'ryžu', ['zemiaky: 100 g varených má asi 80 kcal, ryža 130', 'bulgur, kuskus, pohánka alebo strukoviny', 'na veľkú porciu za málo kalórií pol na pol ryža a karfiolová ryža']],
  [/\bcestovin|\bspaget/, 'cestoviny', ['cestoviny zo šošovice alebo cícera majú dvakrát viac bielkovín', 'časť cestovín nahraď cuketovými rezancami', 'zemiaky alebo bulgur k tej istej omáčke']],
  [/\bchl(?:ieb|eb)|\bpeciv|\broz(?:ok|k)/, 'chlieb', ['celozrnný alebo žitný chlieb zasýti dlhšie', 'knäckebrot či ryžové chlebíky, keď chceš menej kalórií', 'k polievke zemiak, k vajíčkam veľa zeleniny']],
  [/\bmas[oau]\b/, 'mäso', ['strukoviny, tofu, tempeh alebo seitan', 'vajcia, tvaroh a cottage', 'v omáčke a chilli polovicu mletého mäsa nahraď šošovicou']],
  [/\bsol\b|\bsoli\b|\bsolen/, 'soľ', ['citrón, ocot, cesnak, bylinky a korenie', 'sójová omáčka so zníženým obsahom soli', 'najviac soli je v pečive, údeninách a syroch, nie v soľničke']],
  [/\bkol[auy]\b|\bcol[auy]\b|\bmalinovk|\bsladen\w* napoj|\bdzus/, 'sladené nápoje', ['voda s citrónom, mätou alebo ovocím', 'verzia zero, keď ti chýba chuť', 'džús napoly s perlivou vodou']],
  [/\bpiv[oaeu]\b|\balkohol/, 'pivo', ['nealko pivo má asi 130 kcal na pol litra, bežné okolo 215', 'každé druhé pivo vymeň za veľkú vodu alebo sódu s citrónom', 'malé namiesto veľkého, alebo len v jeden večer v týždni']],
  [/\btof[ua]\b|\btempeh/, 'tofu', ['šošovica, fazuľa alebo cícer: v prívarku, kari či na plechu so zeleninou', 'hummus, arašidové maslo a semienka do studených jedál', 'ak ješ vajcia a mliečne: vajcia, tvaroh alebo cottage']]
];

/** Technika cvikov: [vzor, názov, body, časté chyby]. */
const MOVES: Array<[RegExp, string, string[], string]> = [
  [/\bdrep/, 'Drep', ['nohy na šírku ramien, špičky mierne von', 'zadok pošli dozadu a dole, ako keby si si sadal na stoličku', 'kolená tlač smerom nad špičky, nech nepadajú dnu', 'chrbát v prirodzenom prehnutí, pohľad pred seba, päty na zemi', 'choď aspoň do polohy, keď sú stehná vodorovne, ak ti to kĺby dovolia'], 'Kolená dnu a zdvihnuté päty: uber váhu, spomaľ a skús drep na lavičku alebo s jednoručkou pred hrudníkom.'],
  [/\bmrtv\w* tah|\bdeadlift/, 'Mŕtvy ťah', ['tyč nad stredom chodidla, tesne pri holeniach', 'zadok dozadu, chrbát rovný od krku po kríže, nie guľatý ani silno prehnutý', 'nadýchni sa do brucha a spevni ho, akoby ťa mal niekto štuchnúť', 'odtlač zem nohami, tyč ide po stehnách', 'hore vystri boky, nezakláňaj sa'], 'Guľatý chrbát: váha je príliš ťažká alebo ideš príliš nízko. Začni rumunským mŕtvym ťahom s jednoručkami.'],
  [/\bbench|\btlak\w* (?:na lavicke|v lahu)|\blavick/, 'Bench press', ['lopatky stiahni k sebe a dole, nohy pevne na zemi', 'úchop o niečo širší než ramená, zápästia rovno nad lakťami', 'tyč spúšťaj na spodok hrudníka, lakte asi 45 až 70 stupňov od tela, nie kolmo', 'dole krátko zastav a tlač späť nad ramená'], 'Tyč ide nakrivo: uber 10–20 %, sprav pauzu dole a pridaj tlaky s jednoručkami. Ťažké série len s dopomocou alebo so zarážkami.'],
  [/\bklik/, 'Klik', ['dlane o niečo širšie než ramená', 'telo v jednej priamke, brucho a zadok spevnené', 'lakte smerujú šikmo dozadu, asi 45 stupňov od tela', 'nadýchni sa dole, vydýchni pri tlaku hore'], 'Padá ti zadok alebo ho máš hore: rob kliky s rukami na stole či lavičke, kým udržíš rovné telo.'],
  [/\bplank/, 'Plank', ['lakte pod ramenami, telo rovné od hlavy po päty', 'podsaď panvu a stiahni zadok aj brucho', 'dýchaj, pohľad do zeme', 'radšej 3× 20 sekúnd poctivo než dve minúty prehnuto'], 'Cítiš kríže: panva ti padá. Podsaď ju, skráť čas alebo si daj kolená na zem.'],
  [/\bvypad/, 'Výpad', ['krok taký dlhý, aby boli obe kolená dole zhruba v pravom uhle', 'chodidlá na šírku bokov, nie na jednej čiare, tak držíš rovnováhu', 'trup vzpriamene, váha na prednej päte', 'predné koleno smeruje nad špičku'], 'Strácaš rovnováhu: rob výpady dozadu alebo sa jednou rukou pridŕž.'],
  [/\bzhyb|\bpritah\w* na hrazd/, 'Zhyb', ['začni z visu s vystretými rukami, lopatky stiahni dole', 'lakte ťahaj k rebrám, nie dozadu', 'hore bradu nad hrazdu, dole sa spusti pomaly', 'nehojdaj sa'], 'Nejde ti ani jeden: rob pomalé spúšťania 5 sekúnd, zhyby s gumou a príťahy na kladke.'],
  [/\bveslov|\bpritah|\bpritahuj/, 'Príťah v predklone', ['predkloň sa v bokoch, chrbát rovný, kolená mierne pokrčené', 'činku ťahaj k pupku, nie k hrudníku', 'najprv stiahni lopatky, až potom ohýbaj lakte', 'dole nechaj lopatky roztiahnuť'], 'Berie to biceps: predstav si, že ťaháš lakťami, uber váhu a hore na sekundu zastav.'],
  [/\bbrusak|\bsklapack|\bbrusn\w* cvik/, 'Brušák', ['kríže tlač do podložky', 'zdvihni len lopatky, bradu drž ďalej od hrudníka', 'pri zdvihu vydýchni', 'ruky neťahajú za krk'], 'Bolí ťa krk: prekríž ruky na hrudi alebo skús mŕtveho chrobáka a plank.'],
  [/\btlak\w* nad hlav|\btlak\w* na ramen|\bramen/, 'Tlaky na ramená', ['brucho a zadok spevnené, nezakláňaj sa', 'lakte mierne pred telom', 'tyč či jednoručky idú v priamke nad hlavu', 'hore ramená uvoľni smerom hore, nie k ušiam silou'], 'Prehýbaš sa v krížoch: rob to v sede s opretým chrbtom alebo s menšou váhou.']
];

/** Koľko a ako sa čo varí. */
const COOK: Array<[RegExp, string]> = [
  [/\bkurac|\bprsia|\bprs\b/, '🍗 **Šťavnaté kuracie prsia**\n\n  • rozklep ich na rovnakú hrúbku alebo prekroj, osoľ aspoň 30 minút vopred\n  • na panvici 4–5 minút z každej strany na strednom ohni, v rúre 20 minút na 200 °C\n  • hotové sú pri 74 °C v strede, vtedy ich hneď vyber a nechaj 5 minút odpočinúť\n\nSuché bývajú takmer vždy preto, že sú na ohni pridlho.'],
  [/\bbatat|\bsladk\w* zemiak/, '🍠 **Batáty v rúre:** nakrájaj na hranolky alebo kocky, premiešaj s lyžičkou oleja a soľou a peč 30–35 minút na 200 °C, v polovici obráť. Celé batáty chcú 45–60 minút. 200 g má približne 170 kcal.'],
  [/\bzemiak/, '🥔 **Zemiaky:** varené 15–20 minút podľa veľkosti, pečené štvrtky 40 minút na 200 °C, v polovici obráť. Na 500 g stačí lyžica oleja (asi 120 kcal).'],
  [/\bpalacin|\blievanc/, '🥞 **Proteínové palacinky** (1 porcia, približne 400 kcal a 30 g bielkovín)\n\n  • 1 banán, 2 vajcia, 40 g ovsených vločiek a 100 g tvarohu rozmixuj\n  • nechaj 5 minút postáť, aby vločky zmäkli\n  • peč malé lievance na strednom ohni 2 minúty z každej strany, na kvapke oleja\n\nNavrch ovocie a jogurt. Keď sa trhajú, pridaj lyžicu vločiek.'],
  [/\bryz/, '🍚 **Ryža:** prepláchni ju, na 1 diel daj 2 diely vody (basmati 1,5), osoľ, zavri a var 12–15 minút na miernom ohni. Potom 10 minút nechaj prikrytú. Zo 60 g suchej bude asi 170 g varenej.'],
  [/\blosos|\bryb|\btresk/, '🐟 **Ryba v rúre:** osoľ, pokvapkaj citrónom a peč na 190 °C 12–15 minút podľa hrúbky. Hotová je, keď sa ľahko delí vidličkou. Zmrazenú nechaj cez noc rozmraziť v chladničke.'],
  [/\bvaj(?:c|ic|ec)/, '🥚 **Vajcia od zovretia vody:** na hniličku 4–5 minút, na polotvrdo 6–7, na tvrdo 9–10. Potom ich daj do studenej vody, lepšie sa ošúpu.'],
  [/\bsosovic|\bfazul|\bcicer|\bstrukovin/, '🫘 **Strukoviny:** červená šošovica 12–15 minút, hnedá 25–30. Fazuľu a cícer namoč cez noc a var 60–90 minút, soľ až na konci. Z konzervy ich stačí prepláchnuť.'],
  [/\bvlock|\bkas[aeu]/, '🥣 **Ovsená kaša:** 50 g vločiek a 250 ml mlieka alebo vody var 5 minút a miešaj. Na konci primiešaj 100 g tvarohu alebo odmerku proteínu, potom má okolo 25 g bielkovín.'],
  [/\bcestovin|\bspaget/, '🍝 **Cestoviny:** 80 g suchých na porciu, veľa osolenej vody, var o minútu kratšie, než píše obal, a dovar ich v omáčke s trochou vody z varenia. Zo 80 g suchých bude asi 200 g varených.']
];

const pick = <T extends [RegExp, ...any[]]>(list: T[], text: string): T | undefined => list.filter(x => x[0].test(text)).sort((a, b) => text.search(a[0]) - text.search(b[0]))[0];

export const MORE_TOPICS: Topic[] = [
  // --- vety, ktoré len znejú vážne ---
  {
    id: 'room-temp', first: true,
    match: /\bteplot\w* (?:\w+ )?(?:v|vo|na) (?:\w+ )?(?:izb|byt|miestnost|telocvicn|fitk|gym|spaln|von)\w*|\b(?:v izbe|v byte|v telocvicni|v spalni|vonku) (?:\w+ ){0,3}?\d+ stupn/,
    answer: (_ctx, text = '') => {
      const c = +(/(\d{1,2})(?:\.\d+)? ?(?:stupn|c\b)/.exec(text)?.[1] || /\b([1-3]\d)\b/.exec(text)?.[1] || 0);
      return (!c ? '🌡️ Na cvičenie je najpríjemnejších 16 až 20 °C.' : c < 10 ? `🌡️ ${c} °C je na cvičenie v poriadku, len sa dlhšie rozcvič a obleč si vrstvu, ktorú potom zložíš.` : c <= 22 ? `👍 ${c} °C je na cvičenie príjemná teplota, pokojne cvič.`
        : c <= 27 ? `🌡️ Pri ${c} °C sa cvičiť dá, len uber z tempa, vetraj a pi viac.` : `🥵 Pri ${c} °C radšej cvič skoro ráno alebo večer, kratšie a ľahšie. Pi po dúškoch a pri závrate prestaň.`) +
        '\n\nNa spanie je lepší chlad, okolo 18 °C.';
    }
  },
  {
    id: 'skipped', first: true, match: /\b(?:mal\w* som (?:(?:dnes|vcera|rano|vecer|dnes vecer) )*(?:ist|cvicit|zacvicit|behat|bezat|trenovat|plavat|bicyklovat|posilovat)\b|(?:cvicil|zacvicil|trenoval|behal|bezal|isiel|posiloval|plaval|bicykloval)a? by som\b|(?:isla|sla|siel) by som (?:cvicit|behat|bezat|trenovat|plavat|do (?:fitk|gym|posil|baz)))[^;]*\b(?:ale|no|lenze|len|nakoniec|kebyze|keby)\b/,
    answer: () => '👌 Nič som nezapísal. Jeden vynechaný tréning nič nepokazí, rozhoduje, čo robíš väčšinu týždňov.\n\nAk máš aspoň 10 minút, dá sa to nahradiť doma. Tri kolá bez pomôcok:\n  • 12 drepov\n  • 8 klikov, pokojne na kolenách\n  • 20 sekúnd plank\n\nKeď niečo odcvičíš, napíš mi to a pridám to do denníka.'
  },
  {
    id: 'nosebleed', first: true, match: /\bkrv\w* (?:mi )?(?:\w+ )?(?:z|zo) nos\w*|\btecie mi z nosa krv/,
    answer: () => '🩸 Pri krvácaní z nosa si sadni, **predkloň hlavu** a 10 až 15 minút stláčaj mäkkú časť nosa. Dýchaj ústami a hlavu nezakláňaj.\n\n  • cvičiť môžeš až vtedy, keď to úplne prestalo, a dnes len ľahko\n  • ak to trvá viac než 20 minút, krvi je veľa alebo to prišlo po údere do hlavy, choď na pohotovosť\n  • ak sa to opakuje alebo berieš lieky na riedenie krvi, povedz to lekárovi'
  },
  {
    id: 'laugh', first: true, match: /^(?!.*\d).*\bod (?:toho )?smiech\w*/,
    answer: () => '😄 Smiech je dobrý tréning brucha a nálady, len sa do kalórií nepočíta. Keď budeš chcieť niečo zapísať alebo poradiť, napíš mi.'
  },
  {
    id: 'wistful', first: true, match: /\b(?:boli|puka|trha)(?: ma| mi)? (?:pri tom |z toho )?srdce (?:ze|ked|za|z toho)\b/,
    answer: () => '💛 Rozumiem, niektoré veci zamrzia. Skús si dnes dopriať niečo príjemné, prechádzku, dobré jedlo alebo telefonát s niekým blízkym. Keby ťa srdce bolelo naozaj, na hrudi alebo do ruky, volaj **155**.'
  },
  {
    id: 'no-sweets', first: true, match: /\bodolal\w*(?! by\b)|\bnedal\w* som sa (?:zlakat|nahovorit)|\bskoro som si dal\w* .*\bale (?:nedal\w*|vydrzal\w*|nie)\b|\bhladovk\w* od (?:\w+ )?(?:slad|cukr|cokol|alkohol|cips|fast)\w*|\b(?:nejem|nejedol som|nejedla som|som nejedol|som nejedla) (?:uz )?(?:\w+ ){0,3}?(?:sladk\w*|cuk(?:or|ry|riky)|cokolad\w*|cips\w*|fast ?food\w*)$|\b(?:nejem|nejedol som|nejedla som|som nejedol|som nejedla) (?:uz )?(?:\w+ ){0,3}?(?:sladk\w*|cuk(?:or|ry|riky)|cokolad\w*|cips\w*|fast ?food\w*)(?=.*\b(?:hrd|pysn|drz|den|dni|tyzd|mesiac|od )\w*)/,
    answer: (_ctx, text = '') => /\bodolal|\bskoro som|\bnedal\w* som sa/.test(text) ? '👏 Paráda, to nie je samozrejmé. Nič nezapisujem.\n\nKeď ťa to chytí nabudúce, daj si pohár vody a počkaj desať minút, chuť často prejde. A keby si si predsa kúsok dal, tiež sa nič nestane, započíta sa do dňa ako každé iné jedlo.' :
      '👏 Pekné, vydržať pri tom býva najťažšie prvé dni.\n\n  • maj pripravenú náhradu: ovocie, grécky jogurt, pár orechov alebo kocku horkej čokolády\n  • jedz pravidelne a s bielkovinami, chute potom prídu menej často\n  • keď si niekedy niečo dáš, nič sa nepokazí a nezačínaš od nuly\n\nÚplný zákaz nie je nutný, dlhodobo skôr vydrží malá porcia občas.'
  },
  // --- Appka ---
  {
    id: 'exercise-rash', first: true, sure: true,
    match: /\b(?:po|pri|pocas) (?:cvicen\w*|behu|behan\w*|trening\w*|sporte|pohybe)\b.*\b(?:vyrazk\w*|zihlavk\w*|osyp\w*|vysyp\w*|opuch\w*|svrb\w*)|\b(?:vyrazk\w*|zihlavk\w*|osyp\w*|vysyp\w*|svrb\w*)\b.*\b(?:po|pri|pocas) (?:cvicen\w*|behu|behan\w*|trening\w*|sporte|pohybe)\b/,
    answer: () => '🩺 Drobné svrbenie z tepla a potu býva neškodné a po sprche prejde. Ak sa však po pohybe vysype žihľavka alebo ti niečo opuchne, daj si to vyšetriť u **alergológa** a dovtedy necvič naplno ani sám. Niekedy to spôsobí jedlo zjedené krátko pred tréningom, preto si poznač, čo si mal.\n\n⚠️ Opuch pier, jazyka či tváre, sťažené dýchanie alebo pocit na odpadnutie: prestaň a hneď volaj **155**.'
  },
  {
    id: 'install', first: true, sure: true,
    match: /\b(?:iphon\w*|android\w*|ios|ipad\w*|app ?store|google play|play store|na plochu)\b(?=.*\b(?:appk\w*|aplikaci\w*|fitmind\w*|funguj\w*|ide\b|stiahn\w*|nainstalovat|nainstalujem|mate|mas|da sa|je|bude|najdem|pridat|dostat)|$)|\b(?:appk\w*|aplikaci\w*|fitmind\w*|funguj\w*|stiahn\w*|nainstalovat|nainstalujem|mate|mas|da sa|pridat|dostanem|dat)\b.*\b(?:iphon\w*|android\w*|ios|ipad\w*|app ?store|google play|play store|na plochu)\b|\b(?:stiahnut|stiahnem|stiahnuť|nainstalovat|nainstalujem)\b.*\b(?:appk\w*|aplikaci\w*|fitmind\w*|ta|vas|do (?:mobil\w*|telefon\w*))\b|\b(?:appk\w*|aplikaci\w*|fitmind\w*)\b.*\b(?:stiahnut|stiahnem|nainstalovat|nainstalujem|na stiahnutie)\b/,
    answer: () => '📱 Áno, FitMind funguje na iPhone, Androide, tablete aj v počítači. Zatiaľ nie je v App Store ani v Google Play, pridáš si ho priamo z webu:\n\n  • **iPhone a iPad:** otvor fit-mind.sk v Safari, ťukni na Zdieľať a vyber „Pridať na plochu“\n  • **Android:** otvor ho v Chrome, ťukni na tri bodky a vyber „Pridať na plochu“ alebo „Inštalovať“\n\nPotom sa otvára ako bežná appka. Účet a denník máš všade rovnaké.'
  },
  {
    id: 'offline', first: true, sure: true,
    match: /\boffline\b|\bbez (?:internet|signal|pripojeni|wifi|mobilnych dat)\w*|\bked (?:nemam|nie je) (?:internet|signal|wifi|data)\b/,
    answer: () => '📶 Denník je uložený v tvojom účte na internete, preto na čítanie a ukladanie záznamov potrebuješ pripojenie.\n\nKeď si bez signálu, poznač si, čo si jedol, a napíš mi to neskôr. Stačí „včera na obed guláš“ a zapíšem to na správny deň.'
  },
  {
    id: 'photo', first: true, sure: true,
    match: /(?!.*\b(?:postav\w*|pred a po|progres\w*|zrkadl\w*|bezpec\w*|unik\w*|sukrom\w*|dostat|z boku|zboku|hlav\w*|vyzeram)\b)(?:\b(?:odfot(?:im|it|en\w*)|vyfot(?:im|it|en\w*)|nafot(?:im|it|en\w*))\b|\b(?:rozozna\w*|spozna\w*|pozna\w*|spocita\w*|pocita\w*|odhadn\w*|zapis\w*|zapise\w*|nahra\w*|posla\w*|poslem|vlozi\w*|prida\w*|vies|viete|da sa|mozem|ide)\b.*\b(?:fotk\w*|fotografi\w*|fotiek|fotu|obrazk\w*)\b)/,
    answer: () => '📷 Jedlo z fotky zatiaľ rozoznať neviem. Rýchlejšie to býva aj tak vetou, napríklad „na obed veľký tanier guláša s dvoma knedľami“, porciu odhadnem.\n\nPri zabalených potravinách použi v Prehľade tlačidlo **Skenovať obal**, načíta čiarový kód a doplní hodnoty.'
  },
  {
    id: 'scanner', first: true, sure: true,
    match: /\b(?:ciarov\w* kod\w*|sken\w*|naskenov\w*|oskenov\w*|ean\b|qr\b)/,
    answer: () => '🔎 Čiarový kód naskenuješ v **Prehľade**: v rýchlom pridávaní ťukni na **Skenovať obal** a namier fotoaparát na kód. Hodnoty sa doplnia z databázy výrobkov, ty už len zadáš množstvo.\n\nKeď výrobok nepozná, prepíš kalórie z obalu ručne alebo mi napíš názov a číslo, napríklad „tyčinka 180 kcal“.'
  },
  {
    id: 'looks', first: true, sure: true,
    match: /\b(?:tmav\w*|svetl\w*|dark|light) (?:rezim\w*|mod\w*|tem\w*|vzhlad\w*)\b/,
    answer: () => '🌗 FitMind má tmavý vzhľad stále, svetlý zatiaľ nemá. Tmavé pozadie menej unavuje oči večer a na telefóne trochu šetrí batériu.'
  },
  {
    id: 'human', first: true, sure: true,
    match: /(?:^|; |\b(?:a|ci|ty|vlastne|ahoj|pocuj) )si (?:ty |vobec |naozaj |skutocn\w* |zivy |len |nejaky |vlastne |umel\w* )*(?:clovek|robot|bot|program|pocitac|inteligencia|ai|chatgpt|chat gpt|gpt)\b(?! (?:po|v|s|nad|nikdy|moze)\b)|\b(?:pisem|rozpravam) si s (?:clovekom|robotom|botom|pocitacom)/,
    answer: () => '🤖 Som program, nie človek. Bežím priamo v tvojom zariadení a radím podľa tvojho denníka a bežných odporúčaní o jedle, pohybe a spánku.\n\nPočítam rýchlo a nezabúdam, no môžem sa pomýliť. Zdravotné veci preto vždy patria lekárovi. Keď niečo zapíšem zle, stačí „vymaž to“.'
  },
  {
    id: 'gout', first: true, sure: true,
    match: /\b(?:mam|trpim na|zistili mi|diagnostikovali mi|liecim sa na|nabehla mi|chytila ma) (?:asi |uz |vraj )?dn[au]\b(?! (?:mora|mori|jazer))|\bpri dne\b|\b(?:strava|dieta|jest|jedlo|zachvat) (?:pri|na) dn[ue]\b|\bkyselin\w* mocov\w*|\bmocov\w* kyselin\w*/,
    answer: () => '🦶 **Pri dne** pomáha znížiť kyselinu močovú, liečbu však vedie lekár.\n\n**Obmedz:** vnútornosti (pečeň, obličky), veľké porcie červeného mäsa a údenín, sardinky, ančovičky a mušle, pivo a tvrdý alkohol, sladené nápoje\n**Pokojne jedz:** nízkotučný jogurt, tvaroh a mlieko, vajcia, zeleninu vrátane strukovín, ovocie, zemiaky, ryžu, celozrnné pečivo; hydinu a ryby v menších porciách\n\n  • pi dosť vody, káva nevadí\n  • pri nadváhe chudni pomaly, hladovka záchvat skôr vyvolá\n\n⚠️ Horúci, opuchnutý a veľmi bolestivý kĺb, hlavne s horúčkou, ukáž lekárovi hneď. Lieky na dnu sám nevysadzuj.'
  },
  {
    id: 'histamine', first: true, sure: true,
    match: /\bhistamin\w*/,
    answer: () => '🍷 **Pri histamínovej intolerancii** býva lepšie čerstvé než zrejúce, kvasené a dlho skladované.\n\n**Častejšie vadí:** zrejúce syry, saláma a údeniny, konzervované a staršie ryby, kyslá kapusta, ocot, víno a pivo, paradajky, špenát, baklažán\n**Väčšinou sadne:** čerstvé mäso a hneď spracované či mrazené ryby, vajcia, ryža, zemiaky, ovsené vločky, tvaroh a mlieko, cuketa, mrkva, brokolica, jablká, hrušky\n\n  • zvyšky jedla nenechávaj v chladničke dni, radšej ich zamraz\n  • znesiteľnosť je u každého iná, pomôže denník, čo ti kedy sadlo\n\nPríznaky sa podobajú alergii, preto si to daj potvrdiť **alergológom** a prísnu diétu nedrž dlhodobo bez dietológa. Jedlá podľa histamínu sám vyberať neviem, ale keď mi napíšeš „nejem paradajky“, vynechám ich v návrhoch.'
  },
  {
    id: 'price', first: true,
    match: /\b(?:je (?:to|tato|toto|appka|aplikacia|fitmind)?|kolko|budem|musim|treba|bude|mam|chce\w*|zaplat\w*|plat\w*)\b.*\b(?:zadarmo|zdarma|predplatn\w*|premium|z karty|kart[auy]|spoplatn\w*|platen[aeyu]?|zaplatit|platit)\b(?!.*\b(?:trener|lekcia|hodin|gym|fitk|jedl|obed)\w*)|\b(?:predplatn\w*|premium)\b|\bkolko (?:tato |ta )?(?:stoji|stojis|stoja|zaplatim)\b.*\b(?:appk\w*|aplikaci\w*|fitmind|to|toto|ucet|mesacne|tu)\b|^(?:je (?:to|toto) )?(?:zadarmo|zdarma)$|^kolko (?:to )?stoji(?: (?:to|toto))?$|\bstrh\w*\b.*\bkart/,
    answer: () => '💶 Všetky funkcie FitMind sú **zadarmo**, bez reklám a bez platobnej karty. Nič sa ti nestrhne, kartu od teba nikde nepýtame.\n\nPlatí to pre denník, skener kódov, jedálničky aj rozhovory so mnou, a píšeš mi, koľko chceš.'
  },
  {
    id: 'devices', first: true,
    match: /\b(?:garmin\w*|apple watch|apple health|google fit|health connect|strav[aeu]\b(?=.*\b(?:prepoj\w*|pripoj\w*|napoj\w*|synchro\w*|import\w*|app\w*))|fitbit|mi ?band|xiaomi|smart ?watch\w*|hodink(?:y|ami|ach|am)|naramok|naramk\w*|krokomer\w*|huawei|samsung health|polar\b|whoop|oura)\b(?!.*\b(?:kupit|vybrat)\b)/,
    answer: () => '⌚ S hodinkami, náramkom ani inými appkami sa zatiaľ **prepojiť neviem**, takže mi kroky a tréningy napíš, napríklad „12 000 krokov“ alebo „beh 40 minút“.\n\n' +
      'Kalóriám z hodiniek never na číslo: tep merajú slušne, no spálenú energiu často odhadnú o desiatky percent vedľa, väčšinou privysoko. Preto sa môžu líšiť od môjho odhadu. Porovnávaj radšej týždeň s týždňom z toho istého zdroja a spálené kalórie nedojedaj celé.'
  },
  {
    id: 'reminders', first: true,
    match: /\bpripom(?:en|in|ien)\w*(?!.*\b(?:co|kolko|kedy|moj\w*|obed|veceru|ranajky|vah\w*|v denniku)\b)|\bnotifik\w*|\bupozorn(?:enie|enia|eni|uj|it|ovat|ovala|oval)\w*|\b(?:nastav\w*|daj\w*|zapni\w*) (?:\w+ )?budik\w*|\b(?:pipn|pingn|pingaj|ozvi sa mi|cinkn)\w*/,
    answer: () => '⏰ Pripomienky ani upozornenia zatiaľ posielať neviem, takže odo mňa žiadne nechodia.\n\nDobre funguje:\n  • opakovaný budík alebo udalosť v kalendári s názvom „zapísať večeru“\n  • naviazať to na niečo, čo už robíš: fľaša vody pri zubnej kefke, zápis hneď po odložení taniera\n  • keď zabudneš, napíš mi to aj dodatočne, napríklad „včera na obed guláš“'
  },
  {
    id: 'profile-goal', first: true,
    match: /\b(?:zmen\w*|nastav\w*|prestav\w*|prepn\w*|uprav\w*|oprav\w*|prepis\w*|prehod\w*|preklik\w*|zadal\w* som|zle (?:som )?zadan\w*)\b.*\b(?:ciel\w*|vysk[auy]|vek\b|profil\w*|pohlavie|aktivit\w*|udaj\w*)\b|\b(?:ciel\w*|vysk[auy]|vek|profil\w*)\b.*\b(?:zmen\w*|nastav\w*|prestav\w*|prepn\w*|uprav\w*|oprav\w*|prepis\w*|zle|nesedi)\b|\buz nechcem chudnut\b|\bz (?:chudnutia|naberania|udrziavania) na\b/,
    answer: ctx => {
      const target = num(ctx.profile?.targetWeight);
      return '⚙️ Cieľ, cieľovú váhu, výšku, vek aj úroveň aktivity zmeníš v **Nastaveniach**. Po uložení sa ti hneď prepočíta denný príjem aj bielkoviny.' + (target ? `\n\nTeraz máš cieľovú váhu ${String(target).replace('.', ',')} kg.` : '') +
        '\n\nAktuálnu váhu tam meniť nemusíš, stačí mi napísať „vážim 80 kg“.';
    }
  },
  // --- Zdravie a životné obdobia ---
  {
    id: 'kidneys', first: true,
    match: /(?=.*\b(?:oblick\w*|pecen\w*|kreatinin\w*|organ[yov]*)\b)(?=.*\b(?:bielkovin\w*|protein\w*|srvatk\w*|shake\w*|tvaroh\w*|kreatin\w*|makr\w*)\b)/,
    why: () => 'Obličky pri vyššom príjme bielkovín prefiltrujú viac dusíka. Zdravé to zvládnu, poškodeným to môže prekážať.',
    answer: ctx => {
      const kg = currentWeight(ctx);
      return '🫘 Zdravým obličkám ani pečeni bežný športový príjem bielkovín podľa doterajších štúdií neškodí, teda približne do 2 g na kilogram' + (kg ? `, pri tvojej váhe do ${Math.round(kg * 2)} g denne` : '') + '.\n\n' +
        '  • pi dosť tekutín a jedz k tomu zeleninu a vlákninu\n  • časť bielkovín si daj zo strukovín, rýb a mliečnych výrobkov, nie len z údenín\n  • kreatinín v krvi zvýši aj viac svalov, mäso deň pred odberom či kreatín, ale výsledok má posúdiť lekár\n\n' +
        '⚠️ Iné je to, ak máš **ochorenie obličiek či pečene**, cukrovku, vysoký tlak alebo obličkové kamene. Vtedy sa na množstvo bielkovín najprv opýtaj **lekára**.';
    }
  },
  {
    id: 'period', first: true,
    match: /\b(?:menstru\w*|kram(?:y|ov|och|ami)|perio(?:da|dy|du|de)\b(?!.*prerus)|menses\w*|pms|krce (?:v bruchu )?(?:a|pri|pocas)|cyklus\w*|cyklu|cykle|v tie dni|svoje dni|moje dni|tie dni|tet[au] z cerven\w*)\b/,
    why: () => 'Pred menštruáciou stúpa progesterón, telo zadržiava vodu a hlad býva väčší. Po jej začiatku sa to v priebehu pár dní vráti.',
    answer: () => '🩸 Počas menštruácie cvičiť môžeš a ľahší pohyb kŕče často zmierni. Riaď sa tým, ako sa cítiš:\n\n' +
      '  • prvé dva dni pokojne uber: chôdza, joga, ľahšie váhy a menej sérií\n  • keď máš energiu, trénuj normálne, nič tým nepokazíš\n  • chute pred ňou sú bežné, pomôžu poriadne raňajky, bielkoviny a kúsok horkej čokolády bez výčitiek\n' +
      '  • váha vtedy vyskočí aj o 1–2 kg, je to voda, tuk nie\n  • pri silnom krvácaní jedz viac železa: červené mäso, strukoviny, špenát\n\n' +
      '⚠️ Ak ťa bolesť každý mesiac zloží, krvácaš veľmi silno alebo menštruácia vynechala tri mesiace, choď ku **gynekológovi**. Pri diéte alebo častom tréningu to často znamená, že ješ príliš málo.'
  },
  {
    id: 'menopause', first: true,
    match: /\b(?:menopauz\w*|klimax\w*|klimakteri\w*|perimenopauz\w*|v prechode|prechod(?:om|u)?\b(?=.*\b(?:navaly|kila|pribera\w*|hormon\w*|mama|mamka|zena|brucho|potenie|spim)\b)|ma prechod|je to prechod|navaly (?:tepla|horucavy)|navaly|prestala (?:mi )?menstru\w*)\b/,
    answer: () => '🌸 V prechode klesá estrogén, ubúda sval a tuk sa ukladá skôr na brucho. Dá sa s tým robiť dosť:\n\n' +
      '  • **silový tréning 2–3× týždenne**, chráni svaly aj kosti; k tomu svižná chôdza\n  • bielkoviny ku každému jedlu, spolu asi 1,2–1,6 g na kg denne\n  • vápnik okolo 1000 mg denne: mliečne výrobky, tvrdá voda, mak, sardinky; a vitamín D\n' +
      '  • na návaly pomáha chladnejšia spálňa, vrstvy oblečenia, menej alkoholu, kávy a pálivého\n  • deficit len mierny, 200–300 kcal\n\nAk ti návaly, spánok alebo nálada berú život z rúk, povedz to **gynekológovi**, liečba existuje. Krvácanie po menopauze treba vyšetriť vždy.'
  },
  {
    id: 'cholesterol', first: true,
    match: /\bcholester\w*|\bldl\b|\btriglycerid\w*/,
    why: () => 'Nasýtené tuky zvyšujú tvorbu LDL cholesterolu v pečeni viac než samotný cholesterol v jedle. Rozpustná vláknina ho naopak pomáha vylúčiť.',
    answer: () => '🫀 Pri vyššom cholesterole rozhoduje hlavne to, aký tuk ješ:\n\n' +
      '  • uber nasýtené tuky: údeniny, slaninu, maslo, smotanu, palmový tuk, sladké pečivo\n  • pridaj olivový a repkový olej, orechy, ryby 2× týždenne\n  • každý deň ovsené vločky, strukoviny, jablká a zeleninu, vláknina LDL znižuje\n  • 150 minút pohybu týždenne a pár kíl dole, ak máš nadváhu\n' +
      '  • vajcia: zdravému človeku jedno denne väčšinou neprekáža, pri vysokom LDL alebo cukrovke sa opýtaj lekára\n\nVýsledok patrí k **lekárovi**, niekedy je dedičný a strava sama nestačí. Predpísané lieky nevysadzuj.'
  },
  {
    id: 'bones', first: true,
    match: /\bosteopor\w*|\bvapnik\w*|\b(?:pevn\w*|siln\w*|slab\w*|krehk\w*|rednut\w*|hustot\w*) kost\w*|\bkost\w* (?:pevn\w*|siln\w*|slab\w*|redn\w*|posiln\w*)|\bna kosti\b/,
    answer: () => '🦴 Kosti silnejú vtedy, keď ich zaťažuješ a máš z čoho stavať:\n\n' +
      '  • **posilňovanie 2–3× týždenne**: drepy, výpady, príťahy, tlaky\n  • pohyb, pri ktorom nesieš svoju váhu: chôdza, schody, tanec; plávanie a bicykel kostiam veľa nepridajú\n' +
      '  • vápnik okolo 1000 mg denne: pohár mlieka má asi 300 mg, 30 g tvrdého syra 250 mg, ďalej jogurt, mak, sardinky s kosťami\n  • vitamín D, hlavne v zime, a dosť bielkovín\n  • nefajčiť a s alkoholom len málo\n  • nácvik rovnováhy, napríklad stoj na jednej nohe pri umývaní zubov\n\n' +
      'Ak má osteoporózu rodič, si po menopauze alebo sa ti niečo zlomilo pri malom páde, opýtaj sa **lekára** na meranie hustoty kostí (denzitometriu). Pri diagnostikovanej osteoporóze cvič podľa fyzioterapeuta.'
  },
  {
    id: 'legs', first: true,
    match: /\b(?:opuch\w*|opuchnut\w*|napuchn\w*|tazk\w*) (?:\w+ ){0,3}?(?:noh\w*|clen\w*|lytk\w*)|\b(?:noh\w*|clen\w*|lytk\w*) (?:\w+ ){0,3}?(?:opuch\w*|opuchnut\w*|napuch\w*|ako (?:konvy|kolena|balon\w*))|\bkrcov\w* zil\w*|\bzily na noh\w*|\bkrc\w* (?:v|do) (?:noh\w*|lyt\w*)|\b(?:noh\w*|lytk\w*) (?:\w+ ){0,2}?krc\w*/,
    answer: () => '🦵 Ťažké a opuchnuté nohy po celom dni státia či sedenia bývajú bežné, krv sa z nich horšie vracia. Pomáha:\n\n' +
      '  • každú hodinu sa prejdi alebo 20× sa postav na špičky, lýtko je pumpa\n  • večer 10–15 minút nohy vyššie než srdce\n  • chôdza, bicykel, plávanie; menej soli a dosť vody\n  • kompresné pančuchy, s veľkosťou poradia v lekárni\n  • na nočné kŕče natiahni lýtko, špičku pritiahni k sebe\n\n' +
      '⚠️ **Jedna** noha náhle opuchnutá, bolestivá, teplá alebo červená môže byť trombóza, choď na pohotovosť ešte dnes. Ak sa k tomu pridá dýchavičnosť, volaj **155**. Opuchy oboch nôh, ktoré do rána nezmiznú, ukáž lekárovi.'
  },
  {
    id: 'skin', first: true,
    match: /\b(?:akne|plet\b|pleti|pletou\b|pletov\w*|vyraz(?:ky|ok|kami)|pupienk\w*|uhr(?:y|ov|ami)\b|vypadav\w* (?:mi )?vlas\w*|vlas\w* (?:mi )?(?:vypadav\w*|padaj\w*|redn\w*)|nechty|necht\w* (?:lam\w*|stiep\w*))/,
    answer: () => '✨ Pleť, vlasy a nechty jedlo ovplyvní, ale len čiastočne:\n\n' +
      '  • niektorým ľuďom akné zhoršujú sladkosti, biele pečivo, mlieko a srvátkový proteín; skús jednu vec vynechať na 6–8 týždňov a sleduj rozdiel\n  • pomáhajú ryby, orechy, zelenina, ovocie a dosť bielkovín\n  • po tréningu sa osprchuj a nenechávaj na sebe mokré tričko\n' +
      '  • vlasy vypadávajú aj pár mesiacov po prísnej diéte, chorobe alebo pri nedostatku železa\n\nPri bolestivom akné, ktoré necháva jazvy, choď ku **kožnému lekárovi**. Ak vlasy padajú vo veľkom alebo si k tomu stále unavený, nech ti všeobecný lekár skontroluje krv, železo a štítnu žľazu.'
  },
  {
    id: 'smoking', first: true,
    match: /\bfajc\w*|\bcigar\w*|\bvap(?:ujem|ovan\w*|ko|uje|ovat)\w*|\bnikotin\w*|\bsnus\w*|\biqos\w*|\bfajk\w*/,
    answer: () => '🚭 Cvičiť s cigaretou má zmysel aj tak, a prestať je to najlepšie, čo pre kondíciu spravíš. Dych sa zlepší už po pár týždňoch.\n\n' +
      '  • nefajči aspoň hodinu pred tréningom a po ňom, nikotín zvyšuje tep aj tlak; platí to aj pre vapovanie a vrecúška\n  • keď prestaneš, bežne pribudne pár kíl, lebo sa vráti chuť a spomalí sa výdaj. Zdraviu to aj tak vyjde výrazne lepšie\n' +
      '  • namiesto cigarety: pohár vody, žuvačka, mrkva, päť minút chôdze; chuť trvá len pár minút\n  • prvý mesiac nerieš diétu, stačí jesť pravidelne\n\nS odvykaním pomôže lekár alebo lekárnik (náplasti, žuvačky, lieky) a linka pomoci, jej číslo je na každej škatuľke. Bolesť na hrudi alebo dýchavičnosť pri pohybe nechaj vyšetriť.'
  },
  {
    id: 'tired-day', first: true,
    match: /\b(?:unaven\w*|ospal\w*|unav[auy]|bez energie|vycerpan\w*|vypin\w*|zaspav\w*|oci mi padaj\w*|padaju mi oci|som mrtv\w*|drieme\w*)\b.*\b(?:po obede|cez den|poobede|stale|cely den|furt|kazdy den|v praci|dlhodobo|aj ked spim|v kancelari\w*|okolo (?:druhej|tretej))\b|\b(?:po obede|cez den|poobede|stale|cely den|furt|kazdy den|dlhodobo|okolo (?:druhej|tretej))\b.*\b(?:unaven\w*|ospal\w*|unav[auy]|bez energie|vycerpan\w*|vypin\w*|zaspav\w*|oci mi padaj\w*|padaju mi oci|padaju oci|som mrtv\w*|drieme\w*|vypnut\w*)\b/,
    why: () => 'Po obede prirodzene klesá bdelosť a veľké jedlo plné rýchlych sacharidov to ešte zosilní.',
    answer: () => '🥱 Útlm po obede je do istej miery normálny. Zmierni ho:\n\n' +
      '  • menší obed s bielkovinami, zeleninou a menšou prílohou, dezert nechaj na inokedy\n  • 10 minút chôdze hneď po jedle, najlepšie vonku\n  • pohár vody a kávu najneskôr okolo druhej\n  • 7–9 hodín spánku v rovnakom čase a poriadne raňajky\n  • ak si v diéte, skontroluj, či neješ príliš málo\n\n' +
      '⚠️ Ak si bez energie celé týždne aj napriek spánku, objednaj sa k **lekárovi**. Môže za tým byť málo železa, štítna žľaza, cukor v krvi alebo dýchanie v spánku, hlavne keď chrápeš.'
  },
  {
    id: 'kids', first: true,
    match: /^(?!.*\b(?:pri|po|ked|kym|az|medzi|kvoli|so?|popri) (?:\w+ )?(?:det\w*|dietat\w*|syn\w*|dcer\w*)\b)(?=.*\b(?:syn(?:ovi|a|om|ov)?|synak\w*|dcer[aeuiy]\w*|dcerk\w*|dietat\w*|dieta (?:neje|nechce|ma|je|jest|sport|cvic|sa)|det(?:i|om|mi|och|ska|sky|ske)\b|decko|decka|skolak\w*|skolkar\w*|vnuk\w*|vnuck\w*|vnucat\w*|malemu|malej|maly ma|mala ma|drobc\w*|tinedzer\w*|puberta\w*)\b)(?=.*\b(?:sport\w*|cvic\w*|posil\w*|cink\w*|gym\w*|nadvah\w*|pri tele|obez\w*|jest|neje|nejedia|nejest|zelenin\w*|strav\w*|pohyb\w*|kil\w*|chudn\w*|schudn\w*|trenin\w*|trenov\w*|bucl\w*|diet\w*|rozk\w*|mobil\w*|rokov|desat|dvanast|strnast)\b)(?!.*\b(?:zjedl\w* som|som zjed\w*|dojed\w*)\b)/,
    answer: () => '🧒 Deťom kalórie nepočítaj a diétu nedrž, rastú. Funguje, keď sa zmení domácnosť, nie dieťa:\n\n' +
      '  • hodina pohybu denne, akéhokoľvek: ihrisko, bicykel, plávanie, tanec\n  • jedlo pri stole bez obrazovky, vy rozhodujete čo a kedy, dieťa koľko\n  • zeleninu ponúkaj stále znova v malom množstve a nechaj ho pomáhať pri varení, na novú chuť treba aj 10–15 pokusov\n' +
      '  • sladené nápoje nahraď vodou, sladkosť nedávaj za odmenu\n  • posilňovať môže už školák, ak vie počúvať trénera: vlastná váha, ľahké činky a technika; rast to nezastaví\n  • o váhe pred dieťaťom nehovor, posmech situáciu zhorší\n\nPri nadváhe, chudnutí alebo veľmi jednostrannom jedle sa poraď s **detským lekárom**. FitMind je pre ľudí od 16 rokov, denník mu tu preto neveď.'
  },
  {
    id: 'senior', first: true,
    match: /\b(?:mam|po|ma|v) (?:uz )?(?:6[0-9]|7[0-9]|8[0-9]|sestdesiat\w*|sedemdesiat\w*|osemdesiat\w*)(?: (?:rokov|rokoch|r|rokmi))?\b(?=.*\b(?:cvic\w*|zacat|zacinat|neskoro|pohyb\w*|sport\w*|cink\w*|posil\w*|trenin\w*|vhodn\w*|hyb\w*)\b)(?!.*\bkg\b)|\b(?:v (?:mojom|tomto|jeho|jej) veku|v starobe|vyssi\w* vek\w*|dochod\w*|senior\w*|na stare kolena)\b(?=.*\b(?:cvic\w*|zacat|neskoro|pohyb\w*|sport\w*|cink\w*|posil\w*|hyb\w*)\b)|\b(?:mam[aeu]|otec|otca|rodic\w*|babk\w*|dedk\w*|svokr\w*) (?:\w+ ){0,4}?(?:sestdesiat\w*|sedemdesiat\w*|6\d|7\d|dochod\w*)/,
    answer: () => '🌳 Neskoro nie je. Sval aj rovnováha sa zlepšia aj po sedemdesiatke, a práve sila rozhoduje o tom, či zvládneš schody a nákup.\n\n' +
      '  • chôdza 20–30 minút väčšinu dní, tempom, pri ktorom vieš hovoriť\n  • 2× týždenne sila: vstávanie zo stoličky, kliky o stenu, príťah gumy, výstup na schod; 2 série po 8–12\n  • každý deň rovnováha: stoj na jednej nohe pri linke\n  • bielkoviny ku každému jedlu, vo vyššom veku treba skôr 1–1,2 g na kg\n  • pridávaj pomaly, svaly môžu cítiť záťaž, kĺby bolieť nemajú\n\n' +
      'Pri srdcových problémoch, vysokom tlaku, cukrovke alebo po operácii sa najprv poraď s **lekárom**. Pri bolesti na hrudi alebo závrate hneď prestaň.'
  },
  {
    id: 'cold', first: true,
    match: /\botuz\w*|\b(?:studen\w*|ladov\w*) (?:sprch\w*|vod\w*|kupel\w*|kad\w*)|\bdo jazera v (?:zime|januari|decembri)|\bzimn\w* plavan\w*|\bice bath/,
    answer: () => '🧊 Otužovanie môžeš skúsiť, len postupne a nikdy nie samo do vody:\n\n' +
      '  • prvé dva týždne ukonči teplú sprchu 15–30 sekundami studenej\n  • potom pridávaj po 15 sekundách, dýchaj pomaly a dlho vydychuj\n  • vonku začni na jeseň, vždy s niekým, pár minút, ráno-večer podľa pocitu a bez potápania hlavy\n  • po vode sa obleč a rozhýb, horúca sprcha hneď nie je dobrý nápad\n\n' +
      'Na chudnutie to výrazne nepomáha a hneď po silovom tréningu môže studený kúpeľ mierne brzdiť rast svalov. ⚠️ Pri chorobe srdca, vysokom tlaku, astme, epilepsii alebo v tehotenstve len po dohode s **lekárom**.'
  },
  // --- Jedlo ---
  {
    id: 'swap', first: true,
    match: /\b(?:nahrad\w*|nahrada|nahradu|zamen(?:it|im|i)\w*|vymen(?:it|im)\w*|alternativ\w*|miesto coho|co namiesto|namiesto (?:\w+ )?(?:cukr\w*|masl\w*|smotan\w*|majonez\w*|mliek\w*|muk\w*|ryz\w*|chleb\w*|vaj\w*|cestovin\w*|chips\w*|cips\w*|soli|mas[oa])|cim (?:ine\w*|iny\w*|by som|osladit|zahustit)|odlahc\w*|(?:fit|zdravs\w*|lahs\w*) (?:verzi\w*|variant\w*)|da sa (?:to )?bez|co (?:ine )?(?:mozem|tam) (?:dat|liat|hodit)|nemam doma|doslo mi|dosla mi|dosli mi)\b(?!.*\b(?:trening|cvicen|cvik|klik|noc|posteli|aut[eao]|kolies|pneumat|koles|zapast|trener|kil[ao]?\b)\w*)/,
    answer: (_ctx, text = '') => {
      const found = pick(SWAPS, text);
      if (found) return `🔄 **Čím nahradiť ${found[1]}:**\n\n${found[2].map(x => `  • ${x}`).join('\n')}`;
      return '🔄 Skoro každé jedlo sa dá odľahčiť:\n\n  • smotana → grécky jogurt alebo smotana na varenie s 10–12 % tuku\n  • majonéza → jogurt s horčicou\n  • vyprážanie → rúra alebo teplovzdušná fritéza\n  • polovicu prílohy vymeň za zeleninu\n  • menej oleja: lyžica má okolo 120 kcal\n\nNapíš, čo presne chceš nahradiť, napríklad „čím nahradiť majonézu“.';
    }
  },
  {
    id: 'cheat', first: true,
    match: /\bcheat\w*|\bcit ?day|\b(?:hriesn\w*|volnejs\w*|prasac\w*|voln\w* jedl\w*) ?(?:den|dni|jedl\w*|obed\w*|vecer\w*)?\b(?=.*\b(?:tyzd\w*|raz|mozem|ok|pokaz\w*|vadi|diet\w*|kazd\w*|ano|smiem|cas\w*)\b)|\b(?:den|vecer)\b.*\b(?:jem co chcem|co len chcem|bez (?:pocitania|pravidiel|ratania)|nic neratam|nepocitam)\b/,
    why: () => 'Rozhoduje priemer za celý týždeň. Šesť dní po 400 kcal pod cieľom je 2400 kcal, jeden neviazaný deň ich vie celé zmazať.',
    answer: ctx => {
      const goal = num((ctx.profile as any)?.targetCalories);
      return '🍕 Raz týždenne si niečo voľnejšie pokojne daj, len radšej **voľné jedlo než celý voľný deň**.\n\n' +
        '  • jedno jedlo navyše o 500–800 kcal týždeň nepokazí, neviazaný deň vie zjesť celý týždenný deficit\n  • naplánuj ho na oslavu alebo reštauráciu a vychutnaj si ho bez výčitiek\n  • ostatné jedlá toho dňa nechaj normálne, s bielkovinami, nehladuj vopred\n  • ďalší deň pokračuj ako obvykle, nič nedobiehaj\n\n' +
        'Ak sa z voľného jedla pravidelne stáva prejedanie, ktoré nevieš zastaviť, deficit je asi príliš prísny. Uber z neho, a keby ťa to trápilo, ozvi sa odborníkom na chutzit.sk.';
    }
  },
  {
    id: 'overate', first: true,
    match: /\b(?:prejed\w*|prezral\w*|prezr\w*|prezer\w*|prestrelil\w*|prepalil\w*|prehnal\w*|najed\w* (?:som )?(?:sa )?(?:ako|do)|napchav\w*|obzral\w*|obzer\w*|vyzral\w*|(?:vyjed\w*|vyjem|vyjest|vybiel\w*|vyluxuj\w*|vyplien\w*) (?:celu |cely |vsetko z |nam )*(?:chladn\w*|spajz\w*))\b(?!.*\b(?:kazdy (?:den|vecer)|neviem prestat|zachvat\w*|pravidelne)\b)|\bdohan\w*|\bvynahrad\w*|\bvykompenz\w*|\bmam (?:dnes |zajtra )?(?:ubrat|hladovat|jest menej)\b.*\b(?:vcera\w*|vikend\w*|svadb\w*|oslav\w*|vianoc\w*)/,
    why: () => 'Najčastejšie preto, že telo cez deň dostane málo: vynechané raňajky, malý obed alebo prísna diéta sa večer ozvú. Pridá sa k tomu únava, stres, nuda a zvyk jesť pri obrazovke.\n\n  • skús týždeň poriadny obed a okolo štvrtej desiatu s bielkovinami\n  • večeru si daj na tanier a za stôl, nie z chladničky\n  • choď spať skôr, nevyspatie zvyšuje chuť do jedla\n\nJeden taký večer nič nepokazí, na kilogram tuku treba približne 7700 kcal navyše. Ak máš pocit, že to nevieš zastaviť, na **chutzit.sk** ti poradia zadarmo.',
    answer: (_ctx, text = '') => /\b(?:vzdy|stale|casto|kazd\w*|zase|opat|pravideln\w*)\b/.test(text) ? '🌙 Keď sa to opakuje, takmer vždy je za tým **málo jedla cez deň**, únava alebo zvyk, nie slabá vôľa.\n\n  • nevynechávaj raňajky a obed a okolo štvrtej si daj desiatu s bielkovinami, napríklad jogurt s orechmi\n  • večeru naplánuj vopred a zjedz ju pri stole\n  • po večeri si umy zuby a choď z kuchyne, čaj alebo sprcha pomôžu prečkať prvých 15 minút\n  • sladkosti a čipsy nekupuj do zásoby, na dohľad nechaj ovocie\n\n' +
      'Na druhý deň nehladuj, inak sa to zopakuje. Ak máš pri tom pocit, že nevieš prestať, alebo sa potom trápiš výčitkami, ozvi sa na **Chuť žiť 0800 221 080**, poradia ti zadarmo a anonymne.' :
      '🙂 Nič si nepokazil. Jeden deň ani víkend o výsledku nerozhodne.\n\n' +
      '  • **dnes jedz normálne**, raňajky nevynechávaj a nehladuj, inak večer príde ďalší nájazd\n  • daj si vodu, zeleninu a bielkoviny ku každému jedlu\n  • choď sa prejsť, tréning si netreba dávať za trest\n  • na váhu sa postav až o 3–4 dni, dovtedy ukazuje hlavne vodu a soľ\n\n' +
      'Zapíš to pokojne aj spätne, bude sa ti ľahšie plánovať. Ak sa ti to stáva často a nevieš prestať, pomôžu odborníci na **chutzit.sk**, nie prísnejšia diéta.'
  },
  {
    id: 'eating-out', first: true,
    match: /\b(?:co|ako|cim|aky|odporuc\w*|porad\w*|najlepsi\w*|vybrat|objednat|mozem)\b(?!.*\b(?:som|sme) (?:si )?(?:mal\w*|dal\w*|jedol|jedla|zjed\w*)\b)(?=.*\b(?:mekac\w*|mc ?donald\w*|kfc|burger king\w*|fast ?food\w*)\b)|\b(?:all ?inclusive|bufet\w*|svedsk\w* stol\w*|(?:v|do|z) (?:restik\w*|restaur\w*|cin[aeyu]\w*|mekac\w*|fast ?food\w*|hotel\w*)|restaur\w* (?:ako|co)|z (?:listka|jedalneho listka|menu)|stravovat vonku|jem (?:len |iba |stale )?vonku|jest vonku|obed s klient\w*|sluzobn\w*|dovolenk\w*|pri mori|svadb[auyeo]\w*|oslav[auyeo]\w*|grilovack\w*|vianoc\w*|sviatk\w*|velk\w* no[cv]\w*|na navsteve|u (?:svokry|babky)|svokra|firemn\w* vecier\w*)\b(?=.*\b(?:ako|co|jak|dieta|diet[auy]|prezit|neprehn\w*|prehn\w*|nepribr\w*|pribr\w*|priberan\w*|rozumne|zdravo|vybrat|objedn\w*|zvladn\w*|ustraz\w*|poradis|strategi\w*|help|forma|formu|cvicit|odmietn\w*|chudn\w*|chudn|normalne|kalori\w*|pocitat|naklada|uraz\w*|katastrof\w*|nepriber\w*)\b)|\bobjedn\w*\b.*\b(?:restik\w*|restaur\w*|cine|cinan\w*|aby som nepribr\w*|nech to neprezen\w*)\b/,
    answer: (_ctx, text = '') => {
      if (/\bmekac\w*|\bmc ?donald\w*|\bkfc\b|\bburger king\b|\bfast ?food\w*/.test(text)) return '🍔 **Fast food s rozumom** (čísla sú približné)\n\n  • hamburger 250 kcal, cheeseburger 300, 6 kuracích nugiet 260, Big Mac 500\n  • malé hranolky 230 kcal, veľké 430\n  • kola 0,4 l 170 kcal, verzia zero 0\n\nDobrá voľba je burger alebo nugety, k tomu šalát či malé hranolky a zero alebo voda: spolu okolo 500 až 600 kcal. Najviac pridajú veľké hranolky, majonézové omáčky, sladený nápoj a zmrzlina.\n\nPotom mi napíš, čo si mal, napríklad „Big Mac a malé hranolky“, a zapíšem to.';
      const trip = /inclusive|dovolenk|\bmori|hotel|sluzobn|bufet|svedsk/.test(text), feast = /svadb|oslav|vianoc|sviatk|velk\w* no|svokr|babk|grilov|navstev|vecier/.test(text);
      const lines = trip ? ['🏖️ **Dovolenka a bufet**', '', '  • prvý tanier: polovica zelenina, k tomu mäso, ryba alebo vajcia; potom desať minút počkaj', '  • dezert raz denne, ten, na ktorý sa naozaj tešíš', '  • pi hlavne vodu, miešané drinky a džúsy pridajú aj 200 kcal na pohár', '  • choď pešo, plávaj, dvakrát za týždeň 15 minút s vlastnou váhou stačí, svaly za dva týždne nezmiznú']
        : feast ? ['🎉 **Oslavy, sviatky a návštevy**', '', '  • neprichádzaj vyhladovaný, predtým si daj jogurt alebo vajcia', '  • najprv mäso a zelenina, potom to, na čo máš najväčšiu chuť; dupľu nemusíš', '  • jeden pohár alkoholu, jeden vody', '  • na „daj si ešte“ pomôže „bolo to výborné, zabalíš mi kúsok domov?“', '  • rátaj hlavné dni, nie celé dva týždne; medzi nimi jedz ako obvykle a choď na prechádzku']
          : ['🍽️ **Jedlo v reštaurácii**', '', '  • hľadaj slová grilované, pečené, varené; vyprážané a „v smotanovej omáčke“ mávajú o 200–400 kcal viac', '  • omáčku a dresing pýtaj bokom, prílohu vymeň za zeleninu alebo si daj polovicu', '  • v číne mäso so zeleninou a varenú ryžu namiesto vyprážaných rezancov, pri burgri vynechaj hranolky alebo majonézu', '  • pi vodu a dezert si daj na polovicu s niekým'];
      return [...lines, '', 'Potom mi stačí napísať, čo si mal, napríklad „v reštaurácii rezeň so zemiakmi“, odhadnem to. Jeden deň nad cieľom nič nerozhodne.'].join('\n');
    }
  },
  {
    id: 'vegan', first: true,
    match: /^(?!.*\b(?:navrhn\w*|vymysli\w*|zostav\w*|poskladaj|sprav mi|jedalnic\w*|menu)\b)(?!.*\b(?:co (?:si |mu |jej |im |mi |nam |nej |tomu )?(?:dnes |zajtra )?(?:dat|dam|uvarit|uvarim|navarit|varit|mam (?:si )?dat|moze jest|mozem jest))|.*\b(?:co|nieco|tip\w*|napad\w*) (?:\w+ ){0,3}?na (?:\w+ )?(?:obed|veceru|ranajky|snidan\w*|desiatu|olovrant)\b).*?(?:\b(?:vegan\w*|vegetarian\w*|rastlinn\w* strav\w*|bezmasit\w* strav\w*|na rastlinach|(?:bez|prestat jest|prestal\w* (?:som )?jest|prestanem jest|prestavam jest|nejem|nejest) mas[oa])\b(?!.*\b(?:jedalnic\w*|recept\w*|navrhn\w*|menu|na (?:obed|veceru|ranajky)|co (?:si )?(?:dat|uvarit|navarit|mam dnes))\b))/,
    answer: ctx => {
      const kg = currentWeight(ctx);
      return '🌱 Bez mäsa sa dá žiť zdravo aj naberať svaly, len treba postrážiť pár vecí:\n\n' +
        `  • **bielkoviny**${kg ? ` (pri tvojej váhe aspoň ${Math.round(kg * 1.4)} g denne)` : ''}: tofu, tempeh, seitan, šošovica, fazuľa, cícer, sójový jogurt; ak ješ mliečne a vajcia, je to ľahké\n` +
        '  • **vitamín B12** pri vegánskej strave dopĺňaj vždy, z rastlín ho nezískaš\n  • **železo** zo strukovín a semienok jedz s paprikou či citrónom, čaj a kávu si daj až hodinu po jedle\n' +
        '  • vápnik (obohatené nápoje, mak, tofu), jód, vitamín D a omega-3 z vlašských orechov, ľanu alebo rias\n\nPrechádzaj postupne, začni tromi dňami v týždni. Po pár mesiacoch si daj skontrolovať krv. Napíš „vegetariánsky jedálniček“ alebo „vegánsky jedálniček na týždeň“ a zostavím ti ho.';
    }
  },
  {
    id: 'pollen', first: true,
    match: /\balergi\w* na (?:\w+ )?(?:pel\w*|trav\w*|briez\w*|burin\w*|ambroz\w*|prach\w*|rozto\w*|mack\w*|ps[aiy]\w*|srst\w*|plesn\w*)|\bsenn\w* nadch\w*|\bpelov\w* alergi\w*/,
    answer: () => '🌼 Tvoje návrhy jedál sa tým nemenia, ale pár vecí pomôže:\n\n  • v čase peľu cvič radšej dnu alebo hneď po daždi, po tréningu vonku sa osprchuj a prezleč\n  • pri peli z brezy niekomu svrbí v ústach po surovom jablku, orechoch, mrkve či zeleri; uvarené väčšinou neprekážajú\n  • ak máš inhalátor alebo lieky, maj ich pri tréningu so sebou\n\nKeď ti po nejakom jedle svrbí v ústach, napíš mi napríklad „mám alergiu na jablká“ a budem ho vynechávať. Pri opuchu alebo dýchavičnosti volaj 155.'
  },
  {
    id: 'lactose', first: true,
    match: /^(?!.*\b(?:navrhn\w*|vymysli\w*|zostav\w*|poskladaj|sprav mi|jedalnic\w*|menu)\b)(?!.*\b(?:co (?:si |mu |jej |im |mi |nam |nej |tomu )?(?:dnes |zajtra )?(?:dat|dam|uvarit|uvarim|navarit|varit|mam (?:si )?dat|moze jest|mozem jest))|.*\b(?:co|nieco|tip\w*|napad\w*) (?:\w+ ){0,3}?na (?:\w+ )?(?:obed|veceru|ranajky|snidan\w*|desiatu|olovrant)\b).*?(?:\b(?:lakto\w*|bezlakto\w*|lepok\w*|lepku|bezlepk\w*|celiak\w*|celiat\w*|gluten\w*)\b(?!.*\b(?:jedalnic\w*|recept\w*|navrhn\w*|menu|na (?:obed|veceru|ranajky))\b)|\b(?:po )?(?:mlie\w*|jogurt\w*|zmrzlin\w*|latte)\b.*\b(?:nafuk\w*|skrc\w*|skvrk\w*|hnack\w*|nerob\w* (?:mi )?dobre|na wc|na zachod|neznas\w*|zle mi)\b|\b(?:nafuk\w*|hnack\w*|neznas\w*)\b.*\b(?:mlie\w*|psenic\w*)\b)/,
    answer: (_ctx, text = '') => {
      const gluten = '🌾 **Pri celiakii** musí ísť lepok preč úplne a natrvalo, aj omrvinky zo spoločného hriankovača. Bezpečné sú ryža, zemiaky, kukurica, pohánka, pšeno, strukoviny, mäso, vajcia, ovocie, zelenina a výrobky označené ako bezlepkové, aj ovos len s takým označením.\n\n' +
        '**Len podozrenie?** Najprv choď na krvný test k lekárovi a až potom lepok vynechaj, inak test nič neukáže. Bez celiakie či citlivosti ho vynechávať netreba.';
      const milk = '🥛 **Laktóza:** ak ťa po mlieku nafukuje, vynechaj ho na dva týždne a potom skús znova. Väčšina ľudí znesie tvrdé syry, jogurt a malé množstvo mlieka. Bezlaktózové výrobky majú rovnaké kalórie, vápnik aj bielkoviny. V lekárni je aj enzým laktáza. **Alergia na mliečnu bielkovinu** je niečo iné, tam bezlaktózové mlieko nepomôže.';
      const g = /lepok|lepk|celia|glut|psenic/.test(text), m = /lakt|mlie|jogurt|zmrzlin|latte/.test(text);
      return `${g === m ? `${gluten}\n\n${milk}` : g ? gluten : milk}\n\nKrv v stolici, chudnutie alebo dlhé hnačky nechaj vyšetriť.`;
    }
  },
  {
    id: 'weigh-food', first: true,
    match: /(?=.*\b(?:vaz(?:it|im|i|ene|ena)|odvaz\w*|zvaz\w*|odmer\w*|odhad\w*|zapis\w*|ratat|pocitat|vahou|vahy|gramovk\w*|od oka|gram\w*|mysleny|kolko je)\b)(?=.*\b(?:surov\w*|varen\w*|uvaren\w*|such\w*|upecen\w*|pecen\w*|bez vahy|nemam (?:kuchynsku )?vahu|kuchynsk\w* vah\w*|dlan\w*|pastou|past\b|hrst\w*|lyzic\w*|od oka|rukou|porci\w*)\b)(?!.*\b(?:zjed\w*|som (?:si )?dal\w*|mal\w* som|kalori\w*|kcal|bielkovin\w*)\b)/,
    why: () => 'Pri varení ryža a cestoviny nasajú vodu, mäso ju naopak stratí. Kalórie sa nezmenia, zmení sa len váha.',
    answer: () => '⚖️ Dá sa oboje, len to nemiešaj. Presnejšie je vážiť **surové a suché**; ak vážiš hotové, napíš mi „varená ryža 180 g“.\n\n' +
      '  • 60 g suchej ryže ≈ 170 g varenej, 80 g suchých cestovín ≈ 200 g varených\n  • 200 g surového kuracieho ≈ 150 g upečeného\n\n**Bez váhy pomôže ruka:**\n' +
      '  • mäso či ryba: dlaň bez prstov ≈ 100–120 g\n  • príloha: zovretá päsť ≈ 150 g varenej\n  • orechy: hrsť ≈ 30 g, tuk alebo arašidové maslo: palec ≈ 15 g (lyžica)\n  • zelenina: dve päste\n\nNapísať mi môžeš aj „tanier“, „miska“ alebo „malá porcia“, odhadnem to.'
  },
  {
    id: 'cheap', first: true,
    match: /^(?!.*\b(?:navrhn\w*|vymysli\w*|zostav\w*|poskladaj|sprav mi|jedalnic\w*|menu)\b)(?!.*\b(?:co (?:si |mu |jej |im |mi |nam |nej |tomu )?(?:dnes |zajtra )?(?:dat|dam|uvarit|uvarim|navarit|varit|mam (?:si )?dat|moze jest|mozem jest))|.*\b(?:co|nieco|tip\w*|napad\w*) (?:\w+ ){0,3}?na (?:\w+ )?(?:obed|veceru|ranajky|snidan\w*|desiatu|olovrant)\b)(?!.*\blacn\w* (?:\w+ )?(?:obed|vecer[aeu]|ranajky|desiat\w*|olovrant|jedlo) (?:do|na|bez|pre|z|s|pod)\b).*?(?:\b(?:lacn\w*|usetri\w*|usporn\w*|rozpocet\w*|za malo penaz\w*|za par eur|draz?s\w*|je drah\w*|drahe|eur (?:na|za)|do vyplat\w*|vyplat[auy] nestaci|zruinuj\w*|nemam peniaze|nizk\w* rozpoc\w*)\b(?=.*\b(?:jest|jedl\w*|strav\w*|bielkovin\w*|zdrav\w*|nakup\w*|potravin\w*|fit|kura|losos|den|tyzden|varit|svaly|makr\w*)\b)(?!.*\b(?:recept\w*|navrhn\w*|vecer[ua]|obed)\b))/,
    answer: () => '💶 Zdravo sa dá jesť aj lacno, najdrahšie bývajú hotové „fit“ výrobky.\n\n**Lacné bielkoviny:** vajcia, tvaroh, šošovica, fazuľa, kuracie stehná a celé kura, tuniak a sardinky v konzerve, mlieko.\n' +
      '**Lacné prílohy:** ovsené vločky, ryža, zemiaky, cestoviny.\n**Zelenina:** mrazená, kapusta, mrkva a to, čo je v sezóne.\n\n  • var na dva až tri dni naraz a polovicu zamraz\n  • nakupuj podľa zoznamu a najedený, pozeraj cenu za kilo\n  • mäso kupuj v akcii a hneď porciuj do mrazničky, losos nahradí makrela alebo sardinky\n\nNapíš „nákupný zoznam“ alebo „navrhni lacný obed“ a pripravím ti ho.'
  },
  {
    id: 'labels', first: true,
    match: /\b(?:na obale|etiket\w*|eck[aou]\w*|ecok|zlozeni\w*|bez pridan\w* cukr\w*|light vyrob\w*|priemyseln\w* spracovan\w*|ultraspracovan\w*|konzervant\w*|na co (?:sa )?(?:mam )?pozerat|nutriscore|nutri score)\b(?!.*\d)/,
    answer: () => '🏷️ Na obale stačia tri pohľady:\n\n' +
      '  • **tabuľka na 100 g**, nie na „porciu“; bielkoviny nad 10 g sú fajn, cukry nad 15 g je sladkosť, soľ nad 1,5 g je veľa\n  • **zloženie** je zoradené podľa množstva, prvé tri položky hovoria takmer všetko\n  • pri jogurte hľadaj len mlieko a kultúry, pri šunke aspoň 90 % mäsa, pri chlebe celozrnnú múku na prvom mieste\n\n' +
      '„Bez pridaného cukru“ neznamená bez cukru, sladiť môže ovocná šťava či ďatle. „Light“ často znamená menej tuku, no viac cukru. Povolené éčka sú posúdené ako bezpečné a niektoré sú obyčajné, napríklad E300 je vitamín C. Zmysel má skôr jesť menej údenín a sladkostí než sa báť čísel.\n\nKód z obalu mi môžeš naskenovať pri pridávaní jedla.'
  },
  {
    id: 'recipe', first: true,
    match: /\b(?:ako (?:dlho )?(?:spravit|urobit|pripravit|uvarit|upiect|piect|varit|sa (?:robia|robi|vari|varia|pecie|pecu)|robis|na to|osmazit|dusit)|ako dlho|recept\w*|postup\w*|na kolko stupnov|kolko minut)\b.*\b(?:kurac\w*|prsia|prs\b|batat\w*|zemiak\w*|palacin\w*|lievanc\w*|ryz[aeuy]|losos\w*|ryb[auy]|tresk\w*|vaj(?:c|ic|ec)\w*|sosovic\w*|fazul\w*|cicer\w*|vlock\w*|kas[aeu]|cestovin\w*|spaget\w*)|\b(?:kurac\w*|mas[oa]|prsia|losos\w*)\b.*\b(?:such\w*|podras\w*|tvrd\w*)\b.*|\b(?:palacin\w*|lievanc\w*|batat\w*|zemiak\w*|losos\w*|kurac\w*|vlock\w*)\b.*\b(?:recept|postup|ako dlho|ako na to)\b/,
    answer: (_ctx, text = '') => pick(COOK, text)?.[1] || '👩‍🍳 Napíš mi, čo chceš pripraviť, napríklad „ako dlho piecť batáty“ alebo „proteínové palacinky recept“. Ak máš doma suroviny a nevieš čo s nimi, napíš „mám vajcia, papriku a syr, čo z toho?“.'
  },
  {
    id: 'detox', first: true,
    match: /\bdetox\w*|\bocist\w* (?:kur\w*|tel\w*|organizm\w*)|\bprecist\w* (?:telo|organizm\w*|peceň|pecen)|\bstavov\w* (?:kur\w*|diet\w*)|\bkur[auy] zo stiav|\bodkysl\w*|\bspalovac\w* tuk\w*|\bl karnitin\w*|\bkarnitin\w*|\bjablcn\w* ocot/,
    answer: () => '🍵 Detox kupovať netreba, telo čistia **pečeň a obličky** každý deň zadarmo.\n\n' +
      '  • po šťavových kúrach ubudne voda a sval, po návrate k jedlu sa kilá vrátia\n  • „detoxikačné“ čaje často len preháňajú\n  • spaľovače tukov sú hlavne kofeín, rozdiel je v desiatkach kalórií a vedia rozbúšiť srdce\n  • jablčný ocot ani karnitín výsledok nezmenia a ocot škodí zubom\n\n' +
      'Čo naozaj pomôže po náročných dňoch: voda, zelenina, vláknina, menej alkoholu a dobrý spánok. Pri problémoch s pečeňou alebo obličkami sa takýmto kúram vyhni úplne a poraď sa s lekárom.'
  },
  {
    id: 'salt',
    match: /\b(?:menej|bez|malo|vela|obmedzit|znizit)\b.*\b(?:sol[iu]?t?|solit|solenia|sodik\w*)\b|\bdochut\w*|\bneslan\w*|\b(?:presol\w*|prisol\w*)\b/,
    why: () => 'Priveľa soli zvyšuje krvný tlak a zadržiava vodu. Odporúčaná hranica je 5 g denne, teda jedna čajová lyžička aj s tou, čo je už v hotových potravinách.',
    answer: () => '🧂 Dospelému stačí do **5 g soli denne**, teda jedna čajová lyžička. Najviac jej nie je zo soľničky, ale z pečiva, údenín, syrov a hotových jedál.\n\n' +
      '**Chuť dodá aj bez soli:**\n  • do polievky ligurček, petržlen, bobkový list, celé korenie, opražená cibuľa a cesnak\n  • na mäso rasca, majorán, paprika, tymian, rozmarín\n  • na záver pár kvapiek citróna alebo octu, kyslé nahradí slané prekvapivo dobre\n  • bujónové kocky a hotové zmesi pozri na obale, bývajú hlavne zo soli\n\n' +
      'Uberaj pomaly, po dvoch až troch týždňoch si jazyk zvykne. Soľ s draslíkom si pri chorých obličkách alebo liekoch na tlak najprv over u lekára.'
  },
  // --- Tréning ---
  {
    id: 'chair', first: true,
    match: /\b(?:v sede|posediacky|na stolick\w*|na stolic\w*|zo stolick\w*|na voziku)\b.*\b(?:cvic\w*|cvik\w*|nieco|hybat|posil\w*|treni\w*|da sa|dalo by)\b|\b(?:cvic\w*|cvik\w*|hybat|posil\w*|treni\w*|nieco|dalo by sa|da sa)\b.*\b(?:v sede|posediacky|na stolick\w*|na stolic\w*)\b/,
    why: () => 'Aj v sede pracujú stehná, chrbát, ruky a stred tela. Kĺby pritom nenesú celú váhu.',
    answer: () => '🪑 **Cvičenie v sede na stoličke, asi 10 minút**\n\nStolička pevná, bez koliesok, chodidlá celé na zemi, chrbát rovný.\n\n' +
      '  • pochod v sede: striedavo dvíhaj kolená, 1 minúta\n  • vystieranie nohy dopredu, hore podržať 3 sekundy: 10× každá\n  • stláčanie lopatiek k sebe: 10×\n  • dvíhanie rúk nad hlavu, prípadne s polliterkou vody: 10×\n  • výpony na špičky v sede: 15×\n  • vstávanie zo stoličky, ruky si pokojne pomôžu: 5–8×\n\n' +
      'Po minúte oddychu to zopakuj ešte raz. Stačí 3× týždenne, pokojne aj každý deň. Ak niečo zabolí alebo sa ti zatočí hlava, prestaň a povedz o tom lekárovi.'
  },
  {
    id: 'rest-day', first: true,
    match: /\brest day|\brestday|\bvoln\w* den\b(?!.*\bjem\b)|\b(?:dnes|dneska|zajtra)\b.*\b(?:necvic\w*|netren\w*|nejdem (?:do|cvicit|behat)|vynech(?:am|avam|at)\w*|vypust\w*|oddych\w*|pauz\w*|volno)\b(?!.*\b(?:ranajk|obed|vecer|jedl)\w*)|\b(?:necvicim|netrenujem|nejdem cvicit|vynecham trening|vynecham to|pauza)\b.*\b(?:dnes|dneska)\b/,
    why: () => 'Sval nerastie počas tréningu, ale po ňom, keď ho telo opravuje. Bez voľna výkon klesá a pribúda bolesť.',
    answer: () => '🛋️ V poriadku, oddych patrí k tréningu. Telo sa práve vtedy opravuje a silnie, takže voľný deň ti nič nepokazí.\n\n' +
      '  • ak máš chuť, stačí prechádzka 20–30 minút alebo pár minút strečingu\n  • jedz normálne, bielkoviny neuberaj\n  • choď spať o niečo skôr\n\nRozumné sú 2–3 voľné dni týždenne. Zajtra mi napíš, ako to išlo.'
  },
  {
    id: 'technique', first: true,
    match: /^(?!.*\bbol(?:i|ia|ieva|elo|el|ela)\b.*\b(?:chrbat|kriz\w*)\b)(?=.*\b(?:drep\w*|mrtv\w* tah\w*|deadlift\w*|bench\w*|klik\w*|plank\w*|vypad\w*|zhyb\w*|veslov\w*|pritah\w*|brusak\w*|tlak\w* (?:nad hlavu|na ramena|na lavicke)|cvik\w*)\b)(?!.*\bcviky na\b)(?=.*\b(?:ako (?:spravne|sa|mam|ho|to|hlboko|sirok\w*|na)|jak (?:spravne|sa|mam|hlboko)|spravn\w*|technik\w*|chyb\w*|zle|lakt\w*|kolen\w* (?:mi )?(?:ide|idu|pada|padaj\w*|dnu)|padaj\w*|padne|gulat\w*|chrbat\w*|kam|krivo|nakrivo|dych\w*|nadych\w*|kriz\w*|zadok|pozerat|necitim|citim|strac\w*|uplne|balans\w*|rovnovah\w*|prehnut\w*|zdvih\w* (?:sa )?paty|spodn\w* poloh\w*)\b)(?!.*\b(?:bol[ie]|bolest\w*|kolko|ako casto|plan)\b)/,
    answer: (_ctx, text = '') => {
      const m = pick(MOVES, text);
      if (m) return `🏋️ **${m[1]}**\n\n${m[2].map(x => `  • ${x}`).join('\n')}\n\n${m[3]}\n\nNatoč sa z boku na mobil, chybu uvidíš hneď. Pri ostrej bolesti cvik preruš.`;
      return '🏋️ Pri každom cviku platí:\n\n  • najprv ľahká váha a pomalý pohyb, až potom pridávaj\n  • brucho spevnené, chrbát v prirodzenom prehnutí\n  • pri námahe vydychuj, pri spúšťaní nadychuj\n  • rozsah, ktorý ovládaš bez švihu\n\nNapíš, ktorý cvik ťa zaujíma, napríklad „ako správne robiť drep“.';
    }
  },
  {
    id: 'sets', first: true,
    match: /\b(?:kolko|kelo|kolik|aky pocet|idealn\w* pocet)\b.*\b(?:seri\w*|opakovan\w*|setov|repov)\b|\b\d ?x ?\d{1,2}\b.*\b(?:alebo|ci|vs|staci|lahk\w*|pridat|dost)\b|\b(?:pauz\w*|oddych\w*|rest|odpocin\w*|minuta|cakat|prestavk\w*)\b.*\b(?:medzi (?:seri\w*|cvikmi)|seriami)\b|\bmedzi seriami\b|\b(?:kedy|mam|mozem|ako|kolko)\b.*\b(?:prida\w*|nalozit|zvysit|zacat|zvolit)\b.*\b(?:vah\w*|kil[aoá]\w*|kg|kotuc\w*|cink\w*|os|osi|zavazi\w*|opakovan\w*)\b|\bak[ue]\w* (?:tazk\w* )?(?:vah\w*|zavazi\w*|cink\w*|jednoruc\w*)\b.*\b(?:zacat|zacin\w*|zacatocni\w*|zvolit|nalozit|brat|dvihat|cvicit|zaciatok|zaciatocni\w*)\b|\bseri[ei]\b.*\b(?:lahk\w*|lavou zadnou|v pohode)\b/,
    why: () => 'Sval rastie, keď sú posledné opakovania ťažké. Či ich je osem alebo pätnásť, je menej dôležité než to, že postupne pridávaš.',
    answer: () => '🔢 **Série, opakovania a váha**\n\n' +
      '  • na svaly: 3–4 série po 6–15 opakovaní, spolu aspoň 10 sérií na partiu za týždeň\n  • na silu: 3–5 sérií po 3–6 opakovaní s ťažšou váhou\n  • začiatočník: 2–3 série po 8–12 na cvik, celé telo 3× týždenne\n' +
      '  • váha je správna, keď by si po sérii zvládol ešte 1–3 opakovania v dobrej technike\n  • pauza: pri ťažkých cvikoch 2–3 minúty, pri menších 60–90 sekúnd\n\n' +
      '**Kedy pridať:** keď vo všetkých sériách dosiahneš horný počet opakovaní dva tréningy po sebe. Potom pridaj 1–2,5 kg na jednu ruku alebo 2,5–5 kg na os a začni znova na spodnom počte.'
  },
  {
    id: 'strength-goal', first: true,
    match: /\b(?:prv\w*|jeden|aspon jeden|ani jeden) (?:poriadn\w* |cist\w* )?(?:zhyb\w*|klik\w*)|\b(?:zhyb|klik)\b.*\b(?:prvy|naucit|nedam|nespravim|dostat|zvladn\w*)\b|\b(?:nedam|nespravim|neurobim|nezvladnem) (?:ani )?(?:\w+ )?(?:zhyb\w*|klik\w*)|\b(?:chcem|ako|chcel\w* by som|ciel\w*|dostat sa|kedy)\b.*\b(?:\d{2,3})(?: ?(?:kg|kil\w*))?\b.*\b(?:bench\w*|benc\w*|drep\w*|mrtv\w* tah\w*|na benchi)|\b(?:bench\w*|drep\w*|mrtv\w* tah\w*)\b.*\b(?:zvysit|zlepsit|posunut|zosilniet|stoji|stagnuj\w*|nejde hore|dostat (?:sa )?na)\b/,
    answer: (_ctx, text = '') => /klik/.test(text)
      ? '💪 **Prvý poctivý klik**\n\n  • kliky s rukami na stole alebo linke: 3× 8–12, 3× týždenne\n  • keď to ide ľahko, prejdi na lavičku, potom na nízky stupienok\n  • k tomu pomalé spúšťanie z hornej polohy 4–5 sekúnd, 3× 5\n  • plank 3× 20–40 sekúnd, aby neklesali boky\n\nVäčšina ľudí ho dá za 4–8 týždňov. Každý týždeň skús jeden naozajstný.'
      : /bench|drep|mrtv/.test(text)
        ? '🏋️ **Ako posunúť silu v jednom cviku**\n\n  • trénuj ho 2× týždenne: raz ťažko 4–5× 3–5 opakovaní, raz ľahšie 3–4× 6–10\n  • každý týždeň pridaj 1–2,5 kg alebo jedno opakovanie, nie maximum na každom tréningu\n  • po 4–6 týždňoch si daj jeden ľahký týždeň s 60 % objemu\n  • posilni slabé miesto: pri benchi triceps a chrbát, pri drepe a ťahu brucho a zadok\n  • jedz dosť, v deficite sila rastie pomaly, a spi 7–9 hodín\n\nPo prvom roku je reálne pridať pár kíl za mesiac. Ťažké série rob so zarážkami alebo s dopomocou.'
        : '🧗 **Cesta k prvému zhybu**\n\n  • pomalé spúšťania: vyskoč hore a klesaj 5 sekúnd, 4× 3–5\n  • zhyby s gumou alebo na stroji s dopomocou, 3× 6–8\n  • príťahy na kladke alebo veslovanie, 3× 8–12\n  • vis na hrazde 3× 20–30 sekúnd kvôli úchopu\n\nRob to 2–3× týždenne, zvyčajne to príde za 6–12 týždňov. Každé kilo dole ti to uľahčí. Podhmat (dlane k sebe) ide skôr než nadhmat.'
  },
  {
    id: 'race', first: true,
    match: /\b(?:pol ?maraton\w*|maraton\w*|spartan\w*|prekazkov\w* beh\w*|preteky|pretek\w*|stafet\w*|startov\w* cisl\w*)\b(?!.*\bzjed)|(?=.*\b(?:zabeh\w*|odbeh\w*|beh\w*|bezat|dostat|zrychl\w*|stlac\w*|dam|dat|plan\w*|priprav\w*|desiatk\w*|zlepsit|nachyst\w*|trenovat|zvladn\w*)\b)(?=.*\b(?:(?:5|10|15|21|42|7|8|osem|desat|pat) ?(?:km|kilometr\w*|kilak\w*|k\b)|na 10\b|desiatk\w*|patk[au]))(?=.*\b(?:chcem|chcel\w*|ako|plan\w*|pod \d+|dostat|priprav\w*|do (?:mesiaca|jari|leta)|navrhn\w*|nachyst\w*|za \d+|cas\w*|zrychl\w*|zvladn\w*)\b)(?!.*\b(?:som (?:dnes |vcera )?(?:zabehl\w*|bezal\w*|odbehl\w*|bol\w*)|spalim|kalori\w*)\b)/,
    answer: (_ctx, text = '') => {
      const half = /pol ?maraton|\b21\b/.test(text), fast = /pod \d+|zrychl|stlac|lepsom case|cas\b/.test(text), spartan = /spartan|prekazk/.test(text);
      if (spartan) return '🪖 **Prekážkový beh za 8–10 týždňov**\n\n  • beh 3× týždenne: dva pokojné 30–45 minút, jeden do kopca alebo schody 6–8× 1 minúta\n  • sila 2×: zhyby alebo vis, angličáky, drepy, výpady, nosenie závažia (farmárska chôdza)\n  • raz za týždeň spoj oboje: 1 km behu, 10 angličákov, 10 drepov, zopakuj 4×\n  • posledný týždeň uber na polovicu a oddýchni si\n\nTopánky si dobre rozbehaj vopred a úchop trénuj visom, ten sa unaví prvý.';
      if (half) return '🏃 **Polmaratón za 12 týždňov** (ak už zabehneš 6–8 km v kuse)\n\n  • 3–4 behy týždenne: dva pokojné 5–8 km, jeden rýchlejší s úsekmi 4–6× 4 minúty, v nedeľu dlhý pomalý\n  • dlhý beh pridávaj po 1–1,5 km: 8 → 18 km, každý štvrtý týždeň ho skráť\n  • týždenne nabehaj postupne 25–40 km, nepridávaj viac než asi 10 % za týždeň\n  • 1× sila na nohy a stred tela\n  • posledné dva týždne uber\n\nPri behoch nad 90 minút skúšaj gély alebo banán už v tréningu. Ak nezabehneš ani 5 km, daj si najprv 8 týždňov na ne.';
      if (fast) return '⏱️ **Rýchlejších 5 či 10 km** (3 behy týždenne, 6–8 týždňov)\n\n  • **utorok, intervaly:** 5–6× 800 m alebo 3 minúty tempom o niečo rýchlejším, než chceš pretekať, medzi tým 2 minúty klus\n  • **štvrtok, tempo:** 15–25 minút „príjemne ťažko“\n  • **nedeľa, dlhý beh:** 8–12 km pomaly, aby si vedel hovoriť\n  • ostatné dni voľno alebo chôdza, raz sila na nohy\n\nPríklad: 5 km pod 25 minút je tempo 5:00 na kilometer. Raz za 3 týždne si dĺžku zmeraj a posledný týždeň uber.';
      return '🏃 **Z 5 na 10 km za 8 týždňov** (3 behy týždenne, medzi nimi vždy deň voľna)\n\n' +
        '  • **utorok:** 4–5 km pokojne\n  • **štvrtok:** 4 km, v tom 5× 1 minúta rýchlejšie a 2 minúty pomaly\n  • **nedeľa, dlhý beh:** 1. týždeň 5,5 km, 2. 6 km, 3. 7 km, 4. 6 km, 5. 7,5 km, 6. 8,5 km, 7. 9 km, 8. 10 km\n\n' +
        'Dlhý beh bež tak pomaly, aby si dokázal rozprávať celé vety, pokojne s minútou chôdze každé dva kilometre. Raz týždenne pridaj 15 minút sily na nohy. Ak ešte nezabehneš 5 km, napíš „ako začať behať“. Pri bolesti, ktorá sa pri behu zhoršuje, vynechaj týždeň.';
    }
  },
  {
    id: 'when-train', first: true,
    match: /\b(?:rano|vecer|na obed|obednajs\w*|o (?:piatej|siestej|deviatej|desiatej|osmej))\b.*\b(?:alebo|ci|lepsie|neskoro|vyhod\w*|skor|skorsie|idealn\w*)\b.*\b(?:cvic\w*|tren\w*|gym\w*|fitk\w*|posil\w*|makat|beh\w*)|\b(?:cvic\w*|tren\w*|gym\w*|fitk\w*|posil\w*|makat|beh\w*)\b.*\b(?:rano|vecer)\b.*\b(?:alebo|ci|neskoro|lepsie|vadi)\b|\bkedy (?:cez den |je (?:najlepsie|lepsie) |mam )*(?:cvicit|trenovat|makat|behat)\b|\b(?:cvicit|trenovat|trening|behat)\b.*\b(?:neskoro vecer|pred spanim|tesne pred)\b/,
    why: () => 'Telesná teplota a sila bývajú o niečo vyššie poobede, no rozdiel je malý. Pravidelnosť ho hravo prekoná.',
    answer: () => '🕒 Najlepší čas je ten, ktorý vydržíš dodržať. Rozdiel vo výsledku je malý:\n\n' +
      '  • **ráno:** nič ti ho nezruší, rozcvič sa však dlhšie a predtým si daj aspoň banán a vodu\n  • **poobede a podvečer:** sila býva o niečo vyššia\n  • **večer:** v poriadku, ťažký tréning však skonči 1–2 hodiny pred spaním; ak potom nevieš zaspať, presuň ho alebo spomaľ záver\n  • **obed:** 30–40 minút stačí, potom sa poriadne najedz\n\nVyber si dva-tri pevné termíny v týždni a skús ich mesiac.'
  },
  {
    id: 'comeback', first: true,
    match: /\b(?:po (?:\w+ ){0,3}?|cez (?:\w+ ){1,3}?)(?:pauz\w*|prestavk\w*)\b(?!.*\bseri)|\b(?:vratit|navrat|vratim|vraciam|comeback|odznova|rozbehnut|zacat znova|zacinam (?:zas|znova|odznova))\b.*\b(?:cvic\w*|tren\w*|gym\w*|posil\w*|rezim\w*|pauz\w*|rok\w*|mesiac\w*|beh\w*|vah\w*|k tomu)\b|\b(?:rok|roky|mesiac\w*|polrok\w*|pol roka|dva roky) (?:som )?(?:nic )?(?:ne(?:cvic|tren|rob|beh|sport)\w*|vypad\w*)|\b(?:strat\w*|prid\w* o)\b.*\b(?:svaly|formu|kondic\w*|vsetko|silu)\b.*\b(?:tyzd\w*|mesiac\w*|pauz\w*|dovolenk\w*|bez (?:posil\w*|gym\w*|fitk\w*|tren\w*))\b/,
    why: () => 'Sval si pamätá: jadrá, ktoré získal tréningom, v ňom ostanú, preto sa sila vracia rýchlejšie, než prvýkrát rástla.',
    answer: () => '🔁 Vráti sa to rýchlejšie, než to rástlo prvýkrát, sval má pamäť. Prvé dva až tri týždne bez tréningu takmer nič nestratíš.\n\n' +
      '  • **1.–2. týždeň:** 2–3× celé telo, polovica pôvodných váh, 2 série po 10–12\n  • **3.–4. týždeň:** 3 série a okolo 70 %\n  • potom pridávaj ako predtým, na starej úrovni bývaš za 1–3 mesiace\n  • beh začni striedaním s chôdzou\n  • svalovica po prvom tréningu bude, preto skonči skôr, než si myslíš\n\nAk bola pauza kvôli chorobe, zraneniu alebo operácii, začiatok si odsúhlas s **lekárom**. Napíš „zostav mi tréningový plán“ a pripravím ho.'
  },
  {
    id: 'gym-shy', first: true,
    match: /\b(?:hanb\w*|trapn\w*|bojim sa|desi ma|stydim|cumi\w*|cumet\w*|pozeraj\w* na mna|na mna pozer\w*|za blb\w*|ako trubka|neviem zapnut|prvy ?krat|nervozn\w*|sutaz\w*)\b(?=.*\b(?:gym\w*|fitk\w*|fitnes\w*|posil\w*|cink\w*|stroj\w*|satn\w*|cvic\w*|skupinov\w*)\b)|\b(?:gym\w*|fitk\w*|fitnes\w*|posil\w*|cink\w*|stroj\w*|satn\w*)\b(?=.*\b(?:hanb\w*|trapn\w*|bojim sa|desi ma|cumi\w*|cumet\w*|pozeraj\w* na mna|za blb\w*|ako trubka|neviem zapnut|prvy ?krat)\b)/,
    answer: () => '💚 Tento pocit má na začiatku skoro každý. Ostatní sa pozerajú hlavne do zrkadla na seba a skúsení začiatočníkom fandia.\n\n' +
      '  • choď prvýkrát v tichom čase, dopoludnia alebo po ôsmej večer\n  • priprav si jednoduchý plán: tri stroje, 2 série po 12, k tomu 10 minút chôdze na páse; na stroji je obrázok, ako na to\n  • popros personál o krátke ukázanie, je to ich práca\n  • slúchadlá, pohodlné tričko, prípadne kamarát\n  • prezliecť sa môžeš doma\n\nAk by to bolo stále veľa, začni doma. Napíš „cvičenie doma na 20 minút“ alebo „zostav mi tréningový plán“, ideš tam potom s papierom v ruke.'
  },
  {
    id: 'gear', first: true,
    match: /\b(?:ak[eéyu]\w*|vybrat|kupit|kupovat|zadovaz\w*|oplati\w*|treba|staci\w*|v com|poradis|co si|kvalitn\w*|draz\w*)\b.*\b(?:topank\w*|tenisk\w*|botask\w*|obuv\w*|naradi\w*|stacionar\w*|bezeck\w* pas\w*|kettleb\w*|jednoruck\w*|gum[yaui]\b|gumy|svihadl\w*|podlozk\w*|opasok|opaska|opasku|rukavic\w*|cink[yaou]\w* (?:na zaciatok|kupit|domov)|vybaven\w*|oblecen\w*|domace fitko|hrazd\w*|trenazer\w*|orbitrek\w*|conversk\w*|leginy)\b|\bv com (?:mam )?(?:behat|cvicit|ist)\b|\b(?:drep\w*|cvicit|behat)\b.*\bv (?:bezeck\w*|conversk\w*|botask\w*|tenisk\w*)\b/,
    answer: (_ctx, text = '') => /topank|tenisk|botask|obuv|conversk|bezat v|behat/.test(text) && !/nula|mraz|zim|minus/.test(text)
      ? '👟 **Topánky**\n\n  • **beh:** najdôležitejšie je, že ti hneď sedia a špička má centimeter voľna; skús 3–4 páry v bežeckej predajni, večer, keď je noha väčšia. Cena okolo 70–120 € bohato stačí, vlaňajší model býva v zľave\n  • vymeň ich zhruba po 600–800 km\n  • **posilňovňa:** rovná tvrdá podrážka, Converse sú na drep a mŕtvy ťah lepšie než mäkké bežecké\n  • **chôdza:** pohodlné tenisky, ktoré už máš\n\nPri plochých nohách rozhoduje pohodlie. Ak ťa chodidlá, kolená alebo členky bolia opakovane, nech ťa pozrie ortopéd alebo fyzioterapeut.'
      : /nula|mraz|zim|minus/.test(text)
        ? '🧤 **Pohyb v zime:** obleč sa tak, akoby bolo o 10 stupňov teplejšie, prvé minúty ti má byť trochu chladno.\n\n  • spodná vrstva funkčná, nie bavlna; pri mraze ešte tenká mikina a vetrovka\n  • čiapka, rukavice a v tme reflexné prvky\n  • topánky s dobrým vzorkom, na ľad nesmeky alebo radšej chôdza\n  • pri mraze pod −10 °C alebo smogu cvič doma'
        : '🏠 **Vybavenie domov podľa rozpočtu**\n\n  • **do 30 €:** posilňovacie gumy a podložka, zvládneš s nimi celé telo\n  • **do 100 €:** nastaviteľné jednoručky (2× 10–20 kg) alebo jeden kettlebell, ženám na začiatok 8–12 kg, mužom 12–16 kg\n  • **potom:** hrazda do dverí a lavička\n  • bežecký pás či stacionárny bicykel sa oplatí, len ak naň vieš sadnúť 3× týždenne; pozri bazár, veľa ich je takmer nových\n\nOpasok potrebuješ až pri naozaj ťažkých drepoch a ťahoch. Začni tým, čo máš, a kúp až to, čo ti po mesiaci chýba.'
  },
  {
    id: 'trainer', first: true,
    match: /\b(?:osobn\w* trener\w*|platen\w* trener\w*|trener\w* vo fitku|skupinov(?:e|ky|ka|ych|om)\w*(?: (?:cvicen\w*|hodin\w*|lekci\w*))?|vybrat (?:si )?(?:dobre |spravne )?(?:fitk\w*|fitnes\w*|gym\w*|posil\w*)|podla coho (?:si )?vybrat (?:fit\w*|gym\w*|posil\w*)|ktore fitko)\b(?=.*\b(?:oplat\w*|vybrat|lepsi\w*|kolko|stoji|alebo|ci|ma zmysel|treba|dobr\w*|zaciatok|zacat|podla|skusit|zaplatit)\b)/,
    answer: () => '🧑‍🏫 **Osobný tréner** sa oplatí hlavne na začiatok: 3–6 hodín na techniku a plán, potom pokračuj sám. Pýtaj sa na vzdelanie, skúsenosť s ľuďmi ako ty a či ti plán napíše. Utekaj od toho, kto sľubuje 10 kg za mesiac alebo predáva tabletky.\n\n' +
      '**Skupinové hodiny** sú dobré na chuť a pravidelnosť. Na sval a silu k nim pridaj aspoň jedno posilňovanie týždenne; crossfit skús len tam, kde majú kurz pre začiatočníkov.\n\n' +
      '**Fitko** vyber také, čo je do 15 minút od domu alebo práce, má voľné stroje v čase, keď pôjdeš, a jednorazový vstup na skúšku. Ročnú zmluvu podpíš až po mesiaci.\n\nAk chceš, plán ti zostavím aj ja, napíš „zostav mi tréningový plán“.'
  },
  {
    id: 'posture', first: true,
    match: /\b(?:zhrben\w*|hrb\w*|gulat\w* ramen\w*|predsunut\w* (?:hlav\w*|drzan\w*)|drzani\w* tela|rovn\w* drzan\w*|vystret\w* chrbat|chodim ohnut\w*|skrcen\w* nad)\b/,
    answer: () => '🧍 Držanie tela sa zlepší, keď posilníš chrbát a menej hodín vydržíš v jednej polohe. 3× týždenne 10 minút:\n\n' +
      '  • príťah gumy k hrudníku: 3× 12\n  • „anjel“ pri stene, ruky kĺžu hore a dole: 2× 10\n  • zatiahnutie brady dozadu ako dvojitá brada: 2× 10, drž 3 sekundy\n  • natiahnutie hrudníka vo dverách: 30 sekúnd na stranu\n  • bird dog a plank na stred tela\n\n' +
      'K tomu obrazovku do výšky očí a každých 30–45 minút vstať. Rozdiel uvidíš po 6–8 týždňoch. Rovný ako pravítko byť nemusíš, najlepšia poloha je tá ďalšia. Pri bolesti, tŕpnutí rúk alebo rýchlom zhoršení choď k lekárovi alebo fyzioterapeutovi.'
  },
  // --- Váha a miery ---
  {
    id: 'water_weight', first: true,
    match: /^(?!.*\b(?:zjedol|zjedla|vypil|vypila)\b)(?=.*\b(?:vah\w*|vaz\w*|kg|kil[oau]?|pribral\w*|cislo)\b)(?=.*\b(?:cez noc|za (?:jed[ea]n |jedinu )?(?:den|noc)|od vcera|oproti vceraj\w*|(?:viac|vyssi\w*) (?:ako|nez) vcera|zo dna na den|zrazu|cez vikend|po vikende|vcera|rano a vecer|(?:rano|vecer) \d)\b)(?=.*\b(?:viac|navyse|hore|plus|pribral\w*|vyskocil\w*|skok|skace|skacu|stupla|kolise|vykyv\w*|preco|ako (?:je )?to|co sa deje|mozne|wtf|panika|\+)\b)|\b(?:vykyv\w*|skok\w*|kolisan\w*|kolise|skace|vyskocil\w*)\b.*\bvah\w*|\bvah\w*\b.*\b(?:vykyv\w*|kolise|kolisan\w*|skace|vyskocil\w*|poskocil\w*)\b|\bpribra\w*\b.*\b(?:za|cez) (?:jed[ea]n |jedinu |jediny )?(?:den|noc|vikend)\b|\b(?:zadrzi\w*|zadrzan\w*|zadrzuj\w*|nabral\w*) (?:\w+ )?vod\w*\b/,
    why: () => 'Na kilo tuku treba zjesť zhruba 7700 kcal navyše. Cez noc sa to nestihne, voda sa však pohne o liter aj viac.',
    answer: () => '💧 Výkyv o **1 až 2 kg zo dňa na deň je bežný a nie je to tuk**. Na kilo tuku by bolo treba zjesť približne 7700 kcal navyše.\n\n' +
      'Čo ním najčastejšie hýbe:\n  • slané jedlo, viac príloh a alkohol zadržia vodu\n  • neskorá večera a zápcha: jedlo je ešte v tebe\n  • ťažší tréning, cyklus, cestovanie alebo zlý spánok\n\n' +
      'Do 2 až 4 dní sa to spravidla vráti samo. Nehladuj, jedz normálne, pi vodu a porovnávaj týždenný priemer.\n\n🩺 Ak váha rýchlo rastie viac dní za sebou, opúchajú ti nohy alebo sa ťažko dýcha, zavolaj lekárovi.'
  },
  {
    id: 'weigh-self', first: true,
    match: /\b(?:kedy|ako casto|kolkokrat|kazdy den|raz (?:za )?tyzd\w*|rano|vecer|pred|po)\b.*\b(?:vazit|vazenie|odvazit|stupit na vahu|stupat na vahu|postavit na vahu|stavat na vahu|na vahu)\b(?!.*\b(?:ryz|mas|kur|jedl|cestov)\w*)|\b(?:vazit|vazim|odvazit|vazenie|vaha|na vahu)\b.*\b(?:kazdy den|kazde rano|ako casto|raz (?:za )?tyzd\w*|rano (?:alebo|ci)|vecer (?:alebo|ci)|(?:alebo|ci) vecer|(?:alebo|ci) rano|pred (?:ranajk|jedl|zachod)\w*|po zachode|v pyzame|nahy|naha|v obleceni)\b(?!.*\b(?:ryz|mas|kur|jedl|cestov)\w*)|\bktore cislo plati\b/,
    why: () => 'Voda, soľ, jedlo v čreve a cyklus pohnú váhou o 1 až 2 kg za deň. Rovnaké podmienky a priemer tento šum odstránia.',
    answer: () => '⚖️ Váž sa **ráno, po záchode, pred jedlom a pitím**, v spodnej bielizni a na tej istej váhe na tvrdej podlahe.\n\n' +
      '  • stačí 2–3× týždenne; denne len vtedy, ak ťa číslo nerozhodí\n  • večer mávaš bežne o 1–2 kg viac, je to jedlo a voda\n  • porovnávaj týždenný priemer, nie dve rána\n  • ak sa váha nehýbe, zmeraj aj pás raz za dva týždne\n\nKeď ti váženie kazí deň, vážiť sa nemusíš. Stačí meter a to, ako ti sedia nohavice. Číslo mi napíš, napríklad „vážim 80,5“, a trend ti spočítam.'
  },
  {
    id: 'bodyfat', first: true,
    match: /\b(?:percent\w*|\d+ ?%|% ?)(?: \w+){0,3} (?:tuk\w*|sadl\w*)|\b(?:telesn\w* tuk\w*|body ?fat|kaliper\w*|inbody|kliest\w* na tuk|inteligentn\w* vah\w*|smart vah\w*)\b|\b(?:tuk|tuku)\b.*\b(?:zmerat|odmerat|merat|percent\w*|%|vaha (?:mi )?(?:ukazuje|pise))|\b(?:meraj\w*|merat|zmerat|odmer\w*|obvod\w*)\b.*\b(?:pas\w*|bok\w*|obvod\w*|krajcirsk\w*|metrom|stehn\w*|biceps\w*)\b|\b(?:obvod\w*|pas) (?:pasa |mam )?\d{2,3} ?cm\b/,
    answer: (_ctx) => '📏 Percento tuku doma presne nezmeriaš. Inteligentná váha aj InBody sa bežne mýlia o niekoľko percent a menia sa podľa toho, koľko si vypil. Sleduj ich len ako trend, vždy ráno a na tom istom prístroji.\n\n' +
      '**Orientačne zdravé rozpätie:** muži 10–20 %, ženy 20–32 %, s vekom o niečo viac. Pod 8 % u mužov a 16 % u žien to zdraviu škodí.\n\n**Najužitočnejší je krajčírsky meter**, raz za dva týždne ráno:\n' +
      '  • pás v strede medzi rebrom a bedrovou kosťou, po výdychu, meter len priložený\n  • boky v najširšom mieste, prípadne stehno a paža\n  • riziko pre srdce rastie od 94 cm v páse u mužov a 80 cm u žien\n\nObvody zatiaľ zapisovať neviem, poznač si ich do poznámok v mobile. Kaliper má zmysel, len ak ťa meria stále ten istý skúsený človek.'
  },
  {
    id: 'loose-skin', first: true,
    match: /\b(?:ovisn\w*|voln\w*|previsn\w*|prazdn\w*|visi\w*|visiac\w*) (?:\w+ ){0,2}?(?:koz\w*|brusk\w*|vak\w*)|\bkoz[aeu]\b.*\b(?:visi|vis[ií]\w*|ovisn\w*|stiahn\w*|po (?:schud|chud)\w*|vrati|prazdn\w*)|\bstri(?:e|i|ami|ach)?\b|\bceluliti?d\w*|\bpomarancov\w* koz\w*|\bjamky na (?:zadku|stehn\w*)/,
    answer: (_ctx, text = '') => /celuliti|pomaranc|jamky/.test(text)
      ? '🍊 Celulitídu má väčšina žien, aj štíhlych a trénovaných, a zdraviu neškodí. Úplne ju neodstráni nič z drogérie.\n\n  • viditeľnosť zmierni **posilňovanie nôh a zadku** 2–3× týždenne a pokojné chudnutie, ak máš čo zhodiť\n  • dosť spánku, menej soli a sedenia ubere opuch\n  • kefovanie a krémy pokožku prekrvia, efekt je krátky, preto na ne veľa nemíňaj\n\nRozdiel čakaj po 2–3 mesiacoch.'
      : /\bstri(?:e|i|ami|ach)?\b/.test(text)
        ? '〰️ Strie sú jazvičky v koži z rýchleho rastu, priberania, tehotenstva alebo svalov. Nezmiznú úplne, ale z červených do 1–2 rokov vyblednú na takmer neviditeľné.\n\n  • váhu aj svaly meň pomaly, 0,5–1 kg týždenne\n  • pokožku hydratuj, sval pod ňou ju vyplní\n  • krémy pomáhajú málo; laser alebo mikroihličkovanie rieši kožný lekár, najlepšie kým sú červené\n\nMá ich väčšina ľudí vrátane športovcov.'
        : '🫧 Koža sa po schudnutí sťahuje pomaly, daj jej **1 až 2 roky**. Koľko sa stiahne, závisí od veku, množstva kíl, slnka, fajčenia a genetiky.\n\n  • posilňuj 2–3× týždenne, sval časť miesta vyplní\n  • bielkoviny okolo 1,6 g na kg, dosť vody a nefajčiť\n  • ďalšie kilá zhadzuj pomaly, najviac 0,5–1 kg týždenne\n  • krémy a zábaly to nevyriešia\n\nAk po veľkom schudnutí ostane záhyb, ktorý sa zapaľuje alebo prekáža, poraď sa s lekárom, niekedy je riešením operácia. A to, čo si dokázal, tá koža nezmenšuje.'
  },
  {
    id: 'maintain', first: true,
    match: /\bjojo\b|\bjo jo efekt|\budrz(?:at|im|ovat|iavat)\w* (?:\w+ ){0,3}?(?:vah\w*|kila|formu)\b|\b(?:vah\w*|kila) (?:si )?(?:\w+ ){0,2}?udrz\w*|\bsom v cieli\b|\b(?:schudol|schudla|zhodil|zhodila) som\b.*\b(?:co (?:teraz|dalej)|aby)\b|\b(?:kila|vsetko|vaha)\b.*\b(?:naspat|spat|vratil\w*|vratili)\b.*\b(?:ako|znova|zas|po diete|udrz\w*)\b|\bpo diete\b.*\b(?:nabral\w*|ako|spat)\b/,
    why: () => 'Menšie telo spáli menej a po diéte býva väčší hlad. Kto kalórie pridá naraz a prestane sa hýbať, naberie rýchlo.',
    answer: ctx => {
      const kg = currentWeight(ctx), keep = kg ? Math.round(kg * 31 / 50) * 50 : 0;
      return '🎯 Udržať je samostatná zručnosť a dá sa naučiť:\n\n' +
        `  • kalórie pridávaj postupne, po 100–150 kcal každý týždeň, kým sa váha neustáli${keep ? ` (u teba to môže vyjsť okolo ${keep} kcal pri bežnej aktivite)` : ''}\n  • bielkoviny a silový tréning nechaj, chránia sval, ktorý ti drží výdaj\n  • 7–10 tisíc krokov denne je najspoľahlivejšia poistka\n` +
        '  • váž sa raz týždenne a dohodni sa so sebou na hranici: keď stúpneš o 2 kg nad cieľ, na dva týždne pritvrď\n  • nechaj si jedlá, ktoré ťa bavili počas chudnutia, a nevracaj sa k pôvodnému režimu celý naraz\n\nCieľ v **Nastaveniach** prepni na udržiavanie, prepočítam ti príjem.';
    }
  },
  {
    id: 'shifts', first: true,
    match: /\b(?:(?:na|po|pred|cez|robim|mam|mavam|striedam) (?:\w+ )?nocn(?:u|ej|e|ych|ou|a|ymi)|na zmeny|troj ?zmenn\w*|dvanastk\w*|12 ?hodinov\w* zmen\w*|(?:tri|dve|3|2) zmeny|rann\w*,? (?:\w+ )?(?:a )?(?:poobedn\w*|nocn\w*)|nocke|nocky|nocka|nockach|striedam (?:rannu|zmeny))\b(?!.*\b(?:krc\w*|stolik\w*)\b)/,
    answer: () => '🌙 Pri zmenách si drž **poradie jedál**, nie hodiny:\n\n' +
      '  • hlavné jedlo si daj pred zmenou, v noci len menšie: jogurt, polievka, sendvič s vajcom, ovocie\n  • ťažké a mastné po polnoci sa zle trávi, sladké zdvihne len na chvíľu\n  • kávu len v prvej polovici zmeny\n  • po nočnej ľahké raňajky, slnečné okuliare cestou domov a spánok v tme a tichu, aspoň 7 hodín, pokojne na dvakrát\n' +
      '  • trénuj po vyspaní, pred poobednou alebo nočnou; hneď po nočnej len ľahko\n  • medzi zmenami ráta týždenný priemer, nie jeden deň\n\nNapíš mi jedlo vtedy, keď ho zješ, nočné zápisy pokojne presuniem na iný deň, stačí napísať „to bolo včera“.'
  }
];
