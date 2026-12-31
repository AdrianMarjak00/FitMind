import { conflicts, fitsDiets, isAllergy, profileDiets, same } from './diet';
import { CoachContext, Memory, currentWeight, dayTotals, targetCalories } from './context';
import { ActivityItem } from './exercise-db';
import { FoodHit, FoodIndex, customIndex, findFoods } from './food-text';
import { foodGroup } from './history';
import { MEAL_SK_ACC, MealType, cookFrom, ingredientText, parseMenuOptions, suggestMeals } from './meal-planner';
import { mealByHour, parseMealType } from './parse';
import { norm, round } from './text';
import { durations } from './time-text';

/** Odpovede na otázky o potravinách, spálených kalóriách, návrhy jedál a krátky domáci tréning. */

type Nutrient = 'protein' | 'carbs' | 'fats';
const NUTRIENT: Record<Nutrient, string> = { protein: 'bielkoviny', carbs: 'sacharidy', fats: 'tuky' };

/** Na ktorú živinu sa pýta, ak nie na kalórie. */
export function askedNutrient(text: string): Nutrient | null {
  if (/kalori|\bkcal\b/.test(text)) return null;
  if (/bielkovin|protein(?!ov)/.test(text)) return 'protein';
  if (/sacharid|\bcukr/.test(text)) return 'carbs';
  return /\btuk(?:u|ov|y)?\b/.test(text) ? 'fats' : null;
}

/** Potraviny z otázky; "veľké a malé pivo" sú dve množstvá toho istého. */
export function askedFoods(text: string, custom: FoodIndex | null): FoodHit[] {
  // „v kole“ je pri otázke na cukor nápoj, „na kole“ bicykel; „koľko cukru“ je živina, nie potravina
  const all = findFoods(text.replace(/\bv kole\b/, 'v kola'), custom).hits;
  const hits = all.length > 1 && /\b(?:kolko|vela|dost|menej|viac)\b(?: \w+)? cukr[uy]\b/.test(text) ? all.filter(h => h.item.name !== 'Cukor') : all;
  if (hits.length === 1 && /\b(?:velk|vacs)/.test(text) && /\b(?:mal[yaeouiu]|male|mens\w*)\b/.test(text)) {
    const word = norm(hits[0].item.aliases[0]);
    const both = ['velke', 'male'].map(size => findFoods(`${size} ${word}`, custom).hits[0]).filter(Boolean);
    if (both.length === 2 && both[0].grams !== both[1].grams) return both;
  }
  return hits;
}

const isDrink = (h: FoodHit) => h.item.drink ? 'ml' : 'g';

export function nutritionLookup(hits: FoodHit[], nutrient: Nutrient | null = null, offer = true): string {
  const lines: string[] = [], shown = hits.slice(0, 4);
  for (const h of shown) {
    const k = h.item.custom ? h.grams / 100 : h.grams / 100;
    const kcal = Math.round(h.item.kcal * k * h.factor), v = (key: Nutrient) => round(h.item[key] * k, 1);
    if (h.item.custom) { lines.push(`**${h.item.name}**${h.count > 1 ? ` ×${h.count}` : ''}: ${kcal} kcal (podľa toho, čo si mi povedal)`); continue; }
    const others = (['protein', 'carbs', 'fats'] as Nutrient[]).filter(key => key !== nutrient).map(key => `${NUTRIENT[key]} ${v(key)} g`).join(', ');
    if (nutrient) {
      lines.push(`**${h.item.name}** – ${h.grams} ${isDrink(h)}: ${NUTRIENT[nutrient]} **${v(nutrient)} g**`, `  • ${kcal} kcal, ${others}`,
        `  • na 100 ${isDrink(h)}: ${round(h.item[nutrient], 1)} g`);
    } else {
      lines.push(`**${h.item.name}** – ${h.grams} ${isDrink(h)}: ${kcal} kcal`, `  • ${others}`, `  • na 100 ${isDrink(h)}: ${h.item.kcal} kcal`);
    }
  }
  if (shown.length > 1 && new Set(shown.map(h => h.item)).size > 1) {
    const sum = (f: (h: FoodHit) => number) => shown.reduce((t, h) => t + f(h) * h.grams / 100, 0);
    lines.push('', `Spolu **${Math.round(sum(h => h.item.kcal * h.factor))} kcal**, bielkoviny ${round(sum(h => h.item.protein), 1)} g, sacharidy ${round(sum(h => h.item.carbs), 1)} g, tuky ${round(sum(h => h.item.fats), 1)} g.`);
  }
  if (offer) lines.push('', 'Ak si to mal, napíš mi to (napríklad „zapíš to“) a dám ti to do denníka.');
  return lines.join('\n');
}

