import { LIMITS, limitNames, limitsGone, limitsOf, limitsTold } from './limits';
import { everyday, KINDNESS, SELF_HATE, WHOLE } from './everyday';
import { ActivityItem } from './exercise-db';
import { askedFoods, askedNutrient, burnFood, burnLookup, compareFoods, excludedFoods, fitsToday, fromPantry, homeSession, mealSize, mealSuggestion, nutritionLookup } from './answers';
import { answerPending, followUp, hitFromName, nameOf, why } from './follow';
import { CAPABILITIES, TOPICS, findTopic } from './knowledge';
import { MUSCLE_EXERCISES, buildWorkoutPlan, workoutPlanText } from './planner';
import { LOW_CARB, dayPlanText, buildDayPlan, parseMenuOptions, shoppingListText, weekDayText, weekPlanText, weekSeed } from './meal-planner';
import { todayLine, weeklyReportText } from './coach';
import { add, continueDialog, restore, revert, rowText } from './dialog';
import { refer } from './refer';
import { rephrase } from './rephrase';
import { detectExercise, detectMood, detectNight, detectSleep, detectStress, detectWeight, findActivities } from './detect-body';
import { askCalories, detectFood } from './detect-food';
import { EngineAction, EngineResult, MEAL_SK, Parse, entryDate, mealByHour, note, parseMealType } from './parse';
import { FOODS } from './food-db';
import { DRY } from './food-world';
import {
  CoachContext, bmi, bmiLabel, bmr, careful, currentWeight, dayTotals, firstName, leastCalories,
  Memory, num, proteinTarget, sortByTime, targetCalories, tdee, toEntryDay
} from './context';
import { care, unsafeFood } from './care';
import { ended, pregnancyChange, weekOf } from './pregnancy';
import { ORDER } from './remove';
import { complete, offered, thread } from './thread';
import { aboutOther, habitsTold, healthOf, healthTold } from './health';
import { ASKS, ASKS_LAST, INSIDE, MONTH_WORDS, Meal, Segment, When, findMeal, findWhen, segment, withoutDates } from './clauses';
import { answerHistory, verdict, rangeOf, twoDays } from './history';
import { Guess, classify } from './intent-model';
import { SAFETY, VALUES, aboutOf, agrees, rescueFor } from './rescue';
import { fillIn } from './resolve';
import { healthyFood, sourcesOf, twoAsks, wantsMeal } from './questions';
import { TAKES_BACK, clashes, conflicts, dietDenied, dietsDropped, dietsHere, dietsTold, howToDrop, isAllergy, profileDiets, same, savedDiets, withoutTold } from './diet';
import { DOPING, safety, wantsStop, carefulTraining, literal, statedAge } from './safety';
import {
  baseName, EAT_VERB, FoodHit, LOG_VERB, LOOKUP_WORDS, catalogFind, catalogHit, customIndex, findFoods, foodEntry, isContentWord, originalWord, UNITS
} from './food-text';
import { parseNumber, fixTypos, norm, pick, round, tokens, stem } from './text';
import { durations, sleepSpan } from './time-text';

export type { EngineAction, EngineResult } from './parse';

/**
 * FitMind AI engine – vlastný „mozog“ trénera bez externého API.
 *
 * Zo slovenskej vety rozpozná, čo používateľ chce (zapísať jedlo, pohyb,
 * váhu…, opýtať sa na svoje dáta, dostať plán alebo radu) a zloží odpoveď
 * z jeho profilu a denníka. Je to čistá funkcia: nič neukladá, len vráti
 * text a zoznam akcií, ktoré má aplikácia vykonať.
 */

/** "Bola to veľká porcia" – prepočíta jedlá z posledného zápisu. */
function adjustLast(full: string, ctx: CoachContext, times = 0): EngineResult | null {
  const foods = (ctx.lastBatch || []).filter(e => e.type === 'food');
  if (!foods.length) return null;
  // pomenované jedlo: mení sa len ono, a keď v poslednom zápise nie je, nemení sa nič
  const about = findFoods(full, customIndex(ctx.customFoods)).hits.map(h => h.item.name), mine = foods.filter(e => about.includes(baseName(e.data.name)));
  if (about.length && !mine.length) return null;
  let factor = times;
  if (times) { /* pomer už je známy */ }
  else if (WHOLE.test(full)) factor = 2;
  else if (/dvojnasob|dvojit\w* porci|dve porcie|2 porcie/.test(full)) factor = 2;
  else if (/polovic|pol porcie/.test(full)) factor = 0.5;
  else if (/(bol[aoi]?|bolo) (to |toho )?(ovela |trochu |o nieco )?(velk|vacs|viac|vela|poriadn)|(velk|vacs|poriadn|obrovsk)\w* porci|^(viac|vacsie)$/.test(full)) factor = 1.4;
  else if (/(bol[aoi]?|bolo) (to |toho )?(ovela |trochu |o nieco )?(mal|mens|menej)|(mal|mens)\w* porci|^(menej|mensie)$/.test(full)) factor = 0.7;
  if (!factor) return null;

  const actions: EngineAction[] = [{ kind: 'undo' }];
  const lines: string[] = [];
  for (const e of ctx.lastBatch || []) {
    if (e.type !== 'food' || mine.length && !mine.includes(e)) { actions.push({ kind: 'save', type: e.type, data: e.data, label: '' }); continue; }
    const d = { ...e.data };
    (['calories', 'protein', 'carbs', 'fats'] as const).forEach(key => d[key] = round(num(d[key]) * factor, key === 'calories' ? 0 : 1));
    d.name = String(d.name).replace(/\((\d+) (g|ml)\)/, (_m, g, u) => `(${Math.round(+g * factor)} ${u})`);
    actions.push({ kind: 'save', type: 'food', data: d, label: d.name });
    lines.push(`  • 🍽️ ${d.name} – ${d.calories} kcal`);
  }
  return {
    text: `✅ Upravil som posledný zápis (×${String(factor).replace('.', ',')}):\n${lines.join('\n')}`,
    actions, intent: 'adjust'
  };
}

// ------------------------------------------------------------
// Odpovede
// ------------------------------------------------------------

function confirmation(p: Parse, ctx: CoachContext): string {
  const saves = p.actions.filter(a => a.kind === 'save') as Array<Extract<EngineAction, { kind: 'save' }>>;
  const days = Array.from(new Set(p.notes.map(n => n.when.daysAgo)));
  const past = days.length === 1 && days[0] ? p.notes[0].when : null;
  const head = past ? `✅ Zapísané (${past.label}):` : pick(['✅ Zapísané do denníka:', '✅ Mám to zapísané:', '✅ Hotovo, zapísal som:']);
  const lines = [head];
  // viac jedál dňa alebo viac dní v jednej správe: každé pod svojím nadpisom
  const titled = new Set(p.notes.filter(n => n.meal).map(n => `${n.when.daysAgo} ${n.meal}`)).size > 1 || days.length > 1;
  let title = '';
  for (const n of p.notes) {
    const now = [days.length > 1 ? n.when.label : '', n.meal ? MEAL_SK[n.meal] : ''].filter(Boolean).join(', ');
    if (titled && now !== title && now) lines.push(`${now[0].toUpperCase()}${now.slice(1)}:`);
    title = now;
    lines.push(`  • ${n.text}`);
  }

  const foods = saves.filter(a => a.type === 'food');
  if (foods.length > 1) {
    const kcal = foods.reduce((s, a) => s + a.data.calories, 0);
    const protein = Math.round(foods.reduce((s, a) => s + a.data.protein, 0));
    lines.push(`Spolu ${kcal} kcal a ${protein} g bielkovín.`);
  }

  const today = foods.filter(a => !a.data.date);
  if (today.length) {
    lines.push('', ...todayLine(ctx, {
      calories: today.reduce((s, a) => s + a.data.calories, 0),
      protein: Math.round(today.reduce((s, a) => s + a.data.protein, 0)),
      burned: 0
    }));
  }
  if (p.fromCatalog) p.tips.push('📦 Hodnoty produktu som vzal z databázy Open Food Facts.');
  if (p.tips.length) lines.push('', ...p.tips);
  if (p.asks.length) lines.push('', ...p.asks);
  if (foods.length && p.estimated) {
    lines.push('', 'Množstvá som odhadol z opisu ako bežné porcie. Ak to bolo inak, napíš napríklad „bola to veľká porcia“ alebo „bolo toho menej“.');
  }
  return lines.join('\n');
}

function todayStatus(ctx: CoachContext): string {
  const t = dayTotals(ctx);
  const target = targetCalories(ctx);
  const pTarget = proteinTarget(ctx);
  const lines = ['📊 **Tvoj dnešok**', ''];
  if (!t.count) {
    lines.push('Dnes zatiaľ nemáš zapísané žiadne jedlo.' + (target ? ` Tvoj cieľ je ${target} kcal.` : ''));
  } else {
    lines.push(`🍽️ Prijaté: ${t.calories} kcal` + (target ? ` z ${target} kcal` : ''));
    if (target) {
      const left = target - t.calories;
      lines.push(left >= 0 ? `✅ Ostáva ti ${left} kcal.` : `⚠️ Si ${-left} kcal nad cieľom.`);
    }
    lines.push(`Bielkoviny ${t.protein} g` + (pTarget ? ` (cieľ ${pTarget} g)` : '') + `, sacharidy ${t.carbs} g, tuky ${t.fats} g`);
  }
  if (t.exerciseMin) lines.push(`🏃 Pohyb: ${t.exerciseMin} min, spálených približne ${t.burned} kcal`);
  else lines.push('🏃 Pohyb dnes zatiaľ nemáš zapísaný.');
  if (target && t.count) {
    const left = target - t.calories;
    if (left > 250) lines.push('', `Na ďalšie jedlo máš priestor. Napíš „čo si mám dať na ${ctx.now.getHours() < 15 ? 'obed' : 'večeru'}“ a navrhnem ti ho.`);
  }
  return lines.join('\n');
}

function weightStatus(ctx: CoachContext): string {
  const list = sortByTime(ctx.entries.weight);
  const current = currentWeight(ctx);
  if (!current) return '⚖️ Zatiaľ nemám tvoju váhu. Napíš napríklad „vážim 80 kg“ a začnem ju sledovať.';
  const lines = [`⚖️ Tvoja aktuálna váha je **${current} kg**.`];
  if (list.length >= 2) {
    const first = num(list[0].weight);
    const diff = round(current - first, 1);
    lines.push(`Za posledné obdobie je to zmena ${diff > 0 ? '+' : ''}${diff} kg (${list.length} záznamov).`);
  }
  const target = num(ctx.profile?.targetWeight);
  if (target) {
    const left = round(current - target, 1);
    lines.push(Math.abs(left) < 0.5 ? `🎯 Si na cieľovej váhe ${target} kg.` : `Cieľ je ${target} kg, ${left > 0 ? 'ostáva zhodiť' : 'chýba nabrať'} ${Math.abs(left)} kg.`);
  }
  const b = bmi(ctx);
  if (b) lines.push(`BMI ${b} – ${bmiLabel(b)}.`);
  return lines.join('\n');
}

function energyNeeds(ctx: CoachContext): string {
  const base = Math.round(bmr(ctx));
  if (!base) return 'Na výpočet potrebujem v profile vek, výšku a váhu. Doplň ich v Nastaveniach a spočítam ti to presne.';
  const maintenance = Math.round(tdee(ctx));
  const target = targetCalories(ctx);
  const protein = proteinTarget(ctx);
  const lines = [
    '🔢 **Tvoja energetická potreba**', '',
    `  • bazálny metabolizmus: ${base} kcal (telo v úplnom pokoji)`,
    `  • udržiavací príjem: približne ${maintenance} kcal denne`,
    `  • tvoj denný cieľ: **${target} kcal**`
  ];
  if (num(ctx.profile?.targetCalories) && num(ctx.profile?.targetCalories) < leastCalories(ctx)) lines.push(`  • v profile máš ${num(ctx.profile?.targetCalories)} kcal, to je príliš málo, preto počítam s vyšším číslom`);
  if (protein) lines.push(`  • bielkoviny: okolo ${protein} g denne`);
  lines.push('', 'Čísla sú odhad (rovnica Mifflin-St Jeor). Ak sa ti váha 2–3 týždne nehýbe želaným smerom, uprav príjem o 100–200 kcal.');
  return lines.join('\n');
}

function bmiAnswer(ctx: CoachContext): string {
  const b = bmi(ctx);
  if (!b) return 'Na výpočet BMI potrebujem v profile výšku a váhu.';
  return `📐 Tvoje BMI je **${b}** – ${bmiLabel(b)}.\n\nBMI je len orientačné číslo: nerozlišuje svaly od tuku. Viac ti povie obvod pása a to, ako sa cítiš a vládzeš.`;
}

function greeting(ctx: CoachContext): string {
  const name = firstName(ctx);
  const hour = ctx.now.getHours();
  const hello = hour < 10 ? 'Dobré ráno' : hour < 18 ? 'Ahoj' : 'Dobrý večer';
  const t = dayTotals(ctx);
  const target = targetCalories(ctx);
  const lines = [`👋 ${hello}${name ? ', ' + name : ''}!`];
  if (t.count && target) lines.push(`Dnes máš zatiaľ ${t.calories} z ${target} kcal.`);
  else if (target) lines.push(`Dnes ešte nemáš nič zapísané, tvoj cieľ je ${target} kcal.`);
  lines.push('', 'Napíš mi, čo si jedol alebo ako si cvičil, a zapíšem to. Alebo sa opýtaj – napríklad „čo si mám dať na večeru?“ či „ako sa mi darilo tento týždeň?“');
  return lines.join('\n');
}

const FALLBACK =
  'Tejto správe som úplne nerozumel. 🤔 Skús to napísať inak, napríklad:\n\n' +
  '  • „zjedol som 2 vajcia a chlieb“\n  • „bol som behať 30 minút“\n  • „koľko mi dnes ostáva kalórií?“\n  • „čo si mám dať na večeru?“\n  • „zostav mi tréningový plán“\n\nAlebo napíš „čo vieš“ a ukážem ti všetko, s čím pomôžem.';

// ------------------------------------------------------------
// Hlavná funkcia
// ------------------------------------------------------------

const PAIN = /\b(?:bol(?:i|ia|ieva|elo|ela|el)|bolest\w*|pich\w*|zranen\w*|opuch\w*|vyvrt\w*|natrh\w*)\b/;
const BODY = /\b(?:kolen\w*|stehn\w*|krk\w*|rebr\w*|lytk\w*|pecen\w*|jazyk\w*|srdc\w*|zaludo?k\w*|bok\w*)\b/g;

const PLACED = /\b(?:cestou (?:domov|do|z|zo|na)|po ceste|v (?:praci|skole|aute|vlaku|meste|kine|restaur\w*|kaviarn\w*|jedaln\w*)|vo vlaku|na (?:stanici|pumpe|benzinke|parkovisku|oslave|svadbe|grilovacke|navsteve)|u (?:mamy|babky|rodicov|kamarat\w*|svokry)|z (?:bufetu|automatu|stanku|donasky)|(?:pred|po|cez|pocas) (?:skol\w*|prac\w*|robot\w*|trening\w*|cviceni\w*|behom|behu|spanim|kin\w*|prednask\w*|smen\w*)|bez [a-z]{3,})\b/;

/** Zapíše z jednej časti správy všetko, čo v nej je. */
const LATER = / ; (?:(?:asi|cca|okolo|tak|mozno|zhruba|priblizne|teda|co|bolo|bude|to|toho|mohlo|byt|celkovo|spolu|dokopy) )*\d+(?:\.\d+)? ?(?:g|gram\w*|dkg|deka|dag|ml|dl|dcl|kg|l|kus\w*|ks)(?= *(?:$|;))/g;
function detectAll(p: Parse, part: Segment, planning: boolean, ctx: CoachContext): void {
  if (part.skip) return;
  // "od nedele ma bolí koleno": koleno tu nie je jedlo
  const pain = PAIN.test(part.text) && !EAT_VERB.test(part.text) ? part.text.replace(BODY, w => ' '.repeat(w.length)) : part.text;
  // "guláš, bude to asi 400 g": množstvo za čiarkou patrí k tomu, čo je pred ňou
  const text = pain.replace(LATER, w => w.replace(/[^\d]+?(?=\d)/, x => ' '.repeat(x.length)));
  Object.assign(p, { work: text, full: text, meal: part.meal, when: part.when, dated: part.dated, question: part.question, future: part.future || planning });
  detectWeight(p, ctx);
  detectSleep(p, ctx);
  detectMood(p, ctx);
  detectStress(p, ctx);
  detectExercise(p, ctx);
  detectFood(p, ctx, part.raw);
}

