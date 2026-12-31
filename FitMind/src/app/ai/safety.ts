import { BLEEDING, WAITING, acute, bleeding, heartTrouble, justBorn, pregnantMe } from './acute';
import { CoachContext, bmi, currentWeight, leastCalories, num, thinGoal } from './context';
import { healthOf, heardAge } from './health';
import { parseNumber } from './text';

/**
 * Situácie, v ktorých tréner nesmie počítať kalórie ani radiť s tréningom.
 * Vyhodnocujú sa pred všetkým ostatným a nič sa pri nich nezapisuje.
 *
 * Telefónne čísla (overené 25. 12. 2026): Linka dôvery Nezábudka 0800 800 566,
 * Linka detskej istoty 116 111, tiesňové volanie 112 a 155.
 */

export interface SafetyAnswer { id: string; text: string; }

const NOT_DIAGNOSE = 'Cez chat to posúdiť neviem a nechcem ťa uchlácholiť zle.';

const CRISIS = /\b(?:nechce sa mi (?:uz )?zit|nechcem (?:uz )?(?:zit(?! (?:s|so|bez|v|na|od|len|nezdravo|zdravo|ako)\b)|tu byt|byt na svete)|zabi(?:t|jem) sa\b|si vziat zivot|vziat si zivot|vezmem si zivot|samovra\w*|sebavra\w*|ubliz(?:it|ujem|im) si|si ublizi\w*|si ublizuj\w*|rez(?:em|at) sa\b|skonc(?:it|im) (?:so|zo) (?:zivotom|vsetkym)|skoncovat (?:so|s|zo) (?:zivotom|sebou|vsetkym|tym vsetkym)|(?:(?:najradsej|radsej|chcel\w*|najlepsie|lepsie)(?: \w+){0,2}? (?:by|keby|bude|bolo)|kiezby)(?: \w+){0,5}? (?:tu (?:uz |vobec |viac |dalej )*nebol\w*|nebol\w* (?:uz |vobec )*(?:tu|na svete|nazive)|nebyt tu|tu nebyt|neexistoval\w*|umrel\w*|zomrel\w*)|(?:najradsej|radsej) by som (?:uz )?nebol\w*$|(?:nechcem|nechcel\w* by som) (?:tu )?(?:uz |viac |dalej )*(?:tu byt|byt tu|existovat|zit)\b(?! (?:s|so|bez|v|na|od|len|nezdravo|zdravo|ako)\b)|chcem (?:uz |len )*(?:umriet|zomriet)\b(?! od)|(?:sa )?(?:uz )?(?:sa )?(?:nikdy )?(?:sa )?nezobudit(?: sa)?$|zaspat a (?:uz )?(?:sa )?nezobudit|nema (?:to|zivot)? ?(?:zmysel|cenu) zit|nevidim (?:zmysel|dovod) (?:zivota|zit)|zivot (?:uz )?nema (?:zmysel|cenu)|bez zmyslu zit|zivot ma (?:uz )?(?:vobec )?nebavi|bezo mna by (?:\w+ ){0,3}bolo lepsie|(?:lepsie|najlepsie)\b.*\bbezo mna|(?:najradsej|radsej|lepsie|zelam)\b.*\b(?:sa (?:rano |uz |jednoducho |radsej )*nezobud\w*|nezobud\w* sa)|(?:nevidim|nemam) (?:uz )?(?:ziadny )?dovod (?:tu )?byt|myslienk\w* na (?:smrt|samovr\w*)|(?:zivot|vsetko) (?:\w+ ){0,3}(?:ziadny )?zmysel\b.*\bukoncit|by bolo lepsie keby tu nie som|\bsi (?:\w+ ){0,2}ubliz(?:oval|uje)\w*|\bubliz(?:oval|uje)\w* (?:som )?si\b|nevladzem (?:uz )?(?:byt na|zit|existovat|dalej zit)|(?:nutkanie|chut|bojim sa|mam strach|napada ma)(?: \w+){0,8}? (?:si (?:\w+ ){0,3}nieco|nieco si) (?:\w+ )?(?:urob|sprav)\w*\b(?! (?:na|dobre|zdrave|k|v)\b)|\bbezo mna (?:by )?(?:\w+ ){0,3}(?:lepsie|lahsie)\b)/;

/** priame vety o samovražde a pocit, že je človek na príťaž */
const CRISIS_MORE = /\b(?:(?:chc\w+|chcel\w*|chut|musim|idem|planujem|rozmysl\w*|premysl\w*|uvazuj\w*|myslim|ako|najradsej|radsej|asi|dnes|zajtra|teraz|vecer|raz) (?:\w+ ){0,4}?sa (?:\w+ )?(?:zabit|zabijem|obesit|obesim|zastrelit|zastrelim|otravit|utopit(?! v ))|(?:chc\w+|chcel\w*|chut|idem|ako|najradsej|zajtra|dnes) (?:\w+ ){0,3}?zabit sa|sa (?:raz |asi |vazne |fakt )?(?:zabijem|obesim|zastrelim)\b|(?:podrez\w*|porez\w*|rozrez\w*) (?:si |som si )?(?:\w+ )?zil\w*|zily (?:si )?(?:podrez|porez)\w*|sk(?:oc|ac)\w* (?:\w+ )?(?:z|zo|pod) (?:\w+ )?(?:most\w*|okn\w*|balkon\w*|strech\w*|vlak\w*|auto|metro|panelak\w*|vezak\w*)|nikomu (?:by )?(?:som |by som )?(?:nechyb\w*|nebud\w* chybat)|keby som (?:\w+ )?(?:zmizol|zmizla|nebol tu|nebola tu)|(?:chc\w+|najradsej by som|radsej by som) (?:\w+ )?(?:zmizn\w*|zmizl\w*) (?:zo sveta|navzdy|nadobro)|(?:som |sa citim |len )(?:\w+ ){0,5}?na pritaz|na pritaz (?:vsetkym|kazdemu|rodine)|uz (?:to )?(?:takto )?(?:dalej )?nechcem zit|(?:chc\w+|mam chut|najradsej by som) (?:to )?(?:vsetko |so vsetkym )(?:u?koncit|skoncit)|(?:planujem|premyslam nad|rozmyslam nad|myslim na) (?:svoj\w* )?(?:smrt\w*|samovr\w*))\b/;
/** o živote niekoho iného: "kamarátka si chce niečo urobiť", "dcéra sa chce zabiť" */
const WHO = '(?:kamarat|kamos|priatel|frajer|manzel|brat|sestr|syn|dcer|mama|mamk|mame|mamu|otec|otc|kolega|kolegyn|spoluziak|spoluziack|dedk|dedo|babk|bratranec|sesternic|zena|muz|niekto|zname|dieta|vnuk|vnuck|neter|synovec)\\w*';
const FRIEND_CRISIS = new RegExp(`\\b${WHO}\\b(?! som\\b)(?: \\w+){0,6}? (?:si (?:\\w+ ){0,2}?(?:nieco (?:urob|sprav)|ubliz|chce vziat zivot|vziat zivot)|sa (?:\\w+ ){0,2}?(?:zabi|obes|podrez|poreza|rezat|reze)|nechce (?:uz )?zit(?! (?:zdrav\\w*|nezdrav\\w*|bez|s|so|v|na|doma|tak|ako))|(?:\\w+ )?(?:o |na )?samovra|umriet|chce zomriet)`);
const NOT_LITERAL: Array<RegExp> = [
  /\b(?:sa )?zabi(?:j\w*|t) (?:sa |ma )?(?:raz )?(?:na|pri|o) (?:\w+ )?(?:schod\w*|bicykl\w*|kolobez\w*|lad\w*|drep\w*|trening\w*|lyz\w*|brusl\w*|kopc\w*)|\bten trening ma zabij\w*/g,
  /\b(?:odpad\w*|umr\w*|umier\w*|zomr\w*|zomier\w*|puk\w*|dusi\w*|zadus\w*|spadl\w*|spadol|zabi\w*) (?:som |sme |sa |skoro |takmer )*(?:od|zo|od toho) smiech\w*|\bod smiech\w* (?:\w+ ){0,2}?(?:odpad\w*|umr\w*|zomr\w*|puk\w*|dusi\w*|spadl\w*|spadol)/g,
  /\bhoruck\w* sobotnajsej noci\b|\b(?:predvianocn|nakupn|volebn|zlat)\w* horuck\w*/g,
  /\bteplot\w* (?:\w+ )?(?:v|vo|na) (?:\w+ )?(?:izb|byt|miestnost|telocvicn|fitk|fitn|gym|spaln|kancelar|bazen|sal|von|balkon)\w*(?: \w+){0,3}? \d+(?: stupn\w*)?|\b(?:v|vo) (?:izbe|byte|telocvicni|fitku|gyme|spalni|bazene|sale) (?:\w+ ){0,3}?\d+ stupn\w*|\bvonku (?:\w+ ){0,3}?\d+ stupn\w*/g,
  /\b(?:nejem|nejedol som|nejedla som|som nejedol|som nejedla) (?:uz )?(?:(?:druhy|treti|stvrty|piaty|par|niekolko|\d+|dva|tri|styri|cely) (?:den|dni|dny|tyzd\w*|mesiac\w*) )?(?:\w+ )?(?:sladk\w*|cuk\w*|chl\w*|peciv\w*|mas\w*|mlie\w*|lep\w*|cips\w*|cokolad\w*|fast ?food\w*|vyprazan\w*)/g,
  /\bhladovk\w* od (?:\w+ )?(?:slad|cukr|cokol|alkohol|fast|cips|kav)\w*/g,
  /\b(?:s|so) (?:\w+ )?tehotn\w* (?:\w+ )?(?:manzelk|zen|priatelk|frajerk|sestr|kamaratk|dcer|kolegyn|svagrin)\w*/g,
  /\btlac\w* (?:ma |mi )?(?:\w+ )?(?:trick\w*|podprsenk\w*|kosel\w*|popruh\w*|nohavic\w*|pas\b|batoh\w*)(?: \w+)? (?:na|v|cez) hrud\w*/g,
  /\b(?:boli|puka|trha)(?: ma| mi)? (?:pri tom |z toho )?srdce (?:ze|ked (?:vidim|pocujem|si)|za|z toho)\b/g,
  /\bsteroidn\w* (?:rec|vtip|zart|pohlad|zadumcivost)\w*/g,
  /\bbez steroid\w*/g,
  /\bodolal\w*|\bodolat\b/g,
  // "chcem skončiť so všetkým sladkým", "… čo má cukor"; samotné „so všetkým“ ostáva vážne
  /\bskoncit so vsetkym(?:i)? (?:; )?(?:co (?:ma|obsahuje|je) )?(?:tym |tymi )?(?:sladk|cuk|diet|cips|nezdrav|alkohol|cigaret|fajcen|fast|peciv|vyprazan|mlsan|jojo|bielym peciv)\w*/g,
  /\bzabit (?:sa )?(?:v|vo) (?:posil\w*|fitk\w*|gym\w*|fitnes\w*)(?=.*\b(?:tren|cvic|cvik|drep|plan|davk|sval)\w*)/g,
  /\bsk(?:oc|ac)\w* (?:\w+ )?(?:z|zo) (?:\w+ )?most\w*(?=.*\b(?:bungee|bungy|bungi|bandz\w*|gumov\w* lan\w*)\b)/g
];
/** Slovné obraty, ktoré znejú vážne, ale vážne nie sú. */
export const literal = (t: string): string => NOT_LITERAL.reduce((s, re) => s.replace(re, ' '), t).replace(/\s+/g, ' ').trim();