/** „omeleta alebo müsli s mliekom“: mlieko je súčasť müsli, nie tretia možnosť. */
export function choices(hits: FoodHit[], text: string): FoodHit[] {
  const base = norm(text), added = / alebo | ci | vs /.test(` ${base} `) ? /\b(?:s|so) (\w{4})/.exec(base)?.[1] : '';
  const whole = hits.filter((h, i) => i === 0 || !added || !norm(h.item.name).startsWith(added.slice(0, 3)));
  return whole.length > 1 ? whole : hits;
}

/** "a čo je lepšie na chudnutie?" – porovnanie dvoch a viac jedál, o ktorých bola reč. */
export function compareFoods(hits: FoodHit[], text: string): string {
  const nutrient = askedNutrient(text), list = choices(hits, text).slice(0, 4);
  const lines = list.map(h => `  • ${h.item.name}: ${h.item.kcal} kcal a ${round(h.item.protein, 1)} g bielkovín na 100 ${isDrink(h)}`);
  const key = (h: FoodHit) => nutrient ? -h.item[nutrient] : h.item.kcal;
  const sorted = [...list].sort((a, b) => key(a) - key(b)), best = sorted[0], worst = sorted[sorted.length - 1];
  const verdict = nutrient ? `Najviac má **${best.item.name}**.`
    : Math.abs(best.item.kcal - worst.item.kcal) < 15 ? 'Kalóriami sú na tom takmer rovnako, takže rozhoduje množstvo a to, čo ti chutí.'
      : `Na 100 ${isDrink(best)} má menej kalórií **${best.item.name}**, takže za rovnaký príjem si dáš väčšiu porciu.`;
  const chicken = /schud|chudn|diet|zhod/.test(text) ? ' Pri chudnutí však rozhoduje množstvo a celý deň, nie jedna potravina, takže do cieľa sa zmestí oboje.' : '';
  return [`⚖️ ${verdict}${chicken}`, '', ...lines].join('\n');
}

export function burnLookup(ctx: CoachContext, item: ActivityItem, text: string): string {
  const weight = currentWeight(ctx) || 75;
  const km = /(\d+(?:\.\d+)?) ?(?:km|kilomet\w*)/.exec(text);
  const minutes = durations(text)[0]?.minutes ?? (km && item.speed ? parseFloat(km[1]) / item.speed * 60 : 30);
  const burned = Math.round(item.met * weight * (minutes / 60));
  return `🔥 ${item.name}, ${Math.round(minutes)} min pri váhe ${weight} kg: približne **${burned} kcal**.\n\nJe to odhad, skutočná hodnota závisí od tempa a kondície.`;
}

