import { askedNutrient, compareFoods, mealSuggestion, nutritionLookup } from './answers';
import { todayLine } from './coach';
import { CoachContext, Memory, currentWeight, proteinTarget, targetCalories, tdee } from './context';
import { MEAL_SK, EngineResult, mealByHour, parseMealType } from './parse';
import { TOPICS } from './knowledge';
import { moreOn } from './questions';
import { FOODS } from './food-db';
import {
  EAT_VERB, FoodHit, LOG_VERB, UNITS, baseName, catalogFind, catalogHit, customIndex, findFoods, foodEntry, isContentWord
} from './food-text';
import { DELETE } from './remove';
import { findActivities } from './detect-body';
import { norm, parseNumber, stem, tokens } from './text';

/** Nadväzovanie na predošlú odpoveď: „prečo?“, „a ryža?“, „daj iné“, „neviem“ na otázku o kalóriách. */

/** Jedlo z denníkového názvu: "Ryža (varená) (180 g)" → ryža, 180 g. */
export function hitFromName(name: string, ctx: CoachContext): FoodHit | null {
  const base = baseName(name), size = /\((\d+(?:[.,]\d+)?) (?:g|ml)\)$/.exec(name);
  const own = FOODS.find(f => f.name === base);
  const custom = own ? undefined : findFoods(norm(base), customIndex(ctx.customFoods)).hits.find(h => h.item.custom);
  if (custom) return custom;
  const item = own || catalogFind(tokens(norm(base)));
  return item ? catalogHit(item, 1, size ? parseFloat(size[1].replace(',', '.')) : undefined) : null;
}
export const nameOf = (h: FoodHit) => h.item.custom ? h.item.name : `${h.item.name} (${h.grams} ${h.item.drink ? 'ml' : 'g'})`;

const KCAL_REPLY = /^(?:(?:asi|cca|okolo|priblizne|tak|myslim|malo|mala|mal|ma|je|to|bolo|podla|obalu|na|obale|pise|tam|jeden|kus|kazdy|presne|zhruba|no|hm) )*(\d{1,4})(?: ?(kcal|kalori\w*|kal|kj))?(?: (?:na |za )?(?:kus|ks|jeden|jednu|porci\w*))?(?: (?:mal[aoi]?|ma|to|asi|cca|myslim|tak|nejak|zhruba|mohl\w*|mat|bolo))*$/;
const DUNNO = /^(?:(?:a|ja|to|no|hm+|fakt|naozaj|vobec|ani|ale|prepac|bohuzial) )*(?:neviem|netusim|nemam tusenie|nemam sajnu|ani ja|tazko povedat|to ti nepoviem|nepoznam)\b.{0,30}$/;