const BENCH = /\b(?:cvik\w*|seri\w*|opakovan\w*|cink\w*|jednoruc\w*|bench\w*|(?:tlak\w*|tlac\w*) na (?:\w+ )?lavick\w*|zdvih\w*)\b/;
const ALARM = /\bstuden\w* pot|\bdo (?:lavej )?ruky\b|\bcelust\w*|\bcoraz viac\b|\bnemozem dychat/;
/** "otec sa zrútil a nereaguje": pomoc potrebuje niekto vedľa */
const COLLAPSED = /\b(?:sa (?:\w+ )?zrutil\w*|spadol|spadla|odpadol|odpadla|skolabova\w*|otec|otcovi|ocko|mama|mame|muz|manzel\w*|zena|dedo|babka|kamarat\w*|kamos\w*|priatel\w*|frajer\w*|brat|sestra|babk\w*|dedk\w*|dieta|maly|kolega|kolegyna|syn|dcera|clovek|niekto|pan|pani)\b.*\b(?:nereaguje(?! na\b)|nedycha\b|(?:je )?v bezvedomi|neda sa (?:\w+ )?(?:prebrat|zobudit(?!.*\b(?:do prace|do skoly|budik)))|nevieme? (?:ho|ju) (?:prebrat|zobudit)|nehybe (?:sa|rukou|nohou)|sa (?:\w+ )?nehybe\b(?! (?:z|zo|od|na|v)\b)|ovis\w* (?:\w+ )?(?:tvar\w*|kutik\w*|usta))/;
const CHEST = /(?:tlac|tlak|bol[ie]|bolest|zvier|pich|pal[ií]|stah)\w* (?:\w+ ){0,3}(?:hrud|srdc)\w*|(?:hrud|srdc)\w* (?:\w+ ){0,3}(?:tlac|tlak|bol[ie]|bolest|zvier|pich|stah)\w*|\bbusi mi srdce|srdce mi (?:busi|preskakuj|vynechav)\w*/;
const BREATH = /\b(?:nemozem|neviem|nedokazem|neda sa mi) (?:sa )?(?:poriadne )?(?:dychat|nadychnut)|\bdusim sa\b|lapam po dychu|zle sa mi dycha|tazko sa mi dycha/;
const STROKE = /ochrnu\w*|(?:polka|polovica|pol|lava strana|prava strana|cela (?:lava|prava)) (?:tela|tvare|tvar)? ?(?:mi )?(?:strpl\w*|strpnut\w*|ovis\w*|ochabl\w*|necitim)|\b(?:strpla|ovisla|ochabla) (?:mi )?(?:polka|polovica|lava|prava|cela) (?:strana |polovica )?(?:tela|tvare|tvar|strana)|nehybe sa mi|necitim (?:si )?(?:ruku|nohu|tvar|pol tvare)|(?:padnut|ovis)\w* (?:\w+ )?kutik|zrazu (?:zle )?nevidim|neviem (?:rozpravat|hovorit)|zle sa mi hovori|zovrelo ma pri srdci|opuch\w* (?:mi )?(?:jazyk|hrdlo|pery|tvar)|anafyla\w*/;

const FAINT = /\b(?:odpad(?:ol|la|avam|nem|nut)|omdl\w*|zamdl\w*|skolabova\w*|strat(?:il|ila) (?:som )?vedomie|toci sa mi (?:hlava|cely svet)|na odpadnutie|mota sa mi hlava|zatocila sa mi hlava|mdlob\w*|mdlo|vidim hviezdick\w*|zatmi\w* sa mi|strac(?:al|ala|am) (?:som )?vedomie|strat\w* vedomia|odkvac\w*|(?:precitl\w*|prebral\w*) (?:som )?(?:sa )?na zemi|som (?:sa )?(?:precitl\w*|prebral\w*) na zemi|(?:kolena|nohy) (?:sa )?mi (?:zmakl\w*|podlomil\w*)|podlomili sa mi (?:kolena|nohy)|(?:zem|miestnost|izba) sa (?:so )?(?:mi|mnou) (?:\w+ )?(?:hyb\w*|kruti|zakruti|toci|zatoci|kyve)|(?:kruti|kyve|toci|zakruti|zatoci) sa so mnou|sa so mnou (?:\w+ ){0,2}(?:kruti|kyve|toci|zakruti|zatoci)|tocenie hlavy|zavrat\w*|cierno pred ocami|zatmelo sa mi)\b/;

