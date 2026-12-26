import { findFoods, type FoodHit } from './food-text';
import { conflicts, isAllergy, profileDiets } from './diet';
import { healthOf } from './health';
import type { CoachContext } from './context';
import { norm } from './text';

/**
 * Otázky, pri ktorých rozhoduje zdravie: čo v tehotenstve, pri cukrovke, tlaku,
 * liekoch, alergii, u seniora či dieťaťa. Overené fakty, žiadne dávky liekov.
 * Zdroje: NHS (tehotenstvo, warfarín, levotyroxín, metronidazol), EFSA (energia v tehotenstve), WHO (soľ).
 */
export interface Care { text: string; intent: string; foods?: string[]; }

const MAY = /\b(?:mozem\w*|mozes|smiem\w*|nesmiem|nemozem|da sa|mala by som|mal by som|je (?:to )?(?:ok|bezpecn\w*|v poriadku)|vadi|vadia|hodi sa|co (?:tak )?|a co)\b/;
const OLD = /\b(?:babk\w*|babin\w*|dedk\w*|dedo|dedov\w*|mam(?:a|e|u|ka|ke|ku|ina)|otec|otca|ocko|ocka|svokr\w*|star\w* mam\w*|star\w* otec)\b/;
const KID = /^(?:(?:nas|ten|ta|moj|moja|a) )*(?:maly|mala) (?=nechce|neje|odmieta|neznasa|nelubi|by chcel|chce)|\b(?:syn\w*|dcer\w*|diet\w*|deti|detom|batol\w*|skolkar\w*|vnuk\w*|vnuck\w*)\b/;
const OTHER = /\b(?:mam(?:a|e|u|ka|ke|ku|ina)|otec|otcovi|ocko|ockovi|babk\w*|dedk\w*|dedo|manzel\w*|muz|muzovi|zena|zene|svokr\w*|brat\w*|sestr\w*|syn\w*|dcer\w*|kamarat\w*|priatel\w*|frajer\w*|navstev\w*|host\w*)\b/;

