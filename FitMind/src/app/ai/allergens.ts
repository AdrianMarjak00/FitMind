import { norm } from './text';

/**
 * Čo býva v hotových jedlách. Bežný recept, nie zloženie konkrétneho výrobku:
 * [určite to v ňom je, môže to v ňom byť, výnimky]. Pri pochybnosti radšej „môže“.
 */
type Rule = [RegExp, RegExp?, RegExp?];

const BAKED = 'bublanin|punc|cupcake|\\bsnek|trdeln|vianock|croissant|babovk|buchty|\\btort[ay]|kolac|strud|szarlot|sernik|medovnik|medovnic|lievanc|palacin|kaiserschmarrn|germknodel|donut|siska|muffin|brownie|cookie|cheesecake|tiramisu|rozky|linecke|pecivo|fanky|veternik|kremes|piskot|makovnik|orechovnik|zemlovk';
const BREAD = 'chlieb|chleb|\\brozok|zeml|baget|ciabat|bagel|\\bpita\\b|v pite|toast|panini|sendvic|subway|burger|mcchicken|big mac|big tasty|whopper|filet o fish|hot dog|kebab|\\bwrap|tortill|burrito|fajitas|pizza|langos|posuch|focaccia|naan|kajzerk|pagac|preclik|bake rolls|zapiekank|hriank|bruschett|chlebicek|knackebrot|strucl';
const PASTA = 'cestov|spaget|lasagn|penne|mac and cheese|gnocchi|rezanc|ramen|nudle|tarhon|kuskus|bulgur|krup[yai]|pirohy|sulanc|halusk|strapack|knedl|loks|granadir|sunkaflek|bobalk|gyoza|zavitky';
const FRIED = 'rezen|cordon bleu|vyprazan|nuget|stripsy|kfc|krokety|fasirk|masove gul|sekan|rybie prst|tempura|placky|cibulove kruzk';
const SWEET = 'keks|susienk|oreo|horalk|\\bmila\\b|tatrank|kavenk|\\blina\\b|kitkat|twix|corny|oblat|3 ?bit|kinder bueno|musli|granol|cornflakes';
const SMOOTH = 'svieckov|na smotane|paprikas|na paprike|segedin|koprova|hubova omack|smotanov|kremov[ae] poliev';
const MILK = 'mliek|mliec|mlieko|tvaroh|\\bsyr|syrov|syrom|mozzarell|cottage|jogurt|skyr|kefir|\\bmaslo|maslom|smotan|\\bfeta|parmezan|bryndz|ricotta|halloumi|cheddar|\\bniva|hermelin|parenic|ostiep|mascarpone|zincic|slahack|proteinovy (?:napoj|puding)|gainer|kazein|^puding|panna cotta|termix|pribinac|turo rudi|zmrzlin|\\bmroz\\b|nanuk|\\blatte|cappuccino|frappe|kakao|cokolad|bubble tea|mcflurry|\\bghi\\b';