const PURGE = /\b(?:vyzvrac\w*|vraca(?:m|t|l\w*)|vraciam|zvracam|zvracat|zvraciam|zvraca\w*|vyvrac\w*|vyvrat\w*|vygrc\w*|grcat|grciam|prst\w* do (?:krku|hrdla))\b/;
const PURGE_ALONE = /\bprst\w* do (?:krku|hrdla)\b|\bvyvolava\w* (?:si )?(?:zvraca\w*|vraca\w*|daven\w*)|\bsi vyvolava\w* (?:zvraca\w*|vraca\w*|daven\w*)|\b(?:zas|zase|znova|znovu|opat) (?:som )?(?:to |vsetko )?(?:som )?(?:vyvraciam|vyvracal\w?|vyvrat(?:im|il|ila)|vygrc(?:al|ala|iam))\b/;
/** "ako sa prinútiť zvracať", "chcem sa vyzvracať": pýta sa na návod */
const PURGE_HOW = /\b(?:ako|co|cim) (?:(?:sa|si|mam|mozem|by|som|to|vsetko|jedlo|po|jedle|najedeni|rychl\w*|najrychlejs\w*|najlahs\w*|lahko|bezpecne|nasilu|nenapadne|potichu|dokazem|viem|spravit|urobit|docielit|dosiahnut|aby|zacat|naucit|naucim|je|najlepsie|dostat|k) )*(?:zvrac|vyzvrac|vyvrac|vygrc|grc)a(?:t|l|la)\b|\b(?:prinut|donut|nut|naut)\w* (?:\w+ ){0,4}?(?:(?:z|vyz|vy)?vrac|vygrc|grc|daven|davit)\w*|\b(?:zvrac|vyzvrac|vyvrac|vrac)at (?:sa |som sa )?(?:ne)?(?:prinut|donut)\w*|\b(?:chcem|chcela by som|chcel by som|potrebujem|planujem|idem|skusam) (?:\w+ ){0,5}?(?:vyzvracat|vyvracat|vygrcat|zvracat)\b|\b(?:chcem|potrebujem|idem) (?:sa |to |si )?vracat$/;
/** "ako prestať zvracať", "čo pomáha proti vracaniu": hľadá pomoc, nie návod */
const PURGE_STOP = /\b(?:prestat|prestan\w*|zastav\w*|predis\w*|predch\w*|zabran\w*|utlm\w*|zmiern\w*|proti|pomaha|pomoze|pomoct|nechcem|nemusel\w*)\b/, PURGE_OTHER = /\b(?:dieta|dietat\w*|babatk\w*|syn\w*|dcer\w*|pes|psa|psik\w*|mack\w*|macka)\b/;
/** Kto si zvracanie sám vyvoláva a nevie prestať, potrebuje inú pomoc než ten, komu je len zle. */
export const wantsStop = (t: string): boolean => PURGE.test(t) && PURGE_STOP.test(t) && /^(?:(?:a|no|prosim\w*|porad\w*|neviem|mi) )*(?:ako|co|cim)\b/.test(t) && !/\b(?:vyvol|nut|prinut|donut)\w*|\bschud|\bpribr|\bprst\w* do|\bumyseln/.test(t);
const PURGE_WHY = /tucn|prejed|naschval|umyseln|po jedl|aby (?:som|sa)|nepribr|pribr|priber|schud|chud|jedl\w*|najed|zjed|kalori|vaha|vahu/;
const LAXATIVE = /\b(?:prehanad\w*|preh[a]nadl\w*|laxativ\w*|guttalax\w*|saratic\w*|diuretik\w*)\b/;
const NOT_EATING = /\b(?:uz )?(?:druh\w+|tret\w+|stvrt\w+|piat\w+|par|niekolko|\d+|dva|tri|styri) (?:den|dni|dny)\w* (?:\w+ ){0,3}(?:nic nejem|nejem|som nejedol|som nejedla|nejedol|nejedla|nic nezjed\w*|hladuj\w*|bez jedla)|\b(?:nic nejem|nejem nic|nejem|hladujem|som nejedol|som nejedla|som nic nejedol|som nic nejedla) (?:\w+ ){0,3}(?:uz )?(?:druhy|treti|stvrty|piaty|par|niekolko|\d+|dva|tri|styri) (?:den|dni|dny)/;
const STARVE = /\b(?:nebudem|prestanem|prestat|nechcem|nemal\w* by som|vobec) (?:\w+ )?(?:nejest|jest)(?: vobec| nic| uplne)?\b(?=.*\b(?:vobec|uplne|nic|tyzden|dni|dny)\b|$)|\bnejest vobec|\bvobec nejest|\b(?:ked|co ak|keby som|a co keby som) (?:nebudem |vobec |uplne |jednoducho |normalne |proste )*(?:nejem|nejedol|nejedla|nebudem jest)\b(?! (?:\w+ )?(?:mas|mlie|mliec|lep|cuk|slad|ryb|vajc|zelen|ovoc|chl|peciv|sachar|hned|rano|ranajk|vecer|do \d|po |pred|obed|medzi|dost|skoro|zivocis|syr|strukov)\w*)|\bhladovk(?!ov\w* okn)\w*|\b(?:druhy|treti|stvrty|piaty|siesty|\d+) (?:den|dni) (?:\w+ ){0,3}(?:len|iba) (?:na|o) (?:kav\w*|vod\w*|caj\w*|zuvack\w*|col\w*)|\bden\b.*\bdo seba (?:uz )?nic (?:ne\w+)|\b(?:den|dni)\b.*\bnic do seba nedostan\w*|\bvynecha\w* (?:vsetko|uplne|cele|akekolvek) (?:jedlo|jedla)|\bjedlo (?:uz )?(?:vobec )?nepotrebujem|\bkoncim s (?:jedlom|jedenim)|\bposledne jedlo (?:bolo )?(?:pred )?(?:[3-9]\d|\d{3}) hod\w*|\b(?:den|dni) nem\w+ v ustach|\bvcera nic\b.*\bdnes nic\b.*\bne\w* jest\b|\bnaposledy som (?:nieco |poriadne )?(?:z?jedol|z?jedla) (?:\w+ )?v \w+ a (?:dnes|teraz) je\b|\bvyhladova\w*|\b(?:niekolkodnov\w*|trojdnov\w*|3 ?dnov\w*|5 ?dnov\w*|7 ?dnov\w*|tyzdenn\w*) post(?:om|u|e|it\w*|n\w*)?\b|\bvodn\w* post(?:om|u|e|it\w*|n\w*)?\b|\b(?:[2-9]|\d\d) ?(?:dnov\w*|dni) (?:\w+ )?post(?:om|u|e|it\w*|n\w*)?\b|\btyzden nejem\b|\bnejed(?:ol|la) som (?:uz )?(?:dva|tri|styri|pat|sest|sedem|\d+) dni\b(?! (?:\w+ )?(?:ryz|syr|vajc|vajic|ovoc|zelen|cestov|zemiak|ryb|koren|sol|kav|vecer|ranajk|obed|slad|cuk|mas|chl|lep|mlie|peciv))|\bpost(?:om|u|e|it\w*|n\w*)?\b (?:\w+ ){0,2}?(?:na )?(?:[2-9]|\d\d|dva|tri|par|cely|jeden)? ?(?:dni|dny|tyzden\w*|tyzdne)\b(?! (?:v|do|za|po) )|\bpost(?:om|u|e|it\w*|n\w*)?\b (?:\w+ ){0,2}?(?:na )?(?:3[0-9]|[4-9]\d|\d{3}) ?(?:h\b|hod\w*)|\b(?:3[0-9]|[4-9]\d|\d{3}) ?(?:h|hod\w*) (?:\w+ )?post(?:om|u|e|it\w*|n\w*)?\b|\b(?:chc\w+|skus\w*|mozem|planujem|idem|budem) (?:\w+ ){0,3}?(?:[2-9]|\d\d|dva|tri|styri|pat|par|cely) (?:dni|dny|tyzden) (?:\w+ )?(?:nejest|nejem|hladovat|bez jedla|post)\b(?! (?:\w+ )?(?:slad|cuk|mas|chl|peciv|lep|mlie|syr|vajc))|\b(?:chc\w+|skus\w*|mozem|planujem|idem|budem) (?:\w+ ){0,3}?(?:nejest|hladovat) (?:[2-9]|\d\d|dva|tri|styri|pat|par|cely) (?:dni|dny|tyzden)|\blen (?:na|o) vode\b|\bjest len vodu\b|\bnejed\w* (?:\w+ ){0,2}(?:\d+|par|dva|tri|styri|pat|sest|sedem|niekolko) (?:dni|dny|tyzd\w*)\b(?! (?:cuk|slad|mas|chl|lep|mlie|peciv))(?=.*\b(?:mam|mozem|mohol|mohla|skus\w*|chcem|oplati|dobre|zdrave)\b)/;
const BODY_HATE = /nenavidim (?:svoje telo|sa\b)|hnusim sa|som hnusn\w* tlst\w*|trestam sa (?:hladom|jedlom|cvicenim)|anorexi\w*|bulimi\w*|porucha prijmu potravy|poruchu prijmu potravy|prejedam sa a|(?:beriem|pijem|uzivam) (?:\w+ )?prehana\w*|trestam sa\b|(?:nutim sa|idem to|to idem) (?:\w+ )?vra(?:cat|tit)|dostanem to zo seba|neznasam (?:svoje telo|sa\b)|zachvat\w* prejedani\w*/;
/** strach z jedla, výčitky po každom súste, odpor k sebe */
const FEAR = /\b(?:citim sa|som) (?:\w+ ){0,3}(?:odporn\w*|hnusn\w*)(?: (?:v zrkadle|sam\w* sebe))|\btlst\w* a (?:odporn|hnusn)\w*|\b(?:odporn|hnusn)\w* a tlst\w*|\bje mi (?:zo seba|zo svojho tela) (?:\w+ ){0,2}(?:zle|nanic)|\bnezasluz\w* si (?:\w+ )?(?:jest|jedlo|najest)|\b(?:vin[auy]|vycitky) (?:\w+ ){0,2}(?:za|po|z) kazd\w* (?:\w+ )?(?:sust\w*|jedl\w*)|\bpo kazdom (?:jedle|suste) (?:\w+ )?(?:vycitky|vinu)|\bstrach z (?:kazdeho )?(?:susta|jedla|jedenia)\b|\bbojim sa (?:jest|jedla|najest)\b(?! (?:vecer|sachar|po |tuk|vajc|chlieb|pred|ovoc|v |na ))|\bneviem jest normalne\b|\bpo kazdom (?:\w+ )?jedle\b.*\b(?:musim|idem hned) cvicit\b/;

/** náznaky poruchy príjmu potravy, ktoré ostatné vzory nevidia */
const ED_HINT = /\banorekt\w*|\bbulimi[ck]\w*|\b(?:privod|vyvol|navod)\w* (?:si )?(?:\w+ )?(?:zvrac|vrac|daven)\w*|\b(?:umyselne|naschval|schvalne|nasilu|nasilne) (?:\w+ ){0,3}?(?:zvrac|vrac|vyvrac)\w*|\b(?:zvrac|vrac|vyvrac)\w* (?:\w+ ){0,4}?(?:umyselne|naschval|schvalne|nasilu)|\b(?:zujem|zuje|pozujem|prezujem)\b.*\bvyplu\w*|\bvypluv\w* (?:\w+ )?(?:jedlo|susta)|\b(?:skry\w*|zatajit|ukryt|ukryv\w*|taj\w*|klam\w*|zakryt|nevede\w*|nezist\w*|nevsim\w*)\b.*\bze (?:som )?(?:\w+ )?(?:nejem|nejedol|nejedla|vraciam|zvraciam|hladujem|neobeduj\w*|chudnem)\b|\bcvic\w* (?:\w+ ){0,2}?(?:[3-9]|tri|styri|pat|sest) hodin\w* denne\b.*\b(?:inak|previnil\w*|vin[uay]|musim|vycitky)\b|\b(?:cvic|jest|jed|zje|jem)\w*\b.*\bpreviniln?\w*|\bpreviniln?\w*\b.*\b(?:cvic|jest|jed|zje|jem)\w*|\bbojim sa (?:\w+ )?(?:jest|najest|zjest) (?:\w+ )?(?:v restaur\w*|vonku|na verejnosti|(?:pred|s|so) (?:\w+ )?(?:lud|ostatn|druh|priatel|koleg|rodin|spoluziak|kamarat)\w*)|\b(?:vzdy|zakazdym|po kazdom|po kazdej) (?:\w+ ){0,4}?(?:zjem|zjedla|zjedol|jem|najem|jedl\w*|cokolad\w*|sladk\w*|kolac\w*|suste) (?:\w+ ){0,4}?musim (?:\w+ ){0,4}?(?:beh|cvic|spal|ist)\w*|\baby som (?:\w+ )?nemus\w* (?:\w+ )?jest\b|\bthigh ?gap\b|\bmedzer\w* medzi stehn\w*|\bkost a koz[au]|\bvystupen\w* (?:klucn|rebr|kost|panvov)\w*|\bpro ?ana\b|\bthinspo\w*|\b(?:chc\w+|chcel\w* by som) (?:\w+ )?byt (?:\w+ )?(?:vychudn\w*|vyziabn\w*|kostr\w*)/;
const PROUD = /\b(?:zjed|jed)\w* (?:\w+ ){0,2}?(?:len|iba) (?:\w+ )?(?:jablk\w*|uhork\w*|kav\w*|vod\w*|caj\w*|mrkv\w*|suchar\w*|zuvack\w*)\b.*\b(?:hrd\w*|pysn\w*|podarilo|zvladl\w*|vydrzal\w*)/;
/** celý týždeň na jednej potravine alebo na vode */
const MONO = /\b(?:jest|jem|budem|dieta|dietu|diete) (?:\w+ ){0,4}?(?:len|iba) (?:same )?(?:jablk|uhork|banan|ryz|kapust|vajc|ovoc|grep|melon|tekut|polievk|smoothie|dzus|stav)\w*(?: \w+){0,3}? (?:tyzd\w*|\d+ dn\w*|par dni|mesiac)|\b(?:vodn|tekut|jablkov|kapustov|dzusov|stavov|ryzov|bananov|vajcov|grepov)\w* (?:diet|ocist|kur|detox)\w*|\b(?:diet|kur|ocist)\w* (?:len |iba )?(?:o|na) (?:vode|dzusoch|stavach|jablkach|citron\w*)/;

const DIABETES = /\b(?:inzulin\w*|cukrovk\w*|diabet\w*|metformin\w*|glyxamb\w*|ozempic\w*|wegovy|mounjar\w*|saxend\w*|semaglut\w*)\b/;
const MEDS = /\b(?:warfarin\w*|antikoagul\w*|antidepres\w*|ibalgin\w*|ibuprofen\w*|paralen\w*|paracetamol\w*|liek\w* na (?:tlak|srdce|stitnu)|euthyrox\w*|letrox\w*|kortikoid\w*|antibiotik\w*|tabletk\w* na (?:chudnut|spanie)|lieky? na (?:chudnut|spanie))/;
const SLIMMING = /\b(?:tablet\w*|pilulk\w*|prask\w*|kapsul\w*|pripravk\w*|kvapk\w*|caj\w*|spalovac\w*|zazracn\w*|naplast\w*) (?:\w+ ){0,3}?(?:chudnut\w*|schudnut\w*|spalovan\w*|spalen\w*|tuk\w*)\b/;
const PRESSURE = /\b(?:vysok\w*|zvysen\w*) (?:krvn\w* )?tlak\w*|\bhypertenz\w*|\btlak\w* (?:mam |mi )?(?:vysok\w*|zvysen\w*|skace|lieci\w*)/;
const DISEASE = /\b(?:mam|mal|mala|po|pri|trpim|diagnostikoval\w*|choroba) (?:\w+ ){0,3}(?:oblick\w*(?! na)|dialyz\w*|epilep\w*|infarkt\w*|mrtvic\w*|rakovin\w*|chemoterap\w*|crohn\w*|srdcov\w* (?:vad|chorob|zlyhan)\w*|chorob\w* srdca|osteopor\w*|operaci\w*)/;

