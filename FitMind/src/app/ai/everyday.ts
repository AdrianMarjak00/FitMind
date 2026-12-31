import { CoachContext, bmi, num, targetCalories, thinGoal, careful } from './context';
import { compareWeeks } from './history';
import { round } from './text';

/**
 * Obyčajné vety z prvých dní s appkou, na ktorých sa tréner pri skúške
 * s vymyslenými ľuďmi zasekol: „bolo to veľa?“, „prečo som schudla len pol
 * kila?“, „nudí ma to zapisovať“. Vstup je text po norm().
 */
export interface Plain { text: string; intent: string; }
const say = (intent: string, text: string): Plain => ({ intent, text });
const list = (...rows: string[]) => rows.map(r => `  • ${r}`).join('\n');

const MUCH = /^(?:(?:a|no|ale|hm+|nebolo|bolo|je|to|toto|toho|uz) )*(?:bolo|je|nebolo|nie je) (?:to |toho )?(?:(?:moc|prilis|dost) )?(?:vela|privela|moc|malo|prilis|prilis vela)(?: na (?:mna|dnes|jeden den|jedno jedlo|obed|veceru|ranajky))?$/;
const HOW_MUCH = /^(?:(?:a|no|tak) )*(?:(?:to je|to bolo|to ma|toto je) (?:spolu )?kolko|kolko (?:to )?(?:je|bolo|malo|ma) (?:to )?(?:spolu|dokopy))(?: (?:kcal|kalorii|spolu|dokopy))?$/;
/** „nie polovicu, celú“ po zápise polovičnej porcie. */
export const WHOLE = /^(?:(?:nie|no|ale|oprav|vlastne) )+(?:len )?(?:polovic\w*|pol(?: porcie)?|polk[auy])(?: porcie)? (?:ale )?(?:cel[uyaeo]|vsetko)(?: porci\w*)?$/;

/** Posledný zápis jedla: koľko mal a akú časť dňa to zabralo. */
function lastMeal(ctx: CoachContext, judge: boolean): Plain | null {
  const foods = (ctx.lastBatch || []).filter(e => e.type === 'food');
  if (!foods.length) return null;
  const kcal = Math.round(foods.reduce((s, e) => s + num(e.data.calories), 0)), protein = Math.round(foods.reduce((s, e) => s + num(e.data.protein), 0));
  const target = targetCalories(ctx), share = target ? Math.round(kcal / target * 100) : 0;
  const head = `🍽️ Posledný zápis mal spolu **${kcal} kcal** a ${protein} g bielkovín${share ? `, to je ${share} % tvojho denného cieľa` : ''}.`;
  if (!judge || !share) return say('last-meal', head);
  const view = careful(ctx) || thinGoal(ctx) ? 'Jedno jedlo nič nepokazí a netreba ho ničím vyrovnávať. Jedz ďalej normálne.'
    : share > 50 ? 'Na jedno jedlo je to viac, ale nič sa nedeje. Ďalšie jedlo sprav ľahšie, so zeleninou a bielkovinou, a hlad nedrž.'
      : share >= 25 ? 'Na hlavné jedlo je to bežné množstvo.' : 'Na hlavné jedlo je to skôr menej, na desiatu akurát.';
  return say('last-meal', `${head}\n\n${view}\n\nV zápise som nič nemenil. Ak bola porcia iná, napíš napríklad „bola to veľká porcia“.`);
}