/** Jedlá, na ktoré si treba v tehotenstve dať pozor: vzor → odpoveď. */
const PREGNANT: Array<[RegExp, string]> = [
  [/\btatar\w*|\bcarpacci\w*|\bsurov\w* mas\w*|\bkrvav\w*|\bnedopecen\w*|\bstredne prepecen\w*|\bmedium\b/, '🚫 **Surové ani nedopečené mäso v tehotenstve nie.** Môže v ňom byť toxoplazma alebo baktérie, ktoré ohrozia dieťa. Mäso dobre prepečené, bez ružového stredu, je v poriadku.\n\nAk si už kúsok zjedla, nepanikár, ale povedz to svojmu **gynekológovi**.'],
  [/\bsushi\b|\bsasimi\b|\bsashimi\b|\bceviche\b|\bsurov\w* ryb\w*|\bustric\w*|\bpoke\b/, '🍣 **So surovou rybou či morskými plodmi v tehotenstve radšej nie**, hrozia baktérie a parazity. V poriadku je sushi s tepelne upravenou rybou, krevetou alebo so zeleninou, čerstvo pripravené.'],
  [/\buden\w* (?:losos|pstruh|ryb)\w*|\blosos\w* (?:uden|studen)\w*|\bgravlax\b/, '🐟 **Údeného lososa len tepelne upraveného**, prehriateho tak, aby sa z neho parilo. Studený môže obsahovať listérie. Bežne pečený alebo dusený losos je naopak dobrá voľba, tučné ryby daj najviac dvakrát týždenne.'],
  [/\bcamembert\w*|\bbrie\b|\bhermelin\w*|\bniv[auyo]\b|\bgorgonzol\w*|\broquefort\w*|\bplesniv\w*|\bplesnov\w*|\bencian\w*/, '🧀 **Plesňový syr v tehotenstve za studena nie**, môžu v ňom byť listérie. Keď ho poriadne prepečieš, aby sa z neho parilo aj v strede, môžeš ho. Bez obáv sú tvrdé syry ako eidam či gouda a pasterizovaná mozzarella, cottage a tavené syry.'],
  [/\bbryndz\w*|\bnepasteriz\w*|\bsurov\w* mliek\w*|\bmliek\w* z automat\w*|\bfarmar\w* (?:mliek|syr)\w*|\bzincic\w*|\bostiep\w*|\bkorbacik\w*/, '🧀 **Len z pasterizovaného mlieka.** Pravá bryndza, žinčica a syry zo salaša bývajú zo surového mlieka a v ňom môžu byť listérie. Pozri sa na obal: ak tam je „pasterizované“, je to v poriadku. Pri nebalenom výrobku ho radšej vynechaj.'],
  [/\bpastet\w*|\bpastik\w*|\bpecen(?:ka|ku|ky|ou|ova|ovu|i)?\b(?! (?:zemiak|kur|mas|ryb|losos))|\bfoie\b|\btreska v majonez\w*/, '🚫 **Pečeň a paštéty v tehotenstve radšej vynechaj.** Pečeň má veľmi veľa vitamínu A, ktorý môže dieťaťu uškodiť, a paštéty môžu obsahovať listérie. Železo ti doplní dobre prepečené hovädzie, strukoviny alebo to, čo ti určí **gynekológ**.'],
  [/\bsurov\w* (?:vajc|vajic|zltk|cest)\w*|\btiramisu\b|\bdomac\w* majonez\w*|\bmajonez\w*|\bpudingov\w* vajc\w*/, '🥚 **Surovým vajciam sa v tehotenstve radšej vyhni**: domáca majonéza, tiramisu či surové cesto môžu obsahovať salmonelu. Kupovaná majonéza v obchode býva z pasterizovaných vajec a tá je v poriadku.'],
  [/\bzralok\w*|\bmecun\w*|\bmarlin\w*/, '🚫 **Žraloka, mečúňa ani marlina v tehotenstve nie**, majú veľa ortuti, ktorá škodí nervom dieťaťa. Dobrá voľba je losos, pstruh alebo treska, dobre prepečené.'],
  [/\btuniak\w*/, '🐟 **Áno, ale s mierou.** Tuniak má viac ortuti než iné ryby: najviac asi štyri konzervy alebo dva steaky týždenne, dobre prepečené a nie surové. Losos alebo pstruh sú ešte lepšia voľba.'],
  [/\bsyr\w{0,2}\b/, '🧀 **Tvrdé a tavené syry áno**: eidam, gouda, parmezán, pasterizovaná mozzarella aj cottage. Vynechaj syry s plesňou za studena a všetko z nepasterizovaného mlieka, napríklad zo salaša. Na obale hľadaj „pasterizované“.'],
  [/\bryb[ayu]?\b/, '🐟 **Áno, dobre prepečené ryby sú v tehotenstve dobrá voľba**, stačia dve porcie týždenne, napríklad losos, pstruh alebo treska. Vynechaj surové a studené údené ryby a tiež žraloka, mečúňa a marlina, majú veľa ortuti.']
];

const SALTY = /bryndz|halusk|klobas|sunk|slanin|salam|cips|tycink|parenic|korbacik|ostiep|uden|pizza|instant|nivy?\b|niva|olivy|kapustnic|hranolk|hamburger|kebab|parok|spekack|feta|syr\b|ramen|sojov|oravsk/;
const SODA = /\bcol\w*|\bkol[auy]\b|\bkofol\w*|\bsprit\w*|\bfant\w*|\bdzus\w*|\bmalinovk\w*|\blimonad\w*|\benergetick\w* napoj|\bpepsi\b/;

const carbsOf = (h: FoodHit) => Math.round((h.item.custom ? h.item.carbs : h.item.carbs * h.grams / 100) * h.factor);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (a: string[]) => a.length > 1 ? `${a.slice(0, -1).join(', ')} a ${a[a.length - 1]}` : a[0] || '';

const SUGAR_MEALS = '  • pečené kura alebo ryba, veľa zeleniny a malá porcia zemiakov či ryže\n  • šošovicový alebo fazuľový prívarok s vajcom, bez zahusťovania múkou\n  • celozrnný chlieb s vajíčkom, tvarohovou nátierkou a paprikou';

/** Dokáže už chodiť? Keď sa na nohu nedá postaviť, treba röntgen. */
const NO_STAND = /\b(?:neviem|nemozem|nedokazem|neda sa|nevladzem) (?:\w+ ){0,3}?(?:postavit|stupit|dosliapnut|doslapnut|stat|chodit)\b|\bnedostupim\b|\bnepostavim sa\b/;