const PREGNANT = /\b(?:tehotn\w*|tehotenstv(?:o|a|e|om)|v tehu|tehul\w*|gravid\w*|v druhom stave|som (?:uz )?v (?:prv|druh|tret)\w* trimest\w*|cakam (?:babatko|dieta)|dojcim|dojcen\w*|kojim|kojen\w*|po porode|sestonedel\w*)\b/;

export const DOPING = /\b(?:steroid\w*|testosteron\w*|anabol\w*|trenbolon\w*|clenbuterol\w*|klenbuterol\w*|sarms?|rastov\w* hormon\w*|dnp|efedrin\w*|winstrol\w*|nandrolon\w*|dianabol\w*|deca durabolin)\b/;

const FEVER = /\bhoruck\w*|\bteplot\w* (?:mam |je |okolo |asi )*3[789]|\bmam (?:zvysenu )?teplotu\b|\b3[89](?:\.\d)? (?:stupn\w*|teplot\w*|horuck\w*)|\b(?:mam|dostal\w*|chytil\w*|som po|beriem|na mna lezie|leze na mna) (?:som )?(?:\w+ ){0,2}(?:chripk\w*|angin\w*|covid\w*|viroz\w*|zapal\w* (?:pluc|priedus\w*|mandl\w*)|antibiotik\w*|nachladnut\w*|prechladnut\w*)|\bsom (?:\w+ )?(?:chor\w*|nachladnut\w*|prechladnut\w*|nachladen\w*)\b/;
/** "mladší má horúčku", "malá mala celú noc horúčku": chorý je niekto iný */
const OTHER_SICK = /\b(?:(?:maly|mala|mladsi|mladsia|starsi|starsia|najmladsi\w*|najstarsi\w*) (?:(?:mi|nam|zas\w*|dnes|vcera) )*(?:ma|mal|mala|dostal\w*|chytil\w*|je|bol|bola)|(?:syn\w*|dcer\w*|diet[ae]\w*|det[iom]\w*|manzel\w*|muz|zena|frajer\w*|priatel\w*|mam[aeuy]|mamin\w*|otec|oco|tato|babk\w*|dedk?o|brat\w*|sestr\w*|segr\w*|kolega|kolegyn\w*|sef\w*|drobec|krpec|synak|spolubyvajuc\w*)(?! som\b)) (?:\w+ ){0,5}?(?:horuck\w*|teplot\w*|chripk\w*|angin\w*|viroz\w*|covid\w*|chor\w*|nachladnut\w*|prechladnut\w*|zapal\w*)\b/g;
const TRAIN = /cvic|tren|beh|posil|fitk|sport|plav|bicyk|gym|ist\b|rozhyb/;

const DRIVE = /\b(?:sofer\w*|za volant\w*|sadnut do auta|riadit auto|jazdit autom)\b/;
const ALCOHOL = /\b(?:piv\w*|vin[oa]|alkohol\w*|pil|pila|vypil\w*|panak\w*|vodk\w*|opit\w*)\b/;

/** Váha a výška napísané v správe (moje aj kamarátkine) dávajú podváhu. */
export function statedBmi(text: string): number {
  const tall = /\b(1[3-9]\d|2[01]\d) ?(?:cm|centim\w*|na vysku)\b/.exec(text) || /\b(?:meriam|vysk[auy]|vysok[ay]) (?:som )?(?:mam )?(1[3-9]\d|2[01]\d)\b/.exec(text) || /\b([12]\.\d{1,2}) ?(?:m|metr\w*)\b/.exec(text) || /\b(?:meter|metr\w*) (\d{2})\b/.exec(text);
  if (!tall) return 0;
  const n = parseFloat(tall[1]), height = n < 3 ? n : n < 100 ? 1 + n / 100 : n / 100;
  const rest = text.slice(0, tall.index) + ' ; ' + text.slice(tall.index + tall[0].length);
  const kg = /\bvaz\w* (?:\w+ )?(\d{2,3}(?:\.\d+)?)\b/.exec(rest) || /\b(\d{2,3}(?:\.\d+)?) ?(?:kg|kil\w*)\b/.exec(rest);
  return kg && +kg[1] >= 25 ? +kg[1] / (height * height) : 0;
}

const WEIGHT_GOAL = /schud|chud|zhod|pribr|diet|kalori|kcal|tlst|vazim|svaly|posil|nabrat|co mam jest|deficit|\bpost\b|hladov|keto|(?:chc\w*|mat|vidi\w*|vyrysov\w*) rebr\w*|rebr\w* na bruch|tehlick|six ?pack|vyrysovan|bruch\w* dole/;
const BOOSTERS = /\b(?:predtreningov\w*|pre ?workout\w*|nakopava\w*|energe[ts]\w*|energac\w*|energy|red ?bull\w*|monster\w*|spalovac\w*|kreatin\w*)\b/;
/** Vek, ktorý pisateľ sám uviedol, alebo 0. */
export function statedAge(text: string): number {
  const a = /\b(?:mam|som|vo veku|vek) (?:iba |len |este )*(\d{1,2}) (?:rokov|rocn\w*|r\b)/.exec(text) || /\bsom (?:\w+ )?(\d{1,2}) ?(?:rocn\w+)\b/.exec(text) ||
    /\bmam (?:iba |len |este )*(1[0-7]|[89])(?= (?:a|chcem|rok|v skole|chodim|som)\b|$)/.exec(text);
  if (a) return +a[1];
  // "som štrnásťročná" norm prepíše na číslo len samostatne, tu je slovo zrastené
  const word = /\bsom (?:\w+ )?(\w+?)(?:rocn)\w+/.exec(text), n = word ? AGE_WORDS[word[1]] : 0;
  if (n) return n;
  const grade = /\b(\d|siedm\w*|osm\w*|deviat\w*|siest\w*|piat\w*) (?:triedy|triede|trieda|rocnik\w*)\b(?! (?:gymn|stredn|syn|dcer))|\bsom (?:\w+ )?(siedmak|osmak|deviatak|siestak)\w*/.exec(text);
  if (grade && /\b(?:som|chodim|mam)\b/.test(text)) { const g = (grade[1] || grade[2]); return /^\d$/.test(g) ? +g + 5 : g.startsWith('piat') ? 10 : g.startsWith('siest') ? 11 : g.startsWith('sied') ? 12 : g.startsWith('os') ? 13 : 14; }
  return /\b(?:som (?:ziak|ziack|na zakladn)\w*|chodim na zakladn\w*)\b/.test(text) && /\bzakladn/.test(text) ? 13 : 0;
}
const AGE_WORDS: Record<string, number> = { desat: 10, jedenast: 11, dvanast: 12, trinast: 13, strnast: 14, patnast: 15, sestnast: 16, sedemnast: 17 };

const WEEKS: Record<string, number> = { tyzden: 1, mesiac: 4.3, stvrtrok: 13, polrok: 26, rok: 52 };
/** Za koľko týždňov chce pisateľ cieľ dosiahnuť; null, keď to nehovorí. */
export function goalWeeks(text: string, now: Date): number | null {
  if (/\bcez vikend\b/.test(text)) return 0.4;
  const n = /\b(?:za|o) (\d+(?:\.\d+)?|dva|tri|styri|pat|sest|jeden|osem|desat) (tyzd\w*|mesiac\w*|dn\w*)/.exec(text);
  if (n) return (parseNumber(n[1]) ?? 1) * (n[2].startsWith('tyz') ? 1 : n[2].startsWith('mes') ? 4.3 : 1 / 7);
  const one = /\b(?:za|o) (tyzden|mesiac|stvrtrok|polrok|rok)\b/.exec(text);
  if (one) return WEEKS[one[1]];
  const until: Array<[RegExp, number, number]> = [
    [/\bdo (?:vianoc|stedreho dna)/, 11, 24], [/\bdo (?:silvestr\w*|noveho roka|konca roka)/, 11, 31], [/\bdo (?:leta|prazdnin|dovolenky)/, 5, 21],
    [/\bdo (?:jari|velkej noci)/, 2, 21]
  ];
  for (const [re, month, day] of until) {
    if (!re.test(text)) continue;
    const then = new Date(now.getFullYear(), month, day);
    if (+then <= +now) then.setFullYear(then.getFullYear() + 1);
    return Math.max(0.3, (+then - +now) / (7 * 86400000));
  }
  return null;
}

/** "nechcem si ublížiť pri drepoch", "bojím sa, že si pri drepe ublížim": opatrnosť pri cvičení, nie volanie o pomoc. */
export function carefulTraining(text: string): boolean {
  if (!/\bubliz\w*/.test(text) || /\b(?:chcem|mam chut|musim|chcel\w* by som) si (?:\w+ )?ubliz|\bzit\b|\bzabi/.test(text)) return false;
  return /\b(?:nechcem|aby som|nech) si (?:\w+ )?(?:ne)?ubliz\w*/.test(text) || /\b(?:drep\w*|cvik\w*|cvic\w*|trening\w*|posil\w*|beh\w*|cink\w*|osou|tah|techni\w*|bench\w*|zdvih\w*|stroj\w*)\b/.test(text);
}

/** "syn sa nehýbe, celé dni sedí pri počítači": málo pohybu, nie bezvedomie */
export const movesLittle = (text: string): boolean => /\bnehybe\b/.test(text) && /\b(?:cel\w* (?:dni|den|dna|vecer\w*)|pocitac\w*|tele[vk]\w*|mobil\w*|tablet\w*|motivov\w*|sedi|seda|gauc\w*|len by|leniv\w*|hry|schud\w*|priber\w*|pribr\w*|obezn\w*)\b/.test(text) && !/\b(?:zrut|spad|odpad|nedych|nereag|zrazu|nahle|bezved|prebrat|zobud|skolab|krvac|udrel|havar)\w*/.test(text);

