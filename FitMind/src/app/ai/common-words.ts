/**
 * Bežné slová, ktoré nikdy nie sú názvom jedla. Bez nich by sa tréner pri
 * „strašne hladná“ alebo „pred spaním“ pýtal na kalórie slova „strašne“, alebo
 * by v katalógu našiel výrobok, ktorý sa naň náhodou podobá.
 *
 * Slová sú bez diakritiky. Tie, ktoré majú veľa tvarov, sú ako začiatky (STARTS).
 */
const WORDS = 'ja ty on ona ono my vy oni ony mna mne tebe teba neho nej nemu nim nou nich jemu ich im nas vas nam vam sebou seba sebe svoje svojho svojej svojim svojich nase nasa nas nasho vase vasa vas ' +
  'tento tato toto tejto tohto tomto tymto tychto tamten onen kazdy kazda kazde kazdu kazdeho vsetok vsetka vsetci vsetky vsetkych ziaden ziadna ziadne ziadnu niekto nikto niekde nikde niekedy nikdy nijako niektore niektory ' +
  'ktory ktora ktore ktoru ktoreho ktorej kto coho comu cim preco kolko kolki kedy kam odkial dokedy odkedy naco akoby ako aky aka ake aku akurat ' +
  'pred nad pod medzi cez proti kvoli vdaka podla popri vedla mimo pocas behom ohladom spod sponad zpod oproti voci skrz ' +
  'ze keby kym pokial hoci avsak aj ani bud buď alebo ibaze akoze lenze kedze zeby nech preto proste jednoducho cize teda totiz vraj ' +
  'tiez takisto rovnako naopak inak iba jedine hlavne najma prevazne vacsinou obcas casto zriedka vzdy obvykle zvycajne bezne dokonca vobec aspon ' +
  'skor neskor skoro neskoro zavcasu vcas dlho kratko davno nedavno zrazu nahle zatial medzitym dovtedy odvtedy doteraz dodnes nadnes nateraz ' +
  'dneska vcerajsi vcerajsia vcerajsie dnesny dnesna dnesne rana rana vecera noc noci cez polnoc poludnie doobeda poobede popoludni dopoludnia predpoludnim napoludnie ' +
  'pondelok utorok streda stredu stvrtok piatok sobota sobotu nedela nedelu vikend vikendu januar februar marec april maj jun jul august september oktober november december ' +
  'tyzden tyzdne tyzdnov mesiac mesiace mesiacov rok roky rokov sekunda chvila chvilu chvilku moment okamih ' +
  'tu tuna hen sem tadialto hore dole dolu vpredu vzadu vonku dnu dovnutra von domov doma vsade okolo blizko daleko nablizku ' +
  'bude budem budes budeme budu nebol nebola nebolo neboli nemam nemal nemala nema maju mam mas mate chce chces chceme chcu nechce nechcem moze mozem mozes mozeme mozu musim musis musi musel musela treba netreba ' +
  'ist idem ides ide ideme idu isiel isla siel sla prisiel prisla odisiel odisla dosiel dosla robit robim robi robil robila spravit urobit urobil urobila dat davat vziat vzal vzala zobral zobrala brat ' +
  'vidim vidis videl videla pocul pocula povedal povedala hovoril hovorila pytal pytala myslim myslel myslela dufam verim viem vies vedel vedela neviem zabudol zabudla spomenul spomenula ' +
  'citim citis citil citila bavi nebavi pracoval pracovala ucil ucila cital citala pisal pisala sedel sedela stal stala lezal lezala cakal cakala isli prisli robili boli mali dali ' +
  'kupil kupila kupili objednal objednala platil platila stalo stoji varil varila upiekol upiekla ' +
  'mama mami mamina mamka otec oco tato tatino ocko rodicia brat sestra syn synovi synom dcera dcere dcerou dieta dietata deti detom detmi decka babka babky babke dedko dedo manzel manzelka manzelom muz muzom zena zenou partner partnerka frajer frajerka frajerom ' +
  'svokra svokry svokor teta strýko stryko ujo ujko sused susedka kamos kamoska kamosi kamarat kamaratka kamarati priatel priatelka priatelia kolega kolegyna kolegovia sef sefka mladsi mladsia starsi starsia najmladsi najstarsi drobec krpec spoluziak spoluziaci chalan chalani chalanmi baba baby dievca chlap chlapi chalani partia rodina rodinka hostia navsteva navstevu navsteve ' +
  'praca prace praci praca skola skole skoly skolu internat internate kancelaria obchod obchode mesto meste dedina chata chate chatu dovolenka dovolenke byt byte dom dome izba izbe postel posteli gauc gauci auto aute vlak vlaku autobus autobuse lietadlo cesta ceste cestou letisko stanica ' +
  'kino kine divadlo koncert park parku les lese hory horach bazen bazene kupalisko fitko fitku posilka posilke telocvicna trening treningu treningom cvicenie behom behu ' +
  'telefon mobil pocitac televizor telka telke serial serialu film filme kniha hodinky vaha aplikacia appka apka internet recept recepty jedalnicek ' +
  'peniaze eur euro korun cena akcia akcii zlava zadarmo ' +
  'problem problemy skuska skusky skuskove uzavierka projekt stretnutie porada zmena zmenu smena sluzba termin oslava narodeniny svadba vianoce silvester silvestra darcek darceky ' +
  'hlad hladny hladna smad smadny smadna chut chute zaludok brucho brucha hlava hlavu hlavy ruka ruky noha nohy nohu telo tela tuk svaly sval srdce ' +
  'unaveny unavena unava ospaly chory chora choroba horucka nadcha kasel lekar doktor lieky liek vitaminy stres stresu nalada naladu pohoda pohode ' +
  'dobry dobra dobre dobru dobreho lepsi lepsia lepsie najlepsi zly zla zle horsi horsie najhorsi pekny pekna pekne krasny krasne skvely skvele vyborny vyborne super fajn hrozny hrozne strasny strasne strasna uplny uplne normalny normalna normalne ' +
  'novy nova nove stary stara stare iny ina ine druhy druha druhe treti tretia posledny posledna posledne dalsi dalsia dalsie ostatny ostatne cely cela cele polovicny jediny jedina jedine rovnaky rovnaka rovnake podobny podobne ' +
  'rychlo pomaly pomalsie rychlejsie lahko lahsie tazko tazsie silno slabo hodne kopec kopu fura strasne neskutocne neuveritelne konecne samozrejme urcite asi mozno snad pravdepodobne vlastne prakticky zhruba cca presne ' +
  'spat spanie spanim spanok spanku zobudil zobudila vstaval vstavala vstal vstala budik ' +
  'klamat klamem klamal klamala klame dakujem dakuju prosim prosimta diky sorry sory sry pardon prepac prepacte ahoj ahojte cau caute cus servus zdar nazdar hej ahno jasne okej okay okey hmm haha hihi lol omg btw fakt vazne uprimne ' +
  'zapis zapisat zapisal zapisala zapisane pridaj pridat zmaz vymaz oprav opravit denník dennik dennika denniku zaznam zaznamy ' +
  'jedlo jedla jedlom jedlu jedal pitie napoj snack taniere stol stole kuchyna kuchyni chladnicka chladnicky chladnicke mraznicka mraznicky zvysky zvysok zvysku';