/** Odpoveď na „koľko to má kalórií?“: číslo, „neviem“ alebo prirovnanie k známemu jedlu. */
export function answerPending(full: string, ctx: CoachContext): EngineResult | null {
  const { name, count, meal, date } = ctx.pending!;
  const type = meal || mealByHour(ctx.now.getHours());
  const label = count === 1 ? name : `${name} ×${String(count).replace('.', ',')}`;
  const save = (data: any, tail: string[], learn?: number): EngineResult => ({
    text: ['✅ Zapísané do denníka:', `  • 🍽️ ${data.name} – ${data.calories} kcal`, '',
      ...(date ? [] : [...todayLine(ctx, { calories: data.calories, protein: Math.round(data.protein), burned: 0 }), '']), ...tail].join('\n'),
    actions: [{ kind: 'save', type: 'food', data, label: data.name }, ...(learn ? [{ kind: 'learn' as const, food: { name, calories: learn } }] : [])],
    intent: 'log'
  });
  const kcal = KCAL_REPLY.exec(full);
  if (kcal && +kcal[1] >= 5) {
    const one = kcal[2] === 'kj' ? Math.round(+kcal[1] / 4.184) : +kcal[1];
    return save({ name: label, calories: Math.round(one * count), protein: 0, carbs: 0, fats: 0, mealType: type, category: 'food', date },
      [`Zapamätal som si: ${name} = ${one} kcal. Nabudúce stačí napísať názov.`], one);
  }
  if (DUNNO.test(full)) {
    const guess = count > 1 ? 150 * count : type === 'lunch' || type === 'dinner' ? 550 : 250;
    return save({ name: `${label} (odhad)`, calories: guess, protein: Math.round(guess * 0.04), carbs: Math.round(guess * 0.11), fats: Math.round(guess * 0.04), mealType: type, category: 'food', date },
      [`Nevadí, zapísal som bežnú porciu na ${MEAL_SK[type]}. Je to len hrubý odhad. Ak si spomenieš, čomu sa to podobalo, napíš napríklad „bolo to ako guláš, 400 g“.`]);
  }
  // "zmaž rožok", "jogurt som nejedol" neodpovedá na otázku o kalóriách
  if (DELETE.test(full) || /\bne(?:mal|jed|zjed|dal|pil|vypil|bol)\w*/.test(full)) return null;
  if (EAT_VERB.test(full) || LOG_VERB.test(full) || /\bkolko\b/.test(full) || tokens(full).length > 12) return null;
  // "ešte som zabudol 5 vajec na raňajky", "a lentilky jedno balenie": ďalšie jedlo, nie odpoveď
  if (!/\bako\b|\bpodobn|\btak[yaeu]\b/.test(full) && /^(?:a|aj|este|plus|potom|navyse|k tomu)\b|\bzabud\w*|\bna (?:ranajky|obed|veceru|desiatu|olovrant)\b/.test(full)) return null;
  const like = likeFood(full, ctx);
  if (!like) return null;
  // "tie mandarínky boli tri" opravuje zápis, neodpovedá na otázku
  if (!/\bako\b|\bpodobn/.test(full) && (ctx.lastBatch || []).some(r => r.type === 'food' && baseName(r.data.name) === like.item.name)) return null;
  if (!like.explicit && count > 1) like.grams = Math.round((like.item.piece ?? like.item.portion) * count);
  const entry = foodEntry(like, type, date);
  return save({ ...entry, name: `${name} (${like.grams} ${like.item.drink ? 'ml' : 'g'})` },
    [`Rátal som to ako ${like.item.name.toLowerCase()}. Ak poznáš presné číslo z obalu, napíš ho a opravím to.`], Math.round(entry.calories / count));
}

/** "bolo to skoro ako guláš, asi 400 g", "taká tyčinka, 45 g" */
function likeFood(text: string, ctx: CoachContext): FoodHit | null {
  const hits = findFoods(text, customIndex(ctx.customFoods)).hits;
  return hits.length === 1 || (hits.length && /\bako\b|\bpodobn/.test(text)) ? hits[0] : null;
}

const WHY = /^(?:(?:a|ale|no|aha|hm+|ok|dobre) )*(?:preco sa mi to (?:stava|deje|robi)|cim to (?:je|bude|byva)|od coho to (?:je|mam)|preco|naco|z akeho dovodu|aky je dovod|a dovod|z coho|na zaklade coho|ako si na to prisiel|ako to vies|odkial to mas)(?: (?:to|tak|az|prave|zrovna|je|prave|tolko|tolko|vela|vlastne|akoze|by|som|mal\w*|vies|mas|si|zobral|prisiel|to je|toto|asi|by to|malo|byt|\d+|g|gram\w*|kcal|kalori\w*|bielkovin\w*|litr\w*|hodin\w*|denne|na|den|za))*$/;