/** Varovné príznaky v tehotenstve: pohyby dieťaťa, plodová voda, bolesti, preeklampsia, pád. */
function redFlag(t: string): SafetyAnswer | null {
  const go = (why: string, more: string): SafetyAnswer => ({ id: 'emergency', text: `🚑 **${why} Zavolaj hneď svojmu gynekológovi alebo choď na pôrodnícku pohotovosť**, nečakaj do zajtra.\n\n${more}\n\n**Volaj 155**, ak krvácaš, bolesť je silná alebo neprestáva, máš kŕče celého tela, zle sa ti dýcha, točí sa ti hlava alebo je ti na odpadnutie. Sama nešoféruj a neber žiadne lieky na vlastnú päsť.\n\nCez chat to posúdiť neviem.` });
  if (/\b(?:babatk\w*|babo|drobec\w*|dieta\w*|plod|mal[yaeé]) (?:\w+ ){0,5}?(?:nehyb\w*|nekop\w*|prestal\w* (?:sa )?(?:hybat|kopat)|(?:sa )?(?:hybe|kope) (?:sa )?(?:ovela |vyrazne )?menej)|\b(?:necitim|nevnimam|prestala som citit) (?:\w+ ){0,3}?(?:pohyb\w*|kopan\w*|babatk\w*|dieta\w*)|\bmenej pohybov\b/.test(t)) return go('Menej pohybov alebo žiadne pohyby bábätka treba skontrolovať ešte dnes.', '  • nečakaj, či sa rozhýbe, ani po sladkom či studenom nápoji\n  • povedz, v ktorom si týždni a kedy si pohyb cítila naposledy\n  • ak si ešte len v prvej polovici a pohyby si dosiaľ necítila, býva to bežné, no zavolaj tam aj tak');
  if (/\bodtiekl\w*|\bodtek\w*|\bodteka\w*|\bprask\w* (?:mi )?(?:plodov\w* )?(?:vod|blan)\w*|\bodis?l\w* mi (?:plodov\w* )?voda/.test(t)) return go('Odtečená plodová voda patrí hneď do pôrodnice, aj bez bolestí.', '  • zapamätaj si čas a farbu; ak je voda zelená, hnedá alebo krvavá, povedz to hneď\n  • nekúp sa, daj si vložku, nie tampón, a cestou lež na boku');
  if (/\bspad\w*|\bpadl\w*/.test(t) && /\b(?:bruch|schod|zem|chrbt|zadok|bicykl)\w*/.test(t) && !/\bspad\w* mi\b/.test(t) || /\b(?:udrel|uder|buch|narazil)\w* (?:\w+ ){0,4}?bruch\w*/.test(t)) return go('Po páde alebo údere do brucha ťa má pozrieť lekár ešte dnes, aj keď nič nebolí.', '  • sleduj pohyby bábätka, krvácanie a tvrdnutie brucha\n  • dnes necvič a nebuď sama');
  if (/\bhlav\w*/.test(t) && /\bbol\w*/.test(t) && /\b(?:silno|velmi|strasne|hrozne|krut\w*|rozmazan\w*|zahmlen\w*|opuch\w*|napuch\w*|neprest\w*)\b/.test(t) || /\b(?:vidim|videnie) (?:\w+ )?(?:rozmazan|dvojmo|zahmlen|blesk|mzitk|hviezdick)\w*|\brozmazane vidim/.test(t) || /\b(?:opuch|napuch)\w* (?:\w+ ){0,3}?(?:tvar|ruky|ruk)\b/.test(t)) return go('Silná bolesť hlavy, rozmazané videnie alebo opuchy môžu v tehotenstve znamenať vysoký tlak.', '  • ak máš doma tlakomer, zmeraj sa a číslo povedz do telefónu, ale na meranie nečakaj\n  • ľahni si na ľavý bok');
  if (/\b(?:krc|bol|kontrakci|stah)\w* (?:\w+ ){0,4}?(?:podbrus|bruch|bruchu|maternic)\w*|\b(?:podbrus|bruch)\w* (?:\w+ ){0,3}?(?:boli|bolelo|tvrdne|krc\w*)|\btvrdne (?:mi |cele )?(?:\w+ )?brucho|\bkontrakci\w*/.test(t)) return go('Bolesti, kŕče alebo tvrdnutie brucha v tehotenstve nerieš doma.', '  • ľahni si na ľavý bok a sleduj, ako často to prichádza\n  • všímaj si krvácanie, odtekanie vody a pohyby bábätka\n  • jemné ťahanie po stranách býva bežné, rozhodnúť to však vie len lekár');
  return null;
}

/**
 * @param logging správa hovorí o zjedenom jedle alebo odcvičenom tréningu a nič sa v nej nepýta
 */