export function everyday(t: string, ctx: CoachContext, question: boolean): Plain | null {
  if (question || /^to je kolko$/.test(t)) {
    const meal = MUCH.test(t) ? lastMeal(ctx, true) : HOW_MUCH.test(t) ? lastMeal(ctx, false) : null;
    if (meal) return meal;
  }

  // --- celý týždeň proti minulému; keď pomenuje jednu vec (kalórie, spánok), odpovie history.ts
  if (/\btyzd\w*/.test(t) && /\b(?:porovna\w*|lepsi\w*|horsi\w*|rozdiel\w*|oproti)\b/.test(t) && /\b(?:minul\w*|predosl\w*|predchadzajuc\w*|predtym)\b/.test(t) && !/\b(?:kcal|kalor\w*|bielkov\w*|sachar\w*|tuk\w*|spa\w*|vah\w*|vaz\w*|nalad\w*|stres\w*|cvic\w*|trening\w*|pohyb\w*|krok\w*|beh\w*|jedol|jedla|jedlo)\b/.test(t)) return say('weekly', compareWeeks(ctx));

  // --- váha: pomaly, alebo cez noc hore
  const lose = !careful(ctx) && !thinGoal(ctx);
  if (lose && /\b(?:preco|len|iba)\b/.test(t) && /\bschud(?:ol|la)\w*\b/.test(t) && /\b(?:len|iba)\b(?: \w+){0,2} (?:pol|kil\w*|kg|\d+\w*|trochu|malo)\b/.test(t)) {
    return say('topic:slow-loss', `⚖️ **Pol kila až kilo za týždeň je dobré tempo**, nie málo. Pri ňom ide dole hlavne tuk a svaly ostanú.\n\n${list(
      'prvé dni váha skáče podľa vody, soli a toho, čo máš v bruchu, preto o jednom vážení nerozhoduj',
      'váž sa ráno, po toalete, a porovnávaj týždeň s týždňom',
      'ak sa priemer nepohne dva až tri týždne, prejdeme si porcie, oleje a nápoje')}\n\nMenej jesť kvôli jednému číslu netreba.`);
  }
  if (/\b(?:vazim|mam|pribral\w*|pribrala|vaha)\b/.test(t) && /\b(?:viac ako|viac nez|cez noc|od vcera|oproti vcera\w*|stupla|zo dna na den)\b/.test(t) && /\bvcera\w*|\bcez noc\b|\brano\b|\bzo dna na den\b/.test(t) && !/\bkcal|\bkalor|\bkrok|\bbielkov/.test(t)) {
    return say('topic:water_weight', `⚖️ **Nerobíš nič zle.** Zo dňa na deň váha bežne kolíše o kilo aj dve a tuk to nie je.\n\n${list(
      'slané alebo neskoré jedlo a viac príloh zadržia vodu',
      'rovnako aj ťažší tréning, málo spánku alebo dni pred menštruáciou',
      'na kilo tuku by bolo treba zjesť približne 7700 kcal navyše')}\n\nPorovnávaj radšej priemer týždňa. Ak by váha rástla rýchlo niekoľko dní po sebe a opúchali ti nohy alebo sa ti ťažko dýchalo, zavolaj **lekárovi**.`);
  }
  if (/\b(?:preco|nechces|nemozes|nedas)\b/.test(t) && /\b(?:mene?j|nizs\w*) (?:kcal|kalor\w*|prijem)/.test(t) && /\b(?:dat|das|nedas|nastavit|dovolit|nechces|nemozes)\b/.test(t)) {
    const thin = !lose;
    return say('topic:why-floor', `💚 Lebo menej by ti skôr uškodilo. Príliš málo jedla berie telu svaly, energiu aj hormóny a hlad sa potom vráti silnejší.\n\n` +
      (thin ? 'Pri tvojich údajoch ti **deficit nepočítam vôbec**. Ak ti prekáža, že máš jesť viac, alebo z jedla máš strach, porozprávaj sa s niekým, kto tomu rozumie: **Chuť žiť 0800 221 080** (pracovné dni, zadarmo a anonymne) alebo tvoj lekár.'
        : `Rozumný deficit je 300 až 500 kcal denne${targetCalories(ctx) ? ` a tvoj cieľ ${targetCalories(ctx)} kcal už s cieľom z profilu počíta` : ''}. Rýchlejšie to ide bezpečne len pod dohľadom lekára.`));
  }

  // „nemám rada tofu“ nie je otázka na vegánstvo; čo vynechať, si zapamätá diet.ts
  if (!question && /^(?:(?:ja|ale|no|a|vobec|fakt) )*(?:nemam rad[ay]?|neznasam|nechuti mi|nejem|nemusim) (?:to )?(?:tofu|tempeh|soj\w*)$/.test(t)) {
    return say('diet', '👌 Rozumiem, beriem to na vedomie. Bielkoviny ti poskladáme z iného: šošovica, fazuľa, cícer, hummus a semienka.');
  }

  if (/^(?:(?:ja|a|ale|no|lebo|stale|proste|citim sa|pripadam si|ze) )*(?:(?:som|sa citim|si pripadam)(?: \w+)? )?(?:prilis |strasne |velmi |hrozne )?(?:tucn[ay]|tlst[ay]|tucna ako \w+)$/.test(t)) {
    const b = bmi(ctx), fine = !!b && b < 25;
    return say('topic:body-image', `💚 To nie je pekný pocit a mrzí ma, že ho máš.${fine ? ` Podľa výšky a váhy máš **BMI ${String(round(b, 1)).replace('.', ',')}**, ${b < 18.5 ? 'to je pod zdravým pásmom, chudnúť netreba' : 'to je zdravé pásmo'}.` : ' Tvoja hodnota od čísla na váhe nezávisí.'}\n\n` +
      (fine ? 'Pocit z tela a skutočné telo sa vedia poriadne rozchádzať. Ak na to myslíš často alebo kvôli tomu vynechávaš jedlo, porozprávaj sa s **Chuť žiť 0800 221 080** (pracovné dni, zadarmo a anonymne).'
        : 'Ak chceš niečo zmeniť, stačí jeden malý krok: dnes 20 minút chôdze alebo zelenina k jednému jedlu. Žiadne hladovanie. Ak ťa to trápi často, povedz o tom niekomu blízkemu alebo lekárovi.'));
  }

  // --- slová a živiny
  if (/\b(?:co (?:su|je|znamena\w*)|nerozumiem|neviem|vysvetli\w*)\b/.test(t) && /\bmakr(?:a|ach|am|o|ozivin\w*|onutrient\w*)\b/.test(t)) {
    return say('topic:macros', `📚 **Makrá sú tri živiny, z ktorých má jedlo kalórie:**\n\n${list(
      '**bielkoviny** (4 kcal na gram): mäso, ryby, vajcia, tvaroh, strukoviny. Držia svaly a zasýtia',
      '**sacharidy** (4 kcal na gram): pečivo, ryža, zemiaky, ovocie. Dávajú energiu',
      '**tuky** (9 kcal na gram): olej, orechy, maslo, syr. Telo ich potrebuje, len majú najviac kalórií')}\n\nRátať ich nemusíš, urobím to z toho, čo zapíšeš. Na začiatok stačí strážiť kalórie a mať bielkovinu v každom hlavnom jedle.`);
  }
  const vegan = [ctx.profile?.dietaryRestrictions || []].flat().some((d: any) => /veg/i.test(String(d)));
  if (/\bb ?12\b/.test(t) && !/\bkolko\b.*\bma\b/.test(t)) {
    return say('topic:b12', vegan ? '💊 **Áno, pri vegánskej strave B12 dopĺňaj vždy.** Z rastlín ho spoľahlivo nezískaš a nedostatok sa môže ukázať až po rokoch, únavou, mravčením alebo poškodením nervov. Ak ješ vajcia a mliečne, časť máš z nich.\n\nDávku ti povie lekár alebo lekárnik podľa prípravku. Raz za čas si daj skontrolovať krv.'
      : '💊 Ak ješ mäso, ryby, vajcia alebo mliečne výrobky, B12 máš väčšinou dosť. Dopĺňať ho treba pri **vegánskej strave** a často aj po operácii žalúdka, vo vyššom veku alebo pri dlhom užívaní metformínu či liekov na pálenie záhy.\n\nIstotu dá krvný test u lekára.');
  }
  if (/\b(?:mam|dost|malo|potrebuj\w*|dopln\w*|kde|zdroj\w*|ziska\w*|odkial)\b/.test(t) && /\bzelez[ao]\b/.test(t) && !/\bcvic|\bcink|\bposil/.test(t)) {
    return say('topic:iron', `🩸 Koľko železa máš v tele, z denníka nezistím, ukáže to len **krvný test** (hemoglobín a feritín) u lekára.\n\nV jedle ho hľadaj tu:\n\n${list(
      vegan ? 'šošovica, fazuľa, cícer, tekvicové semienka, pohánka' : 'červené mäso, ryby, vajcia, šošovica, fazuľa, tekvicové semienka',
      'pridaj k nim papriku, citrón alebo ovocie, vitamín C zlepší vstrebanie',
      'kávu a čaj si daj až hodinu po jedle')}\n\nTabletky bez testu neber, železa môže byť aj priveľa. Pri veľkej únave, bledosti alebo silnej menštruácii si test vypýtaj.`);
  }
  if (/\bdeload\w*|\b(?:odlahcovac\w*|odlahcen\w*) tyzd\w*/.test(t)) {
    return say('topic:deload', `🛌 **Deload je ľahší týždeň v tréningu**, aby sa telo stihlo zotaviť.\n\n${list(
      'hodí sa po 4 až 8 týždňoch ťažkého tréningu, alebo keď sila klesá, zle spíš a bolia ťa kĺby',
      'rob tie isté cviky, len s polovicou sérií a o niečo ľahšou váhou',
      'jedz normálne a bielkoviny neuberaj')}\n\nAk cvičíš len pár týždňov a cítiš sa dobre, zatiaľ ho nepotrebuješ.`);
  }

  // --- appka
  if (/\b(?:nudi|otravuje|nebavi|unavuje|otravne|nechce sa mi)\b/.test(t) && /\bzapis\w*|\bpisat\b|\bpocitan\w*|\bpocitat\b/.test(t)) {
    return say('topic:log-tired', `😌 Rozumiem. Nemusíš zapisovať všetko ani navždy:\n\n${list(
      'napíš celý deň jednou vetou večer, napríklad „ráno rožok so šunkou, na obed guláš, večer jogurt“',
      'čo ješ často, zopakuj cez „to isté čo včera“',
      'alebo zapisuj len tri dni v týždni, aj z toho je vidno, kam to ide')}\n\nAk ti počítanie skôr berie radosť z jedla, daj si pokojne pauzu.`);
  }
  if (/\b(?:zrus\w*|zmaz\w*|vymaz\w*|odstran\w*)\b(?: \w+){0,3} (?:ucet|uctu|konto|profil|registraci\w*)\b/.test(t)) {
    return say('topic:delete-account', '🗑️ Účet zmažeš v **Profile**, úplne dole je tlačidlo „Zmazať účet“. Zmaže sa natrvalo aj s denníkom a späť sa to vrátiť nedá.\n\nAk si chceš záznamy nechať, najprv si vedľa stlač „Stiahnuť údaje“. Ja sám účet zmazať neviem.');
  }
  return null;
}

/** K zápisu jedla patrí pár ľudských slov, keď sa zaň človek neznáša. Kalórie vtedy nie sú to hlavné. */
export const SELF_HATE = /\b(?:sa nenavidim|nenavidim sa|sa neznasam|neznasam sa|som si odporn\w*|som odporn\w*|hnusim sa|som nechutn\w*|hanbim sa za seba)\b/;
export const KINDNESS = '💚 **Za jedlo sa trestať netreba, nič zlé sa nestalo.** Nabudúce jedz normálne, nič nevynechávaj a neodbehávaj. Ak sa takto cítiš po jedle častejšie, povedz o tom niekomu blízkemu alebo zavolaj na **Chuť žiť 0800 221 080** (pracovné dni, zadarmo a anonymne), v noci na **0800 800 566**.';