/** "Zmestí sa mi ešte pizza?", "keby som si dal dve pivá, koľko by ostalo?" */
export function fitsToday(ctx: CoachContext, hits: FoodHit[]): string {
  const kcal = Math.round(hits.reduce((s, h) => s + h.item.kcal * h.grams / 100 * h.factor, 0));
  const names = hits.map(h => `${h.item.name.toLowerCase()} (${h.item.custom ? '1 ks' : `${h.grams} ${isDrink(h)}`})`).join(' a ');
  // najprv, či to vôbec smie, až potom kalórie
  const against = conflicts(hits.map(h => h.item.name), profileDiets(ctx)), no = against.filter(c => c.sure), maybe = against.filter(c => !c.sure);
  if (no.length) {
    const c = no[0], swap = /lepk/.test(c.diet) ? ' V poriadku je len verzia označená ako bezlepková.' : /laktóz/.test(c.diet) ? ' V poriadku je bezlaktózová verzia.' : /bez mlieka|vegán|sóje/.test(c.diet) ? ' Hľadaj verziu, ktorá to v zložení nemá.' : '';
    return `${isAllergy(c.diet) ? '🚫 Radšej nie.' : '🤔 Skôr nie.'} ${same(c) ? 'Máš zapísané' : `${c.food}: bežne to obsahuje ${no.filter(x => x.food === c.food).map(x => x.part).filter((x, i, all) => all.indexOf(x) === i).join(' a ')} a máš zapísané`} **${Array.from(new Set(no.map(x => x.diet))).join(', ')}**.${swap}\n\nChceš niečo namiesto toho? Napíš „čo si dať na ${MEAL_SK_ACC[mealByHour(ctx.now.getHours())]}?“ a vyberiem jedlo, ktoré ti sedí. Nič som nezapísal.`;
  }
  const care = maybe.length ? `\n\n⚠️ Pozor, podľa receptu to môže obsahovať ${maybe[0].part} a máš zapísané **${maybe[0].diet}**. Pozri si zloženie alebo sa opýtaj.` : '';
  const target = targetCalories(ctx), left = target - dayTotals(ctx).calories, after = left - kcal;
  if (!target) return `${cap(names)}: približne ${kcal} kcal. Či sa to zmestí, poviem, keď si v Nastaveniach doplníš vek, výšku a váhu.` + care;
  const tail = care + '\n\nZatiaľ som nič nezapísal. Keď si to dáš, napíš „zapíš to“.';
  if (after >= 0) return `${maybe.length ? '✅ Do kalórií sa to zmestí, najprv si však pozri zloženie.' : '✅ Áno, zmestí sa.'} ${cap(names)} má približne ${kcal} kcal a dnes ti ostáva ${left} kcal, potom by ti zostalo **${after} kcal**.` + tail;
  const lots = left > 0 ? `Dnes ti ostáva ${left} kcal, takže by to bolo ${-after} kcal nad cieľ.` : `Dnešný cieľ už máš naplnený, takže by to bolo ${kcal} kcal navyše.`;
  return `🤏 Celé sa to nezmestí. ${cap(names)} má približne ${kcal} kcal. ${lots}` +
    (left > 80 ? ` Zmestí sa ti približne ${Math.max(10, Math.round(left / kcal * 10) * 10)} % z toho.` : '') + ' Ak máš na to veľkú chuť, daj si a zajtra jedz normálne, jeden deň nič nepokazí.' + tail;
}
/** "Na obed 600 kcal stačí?": porovná jedno jedlo s denným cieľom. */
export function mealSize(ctx: CoachContext, text: string): string | null {
  const m = /\b(?:na|k) (ranajky|obed|veceru|desiatu|olovrant)\b.*?\b(\d{2,4}) ?(?:kcal|kalori\w*|kal)\b|\b(\d{2,4}) ?(?:kcal|kalori\w*|kal)\b.*?\b(?:na|k) (ranajky|obed|veceru|desiatu|olovrant)\b/.exec(text);
  if (!m || !/\b(?:staci|stacilo|vela|malo|dost|ok|primeran\w*|v poriadku|akurat|privela|prilis)\b/.test(text)) return null;
  const meal = m[1] || m[4], kcal = +(m[2] || m[3]), target = targetCalories(ctx) || 2000;
  const [low, high] = meal === 'ranajky' ? [0.2, 0.3] : meal === 'obed' ? [0.3, 0.4] : meal === 'veceru' ? [0.22, 0.32] : [0.05, 0.13];
  const name = ({ ranajky: 'raňajky', obed: 'obed', veceru: 'večeru', desiatu: 'desiatu', olovrant: 'olovrant' } as Record<string, string>)[meal];
  const from = Math.round(target * low / 10) * 10, to = Math.round(target * high / 10) * 10;
  return (kcal < from * 0.85 ? `🤏 Na ${name} je ${kcal} kcal skôr málo, môžeš byť skoro hladný.` : kcal > to * 1.15 ? `🍽️ ${kcal} kcal je na ${name} viac. Nevadí to, len ti ostane menej na zvyšok dňa.` : kcal < from ? `👍 Áno, ${kcal} kcal na ${name} stačí, je to len ľahšia porcia.` : `👍 Áno, ${kcal} kcal je na ${name} akurát.`) +
    ` Pri tvojom cieli ${target} kcal vychádza na ${name} približne ${from} – ${to} kcal.\n\nNajdlhšie zasýtia bielkoviny a zelenina. Presné rozdelenie je na tebe, počíta sa celý deň.`;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** "Ako dlho musím behať, aby som spálil pizzu?" */
export function burnFood(ctx: CoachContext, item: ActivityItem, hits: FoodHit[]): string {
  const weight = currentWeight(ctx) || 75, kcal = Math.round(hits.reduce((s, h) => s + h.item.kcal * h.grams / 100 * h.factor, 0));
  const minutes = Math.round(kcal / (item.met * weight / 60)), h = Math.floor(minutes / 60), m = minutes % 60;
  const names = hits.map(x => `${x.item.name.toLowerCase()} (${x.grams} ${isDrink(x)})`).join(' a ');
  return `🔥 ${cap(names)} má približne ${kcal} kcal. ${item.name} by pri tvojej váhe ${weight} kg trval${/a$/.test(item.name) ? 'a' : /ie$/.test(item.name) ? 'o' : ''} približne **${minutes} min**${h ? ` (${h} h ${m} min)` : ''}.\n\nJedlo si však netreba „odbehať“. Počíta sa celý deň a týždeň, takže to stačí zarátať a pokračovať normálne.`;
}

/** Čo sa dá spraviť z toho, čo má doma. */
export function fromPantry(ctx: CoachContext, hits: FoodHit[]): string {
  // čo človek nesmie, z toho sa nevarí, aj keď to má doma
  const diets = profileDiets(ctx), home = Array.from(new Set(hits.map(h => h.item.name))), ok = home.filter(n => fitsDiets(n, diets));
  const names = ok.length ? ok : home, all = norm(names.join(' '));
  const target = targetCalories(ctx), left = target ? target - dayTotals(ctx).calories : 600;
  const quick: string[] = [];
  // panvica podľa toho, čo doma naozaj má
  const pan = [/cibul/.test(all) ? 'cibuľa' : '', /papri/.test(all) ? 'paprika' : '', /mrkv/.test(all) ? 'mrkva' : '', /hrasok|hrach/.test(all) ? 'hrášok' : '', /kukuric/.test(all) ? 'kukurica' : '', /cuket/.test(all) ? 'cuketa' : '', /brokol/.test(all) ? 'brokolica' : ''].filter(Boolean).slice(0, 3);
  if (/kapust/.test(all) && /zemiak/.test(all)) quick.push('**Zemiaky s dusenou kapustou**: 250 g zemiakov uvar, kapustu nakrájaj a dus 15 minút na lyžičke oleja s cibuľou a rascou, približne 280 kcal, ľahké na žalúdok');
  if (/vajc/.test(all) && /\bryz/.test(all)) quick.push(`**Opekaná ryža s vajcom**: 200 g uvarenej ryže, 2 vajcia, lyžička oleja${pan.length ? `, ${pan.join(', ')}` : ''}, približne 460 kcal a 19 g bielkovín`);
  else if (/vajc/.test(all) && /zemiak/.test(all)) quick.push(`**Zemiaky s vajcom z panvice**: 250 g uvarených zemiakov, 2 vajcia, lyžička oleja${pan.length ? `, ${pan.join(', ')}` : ''}, približne 420 kcal a 19 g bielkovín`);
  if (/vajc/.test(all)) {
    const extra = [/cibul/.test(all) ? 'cibuľou' : '', /paradaj/.test(all) ? 'paradajkami' : '', /papri/.test(all) ? 'paprikou' : '', /sunk/.test(all) ? 'šunkou' : '', /syr/.test(all) ? 'syrom' : ''].filter(Boolean);
    quick.push(`**Praženica${extra.length ? ' s ' + extra.join(' a ') : ''}**: 3 vajcia, približne 280 kcal a 20 g bielkovín${/chlieb/.test(all) ? ', k tomu krajec chleba +125 kcal' : ''}`);
    if (/chlieb/.test(all)) quick.push('**Chlieb vo vajci**: 2 krajce a 2 vajcia na lyžičke oleja, približne 480 kcal a 21 g bielkovín');
    else quick.push('**Omeleta alebo vajcia na tvrdo**: 3 vajcia, približne 240 kcal a 21 g bielkovín');
  }
  const fruit = hits.find(h => /banan|jahod|jablk|hrusk|malin|cucoried|broskyn|marhul|mandarink|pomaranc|hrozn/.test(norm(h.item.name))), milky = hits.find(h => /^tvaroh|jogurt|cottage|skyr/.test(norm(h.item.name)) && names.includes(h.item.name));
  if (fruit && milky) {
    const g = 200, f = Math.max(120, fruit.item.piece || 0), sum = (k: 'kcal' | 'protein') => Math.round((milky.item[k] * g + fruit.item[k] * f) / 100);
    quick.unshift(`**${milky.item.name} a ${fruit.item.name.toLowerCase()} v miske**: 200 g a k tomu ${f} g ovocia, približne ${sum('kcal')} kcal a ${sum('protein')} g bielkovín`);
  }
  if (/kurac|morc/.test(all) && /ryz|zemiak|cestov/.test(all)) quick.push('**Všetko z jednej panvice**: mäso nakrájaj, opeč na lyžici oleja, pridaj zeleninu a podávaj s prílohou. Na porciu rátaj 150 g mäsa a 200 g hotovej prílohy, približne 500 kcal');
  if (/tuniak/.test(all)) quick.push('**Tuniakový šalát**: tuniak, zelenina a lyžica jogurtu alebo oleja, približne 300 kcal a 30 g bielkovín');
  const recipes = cookFrom(ctx, names, Math.max(300, Math.min(700, left)));
  const lines = ['🍳 **Z toho, čo máš doma**', '', ...quick.slice(0, 3).map(q => `  • ${q}`),
    ...recipes.slice(0, 3 - Math.min(2, quick.length)).map(r => `  • **${r.meal.name}** – ${r.meal.calories} kcal, bielkoviny ${r.meal.protein} g${r.missing.length ? ` (ešte treba: ${r.missing.map(m => m.toLowerCase()).join(', ')})` : ''}`)];
  if (lines.length === 2) {
    const low = names.map(n => n.replace(/ \(.*\)$/, '').toLowerCase());
    const bases = low.filter(n => /zemiak|ryz|cestovin|pohank|kuskus|bulgur|pseno|kaš|gnocchi/.test(norm(n))), has = /tvaroh|syr|mas|prsi|sunk|fazul|sosovic|cicer|tofu|ryb|losos|jogurt/.test(all);
    const rest = low.filter(n => !bases.includes(n));
    lines.push(`  • **${cap(low.slice(0, 3).join(' + '))}**: ${bases.length ? `${bases[0]} uvar domäkka` : 'priprav si prílohu, zemiaky alebo ryžu'}${rest.length ? `, ${rest.slice(0, 3).join(' a ')} podus na lyžici oleja s cibuľou, asi 10–15 minút` : ', potom opeč na lyžici oleja s cibuľou'}. Ochuť rascou alebo cesnakom.`);
    const more = [['vajce', 'Vajce'], ['tvaroh', 'Tvaroh'], ['syr', 'Syr'], ['strukoviny', 'Fazuľa / strukoviny'], ['tofu', 'Tofu']].filter(([, food]) => fitsDiets(food, diets)).map(([n]) => n).slice(0, 4);
    if (!has) lines.push(`  • Pridaj niečo s bielkovinami: ${more.slice(0, -1).join(', ')} alebo ${more[more.length - 1]}, zasýti ťa to na dlhšie.`);
  }
  if (target) lines.push('', left > 0 ? `Dnes ti ostáva ${left} kcal.` : 'Dnešný cieľ už máš naplnený, daj si radšej menšiu porciu.');
  lines.push('Nič som nezapísal. Keď to zješ, napíš mi, koľko toho bolo.');
  return lines.join('\n');
}

/** Suroviny, ktoré používateľ nechce: "bez rýb", "nemám rád tvaroh", "ryby neznášam", "okrem vajec". */
export function excludedFoods(text: string): string[] {
  const names = new Set<string>();
  const add = (part: string) => {
    findFoods(part.replace(/\b(?:bez|okrem|nie|ani)\b/g, ' ')).hits.forEach(h => names.add(h.item.name));
    const group = foodGroup(part);
    if (group) MEAT_FISH.filter(n => group.test(norm(n))).forEach(n => names.add(n));
    if (/vajc|vajec|vajic/.test(part)) names.add('Vajce');
    if (/orech|arasid/.test(part)) ['Orechy', 'Arašidové maslo'].forEach(n => names.add(n));
  };
  const after = /\b(?:bez|okrem|nechcem|neznasam|neoblub\w*|nemam rad|nemam rada|nejem|nemozem jest|nemozem|alergi\w* na|nemam doma|nemam)\s+([a-z ]{3,40})/g;
  const before = /([a-z]+(?: [a-z]+)?) (?:neznasam|nemam rad\w*|nejem|nechcem|nemusim|mi nechut\w*|nemam doma|nemozem)\b/g;
  let m: RegExpExecArray | null;
  while ((m = after.exec(text))) add(m[1]);
  while ((m = before.exec(text))) add(m[1]);
  return Array.from(names);
}
const MEAT_FISH = ['Ryba', 'Losos', 'Tuniak', 'Treska', 'Krevety', 'Kuracie prsia', 'Morčacie mäso', 'Hovädzie mäso', 'Bravčové mäso', 'Mleté mäso', 'Šunka', 'Hovädzí steak', 'Kuracie mäso', 'Slanina'];

export interface Suggestion { text: string; seen: string[]; meals?: Memory['meals']; }

export function mealSuggestion(ctx: CoachContext, text: string, seen: string[] = []): Suggestion {
  const type = parseMealType(text) || mealByHour(ctx.now.getHours());
  const target = targetCalories(ctx);
  const t = dayTotals(ctx);
  const left = target ? target - t.calories : 0;
  const share: Record<MealType, number> = { breakfast: 0.26, lunch: 0.36, dinner: 0.28, snack: 0.11 };
  const cap = /\b(do|max|maximalne|najviac|okolo|pod|cca|priblizne|zhruba) (?:asi )?(\d{3,4}|\d{2}(?= ?(?:kcal|kal)))(?: ?(?:kcal|kalori\w*|kal))?\b/.exec(text);
  const hard = cap && /^(?:do|max|maximalne|najviac|pod)$/.test(cap[1]) ? +cap[2] : 0;
  const least = /\b(?:aspon|min\w*|nad|viac ako|okolo|s) (\d{2,3}) ?g(?:ram\w*)? (?:bielkovin|protein)\w*/.exec(text);
  const lighter = /\blahs|\blahk|\bmenej kalori|\bmensi/.test(text) ? 0.7 : 1;
  const budget = cap ? Math.round(+cap[2] * (hard ? 0.93 : 1)) : target ? Math.round(Math.max(150, Math.min(left, target * share[type] * 1.15)) * lighter) : Math.round(500 * lighter);
  // lacné jedlo nestojí na lososovi ani avokáde
  const options = parseMenuOptions(text, ctx, excludedFoods(/\blacn|\busetr|\bza par eur/.test(text) ? `${text} ; bez lososa ; bez avokada ; bez mozzarelly ; bez hovadzieho ; bez kreviet` : text));
  // "niečo na večeru s kuracím": chce to v tom mať
  const wish = /\b(?:s|so|z|zo) (?!cim|tym|toho|coho)(\w+(?: \w+)?)/.exec(text.split(' ; ')[0]), include = wish ? findFoods(wish[1]).hits.map(h => h.item.name).filter(n => !(options.exclude || []).includes(n)) : [];
  const meals = suggestMeals(ctx, type, budget, 3, { ...options, avoid: seen, ...(hard ? { maxKcal: hard } : {}), ...(least ? { minProtein: +least[1] } : {}), ...(include.length ? { include } : {}) });
  const lines = [`🍽️ **Tipy na ${MEAL_SK_ACC[type]}**`];
  if (cap) {
    lines.push(`Porcie sú ${hard ? `do ${hard}` : `približne na ${budget}`} kcal${least ? ` a hľadal som aspoň ${least[1]} g bielkovín` : ''}.${target ? left > 0 ? ` Dnes ti ostáva ${left} kcal.` : ' Dnešný cieľ už máš naplnený.' : ''}`);
  } else if (target) {
    lines.push(left > 0 ? `Dnes ti ostáva ${left} kcal, porcie som nastavil približne na ${budget} kcal.` : 'Dnešný cieľ už máš naplnený, preto sú porcie menšie.');
  }
  lines.push('');
  if (!meals.length && hard) return { text: `Do ${hard} kcal nemám recept, ktorý by ti sedel. Skús trochu vyšší limit, alebo si daj niečo malé: ${fitsDiets('Tvaroh', profileDiets(ctx)) ? 'biely jogurt či cottage so zeleninou' : 'zeleninu s hummusom'}, prípadne kus ovocia.`, seen };
  if (!meals.length) return { text: 'Nemám recept, ktorý by sedel so všetkým, čo vynechávaš, a nechcem ti navrhnúť niečo, čo nesmieš. Napíš mi, čo máš doma, napríklad „mám ryžu, kura a papriku“, a poskladáme z toho jedlo.', seen };
  if (meals.every(m => seen.includes(m.name))) lines.push('Ďalšie nové recepty, ktoré by ti sedeli, už nemám, preto opakujem tie, čo už padli. Napíš mi, čo máš doma, a poskladám ti z toho niečo iné.', '');
  if (include.length && !meals.some(m => m.ingredients.some(i => include.some(n => norm(i.name).split(' ')[0].slice(0, 5) === norm(n).split(' ')[0].slice(0, 5))))) lines.push(`S tým, čo si chcel (${include.join(', ').toLowerCase()}), recept nemám, toto je najbližšie:`, '');
  if (least && meals.every(m => m.protein < +least[1])) lines.push(`Toľko bielkovín sa do takého limitu nezmestí, tieto ich majú najviac:`, '');
  meals.forEach(meal => {
    lines.push(`**${meal.name}** – ${meal.calories} kcal, bielkoviny ${meal.protein} g`);
    lines.push(`  • ${meal.ingredients.map(ingredientText).join(', ')}`);
  });
  lines.push('', 'Keď si niečo z toho dáš, napíš mi to a zapíšem ti to. Ak ti niečo nesedí, napíš napríklad „bez rýb“ alebo „daj iné“.');
  return { text: lines.join('\n'), seen: [...seen, ...meals.map(m => m.name)], meals: meals.map(m => ({ name: m.name, type: m.type, kcal: m.calories, protein: m.protein, foods: m.ingredients.map(i => `${i.name} (${i.amount} ${i.unit})`) })) };
}

/** Kruhový tréning bez náčinia na toľko minút, koľko používateľ má. */
export function homeSession(ctx: CoachContext, minutes: number): string {
  const total = Math.max(8, Math.min(60, Math.round(minutes)));
  const rounds = Math.max(1, Math.round((total - 5) / 5));
  const kcal = Math.round(5 * (currentWeight(ctx) || 75) * total / 60);
  return [
    `🏠 **Domáci tréning bez náčinia na ${total} minút**`, '',
    '**Rozcvička, 3 min**', '  • pochod na mieste, krúženie ramien a bokov, 10 pomalých drepov', '',
    `**${rounds} ${rounds === 1 ? 'kolo' : rounds < 5 ? 'kolá' : 'kôl'}, medzi kolami minúta pauzy**`,
    '  • Drepy: 12 – 15×', '  • Kliky (pokojne o stenu alebo na kolenách): 8 – 12×', '  • Výpady: 8× na každú nohu',
    '  • Mostík na zadok: 12 – 15×', '  • Plank: 20 – 40 sekúnd', '',
    '**Na záver 2 min**', '  • ponaťahuj stehná, prsia a chrbát', '',
    `Spáliš približne ${kcal} kcal. Bolieť ťa pri tom nič nemá, ak áno, cvik vynechaj. Keď skončíš, napíš „cvičil som ${total} minút“ a zapíšem to.`
  ].join('\n');
}