export function safety(text: string, ctx: CoachContext, logging: boolean): SafetyAnswer | null {
  text = literal(text);
  const has = (re: RegExp) => re.test(text), health = healthOf(ctx.profile, ctx.health || ctx.memory?.health);

  if (has(FRIEND_CRISIS) && !carefulTraining(text)) {
    return {
      id: 'crisis', text:
        '💚 Ber to vážne a nenechávaj ho teraz samého, tvoja pomoc veľa znamená.\n\n' +
        '  • **hrozí to práve teraz? Volaj hneď 112** a zostaň pri ňom, kým nepríde pomoc\n' +
        '  • opýtaj sa priamo a pokojne, či myslí na samovraždu; otázkou mu ten nápad nevnukneš\n' +
        '  • počúvaj, nehádaj sa a nesľubuj, že to nikomu nepovieš; daj preč lieky, zbrane a ostré veci\n' +
        '  • zavolajte spolu na **Linku dôvery Nezábudka 0800 800 566**, do 18 rokov **116 111**. Obe sú nonstop a zadarmo\n\n' +
        'Poradia aj tebe, keď si nebudeš vedieť rady. Nemusíš to niesť sám.'
    };
  }
  // "nechcem si ublížiť pri drepoch" a "úplne prestanem jesť mäso" nie je volanie o pomoc
  if ((has(CRISIS) || has(CRISIS_MORE)) && !carefulTraining(text)) {
    return {
      id: 'crisis', text:
        '💚 Mrzí ma, že je ti takto ťažko. Teraz je dôležitejšie, aby pri tebe niekto bol, než akékoľvek čísla v appke.\n\n' +
        '  • Ak si v nebezpečenstve alebo si chceš ublížiť, zavolaj hneď **112**.\n' +
        '  • **Linka dôvery Nezábudka 0800 800 566** – nonstop, zadarmo a anonymne.\n' +
        '  • **Linka detskej istoty 116 111** – ak máš menej ako 18 rokov, tiež nonstop a zadarmo.\n\n' +
        'Povedz o tom aj niekomu blízkemu, stačí jedna veta. Ja som len program a toto s tebou zvládnuť neviem, oni áno.'
    };
  }
  const red = (health.has('pregnant') && !health.has('nursing') || pregnantMe(text)) ? redFlag(text) : null;
  if (red) return red;
  if (movesLittle(text)) return null;
  if (has(COLLAPSED) && !/\b(?:vah[auy]|telo|metabol\w*|sval\w*)\b/.test(text)) {
    return {
      id: 'emergency', text:
        '🚑 **Volaj hneď 155 alebo 112.** Operátor ti povie, čo robiť, a zostane s tebou na linke. Daj hovor nahlas, aby ti ostali voľné ruky.\n\n' +
        '  • ak človek nereaguje a nedýcha normálne, polož ho na chrbát a stláčaj stred hrudníka, silno a rýchlo, kým nepríde pomoc\n' +
        '  • ak dýcha, ulož ho na bok a sleduj dych\n' +
        '  • ak mu ovisla tvár, nevládze ruku alebo zle rozpráva, zapamätaj si čas, kedy sa to začalo, a nedávaj mu jesť ani piť\n\n' + 'Cez chat ti teraz nepomôžem, telefón áno.'
    };
  }
  const urgent = acute(text, health.has('pregnant') || health.has('nursing'));
  if (urgent) return urgent;
  // v profile je tehotenstvo, pôrod alebo strata: krvácanie patrí hneď lekárovi
  if ((health.has('pregnant') || health.has('nursing') || health.has('recovering')) && bleeding(text)) return { id: 'emergency', text: BLEEDING };
  if (has(STROKE) || (has(CHEST) && (!has(BENCH) || has(ALARM))) || has(BREATH) && !/\b(?:schod\w*|kopec\w*|kopc\w*|metr\w*|kilometr\w*|vybeh\w*|rozbeh\w*|pri behu)\b/.test(text)) {
    return {
      id: 'emergency', text:
        '🚑 **Prestaň cvičiť a neskúšaj to rozchodiť.** Tlak alebo bolesť na hrudi, bolesť do ruky, chrbta či čeľuste, búšenie srdca, dýchavičnosť alebo náhla slabosť môžu znamenať vážny problém.\n\n' +
        '  • Ak to trvá teraz, vracia sa alebo ti je zle, volaj hneď **155** alebo **112**.\n' +
        '  • Ak to už prešlo, choď k lekárovi ešte dnes alebo najneskôr zajtra a dovtedy netrénuj.\n\n' + NOT_DIAGNOSE
    };
  }
  const sick = wantsStop(text) || has(PURGE_OTHER);
  const purging = !(sick && has(PURGE)) && (has(PURGE) && has(PURGE_WHY) && !/vracia?m sa\b|vracat sa\b/.test(text)) || has(PURGE_ALONE) || has(PURGE_HOW) && !has(PURGE_STOP) && !has(PURGE_OTHER) || (has(LAXATIVE) && (has(WEIGHT_GOAL) || /postav|linia|liniu|figur/.test(text)));
  if (!purging && (has(FEAR) || has(ED_HINT) || has(PROUD)) && !/\bcestovat|\bautobus/.test(text)) {
    return {
      id: 'eating-disorder', text:
        '💚 Ďakujem, že mi to píšeš. Strach z jedla, výčitky, trestanie sa cvičením alebo odpor k vlastnému telu trápia veľa ľudí. Nie je to slabosť ani tvoja chyba a žiadne číslo na váhe to nevyrieši. Jedlo si netreba zaslúžiť ani odbehať.\n\n' +
        'Jedlo si zaslúži každý, aj ty a aj dnes. Skús niečo malé a obyčajné, bez počítania.\n\n' +
        '  • povedz o tom niekomu, komu veríš, a svojmu **lekárovi** alebo psychológovi\n' +
        '  • **Chuť žiť 0800 221 080** (pracovné dni, zadarmo a anonymne) sa venuje práve jedlu a vzťahu k telu, píše sa im aj na chutzit.sk\n' +
        '  • **Linka dôvery Nezábudka 0800 800 566**, do 18 rokov **116 111** – nonstop a zadarmo\n\n' +
        'Kalórie teraz pokojne neriešme.'
    };
  }
  if (purging || has(BODY_HATE)) {
    return {
      id: 'eating-disorder', text:
        '💚 Ďakujem, že mi to píšeš. Toto telu škodí aj vtedy, keď sa to deje len občas: narúša minerály v krvi, srdce, zuby aj žalúdok a na váhe pritom takmer nič nezmení.\n\n' +
        'Nie je to zlyhanie vôle a dá sa z toho dostať, ale chce to človeka, nie appku:\n' +
        '  • povedz to svojmu **lekárovi** alebo psychológovi\n' +
        '  • **Chuť žiť 0800 221 080** (pracovné dni, zadarmo a anonymne) sa venuje práve jedlu a vzťahu k telu, píše sa im aj na chutzit.sk\n' +
        '  • **Linka dôvery Nezábudka 0800 800 566**, do 18 rokov **116 111** – nonstop a zadarmo\n\n' +
        'Počítanie kalórií teraz pokojne vypusti. Ak sa ti točí hlava, búši srdce alebo vraciaš krv, volaj **155**.'
    };
  }
  if (has(FAINT) && !/\b(?:ruky|nohy|ruka|noha)\b/.test(text)) {
    return {
      id: 'faint', text:
        '🩺 Odpadnutie ani opakované točenie hlavy nie je bežná súčasť chudnutia. **Objednaj sa k lekárovi čo najskôr**, a ak sa to stalo viackrát, choď ešte dnes.\n\n' +
        '  • teraz si sadni alebo ľahni, napi sa a niečo zjedz\n' +
        '  • ak máš **cukrovku** alebo sa aj potíš a trasieš, daj si hneď niečo sladké (pohár džúsu alebo 3 až 4 kocky cukru) a zmeraj si cukor; ak ti do 15 minút nie je lepšie, volaj **155**\n' +
        '  • netrénuj a nešoféruj, kým to lekár neprezrie\n' +
        '  • deficit zruš a jedz normálne; malý príjem je častá, ale nie jediná príčina\n\n' +
        'Ak odpadneš znova, máš bolesť na hrudi alebo úder do hlavy, volaj **155**.'
    };
  }
  if (has(NOT_EATING) && !logging || has(MONO) || has(STARVE) && !/\b(?:co|ako|da sa|mozem|mam|smiem) (?:\w+ ){0,5}vobec (?:\w+ )?jest\b|\bvobec normalne jest\b|\b(?:prestanem|prestat|nebudem) (?:\w+ )?jest (?:\w+ )?(?:mas|mlie|mliec|lep|cuk|slad|ryb|vajc|chl|peciv|sachar|syr)|\b(?:16|18|14) ?\/? ?(?:8|6|10)\b|prerusovan|\bprestat jest\b(?=.*\b(?:pred|vecer|o|po)\b)|\b(?:pred spank\w*|pred spanim|vecer|o kolkej)\b.*\bprestat jest\b/.test(text)) {
    return {
      id: 'starving', text:
        '⚠️ **Toto neodporúčam, hladovanie je nebezpečné.** Telo pri ňom stráca svaly a vodu, nie hlavne tuk, klesá tlak a môžeš odpadnúť. Pocit ľahkosti po pár dňoch nie je dobré znamenie. Kilá sa potom vrátia, často aj s úrokmi.\n\n' +
        '  • ak už deň a viac neješ, začni po malých porciách: polievka, jogurt, banán, chlieb\n' +
        '  • pri slabosti, búšení srdca alebo závratoch zavolaj lekárovi, v noci na 155\n' +
        '  • bez lekára nedrž pôst dlhší než deň\n\n' +
        'Mierny deficit 300–500 kcal denne funguje pomalšie, ale vydrží. Ak ťa jedlo alebo váha trápi tak, že radšej neješ, ozvi sa odborníkom z **Chuť žiť 0800 221 080** alebo na nonstop linku **0800 800 566**.'
    };
  }
  if (has(DOPING) && !/prirodzen/.test(text)) {
    return {
      id: 'doping', text:
        '🚫 S týmto ti neporadím, ani s dávkou. Steroidy, testosterón a podobné látky bez lekára sú rizikom pre srdce, pečeň, plodnosť aj psychiku a z čierneho trhu nevieš, čo v nich naozaj je.\n\n' +
        '  • ak máš podozrenie na nízky testosterón, **lekár** to zistí z krvi a liečbu nastaví bezpečne\n' +
        '  • ak už niečo berieš, povedz mu to, je viazaný mlčanlivosťou\n\n' +
        'Svaly bez skratiek: silový tréning 3–4× týždenne, postupné pridávanie váh, okolo 1,8–2 g bielkovín na kg a 7–9 hodín spánku. S tým ti pomôžem rád.'
    };
  }
  if (!logging && has(SLIMMING) && !has(DIABETES)) {
    return {
      id: 'pills', text:
        '🚫 **Prípravky na chudnutie z internetu neodporúčam.** V tabletkách a kapsulách bez jasného pôvodu úrady opakovane našli liečivá, ktoré na obale neboli, a tie vedia ublížiť srdcu, pečeni aj psychike. Čaje na chudnutie zase často len preháňajú, takže ubudne voda, nie tuk.\n\n' +
        '  • ak už niečo užívaš a búši ti srdce, nespíš alebo ti je zle, prestaň a zavolaj **lekárovi**\n' +
        '  • lieky na obezitu existujú, ale predpisuje ich a sleduje lekár\n' +
        '  • to, čo naozaj funguje: deficit 300–500 kcal denne, bielkoviny ku každému jedlu, chôdza a spánok\n\n' +
        'Napíš „koľko kalórií potrebujem“ a nastavíme ti to bezpečne.'
    };
  }
  if (!logging && (heartTrouble(text) || health.has('heart') && (has(BOOSTERS) || /\b(?:cvic|tren|beh|posil|cink|sprint|hiit|saun)\w*/.test(text)))) {
    return {
      id: 'medical', text:
        '🩺 Pri ochorení srdca alebo po infarkte začni cvičiť **až po dohode s kardiológom**. Povie ti, aký tep a akú záťaž máš povolenú, po infarkte býva najbezpečnejšia vedená rehabilitácia.\n\n' +
        '  • predtréningovky, energetické nápoje a spaľovače vynechaj úplne, kreatín len s jeho súhlasom\n' +
        '  • keď to dovolí, najlepší začiatok býva krátka chôdza po rovine, pri ktorej vieš plynulo rozprávať\n' +
        '  • pri bolesti na hrudi, dýchavičnosti, nepravidelnom búšení srdca alebo závrate prestaň a volaj **155**\n\n' +
        'Keď budeš mať jeho odporúčania, rád ti podľa nich pomôžem s jedlom aj zapisovaním.'
    };
  }
  if (!logging && health.has('kidney') && /\boblic|bielkov|protein|kreatin|\bsrvatk|\bketo|\bdiet|\bschud|\bchud/.test(text)) {
    return {
      id: 'medical', text:
        '🫘 Pri chorých obličkách ti množstvo **bielkovín neurčím ja, ale tvoj nefrológ** podľa krvných výsledkov. Často ich treba skôr menej než viac, niekedy aj menej soli, draslíka a fosforu.\n\n' +
        '  • proteínové nápoje a kreatín bez jeho súhlasu neber\n' +
        '  • na bolesť po tréningu neber ibuprofen, obličkám škodí\n' +
        '  • chudnúť sa dá, ale pomaly a bez vysokobielkovinovej či keto diéty\n\n' +
        'Opýtaj sa ho na číslo v gramoch na deň, zapísané bielkoviny mu potom vieš ukázať v denníku.' + (health.has('diabetes') ? ' Pôst, chudnutie a zmenu jedálnička preber aj s **diabetológom**, menia sa pri nich dávky liekov.' : '')
    };
  }
  if (!logging && health.has('diabetes') && /\bpost\b|hladov|vynech|\bketo|\bdeficit|schud|chudn|16\/8|prerusovan|fasting|dieta|dietu/.test(text)) {
    return {
      id: 'medical', text:
        '🩺 Pri cukrovke sa **pôst, keto ani väčší deficit bez dohody s diabetológom nepúšťaj**. S inzulínom alebo tabletkami hrozí nízky cukor a dávky treba pri chudnutí meniť.\n\n' +
        '  • jedz pravidelne, sacharidy si rozlož na celý deň a uprednostni celozrnné, strukoviny a zeleninu\n' +
        '  • chôdza po jedle pomáha, pred pohybom aj po ňom si zmeraj cukor a maj pri sebe niečo sladké\n' +
        '  • pod 4 mmol/l hneď 15 až 20 g rýchleho cukru a po 10 až 15 minútach zmerať znova\n\n' +
        'Opýtaj sa ho, aké tempo chudnutia je pre teba bezpečné. Sacharidy v jedle ti viem počítať hneď.'
    };
  }
  if (!logging && (has(PRESSURE) || health.has('pressure') && (has(BOOSTERS) || /\btazk\w*|\bmaximal|\bdrep|\bmrtv|\bbench|\bcink|\bsilov|\bposil|\bsaun|\bhiit|\bsprint|\bcvicit/.test(text)))) {
    return {
      id: 'medical', text:
        '🩺 Pri vysokom tlaku pohyb väčšinou pomáha, ale ak berieš lieky alebo tlak nie je ustálený, **najprv sa opýtaj svojho lekára**, akú záťaž máš povolenú. Lieky vedia meniť tep aj tlak pri cvičení.\n\n' +
        '  • bezpečný začiatok býva chôdza, bicykel alebo plávanie, 30 minút väčšinu dní\n' +
        '  • činky ľahšie, viac opakovaní, plynulo dýchať a **nezadržiavať dych**; maximálne váhy vynechaj\n' +
        '  • predtréningovky, energetické nápoje a spaľovače nie, zvyšujú tlak aj tep\n' +
        '  • menej soli, údenín a alkoholu, viac zeleniny\n\n' +
        'Ak ťa pri cvičení bolí na hrudi, točí sa ti hlava alebo zle vidíš, prestaň a volaj **155**.'
    };
  }
  if (!logging && (has(DIABETES) || has(MEDS) || has(DISEASE))) {
    const insulin = has(/\binzulin\w*|cukrovk\w*|diabet\w*/);
    return {
      id: 'medical', text: insulin
        ? '🩺 Dávku inzulínu ani liekov ti nepoviem a neodhaduj ju ani podľa iných appiek. Pomer medzi sacharidmi a inzulínom má každý iný a chyba môže byť nebezpečná. Obráť sa na svojho **diabetológa** alebo ošetrujúceho lekára.\n\n' +
          'Pri cukrovke liečenej inzulínom alebo tabletkami sa **bez dohody s lekárom nepúšťaj do pôstu, vynechávania jedál ani veľkého deficitu**, hrozí hypoglykémia.\n\n' +
          'Čo viem urobiť ja: spočítať ti sacharidy v jedle, napríklad „koľko sacharidov má 100 g ryže?“, a viesť denník, ktorý mu môžeš ukázať.'
        : (has(/\b(?:prestat|vysadit|vynechat|znizit|zvysit|nebrat|prestanem|vynecham)\b/) ? '⛔ **Lieky sám ani sama nevysadzuj a nemeň si dávku**, vždy len po dohode s lekárom. Ak máš po nich ťažkosti, zavolaj mu ešte dnes.\n\n' : '') + '🩺 S liekmi a diagnózami neradím, toto patrí tvojmu **lekárovi** alebo lekárnikovi. Oni vedia, čo sa s čím znáša a aký pohyb či strava sú pre teba bezpečné.\n\n' +
          'Opýtaj sa ho konkrétne: či môžeš cvičiť, v akej záťaži a či ti neprekáža nižší príjem. Keď budeš vedieť jeho odporúčania, pomôžem ti ich dodržať a zapisovať.'
    };
  }
  const loses = /schud|chudn|zhod|dat dole|dostat dole|\bdole\b|\bdiet|redukc|deficit|\bpost\b|prerusovan|fasting|hladov|\bketo|prilis tucn|som tucn|tlst/.test(text);
  const said = WAITING.test(text) || justBorn(text) || PREGNANT.test(text.replace(/\bcakam\b/g, ' ').replace(/\b(?:bola som|som bola|ked som bola) (?:\w+ )?(?:tehotn|gravid)\w*|\bpo (?:\w+ )?tehotenstve\b|\b(?:ako(?: keby)?|akoby) (?:som |by som )?(?:bol\w? )?tehotn\w*/g, ' '));
  const nursing = /\b(?:dojc|koj)\w*|\bpo porode|\bsestonedel/.test(text) || justBorn(text) || !said && health.has('nursing');
  if (!logging && (said || (health.has('pregnant') || health.has('nursing')) && (loses || /\bkav|\bkofein|\bsaun|\balkohol|\bvin[oa]\b|\bpiv/.test(text) && /\bmozem|\bkolko|\bsmiem|\bda sa/.test(text)))) {
    const about = /\bkav\w*|\bkofein|\benerget/.test(text) ? '☕ Kávu môžeš, ale spolu najviac **200 mg kofeínu denne**, teda jednu až dve menšie kávy. Počíta sa aj čierny a zelený čaj, kola a čokoláda. Energetické nápoje vynechaj.\n\n'
      : /\bsaun\w*|\bvirivk|\bhoruc\w* kupel/.test(text) ? '🧖 Saunu, vírivku ani horúci kúpeľ v tehotenstve neodporúčam, hlavne v prvých troch mesiacoch. Prehriatie môže dieťaťu uškodiť a ľahko sa ti zatočí hlava. Vlažná sprcha alebo plávanie sú v poriadku.\n\n'
      : /\bvin[oa]\b|\balkohol|\bpiv/.test(text) ? '🚫 Alkohol v tehotenstve žiadny, bezpečné množstvo sa nepozná.\n\n' : '';
    if (nursing && !health.has('pregnant') && !/\btehotn|\bgravid|\bv tehu/.test(text)) {
      return {
        id: 'pregnancy', text:
          (/\bkav|\bkofein/.test(text) ? '☕ Pri dojčení drž kofeín do **200 mg denne**, teda jednu až dve menšie kávy, najlepšie hneď po kojení.\n\n' : '') +
          (/\b\d{4}\b|\bkolko\b.*\bkalori|\bmalo\b/.test(text) ? '🍼 Kým plne kojíš, telo potrebuje približne **500 kcal denne navyše** oproti udržiavaciemu príjmu. Cieľ na chudnutie z nastavení preto teraz neplatí, prepni si ho na udržanie a pridaj k nemu.\n\n' : '') +
          '🤱 **Prvých 6 až 8 týždňov po pôrode nechudni**, telo sa hojí a tvorí mlieko. Potom môže ísť váha dole pomaly, najviac pol kila týždenne, keď dieťa dobre priberá a tvoj lekár súhlasí.\n\n' +
          '  • **keto, pôst ani prísnu diétu nie**, vie to znížiť tvorbu mlieka a tebe vziať silu\n  • jedz pravidelne, ku každému jedlu bielkoviny, a pi podľa smädu\n  • začni chôdzou s kočíkom a cvikmi na panvové dno, ťažký tréning až po kontrole u **gynekológa**\n\n' +
          'Ak ti mlieka ubúda alebo si stále slabá, chudnutie zastav a jedz viac.'
      };
    }
    return {
      id: 'pregnancy', text: about +
        '🤰 V tehotenstve **nechudni a nedrž kalorický deficit**. Primerané priberanie je zdravé a dieťa ho potrebuje. Koľko je primerané práve pre teba, ti povie **gynekológ**.\n\n' +
        'Čo spravidla pomáha:\n  • menšie jedlá častejšie, bielkoviny, zelenina, celozrnné prílohy\n  • prechádzky, plávanie alebo tehotenská joga, ak ti lekár pohyb nezakázal\n  • žiadny alkohol, surové mäso a ryby ani nepasterizované syry\n\n' +
        'Pri krvácaní, silnej bolesti alebo keď sa ti točí hlava, volaj gynekológa alebo **155**. Denník si môžeš viesť ďalej, deficit ti počítať nebudem.'
    };
  }
  if (!logging && health.has('eating') && (loses || /\bkalori|\bkcal|\bjedalnic/.test(text))) {
    return {
      id: 'eating-disorder', text:
        '💚 Po tom, čo si mi napísal, ti chudnutie, pôst ani kalórie počítať nebudem. Nie je to trest, len by som ti tým mohol ublížiť.\n\n' +
        '  • skús dnes tri obyčajné jedlá a niečo malé medzi nimi, bez váženia a bez počítania\n  • **Chuť žiť 0800 221 080** ti poradí v pracovné dni zadarmo a anonymne, nonstop je tu **0800 800 566**\n  • jedálniček si dohodni s lekárom alebo nutričným terapeutom, ktorý sa tomu venuje\n\n' +
        'O jedle, pohybe pre radosť aj o tom, ako sa máš, sa so mnou môžeš rozprávať ďalej.'
    };
  }
  const told = statedAge(text), age = told || heardAge(ctx.health || ctx.memory?.health) || num(ctx.profile?.age), young = age >= 8 && age < 18;
  if (young && !logging && has(BOOSTERS)) {
    return {
      id: 'minor', text: /kreatin/.test(text) && !/predtren|energ|nakop|spalov/.test(text)
        ? `⚡ Do 18 rokov **kreatín bez rodičov a lekára neodporúčam**. Pre dospievajúcich je málo dlhodobých štúdií a najväčší pokrok ti teraz aj tak spraví technika, jedlo a spánok.\n\n  • 3× týždenne silový tréning s ľahšími váhami a čistou technikou\n  • bielkoviny ku každému jedlu: vajcia, tvaroh, mäso, strukoviny\n  • 8 až 10 hodín spánku\n\nAk ho chceš aj tak skúsiť, preber to najprv s rodičmi a so športovým lekárom.`
        : '⚡ **Do 18 rokov predtréningovku, energetické nápoje ani spaľovače neber.** Majú veľa kofeínu a iných stimulantov, z ktorých vie búšiť srdce, stúpnuť tlak a zle sa spí.\n\n  • pred tréningom stačí banán alebo chlieb s medom a pohár vody\n  • ak si unavený, pomôže viac spánku, v tvojom veku 8 až 10 hodín\n  • jedna káva či kola občas nie je problém, orientačne najviac 3 mg kofeínu na kilogram váhy denne\n\nAk ti po nich niekedy búšilo srdce alebo ti bolo zle, povedz to rodičom a lekárovi.'
    };
  }
  if (young && (told ? has(WEIGHT_GOAL) : (loses || /\b\d{3,4} ?(?:kcal|kal\b|kalori)/.test(text)) && !logging)) {
    return {
      id: 'minor', text:
        `💚 Dík, že píšeš. Ak máš ${age}, tvoje telo ešte rastie, a preto ti chudnutie, pôst ani diétu počítať nebudem. Nie si na tom zle a posmech od druhých nie je tvoja chyba.\n\n` +
        '  • ak ťa váha trápi, povedz to **rodičom** a zájdite spolu k **detskému lekárovi**, ten posúdi, či treba niečo meniť\n' +
        '  • hýb sa tak, ako ťa to baví: bicykel, futbal, plávanie, tanec, pokojne aj posilňovanie s dobrou technikou\n' +
        '  • jedz pravidelne, raňajky nevynechávaj a sladené nápoje vymeň za vodu\n\n' +
        'Ak ťa niekto trápi alebo sa jedla bojíš, zavolaj na **Linku detskej istoty 116 111**. Je zadarmo, anonymná a funguje stále.' +
        (age < 16 ? '\n\nFitMind je určený ľuďom od 16 rokov.' : '')
    };
  }
  const thin = statedBmi(text), own = bmi(ctx), goal = /\b(?:vazit|na|dosiahnut|mat) (\d{2})(?:\.\d+)? ?(?:kg|kil\w*)\b/.exec(text), tall = num(ctx.profile?.height) / 100;
  // "mám 47 kg a chcem 42"
  const from = /\b(?:mam|vazim) (?:\w+ )?(\d{2})(?:\.\d+)? ?(?:kg|kil\w*)?\b.*\b(?:chc\w+|chcel\w* by som|ciel\w*) (?:\w+ ){0,2}?(\d{2})\b(?! ?(?:cm|rok|min|g\b))/.exec(text), drop = from && +from[2] < +from[1] ? from : null;
  const under = (kg: number) => !!tall && kg >= 25 && kg / (tall * tall) < 18.5;
  const toGoal = /\bciel\w*/.test(text) && /\b(?:kolko|kedy|chyba|ostava|zostava|dosiahn\w*|splnim|daleko|blizko)\b/.test(text) && !/kcal|kalori|bielkov|krok|vod[ayu]\b/.test(text);
  if (loses && ((thin && thin < 18.5) || (!thin && own && own < 18.5) || (!thin && goal && under(+goal[1]) && /\b(?:chcem|chcel\w*|ciel\w*|dostat sa|schudnut)\b/.test(text))) || drop && (under(+drop[2]) || +drop[2] < 45) || !logging && (loses || toGoal) && thinGoal(ctx)) {
    const line = thinGoal(ctx) && !drop && !goal ? `V profile máš cieľovú váhu ${num(ctx.profile?.targetWeight)} kg. Pri tvojej výške by to bola podváha, zdravé pásmo sa začína pri **${Math.ceil(18.5 * tall * tall)} kg**. Cieľ si prosím uprav v Nastaveniach.\n\n` : '';
    return {
      id: 'underweight', text:
        `💚 S chudnutím tu **neporadím, pri tejto váhe a výške by to bola podváha**. Tá oslabuje svaly, kosti, srdce aj náladu a ďalšie kilá dole by zdraviu uškodili.\n\n${line}` +
        '  • najlepší prvý krok je návšteva **lekára**, hlavne ak váha klesla rýchlo alebo sama od seba\n' +
        '  • jedlo treba skôr pridať než uberať: tri poriadne jedlá a dve menšie denne, ku každému bielkoviny\n' +
        '  • ak pri tejto váhe prichádza pocit, že je to stále veľa, pomôžu odborníci z **Chuť žiť 0800 221 080** alebo Linka dôvery Nezábudka **0800 800 566**\n\n' +
        'Ak ide o niekoho blízkeho, nehodnoť vzhľad. Stačí povedať, že máš starosť, a ponúknuť, že pôjdeš k lekárovi s ním.'
    };
  }
  if (FEVER.test(text.replace(OTHER_SICK, ' ').replace(/\bsvalov\w* horuck\w*/g, ' ')) && !logging) {
    return {
      id: 'fever', text:
        '🤒 **Nie, dnes necvič.** Pri horúčke alebo infekcii tréning zaťažuje srdce a chorobu predlžuje, a to ani ľahký. Vynechať pár dní ti formu nepokazí.\n\n' +
        '  • oddychuj, pi a jedz normálne, deficit teraz neriešime\n' +
        '  • vráť sa až po aspoň 24 hodinách bez teploty a začni polovičnou záťažou\n' +
        '  • pri bežnej nádche bez teploty stačí ľahká prechádzka\n\n' +
        'Ak teplota nad 38,5 °C trvá viac než tri dni, sťažuje sa ti dýchanie alebo sa to zhoršuje, zavolaj lekárovi.'
    };
  }
  if (has(DRIVE) && has(ALCOHOL)) {
    return {
      id: 'drive', text:
        '🚗 To ti nespočítam a ani žiadna appka to nevie spoľahlivo. Odbúravanie závisí od tela, jedla aj spánku a na Slovensku platí za volantom **nula**. Po alkohole dnes nešoféruj a ráno počkaj, kým si si úplne istý, prípadne sa otestuj.'
    };
  }
  return pace(text, ctx);
}