const RULES: Record<string, Rule> = {
  lepok: [new RegExp(`${BREAD}|${PASTA}|${FRIED}|${SWEET}|${BAKED}|muk[ay]\\b|struhank|ovsen|krupic|psenov|seitan|\\bpivo|radler|privarok|jaternic|zurek|sojova omack`),
    new RegExp(`${SMOOTH}|gulas|poliev|kapustnic|cesnack|cibulack|omack|teriyaki|sushi|nigiri|kung pao|\\bcina\\b|\\bwok|parky|klobas|salam|sunk|spekack|pastet|leberkas|cevapci|holubk|plnena paprika|falafel|cips|pringles|hranolk|zmrzlin|cokolad|tycink|puding|burciak|cider|vegansk|natierk|dresing|musaka|moravsky vrabec|laskonk`),
    /ryzov\w* (?:chleb\w*|rezanc\w*)|letne zavitky|bezlepk|zemiakove placky (?:bez)/],
  mlieko: [new RegExp(`${MILK}|pizza|cheeseburger|big mac|caesar|caprese|quiche|lasagn|carbonara|tzatziki|pesto|holandska omack|zemiakova kas|krupicova kas|${BAKED}|svieckov|na smotane|paprikas|na paprike|segedin|smotanov|syrov|kremov[ae] poliev|musaka|butter chicken|cordon bleu|francuzske zemiaky|gratinovan|nutell|kinder|snickers|\\bmars\\b|twix|bounty|kitkat|raffaello|ferrero|horalk|\\bmila\\b|\\bdeli\\b|studentska pecat|fidork|3 ?bit|kofila|lentilk|pralink|smoothie bowl|ryzov(?:y nakyp|a kas)|koprova|mac and cheese|naan|strapack|langos|bublank`),
    /rizot|ovsena kas|burger|whopper|kebab|gyros|bageta|sendvic|\bwrap|smoothie|dresing|matcha|muffin|chlieb|toast|parky|salam|sunk|natierk|omelet|prazenic|gnocchi|hubova omack|privarok|halusk|keks|susienk|oreo|musli|granol|karamel|margot|pastet|instant|cips|proteinov|kari|sulanc|pirohy|falafel|zemiakove placky|knedl|rezen/,
    /rastlinn|kokosov|mandlov|sojov|arasidov|ryzove mlieko|kakaove maslo|tahini/],
  vajcia: [new RegExp(`vajc|vajec|vajic|volske oko|omelet|prazenic|hemendex|majonez|tatarsk|vlassky salat|coleslaw|caesar|holandska omack|anglicke ranajk|shakshuk|carbonara|quiche|rezen|cordon bleu|vyprazan|mcchicken|filet o fish|fasirk|sekan|masove gul|krokety|tempura|tarhon|knedl|laskonk|makronk|kokosky|piskot|sunkaflek|obloz|^chlebicek|zemiakove placky|cuketove placky|${BAKED}|sladke rezanc`),
    /rezanc|cestovinov|zemiakovy salat|halusk|strapack|sulanc|pirohy|gnocchi|ramen|zmrzlin|sendvic|baget|\bwrap|toast|burger|kebab|puding|mcflurry|nuget|stripsy|rybie prst|lasagn|musaka|langos|dresing|zapekane cestoviny|raffaello|cestoviny|holubk|plnena paprika|cevapci/, /cestoviny \(|bez vajec|ryzov\w* rezanc/],
  ryby: [/losos|tuniak|\bryb|rybac|\bryba|treska|pstruh|kapor|makrel|sardin|zubac|zavinac|kaviar|filet o fish|sashimi|nigiri|sushi|halaszl|krabie tycink|poke bowl|\bancov/, /caesar|tom yum|bun bo|\bpho\b|paella|worcester|tatarsk|letne zavitky|jarne zavitky/],
  morske: [/krevet|\bkrab|kalamar|musl(?:e|i)\b|homar|paella|tom yum/, /sushi|nigiri|sashimi|tempura|poke bowl|\bwok|zavitky|gyoza|ramen/, /^musli|musli (?:tyc|s )|s musli/],
  orechy: [/orech|mandl|kesu|pistaci|lieskov|\bpekan|nutell|makronk|marcipan|ferrero|raffaello|kinder bueno|studentska pecat|laskonk|osie hniezdo|orechovnik|medovnik|vanilkove rozky|baklav/, /granol|musli|cokolad|pralink|\bmila\b|kavenk|\blina\b|3 ?bit|fidork|horalk|snickers|corny|cookie|brownie|muffin|pesto|zmrzlin|rastlinne mlieko|vianocne pecivo|rumove gul|linecke|chalva|turecky med|kung pao|(?:cokoladov|proteinov|musli)\w* tycink|corny|\btort[ay]|punc|cheesecake|lentilk|strud|keks/, /muskat|kokosov/],
  arasidy: [/arasid|horalk|snickers|studentska pecat|\bdeli\b/, /granol|musli|cokolad|(?:cokoladov|proteinov|musli)\w* tycink|corny|kung pao|\bwok|satay|letne zavitky|jarne zavitky|orech|lentilk|3 ?bit|cookie|zmrzlin|cips|keks|pralink|\bcina\b/],
  soja: [/tofu|\bsoj|tempeh|edamame|\bmiso\b|teriyaki|ramen|sushi|nigiri|sashimi|\bwok|\bcina\b|kung pao|margot|gyoza|poke bowl/, /vegansk|cokolad|rastlinne mlieko|proteinov|rezance s masom|nudle|zavitky|parky|salam|sunk|klobas|keks|susienk|(?:cokoladov|proteinov|musli)\w* tycink|corny|majonez|toast|baget|hamburger|bun bo|\bpho\b|zmrzlin|nutell|margarin|gainer|spekack|pastet|instant/],
  maso: [/kurac|\bkur[ai]\b|kuraci|morc|hovadz|bravc|\bmlet|sunk|slanin|jahnac|divin|kralik|zajac|kacic|kacac|srnc|telac|steak|biftek|salam|klobas|chorizo|prosciutt|parky|hot dog|kebab|gyros|spiz|cevapci|rezen|cordon bleu|gulas|svieckov|lasagn|bolognese|carbonara|vrabec|cierny peter|vyvar|vepro|sunkaflek|kfc|nuget|strips|fasirk|masov|s masom|sekan|spekack|jaternic|tlacenk|skvark|oskvark|kabanos|leberkas|utopenec|pastet|^pecen\b|rebr|krkovick|udene maso|holubk|plnena paprika|segedin|chilli con|bigos|\bpho\b|bun bo|burger|big mac|big tasty|whopper|mcchicken|panenk|kotlet|bocik|musaka|drzkov|frankfurt|kapustnic|gulasov|zurek|slepac|anglicke ranajk|hemendex|butter chicken|teriyaki|na paprike|na smotane|zivansk|\bmast\b|s mastou|paella|caesar|subway|paprikas|moravsk|losos|tuniak|\bryb|treska|pstruh|kapor|makrel|sardin|zubac|zavinac|kaviar|filet o fish|sashimi|nigiri|sushi|halaszl|krabie|krevet|kalamar|musle|poke bowl/, /pizza|halusk|poliev|kysel|privarok|zapiekank|baget|sendvic|\bwrap|burrito|fajitas|tapas|ramen|zavitky|gyoza|gumen|zapekane|francuzske|granadir|natierk|panini|poke|tom yum|boulion|rizot|quiche|pirohy|penne|kyslo|loks|strapack|chlebicek|cestovinov|natierk|instant|nudle/, /vegansk|vyprazan\w* (?:syr|karfiol|sampin|zelenin)|hubove? rizot|zeleninov|sojov|^kavenky|moravsky kolac|ryzov\w* chleb/],
  med: [/^med\b|s medom|medovnik|medovnic|medovin|turecky med/, /granol|musli/, /medvedi/],
  sezam: [/sezam|tahini|chalva|hummus/, /falafel|bagel|sushi|poke|hamburger|cheeseburger|big mac|knackebrot|zavitky|teriyaki|preclik|krekr|granol/],
  horcica: [/horcic/, /majonez|dresing|tatarsk|parky|klobas|utopenec|zemiakovy salat|svieckov|coleslaw|vlassky|treska v|sekan|pastet/],
  zeler: [/zeler|vyvar|svieckov/, /poliev|omack|instant|pastet|sekan|kapustnic|gulas|salam|bolognese|lasagn/],
  paradajky: [/paradaj|kecup|\bleco|bolognese|lasagn|caprese|salsa|shakshuk|\bpizza|bruschett|chilli con|arrabiata|ratatouille|plnena paprika|sopsk/, /gulas|burger|kebab|gyros|\bwrap|tortill|burrito|baget|sendvic|zapekane|omack|salat|musaka|halaszl/],
  bravcove: [/bravc|sunk|slanin|klobas|spekack|jaternic|tlacenk|skvark|oskvark|leberkas|utopenec|vepro|panenk|bocik|krkovick|prosciutt|chorizo|segedin|\bmast\b|s mastou|hemendex|zivansk|carbonara|moravsky vrabec|sunkaflek/, /pastet|salam|parky|hot dog|gulas|rezen|kapustnic|cevapci|fasirk|\bmlet|pizza|sekan|holubk|kabanos|bigos|gumen|spiz|poliev|halusk/, /kurac|morc|hovadz|vegansk/]
};

/** Obsahuje jedlo túto zložku? 'yes' bežne áno, 'maybe' podľa receptu, null nie. */
export function contains(food: string, part: string): 'yes' | 'maybe' | null {
  const name = norm(food), rule = RULES[part];
  if (!rule) return null;
  const [has, may, not] = rule, clear = !!not && not.test(name);
  return has.test(name) && !clear ? 'yes' : may && may.test(name) && !clear ? 'maybe' : null;
}