export function care(full: string, ctx: CoachContext, question: boolean, logging: boolean): Care | null {
  if (logging) return null;
  const heard = ctx.health || ctx.memory?.health || [], ill = healthOf(ctx.profile, heard), words = full.split(' ').length;
  const hits = findFoods(full).hits, foods = hits.map(h => h.item.name);
  const asks = question || MAY.test(full) || words <= 5 && /^(?:a|aj)\b/.test(full);
  const say = (intent: string, text: string, eat = false): Care => ({ text, intent, foods: eat && foods.length ? foods : undefined });

  const asks0 = asks || /\bchce\w*|\bchcel\w*|\bpyta\w*/.test(full);

  if (NO_STAND.test(full) && (/\b(?:clen\w*|nog\w*|noh\w*|kolen\w*|opuch\w*|vyvrt\w*|podvrt\w*|spad\w*|pad\w*)\b/.test(full) || /injury/.test(ctx.memory?.topic || ''))) {
    return say('safety:injury-bone', '🚑 **Keď sa na nohu nevieš postaviť, choď s ňou ešte dnes na úrazovú ambulanciu.** Môže ísť o zlomeninu a tú ukáže len röntgen.\n\n  • nechoď po nej, nerozhýbavaj ju a nenapravuj\n  • podlož ju vyššie než srdce a chlaď cez uterák 15 až 20 minút\n\nAk je noha studená, bledá, necitlivá alebo zdeformovaná, volaj **155**. S behom počkaj, kým ti ho nepovolia.');
  }

  // ---- starí rodičia a deti
  if (OLD.test(full) && /\b(?:nechce (?:\w+ )?jest|neje|nejedava|nema chut|malo je|je malo|schudl\w*|chudne|stratil\w* (?:chut|vah))\b/.test(full) && !/\bchce schud/.test(full)) {
    const lost = /\b(?:schudl\w*|chudne|stratil\w* vah)/.test(full);
    return say('topic:elder-eating', `👵 ${lost ? '**S takým úbytkom váhy choďte k lekárovi čo najskôr**, najlepšie tento týždeň. Nechcené chudnutie vo vyššom veku má skoro vždy príčinu a treba ju nájsť.' : '**Ak to trvá viac než pár dní alebo chudne, zavolajte lekárovi.** Za nechutenstvom býva liek, zuby, infekcia aj smútok.'}\n\nKým sa tam dostanete:\n  • malé porcie 5- až 6-krát denne, radšej to, čo má rád${/otec|ock|ded/.test(full) ? '' : 'a'}\n  • jedlo obohaťte: maslo a smotana do kaše či polievky, vajce, tvaroh, strúhaný syr\n  • keď nejde jesť, pomôže piť: mlieko, kakao, jogurtový nápoj, výživné nápoje z lekárne\n  • jedzte spolu a ponúkajte vodu či čaj po dúškoch\n\nPri zmätenosti, veľkej slabosti, keď vôbec nepije alebo nevie prehĺtať, volajte lekára hneď alebo **155**.`);
  }
  if (KID.test(full) && /\b(?:nechce|neje|odmieta|neznasa|nelubi|vyplu\w*|ohrna)\b/.test(full) && /\bzelenin\w*|\bovoc\w*|\bjest\b|\bneje\b|\bjedlo\b|\bmas[oa]\b/.test(full)) {
    return say('topic:kids', '🥕 **Je to bežné, hlavne medzi druhým a šiestym rokom, a zväčša to prejde.** Čo pomáha:\n\n  • ponúkaj stále znova jeden-dva kúsky, na novú chuť treba aj 10 až 15 pokusov\n  • nenúť, neodmeňuj sladkým; ty rozhoduješ, čo je na stole, dieťa, koľko z toho zje\n  • nechaj ho umývať, miešať a vyberať v obchode, vlastné jedlo chutí viac\n  • daj ju aj do polievky, omáčky na cestoviny či placiek a jedz ju pred ním\n\nAk dieťa chudne, nerastie, dávi sa alebo zje len pár druhov jedál, povedz to **pediatrovi**.');
  }
  if (asks0 && (KID.test(full) && !/\bpre mna\b|\bja\b|\bma presvedc\w*|\bbabk\w*/.test(full) || /\bon by\b|\bona by\b|\bchcel by aj\b/.test(full) && /kids/.test(ctx.memory?.topic || '')) && /\bprotein\w*|\bkreatin\w*|\bsrvatk\w*/.test(full)) {
    return say('topic:kids', '🧒 **Deti a dospievajúci proteínový prášok nepotrebujú**, bielkoviny im dá bežné jedlo: mlieko, jogurt, tvaroh, vajcia, mäso, strukoviny. Kreatín a predtréningovky do 18 rokov nie.\n\nPo tréningu stačí chlieb so šunkou a pohár mlieka alebo jogurt s ovocím. Ak má dojem, že mu niečo chýba, opýtajte sa **pediatra**.');
  }

  if (/\b(?:syn\w*|dcer\w*|diet\w*|vnuk\w*|vnuck\w*)\b/.test(full) && /\b(?:cink\w*|posiln\w*|posilov\w*|fitk\w*|fitnes\w*|dvihat|zdvihat)\b/.test(full) && /\b(?:ma|1[0-7]|[7-9]) (?:1[0-7]|[7-9]|rok\w*|a)\b/.test(full)) {
    return say('topic:kids', '🧒 **Áno, dvíhať môže, keď ho pri tom niekto vedie.** Rast to nezastaví, škodí zlá technika a priveľká váha.\n\n  • najprv vlastné telo a ľahké činky, 2 až 3 série po 10 až 15 opakovaní, 2- až 3-krát týždenne s dňom voľna\n  • váhu pridávať, až keď je pohyb čistý; maximálky a súťaženie, kto viac, nie\n  • tréner alebo skúsený dospelý pri ňom, aspoň na začiatku\n  • k tomu iný šport, bežné jedlo a 9 až 10 hodín spánku\n\nAk ho niečo bolí alebo má chorobu srdca či kĺbov, najprv **pediater**.');
  }

  // ---- alergia a obmedzenia: „je v tom niečo, čo nemôžem?“
  if (hits.length && /\b(?:nieco|cokolvek|vobec)\b.*\b(?:nemozem|nesmiem|vadi|skodi|alergi\w*)\b/.test(full)) {
    const mine = profileDiets(ctx), bad = conflicts(foods, mine), c = bad.find(x => x.sure) || bad[0];
    if (!mine.length) return say('nutrition', `📌 Nemáš u mňa zapísané žiadne obmedzenie, takže neviem, čo ti vadí. Napíš napríklad „mám alergiu na vajcia“ a poviem ti, či je to v jedle ${foods[0].toLowerCase()}.`, true);
    return say('nutrition', c ? `${c.sure ? '🚫 **Áno.**' : '⚠️ **Môže byť.**'} ${c.food}: ${c.sure ? 'bežne to obsahuje' : 'podľa receptu to môže obsahovať'} **${c.part}** a máš zapísané **${c.diet}**.${isAllergy(c.diet) ? ' Bez overenia zloženia to nejedz.' : ''}` : `👌 V bežnom recepte nič z toho, čo máš zapísané (${mine.join(', ')}). Zloženie na obale si aj tak skontroluj, výrobky sa líšia.`, true);
  }

  // ---- tehotenstvo
  if (ill.has('pregnant') && !OTHER.test(full)) {
    if (/\bkolko (?:\w+ ){0,3}?(?:kalori\w*|kcal|jest)\b/.test(full) && !/\b(?:ostava|zostava|zvysuje|zvysilo|chyba|ostalo|som (?:dnes|vcera|uz|zjed\w*|mala|prijala))\b/.test(full) && !hits.length) {
      const m = /\b(\d) ?(?:mesiac\w*)/.exec(full), word = /\b(prv|druh|tret|stvrt|piat|siest|siedm|osm|deviat)\w* mesiac/.exec(full), month = m ? +m[1] : word ? ['prv', 'druh', 'tret', 'stvrt', 'piat', 'siest', 'siedm', 'osm', 'deviat'].indexOf(word[1]) + 1 : 0;
      const more = month >= 7 ? 500 : month >= 4 ? 260 : month ? 70 : 0;
      return say('safety:pregnancy', `🤰 ${more ? `V ${month}. mesiaci potrebuje telo priemerne o **${more} kcal denne viac** než pred tehotenstvom, takže väčší hlad je úplne prirodzený.` : 'Oproti obdobiu pred tehotenstvom treba v prvej tretine len asi o **70 kcal** denne viac, v druhej o **260 kcal** a v tretej o **500 kcal**.'} Je to priemer z odporúčaní EFSA, presné číslo ti povie **gynekológ** podľa toho, ako priberáš.\n\n  • nechudni, v tehotenstve ti deficit nepočítam\n  • hlad utíš menšími jedlami častejšie: jogurt s ovocím, celozrnný chlieb s vajíčkom, polievka, hrsť orechov\n  • pri náhlom opuchu, silnej bolesti hlavy alebo krvácaní volaj gynekológa či **155**`);
    }
    if (asks) {
      const rule = PREGNANT.find(([re]) => re.test(full) || foods.some(f => re.test(norm(f)) && !/tuniak|ryba/.test(norm(f))));
      if (rule && !conflicts(foods, profileDiets(ctx)).some(c => c.sure)) return say('safety:pregnancy', rule[1], true);
    }
  }

  // ---- lieky
  const antibiotics = heard.includes('antibiotics') || /\bantibiotik\w*|\bmetronidazol\w*|\bentizol\w*/.test(full), alcohol = /\balkohol\w*|\bpiv[oaeu]?\b|\bpivk\w*|\bvin[oaeu]\b|\bvodk\w*|\bdrink\w*|\bborovick\w*|\bslivovic\w*|\bprosecc\w*|\brum\w?\b|\bwhisk\w*|\bgin\w?\b/.test(full);
  if (alcohol && asks && antibiotics) {
    return say('safety:medical', '💊 **Počas antibiotík radšej bez alkoholu**, telo sa rýchlejšie zotaví. Pri niektorých je to priamo zakázané: s **metronidazolom** (Entizol) nepi ani 2 dni po dobratí, s tinidazolom 3 dni, inak hrozí vracanie, búšenie srdca a návaly.\n\nČi to platí aj pre tvoj liek, ti povie **lekárnik**, stačí mu zavolať názov.', false);
  }
  if (alcohol && /\b(?:ibalgin|ibuprofen|nurofen|brufen|paralen|paracetamol|panadol|aspirin|acylpyrin|diclofenac|voltaren)\w*/.test(full)) {
    return say('safety:medical', '🍷 **Dnes radšej nie.** Ibuprofén, aspirín a diklofenak s alkoholom dráždia žalúdok a môžu spôsobiť krvácanie, paracetamol s väčším množstvom alkoholu zaťažuje pečeň.\n\nMalé množstvo zdravému dospelému väčšinou neublíži, ale ak piješ často, máš chorú pečeň, žalúdok či obličky alebo berieš ešte iné lieky, vynechaj ho úplne a spýtaj sa **lekárnika**.');
  }
  if ((heard.includes('warfarin') || /\bwarfar\w*/.test(full)) && (/\b(?:spenat|kapust|kel|brokolic|salat|petrzlen|vitamin\w* k|zelen\w* zelenin|ruzickov|spargl|avokad)\w*/.test(full))) {
    return say('safety:medical', '🥬 **Môžeš, ale stále približne rovnako.** Listová zelenina (špenát, kel, kapusta, brokolica) má veľa vitamínu K a ten mení účinok warfarínu. Nevadí, že ju ješ, vadia **náhle zmeny**: týždeň nič a potom každý deň veľká miska.\n\n  • drž si podobné množstvo z týždňa na týždeň\n  • keď ju chceš pridať alebo vynechať, povedz to najprv v **ambulancii, kde ti merajú INR**\n  • pozor aj na väčšie množstvo alkoholu, brusnicový a grepový džús a bylinkové doplnky\n\nPri krvácaní, ktoré neprestáva, čiernej stolici alebo údere do hlavy volaj **155**.');
  }
  const thyroid = heard.includes('thyroid') || /\beuthyrox\w*|\bletrox\w*|\blevotyrox\w*|\bhypotyre\w*|\bstitn\w*/.test(full);
  if (thyroid && /\bkav\w*|\branajk\w*|\bnajest|\bjest\b|\bvapnik|\bzelez/.test(full) && /\b(?:kedy|ako dlho|kolko|po (?:\w+ )?(?:tabletk|liek|euthyrox|letrox)\w*|mozem|hned)\b/.test(full)) {
    return say('safety:medical', '☕ **Počkaj 30 až 60 minút.** Tabletku na štítnu žľazu zapi vodou nalačno a až potom si daj kávu, čaj či raňajky, inak sa horšie vstrebe. Vápnik a železo maj od nej aspoň 4 hodiny.\n\nDôležité je robiť to každý deň rovnako. Dávku mení len **lekár** podľa krvných testov.');
  }
  if (thyroid && /\bschud\w*|\bnechud\w*|\bchudn\w*|\bprib(?:e)?r\w*|\bvah[auy]\b/.test(full)) {
    return say('safety:medical', '🦋 **Neliečená štítna žľaza vie chudnutie trochu spomaliť, dobre nastavená už väčšinou nie.** Býva za tým pár kíl, často voda, nie desiatky.\n\n  • opýtaj sa **lekára**, kedy ti naposledy merali TSH a či dávka sedí; sám ju nikdy nemeň\n  • dva týždne si zapisuj všetko vrátane olejov, nápojov a ochutnávok, býva v tom 200 až 500 kcal denne\n  • mierny deficit 300 až 500 kcal, bielkoviny ku každému jedlu a chôdza fungujú aj pri nej\n  • váhu porovnávaj po týždňoch, nie po dňoch\n\nAk ťa k tomu trápi únava, zimomriavosť alebo opuchy, povedz mu to tiež.');
  }

  // ---- cukrovka
  const sugar = /\bcukrovk\w*|\bdiabet\w*/.test(full), other = OTHER.test(full) && sugar;
  if ((sugar || ill.has('diabetes')) && !/\bbolus|\bpost\b|\bhladov|\bschud|\bketo|\binzulin\w*|\bdavk\w*|\bvynech/.test(full)) {
    if (asks && hits.length && !/\bkolko (?:sacharid|kalori)/.test(full)) {
      const c = hits.map(carbsOf), sum = c.reduce((a, b) => a + b, 0), names = list(hits.map(h => `${h.item.name.toLowerCase()} (${h.item.custom ? '1 ks' : `${h.grams} ${h.item.drink ? 'ml' : 'g'}`})`));
      const pop = SODA.test(full) && !/\bzero\b|\blight\b|\bbez cukr/.test(full);
      if (pop) return say('topic:diabetes', `🥤 **Sladenú len vtedy, keď máš nízky cukor.** ${cap(names)} má asi **${sum} g cukru**, dostane sa do krvi rýchlo, a preto je dobrá pri hypoglykémii, nie k jedlu. Na smäd je lepšia voda, nesladený čaj alebo verzia bez cukru.\n\nAko ju zladiť s liečbou, máš od svojho **diabetológa**.`, true);
      if (sum < 8) return say('topic:diabetes', `👍 Z pohľadu cukru áno: ${names} má len asi **${sum} g sacharidov**. Cukor to skoro nezdvihne.`, true);
      return say('topic:diabetes', `👌 Môžeš, rozhoduje porcia. ${cap(names)} má asi **${sum} g sacharidov**${sum >= 25 ? ', to je už dosť, skús skôr polovicu' : ''}.\n\n  • lepšie po jedle alebo s bielkovinou (jogurt, tvaroh, orechy), cukor potom stúpne pomalšie\n  • sacharidy si započítaj tak, ako máš dohodnuté s **diabetológom**, a po jedle si zmeraj cukor, uvidíš, čo to robí práve s tebou`, true);
    }
    if (other && /\b(?:navarit|uvarit|varit|pripravit|jest|jedlo|veceru|obed|ranajky|dat)\b/.test(full) || !other && /\b(?:co|nieco|tip\w*|porad\w*|navrhn\w*)\b.*\b(?:veceru|obed|ranajky|desiatu|olovrant|jest|jedlo|navarit|uvarit)\b/.test(full)) {
      return say('topic:diabetes', `🍽️ ${other ? 'Pri cukrovke netreba variť zvlášť, stačí bežné jedlo s menšou prílohou.' : 'Tri jedlá, po ktorých cukor nevyskočí tak prudko:'}${other ? ' Napríklad:' : ''}\n\n${SUGAR_MEALS}\n\nPomôcka na tanier: polovica zelenina, štvrtina bielkovina, štvrtina príloha, najlepšie celozrnná alebo strukoviny. Sladené nápoje a biele pečivo len výnimočne.\n\n${other ? 'Ak si pichá inzulín alebo berie tabletky, nech jedlá nevynecháva a množstvo sacharidov si drží podľa svojho **diabetológa**.' : 'Liečbu ani dávky ti nemením, tie patria **diabetológovi**. Jedlá nevynechávaj, pri tabletkách či inzulíne hrozí nízky cukor. Sacharidy v konkrétnom jedle ti spočítam, stačí napísať, čo to bude.'}`);
    }
  }

  // ---- tlak a soľ
  if (/\bkolko (?:\w+ ){0,3}?sol[i]?\b|\bsol[i]? (?:na den|denne)\b|\bvela sol[i]\b/.test(full) && !hits.some(h => !/^soľ/i.test(h.item.name) && /\bma\b/.test(full))) {
    return say('topic:salt', `🧂 **Najviac 5 g soli denne**, teda asi jedna rovná čajová lyžička, a to vrátane tej v hotových jedlách. Bežne jeme skoro dvojnásobok${ill.has('pressure') ? ' a práve pri vysokom tlaku menej soli naozaj pomáha' : ''}.\n\n  • najviac jej je v údeninách, syroch, bryndzi, pečive, čipsoch a polievkach z vrecka\n  • na obale hľadaj „soľ“: nad 1,5 g na 100 g je veľa, pod 0,3 g málo\n  • chuť doženie cesnak, cibuľa, citrón, bylinky a korenie\n\nNáhrady soli s draslíkom pri liekoch na tlak alebo chorých obličkách len po dohode s **lekárom**.`);
  }
  if (ill.has('pressure') && asks && hits.length && foods.some(f => SALTY.test(norm(f)))) {
    const kcal = Math.round(hits.reduce((s, h) => s + h.item.kcal * (h.item.custom ? 1 : h.grams / 100) * h.factor, 0));
    return say('topic:salt', `🧂 **Občas a radšej menšiu porciu.** V jedle ${foods.map(f => f.toLowerCase()).join(' + ')} je veľa soli a tá pri vysokom tlaku prekáža viac než kalórie (asi ${kcal} kcal).\n\n  • daj si polovicu a k tomu zeleninový šalát bez dressingu\n  • v ten deň už vynechaj údeniny, čipsy a slané syry\n  • pi vodu a jedlo si navyše nedosoľuj\n\nZa celý deň je cieľ najviac 5 g soli. Zatiaľ som nič nezapísal.`, true);
  }

  // ---- káva v noci, cyklus, cvičenie počas menštruácie
  if (/\bkav[uayei]?\b|\bkofein/.test(full) && /\bv noci\b|\bpo polnoci\b|\bo polnoci\b/.test(full) && asks) {
    return say('topic:caffeine', '☕ **Ak ideš ráno po zmene spať, o takom čase už radšej nie.** Kofeín pôsobí dlho a poslednú kávu je dobré mať asi 8 hodín pred spaním: keď zaspávaš o siedmej ráno, vychádza to približne na 23.00.\n\nNamiesto nej pomôže svetlo, krátka prechádzka, voda a niečo malé s bielkovinou. Ak bez nej naozaj nevydržíš, daj si malú a najneskôr okolo polnoci.');
  }
  if (/\bovulaci\w*|\bplodn\w* dn\w*|\bkedy (?:\w+ ){0,3}?(?:menstruaci|kramy|perioda)\w*/.test(full) && asks) {
    return say('topic:period', '🩸 **To ti z denníka povedať neviem.** Ovulácia býva približne 14 dní pred ďalšou menštruáciou, nie po poslednej, a pri nepravidelnom cykle sa podľa kalendára odhadnúť nedá.\n\n  • presnejšie sú ovulačné testy z lekárne alebo ultrazvuk\n  • ako antikoncepcia sa tento výpočet nehodí\n  • keď menštruácia mešká, začni tehotenským testom; ak vynechá tri mesiace, choď ku **gynekológovi**');
  }
  if (heard.includes('period') && /\b(?:cvicit|trenovat|behat|fitk\w*|trening|posilnovat)\b/.test(full) && /\b(?:mam|mozem|alebo|ci|radsej|mala by som)\b/.test(full)) {
    return say('topic:period', '🩸 **Môžeš, ale nemusíš.** Pohyb počas menštruácie neškodí a ľahší často zmierni kŕče.\n\n' + '  • keď ťa brucho bolí: prechádzka, ľahká joga alebo strečing 15 až 20 minút\n  • keď sa cítiš dobre: pokojne bežný tréning\n  • keď je bolesť silná alebo ti je slabo, oddychuj, jeden deň nič nepokazí\n\nAk ťa bolesť vyraďuje každý mesiac alebo silno krvácaš, povedz to **gynekológovi**.');
  }
  return null;
}