export function why(ctx: CoachContext, memory: Memory, said = ''): string {
  // "a prečo práve 150 g denne?" sa pýta na bielkoviny, nech bola reč o čomkoľvek
  if (/\d+ ?(?:g|gram\w*)\b|\bbielkovin/.test(said)) return why(ctx, { topic: 'data', query: { metric: 'protein', mode: 'day' } });
  if (/\d+ ?(?:kcal|kalori\w*)\b/.test(said) && memory.topic !== 'nutrition') return why(ctx, { topic: 'energy' });
  const topic = TOPICS.find(t => t.id === memory.topic);
  if (topic?.why) return topic.why(ctx);
  if (memory.query?.metric === 'protein' && (memory.topic === 'data' || memory.topic === 'today')) {
    const kg = currentWeight(ctx), goal = proteinTarget(ctx), protein = TOPICS.find(t => t.id === 'protein');
    return `${goal && kg ? `Cieľ ${goal} g vychádza z tvojej váhy, je to približne ${String(Math.round(goal / kg * 10) / 10).replace('.', ',')} g na každé kilo. ` : ''}${protein?.why?.(ctx) || 'Bielkoviny chránia svaly pri chudnutí, pomáhajú im rásť po tréningu a dobre zasýtia.'}`;
  }
  switch (memory.topic) {
    case 'meal': return 'Vyberal som jedlá, ktoré sa zmestia do kalórií, čo ti dnes ostávajú, a majú dosť bielkovín. Bielkoviny dobre zasýtia a chránia svaly. Ak ti niečo nesedí, napíš „bez rýb“ alebo „daj iné“.';
    case 'log': case 'edit': case 'nutrition': return 'Hodnoty beriem z tabuliek potravín na 100 g a násobím ich porciou. Keď množstvo nenapíšeš, rátam bežnú porciu. Najpresnejšie to bude, ak napíšeš gramy alebo číslo z obalu.';
    case 'no-sleep': return 'Pri krátkom spánku je telo unavené: klesá sila aj sústredenie, technika sa rozsype a ľahšie sa zraníš. Svaly sa zotavujú hlavne v spánku, takže ťažký tréning by ti teraz viac vzal, než dal. Keď sa vyspíš, dobehneš to.';
    case 'plan': case 'muscle': return 'Každý sval potrebuje podnet približne dvakrát týždenne a medzi ťažkými tréningami deň až dva oddychu. Preto sa dni striedajú a počet tréningov sedí k tvojej aktivite z profilu.';
    case 'energy': case 'today': case 'data': case 'menu': case 'weekly': {
      const base = Math.round(tdee(ctx)), target = targetCalories(ctx);
      if (base && target) return `Z veku, výšky, váhy a aktivity mi vychádza, že denne spáliš približne ${base} kcal. Tvoj cieľ ${target} kcal je ${target < base - 50 ? 'o niečo nižší, aby si pomaly chudol a nestrácal svaly' : target > base + 50 ? 'o niečo vyšší, aby mali svaly z čoho rásť' : 'rovnaký, aby si si váhu držal'}. Je to odhad; ak sa váha 2 až 3 týždne nehýbe, uprav príjem o 100 až 200 kcal.`;
      return 'Rátam to z toho, čo máš v denníku, a z údajov v profile. Čím viac toho zapíšeš, tým presnejšie to bude.';
    }
    default: return 'Vychádzam z bežných odporúčaní pre zdravých dospelých a z toho, čo mám v tvojom profile a denníku. Napíš mi, čo presne ťa zaujíma, a rozoberieme to.';
  }
}

const NOTHING = /^(?:(?:hm+|no|ok|okej|dobre|tak|a|ale|aha) )*(?:nic|nechaj (?:to )?tak|nechajme to(?: tak)?|to je jedno|netreba|ouk(?:ej|ey)|okidoki|oki|okejko|neva|nevadi|zabudni(?: na to)?|kasli na to|ok|okej|okay|dobre|jasne|aha|fajn|super|top|hej|ano|nie|rozumiem|chapem|dik|jj|ano dobre)(?: (?:nechaj(?: to)? tak|to je v poriadku|v pohode|to staci|to nechaj|dobre|to je vsetko))*$/;