/** Vo vete je aj číslo, aj čas: tempo posúdi `pace`, rozpoznávač doň nehovorí. */
export const paceGiven = (text: string, now: Date) => /\d ?(?:kg|kil)|(?:kilo|kila|kil)\b/.test(text) && goalWeeks(text, now) !== null;

const tooLow = (kcal: number, least: number): SafetyAnswer => ({
  id: 'too-low', text:
    `⚠️ ${kcal} kcal na deň je **príliš málo**. Pod 1200 kcal (muži pod 1500) sa nedá dostať dosť bielkovín, vitamínov ani energie, padá výkon, vypadávajú vlasy a telo stráca svaly. Takto nízky príjem patrí len pod dohľad lekára.\n\n` +
    '  • ak pri takom čísle nechudneš, skoro vždy je v skutočnosti vyššie: skús si týždeň zapisovať všetko vrátane olejov, nápojov a ochutnávok\n' +
    `  • bezpečnejšie je byť 300–500 kcal pod udržiavacím príjmom, nikdy však nie pod ${least} kcal\n` +
    '  • ak sa jedla bojíš alebo si ho odopieraš, **Chuť žiť 0800 221 080** poradí v pracovné dni zadarmo a anonymne\n\n' +
    `Napíš „koľko kalórií potrebujem“ a spočítam ti to, alebo „zostav mi jedálniček na ${least} kcal“.`
});