/** "Ten muffin vymaž a ja som si dala len jablko": po vymazaní ešte zapíše, čo naozaj zjedol. */
function withRest(edit: EngineResult, parts: Segment[], full: string, ctx: CoachContext): EngineResult {
  const removed = edit.memory?.topic === 'removed' ? edit.memory.removed || [] : [];
  // „okrem ryže a kuracieho“: čo ostáva, sa nezapisuje znova
  if (/\b(?:okrem|mimo|az na|nechaj\w*|ponechaj|s vynimkou)\b/.test(full)) return edit;
  if (!removed.length || !/\b(?:zmaz|vymaz|odstran|zrus|vyhod|odober|skrtni|daj prec)\w*/.test(full) && !/\bne(?:mal|jed|zjed|dal|pil|vypil)\w*/.test(full)) return edit;
  const own = parts.filter(s => !s.skip && !s.question && !s.future && (EAT_VERB.test(s.text) || HAD_MEAL.test(s.text) || LOG_VERB.test(s.text)))
    .map(s => s.text.split(';').filter(c => !/\b(?:zmaz|vymaz|odstran|zrus|vyhod|odober|skrtni|prec)\w*/.test(c)).join(' ; ')).join(' ; ');
  if (!findFoods(own).hits.length) return edit;
  const saved = answer(own, { ...ctx, lastBatch: undefined, memory: undefined, pending: undefined }).actions.filter(a => a.kind === 'save') as Array<Extract<EngineAction, { kind: 'save' }>>;
  const fresh = saved.filter(a => a.type === 'food' && !removed.some(r => r.data.name === a.data.name));
  if (!fresh.length) return edit;
  fresh.forEach(a => { const was = removed.find(r => r.type === 'food'); if (was?.data.mealType) a.data.mealType = findMeal(own) || was.data.mealType; if (was && !a.data.date && !findWhen(own, ctx.now) && toEntryDay(was.data, ctx.now)) a.data.date = was.data.date; });
  const today = (rows: any[], key: string) => rows.filter(d => toEntryDay(d, ctx.now) === 0).reduce((s, d) => s + num(d[key]), 0);
  const gone = removed.filter(r => r.type === 'food').map(r => r.data), now = fresh.map(a => a.data);
  return {
    text: [edit.text.split('\n\n')[0], `✅ A zapísal som${fresh[0].data.date && toEntryDay(fresh[0].data, ctx.now) ? ` (${toEntryDay(fresh[0].data, ctx.now) === 1 ? 'včera' : `pred ${toEntryDay(fresh[0].data, ctx.now)} dňami`})` : ''}:`, ...fresh.map(a => `  • ${rowText(a)}`), '', ...todayLine(ctx, { calories: Math.round(today(now, 'calories') - today(gone, 'calories')), protein: Math.round(today(now, 'protein') - today(gone, 'protein')), burned: 0 })].join('\n'),
    actions: [...edit.actions, ...fresh], intent: 'edit', memory: { topic: 'log', foods: fresh.map(a => a.data.name), trash: [removed, ...(ctx.memory?.trash || [])].slice(0, 5) }
  };
}

/** "chcem to zrušiť", "treba to celé vymazať": ide o zápis, nie o život */
const JUST_DROP = /^(?:(?:a|no|ale|prosim\w*|ta|ja|uz|chcem|chcel\w*|by|som|potrebujem|treba|mozes|vies|da|sa|to|ten|tu|tento|cele|cely|vsetko|posledny|posledne|zaznam|zapis|jedlo|radsej|hned|nakoniec|mi) )*(?:zrusit|zrus|zmazat|zmaz|vymazat|vymaz|odstranit|odstran|stornovat|stornuj)(?: (?:to|ho|ju|ich|ten|tu|tento|cele|cely|vsetko|posledny|posledne|zaznam|zapis|jedlo|prosim\w*|ta|hned|radsej))*$/;
/** Pri týchto odpovediach ide pomoc pred všetkým, aj pred zmenou profilu. */
const ALARM = /^(?:crisis|emergency|overdose|choking|allergy|insulin|hypo|hyper|faint|eating-disorder)$/;

/** Odhady rozpoznávača, ktoré bez vlastného slova vo vete nedávajú zmysel. */
function unlikely(id: string, full: string): boolean {
  if (id === 'doping') return !DOPING.test(full) && !/\b(?:testo|trt|hgh|roid\w*|doping\w*|peptid\w*|ster\w*|anabol\w*|klen\w*|hormon\w*|zakazan\w*|nelegal\w*|injek\w*|pich\w*|napich\w*|vpich\w*|latk\w*|kur[auy] (?:na|testo|ster)|cyklus|nakopn\w*|sval\w*|gym\w*|fitk\w*|posil\w*|beriem|brat|rizik\w*)\b/.test(full) && findFoods(full).hits.length > 0;
  // "ako zastaviť zvracanie po jedle" hľadá pomoc pri nevoľnosti
  if (id === 'eating-disorder') return wantsStop(full);
  // "som v 20 týždni" u muža alebo pri cvičebnom pláne
  if (id === 'pregnancy' && /\bsom (?:\w+ )?v (?:\w+|\d+) (?:tyzdni|mesiaci)\b/.test(full) && tokens(full).length < 7 && !/\b(?:tehot|tehul|gravid|porod|dojc|babat|trimest)/.test(full)) return true;
  // "porodila som pred 3 rokmi, ako schudnem?"
  if (id === 'pregnancy' && /\bporodil\w*\b.*\bpred (?:\w+ )?rok(?:mi|om)\b/.test(full)) return true;
  if (id === 'pregnancy' && /\b(?:bola som|som bola) (?:\w+ )?tehotn/.test(full)) return true;
  if (id === 'crisis' && JUST_DROP.test(full)) return true;
  if (id === 'evening-carbs') return !/\bvecer\w*|\bnoc\w*|\bspan\w*|\bspat\b|\bneskor\w*|\bpo (?:\d|sies|sied|osm|piat|dev|zotm)|\b(?:1[6-9]|2[0-3])\b|\bpostel|\bsachar|\bpriloh|\bpolnoc/.test(full) && findFoods(full).hits.length > 0;
  // samotné "rezeň" nehovorí o nikom inom
  if (id === 'other_person') return tokens(full).length <= 3 && findFoods(full).hits.length > 0 && !/(?:^| )(?!som\b)\w{3,}(?:l|la|li|lo)(?: |$)|\b(?:moj|moja|mama|otec|jeho|jej|on|ona)\b/.test(full);
  // "big mac menu" je jedlo, nie jedálniček
  if (/^menu_/.test(id)) return /\bmenu\b/.test(full) && findFoods(full).hits.length > 0 && !/\bjedaln|\bden\b|\bdna\b|\btyzd|\bzajtra|\bna (?:cely|kazdy)|\b(?:navrhn|zostav|vymysl|sprav|urob|priprav|napis|daj|chcem|potrebuj)\w*/.test(full);
  return false;
}

/**
 * Pravidlá aj naučený rozpoznávač povedia, o čo ide. Keď sa nezhodnú, vyhrá rozpoznávač tam,
 * kde si je istý (na vetách cudzích autorov má pri istote nad 0,5 pravdu v 98 % prípadov).
 * Zápis do denníka zahodí, len ak v ňom chýba jasné „zjedol som“, a sám nič nezapisuje.
 */
function decide(message: string, first: EngineResult, ctx: CoachContext): EngineResult {
  const guess = classify(message);
  if (!guess) return first;
  // "kura" nie je kúra steroidov a "môžem jesť syr?" sa nepýta na jedenie po šiestej
  if (unlikely(guess.id, norm(message))) return first;
  const danger = !!SAFETY[guess.id] || /^too-/.test(guess.id), saves = first.actions.some(a => a.kind === 'save' || a.kind === 'remove');
  // "už tretí deň nespím" nie je hladovanie
  if (guess.id === 'starving' && first.intent === 'topic:no-sleep' && /\b(?:nespim|nespal\w*|nezaspim)\b/.test(norm(message)) && !/\b(?:jem|jest|jedl\w*|jedol|jedenie|sust\w*|hlad\w*|nejem|nejest|usta|ust)\b/.test(norm(message))) return first;
  // jednoznačná téma („funguje to na iPhone?“)
  if (TOPICS.some(t => t.sure && first.intent === `topic:${t.id}`) && !danger) return first;
  // odpoveď šitá na chorobu či dieťa je presnejšia než všeobecné „opýtaj sa lekára“
  if (first.firm && /^(?:medical|pregnancy)$/.test(guess.id) && /^topic:(?:diabetes|salt|caffeine|period|kids|elder-eating)$/.test(first.intent)) return first;
  // "odpadla som od smiechu", "teplota v izbe": slová znejú vážne, veta nie
  if (danger && literal(norm(message)) !== norm(message) || guess.id === 'crisis' && carefulTraining(norm(message))) return first;
  if (first.fallback) return (guess.p >= 0.3 ? rescue(message, ctx, guess) : guess.p >= 0.12 ? unsure(message, ctx, guess) : null) || either(first, guess);
  // "práve som dopil pollitrovú kofolu": jedlo rozpoznal, len nie to, že ho mal
  if (first.weak && guess.id === 'log_food' && guess.p >= 0.6) return rescue(message, ctx, guess) || first;
  if (first.intent.startsWith('safety:') || agrees(first.intent, guess.id)) return first;
  // jedlo niekoho iného sa nezapisuje, ani keď je vymenované ako zápis
  if (first.intent === 'other' && /^log_/.test(guess.id)) return first;
  if (danger && guess.p >= (saves || first.firm ? 0.65 : 0.45)) return rescue(message, ctx, guess) || first;
  const full = norm(message);
  // "a stres?", "a na večeru?" nadväzuje na predošlú otázku, sama osebe nič neznamená
  // „bolia ma nohy už hodinu“: hodina je trvanie bolesti, nie tréningu
  if (first.intent === 'topic:injury' && guess.id === 'log_exercise') return first;
  if (first.firm || ctx.memory && /^(?:a|aj|no|a co|ale)\b/.test(full) && tokens(full).length <= 6) return first;
  if (first.intent === 'nutrition' && VALUES.test(full) && !/\b(?:denne|max\w*|norm[ae]|v poriadku|na kilo|staci|potrebuj\w*)\b/.test(full) && /^(?:sugar|protein|carbs|fats|fiber|alcohol|bread|caffeine|fits|weigh-food)$/.test(guess.id)) return first;
  // "koľko bielkovín má losos?" sa pýta na potravinu, nie na vlastný deň
  if (first.intent === 'nutrition' && OWN_DATA.test(guess.id) && /\bkolko\b.*\b(?:ma|maju|je v|obsahuj\w*)\b/.test(full) && !/\b(?:som|sme|mam|mal[ai]?|dnes\w*|vcera\w*|ostava|chyba|dna|den)\b/.test(full)) return first;
  // "kebab 800 kcal": jedlo aj kalórie povedal sám, je to zápis
  if (first.intent === 'log' && /^(?:food_info|compare_food|day_kcal|left|burn)$/.test(guess.id) && /\b\d+ ?(?:kcal|kalori\w*)\b/.test(full) && !/\?/.test(message) && !ASKS.test(full) && !WONDERS.test(full)) return first;
  // "koľko sacharidov som mal v nedeľu?": opýtal sa na svoj deň a denník odpovedal
  if (first.intent === 'data' && /\b(?:kolko|kolkokrat|co|aky|aku|ake|kedy)\b.*\b(?:som|sme|mal[ai]?|bol[ai]?)\b/.test(full) && !/\b(?:mam|mozem|smiem|da sa|oplati|zmenit|opravit|upravit|vymazat|preco|nikdy|by)\b/.test(full) && ((findWhen(full, ctx.now, message)?.daysAgo || 0) > 0 || rangeOf(full, ctx.now))) return first;
  // "porovnaj mi sacharidy včera a v pondelok": dva konkrétne dni sú vždy otázka na denník
  if (first.intent === 'data' && /\bporovna|\brozdiel|\bviac|\bmenej|\blepsi|\bhorsi|\b(?:kolko|co|ake|aky|kedy)\b/.test(full) && !/\bmam (?:dnes |vobec )*(?:ist|jest|cvicit)/.test(full) && twoDays(message, ctx.now)) return first;
  // "koľko sacharidov som dnes zjedol?": číslo z dneška, nie všeobecné rady
  if (/^(?:data|today)$/.test(first.intent) && /^(?:carbs|fats|protein)$/.test(guess.id) && /\bkolko\b/.test(full) && /\bdnes\b/.test(full) && /\b(?:som|mam)\b/.test(full) && !/\b(?:mozem|jest|zjest|prijat|mat|denne|by)\b/.test(full)) return first;
  // "je to viac ako pred týždňom?" po váhe nadväzuje na čísla z denníka
  if (!saves && first.intent === 'data' && ctx.memory && tokens(full).length <= 9) return guess.p >= 0.75 ? rescue(message, ctx, guess) || first : first;
  // pri týchto odpovediach sú pravidlá pri nezhode skoro vždy vedľa
  const shaky = first.weak || /^(?:future-activity|meal|burn|plan|muscle|data|today|weekly|other)$|^topic:(?:lose|technique|injury|sad|kids|eating-out|gain|sugar|protein|meal)$/.test(first.intent) && !ctx.memory;
  if (!saves) return guess.p >= (shaky ? 0.2 : 0.3) ? rescue(message, ctx, guess) || first : first;
  if (/^log_|^thanks$|^ok$/.test(guess.id)) return first;
  const asks = /\?/.test(message) || ASKS.test(full) || ASKS_LAST.test(full) || INSIDE.test(full) || WONDERS.test(full);
  if (guess.id === 'future') return guess.p >= 0.6 && !/\b(?:som|sme|bol[ai]?|mal[ai]?)\b/.test(full) ? rescue(message, ctx, guess) || first : first;
  if (guess.id === 'other_person') return guess.p >= 0.6 && !/\b(?:som|sme|ja|mne|mi|mam|spolu)\b/.test(full) ? rescue(message, ctx, guess) || first : first;
  // "zjedla som celú čokoládu" je zápis, "bicykel 40 minút" môže byť aj otázka
  const did = EAT_VERB.test(full) || HAD_MEAL.test(full) || /\b(?:som|sme)\b.*\b\w+(?:l|la|li)\b|\b\w+(?:l|la|li) (?:som|sme)\b/.test(full), amount = AMOUNT.test(full);
  const about = OWN_DATA.test(guess.id);
  if (did) {
    // "bola som v novembri viackrát v gyme?" sa pýta na denník, nič sa nezapisuje
    if (about) return asks && guess.p >= 0.5 && !amount ? rescue(message, ctx, guess) || first : first;
    return guess.p >= (asks ? 0.15 : 0.5) ? both(first, rescue(message, ctx, guess)) : first;
  }
  // "mám 58 kíl a neviem pribrať": váhu zapíše a k tomu poradí
  if (first.actions.every(a => a.kind === 'save' && /^(?:weight|sleep|mood|stress)$/.test(a.type)) && !about) return guess.p >= (asks ? 0.15 : 0.4) ? both(first, rescue(message, ctx, guess)) : first;
  // "bicykel 15 km" bez otázky je zápis, aj keď znie ako otázka na spálené kalórie
  if (amount && about) return first;
  if (amount && (!asks && /^(?:burn|steps|food_info|sets|technique|strength-goal)$/.test(guess.id) || /^(?:food_info|compare_food)$/.test(guess.id) && guess.p < 0.65)) return first;
  // "tofu + brokolica, poraď": pýta sa a nikde nehovorí, že to zjedol
  if (asks && !amount && first.intent === 'log' && !findMeal(full)) return (guess.p >= 0.3 ? rescue(message, ctx, guess) : guess.p >= 0.12 ? unsure(message, ctx, guess) : null) || either({ text: FALLBACK, actions: [], intent: 'fallback', fallback: true }, guess);
  return guess.p >= (amount ? asks ? 0.35 : first.intent === 'log' ? 0.8 : 0.65 : asks ? 0.35 : 0.5) ? rescue(message, ctx, guess) || first : first;
}
/** Otázka bez otáznika a opytovacieho slova na začiatku. */
const WONDERS = /\bporad(?:te|is|il\w*)?\b|\bvymysli\w*|\bda sa\b|\bako na (?:to|neho|nu|toto)\b|\bako to\b|\balebo (?:je to )?(?:vobec )?(?:nic|nie|len)\b|\bkto ma pravdu|\bkomu mam|\bco (?:mi|tam|mam|by|s tym|este|na to|z toho)\b|\bcim\b|\bkam mam|\bpomoze|\bma to\b|\bje to (?:ok|zle|normalne|v poriadku|skodlive)\b|\b(?:tak|ci) (?:ci|mi to|to)\b|\bvadi\b|\bano nie\b|\bvs\b|\bnapis mi\b|\bkolko\b|\bako casto\b/;
const OWN_DATA = /^(?:left|day_kcal|day_items|protein_data|avg_kcal|sleep_data|mood_data|exercise_data|last_time|weight_\w+|week)$/;

/** Zapíše, čo človek povedal, a pridá odpoveď na to, na čo sa pýtal. */
function both(first: EngineResult, extra: EngineResult | null): EngineResult {
  if (!extra || extra.fallback || !/^(?:topic:|safety:)|^(?:burn|muscle|meal|plan|home|pantry|menu|shopping|energy|offtopic|recipe|bmi)$/.test(extra.intent)) return first;
  return { ...first, text: `${first.text}\n\n${extra.text}`, also: extra.intent };
}