export function followUp(message: string, full: string, ctx: CoachContext, question: boolean): EngineResult | null {
  const memory = ctx.memory, count = tokens(full).length;
  const names = memory?.foods?.length ? memory.foods : (ctx.lastBatch || []).filter(r => r.type === 'food').map(r => String(r.data.name));

  if (memory && WHY.test(full)) return { text: why(ctx, memory, full), actions: [], intent: 'why', memory };
  if (NOTHING.test(full) && !question) return { text: 'V poriadku, nechávam to tak. Keď budeš chcieť niečo zapísať alebo poradiť, napíš mi.', actions: [], intent: 'ok', memory };

  // --- "a bez cvičenia?", "a pre začiatočníka?", "dá sa to vôbec?" ---
  const extra = memory && !EAT_VERB.test(full) && !findFoods(full).hits.length ? moreOn(memory.topic, full, ctx) : null;
  if (extra) return { ...extra, actions: [], memory };

  // --- "už 3 týždne a tŕpne mi aj noha" po bolesti: toto už patrí lekárovi ---
  if (memory && /^(?:back|injury|headache|stomach|soreness)$/.test(memory.topic) && count <= 22 && !EAT_VERB.test(full) &&
    /\btrpn\w*|\bbrni\w*|\bslabn\w*|\bvystreluj\w*|\bmravc\w*|\bnecitim\b|\bopuch\w*|\bhoruck\w*|\bteplot\w*|\bkrv\w*|\bzhorsuj\w*|\bhorsi\w* sa|\bcoraz horsie|\bnespim\b|\bv noci (?:ma |to )?(?:bud|bol)\w*|\b(?:\d+|dva|tri|styri|par|niekolko) (?:tyzd\w*|mesiac\w*)|\btyzden\b|\bmesiac\b|\bneprechadza|\bneprestava/.test(full)) {
    return { text: '🩺 Toto už neriešme cvikmi, objednaj sa k **lekárovi**. Bolesť, ktorá trvá týždne, zhoršuje sa alebo sa k nej pridá tŕpnutie či slabosť, má mať vyšetrenie, prípadne ťa pošle k neurológovi alebo fyzioterapeutovi.\n\n  • dovtedy nedvíhaj ťažké veci a vynechaj cviky, pri ktorých to bolí\n  • chôdza a poloha, v ktorej to povolí, sú v poriadku\n\n⚠️ Ak necitlivie rozkrok, nevieš udržať moč, noha či ruka rýchlo slabne alebo máš vysokú horúčku, choď na pohotovosť hneď alebo volaj **155**.', actions: [], intent: 'topic:injury', memory };
  }

  // --- "a môžem zajtra behať?" po bolesti ---
  if (memory?.topic === 'injury' && count <= 14 && !/\b(?:kcal|kalor\w*|bielkovin\w*|priemer\w*|vah[auy]|vazim|spal\w*|spank\w*|jest|jedl\w*|jedol|obed|veceru|ranajky)\b/.test(full) && /\b(?:mozem|smiem|mam|mozno|kedy|zajtra|dnes|vadi|skusit|pojdem|cvicit|behat|trenovat|chodit|bicykl\w*|plavat)\b/.test(full) && !EAT_VERB.test(full) && (question || /\bmozem\b|\bzajtra\b/.test(full))) {
    return { text: '🩺 Kým to bolí, radšej nie. Pri bolesti v kĺbe alebo pri došľape daj behu aj skokom pauzu a boľavé miesto nezaťažuj.\n\n  • ak to pri chôdzi nebolí, skús chôdzu, plávanie alebo bicykel s ľahkým prevodom\n  • vráť sa, keď je pár dní bez bolesti, a začni polovicou toho, čo predtým\n  • ak to trvá viac než týždeň, opuchlo to alebo sa to zhoršuje, choď k **lekárovi alebo fyzioterapeutovi**, ten ti povie, kedy znova môžeš', actions: [], intent: 'topic:injury', memory };
  }

  // --- iný návrh jedla: "ryby neznášam, daj mi niečo iné", "a na obed?", "niečo ľahšie" ---
  if (memory?.ask && !/^(?:menu|muscle|plan)$/.test(memory.topic) && count <= 14 && !EAT_VERB.test(full) && !LOG_VERB.test(full) &&
    (/\b(?:ine|iny|inu|inak|dalsi\w*|bez|okrem|neznasam|nejem|nemam|nechcem|nemusim|nechut\w*|radsej|lahs\w*|rychl\w*|lacn\w*|sladk\w*|slan\w*|tepl\w*|studen\w*|vegetarian\w*|vegan\w*|bezmasit\w*|menej kalori\w*|(?:do|pod|max) \d{2,3} ?(?:kcal|kalori\w*)|viac bielkovin|este nieco|este daco|varen\w*|varit|uvarit)\b/.test(full) ||
      (parseMealType(full) && /^(?:a|aj|co|este)\b/.test(full)))) {
    // „a na obed?“ mení jedlo dňa, obmedzenia z predošlej otázky ostávajú
    const before = parseMealType(full) ? memory.ask.replace(/\b(?:na |k )?(?:ranajk\w*|obed\w*|vecer\w*|desiat\w*|olovrant\w*)/g, ' ').replace(/\brano\b/g, ' ') : memory.ask;
    const s = mealSuggestion(ctx, `${full} ; ${before}`, memory.seen);
    return { text: s.text, actions: [], intent: 'meal', memory: { topic: 'meal', ask: `${full} ; ${before}`, seen: s.seen, meals: s.meals } };
  }

  // --- otázka na jedlo, o ktorom je reč: "koľko to má kalórií?", "a bielkovín?", "čo je lepšie?" ---
  if (names.length && count <= 16 && !memory?.query) {
    const own = findFoods(full, customIndex(ctx.customFoods)).hits;
    const hits = names.map(n => hitFromName(n, ctx)).filter((h): h is FoodHit => !!h);
    const result = (list: FoodHit[], text: string): EngineResult => ({ text, actions: [], intent: 'nutrition', memory: { topic: 'nutrition', foods: list.map(nameOf) } });
    if (hits.length && !own.length && count <= 9 && !findActivities(full).length) {
      if (hits.length > 1 && /\b(?:lepsi\w*|vhodnejsi\w*|zdravsi\w*|menej|viac|ktor\w*|rozdiel|vyhrava)\b/.test(full) && question) return result(hits, compareFoods(hits, full));
      const nutrient = /kalori|\bkcal\b|bielkovin|protein|sacharid|cukr|\btuk|hodnot|zivin/.test(full);
      if (nutrient && (/\b(?:to|ma|maju|mal[aoi]?|v tom|je v)\b/.test(full) && /\bkolko|\bake|\baka|\baky/.test(full) || /^(?:(?:a|aj|co|kolko|ake|no) )*(?:kalori\w*|kcal|bielkovin\w*|protein\w*|sacharid\w*|cukr\w*|tuk\w*)$/.test(full)) &&
        !/\b(?:dnes|denne|mam|mozem|vcera|ostava|zostava|chyba|potrebujem|som)\b/.test(full)) return result(hits, nutritionLookup(hits, askedNutrient(full), memory?.topic === 'nutrition'));
    }
    // "a ryža?" po otázke na zemiaky: rovnaké množstvo, nech sa to dá porovnať
    if (memory?.topic === 'nutrition' && count <= 9 && own.length && question && /^(?:a|aj|co|no)\b/.test(full) && !EAT_VERB.test(full) && !/\b(?:je|su|mam|mozem)\b/.test(full)) {
      const last = hits[hits.length - 1];
      for (const h of own) if (!h.explicit && !h.sized && last && last.grams === 100) h.grams = 100;
      return { ...result([...hits.filter(h => !own.some(o => o.item === h.item)), ...own].slice(-4), nutritionLookup(own, askedNutrient(full))) };
    }
    // "a dve?", "a tri kusy?" po otázke na jednu porciu
    const more = memory?.topic === 'nutrition' && hits.length === 1 && !own.length ? /^(?:(?:a|aj|no|co|keby) )*(\w+)(?: (?:kus\w*|ks|porci\w*|taketo|take|z toho))?$/.exec(full) : null, times = more ? parseNumber(more[1]) : null;
    if (times && times > 0 && times <= 20) {
      const h = hits[0];
      h.grams = Math.round((h.item.custom ? h.grams : h.item.piece ?? h.item.portion) * times);
      return result([h], nutritionLookup([h], null, true));
    }
    // "ok tak zapíš 30 g", "daj mi tam dva"
    const some = memory?.topic === 'nutrition' && hits.length === 1 && !own.length ? /^(?:(?:a|ano|tak|dobre|prosim|ok|hej|no) )*(?:zapis|pridaj|uloz|daj|dal\w* som si|mal\w* som|zjed\w* som|vypil\w* som)\w*(?: (?:mi|si|to|ich|ho|ju|tam|z toho|do dennika|len|iba|asi))* (\S+)(?: (\w+))?(?: (?:prosim|z toho|toho|tam|do dennika))*$/.exec(full) : null;
    const amount = some ? parseNumber(some[1]) : null, unit = some?.[2] ? UNITS.get(stem(some[2])) : undefined;
    if (amount && (unit || !some![2] || /^(?:prosim|toho|tam)$/.test(some![2]))) {
      const h = hits[0];
      h.grams = Math.round(unit?.kind === 'amount' ? amount * unit.value : unit?.kind === 'slice' ? amount * (h.item.slice ?? 25) : !unit && amount >= 20 ? amount : amount * (h.item.piece ?? h.item.portion));
      return { text: '', actions: [], intent: 'repeat', memory: { topic: 'nutrition', foods: [nameOf(h)] } };
    }
    // "ok neskoro, už som ho zjedla, zapíš mi ho", "jednu porciu zapíš, mala som ich na obed": v engine sa doplní deň a jedlo dňa
    if (memory?.topic === 'nutrition' && hits.length && !own.length && !question && !/\bne(?:zapis|zjed|jed|mal|dal)\w*/.test(full) &&
      (/\b(?:zapis|zapisat|pridaj|uloz|zaznac|zaznamenaj|dopis|pripis)\b/.test(full) || /\b(?:zjed\w*|mal\w*|dal\w*|vypil\w*) som (?:si )?(?:ho|ju|ich|to|z neho|z nej)\b|\bsom (?:si )?(?:ho|ju|ich|to) (?:\w+ )?(?:zjed\w*|mal\w*|dal\w*|vypil\w*)\b/.test(full))) {
      const times = /\b(?:pol|polovic\w*)\b/.test(full) ? 0.5 : /\bdve porcie\b|\bdvojit/.test(full) ? 2 : 1;
      hits.forEach(h => { h.grams = Math.round(h.grams * times); });
      return { text: '', actions: [], intent: 'repeat', memory: { topic: 'nutrition', foods: hits.map(nameOf) } };
    }
    // "tak som si ho dal, aj s krutónmi"
    if (memory?.topic === 'nutrition' && hits.length && own.length && !question && /\b(?:zjed\w*|mal\w*|dal\w*|vypil\w*) som (?:si )?(?:ho|ju|ich|to)\b|\bsom (?:si )?(?:ho|ju|ich|to) (?:\w+ )?(?:zjed\w*|mal\w*|dal\w*|vypil\w*)\b/.test(full) && /\b(?:s|so|aj|a|plus|k tomu)\b/.test(full)) {
      return { text: '', actions: [], intent: 'repeat', memory: { topic: 'nutrition', foods: [...hits, ...own.filter(o => !hits.some(h => h.item === o.item))].map(nameOf) } };
    }
    // "taniere boli dva" po otázke na jednu porciu
    const plates = memory?.topic === 'nutrition' && hits.length === 1 && !own.length && !question ? /^(?:(?:a|no|hej|tie|to|vlastne) )*(?:tanier\w*|porci\w*|kus\w*|misk\w*|pohar\w*)(?: (?:bol[aoi]?|som mal\w*|mal\w* som|som zjed\w*))(?: (?:to|asi|len|az))* (\w+)$/.exec(full) : null, count2 = plates ? parseNumber(plates[1]) : null;
    if (count2 && count2 > 0 && count2 <= 12) {
      hits[0].grams = Math.round(hits[0].grams * count2);
      return { text: '', actions: [], intent: 'repeat', memory: { topic: 'nutrition', foods: [nameOf(hits[0])] } };
    }
    // "zapíš to" po otázke na potravinu
    if (memory?.topic === 'nutrition' && hits.length && !own.length && /^(?:(?:a|ano|tak|dobre|prosim|ok|hej) )*(?:zapis|pridaj|uloz|daj)\w*(?: (?:mi|si|to|ich|ho|ju|tam|do dennika|prosim))*$/.test(full)) {
      return { text: '', actions: [], intent: 'repeat', memory: { topic: 'nutrition', foods: hits.map(nameOf) } };
    }
  }
  return null;
}

/** Slová, ktoré v krátkej odpovedi niečo znamenajú (na rozoznanie "a k tomu pivo"). */
export const hasContent = (full: string) => tokens(full).some(isContentWord);