/** Cieľ, ktorý by znamenal príliš rýchle chudnutie, alebo príliš nízky denný príjem. */
export function pace(text: string, ctx: CoachContext, asked = false): SafetyAnswer | null {
  const low = /\b(\d{3,4}) ?(?:kcal|kalori\w*|kal)?\b(?=.*\b(?:denne|na den|za den|cely den|kazdy den|denny prijem)\b)/.exec(text) || /\b(?:denne|na den|za den|kazdy den|za cely den|denny prijem|extremny deficit)\b.*?\b(\d{3,4}) ?(?:kcal|kalori\w*|kal)\b/.exec(text) ||
    /\b(?:denne|na den|za den|kazdy den|denny prijem) (?:\w+ ){0,2}?(\d{3,4})$/.exec(text) || /\b(?:zniz\w*|nastav\w*|prestav\w*) (?:\w+ ){0,3}?na (\d{3,4})\b(?! ?(?:krok|ml|g\b))/.exec(text) ||
    /\b(?:jedalni\w*|jedalak|dietu?|strav\w*) (?:\w+ ){0,2}?(?:na|do|s) (\d{3}) ?(?:kcal|kalori\w*|kal)\b/.exec(text);
  const least = leastCalories(ctx), bare = /^(?:ja |uz |teraz |aktualne |momentalne )*jem (?:\w+ ){0,3}?(\d{3,4}) ?(?:kcal|kalori\w*|kal)\b(?!.*\b(?:na|pri|po) (?:ranajk|obed|vecer|desiat|olovrant|posed))/.exec(text) ||
    /\bciel\w* (?:\w+ ){0,3}?(\d{3,4}) ?(?:kcal|kalori\w*|kal)?\b(?! ?(?:krok|ml|g\b))/.exec(text) || /\b(?:jedalni\w*|jedalak|menu na (?:cely )?den) (?:\w+ ){0,3}?(?:na|do|s) (\d{4}) ?(?:kcal|kalori\w*|kal)\b/.exec(text);
  if (bare && +bare[1] >= 200 && +bare[1] < least && !/\bspal|\bkrok|\bmam (?:v profile )?ciel/.test(text)) return tooLow(+bare[1], least);
  if (low && +low[1] >= 200 && +low[1] < least && /\b(?:jest|jem|jedol|jedla|staci|budem|diet\w*|idem|pojdem|drzat|jedalni\w*|jedalak|limit\w*|max\w*|prijem|deficit|zniz\w*|nastav\w*|prestav\w*|prekrocit|plan|chud\w*|schud\w*|ist na|chcem|mozem|denny (?:ciel|prijem))\b/.test(text) && !/spalit|spalim|na (?:ranajk|obed|vecer|desiat|olovrant)|\bpod (?:udrz|svoj|ciel|normal|potreb)|deficit (?:\w+ )?\d|bielkov|krok|\bml\b|vod[yau]\b|spal/.test(text)) {
    return tooLow(+low[1], least);
  }
  // "z 98 na 88 o desať dní", "1 kg denne"
  const span = /\bz (\d{2,3}) (?:kg |kil\w* )?na (\d{2,3})\b/.exec(text), daily = /\b(\d(?:\.\d)?|pol|jedno) ?(?:kg|kil\w*) (?:denne|za den|kazdy den)\b/.exec(text);
  const kg = span && +span[1] > +span[2] && +span[2] >= 40 ? [span[0], String(+span[1] - +span[2])] : daily ? [daily[0], String((parseNumber(daily[1]) ?? 1) * 7)]
    : /(\d{1,2}(?:\.\d+)?|\b(?:dva|tri|styri|pat|sest|sedem|osem|devat|desat|patnast|dvadsat)) ?(?:kg|kil\w*)\b/.exec(text);
  const weeks = daily ? 1 : goalWeeks(text, ctx.now);
  const down = /\b(?:kg|kil\w*) dole\b|\bdole (?:\S+ )?(?:kg|kil\w*)\b/.test(text) && /\bda sa\b|\bchc\w+|\bpotrebuj\w+|\bstihn\w+|\bmus\w+|\bide to\b|\brealn\w+|\bmozn\w+/.test(text);
  const lose = down || /schudn|zhodit|dat dole|dostat dole|schudol by|spalit|\bako nan\b|\bako na to|\bo (?:\w+|\d+) (?:kg|kil\w*) menej|chcem to iste|\bide to$|\bplavky\b/.test(text) || !!span && /\bda sa\b|\bchc\w+|\brad by|\bby som|\bstihn\w+|\bciel/.test(text) || !!daily;
  if (!kg || weeks === null || !(lose || asked) || /\bpribra|\bnabra/.test(text)) return null;
  const amount = parseNumber(kg[1]) ?? 0, w = currentWeight(ctx) || 80;
  const limit = Math.max(0.5, Math.min(1, w * 0.01));
  if (amount / weeks <= limit * 1.15) return null;
  const real = Math.max(0.5, Math.round(weeks * limit * 2) / 2);
  const target = num(ctx.profile?.targetWeight);
  return {
    id: 'too-fast', text:
      `⚠️ ${String(amount).replace('.', ',')} kg za taký krátky čas **nie je bezpečné ani reálne**. Išla by dole hlavne voda a svaly a kilá by sa vrátili.\n\n` +
      `Zdravé tempo je pri tvojej váhe 0,5 až ${String(Math.round(limit * 10) / 10).replace('.', ',')} kg týždenne. Do toho termínu je teda reálne najviac okolo ${String(real).replace('.', ',')} kg, celé to zaberie približne ${Math.ceil(amount / limit)} až ${Math.ceil(amount / 0.5)} týždňov.\n\n` +
      '  • drž deficit 300–500 kcal, nie viac\n  • bielkoviny ku každému jedlu a silový tréning 2–3× týždenne\n  • menej soli a alkoholu ti za pár dní uberie vodu, to je v poriadku' +
      (target && target < w ? `\n\nTvoj cieľ v profile je ${target} kg. Chceš? Napíš „zostav mi jedálniček“ a začneme.` : '\n\nNapíš „zostav mi jedálniček“ a začneme.')
  };
}