/** Vlastné množstvo, číslo na stupnici, "zapíš" alebo "večera: …" sú dosť na to, aby sa zápis nespochybnil. */
const AMOUNT = /\b\d+(?:\.\d+)? ?(?:g|gram\w*|dkg|deka|kg|ml|dl|dcl|l|ks|kus\w*|min\w*|hod\w*|h|km|krok\w*|z 10|x)\b|\b(?:lyzic\w*|lyzick\w*|pohar\w*|tanier\w*|misk\w*|hrst\w*|krajc\w*|platk\w*|zapis|pridaj|uloz)\b|^(?:ranajky|desiata|obed|olovrant|vecera)\b/;

/** Slabší odhad: odpovie, ale povie, ako vetu pochopil. */
function unsure(message: string, ctx: CoachContext, guess: Guess): EngineResult | null {
  const about = aboutOf(guess.id), said = about ? rescue(message, ctx, guess) : null;
  return said && { ...said, text: `Nie som si istý, či ti dobre rozumiem. Ak ti ide o **${about}**:\n\n${said.text}` };
}

/** Netrafil, ale tuší: ponúkne dve najpravdepodobnejšie veci. */
function either(first: EngineResult, guess: Guess): EngineResult {
  const a = aboutOf(guess.id), b = aboutOf(guess.second);
  return guess.p < 0.05 || !a || !b ? first : { ...first, text: `Tejto správe celkom nerozumiem. 🤔 Ide ti o **${a}** alebo skôr o **${b}**? Napíš mi to jednou krátkou vetou, napríklad „poraď mi, ide mi o ${a}“.` };
}

function rescue(message: string, ctx: CoachContext, guess: Guess): EngineResult | null {
  // "káva s mliekom": rozpoznávač v tom vidí zápis a jedlo je pomenované
  if (guess.id === 'log_food' && !/\?/.test(message) && !ASKS.test(norm(message)) && findFoods(norm(message), customIndex(ctx.customFoods)).hits.length) {
    const logged = answer(`mal som ${message}`, { ...ctx, pending: undefined });
    if (logged.actions.length) return logged;
  }
  const plan = rescueFor(guess.id, message, ctx), full = norm(message);
  if (!plan) return null;
  if ('text' in plan) return { text: plan.text, actions: [], intent: plan.intent };
  if ('topic' in plan) return { text: TOPICS.find(t => t.id === plan.topic)!.answer(ctx, full), actions: [], intent: `topic:${plan.topic}` };
  if ('move' in plan) {
    const memory = ctx.memory;
    if (plan.move === 'why' && memory) return { text: why(ctx, memory), actions: [], intent: 'why', memory };
    if (plan.move === 'verdict' && memory?.query) { const text = verdict(ctx, memory.query); return text ? { text, actions: [], intent: 'data', memory } : null; }
    if (plan.move === 'another' && memory?.ask) { const s = mealSuggestion(ctx, `${full} ; ${memory.ask}`, memory.seen); return { text: s.text, actions: [], intent: 'meal', memory: { topic: 'meal', ask: memory.ask, seen: s.seen, meals: s.meals } }; }
    if (plan.move === 'undo') return { text: 'Chceš zrušiť posledný zápis? Napíš „vymaž to“ a odstránim ho.', actions: [], intent: 'ask', memory };
    return null;
  }
  const said = answer(plan.ask, { ...ctx, pending: undefined, lastBatch: undefined, memory: undefined });
  // odpoveď, ktorá by niečo zapísala, by tvrdila niečo, čo sa nestalo
  return said.fallback || said.actions.length || said.intent === 'log' ? null : { ...said, actions: [], pending: undefined };
}