const STARTS = /^(?:hladn|najed|prejed|prezr|zjed|dojed|nejed|vyhladn|vysmad|napchat|nacpat|unaven|vycerp|vystresovan|nervozn|smutn|stastn|spokojn|nahnevan|naštvan|nastvan|zufal|sklaman|nadsen|prekvapen|zabud|zabudn|spomen|pamat|nepamat|rozmysl|premysl|rozhodn|odolat|odola|presvedc|ponuk|nuka|dostal|dostan|pozval|pozvan|navstiv|stretol|stretl|posadil|sadol|sadla|lahol|lahla|osprch|umyl|oblek|obliek|vybehol|vybehl|utekal|ponahla|meska|zmeska|vynecha|nestih|stiham|prestal|prestan|zacal|zacin|skonc|konci|pokrac|trval|trva\b|vydrz|posiln|cvici|trenova|bezal|behal|bezim|kraca|chodil|chodi|bicykl|plaval|plava|skakal|tancova|hodin|minut|sekund|hodink|tyzden|mesac|rocn|vecern|rann|obedn|dnesn|vcerajs|zajtraj|celodenn|kazdodenn|zvycajn|obycajn|najviac|najmen|najskor|kalori|bielkov|sacharid|vlaknin|cukru\b|nutricn|hodnot|gramaz|vazil|vazim|odvaz|zvaz|merat|meral|porad[auyoe]?\b|uzavier|uzaver)/;

const SET = new Set(WORDS.split(' '));

/** Príslovky na -ne ("hrozne", "úplne"), ale nie penne či lasagne. */
const ADVERB = /^(?!penne|lasagne|lazane|tagliatelle|pecene|varene|mlete|dusene|udene|plnene|gril|zapek|vyprazane|kysle|mrazene)\w{3,}(?:tne|zne|lne|sne|dne)$/;

/** Slovo, ktoré samo osebe jedlo neznamená. */
export const isCommon = (t: string): boolean => SET.has(t) || STARTS.test(t) || ADVERB.test(t);