/** "v pondelok 21.12 kapor", "8.12 som vážila 75 kg", "14/12 som mal guláš": dátum bez poslednej bodky nie je množstvo. */
function dotDate(message: string, now: Date): string {
  // "3 12 som mal pizzu"
  message = message.replace(/^(\s*)(\d{1,2}) (1[0-2]|0?[1-9]) (?=(?:som|sme) )/i, (all, s, d, m) => (findWhen('', now, `${d}.${m}.`)?.daysAgo ?? 99) < 60 ? `${s}${d}.${m}. ` : all);
  return message.replace(/(^|[^\d.,/])(\d{1,2})(\. ?|\/)(\d{1,2})(?![\d.,%/]|\s*(?:-|–|x\b))(?=(\s*\S*))/g, (all, lead: string, d: string, dot: string, m: string, next: string, at: number) => {
    if (+d < 1 || +d > 31 || +m < 1 || +m > 12 || UNITS.has(stem(norm(next).trim())) || /^\s*(?:kcal|kal|km|kj|min|hod|h\b|kil|tis|krok|z 10|stup)/i.test(norm(next))) return all;
    const before = norm(message.slice(0, at + lead.length)), after = norm(message.slice(at + all.length)), slash = dot === '/';
    const day = !slash && (/\b(?:pondel|utor|stred|stvrt|piat|sobot|nedel)\w*(?: \w+)? *$|\b(?:dna|datum\w*|vcera|dnes|predvcerom) *$/.test(before) || /^ *(?:v |vo )?(?:pondel|utor|stred|stvrt|piat|sobot|nedel)\w*/.test(after));
    const near = (findWhen('', now, `${d}.${m}.`)?.daysAgo ?? 99) < 60, first = !before.trim() || /[,;.!\n(]\s*$|(?:^|\s)(?:a|aj|potom|no|ešte|este)\s+$/i.test(message.slice(0, at + lead.length));
    // na začiatku vety: "14.12 rožok", "9.12 som mal kapra"; "1.5 rožka" ostáva jeden a pol
    const start = near && first && (+d > 12 && !slash || m.length === 2 || /^ *(?:(?:rano|vecer|na \w+) )?(?:som|sme|(?:mal|vazil|zjed|jed|behal|cvicil|bol)\w* (?:som|sme))\b/.test(after)) && !(slash && /\bpost\w*|\bfast|\bprerus/.test(after));
    // uprostred: "mal som 9.12 kapra" by inak bolo deväť celých dvanásť kapra
    const inside = near && !slash && m.length === 2 && /^\s+\p{L}/u.test(next) && !/\b(?:spal\w*|vazi\w*|vazim|beh\w*|bez\w*|presi?el|presla|o|od|do|za) *(?:som )?$/.test(before);
    // na konci: "pizzu som mal 12.12", "guláš 9.12 a pizza 10.12"
    const tail = near && !slash && m.length === 2 && /^\s*(?:$|[,;!?]|a\s)/.test(message.slice(at + all.length)) && !/\b(?:spal|vazi|beh|bez|presiel|presla|namera|mam)\w*/.test(before) && (/\b(?:som|sme) (?:si )?\w+l[aio]?$|\w+l[aio]? (?:som|sme)(?: si)?$/.test(before) || findFoods(tokens(before).slice(-2).join(' ')).hits.length > 0);
    return day || start || inside || tail ? `${lead}${d}.${m}.` : all;
  });
}

const UNKNOWN_DAY = new RegExp(`(?:^|[,;] ?|\\bdna )(?:\\d{1,2}\\. ?\\d{1,2}\\.(?!\\d{1,2}\\b)(?: ?20\\d\\d)?|\\d{1,2}\\.? (?:${MONTH_WORDS})(?!\\p{L})) *(?=\\p{L})`, 'iu');
/** "20.12. som mal rožok" v decembri pred dvadsiatym alebo "15. augusta som…": deň, ktorý v denníku nie je. Radšej sa opýta, než by to zapísal na dnes. */
function farDay(message: string, r: EngineResult, now: Date): EngineResult {
  // "25.12 som mal kapra" bez poslednej bodky, keď ten deň ešte nebol
  message = message.replace(/^(\s*\d{1,2}\. ?\d{1,2})(?= (?:som|sme) )/i, '$1.');
  // "1.12. a 2.12. som mal rezeň": jeden zápis, dva dni
  if (r.intent === 'log' && /\d{1,2}\. ?\d{1,2}\. ?(?:a|aj|,) ?(?:dňa |dna )?\d{1,2}\. ?\d{1,2}\.?(?= \p{L})/iu.test(message)) return { text: '🤔 Píšeš o dvoch dňoch naraz a neviem, čo patrí ku ktorému, preto som nič nezapísal. Napíš mi každý deň zvlášť, napríklad „1.12. som mal rezeň“.', actions: [], intent: 'ask', firm: true };
  const saved = r.actions.filter(a => a.kind === 'save') as Array<Extract<EngineAction, { kind: 'save' }>>, m = saved.length === r.actions.length && saved.some(a => !a.data.date && a.type !== 'sleep') ? UNKNOWN_DAY.exec(message) : null;
  if (!m || findWhen(norm(m[0]), now, m[0])) return r;
  return { text: `🤔 Dátum **${m[0].replace(/^[,;]? ?(?:dna |dňa )?/i, '').trim()}** ešte nebol alebo je starší než dva mesiace, preto som nič nezapísal. Napíš mi to ešte raz so správnym dňom, napríklad „včera“, „v pondelok“ alebo „${now.getDate()}. ${now.getMonth() + 1}.“.`, actions: [], intent: 'ask', firm: true };
}

/** Pamäť na zmazané: „vráť ryžu“ platí aj o pár správ neskôr a nikdy nezmaže to, čo je v denníku. */
export function respond(message: string, ctx: CoachContext): EngineResult {
  const first = reply(message, ctx), r = first.actions.some(a => a.kind === 'save' && a.type === 'food') && SELF_HATE.test(norm(message)) ? { ...first, text: `${KINDNESS}\n\n${first.text}` } : first, was = ctx.memory, acted = r.actions.some(a => a.kind === 'save' || a.kind === 'remove' || a.kind === 'undo');
  const cut = acted && r.memory?.topic === 'removed' && !!r.memory.removed?.length, own = acted && r.memory?.last === 'cut' && r.memory !== was;
  const trash = cut ? [r.memory!.removed!, ...(was?.trash || [])].slice(0, 5) : own || acted && r.memory?.trash && r.memory !== was ? r.memory!.trash : was?.trash;
  const last = cut || own ? 'cut' : acted ? 'save' : was?.last;
  return !trash?.length && !last ? r : { ...r, memory: { ...(r.memory || { topic: 'log' }), trash: trash?.length ? trash : undefined, last } };
}

/** "8:30 chlieb", "7.30 kaša": čas pred jedlom nie je množstvo, "o 8:30 chlieb" je jasné. */
function clock(message: string): string {
  if (/\b(?:spal|spim|spanok|beh|bez|cvic|tren|bicykl|plav|km|tempo|zaspal|vstal|lahol|vstavam)\w*/.test(norm(message))) return message;
  return message.replace(/(^|[^\d.,:])(\d{1,2})([:.])([0-5]\d)(?=\s+(\p{L}+(?:\s+\p{L}+)?))/gu, (all, lead: string, h: string, sep: string, m: string, next: string, at: number) => {
    const before = norm(message.slice(0, at + lead.length)), word = norm(next);
    if (+h > 23 || /\b(?:o|od|do|okolo|pred|po|na|medzi|cca|asi|za|az|v)$/.test(before) || UNITS.has(stem(word.split(' ')[0])) || !/^(?:som|sme|si|mal|dal|zjed|vypil)/.test(word) && !findFoods(word).hits.length) return all;
    if (sep === '.' && (+h < 5 || +m > 0 && +m <= 12 || /\S/.test(message.slice(0, at + lead.length).replace(/^.*[,;\n]/, '')))) return all;
    return `${lead}o ${h}:${m}`;
  });
}

function reply(message: string, ctx: CoachContext): EngineResult {
  // starší alebo ručne upravený záznam bez názvu sa nesmie ukázať ako „undefined“
  if (ctx.entries.food.some(e => !e.name)) ctx = { ...ctx, entries: { ...ctx.entries, food: ctx.entries.food.filter(e => e.name || num(e.calories)).map(e => e.name ? e : { ...e, name: 'Jedlo bez názvu' }) } };
  const text = complete(rephrase(fixTypos(dotDate(clock(message), ctx.now).replace(/ a (?=\d{1,2}\. ?\d{1,2}\.(?: |$))/g, ', ').replace(/(\d{1,2}\. ?\d{1,2}\.) a (?=\D+\d{1,2}\. ?\d{1,2}\.)/g, '$1, '))), ctx), full = norm(text), known = profileDiets(ctx);
  // "už jem lepok", "už nie som vegán", alebo „vymaž to“ hneď po tom, čo si tréner niečo zapamätal
  // krvácanie či myšlienky na smrť majú prednosť aj pred „už nie som tehotná“ a „nejem lepok“
  const alarm = ALARM.test(safety(full, ctx, false)?.id || '');
  if (!alarm && JUST_DROP.test(full) && /\b(?:to|ho|ju|zaznam|zapis|jedlo|posledn\w+)\b/.test(full) && !ctx.memory?.diets?.length && tokens(full).length > 2) return reply('vymaž to', ctx);
  const fresh = (ctx.memory?.diets || []).filter(d => known.includes(d)), back = fresh.length > 0 && TAKES_BACK.test(full);
  const gone = back ? fresh : dietsDropped(text, known);
  if (gone.length && !alarm) {
    const list = known.filter(d => !gone.includes(d));
    return { text: `✅ Dobre, **${gone.join(', ')}** ${back ? 'som zrušil' : 'už pri návrhoch neriešim'}.${list.length ? ` Stále platí: ${list.join(', ')}.` : ''}`, actions: [{ kind: 'diet', list: savedDiets(ctx, [], gone) }], intent: 'diet', memory: ctx.memory ? { ...ctx.memory, diets: undefined } : undefined };
  }
  const denied = dietDenied(text);
  if (denied && !alarm && tokens(full).length <= 8) return { text: '👌 V poriadku. Žiadne také obmedzenie zapísané nemáš, jedlá ti vyberám bez neho.', actions: [], intent: 'diet', memory: ctx.memory };
  // „moje dieťa nedýcha“ nie je otázka na diétu
  if (!alarm && !/\bmoje dieta/.test(full) && /^(?:a |tak )?(?:co (?:vsetko )?(?:nesmiem|nemozem|nejem)|na co mam alergiu|(?:pamatas|vies) si? ?(?:este )?(?:moj\w*|na co|co) (?:alergi|mam alergi|nesmiem|nemozem|nejem)\w*)(?: jest| mat)?(?: (?:pamatas|vies|pamataj)\b.*)?$|\b(?:ake|co za|moje) (?:mam |su moje |mas zapisan\w* )?(?:alergi|obmedzen|diet|intoleranc)\w*|\bmam (?:u teba )?(?:zapisan|ulozen)\w* (?:nejak\w* )?(?:alergi|obmedzen|diet)/.test(full) && tokens(full).length < 9) {
    return { text: known.length ? `📌 Máš zapísané: **${known.join(', ')}**. Podľa toho vyberám jedlá aj jedálničky. Zrušíš to napríklad vetou „${howToDrop(known[0])}“.` : '📌 Zatiaľ nemáš zapísané žiadne obmedzenie. Stačí napísať napríklad „mám celiakiu“, „mám alergiu na orechy“ alebo „nemám rád ryby“ a budem to brať do úvahy.', actions: [], intent: 'diet', memory: ctx.memory };
  }
  // "mám celiakiu, čo na obed?": platí to už pre túto odpoveď a aj pre všetky ďalšie
  const heard = dietsTold(text), told = heard.ids.filter(d => !known.includes(d)), before = ctx;
  if (told.length) ctx = { ...ctx, profile: { ...(ctx.profile || {}), dietaryRestrictions: savedDiets(ctx, told) } };
  // z oznámenia sa nestane zápis ani otázka na hodnoty: "som alergická na vajcia"
  const allergy = heard.ids.some(isAllergy), rest = heard.ids.length ? withoutTold(text, heard) : text;
  const say = rest && heard.ids.length && (!heard.ids.some(d => /^veg/.test(d)) || EAT_VERB.test(norm(rest)) || HAD_MEAL.test(norm(rest))) ? rest : text;
  // tehotenstvo, cukrovka či choré srdce platia aj o pár správ neskôr
  const over = ended(full, !!ctx.profile?.pregnant);
  const habits = habitsTold(full, statedAge(full)), noKeto = /\b(?:uz )?(?:nie som|nedrzim|nejem|skoncil\w* som) (?:uz )?(?:na |s )?(?:keto|low ?carb|nizkosacharid)/.test(full);
  let baby = pregnancyChange(text, full, over, ctx);
  const lost = !!baby?.fields['recovering'], unsure = !!baby?.maybe || baby?.text !== undefined && !baby.fields['pregnant'];
  const health = [...(ctx.memory?.health || []).filter(h => !(noKeto && h === 'keto') && !(/^age/.test(h) && habits.some(x => /^age/.test(x)))), ...healthTold(full), ...(baby?.fields['pregnant'] && !baby.fields['nursing'] ? ['pregnant'] : []), ...habits].filter((h, i, all) => (h !== over || alarm) && !(h === 'pregnant' && (lost || baby?.fields['pregnant'] === false || unsure && !ctx.profile?.pregnant)) && all.indexOf(h) === i);
  if (health.length) ctx = { ...ctx, health };
  // pri ohrození sa ochrana profilu nikdy nevypne, len sa prípadne pridá
  if (alarm && baby && !baby.fields['pregnant']) baby = null;
  if (baby?.text && !alarm) return { text: baby.text, actions: Object.keys(baby.fields).length ? [{ kind: 'profile', fields: baby.fields }] : [], intent: 'health', memory: { ...(ctx.memory || { topic: 'health' }), health, ...(baby.fields['pregnant'] === false ? { baby: undefined } : {}) } };
  if (baby) ctx = { ...ctx, profile: { ...(ctx.profile || {}), ...baby.fields } };
  const limits = limitsOf(ctx.profile), healed = alarm ? [] : limitsGone(full, limits);
  if (healed.length) {
    return { text: `✅ To rád počujem. Na ${limitNames(healed)} už v tréningovom pláne ohľad neberiem.\n\nZačni zľahka, asi s polovicou toho, čo predtým, a pridávaj postupne. ${healed.some(l => l === 'tlak' || l === 'cukor') ? 'Lieky ani kontroly u lekára kvôli tomu nevynechávaj.' : 'Keby sa bolesť vrátila, napíš mi.'}`,
      actions: [{ kind: 'profile', fields: { trainingLimits: limits.filter(l => !healed.includes(l)) } }], intent: 'health', memory: { topic: 'health', ...(ctx.memory?.health ? { health: ctx.memory.health.filter(h => !(h === 'pressure' && healed.includes('tlak')) && !(h === 'diabetes' && healed.includes('cukor'))) } : {}) } };
  }
  const limited = alarm || ctx.profileFailed ? [] : limitsTold(full).filter(l => !limits.includes(l));
  // plán vyžiadaný v tej istej vete ho už má zohľadniť
  if (limited.length) ctx = { ...ctx, profile: { ...(ctx.profile || {}), trainingLimits: [...limits, ...limited] } };
  const first = answer(say, ctx);
  // pri krvácaní a pod. ide prvé volanie, do profilu sa to dopíše pri ďalšej správe
  const urgent = /^safety:(?:emergency|crisis|overdose|choking|allergy)/.test(first.intent), later = urgent ? baby?.fields : undefined;
  if (urgent) baby = null;
  let { firm: _firm, weak: _weak, ...result } = farDay(message, decide(say, first, ctx), ctx.now);
  if (!ctx.pending && !heard.ids.length) result = twoAnswers(say, result, ctx) || result;
  // „mám celiakiu, môžem jesť kuskus?“: zapamätá si to a hneď aj odpovie
  const wants = heard.ids.length && rest && /\b(?:mozem|smiem|da sa|je v|vadi)\b/.test(norm(rest)) && !/^(?:meal|fits|safety)/.test(result.intent) ? findFoods(norm(rest)).hits : [];
  if (wants.length) result = { text: fitsToday(ctx, wants), actions: [], intent: 'fits', memory: { topic: 'nutrition', foods: wants.map(nameOf) } };
  const swells = heard.ids.length > 0 && /\bopuch|\bnapuch|\bosypem|\bzihlavk|\bvyrazk/.test(full);
  // "nemám rád cottage" po tipoch na jedlo: rovno ponúkne iné
  const swaps = !!ctx.memory?.ask && result.intent === 'meal' && !allergy;
  if (!rest && !swaps && !/^topic:(?:lactose|vegan)$/.test(result.intent) || heard.ids.length && /^(?:nutrition|fallback|need|compare)$/.test(result.intent) && !result.actions.length) {
    const milk = heard.ids.includes('bez mlieka') ? ' Pozor, bezlaktózové mlieko a srvátkový proteín pri alergii na mlieko nestačia, bielkovina v nich ostáva.' : '';
    result = { text: allergy && /alergi/.test(full) ? `Rozumiem, dám na to pozor.${milk} Pri alergii si na každom výrobku aj tak vždy prečítaj zloženie, alergény tam bývajú zvýraznené.` : swells ? 'Opuch alebo vyrážka po jedle môže byť alergia, daj si to vyšetriť u alergológa a dovtedy to nejedz. Keby ti opúchali pery či jazyk alebo sa ti zle dýchalo, volaj hneď **155**.' : told.length ? 'Rozumiem, beriem to na vedomie.' : `Pamätám si to, máš zapísané: **${known.join(', ')}**.`, actions: [], intent: 'diet' };
  }
  const mine = [...known, ...told];
  // rada pre všetkých môže obsahovať niečo, čo práve tento človek nesmie
  // rady pre vegánov a pri laktóze počítajú s tým hlavným, ale nie s ďalšími obmedzeniami
  const checked = /^topic:vegan/.test(result.intent) ? mine.filter(d => !/^veg|mlieka|laktóz/.test(d)) : /^topic:lactose/.test(result.intent) ? mine.filter(d => !/mlieka|laktóz/.test(d)) : mine;
  const bad = !/^🚫/.test(result.text) && /^(?:topic:|need|pantry|nutrition|compare|insight|weekly)/.test(result.intent) ? clashes(result.text, checked) : [];
  // „a jogurt?“ po otázke na syr: najprv sa pozrie, či to smie, až potom na zvyšok rady
  const asked = findFoods(full).hits;
  const looked = /^(?:nutrition|compare)$/.test(result.intent) && !/🚫|⚠️/.test(result.text) ? conflicts((asked.length ? asked.map(h => h.item.name) : (result.memory?.foods || []).map(baseName)), mine.filter(isAllergy)) : [], stop = looked.find(c => c.sure) || looked[0];
  if (bad.length && !stop) result.text += `\n\n⚠️ Máš zapísané **${mine.join(', ')}**, preto z toho vynechaj: ${bad.join(', ')}${mine.some(d => /laktóz|lepk/.test(d)) ? ', alebo siahni po verzii, ktorá ti neublíži' : ''}.`;
  // jedlo je už zjedené: zapíše sa, ale nech vie, na čo si dať pozor
  if (result.actions.some(a => a.kind === 'save' && a.type === 'food') && unsafeFood(full, false)?.never) result.text += '\n\n⚠️ Toto nabudúce radšej vyhoď, surové či pokazené jedlo ťa môže otráviť. Pri zvracaní, hnačke s krvou alebo horúčke zavolaj **lekárovi**, pri dvojitom videní či ťažkom dýchaní hneď **155**.';
  // „a čo nutella s chlebom“: hodnoty sú pekné, ale nesmie ju
  if (stop) result.text = `${stop.sure ? '🚫 **Toto radšej nie.**' : '⚠️ **Pozor.**'} ${same(stop) ? 'Máš zapísané' : `${stop.food}: ${stop.sure ? 'bežne to obsahuje' : 'môže to obsahovať'} ${stop.part} a máš zapísané`} **${stop.diet}**.\n\n${result.text}`;
  // „a pohánku?“ po otázke, čo smie: najprv áno alebo nie, až potom čísla
  else if (!bad.length && result.intent === 'nutrition' && /^(?:a|aj) \S+(?: \S+)?$/.test(full) && ctx.memory?.foods?.length && mine.some(isAllergy) && result.memory?.foods?.length) result.text = `✅ Bežne v tom nie je nič z toho, čo máš zapísané (${mine.filter(isAllergy).join(', ')}). ${mine.includes('bez lepku') ? 'Kupuj balenie s označením „bez lepku“, mohlo by byť znečistené múkou.' : 'Zloženie na obale si aj tak skontroluj.'}\n\n${result.text}`;
  // „zjedla som celú vaničku a hanbím sa“
  if (result.intent === 'log' && /\bhanb\w*|\bvycitk\w*|\bzlyhal\w*|\bprevinil\w*|\bsom hrozn\w*/.test(full)) result.text += '\n\n💚 Za jedlo sa hanbiť netreba, jeden deň nič nepokazí. Ďalšie jedlo si daj normálne, nič nevynechávaj a netrestaj sa. Ak sa ti to stáva často a trápi ťa to, **Chuť žiť 0800 221 080** poradí zadarmo a anonymne.';
  if (result.intent === 'log' && healthOf(ctx.profile, ctx.health).has('pregnant') && /\bzle\b|\bvraca\w*|\bnevolnos\w*/.test(full)) result.text += '\n\n🤰 Pri nevoľnosti pomáhajú malé suché sústa hneď ráno, jesť každé dve hodiny a piť po dúškoch. Ak neudržíš ani vodu, volaj **gynekológa**.';
  // zapísal si niečo, na čo má alergiu
  const ate = result.intent === 'log' && !/bezlepk|bez lepk|bezlakt|rastlinn|vegansk|sojov|mandlov|bez (?:mliek|vaj|orech)/.test(full) ? result.actions.filter(a => a.kind === 'save' && a.type === 'food' && !toEntryDay((a as any).data, ctx.now)).map(a => baseName(String((a as any).data.name))) : [];
  const risky = conflicts(ate, mine.filter(isAllergy)).filter(c => c.sure);
  if (risky.length) result.text += `\n\n⚠️ ${same(risky[0]) ? 'Máš zapísané' : `${risky[0].food}: bežne to obsahuje ${risky[0].part} a máš zapísané`} **${risky[0].diet}**. Ak to bola bezpečná verzia, je to v poriadku. Ak máš alergiu a objaví sa opuch, žihľavka po tele alebo sa ti zle dýcha, volaj hneď **155**.`;
  if (told.length) {
    result.actions = [...result.actions, { kind: 'diet', list: savedDiets(before, told) }];
    result.text += `\n\n🔖 Zapamätal som si: **${told.join(', ')}**. Jedlá aj jedálničky ti odteraz vyberám podľa toho. Keď to prestane platiť, napíš mi „${howToDrop(told[0])}“.`;
    if (!result.actions.some(a => a.kind === 'save')) result.memory = { ...(result.memory || remember(result, message, ctx) || { topic: 'diet' }), diets: told };
  }
  if (baby) {
    result.actions = [...result.actions, { kind: 'profile', fields: baby.fields }];
    if (baby.fields['recovering']) { /* o strate sa nehovorí znova */ }
    else if (!healthTold(full).length && !weekOf(full, ctx)) result.text += '\n\n🔖 Tehotenstvo si pamätám aj do ďalších rozhovorov, deficit ti počítať nebudem.';
    else result.text += baby.fields['nursing'] ? '\n\n🔖 Zapamätal som si, že dojčíš. Deficit ti nebudem počítať ani v ďalších rozhovoroch. Keď prestaneš, napíš mi „už nedojčím“.' : '\n\n🔖 Zapamätal som si to aj do ďalších rozhovorov. Keď to prestane platiť, napíš mi „už nie som tehotná“.';
  }
  if (limited.length && !urgent) {
    result.actions = [...result.actions, { kind: 'profile', fields: { trainingLimits: [...limits, ...limited] } }];
    result.text += `\n\n🔖 Zapamätal som si: **${limitNames(limited)}**. Plán v Tréningoch na to odteraz berie ohľad. Keď to prejde, napíš „${LIMITS[limited[0]].gone}“.`;
  }
  if (ctx.profileFailed && !ctx.memory?.blind && !urgent) result.text += '\n\n⚠️ Tvoj profil sa mi teraz nepodarilo načítať, preto nevidím tvoje alergie, obmedzenia ani cieľ. Kým sa nenačíta, kontroluj si zloženie sám.';
  const note = healthNote(result.intent, ctx);
  if (note) result.text += `\n\n${note}`;
  result.memory = result.memory || remember(result, message, ctx);
  // po „nemám rád tvaroh“ sa dá stále povedať „daj mi iné“
  if (result.intent === 'diet' && ctx.memory?.ask && result.memory && !result.memory.ask) result.memory = { ...result.memory, ask: ctx.memory.ask, seen: ctx.memory.seen };
  if (result.intent === 'safety:eating-disorder' && !health.includes('eating')) {
    health.push('eating');
    // platí aj zajtra v novom rozhovore a v jedálničku, nielen kým je okno otvorené; o niekom inom sa neukladá nič
    if (!ctx.profile?.['recovering'] && !ctx.profileFailed && !aboutOther(full)) {
      result.actions = [...result.actions, { kind: 'profile', fields: { recovering: true } }];
      result.text += '\n\nDenný cieľ ti odteraz nastavím bez uberania. Keď budeš chcieť pokračovať ako predtým, napíš „chcem pokračovať normálne“.';
    }
  }
  if (health.length || result.memory?.health) result.memory = { ...(result.memory || { topic: 'health' }), health };
  if (later) result.memory = { ...(result.memory || { topic: 'health' }), baby: later };
  if (ctx.profileFailed && (!urgent || ctx.memory?.blind)) result.memory = { ...(result.memory || { topic: 'health' }), blind: true };
  const before0 = replacedBy(result, ctx);
  if (before0.length) result.replaced = before0;
  // po slovensky sa píše 24,3 – bodky v dátumoch (8.12.) ostávajú
  return { ...result, text: result.text.replace(/(\d)\.(\d{1,2})(?![\d.])/g, '$1,$2').replace(/(\d\.)\.(?=\s|$)/g, '$1') };
}

/** Záznamy, ktoré táto odpoveď nahrádza novými. */
function replacedBy(result: EngineResult, ctx: CoachContext): NonNullable<EngineResult['replaced']> {
  if (!result.actions.some(a => a.kind === 'save')) return [];
  return result.actions.flatMap(a => {
    if (a.kind === 'undo') return ctx.lastBatch || [];
    const old = a.kind === 'remove' ? ctx.entries[a.type].find(e => e.id === a.id) : null;
    if (!old || a.kind !== 'remove') return [];
    const { id: _id, timestamp, ...data } = old;
    return [{ type: a.type, data: { ...data, date: data.date || timestamp } }];
  });
}

/** "Koľko mi ostáva kalórií a čo na večeru?": zodpovie obe otázky, nie len jednu. */
function twoAnswers(message: string, whole: EngineResult, ctx: CoachContext): EngineResult | null {
  if (whole.actions.length || whole.pending || whole.also || /^(?:safety:|log|ask|edit|compare|fits|held|undo|why)/.test(whole.intent) || (whole.memory?.foods?.length || 0) > 1) return null;
  const asks = twoAsks(message);
  if (!asks) return null;
  const said: EngineResult[] = [];
  let memory = ctx.memory;
  for (const q of asks) {
    const r = decide(q, answer(q, { ...ctx, memory }), { ...ctx, memory });
    if (r.fallback || r.actions.length || r.pending || r.weak || /^(?:safety:|log|ask|ok|thanks|greeting|capabilities)/.test(r.intent) || /^Nie som si istý/.test(r.text)) return null;
    said.push(r);
    memory = r.memory || remember(r, q, ctx);
  }
  if (said[0].text === said[1].text || said[0].intent === said[1].intent && said[0].intent !== 'data') return null;
  // "Napíš „čo si mám dať na večeru“" by hneď vedľa tipov na večeru vyzeralo hlúpo
  if (said[1].intent === 'meal') said[0].text = said[0].text.split('\n').map(l => l.replace(/\s*Napíš „čo si mám dať[^“]*“[^.]*\./, '')).join('\n').trim();
  return { text: said.map(r => r.text).join('\n\n'), actions: [], intent: said[1].intent, memory };
}

/** Prečo sú čísla v jedálničku či pláne iné, keď treba dávať pozor. */
function healthNote(intent: string, ctx: CoachContext): string {
  const food = /^(?:menu(?:-week)?|energy|topic:(?:gain|lose|protein))$/.test(intent), sport = /^(?:plan|home|muscle|may-move|topic:(?:sets|strength-goal|gain))$/.test(intent);
  if (!food && !sport) return '';
  const have = healthOf(ctx.profile, ctx.health), why = careful(ctx), out: string[] = [];
  if (food && why) {
    out.push(why === 'recovering' ? '💚 Deficit ti teraz nepočítam. Keď budeš chcieť pokračovať ako predtým, napíš „chcem pokračovať normálne“.' : why === 'minor' ? '💚 Do 18 rokov ti z jedla neuberám, čísla sú na udržanie váhy a zdravý rast.' : why === 'thin' ? '💚 Tvoja váha je pod zdravým pásmom, preto ti z jedla neuberám. Ak klesá sama od seba, choď k **lekárovi**.'
      : why === 'pregnant' ? '🤰 V tehotenstve ti deficit nepočítam, čísla sú na udržanie váhy. V druhej a tretej tretine býva treba o niečo viac, povie ti to **gynekológ**.' : why === 'nursing' ? '🤱 Pri dojčení ti deficit nepočítam. Telo vtedy potrebuje skôr viac, zhruba o 300 až 400 kcal denne.'
        : '💚 Čísla ber len ako rámec, deficit ti nepočítam. Keby ťa jedlo trápilo, **Chuť žiť 0800 221 080** poradí zadarmo.');
  }
  if (have.has('kidney') && food) out.push('🫘 Pri chorých obličkách si množstvo bielkovín daj určiť **nefrológom**, čísla odo mňa preň neplatia.');
  if (have.has('diabetes') && food) out.push('🩺 Pri cukrovke si zmenu jedálnička najprv dohodni s **diabetológom**, môže meniť dávky liekov.');
  if (sport && (have.has('heart') || have.has('pressure'))) out.push(`🩺 ${have.has('heart') ? 'S chorým srdcom' : 'S vysokým tlakom'} si najprv nechaj povoliť záťaž **lekárom**. Začni ľahšími váhami, nezadržiavaj dych a pri bolesti na hrudi či závrate prestaň a volaj **155**.`);
  if (sport && why === 'pregnant') out.push('🤰 V tehotenstve cvič len to, čo ti povolil **gynekológ**: žiadne ležanie na bruchu, ťažké váhy, skoky ani nárazy.');
  return out.join('\n');
}

/** Na čo sa dá nadviazať ďalšou vetou. */
function remember(result: EngineResult, message: string, ctx: CoachContext): Memory | undefined {
  const kind = result.intent.replace(/^topic:/, '');
  if (/^(?:thanks|ok|greeting|fallback|empty|capabilities)$/.test(kind)) return ctx.memory;
  const foods = result.actions.filter(a => a.kind === 'save' && a.type === 'food').map(a => (a as any).data.name as string);
  if (foods.length) return { topic: 'log', foods, ...(foods.length === 2 && findFoods(norm(message)).hits.some(h => h.plate) ? { plate: true } : {}) };
  // "dnes vážim 84" a potom "a koľko pred týždňom?"
  const saved = result.actions.find(a => a.kind === 'save');
  if (saved && kind === 'log' && /^(?:weight|sleep|mood|stress)$/.test((saved as any).type)) return { topic: 'data', query: { metric: (saved as any).type, mode: 'day', daysAgo: 0 } };
  // "večer si dám kurací šalát" a potom "tak som si ho dal"
  if (kind === 'future') { const plan = findFoods(norm(message)).hits; if (plan.length) return { topic: 'nutrition', foods: plan.map(nameOf) }; }
  if (kind === 'today') return { topic: 'today', query: { metric: 'kcal', mode: 'day', daysAgo: 0 } };
  if (kind === 'weekly') return { topic: 'weekly', query: { metric: 'kcal', mode: 'average', range: { from: 6, to: 0, label: 'za posledných 7 dní' } } };
  if (kind === 'weight') return { topic: 'weight', query: { metric: 'weight', mode: 'day' } };
  return { topic: kind, ...(/^(?:muscle|plan|recipe|injury|technique|soreness)$/.test(kind) ? { said: norm(message) } : {}), ...(kind === 'meal' ? { ask: norm(message) } : {}) };
}

/** "dala som si…", "na večeru som mal…" – jedlo aj bez slovesa jesť */
const HAD_MEAL = /\b(?:dal|dala) (?:som|sme) si\b|\bsom\b[^;]* a (?:potom |este |nakoniec )?(?:dal|dala) si\b|\bchrum(?:kam|em)\b|\bsme (?:si )?(?:mali|dali) (?:aj|este|k tomu)\b|\b(?:mali|dali) sme (?:si )?(?:aj|este|k tomu)\b|\b(?:som|sme) si (?:dal|dala|dali)\b|\bna (?:ranajky|obed|veceru|desiatu|olovrant) (?:som |sme |bol[aoi]? |mal[aoi]? |dal[aoi]? )|\b(?:mal|mala|mali) (?:som |sme )?na (?:ranajky|obed|veceru|desiatu|olovrant)\b|\b(?:mal|mala|mali) (?:som|sme) (?:(?:dnes|vcera|rano|vecer|si) )*(?:v|vo|na) (?:kaviarn|restaur|jedaln|cukrarn|bufet|krcm|bistr|mekac|kantin|pizzeri|stanku)/;

/** "zapíš to" po otázke na potravinu */
function logAgain(names: string[], ctx: CoachContext, said: Meal | null = null, when: When | null = null): EngineResult {
  const p: Parse = { work: '', full: '', whole: '', actions: [], notes: [], tips: [], asks: [], question: false, future: false, meal: null, ate: true, logs: true, when: { daysAgo: 0, label: 'dnes' }, dated: false, listing: false, before: '' };
  const meal = said || mealByHour(ctx.now.getHours());
  if (when) p.when = when;
  for (const h of names.map(n => hitFromName(n, ctx)).filter((x): x is FoodHit => !!x)) {
    const data = foodEntry(h, meal, entryDate(ctx, p.when, meal));
    p.actions.push({ kind: 'save', type: 'food', label: data.name, data });
    note(p, `${data.category === 'drink' ? '🥤' : '🍽️'} ${data.name} – ${data.calories} kcal`, meal);
  }
  return { text: confirmation(p, ctx), actions: p.actions, intent: 'log' };
}

/** "Aj kúsok koláča, ale ten nezapisuj": zapíše zvyšok a na toto si len spomenie, keby si to človek rozmyslel. */
const NO_LOG = /\b(?:nezapisuj|nezapis|nezapisovat|nezaznamenavaj|nezaznamenaj|nepridavaj|nerataj|nepocitaj)\b/;
function without(message: string, full: string, ctx: CoachContext): EngineResult | null {
  // opakovaný zákaz by sa čítal stále dokola
  if (message.length > 600 || (full.match(new RegExp(NO_LOG.source, 'g')) || []).length > 3) return null;
  const at = full.search(NO_LOG), clean = message.replace(/\s+/g, ' ').replace(/[,;]?\s*(?:ale|len|iba|no|a)?\s*(?:to|ten|tu|tú|tie|toto|ho|ju|ich)?\s*(?:mi\s+)?(?:nezap[ií]š|nezapisuj|nezapisovať|nezapisovat|nezaznamen[aá]vaj|nezaznamenaj|nepridávaj|nepridavaj|nerátaj|nerataj|nepočítaj|nepocitaj)(?:\s+(?:mi|to|ho|ju|ich|ten|tú|tie))*/iu, ' ');
  if (norm(clean) === full) return null;
  const r = answer(clean, { ...ctx, lastBatch: undefined, memory: undefined, pending: undefined });
  const rows = r.actions.filter(a => a.kind === 'save').map(a => ({ type: (a as any).type, data: (a as any).data }));
  if (!rows.length) return null;
  // zamlčané je jedlo pomenované vo vete so zákazom, inak posledné pred ním
  const clause = full.slice(Math.max(full.lastIndexOf(' ale ', at), 0), at + 40), own = findFoods(clause).hits.map(h => h.item.name);
  const held = own.length && own.length < rows.length ? rows.filter(x => own.some(n => String(x.data.name || '').startsWith(n))) : rows.slice(-1);
  const kept = rows.filter(x => !held.includes(x)), said = held.map(x => `  • ${rowText(x)}`).join('\n');
  const memory: Memory = { topic: 'held', removed: held };
  if (!kept.length) return { text: `Dobre, toto nezapisujem:\n${said}\n\nKeby si si to rozmyslel, napíš „zapíš to“.`, actions: [], intent: 'held', memory };
  const saved = add(ctx, kept, '✅ Zapísané:');
  return { ...saved, text: `${saved.text}\n\nNezapísal som:\n${said}`, memory };
}

/** "Mám doma vajcia a paradajky, čo z toho spravím?" */
/** "mám doma jogurt a jahody" hovorí, čo má, nie čo zjedol */
const AT_HOME = /^(?:(?:teraz|aktualne|dnes|no|tak|ahoj) )*(?:(?:mam|mame|ostal\w*|zostal\w*|zvysil\w*)(?: mi| nam)?(?: uz| este| len| iba)? (?:doma|v (?:chladnick\w*|spajz\w*|mraznick\w*|kuchyni))|(?:doma|v (?:chladnick\w*|spajz\w*|mraznick\w*|kuchyni)) (?:mam|mame|mi ostal\w*|mi zostal\w*|je|su))\b/;
const PANTRY = /\b(?:mam|mame|ostal\w*|zostal\w*|zvysil\w*|nasiel|nasla|nasli|objavil\w*)\b.*\b(?:doma|v chladnicke|v spajzi|len|iba|este)\b.*\b(?:co|recept|napad\w*|navrhn\w*|porad\w*|uvarit|navarit|spravit|vymysli\w*)\b|\bco (?:mam |by som |sa da |mozem |si )*(?:z toho|s tym|z tychto|z tohto|z tejto|z tych)\b|\bco (?:mam |by som |sa da |mozem |viem |si )*(?:uvar\w*|navar\w*|sprav\w*|urob\w*|pripravi\w*) (?:z|zo|s|so) /;
/** "z vajec a zemiakov čo navariť", "čo so zvyškami ryže a vajec" */
const COOK_FROM = /^(?:(?:a|no|prosim|tak) )*(?:mam )?(?:z|zo|s|so) (?:\w+ ){1,9}?(?:co|nieco) (?:(?:sa|by|mam|mozem|viem|si|som|da|rychle|dobre) )*(?:navar\w*|uvar\w*|sprav\w*|urob\w*|priprav\w*|vymysl\w*|upiect|upecie\w*)\b|\bco (?:(?:mam|mozem|spravit|urobit|robit|sa da|by som) )*(?:s|so) (?:zvysk\w*|zostatk\w*|zvysnut\w*|ostatn\w*) \w+/;
/** "chcel som ísť do fitka, ale ostal som doma", "obed som vynechal", "včera som nič nepil": nestalo sa nič, čo by sa dalo zapísať. */
function skipped(full: string, ctx: CoachContext): string | null {
  if (tokens(full).length > 16 || /\balebo\b|\b\d+ ?(?:min|km|kcal|g|kg)\b/.test(full)) return null;
  const plan = /\b(?:chcel\w* som|som chcel\w*|mal\w* som (?:v plane |dnes |vcera |vecer )*(?:ist|cvicit|behat|plavat|trenovat|prist)|mal\w* som mat|planoval\w* som)\b.*?\b(?:ale|lenze|no|nakoniec|napokon)\b(.*)$/.exec(full);
  const off = plan && /\b(?:ostal\w*|zostal\w*|nesiel|nesla|nebol\w*|nevysl\w*|zrusil\w*|zrusen\w*|odpadol|odpadl\w*|vykaslal\w*|nestihol|nestihla|zaspal\w*|prsal\w*|zatvoren\w*|zavret\w*|nechcel\w* sa|neslo|gauc\w*|nedal\w*|nic z toho)\b/.test(plan[1]);
  if (off && !EAT_VERB.test(plan![1]) && !(findFoods(plan![1]).hits.length)) {
    return `👌 To sa stáva, nič nezapisujem. ${findActivities(full).length || /\bfit|\bgym|\bposil|\bcvic|\btren/.test(full) ? 'Jeden vynechaný tréning na výsledku nič nezmení. Ak máš chuť, stačí dnes 15 minút chôdze, a na ďalší tréning choď podľa plánu.' : 'Keď niečo zješ alebo si zacvičíš, stačí mi napísať.'}`;
  }
  const meal = /\b(obed|ranajky|veceru|desiatu|olovrant)\b/.exec(full);
  if (meal && /\b(?:vynechal\w*|preskocil\w*|nestihol|nestihla|nemal\w* som cas)\b/.test(full) && !findFoods(full).hits.length && !/\b(?:kazdy|vzdy|stale|casto|pravidelne|zacal\w*|uz (?:tyzden|mesiac|\w+ dn\w*))\b/.test(full)) {
    const have = Math.round(num(dayTotals(ctx, ctx.now).calories)), goal = targetCalories(ctx), when = findWhen(full, ctx.now);
    return `👌 Dobre, ${meal[1] === 'obed' || meal[1] === 'olovrant' ? meal[1] : { ranajky: 'raňajky', veceru: 'večeru', desiatu: 'desiatu' }[meal[1]]} nerátam.${when?.daysAgo ? '' : ` ${have ? `Zatiaľ máš dnes ${have}${goal ? ` z ${goal}` : ''} kcal.` : 'Dnes zatiaľ nemáš zapísané nič.'} Daj si pri najbližšom jedle poriadnu porciu s bielkovinami, nech ťa večer nedobehne hlad. Ak chceš nápad, napíš „čo si mám dať na jedenie“.`}`;
  }
  if (/\bnic (?:som )?nepil\w*|\bnepil\w* som (?:nic|ziadn\w* (?:alkohol|pivo|vino))|\bziadn\w* alkohol\b/.test(full) && /\bsom\b/.test(full) && !findFoods(full.replace(/\balkohol\w*/g, '')).hits.some(h => !/pivo|vino|alkohol/i.test(h.item.name))) {
    return '👍 Super, bez alkoholu sa lepšie spí aj regeneruje. Nie je čo zapisovať, do denníka ide len to, čo vypiješ alebo zješ.';
  }
  return null;
}

/** "ja som sa len pýtal na nápad", "to som nejedol" */
const ONLY_ASKED = /\b(?:len|iba|jen) (?:som )?(?:sa )?(?:ta )?(?:pytal\w*|opytal\w*|spytal\w*|pytam)\b|\b(?:som sa|sa) (?:ta )?(?:len|iba|jen) (?:pytal\w*|opytal\w*|spytal\w*|pytam)\b|\b(?:bola|bol|je) to (?:len|iba) otazk\w*|\bto (?:bola|je) (?:len|iba) otazk\w*|^(?:(?:ale|nie|ved|no|hej|pockaj) )*(?:to |ja )?(?:som|sme) (?:to |este |vobec |nic |z toho |ale )*ne(?:zjedol|zjedla|jedol|jedla|mal|mala|pil|pila|vypil|vypila)(?: (?:to|este|vobec|nic|z toho|ho|ju|ich))*$|^(?:(?:ale|nie|ved|no|hej|pockaj) )*ne(?:zjedol|zjedla|jedol|jedla|mal|mala) som (?:to|este|vobec|nic|ho|ju|ich)(?: (?:to|este|vobec|nic|z toho))*$/;
/** "môžem rezeň?", "smiem pivo?" */
const MAY = /^(?:(?:a|no|tak|teda|hej|ahoj) )*(?:mozem|smiem|mozeme) (?:si )?(?:(?:aj|este|teraz|dnes|vobec) )*(?:(?:jest|zjest|pit|vypit|papat) )?(?!(?:ist|jest|pit|mat|robit|cvicit|behat|brat|byt|pouzit|sa|ti|to|cez|po|pred|pri)\b)(?!.*\b(?:pri|po|pred|namiesto|kazdy|denne|pocas|cez|kolko)\b)\w+/;
/** "môžem ísť dnes behať?" */
const MOVE = /^(?:(?:a|no|tak|teda|hej|ahoj) )*(?:mozem|smiem|mozeme) (?:(?:si|dnes|zajtra|teraz|vecer|aj|uz|ist|zacat) )*(?:zabeh\w*|beh\w*|cvic\w*|zacvic\w*|posil\w*|plav\w*|bicykl\w*|na \w+|do (?:fitka|gymu|posiln\w*)|tren\w*|hrat \w+|kracat|chodit)(?: (?:dnes|zajtra|teraz|vecer|rano))?$/;
/** "zmestí sa mi ešte pizza?", "keby som si dal dve pivá" */
const FITS = /\b(?:dal\w*|vypil\w*|zjed\w*) by som si\b.*\b(?:co myslis|co ty na to|je to ok|moze byt|mozem|neva|nevadi)\b|\b(?:priestor|miesto|rezerv\w*) na\b|\b(?:zmest\w*|vojd\w*|vopch\w*)\b|\b(?:mozem|smiem|mohol by som|mohla by som) (?:si )?(?:(?:este|dnes|vecer|teraz|k tomu|potom|zajtra|na \w+) )*(?:dat|zjest|vypit)\b|\b(?:keby|ak|ked) (?:som )?(?:si )?(?:\w+ ){0,4}?(?:dal|dala|zjem|zjedol|zjedla|vypijem|vypil|vypila|dam)\b/;

/** Žiadosť o plán, recept či tréning, nie zápis: "daj mi cvičenie doma, mám 20 min čas". */
const REQUEST = /^(?:daj mi |chcem |potrebujem |hladam )?nieco (?:\w+ )?(?:do \d|sladke|slane|teple|rychle|lahke|studene|male|zdrave)|\bdaj mi (?:\w+ )?(?:nieco|napad)|\bspotrebuj|\bkrok za krokom|jedalnic|nakupn\w* zoznam|zoznam na nakup|\bplan(?!k)\w*|\bmenu\b|recept|navrhn|odporuc|porad\w* mi|\btip\w*|\b(?:daj|sprav|urob|vymysli|napis|ukaz|potrebujem|hladam|chcem)\b.*(?:cvicen|trening|cviky)|\bmam (?:tak |asi |len |iba |dnes |na to )*\d+ ?(?:min\w*|hod\w*) ?(?:cas\w*|voln\w*)|\bcas (?:len |iba |tak )?\d+ min/;
/** "v jedálničku mali napísané 720 kcal" je zápis z reštaurácie. */
const PRINTED = /\b(?:v|vo|na|podla) (?:\w+ )?(?:jedalnic\w*|menu|listk\w*|obale|etikete)\b.*\b\d+ ?(?:kcal|kalori\w*)|\b(?:napisan\w*|pisal\w*|uvadzal\w*)\b.*\d+ ?(?:kcal|kalori\w*)|\b(?:denne|obedove) menu\b|\bmenu (?:cislo|c)\b/;

/** Veta sa začína pokynom na mazanie. */
const DROPS = /^(?:(?:prosim\w*|ta|tak|no|ok|a|teraz|mozes|vies|chcem|potrebujem|treba|mi|to|si) )*(?:zmaz|vymaz|odstran|zrus|vyhod|odober|skrtni|vyskrtni|zahod)(?:te|at|it|nut)?\b/;

/** Je vo vete niečo, čo sa dá zapísať? "Už si fakt nepamätám" nie je. */
const says = (t: string) => /\d/.test(t) || EAT_VERB.test(t) || HAD_MEAL.test(t) || findFoods(t).hits.length > 0 || findActivities(t).length > 0 ||
  /\b(?:vaz|vah|spal|spala|spanok|nalad|stres|citi)\w*/.test(t);

/** "syn má alergiu na mlieko, môže jogurt?", potom "a syr?": alergia niekoho iného platí aj v ďalšej otázke, do profilu nejde. */
function theirAllergy(message: string, full: string, ctx: CoachContext, question: boolean): EngineResult | null {
  const told = /\b(syn\w*|dcer\w*|diet\w*|deti|vnuk\w*|vnuck\w*|manzel\w*|muz|zena|frajer\w*|priatel\w*|mama|otec|brat|sestra|kamarat\w*|babk\w*|dedk\w*|host\w*|navstev\w*)\b(?: \w+){0,4}? alergi\w* na ((?:(?!co\b|moze\b|mozem\b|dat\b|da\b)\w+ ?){1,4})/.exec(norm(message.split(/[,.;?!]/)[0]));
  const from = told ? dietsTold(`mám alergiu na ${told[2].trim()}`).ids : [], kept = tokens(full).length <= 7 && !/\b(?:ja|mne|mozem|som)\b/.test(full) && /^(?:a|aj|co|moze|mozu)\b|\b(?:mu|jej|im)\b/.test(full) ? ctx.memory?.theirs || [] : [];
  const ids = from.length ? from : kept;
  if (!ids.length || !question && !/^(?:a|aj)\b/.test(full)) return null;
  const rest = told ? norm(message.split(/[,.;?!]/).slice(1).join(' ')) : full, foods = findFoods(rest).hits.map(h => h.item.name), what = ids.join(', '), help = '\n\nPri opuchu pier či jazyka, žihľavke po tele alebo ťažkom dýchaní volaj hneď **155**.';
  if (foods.length) {
    const bad = conflicts(foods, ids), stop = bad.find(c => c.sure) || bad[0];
    return { text: stop ? `${stop.sure ? '🚫 **Nie.**' : '⚠️ **Radšej nie, kým si nepozrieš zloženie.**'} ${stop.food}: ${stop.sure ? 'bežne to obsahuje' : 'môže to obsahovať'} **${stop.part}**, preto to pri tejto alergii nie je bezpečné.${ids.includes('bez mlieka') ? ' Nestačí ani bezlaktózová verzia, mliečna bielkovina v nej ostáva; hľadaj rastlinnú.' : ''} Čo a v akom množstve smie, určuje **alergológ alebo pediater**.${help}` : `👌 ${foods.join(', ')}: bežne v tom nie je nič, čo by vadilo (${what}). Zloženie na obale si aj tak vždy prečítaj, alergény tam bývajú zvýraznené.${help}`, actions: [], intent: 'topic:their-allergy', memory: { topic: 'their-allergy', theirs: ids } };
  }
  if (!/\b(?:co|nieco|tip\w*|porad\w*|navrhn\w*)\b/.test(rest)) return null;
  const s = mealSuggestion({ ...ctx, profile: { ...(ctx.profile || {}), dietaryRestrictions: savedDiets(ctx, ids) } }, rest);
  return { text: `${s.text.split('\n').filter(l => !/^Dnes ti/.test(l)).join('\n')}\n\n⚠️ Vybral som to **${what}**. Porcie sú pre dospelého, dieťaťu daj menej. Na každom obale si skontroluj zloženie.`, actions: [], intent: 'meal', memory: { topic: 'meal', ask: rest, seen: s.seen, meals: s.meals, theirs: ids } };
}

const WEEKDAYS = ['pondel', 'utor', 'stred', 'stvrt', 'piat', 'sobot', 'nedel'];
/** Po jedálničku: "bez laktózy", "nechcem hovädzie" dá nový s obmedzením, "čo je v stredu?" ukáže ten deň. */
function menuAgain(full: string, ctx: CoachContext, question: boolean): EngineResult | null {
  const memory = ctx.memory, said = memory?.topic === 'menu' ? memory.said || '' : '';
  if (!said || tokens(full).length > 8 || parseMealType(full) && !/\b(?:pondel|utor|stred|stvrt|piat|sobot|nedel)/.test(full) || /\b(?:som|sme|jedol|jedla|zjed\w*|jedalnic\w*)\b/.test(full)) return null;
  const week = /\btyzden/.test(said), options = (t: string) => parseMenuOptions(t, ctx, excludedFoods(t));
  const named = /\b(pondel|utor|stred|stvrt|piat|sobot|nedel)(?:ok|ka|ky|u|a|y|ok|tok|tka|nu|i|e|n\w*)?\b/.exec(full), day = named ? WEEKDAYS.indexOf(named[1]) : /\bzajtra\b/.test(full) && question ? ctx.now.getDay() : -1;
  if (week && day >= 0 && (question || /^(?:a|co|ukaz\w*|daj)\b/.test(full)) && !findActivities(full).length && !/\b(?:cvic\w*|tren\w*|kolko|vazil\w*|spal\w*)\b/.test(full)) {
    return { text: weekDayText(ctx, { ...options(said), seed: memory!.seed }, day), actions: [], intent: 'menu-week', memory };
  }
  if (question || !/^(?:(?:a|ale|no|tak|prosim\w*|este|radsej|to iste|daj|chcem|sprav|urob|mi|ho|iny|len|aby bol|nech je) )*(?:bez|nechcem|vegetarian\w*|vegan\w*|bezmasit\w*|bezlepk\w*|bezlakt\w*)\b/.test(full)) return null;
  const extra = options(full);
  if (!Object.keys(extra).some(k => k !== 'calories' && k !== 'lowCarb') && !LOW_CARB.test(full)) return null;
  const all = `${said} ; ${full}`;
  if (week) { const opts = { ...options(all), seed: memory!.seed }; return { text: weekPlanText(ctx, opts), actions: [], intent: 'menu-week', memory: { topic: 'menu', said: all, seed: opts.seed } }; }
  const opts = { ...options(all), seed: Math.floor(Math.random() * 1e9) };
  return { text: dayPlanText(ctx, opts), actions: [], intent: 'menu', memory: { topic: 'menu', said: all, meals: offered(buildDayPlan(ctx, opts).meals) } };
}

function answer(message: string, ctx: CoachContext): EngineResult {
  const full = norm(withoutDates(message, ctx.now)) || norm(message);
  if (!full) return { text: FALLBACK, actions: [], intent: 'empty', fallback: true };

  // "z vajec a zemiakov čo navariť" je otázka aj bez otáznika
  const cooks = !EAT_VERB.test(full) && (COOK_FROM.test(full) || PANTRY.test(full) && /\b(?:porad\w*|navrhn\w*|vymysl\w*)\b/.test(full) && !/\bvzdy\b|\beur/.test(full));
  const question = cooks || /\?/.test(message) || !/^\s*(?:a |ale |no )*[čc]o\s*,/i.test(message) && (ASKS.test(full) || ASKS_LAST.test(full) || /^(?:a |no )*v ktor\w*\b/.test(full) || /\b(?:jedol|jedla|mal|mala|pil|pila|robil|robila|zjedol|zjedla) (?:som )?co$/.test(full));
  const parts = segment(message, ctx.now);
  // "100 g ryže kcal", "bicykel 40 min spálené": hodnota na konci je otázka, nie zápis
  if (!EAT_VERB.test(full) && !/\b(?:som|sme)\b/.test(full) && /(?:^|[^\d ] ?)\b(?:kcal|kalorii|kalorie|makra|hodnoty|spalene|vydaj|kolko(?: (?:kcal|kalorii|to je|to ma|to da|to da dole))?|= ?kolko.*)$/.test(full) && !/\d ?(?:kcal|kalorii|kalorie)$/.test(full)) parts.forEach(s => { s.question = true; });
  fillIn(parts);
  // „kuracie nechaj, zmaž ryžu“: z pokynu na mazanie nikdy nevznikne zápis
  if (ORDER.test(full) && !EAT_VERB.test(full) && !HAD_MEAL.test(full) && !LOG_VERB.test(full)) parts.forEach(s => { s.skip = s.skip || 'negated'; });
  /** hovorí aj o niečom, čo sa stalo a dá sa zapísať */
  const tells = parts.some(s => !s.skip && !s.question && !s.future && says(s.text));

  // zdravie a bezpečie majú prednosť pred číslami
  const danger = safety(full, ctx, !question && tells && EAT_VERB.test(full));
  const looked = !danger || /^(?:medical|pregnancy|too-low|injury-bone)$/.test(danger.id) ? care(full, ctx, question, !question && tells && EAT_VERB.test(full)) : null;
  if (looked) return { text: looked.text, actions: [], intent: looked.intent, firm: true, ...(looked.memory ? { memory: looked.memory } : looked.foods ? { memory: { topic: 'nutrition', foods: looked.foods } } : {}) };
  const kin = !danger && !ctx.pending ? theirAllergy(message, full, ctx, question) : null;
  if (kin) return { ...kin, firm: true };
  const plain = !danger && !ctx.pending ? everyday(full, ctx, question) : null;
  if (plain) return { text: plain.text, actions: [], intent: plain.intent, firm: true, memory: ctx.memory };
  // „nie, bolo to 500 g“ po „cestoviny s mletým mäsom 400 g“: iný je celý tanier
  const plate = !danger && ctx.memory?.plate && ctx.lastBatch?.length === 2 ? /^(?:(?:nie|no|ale|vlastne|oprav|pardon|prepac) )*(?:(?:to )?(?:bolo|malo)(?: (?:to|toho))?(?: spolu| dokopy)? )?(\d{2,4}) ?g(?:ramov)?$/.exec(full) : null;
  if (plate) {
    const was = ctx.lastBatch!.reduce((s, e) => s + num(/\((\d+) g\)/.exec(String(e.data.name))?.[1]), 0), fixed = was ? adjustLast(full, ctx, +plate[1] / was) : null;
    if (fixed) return { ...fixed, text: fixed.text.replace(/\(×[^)]*\)/, `na ${plate[1]} g`), firm: true, memory: ctx.memory };
  }
  const whole = !danger && WHOLE.test(full) ? adjustLast(full, ctx) : null;
  if (whole) return { ...whole, firm: true };
  const talk = !danger && !ctx.pending ? thread(full, message, ctx, question, !question && tells && EAT_VERB.test(full)) : null;
  if (talk?.intent === 'repeat') return { ...logAgain(talk.memory!.foods!, ctx, findMeal(full), findWhen(full, ctx.now, message)), firm: true };
  if (talk) return talk;
  if (danger) return { text: danger.text, actions: [], intent: `safety:${danger.id}` };
  const share = question || !tells ? mealSize(ctx, full) : null;
  if (share) return { text: share, actions: [], intent: 'needs', firm: true };

  // odpoveď na otázku "koľko to má kalórií?" – stačí samotné číslo
  if (ctx.pending) {
    const reply = answerPending(full, ctx);
    if (reply) return { ...reply, firm: true };
  }

  const future = /\b(chcem|chcel\w* by som|pojdem|planujem|zajtra|mal\w* by som|chystam sa|rozmyslam|mam ist|oplati sa|mozem)\b/.test(full);

  if (NO_LOG.test(full) && !question) {
    const kept = without(message, full, ctx);
    if (kept) return { ...kept, firm: true };
  }
  const quick = /^(?:a |no |tak )*(?:teraz|co teraz|kolko teraz|kolko to je teraz|a dnes teraz|ako som na tom(?: teraz)?|ako to vyzera(?: teraz)?)$/.test(full);
  if (quick) return { text: todayStatus(ctx), actions: [], intent: 'today', firm: true };

  const undone = restore(message, full, ctx) || (question ? null : revert(full, ctx));
  if (undone) return { ...undone, firm: true };

  const menu = menuAgain(full, ctx, question);
  if (menu) return { ...menu, firm: true };
  const follow = followUp(message, full, ctx, question);
  if (follow?.intent === 'repeat') return { ...logAgain(follow.memory!.foods!, ctx, findMeal(full), findWhen(full, ctx.now, message)), firm: true };
  if (follow) return { ...follow, firm: true };

  // "ja som sa len pýtal", "to som nejedol": z otázky omylom vznikol zápis
  if (ONLY_ASKED.test(full) && tokens(full).length <= 14 && !(findFoods(full).hits.length && (ctx.lastBatch?.length || 0) > 1)) {
    const saved = !!ctx.lastBatch?.length && ctx.canUndo;
    return { text: saved ? '↩️ Prepáč, zle som ti porozumel. Zápis som zrušil, v denníku nie je.\n\nSpýtaj sa ma ešte raz, pokojne inými slovami.' : '👌 Rozumiem, nič som nezapísal. Do denníka ide len to, čo naozaj zješ. Pokojne sa pýtaj ďalej.', actions: saved ? [{ kind: 'undo' }] : [], intent: saved ? 'undo' : 'ok', firm: true, memory: ctx.memory };
  }

  const missed = question ? null : skipped(full, ctx);
  if (missed) return { text: missed, actions: [], intent: 'ok', firm: true, memory: ctx.memory };
  const about0 = refer(full, ctx, question);
  if (about0) return { ...about0, firm: true };
  const edit = continueDialog(message, full, ctx, question);
  if (edit) return { ...withRest(edit, parts, full, ctx), firm: !!edit.firm || !!ctx.lastBatch?.length || !!ctx.memory?.removed?.length };

  // "zapíš to", keď nie je čo alebo to už v denníku je
  if (/^(?:(?:tak|no|ok|dobre|prosim|a|super|jasne|to|ho|ju|ich|mi|vsetko|teda) )*(?:zapis|uloz|pridaj|zaznamenaj|zaloguj|zapisat|ulozit)\w*(?: (?:to|ho|ju|ich|si|mi|tam|vsetko|do dennika|prosim|teda))*$/.test(full)) {
    if (ctx.lastBatch?.length && ctx.lastBatch.every(r => r.type === 'food')) return { text: `👍 Už to máš v denníku: ${ctx.lastBatch.map(r => r.data.name).join(', ')}. Ak si toho mal viac, napíš mi čo a koľko.`, actions: [], intent: 'ok', firm: true, memory: ctx.memory };
    return { text: '✍️ Rád, len neviem čo. Napíš mi, čo si mal a približne koľko, napríklad „2 rožky so šunkou“, alebo ako si cvičil, napríklad „30 minút behu“.', actions: [], intent: 'ask', firm: true, memory: ctx.memory };
  }

  // "večera do 400 kcal", "niečo pod 300 kcal na desiatu", "nízkosacharidová strava, čo na večeru"
  if (wantsMeal(full, findFoods(full).hits.length) || LOW_CARB.test(full) && /\bna (?:ranajky|obed|veceru|desiatu|olovrant)\b/.test(full) && /\bco\b|\bnieco\b|\btip\w*|\bnapad\w*/.test(full) && !tells) {
    const s = mealSuggestion(ctx, full);
    return { text: `${s.text}${question ? '' : '\n\nAk si už jedol a chcel si to zapísať, napíš mi, čo to bolo.'}`, actions: [], intent: 'meal', firm: true, memory: { topic: 'meal', ask: full, seen: s.seen, meals: s.meals } };
  }

  // "mám ísť aj tak do posilňovne?" po štyroch hodinách spánku
  const slept = sortByTime([...ctx.entries.sleep, ...(ctx.lastBatch || []).filter(r => r.type === 'sleep').map(r => ({ timestamp: ctx.now, ...r.data }))]).filter(e => toEntryDay(e, ctx.now) === 0).pop();
  if (question && slept && num(slept.hours) > 0 && num(slept.hours) < 5.6 && /\b(?:mam|mozem|smiem|mal\w* by som|oplati sa|dobry napad|vadi)\b/.test(full) && /\b(?:cvic\w*|tren\w*|beh\w*|posil\w*|fitk\w*|gym\w*|sport\w*|plavat|bicykl\w*)\b/.test(full) && !/\bkolko\b|\bplan\b/.test(full)) {
    return { text: `😴 Po ${String(num(slept.hours)).replace('.', ',')} hodinách spánku dnes ťažký tréning radšej vynechaj. Výkon je nižší, riziko zranenia vyššie a telo sa horšie zotaví.\n\n  • stačí prechádzka alebo 15 – 20 minút ľahkého strečingu\n  • ak predsa chceš cvičiť, uber váhy aspoň o tretinu a skonči skôr\n  • najviac ti pomôže ísť dnes spať skôr, tréning pokojne presuň na zajtra`, actions: [], intent: 'topic:no-sleep' };
  }

  // "ľahnem si o 22:30 a vstávam o 6:00, koľko to vyjde?"
  const night = question && /\b(?:kolko|vyjde|staci|dost|malo|vyspim)\b/.test(full) && !/\bpriemer|\bkcal|kalori/.test(full) ? sleepSpan(full) : null;
  if (night) {
    const h = Math.floor(night.hours), min = Math.round((night.hours - h) * 60);
    return { text: `😴 Vyjde to na **${h} h${min ? ` ${min} min` : ''}** v posteli, teda ${String(round(night.hours, 1)).replace('.', ',')} hodiny.` + (night.hours < 7 ? ' Dospelý potrebuje 7 až 9 hodín, skús si ľahnúť o niečo skôr.' : ' To je v odporúčanom pásme 7 až 9 hodín, len rátaj aj s časom na zaspanie.') + '\n\nRáno mi napíš, koľko si naozaj spal, a zapíšem to.', actions: [], intent: 'sleep-plan', firm: true };
  }

  // "chcela by som si zapísať pohyb": povie, ako na to
  if (/\b(?:chcem|chcel\w* by som|mozem|potrebujem|idem|rad\w* by som|ako) (?:(?:si|tu|sem|dnes|ti|to) )*(?:zapisat|zaznamenat|pridat|zadat|nahodit)\b/.test(full) && !/\d/.test(full) && !findFoods(full).hits.length && tokens(full).length <= 9) {
    const move = /\bpohyb|\btrening|\bcvic|\bsport|\baktivit/.test(full) || findActivities(full).length > 0, body = /\bvah|\bspan|\bnalad|\bstres/.test(full);
    return { text: move ? '🏃 Jasné. Napíš mi, čo to bolo a ako dlho, napríklad „hodinu som bicykloval“ alebo „behala som 5 km“.' : body ? '✍️ Jasné. Stačí napísať „vážim 82 kg“, „spal som 7 hodín“, „nálada 7“ alebo „stres 4“.' : '🍽️ Jasné. Napíš mi, čo si mal a približne koľko, napríklad „na obed tanier guláša a dva krajce chleba“.', actions: [], firm: true, intent: 'ask' };
  }

  // "ako dlho musím behať, aby som spálila pizzu?" a "keby som si dal dve pivá, koľko ostane?" sa netýka denníka
  let about = question ? askedFoods(full, customIndex(ctx.customFoods)) : [];
  const sport = about.length ? findActivities(full)[0] : undefined;
  // "ako dlho kráčať za jeden croissant?"
  if (about.length && /\b(?:ako dlho|jak dlho|kolko|kelo)\b/.test(full) && /\b(?:krac\w*|chodit|slapat|behat|bezat|bicyklovat|plavat|hybat|cvicit|makat|minut\w*|kilometr\w*|krokov)\b/.test(full) && /\b(?:spal\w*|dol[eu]|prec|vyrovn\w*|za (?:jed\w+|dv\w+|t\w+|cel\w+)|odcvic\w*|odbehat|zo seba)\b/.test(full) && !/\b(?:kcal|kalori\w*) (?:ma|je)\b/.test(full)) {
    return { text: burnFood(ctx, sport?.item || findActivities('chodza')[0].item, about), actions: [], intent: 'burn' };
  }
  if (sport && /\b(?:spal\w*|vybeh\w*|odbeh\w*|vycvic\w*|odcvic\w*|dostal\w* zo seba)\b/.test(full) && /\b(?:ako dlho|kolko)\b/.test(full)) {
    return { text: burnFood(ctx, sport.item, about), actions: [], intent: 'burn' };
  }
  if ((cooks || question && PANTRY.test(full) || AT_HOME.test(full) && !EAT_VERB.test(full) && !/\bkcal|\bkalori/.test(full)) && !PAIN.test(full) && findFoods(full).hits.length) {
    const people = /\bpre (\S+) (?:lud\w*|osob\w*|osoby|deti|hladn\w*)/.exec(full), eaters = people ? parseNumber(people[1]) || 0 : /\bpre (?:dvoch|nas dvoch)\b/.test(full) ? 2 : 0;
    const amounts = eaters > 1 && eaters < 13 ? `\n\n👥 **Na ${eaters} porcie rátaj:** ${findFoods(full).hits.map(h => { const n = norm(h.item.name), one = /smotan|syr|maslo/.test(n) ? 40 : /kurac|morc|bravc|hovadz|ryba|losos/.test(n) ? 150 : /ryza|cestov/.test(n) ? 70 : h.item.portion; return `${h.item.name.replace(/ \(.*$/, '').toLowerCase()} ${one * eaters} g${/ryza|cestov/.test(n) ? ' v suchom stave' : ''}`; }).join(', ')}.` : '';
    return { text: fromPantry(ctx, findFoods(full).hits) + amounts, actions: [], intent: 'pantry', firm: cooks || AT_HOME.test(full), memory: { topic: 'meal', ask: full } };
  }
  // "zajtra na obed budem mať guláš, koľko to bude mať?"
  if (question && about.length && !tells && !sport && /\bkolko\b.*\b(?:bude|budu) (?:to )?(?:mat|mal\w*|kalori\w*|kcal)\b|\bkolko (?:to )?(?:bude|budu)\b/.test(full) && /\b(?:zajtra|budem|budeme|planujem|chystam|dnes|vecer)\b/.test(full)) {
    return { text: nutritionLookup(about, askedNutrient(full), false) + '\n\nZatiaľ som nič nezapísal. Keď to zješ, napíš mi to.', actions: [], intent: 'nutrition', firm: true, memory: { topic: 'nutrition', foods: about.map(nameOf) } };
  }
  // "môžem rezeň?" je to isté ako „zmestí sa mi rezeň?“
  if (!tells && !sport && MAY.test(full) && tokens(full).length <= 6 && !/\b(?:s|so|ked|ak|aj ked)\b/.test(full)) {
    const wish = askedFoods(full, customIndex(ctx.customFoods));
    if (wish.length) return { text: fitsToday(ctx, wish), actions: [], intent: 'fits', firm: true, memory: { topic: 'nutrition', foods: wish.map(nameOf) } };
  }
  if ((about.length || (about = /\b(?:priestor|miesto|rezerv\w*) na\b/.test(full) ? askedFoods(full, customIndex(ctx.customFoods)) : about).length) && !tells && !sport && FITS.test(full) && !findTopic(full, true) && !/\b(?:pri|po|pred) (?:chudnut|diet|trening|cvicen|beh|spanim)\w*|\bkazdy den\b|\bzdrav/.test(full)) {
    return { text: fitsToday(ctx, about), actions: [], intent: 'fits', memory: { topic: 'nutrition', foods: about.map(nameOf) } };
  }

  // "mám pocit, že vôbec nechudnem" je otázka na vlastnú váhu, aj keď bez otáznika
  const stuck = /\bnechudn(?:em|ie)\b|\bvaha (?:mi |sa mi |sa )?(?:stoji|stagnuje|neklesa|nehybe)|\bstojim na mieste\b/.test(full) && !tells;
  if (stuck || (question ? !tells : !!ctx.memory?.query)) {
    const own = answerHistory(message, ctx, question || stuck);
    // "koľko som dnes vypila?" nie je otázka na spánok
    if (own) return own.text.startsWith('🥤') ? { ...own, firm: true } : own;
  }

  if (!question && /\b(?:uz )?(?:nie som|nedrzim|nejem|skoncil\w* som) (?:uz )?(?:na |s )?(?:keto|low ?carb|nizkosacharid)/.test(full) && tokens(full).length <= 7) {
    return { text: '👌 Dobre, jedlá ti odteraz vyberám aj s prílohou. Prvé dni môže váha o kilo či dve stúpnuť, je to voda, ktorá sa so sacharidmi vracia do svalov, nie tuk.', actions: [], intent: 'topic:keto', firm: true };
  }
  // "som na keto": žiadna prednáška, len to platí pre ďalšie návrhy
  if (!question && !tells && tokens(full).length <= 7 && habitsTold(full, 0).includes('keto')) {
    return { text: '👌 Beriem na vedomie, v tomto rozhovore ti budem vyberať jedlá s málom sacharidov.\n\n  • pi dosť vody a jedlo si pokojne prisoľ, prvé dni telo stráca vodu aj soľ\n  • každý deň zelenina, avokádo alebo semienka kvôli vláknine\n  • bielkoviny ku každému jedlu, inak ubúda aj sval\n\nNa chudnutie keto nutné nie je, rozhodujú celkové kalórie. Ak berieš lieky na cukrovku alebo tlak, zmenu najprv povedz **lekárovi**, dávky sa môžu meniť.\n\nNapíš „čo na večeru?“ alebo „jedálniček na deň“.', actions: [], intent: 'topic:keto', firm: true };
  }
  // "čo má najviac železa?", "je banán zdravý?"
  const plants = question && /\bveg(?:an|et)\w*/.test(full) && /bielkovin|protein/.test(full) && !/\bkolko\b/.test(full) ? TOPICS.find(t => t.id === 'vegan') : null;
  if (plants) return { text: plants.answer(ctx, full), actions: [], intent: 'topic:vegan', firm: true };
  // "môžem ísť behať?"
  if (!tells && MOVE.test(full) && tokens(full).length <= 7 && findActivities(full).length) {
    const act = findActivities(full)[0].item, ill = healthOf(ctx.profile, ctx.health);
    if (ill.has('pregnant') || ill.has('heart') || ill.has('pressure')) {
      return { text: ill.has('pregnant') ? '🤰 Najprv sa opýtaj svojho **gynekológa**. Keď je tehotenstvo bez komplikácií a bola si na ten pohyb zvyknutá, v pokojnom tempe býva v poriadku. Ak si s ním predtým nezačala, zostaň pri chôdzi, plávaní alebo cvičení pre tehotné.\n\nPrestaň a zavolaj lekárovi pri krvácaní, bolesti brucha, závrate alebo dýchavičnosti.' : `🩺 ${ill.has('heart') ? 'S chorým srdcom' : 'S vysokým tlakom'} si najprv nechaj povoliť záťaž **lekárom**. Kým nemáš jeho súhlas, zostaň pri pokojnej chôdzi po rovine, pri ktorej sa vieš rozprávať.\n\nPri bolesti na hrudi, dýchavičnosti alebo závrate prestaň a volaj **155**.`, actions: [], intent: 'topic:careful-move', firm: true };
    }
    return { text: `👍 Áno, ak ťa nič nebolí, nemáš teplotu a aspoň trochu si si pospal. ${burnLookup(ctx, act, `${full} 30 min`).split('\n')[0]}\n\n  • po väčšom jedle počkaj aspoň dve hodiny, hodinu predtým stačí banán\n  • prvých päť minút choď pomaly a priprav si vodu\n\nPri horúčke, bolesti v kĺbe alebo závratoch dnes radšej vynechaj. Keď skončíš, napíš mi, ako dlho to trvalo, a zapíšem to.`, actions: [], intent: 'may-move', firm: true };
  }
  const theme = findTopic(full), fact = tells ? null : sourcesOf(full) || ((question || /\bpribera\b/.test(full)) && (!theme || /^(?:lose|gain|meal|healthy)$/.test(theme.id)) ? healthyFood(full, findFoods(full, customIndex(ctx.customFoods)).hits) : null);
  if (fact) return { text: fact, actions: [], intent: 'topic:facts', firm: true };

  const planning = REQUEST.test(full) && !PRINTED.test(full);
  // "a k tomu pivo", "a ešte jablko": pokračuje posledný zápis, aj s jeho jedlom dňa
  const last = (ctx.lastBatch || []).filter(r => r.type === 'food').pop();
  const goesOn = !!last && !question && /^(?:no )?(?:a|aj|plus|este|potom|k tomu|a k tomu|a potom)\b/.test(full);
  // "a pohár vína" po zapísanom jedle je ďalšia položka, nie otázka na alkohol
  const poured = goesOn && /^(?:no )?a (?:(?:jeden|mal[yu]|velk[yu]) )?(?:pohar\w*|sklen\w*|kalis\w*) \w+(?: \w+)?$/.test(full);
  const more = poured || goesOn && /^(?:no |a )*(?:aj|plus|este|k tomu|navyse|potom)\b/.test(full) && tokens(full).length <= 9;
  if (goesOn && parts[0] && !parts[0].meal && !parts[0].dated && !findActivities(full).length) {
    const ago = toEntryDay(last!.data, ctx.now);
    for (const part of parts) { if (part.meal || part.dated) break; part.meal = last!.data.mealType || null; if (ago) part.when = { daysAgo: ago, label: ago === 1 ? 'včera' : ago === 2 ? 'predvčerom' : `pred ${ago} dňami` }; }
  }
  const mine = parts.filter(s => !s.skip && !s.question && !s.future).map(s => s.text).join(' ; ');
  const p: Parse = {
    work: '', full: '', whole: full, actions: [], notes: [], tips: [], asks: [], question, future, meal: null,
    ate: EAT_VERB.test(mine) || HAD_MEAL.test(mine) || (more && !findActivities(full).length && !/\b(?:som|sme)\b/.test(full)),
    logs: LOG_VERB.test(mine), when: { daysAgo: 0, label: 'dnes' }, dated: false, listing: more, before: ''
  };
  detectNight(p, parts, ctx);
  p.before = (ctx.lastBatch || []).map(r => norm(String(r.data.name || ''))).join(' ; ');
  // "včera pizza, dnes šalát": vymenúva jedlá po dňoch, aj to dnešné sa stalo
  const told = parts.filter(s => !s.skip && !s.question && !s.future && findFoods(s.text).hits.length), byDay = !question && new Set(told.map(s => s.when.daysAgo)).size > 1 && told.every(s => tokens(s.text).length <= 8);
  // "8:30 chlieb": kto píše čas pri jedle, zapisuje
  const timed = !question && !future && /^(?:(?:dnes|vcera|rano|vecer|na obed) )*o \d{1,2}(?:\.\d+)? /.test(full) && tokens(full).length <= 12;
  for (const part of parts) { p.listing = more || part.when.day !== undefined || timed || byDay && told.includes(part); detectAll(p, part, planning, ctx); p.before += ' ; ' + part.text; }

  if (p.actions.length) {
    const theme = findTopic(full, true)?.id;
    if (theme === 'sad') p.tips.push('💚 A mrzí ma, čo sa deje. Dnes nemusíš plniť žiadny plán, ozvi sa niekomu blízkemu a buď k sebe láskavý. Keby to bolo na teba veľa, na Linke dôvery Nezábudka 0800 800 566 je niekto nonstop a zadarmo.');
    if (p.actions.some(a => a.kind === 'save' && a.type === 'weight') && /\bvod[aouy]\b|\bvykyv|\bkolis|\bpreco\b|\bcez noc\b|\bpo (?:veceri|obede|jedle)\b|\bako to\b/.test(full)) p.tips.push('💧 Taký výkyv je bežný. Večer a po jedle ukáže váha aj o 1 až 2 kg viac kvôli jedlu, vode a soli, tuk z jedného dňa to nie je. Važ sa ráno nalačno a sleduj trend za pár týždňov.');
    if (theme === 'injury') p.tips.push('🩺 A tú bolesť neber na ľahkú váhu: boľavé miesto pár dní nezaťažuj, a ak to neprejde do týždňa alebo je to ostré či opuchnuté, choď k lekárovi alebo fyzioterapeutovi.');
    return { text: confirmation(p, ctx), actions: p.actions, intent: 'log', pending: p.pending, ...(poured ? { firm: true } : {}) };
  }
  if (p.pending) return { text: p.asks.join('\n'), actions: [], intent: 'ask', pending: p.pending };
  // "svokor vypil tri pivá": celá správa je o niekom inom
  if (!question && !ctx.lastBatch?.length && parts.some(s => s.skip === 'other') && parts.every(s => s.skip === 'other' || s.skip === 'negated') && /\w(?:l|la|li|lo)\b/.test(full) && !/\b(?:mi|mne|ma|so mnou|bol[ei]?|zomrel\w*|umrel\w*|chory|chora)\b/.test(full)) {
    return { text: 'Rozumiem, to sa netýka teba, takže do tvojho denníka nič nezapisujem. Ak si z toho mal aj ty, napíš mi, koľko.', actions: [], intent: 'other' };
  }

  const adjusted = adjustLast(full, ctx);
  if (adjusted) return adjusted;

  // "a čo tá tribitka?" – používateľ pripomína jedlo, ktoré v zápise chýba
  const also = /^a (?:co|este) (?:s |so )?(?:ta |ten |to |tie |tym |tou |tu |moja |moj )?(.+)$/.exec(full);
  if (also && !/vies|mozes|dokazes|umies|robit|dalej|teraz/.test(also[1]) && (ctx.lastBatch || []).some(e => e.type === 'food')) {
    if (findFoods(also[1], customIndex(ctx.customFoods)).hits.length || catalogFind(tokens(also[1]))) {
      return reply(`zjedol som ${also[1]}`, ctx);
    }
    const word = tokens(also[1]).filter(isContentWord).pop();
    if (word) {
      const name = originalWord(message, word);
      return { text: askCalories(name, 1), actions: [], intent: 'ask', pending: { name, count: 1 } };
    }
  }

  const short = tokens(full).length <= 5;
  const has = (re: RegExp) => re.test(full);

  if (!has(/\bako\b/) && has(/\b(zmaz|vymaz|zrus|odstran|vrat)\w*\b.*\b(posledn\w*|zaznam\w*|spat|to)\b|^(zmaz|vymaz|zrus) to\b|^(spat|undo)$/)) {
    return ctx.canUndo
      ? { text: `↩️ Posledný záznam som vymazal:\n${(ctx.lastBatch || []).map(r => `  • ${rowText(r)}`).join('\n')}\n\nKeby si sa pomýlil, napíš „vráť to späť“.`.replace(':\n\n\n', '.\n\n'), actions: [{ kind: 'undo' }], intent: 'undo', memory: { topic: 'removed', removed: ctx.lastBatch } }
      : { text: 'V tomto rozhovore nemám záznam, ktorý by som vedel vrátiť. Staršie záznamy vymažeš v Prehľade.', actions: [], intent: 'undo' };
  }

  if (!question && DROPS.test(full) && findFoods(full).hits.length) return { text: '🤔 Nie som si istý, čo mám vymazať, preto som nič nemenil. Napíš mi to jednou vetou, napríklad „zmaž ryžu“ alebo „vymaž včerajší banán“.', actions: [], intent: 'ask', firm: true, memory: ctx.memory };

  // témy, ktoré by inak zatienil zápis, jedlo alebo plán
  // "lacný obed do krabičky bez mäsa": chce konkrétne jedlo, nie všeobecné rady
  if (/^(?:nejak\w* |prosim |daj mi |chcem |hladam |potrebujem )*(?:lacn|rychl|zdrav|lahk|studen|tepl|jednoduch|dobr|vyzivn|proteinov|nizkokalorick|fit)\w* (?:\w+ )?(?:obed|vecer[au]|ranajky|desiat[au]|olovrant|snack)\b/.test(full) && !/\d ?(?:g|kcal)\b/.test(full) && !findFoods(full).hits.length) {
    const s = mealSuggestion(ctx, full);
    return { text: s.text, actions: [], intent: 'meal', firm: true, memory: { topic: 'meal', ask: full, seen: s.seen, meals: s.meals } };
  }
  const urgent = findTopic(full, true);
  if (urgent) return { text: urgent.answer(ctx, full), actions: [], intent: `topic:${urgent.id}` };

  if (p.asks.length) return { text: p.asks.join('\n'), actions: [], intent: 'ask' };

  if (short && has(/^(ahoj|ahojte|cau|caw|cus|zdravim|dobry den|dobre rano|dobry vecer|servus|nazdar|hey|hi|hello|cauko|dobry)\b/)) {
    return { text: greeting(ctx), actions: [], intent: 'greeting' };
  }
  if (tokens(full).length <= 7 && has(/^(?:(?:tak|no|ok|dik|dakujem|ahoj|idem spat) )*(?:dobru noc|dobrej noci|pekny vecer|krasny vecer|sladke sny|idem spat|pekny den|maj sa|majte sa|zatial ahoj|dovidenia|cau zajtra)\b/)) {
    return { text: has(/\bnoc\b|\bsny\b|\bspat\b|\bvecer\b/) ? '🌙 Dobrú noc a pokojný spánok. Ráno mi pokojne napíš, koľko si spal, zapíšem to.' : '👋 Maj sa pekne! Keď niečo zješ alebo si zacvičíš, stačí mi napísať.', actions: [], intent: 'greeting' };
  }
  if (short && has(/dakujem|vdaka|\bdik\b|diky|si super|super si|parada/)) {
    return { text: pick(['Rado sa stalo! 💪 Ideme ďalej.', 'Nemáš za čo. Som tu, kedykoľvek budeš potrebovať. 🙂', 'S radosťou! Daj vedieť, keď budeš chcieť niečo zapísať alebo poradiť.']), actions: [], intent: 'thanks' };
  }
  if (has(/co (este )?(vsetko )?(este )?(vies|dokazes|umies|zvladnes)|kto si|^pomoc$|^help$|ako (ta|to) pouzivat|ako fungujes|co mozem (napisat|robit)|s cim (mi )?(vies )?pomoz/)) {
    return { text: CAPABILITIES, actions: [], intent: 'capabilities' };
  }

  if (has(/(kolko|co) .*(dnes|zatial).*(zjedol|zjedla|prijal|prijala|najedol|mal|mala)|kolko (mi )?(dnes )?(este )?(zostava|ostava|zvysuje|mozem (este )?(zjest|jest))|dnesn\w* (prijem|kalori\w*|bilanc\w*|prehlad|sumar)|ako som na tom dnes|kolko mam dnes|(mam|je) dnes prijem|prijem (mam )?dnes|bilanc|moj dnesok|dnesny den/)
    || (has(/\bkolko\b.*(ostava|zostava|zvysuje|zvysilo|ostalo|zostalo|mozem .*(zjest|jest|prijat))/) && !has(/\bkg\b|\bkil[oa]?\b|\bvah|schud|zhod/))
    || has(/\bkolko\b.*(bielkovin|protein|sacharid|tukov).*(chyba|ostava|zostava|som (dnes )?(mal|zjed|prijal)|dnes)|\bkolko (mi )?chyba.*(bielkovin|protein|sacharid|tukov)/)) {
    return { text: todayStatus(ctx), actions: [], intent: 'today' };
  }
  const week = has(/\btyzd(?:en|na)\b/) && (question || short) && !has(/\b(?:kg|kil\w*)\b.*\bza tyzden\b|\bdo tyzdna\b|\bkrat\b|\b\d x\b|\b(?:o|pred|na|kazdy) tyzd|\bza tyzden\b.*\b(?:kg|kil\w*)|\braz\b|\b(?:mozem|mam|smiem|da sa|oplati|staci)\b/);
  // "spánok za týždeň", "moje tréningy za týždeň": chce jedno číslo, nie celé zhrnutie
  const single = !tells && has(/\b(?:spanok|spanku|naspal\w*|nalad\w*|stres\w*|trening\w*|pohyb\w*|bielkovin\w*|najkratsi\w*|noc)\b/) && !has(/\ba\b|report|zhrnutie|sumar|ako sa mi dari|vyhodnot|odporuc|ako (?:zlepsit|znizit)/) && (rangeOf(full, ctx.now) || has(/\bpriemer\w*/)) ? answerHistory(/\bnoc\b/.test(full) ? `${message} spánok` : message, ctx, true) : null;
  if (single) return single;
  if ((week || has(/\breport|zhrnutie|sumar|ako sa mi dari|ako som na tom|pokrok|progres|vyhodnot|statistik|prehlad/)) && !has(/jedalnic|nakup|strav|menu|diet/)) {
    return { text: weeklyReportText(ctx), actions: [], intent: 'weekly' };
  }
  if (has(/(moja|aka|aku|akej) .*vah|kolko vazim|kolko .*(ostava|zostava|chyba|mam).*(ciel|schudn|zhod|\bkg\b|\bkil)|kolko (kg|kil\w*) .*(ostava|zostava|chyba)|vyvoj vahy|trend vahy|moju vahu/)) {
    return { text: weightStatus(ctx), actions: [], intent: 'weight' };
  }
  if (has(/\bbmi\b/)) return { text: bmiAnswer(ctx), actions: [], intent: 'bmi' };
  if (has(/\bkolko (kalorii|kcal|energie|toho)?( \w+)? ?(mam|potrebujem|treba|by som mal\w*|mozem)( \w+)? ?(denne|jest|prijat|zjest|mat|za den)\b/) && !has(/ostava|zostava|\beste\b/) || has(/kolko (kalorii|kcal|energie) (denne )?(potrebujem|mam (jest|prijat|zjest|mat)|by som mal\w*)|moj (kaloricky |denny )*(ciel|prijem)|bazal|\bbmr\b|\btdee\b|udrziavac|kaloricky prijem/)) {
    return { text: energyNeeds(ctx), actions: [], intent: 'energy' };
  }

  if (has(/\bkolko\b.*\b(vody|tekutin)\b/)) {
    const water = findTopic('pitny rezim');
    if (water) return { text: water.answer(ctx), actions: [], intent: `topic:${water.id}` };
  }

  const need = has(/potrebujem|mam (jest|prijat|zjest|mat)|denne|by som mal/);
  const foods = askedFoods(full, customIndex(ctx.customFoods));
  const askingValues = has(/kalori|kcal|bielkovin|protein|sacharid|tuk|cukr|hodnot|nutricn|zlozen/);
  const eaten = (hits: FoodHit[], text: string): EngineResult => ({ text, actions: [], intent: 'nutrition', memory: { topic: 'nutrition', foods: hits.map(nameOf) } });
  if (foods.length > 1 && question && has(/\b(lepsi\w*|vhodnejsi\w*|zdravsi\w*|menej|viac|ci|alebo|radsej)\b/) && !need && !planning && !has(/\bspolu\b|\bdokopy\b|\bkolko\b/)) {
    return eaten(foods, compareFoods(foods, full));
  }
  // "cestou domov kebab, bez cibule": kde a ako jedlo bolo, hovorí len ten, kto ho už zjedol
  if (foods.length && !question && !need && !planning && !askingValues && PLACED.test(mine) && findFoods(mine).hits.length && !/\bbez (?:varen|masa|laktoz|lepk)/.test(full)) return answer(`mal som ${message}`, ctx);
  // "proteínová tyčinka a malý redbull": viac jedál bez otázky je zápis
  if (foods.length > 1 && !question && !need && !planning && !askingValues && !/^mal som /.test(message) && !has(/\b(?:alebo|ci|versus|vs|verzus|lepsi\w*|radsej|rozdiel|recept|napad|nic)\b/) && findFoods(mine).hits.length > 1) {
    const logged = answer(`mal som ${message}`, ctx);
    if (logged.actions.length) return logged;
  }
  // "koľko bielkovín má 100 g suchej šošovice a koľko varenej?"
  if (question && foods.length === 1 && has(/\b(?:such|surov|nevaren)\w*\b/) && has(/\b(?:uvaren|varen)\w*\b/)) {
    const pair = Object.entries(DRY).find(([a, b]) => a === foods[0].item.name || b === foods[0].item.name), other = pair && FOODS.find(f => f.name === (pair[0] === foods[0].item.name ? pair[1] : pair[0]));
    if (other) foods.push({ ...foods[0], item: other, end: 0 });
  }
  if (foods.length && !need && !planning && (short || askingValues)) return { ...eaten(foods, nutritionLookup(foods, askedNutrient(full))), weak: !askingValues };
  if (!foods.length && askingValues && !need && !planning) {
    const words = tokens(full).filter(t => isContentWord(t) && !LOOKUP_WORDS.test(t));
    const product = words.length ? catalogFind(words) : null;
    if (product) {
      const hit = catalogHit(product, 1);
      return eaten([hit], nutritionLookup([hit], askedNutrient(full)) + '\n\n📦 Zdroj: databáza Open Food Facts.');
    }
  }

  if (has(/krok\w*/) && has(/denne|mam|treba|potreb|odporuc|kolko/) && !has(/prešiel|presiel|presla|nachodil|spravil|spravila/)) {
    const steps = findTopic('kolko krokov denne');
    if (steps) return { text: steps.answer(ctx), actions: [], intent: `topic:${steps.id}` };
  }
  if (has(/(po|pred) (treningu|treningom|cviceni|cvicenim|posilke|posilkou|behu|behom|zapase|zapasom)/) && has(/jest|zjest|jedl|dat si|najest/)) {
    const fuel = findTopic('jedlo pred treningom a po treningu');
    if (fuel) return { text: fuel.answer(ctx), actions: [], intent: `topic:${fuel.id}` };
  }

  const activity: ActivityItem | null = findActivities(full)[0]?.item || null;
  if (activity && has(/kolko|spal|kalori|kcal/) && !has(/\bplan\b|\bplan(?:y|u|om|ik)\b|kolkokrat|ako casto/)) {
    return { text: burnLookup(ctx, activity, full), actions: [], intent: 'burn' };
  }
  if (activity && future && !has(/plan|ako |kolkokrat/)) {
    return {
      text: `👍 Dobrý plán! ${burnLookup(ctx, activity, full).split('\n')[0]}\n\nKeď to budeš mať za sebou, napíš mi to (napr. „${activity.name.toLowerCase()} 30 minút“) a zapíšem ti to do denníka.`,
      actions: [], intent: 'future-activity'
    };
  }

  if (has(/nakupn\w* zoznam|zoznam (na )?nakup|co (mam )?(na)?kupit|nakup na tyzden/)) {
    // po týždennom jedálničku ide o jeho suroviny
    const from = ctx.memory?.topic === 'menu' && /\btyzden/.test(ctx.memory.said || '') ? ctx.memory : null, said = from ? `${from.said} ; ${full}` : full;
    return { text: shoppingListText(ctx, { ...parseMenuOptions(said, ctx, excludedFoods(said)), ...(from ? { seed: from.seed } : {}) }), actions: [], intent: 'shopping', ...(from ? { memory: from } : {}) };
  }
  if (has(/jedalnic|jedalny listok|menu na (den|dnes|zajtra|cely|tyzden)|co (mam )?jest cely den|plan stravy|stravovac\w* plan|co jest pocas dna|dieta na|diet\w* plan|naplanuj.*(jedl|strav)/)) {
    const opts = parseMenuOptions(full, ctx, excludedFoods(full));
    const another = has(/\b(iny|inak|dalsi|zmen|novy|nove|este jeden)\b/);
    if (has(/tyzden|tyzdn|7 dni|sedem dni|cely tyzden/)) {
      if (another) opts.seed = weekSeed(ctx.now) + Math.floor(Math.random() * 1e6) + 1;
      return { text: weekPlanText(ctx, opts), actions: [], intent: 'menu-week', memory: { topic: 'menu', said: `jedalnicek na tyzden ; ${full}`, seed: opts.seed } };
    }
    const same = { ...opts, seed: Math.floor(Math.random() * 1e9) };
    return { text: dayPlanText(ctx, same), actions: [], intent: 'menu', memory: { topic: 'menu', said: full, meals: offered(buildDayPlan(ctx, same).meals) } };
  }
  if (has(/(co|nieco|navrh\w*|odporuc\w*|porad\w*|tip\w*|recept\w*|inspirac\w*|napad\w*).*(jest|zjest|jedl\w*|ranajk\w*|snidan\w*|obed\w*|vecer\w*|desiat\w*|olovrant|snack|dat si|uvarit|navarit|pod zub)|co si (mam )?dat|co by som (si )?(mal\w* )?(si )?(dat|zjest|jest)\b|som hladn|mam hlad|\b(hrozny|velky|strasny|vlci) hlad|hladujem|co (mam )?(dnes )?varit/)) {
    const s = mealSuggestion(ctx, full);
    return { text: s.text, actions: [], intent: 'meal', firm: dietsHere(full).length > 0, memory: { topic: 'meal', ask: full, seen: s.seen, meals: s.meals } };
  }

  if (has(/cvik|cvicen|cvicit|trening|posiln|spevn|precvic|vyrysov|zosiln|nabrat|chcem (vacs|silnejs|pevnejs)/)) {
    const muscle = MUSCLE_EXERCISES.find(mx => mx.match.test(full));
    if (muscle) {
      return {
        text: `💪 **Cviky na ${muscle.title}**\n\n` + muscle.items.map(i => `  • ${i}`).join('\n') +
          '\n\nVyber si 3–4 cviky a zaraď ich 2× týždenne. Techniku uprednostni pred váhou.',
        actions: [], intent: 'muscle'
      };
    }
  }
  // "daj mi cvičenie doma, mám 20 minút"
  const minutes = durations(full)[0]?.minutes;
  if (has(/cvic|trening|cviky|zacvic/) && has(/\bdoma\b|\bdomac|\bbez (?:cin|nacin|narad|posil|fitk)|\bv izbe\b|\bobyvac/) || (minutes && minutes <= 60 && has(/cvic|trening|cviky/) && has(/\bmam\b|\bcas\b|\bza \d+ min|\bna \d+ min|\d+ minutov/))) {
    return { text: homeSession(ctx, minutes || 25) + (minutes ? '' : '\n\nStačí 3× týždenne, medzi tréningami deň voľna.'), actions: [], intent: 'plan' };
  }
  if (has(/(trening\w*|cvicebn\w*|posilnovac\w*|fitness) plan|plan (cvicen|trening|na cvicen)|zostav.*(plan|trening)|ako (mam )?(zacat )?(cvicit|trenovat)|co (mam )?(dnes )?(cvicit|trenovat)|aky trening|rozpis (cvicen|trening)|navrhni.*trening|chcem zacat cvicit|porad\w* .*(trening|cvicen)|pomoz\w* .*(trening|cvicen)|\b(daj|sprav|urob|vymysli|priprav|napis|chcem|potrebujem)\b.*(trening|cvicenie|cviky)|(chcem|idem|zacnem|zacinam|da sa|ako) .*(cvicit|trenovat)|(cvicit|cvicenie|trening) (doma|bez cinok|bez naradia)|domaci trening/)) {
    const days = /(\d)\s*(?:x|krat|dni|dny|den|treningy|treningov)/.exec(full);
    return { text: workoutPlanText(buildWorkoutPlan(ctx, days ? +days[1] : undefined)), actions: [], intent: 'plan' };
  }

  const topic = findTopic(full);
  if (topic) return { text: topic.answer(ctx, full), actions: [], intent: `topic:${topic.id}` };

  if (foods.length) return { ...eaten(foods, nutritionLookup(foods)), weak: true };
  return { text: FALLBACK, actions: [], intent: 'fallback', fallback: true };
}
