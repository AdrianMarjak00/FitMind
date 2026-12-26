import { OTHERS, When, findMeal, findWhen } from './clauses';
import { findActivities } from './detect-body';
import { dishWords } from './detect-food';
import { ACTIVITIES } from './exercise-db';
import { dayLabel, foodGroup } from './history';
import { todayLine } from './coach';
import { CoachContext, EntryType, num, sortByTime, toEntryDay } from './context';
import { FOODS, FoodItem } from './food-db';
import {
  EAT_VERB, FoodHit, LOG_VERB, UNITS, baseName, catalogFind, catalogHit, customIndex, findFoods, foodEntry, isContentWord
} from './food-text';
import { mealByHour } from './parse';
import type { EngineAction, EngineResult } from './parse';
import type { MealType } from './meal-planner';
import { norm, parseNumber, round, stem, tokens } from './text';
import { DELETE, ORDER, dropPlan, strange } from './remove';
import { durations } from './time-text';

/**
 * Nadväzovanie na to, čo sa v rozhovore práve zapísalo: opravy množstva a jedla,
 * mazanie jednej položky, presun na iný deň alebo jedlo, opakovanie.
 *
 * Posledný zápis sa opravuje ako celok (vrátiť späť a uložiť opravený),
 * starší záznam z denníka sa vymaže a uloží znova.
 */

export interface Row { type: EntryType; data: any; id?: string; }

export const MEAL_AS: Record<MealType, string> = { breakfast: 'raňajky', lunch: 'obed', dinner: 'večeru', snack: 'desiatu' };
const NO = /^(?:(?:nie|no|ale|ja+j|aj+aj|ved|och+|hups|joj|uf|pardon|sorry|sory|prepac|oprava|opravujem|vlastne|teda|aha|ups|oj|ou|moment|pockaj|zle|omyl|omylom|chyba|preklep|preklepol|preklepla|pomylil\w*|pomylila|presnejsie|kecam|klamem|kecy|hm|hmm)\b(?: som sa\b)? ?)+/;
const WAS = /\b(?:bol|bola|bolo|boli|nebol|nebola|nebolo|neboli|mal|mala|malo|mali)\b/;
/** Celý deň sa maže len na jasný pokyn: "vyhodilo mi vyrážku, čo všetko som v sobotu jedol" ním nie je. */
const DROP_IT = '(?:zmaz|vymaz|odstran|zrus|vyhod|odober|skrtni|vyskrtni|zahod)(?:te|at|it|nut)?\\b', DROP_FIRST = new RegExp(`^(?:(?:prosim\\w*|ta|tak|no|ok|dobre|hej|ups|oj|sorry|pardon|teraz|dnes|vcera|mozes|vies|skus|radsej|nie|a|chcem|potrebujem|treba|mi|to|si) )*${DROP_IT}`), DROP_ANY = new RegExp(`\\b${DROP_IT}`);
const dropsDay = (full: string, clause: string): boolean => !/\bco vsetk|\b(?:kolko|preco|kedy|kto)\b/.test(full) && (DROP_FIRST.test(clause) || DROP_ANY.test(clause) && clause.split(' ').length <= 8);
const FROM_DAY: Record<string, string> = { pondelka: 'pondelok', utorka: 'utorok', stredy: 'stredu', stvrtka: 'stvrtok', piatka: 'piatok', soboty: 'sobotu', nedele: 'nedelu' };
const REPEAT = /\b(?:to iste|toto iste|ten isty|ta ista|tu istu|ten samy|taky isty|rovnaky|rovnaku|rovnake|rovnako|to co|zopakuj|este raz|znova to|tak ako|tie iste|ako (?:vcera|predvcerom|rano|naposledy|minule|obvykle))\b/;
/** "vlastne sme mali aj tiramisu": pridáva, neopravuje */
const ALSO = (t: string) => /\b(?:aj|tiez)\b/.test(t) && !/\b(?:nie|namiesto|miesto|ale|zamen\w*|vymen\w*|oprav\w*|nebol\w*)\b/.test(t);
/** "tú horalku nezapisuj, zjedol ju syn", "tie hranolky zjedol kamarát" */
const NOT_MINE = new RegExp(`\\b(?:nezapisuj|nezapis|nerataj|nepocitaj|nezapocitaj)\\w*\\b|\\b(?:zjed|vypil|dojed|dopil)\\w* (?:\\w+ ){0,2}?(?:${OTHERS})\\b|\\b(?:${OTHERS}) (?:mi |to |ho |ju |ich )*(?:zjed|vypil|dojed|dopil)\\w*`);
const THEY_ATE = new RegExp(`\\b(?:${OTHERS})\\b(?: \\w+){0,2}? (?:zjed|vypil|dojed|dopil|mal|mala|mali|dal|dala|dali|jed|pil|papal)\\w*\\b|\\b(?:zjed|vypil|dojed|dopil|mal|dal|jed|pil)\\w* (?:\\w+ ){0,3}?(?:${OTHERS})\\b`);
const amountOrMore = /\b(?:este|tiez|aj|druh\w*|tret\w*|zvysok|zvysn\w*|polovic\w*|polk\w*|jed(?:en|nu|no|na)|dva|dve|tri|styri|pat|sest|\d+)\b/;
/** Nátierky a drobnosti na chlebe, ktoré oprava „chlieb bol s masťou“ nahradí. */
const TOPPING = /^(?:Maslo|Masť|Margarín|Rastlinné maslo|Džem|Lekvár|Nutella|Med|Nátierka|Paštéta|Syr|Šunka|Salám|Bryndza|Tavený syr|Arašidové maslo)/;
const MORE = /^(?:a |aj |k tomu |potom |no )*(?:este|dalsi|dalsie|dalsiu|druhy|druhu|druhe|zopakuj)\b/;

export const gramsOf = (name: string): number | null => { const m = /\((\d+(?:[.,]\d+)?) (?:g|ml)\)/.exec(String(name)); return m ? parseFloat(m[1].replace(',', '.')) : null; };
const itemOf = (name: string): FoodItem | undefined => FOODS.find(f => f.name === baseName(name));
const icon = (d: any) => d.category === 'drink' ? '🥤' : '🍽️';

export function rowText(r: Row): string {
  const d = r.data;
  switch (r.type) {
    case 'food': return `${icon(d)} ${d.name} – ${Math.round(num(d.calories))} kcal`;
    case 'exercise': return `🏃 ${d.type}: ${d.duration} min, približne ${Math.round(num(d.caloriesBurned))} kcal`;
    case 'weight': return `⚖️ Váha: ${d.weight} kg`;
    case 'sleep': return `😴 Spánok: ${d.hours} h`;
    case 'mood': return `😊 Nálada: ${d.score}/10`;
    default: return `😰 Stres: ${d.level}/10`;
  }
}

export function scale(data: any, factor: number): any {
  const d = { ...data };
  for (const key of ['calories', 'protein', 'carbs', 'fats']) d[key] = round(num(d[key]) * factor, key === 'calories' ? 0 : 1);
  d.name = String(d.name).replace(/\((\d+(?:[.,]\d+)?) (g|ml)\)/, (_m, g, u) => `(${Math.round(parseFloat(g.replace(',', '.')) * factor)} ${u})`);
  return d;
}

/** Nové množstvo: gramy priamo, kusy podľa hmotnosti jedného kusu. */
export function resize(data: any, amount: Amount): any | null {
  const now = gramsOf(data.name), item = itemOf(data.name);
  // "mala 400 kcal na 100 g": hmotnosť ostáva, menia sa len kalórie
  if (amount.per100 !== undefined) return now ? resize(data, { kcal: amount.per100 * now / 100 }) : null;
  if (amount.kcal !== undefined) {
    const old = num(data.calories);
    if (!old) return { ...data, calories: Math.round(amount.kcal) };
    const d = scale(data, amount.kcal / old);
    return { ...d, name: data.name, calories: Math.round(amount.kcal) };
  }
  if (amount.grams !== undefined) return now ? scale(data, amount.grams / now) : null;
  const count = amount.count!;
  const times = / ×([\d,.]+)$/.exec(data.name);
  if (times || !now) {
    const d = scale(data, count / (times ? parseFloat(times[1].replace(',', '.')) : 1));
    return { ...d, name: count === 1 ? baseName(data.name) : `${baseName(data.name)} ×${String(count).replace('.', ',')}` };
  }
  const one = item?.piece ?? item?.slice;
  // pol hranoliek je pol porcie, nie pol jednej hranolky
  if (count === 0.5 && one && one < 25) return scale(data, 0.5);
  return scale(data, one ? count * one / now : count);
}

interface Amount { grams?: number; count?: number; kcal?: number; minutes?: number; bare?: number; per100?: number; }

const NUTRIENT = /\b\d+(?:\.\d+)? ?(?:g|gram\w*) (?:bielkovin\w*|protein\w*|sacharid\w*|cukr\w*|tuk\w*|vlaknin\w*)/g;

/** Posledné platné číslo s jednotkou: v "nie 200 ale 150 g" je to 150 g. */
export function readAmount(text: string): Amount | null {
  const per = /\b(\d+(?:\.\d+)?) ?(kcal|kal\w*|kj)(?: (?:je |ma )?(?:na|v|vo|za)|\/) ?(?:kazd\w* )?100 ?(?:g|gram\w*|ml)\b/.exec(text) || /\b(?:na|v|vo) 100 ?(?:g|gram\w*|ml) (?:to )?(?:ma |mal\w* |je |bolo )?(\d+(?:\.\d+)?) ?(kcal|kal\w*|kj)\b/.exec(text);
  if (per) return { per100: per[2] === 'kj' ? +per[1] / 4.184 : +per[1] };
  // "hodinu a pol" aj "len hodinu" je číslo v minútach; "500 m" nie sú minúty
  const spans = durations(text).filter(d => !/\d ?m$/.test(text.slice(d.index, d.index + d.length)));
  // "900 kcal a 40 g bielkovín": gramy živín nie sú množstvo jedla
  const plain = spans.reduceRight((s, d) => `${s.slice(0, d.index)}${d.minutes} min${s.slice(d.index + d.length)}`, text).replace(NUTRIENT, ' ');
  const t = tokens(plain);
  const found: Array<Amount & { denied: boolean; extra?: boolean }> = [];
  for (let i = 0; i < t.length; i++) {
    let n = parseNumber(t[i]);
    if (n === null) {
      if (/^(jedn[aou]?|jeden)$/.test(t[i])) n = 1; else continue;
    }
    // "kávu o 11" je hodina, "o 50 g menej" je množstvo
    if (t[i - 1] === 'o' && n <= 24 && !/^(?:g|gram\w*|ml|dl|l|kg|min\w*|hodin\w*|kcal|kal\w*|ks|kus\w*|viac|menej|dlhs\w*|krats\w*)$/.test(t[i + 1] || '')) continue;
    if (t[i + 1] === 'a' && t[i + 2] === 'pol') { n += .5; t.splice(i + 1, 2); }
    const denied = /^(?:nie|neboli|nebol|nebola|nebolo|namiesto|nemal|nemala)$/.test(t[i - 1] || '') || (/^(?:to|tam|len|ich|som|toho)$/.test(t[i - 1] || '') && /^(?:nie|neboli|nebol|nebola|nebolo|nemal|nemala)$/.test(t[i - 2] || ''))
      || /^min/.test(t[i + 1] || '') && /^(?:to )?(?:nebol|nebola|nebolo|neboli)\b/.test(t.slice(i + 2, i + 4).join(' '));
    const next = t[i + 1] || '', size = found.length;
    const u = UNITS.get(stem(next));
    if (/^(?:kcal|kalor|kal$|cal$)/.test(next)) found.push({ kcal: n, denied });
    else if (/^kj$/.test(next)) found.push({ kcal: Math.round(n / 4.184), denied });
    else if (/^(?:min|minut)/.test(next)) found.push({ minutes: n, denied });
    else if (/^(?:h|hod|hodin)/.test(next)) found.push({ minutes: n * 60, denied });
    else if (u?.kind === 'amount') found.push({ grams: n * u.value, denied });
    else if (n >= 20 && !u) found.push({ bare: n, denied });
    else found.push({ count: n, denied });
    // "boli štyri, ešte jednu som dojedla": platí súčet, nie posledný kus
    if (t[i - 1] === 'este' && found.length > size) found[size].extra = true;
  }
  const good = found.filter(f => !f.denied && (!f.extra || found.every(x => x.extra || x.denied)));
  const last = good[good.length - 1];
  if (!last) return null;
  // "nie 200 ale 150 g", "nie 2 ale 3": číslo bez jednotky zdedí jednotku toho druhého
  if (last.bare !== undefined) {
    const other = found.find(f => f !== last && f.grams !== undefined);
    return other ? { grams: last.bare } : last;
  }
  return last;
}

function edited(ctx: CoachContext, before: Row[], after: Row[], head: string, actions: EngineAction[], shown: Row[]): EngineResult {
  const sum = (rows: Row[], key: string) => rows.filter(r => r.type === 'food' && toEntryDay(r.data, ctx.now) === 0).reduce((s, r) => s + num(r.data[key]), 0);
  const lines = [head, ...shown.map(r => `  • ${rowText(r)}`)];
  if ([...before, ...after].some(r => r.type === 'food')) {
    lines.push('', ...todayLine(ctx, {
      calories: Math.round(sum(after, 'calories') - sum(before, 'calories')),
      protein: Math.round(sum(after, 'protein') - sum(before, 'protein')), burned: 0
    }));
  }
  const foods = after.filter(r => r.type === 'food').map(r => r.data.name);
  return { text: lines.join('\n'), actions, intent: 'edit', memory: foods.length ? { topic: 'log', foods } : undefined };
}

/** Prepíše posledný zápis: vráti ho späť a uloží opravený. */
function rewrite(ctx: CoachContext, batch: Row[], next: Row[], head: string, shown: Row[]): EngineResult {
  const actions: EngineAction[] = [{ kind: 'undo' }, ...next.map(r => ({ kind: 'save' as const, type: r.type, data: r.data, label: '' }))];
  const lost = batch.filter(r => shown.includes(r) && !next.includes(r));
  const result = edited(ctx, batch, next, head, actions, shown);
  return lost.length ? { ...result, memory: { topic: 'removed', removed: lost } } : result;
}

/** Opraví jeden riadok: z posledného zápisu alebo starší z denníka. */
export function change(ctx: CoachContext, batch: Row[], row: Row, data: any | null, head: string): EngineResult | null {
  if (batch.includes(row)) {
    const next = data ? batch.map(r => r === row ? { type: r.type, data } : r) : batch.filter(r => r !== row);
    return rewrite(ctx, batch, next, head, data ? [{ type: row.type, data }] : [row]);
  }
  if (!row.id) return null;
  const { id: _id, timestamp, ...rest } = row.data;
  // pri staršom zázname povie, z ktorého dňa je
  const ago = toEntryDay(row.data, ctx.now);
  if (ago > 0 && !/Presunul/.test(head)) head = head.replace(/:$/, ` (${dayLabel(ago, ctx.now)}):`);
  const actions: EngineAction[] = [{ kind: 'remove', type: row.type, id: row.id }];
  if (data) actions.push({ kind: 'save', type: row.type, label: '', data: { ...data, date: data.date || timestamp } });
  const old: Row = { type: row.type, data: { ...rest, date: timestamp } };
  const result = edited(ctx, [old], data ? [{ type: row.type, data }] : [], head, actions, [data ? { type: row.type, data } : row]);
  return data ? result : { ...result, memory: { topic: 'removed', removed: [old] } };
}

/** "jeden rožok daj preč", "to druhé pivo zruš", "posledné vajce škrtni": z viacerých kusov ubudne len toľko. */
function fewer(ctx: CoachContext, batch: Row[], row: Row, text: string): EngineResult | null {
  if (row.type !== 'food') return null;
  // "zmaž polovicu ryže", "vymaž dve tretiny pizze", "zmaž pol ryže"
  const share = /\b(?:(dve|2|tri|3) )?(polovic|polk|tretin|stvrtin|pol\b(?! (?:kus|porci)))\w*/.exec(text), part = share && (share[2] !== 'pol' || !itemOf(row.data.name)?.piece) ? (parseNumber(share[1] || '') ?? 1) / (share[2] === 'tretin' ? 3 : share[2] === 'stvrtin' ? 4 : 2) : 0;
  if (part > 0 && part < 1) return change(ctx, batch, row, scale(row.data, 1 - part), '✅ Opravil som:');
  const less = readAmount(text) ?? (/\b(?:druh(?:e|y|u|a)|tret(?:ie|i|iu|ia)|posledn(?:e|y|u|a))\b(?! (?:zaznam|zapis|jedlo))/.test(text) ? { count: 1 } : null);
  const weight = gramsOf(row.data.name), one = itemOf(row.data.name)?.piece;
  const off = less ? less.grams ?? (less.count && one ? less.count * one : 0) : 0;
  return weight && off > 0 && off < weight * 0.95 ? change(ctx, batch, row, scale(row.data, (weight - off) / weight), '✅ Opravil som:') : null;
}

/** Vymaže viac záznamov z denníka naraz. Pamätá si ich, aby sa dali vrátiť. */
function wipe(ctx: CoachContext, gone: Row[], head: string): EngineResult {
  const old = gone.map(r => { const { id: _id, timestamp, ...d } = r.data; return { type: r.type, data: { ...d, date: timestamp } } as Row; });
  return { firm: true, ...edited(ctx, old, [], head, gone.map(r => ({ kind: 'remove' as const, type: r.type, id: r.id! })), old), memory: { topic: 'removed', removed: old } };
}

/** Vymaže práve tieto riadky, či sú z posledného zápisu alebo z denníka. */
function dropRows(ctx: CoachContext, batch: Row[], gone: Row[], head = '🗑️ Vymazal som:'): EngineResult | null {
  if (gone.length === 1) { const r = change(ctx, batch, gone[0], null, head); return r && { ...r, firm: true }; }
  if (gone.every(r => batch.includes(r))) return { ...rewrite(ctx, batch, batch.filter(r => !gone.includes(r)), head, gone), firm: true };
  // riadok z posledného zápisu nemá id, jeho dvojča v denníku áno
  const old = gone.map(r => r.id ? r : diary(ctx, r.type).find(x => x.id && (r.type !== 'food' || x.data.name === r.data.name) && toEntryDay(x.data, ctx.now) === toEntryDay(r.data, ctx.now))).filter(Boolean) as Row[];
  return old.length === gone.length ? wipe(ctx, old.filter((r, i) => old.findIndex(x => x.id === r.id) === i), head) : null;
}

/** Deň v pokyne na mazanie: "z dneška", "včerajší banán", "zo stredy" */
const dayOf = (t: string, now: Date, raw?: string): number | null => /\bdnes/.test(t) ? 0 : /\bpredvcer/.test(t) ? 2 : /\bvcera/.test(t) ? 1
  : findWhen(t.replace(/\b(?:teraz|prave)\b/g, ' ').replace(/\b(?:z|zo) (pondelka|utorka|stredy|stvrtka|piatka|soboty|nedele)\b/, (_all, d) => `v ${FROM_DAY[d]}`), now, raw)?.daysAgo ?? null;
const still = (text: string): EngineResult => ({ text, actions: [], intent: 'edit', firm: true });

/** "zmaž všetko z dneška okrem ryže", "kuracie nechaj, zmaž ryžu", "zmaž dnešnú ryžu a včerajší banán". Čomu nerozumie, to nemaže. */
function selective(message: string, full: string, ctx: CoachContext, batch: Row[]): EngineResult | null {
  const plan = dropPlan(message), now = ctx.now, own = customIndex(ctx.customFoods);
  // "kolega vyhodil pečivo", "pomôže, keď vyhodím syry?" nie je pokyn
  if (!plan || !plan.held && !ORDER.test(full)) return null;
  const drop = plan.drop.join(' ; '), clause = message.split(/[,;.!?]/).map(norm).find(c => DELETE.test(c)) || full;
  const hitsOf = (t: string) => findFoods(t, own).hits, every = [...batch, ...(['food', 'exercise', 'weight', 'sleep', 'mood', 'stress'] as EntryType[]).flatMap(t => diary(ctx, t))];
  const pickRows = (t: string, rows: Row[]): { rows: Row[]; miss: string[] } => {
    const hits = hitsOf(t), miss: string[] = [], got: Row[] = [];
    for (const h of hits) { const r = rows.find(x => x.type === 'food' && baseName(x.data.name) === h.item.name) || named(t.slice(h.at, h.end), rows, ctx); if (r) got.push(r); else miss.push(h.item.name); }
    if (!hits.length) { const r = named(t, rows, ctx); if (r) got.push(r); }
    return { rows: got, miss };
  };
  // "nechaj denník tak, ako bol": žiadne konkrétne jedlo na nechanie
  plan.keep = plan.keep.filter(k => strange(k).length || hitsOf(k).length || findMeal(k));
  const goals = piecesOf(plan.drop, now, own), several = new Set(goals.map(g => g.day)).size > 1 || goals.filter(g => findMeal(g.text)).length > 1;
  // "zmaž všetko z dneška krem ryže": či ryžu zmazať alebo nechať, sa nedá povedať
  if (plan.drop.some(p => /\b(?:vsetko|jedlo)\b/.test(p) && hitsOf(p).length) && !/\?/.test(message)) return unclearDrop;
  const whole = !several && !hitsOf(drop).length && (/\bvsetk/.test(drop) || WHOLE_DAY.test(drop)
    || plan.keep.length > 0 && !!drop && (!!findMeal(drop) || /\bjedl[oa]\b/.test(drop)) && !strange(drop).length);
  if (whole) {
    if (/^(?:a )?da sa\b/.test(full) || !dropsDay(full, clause) || /\?/.test(message) && !/\b(?:mozes|vies|vedel|mohol)\b/.test(full)) return null;
    const about = [drop, ...plan.other].join(' '), odd = strange(about.replace(/\bdobr[eyu] (?:rano|vecer|den)\b/g, ' '));
    if (odd.length || plan.unsure) return odd.length > 3 || /\?/.test(message) ? null : still('🤔 Nie som si istý, čo presne mám vymazať, preto som nič nezmenil. Napíš napríklad „vymaž všetko z dneška“, „vymaž dnešný obed“ alebo „zmaž všetko z dneška okrem ryže“.');
    const meal = findMeal(about.replace(/\bdobr[eyu] (?:rano|vecer)\b/g, ' ')), day = dayOf(full, now, message) ?? (meal ? 0 : null);
    // "vymaž celý včerajšok", "všetko aj s cvičením": jedlo aj pohyb; "všetko zo včera" je len jedlo
    const both = WHOLE_DAY.test(about) || /\b(?:a|aj|vratane|spolu) (?:s |so )?(?:cvicen|trening|pohyb|aktivit|sport)/.test(full);
    const types: EntryType[] = both && !meal ? ['food', 'exercise'] : [/\b(?:cvicen|trening|pohyb|aktivit|sport)/.test(about) ? 'exercise' : 'food'], type = types[0], what = both && !meal ? 'jedlo ani cvičenie' : type === 'food' ? 'jedlo' : 'cvičenie';
    const rows = day === null ? batch : types.flatMap(t => diary(ctx, t)).filter(r => r.id && toEntryDay(r.data, now) === day && (!meal || r.data.mealType === meal)).reverse();
    if (day === null && !plan.keep.length) return batch.length || plan.held || /\bda sa\b|\bako\b/.test(full) ? null : still('🤔 Neviem, z ktorého dňa to mám vymazať, preto som nič nezmenil. Napíš napríklad „vymaž všetko z dneška“ alebo „vymaž všetko zo včera“.');
    const label = day === null ? '' : dayLabel(day, now), at = meal ? `na ${MEAL_AS[meal as MealType]}` : '';
    if (!rows.length && day !== null) return still(`${label.replace(/^./, c => c.toUpperCase())} ${at ? `${at} ` : ''}nemám zapísané žiadne ${what}, takže nie je čo vymazať.`);
    // "okrem behu": pohyb sa pri mazaní jedla nemaže, stačí, že tam je
    const near = day === null ? batch : every.filter(r => toEntryDay(r.data, now) === day);
    const kept: Row[] = [];
    for (const k of plan.keep) {
      const hits = hitsOf(k), m = hits.length ? null : findMeal(k);
      const same = m ? rows.filter(r => r.data.mealType === m) : hits.length ? rows.filter(r => hits.some(h => baseName(r.data.name) === h.item.name)) : [], got = pickRows(k, near);
      if (/\b(?:cvicen|trening|pohyb|aktivit|sport)/.test(k)) same.push(...near.filter(r => r.type === 'exercise'));
      if (!same.length && !got.rows.length || !m && got.miss.length) {
        if (day === null) return still('Neviem, z ktorého dňa to mám vymazať, preto som nič nezmenil. Napíš napríklad „vymaž všetko z dneška okrem ryže“.');
        return still(`${label.replace(/^./, c => c.toUpperCase())} v denníku nevidím to, čo mám nechať (${got.miss.length ? got.miss.join(', ').toLowerCase() : k}), preto som radšej nič nevymazal. Pozri si denník a napíš mi, čo mám zmazať.`);
      }
      kept.push(...same, ...got.rows);
    }
    const gone = rows.filter(r => !kept.some(k => k === r || !!k.id && k.id === r.id));
    if (!gone.length) return still('Okrem toho tam nič iné nie je, takže nie je čo vymazať.');
    if (day === null) return dropRows(ctx, batch, gone);
    const others = (['food', 'exercise', 'weight', 'sleep', 'mood', 'stress'] as EntryType[]).some(t => !types.includes(t) && diary(ctx, t).some(r => toEntryDay(r.data, now) === day));
    const r = wipe(ctx, gone, `🗑️ Vymazal som ${types.length > 1 ? 'jedlo aj cvičenie' : kept.length || meal ? (type === 'food' ? 'jedlo' : 'cvičenie') : type === 'food' ? 'všetko jedlo' : 'všetko cvičenie'} (${[label, at].filter(Boolean).join(', ')}):`);
    return { ...r, text: `${r.text}\n\n${kept.length ? `Nechal som: ${kept.map(k => k.data.name || k.data.type || 'ostatné záznamy').filter((n, i, a) => a.indexOf(n) === i).join(', ')}. ` : others && !meal ? 'Ostatné záznamy z toho dňa ostali. ' : ''}Ak to bol omyl, napíš „vráť to späť“.` };
  }
  if (!plan.drop.length) return plan.held ? still('👌 Dobre, nič nemažem, zápis ostáva, ako je.') : null;
  if (/\b(?:pridaj|zapis|dopln|namiesto|miesto)\b|\bdaj\b(?! (?:to |ten |tu |tie )?prec)/.test(full)) return null;
  // "zmaž ryžu a kuracie bolo len 100 g": popri mazaní sa jedno jedlo opravuje
  const rest = plan.other.join(' '), fix = /\b(?:uprav|oprav|zmen|nastav|bol[aoi]?)\b/.test(rest) && hitsOf(rest).length === 1 && !EAT_VERB.test(rest) ? readAmount(rest) : null;
  const clear = goals.some(g => hitsOf(g.text).length || findMeal(g.text) || findActivities(g.text).length || /\bvsetk/.test(g.text) || WHOLE_DAY.test(g.text) || named(g.text, every, ctx));
  if (!plan.keep.length && !fix && (!clear || goals.length < 2 || goals.every(g => hitsOf(g.text).length) && hitsOf(full).length === 1)) return null;
  if (!goals.length) return plan.keep.length ? still('🤔 Nie som si istý, čo mám vymazať, preto som nič nezmenil. Napíš mi to napríklad „zmaž ryžu“.') : null;
  const gone: Row[] = [], miss: string[] = [];
  for (const { text: p, day } of goals) {
    const hits = hitsOf(p), meal = findMeal(p), acts = findActivities(p).length > 0, inDay = every.filter(r => day === null || toEntryDay(r.data, now) === day);
    if (hits.length) {
      const base = meal ? inDay.filter(r => r.data.mealType === meal) : inDay, got = pickRows(p, base);
      if (readAmount(p) !== null && got.rows.some(r => fewer(ctx, batch, r, p))) return still('🤔 Po častiach to neviem vymazať naraz, preto som nič nezmenil. Napíš mi to po jednom, napríklad „zmaž jeden rožok“.');
      gone.push(...(/\bvsetk/.test(p) ? base.filter(r => got.rows.some(g => baseName(g.data.name || '') === baseName(r.data.name || '') && g.type === r.type)) : got.rows)); miss.push(...got.miss);
    } else if (meal && !acts) {
      const at = day ?? 0, rows = diary(ctx, 'food').filter(r => r.id && toEntryDay(r.data, now) === at && r.data.mealType === meal).reverse();
      if (rows.length) gone.push(...rows); else miss.push(`${dayLabel(at, now)} ${meal === 'snack' ? 'maškrty' : MEAL_AS[meal as MealType]}`);
    } else if (/\bvsetk/.test(p) || WHOLE_DAY.test(p)) {
      if (day === null) return unclearDrop;
      const rows = (WHOLE_DAY.test(p) ? ['food', 'exercise'] as EntryType[] : ['food'] as EntryType[]).flatMap(t => diary(ctx, t)).filter(r => r.id && toEntryDay(r.data, now) === day).reverse();
      if (rows.length) gone.push(...rows); else miss.push(`${dayLabel(day, now)} žiadny záznam`);
    } else {
      const r = named(p, inDay, ctx);
      // časť pokynu nedáva zmysel: nemaže sa ani zvyšok
      if (!r && !acts) return unclearDrop;
      if (r) gone.push(r); else miss.push(findActivities(p)[0].item.name);
    }
  }
  const spare = plan.keep.map(k => pickRows(k, every)), kept = spare.flatMap(k => k.rows), sure = gone.filter((r, i) => gone.indexOf(r) === i && !kept.includes(r) && !kept.some(k => !!k.id && k.id === r.id));
  if (!sure.length) return still('Toto jedlo v denníku za posledné dni nevidím, takže som nič nevymazal.');
  const days = sure.map(r => toEntryDay(r.data, now)).filter((d, i, a) => a.indexOf(d) === i).sort((a, b) => a - b), head = `🗑️ Vymazal som${days.some(d => d > 0) ? ` (${days.map(d => dayLabel(d, now)).join(', ')})` : ''}:`;
  const other = fix ? pickRows(rest, every.filter(r => toEntryDay(r.data, now) === (dayOf(rest, now) ?? days[0]))).rows[0] : undefined, size = other && fix && fix.minutes === undefined && resize(other.data, fix.bare !== undefined ? { grams: fix.bare } : fix);
  if (fix && !size) return still('🤔 Neviem to spraviť naraz, preto som nič nezmenil. Napíš mi to v dvoch správach, napríklad „zmaž ryžu“ a potom „kuracie bolo 100 g“.');
  const r = size ? dropAndFix(ctx, sure, other!, size, head) : dropRows(ctx, batch, sure, head);
  return r && miss.length ? { ...r, text: `${r.text}\n\nToto v denníku nevidím: ${miss.join(', ').toLowerCase()}.` } : r;
}

const WHOLE_DAY = /\bcel\w* (?:\w+ )?(?:den|dna|dennik)\b|\b(?:dnesok|vcerajsok|predvcerajsok)\b|\b(?:dnesn|vcerajs|predvcerajs)\w* (?:den|dna)\b/;
const unclearDrop = still('🤔 Nie som si istý, čo presne mám vymazať a čo nechať, preto som nič nezmenil. Napíš mi to napríklad „zmaž všetko z dneška okrem ryže“, „zmaž dnešný obed“ alebo „zmaž ryžu“.');
/** Časti pokynu aj s dňom: "obed z dneška a večeru zo včera", "včerajší obed a večeru", "všetko zo včera aj z dneška". */
function piecesOf(drop: string[], now: Date, own: ReturnType<typeof customIndex>): Array<{ text: string; day: number | null }> {
  const out: Array<{ text: string; day: number | null }> = [], after: boolean[] = [];
  for (const p of drop) {
    const day = dayOf(p, now), says = findFoods(p, own).hits.length > 0 || !!findMeal(p) || findActivities(p).length > 0 || /\bvsetk|\bcvicen|\btrening|\bpohyb/.test(p) || WHOLE_DAY.test(p), odd = strange(p).length > 0;
    if (!says && !odd && day === null) continue;
    // "… aj z dneška": to isté z ďalšieho dňa
    const last = out[out.length - 1];
    if (!says && !odd && !last) continue;
    out.push({ text: says || odd ? p : last.text.replace(/\b(?:z|zo) \w+$|\b(?:dnes\w*|vcera\w*|predvcer\w*)\b/g, ' ').trim(), day });
    after.push(day !== null && (!says || /(?:\b(?:z|zo|v|vo) \w+|\b(?:dnes|dneska|vcera|predvcerom))$/.test(p) && !/^(?:z|zo|v|vo|dnes\w*|vcera\w*|predvcer\w*) ?(?:dnesk\w*|vcera\w*|predvcer\w*)? ?$/.test(p)));
  }
  // deň až na konci platí aj pre to, čo je pred ním: "pizzu a halušky zo včera"
  for (let i = out.length - 2; i >= 0; i--) if (out[i].day === null && after[i + 1]) { out[i].day = out[i + 1].day; after[i] = true; }
  // deň na začiatku platí ďalej: "včerajší obed a večeru"
  for (let i = 1; i < out.length; i++) if (out[i].day === null) out[i].day = out[i - 1].day;
  return out;
}

/** Zmaže jedno a opraví druhé naraz. */
function dropAndFix(ctx: CoachContext, gone: Row[], row: Row, data: any, head: string): EngineResult | null {
  const real = (r: Row) => r.id ? r : diary(ctx, r.type).find(x => x.id && x.data.name === r.data.name && toEntryDay(x.data, ctx.now) === toEntryDay(r.data, ctx.now));
  const all = gone.map(real), fixed = real(row);
  if (!fixed || all.some(r => !r || r === fixed)) return null;
  const drop = wipe(ctx, all as Row[], head), edit = change(ctx, [], fixed, data, '✅ Opravil som:');
  return edit && { ...drop, text: `${drop.text.split('\n\n')[0]}\n\n${edit.text.split('\n\n')[0]}`, actions: [...drop.actions, ...edit.actions] };
}

const ERASED = /\b(?:zmazal|vymazal|odmazal|zmazan|vymazan)\w*\b/;
/** O mazaní sa len hovorí: povie, čo naozaj zmazal, a ponúkne vrátenie. */
function erased(full: string, ctx: CoachContext): EngineResult {
  const trash = (ctx.memory?.trash || []).flat(), hits = findFoods(full, customIndex(ctx.customFoods)).hits, row = hits.length ? named(full, trash, ctx) : trash[0], name = (r: Row) => String(r.data.name || r.data.type || 'záznam');
  if (row) return { ...still(`🗑️ Áno, v tomto rozhovore som vymazal: ${name(row)}. Urobil som to preto, že som tak rozumel tvojej správe. Ak to bol omyl, napíš „vráť to späť“ a zapíšem to znova.`), memory: ctx.memory };
  const here = hits.length ? named(full, diary(ctx, 'food').filter(r => toEntryDay(r.data, ctx.now) === 0), ctx) : null;
  return { ...still(here ? `👌 V tomto rozhovore som nič také nevymazal a v denníku to stále je: ${name(here)}. Nič teraz nemením.` : '👌 V tomto rozhovore som nič také nevymazal. Záznam zmazaný inde vrátiť neviem, ale stačí mi napísať, čo to bolo a koľko, a zapíšem to znova.'), memory: ctx.memory };
}

/** "vráť to", "vráť ryžu", "vráť tú kašu": vráti, čo v tomto rozhovore zmazal, aj po ďalších otázkach. */
export function restore(message: string, full: string, ctx: CoachContext): EngineResult | null {
  const trash = ctx.memory?.trash || [], own = customIndex(ctx.customFoods);
  if (/\?/.test(message) && !/\b(?:mozes|vies|da sa)\b/.test(full) || !/\b(?:vrat|obnov)(?:te|it)?\b|\b(?:daj|hod|zapis|pridaj)(?:te)? (?:\w+ ){0,4}?(?:spat|naspat|nazad)\b/.test(full) || tokens(full).length > 9 || /\b(?:oprav|zmen|uprav)u\b|\bzaznam z\b/.test(full)) return null;
  const hits = findFoods(full, own).hits, acts = findActivities(full);
  if (hits.length || acts.length) {
    for (const group of trash) {
      const rows = hits.map(h => group.find(r => r.type === 'food' && baseName(r.data.name) === h.item.name) || named(full.slice(h.at, h.end), group, ctx)).concat(acts.map(a => group.find(r => r.type === 'exercise' && r.data.type === a.item.name) || null)).filter((r, i, a): r is Row => !!r && a.indexOf(r) === i);
      if (!rows.length) continue;
      const left = trash.map(g => g.filter(r => !rows.includes(r))).filter(g => g.length);
      return { ...add(ctx, rows, '✅ Vrátil som späť do denníka:'), firm: true, memory: { topic: 'log', foods: rows.filter(r => r.type === 'food').map(r => r.data.name), trash: left, last: 'cut' } };
    }
    return tokens(full).length > 6 ? null : { ...still('Toto som v tomto rozhovore nevymazal, takže nie je čo vrátiť. Ak to má byť v denníku, napíš mi, koľko toho bolo, a zapíšem to.'), memory: ctx.memory };
  }
  if (ctx.memory?.last !== 'cut' || ctx.memory.topic === 'held') return null;
  if (!trash.length) return { ...still('👌 Všetko, čo som v tomto rozhovore vymazal, je už späť v denníku.'), memory: ctx.memory };
  return { ...add(ctx, trash[0], '✅ Vrátil som späť do denníka:'), firm: true, memory: { topic: 'log', foods: trash[0].filter(r => r.type === 'food').map(r => r.data.name), trash: trash.slice(1), last: 'cut' } };
}

/** "ryže bolo 150 g a kuracieho 200 g", "guláš 400 g a chlieb 80 g": každé jedlo dostane svoje množstvo. */
function several(message: string, ctx: CoachContext, batch: Row[], foods: Row[]): EngineResult | null {
  const full = norm(message), parts = message.split(/[;\n]|,(?!\d)|\s(?:a|aj)\s/).map(norm).filter(Boolean), own = customIndex(ctx.customFoods);
  if (parts.length < 2 || parts.length > 5 || /\?/.test(message) || EAT_VERB.test(full) || LOG_VERB.test(full) || DELETE.test(full) || /\b(?:este|dalsi\w*|potom|neskor|nie|ne\w+l[aio]?|zajtra|budem|dam)\b/.test(full)) return null;
  const said = parts.map(p => ({ hits: findFoods(p, own).hits, size: readAmount(p), was: WAS.test(p) }));
  if (!said.every(x => x.hits.length === 1 && x.size && x.size.minutes === undefined) || new Set(said.map(x => x.hits[0].item.name)).size < parts.length) return null;
  const was = said.some(x => x.was), rows = said.map((x, i) => named(parts[i], foods, ctx));
  if (rows.every(r => !r) || !was && rows.some(r => !r) || findWhen(full, ctx.now, message)?.daysAgo) return null;
  if (rows.some(r => !r) || new Set(rows).size < rows.length) return still('🤔 Neviem, ktorému jedlu patrí ktoré množstvo, preto som nič nezmenil. Napíš mi to po jednom, napríklad „ryže bolo 150 g“.');
  const data = said.map((x, i) => resize(rows[i]!.data, x.size!.bare !== undefined ? { grams: x.size!.bare } : x.size!));
  if (data.some(d => !d || d.calories >= 8000)) return null;
  const next = batch.map(r => { const i = rows.indexOf(r); return i < 0 ? r : { type: r.type, data: data[i] }; });
  return rewrite(ctx, batch, next, '✅ Opravil som:', next.filter((_r, i) => rows.includes(batch[i])));
}

/** Záznamy z denníka, od najnovšieho. */
export function diary(ctx: CoachContext, type: EntryType): Row[] {
  return sortByTime(ctx.entries[type]).reverse().map(e => ({ type, data: e, id: e.id }));
}

/** Záznam, ktorý používateľ menuje: "ten chlieb", "beh", "váhu", "tá ryba" (treska). */
export function named(text: string, rows: Row[], ctx: CoachContext): Row | null {
  const hits = findFoods(text, customIndex(ctx.customFoods)).hits;
  for (const h of hits) {
    const exact = rows.find(r => r.type === 'food' && baseName(r.data.name) === h.item.name);
    if (exact) return exact;
  }
  const words = tokens(text).filter(w => w.length >= 3 && (isContentWord(w) || hits.length)).map(stem);
  const near = rows.find(r => r.type === 'food' && tokens(norm(baseName(r.data.name))).some(w => w.length >= 3 && words.includes(stem(w))));
  if (near) return near;
  const act = findActivities(text).map(a => rows.find(r => r.type === 'exercise' && r.data.type === a.item.name)).find(Boolean);
  if (act) return act;
  const group = foodGroup(text);
  const like = group && rows.find(r => r.type === 'food' && group.test(norm(r.data.name)));
  if (like) return like;
  const kinds: Array<[RegExp, EntryType]> = [[/\b(cvicen|trening|pohyb|aktivit)/, 'exercise'], [/\bvah/, 'weight'], [/\bspan/, 'sleep'], [/\bnalad/, 'mood'], [/\bstres/, 'stress']];
  const kind = kinds.find(([re]) => re.test(text));
  return kind ? rows.find(r => r.type === kind[1]) || null : null;
}

export function hitsIn(text: string, ctx: CoachContext, catalog = true): FoodHit[] {
  const own = findFoods(text, customIndex(ctx.customFoods)).hits;
  if (own.length || !catalog) return own;
  const words = dishWords(text);
  const found = words.length ? catalogFind(words) : null;
  return found ? [catalogHit(found, 1)] : [];
}

function dateFor(daysAgo: number, meal: MealType | undefined, now: Date): string | undefined {
  if (!daysAgo) return undefined;
  const hour = { breakfast: 8, lunch: 12.5, snack: 15, dinner: 19 }[meal || 'lunch'];
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, Math.floor(hour), hour % 1 * 60).toISOString();
}

/** Riadok z denníka bez údajov, ktoré patria len pôvodnému záznamu. */
function copyOf(r: Row, extra: any = {}): Row {
  const { id: _i, timestamp: _t, date: _d, ...d } = r.data;
  return { type: r.type, data: { ...d, ...extra } };
}

export function add(ctx: CoachContext, rows: Row[], head: string): EngineResult {
  const actions: EngineAction[] = rows.map(r => ({ kind: 'save', type: r.type, data: r.data, label: r.data.name || '' }));
  return { ...edited(ctx, [], rows, head, actions, rows), intent: 'log' };
}

/** Presunie jeden záznam na iný deň alebo jedlo dňa. */
export function moved(r: Row, when: When | null, meal: MealType | null, now: Date): Row {
  const m = (r.type === 'food' ? meal || r.data.mealType : undefined) as MealType | undefined;
  return copyOf(r, { ...(m ? { mealType: m } : {}), date: dateFor(when ? when.daysAgo : toEntryDay(r.data, now), m, now) ?? (toEntryDay(r.data, now) ? now.toISOString() : undefined) });
}

/** Začína sa opravou: "nie, …", "pardon, …" */
const marked0 = (t: string) => NO.test(t);

const ONLY_SMALL = /^(?:(?:len|iba|bol[aoi]?|to|bola to|skor|taky?|taka|asi|velmi|trochu|celkom|som|mal\w*|si|dal\w*|ten|ta|porcia|porciu) )*(mal[yaeou]|male|mensi\w*|velk\w*|vacsi\w*|obrovsk\w*|poriadn\w*)(?: (?:porci\w*|kus|bol[aoi]?|to))*$/;

export function continueDialog(message: string, input: string, ctx: CoachContext, question: boolean): EngineResult | null {
  // "83,1 sorry, preklep": ospravedlnenie až na konci
  const full = input.replace(/^(\S.*?) ((?:(?:sorry|sory|sry|pardon|prepac|preklep|omyl|oprava|pomylil\w* som sa|som sa pomylil\w*) ?)+)$/, '$2 $1');
  const batch: Row[] = ctx.lastBatch || [];
  const foods = batch.filter(r => r.type === 'food');
  const words = tokens(full);
  const now = ctx.now;

  // --- daj to naspäť (po vymazaní) ---
  const removed = ctx.memory?.removed;
  if (removed?.length && !/\?/.test(message) && /\b(?:daj|vrat|pridaj|zapis|nechaj|obnov)\w*\b.*\b(?:naspat|spat|tam|to|ju|ho|ich|nech\w*|znova)\b|\bpredsa(?: len)?\b|\bnechaj (?:to|ju|ho|ich)\b/.test(full) && !hitsIn(full, ctx, false).length) {
    const held = ctx.memory?.topic === 'held', size = readAmount(full);
    const rows = removed.map(r => ({ type: r.type, data: removed.length === 1 && r.type === 'food' && size && size.minutes === undefined && resize(r.data, size) || r.data }));
    const back = add(ctx, rows, held ? '✅ Dobre, zapísané:' : '✅ Vrátil som späť do denníka:');
    return held ? back : { ...back, memory: { topic: 'log', foods: rows.filter(r => r.type === 'food').map(r => r.data.name), trash: (ctx.memory?.trash || []).slice(1), last: 'cut' } };
  }
  if (question && !DELETE.test(full)) return null;
  // "mám vyhodiť maslo z jedálnička?" sa pýta na radu, nie na zápis v denníku
  if (/\b(?:vyhodit|vynechat|odstranit|zahodit|odobrat)\b/.test(full) && !/\b(?:zaznam\w*|zapis\w*|dennik\w*|vies|mozes|vedel)\b/.test(full)) return null;

  // "na čo mám kliknúť, aby som odstránil obed?", "kde je tlačidlo na vymazanie?": pýta sa na postup
  if (/\b(?:kde|na co|tlacidl\w*|klikn\w*|ako (?:sa|mam|mozem|by som|viem|to|z))\b/.test(full) && !/\bvies\b/.test(full)) return null;

  // --- "prečo si zmazal ryžu?", "zmazal som si omylom ryžu": hovorí o tom, čo sa stalo, nič nežiada zmazať ---
  if (ERASED.test(full) && !ORDER.test(full) && words.length <= 12) return erased(full, ctx);
  // "zmaž predposledný záznam", "zmaž posledné dva záznamy": presné poradie nevie, preto ukáže, čo v denníku je
  if (ORDER.test(full) && /\bpredposledn|\bposledn\w* (?:dva|dve|tri|styri|pat|[2-9])\b|\b(?:dva|dve|tri|styri|pat|[2-9]) posledn/.test(full) && !hitsIn(full, ctx, false).length) {
    const list = diary(ctx, 'food').filter(r => toEntryDay(r.data, now) === 0).reverse().map(r => `  • ${rowText(r)}`);
    return still(`🤔 Nechcem zmazať niečo iné, preto som zatiaľ nič nezmenil. Napíš mi názvy, napríklad „zmaž ryžu a pivo“.${list.length ? `\n\nDnes máš zapísané:\n${list.join('\n')}` : ''}`);
  }
  const twice = foods.length || ctx.entries.food.length ? several(message, ctx, batch, foods) : null;
  if (twice) return twice;

  // --- vymazať ---
  const chosen = selective(message, full, ctx, batch);
  if (chosen) return chosen;
  if (ORDER.test(full) && !/\b(?:vaha|kila|kil|tuk\w*|brusk\w*)\b.*\bako\b|\bako\b|\bnechaj\b/.test(full)) {
    // dôvod za "lebo" už nehovorí, čo zmazať: "to posledné zmaž, lebo to zjedla žena"
    const strip = (s: string) => s.replace(/\b(?:bo|lebo|pretoze|kedze|ved)\b.*$/, '').replace(DELETE, ' ').replace(/\b(posledn\w*|zaznam\w*|prosim\w*|mi|z dennika|dennik\w*|ten|tu|tie|to|ta|ju|ho|ich|este|radsej|nakoniec|vlastne|hned|uplne|cele|cely|z|teda|no|a|ale)\b/g, ' ').replace(/\s+/g, ' ').trim();
    // "vlastne ju vymaž, nechal som si ju na zajtra": čo zmazať, hovorí len časť so slovesom
    const clause = message.split(/[,;.!?]/).map(norm).find(c => DELETE.test(c)) || full;
    const without = /\bbez (\w+)/.exec(full), pronoun = !strip(clause) && /\b(?:tu|ten|to|tie|ju|ho|ich)\b/.test(clause) && clause !== full;
    // "zmaž obed a pridaj guláš": čo pribudne, sa nesmie zmazať
    const joins = /^(.*?) (?:a|ale) (?:pridaj|zapis|dopln)\w*\b/.exec(full);
    if (joins && !hitsIn(joins[1], ctx, false).length && findMeal(joins[1])) return still('🤔 Neviem to spraviť naraz, preto som nič nezmenil. Napíš mi to v dvoch správach, najprv napríklad „zmaž dnešný obed“ a potom, čo mám zapísať.');
    const rest = strip(clause) || (pronoun && without && hitsIn(without[1], ctx, false).length ? without[1] : '') || (hitsIn(full, ctx, false).length || findActivities(full).length ? strip(full) : '');
    // "zmaž celú večeru", "vymaž dnešný obed": všetko, čo je v ten deň pri tom jedle
    const course = /^(?:(?:cel\w*|dnesn\w*|vcerajs\w*|dnes|vcera|predvcerom|moj\w*|na|vsetk\w*|zapisan\w*|jedl\w*) )*(?:ranajk\w*|obed\w*|vecer\w*|desiat\w*|olovrant\w*)(?: (?:dnes|vcera|predvcerom))?$/.test(rest) ? findMeal(rest) : null;
    if (course) {
      // "zmaž obed, zjedol som ho včera": či zmazať dnešný alebo včerajší, sa nedá povedať
      if (!dayOf(clause, now) && (dayOf(full, now) ?? 0) > 0) return unclearDrop;
      const ago = findWhen(full, now)?.daysAgo ?? 0, gone = diary(ctx, 'food').filter(r => r.id && toEntryDay(r.data, now) === ago && r.data.mealType === course).reverse();
      const only = !gone.length && batch.length && batch.every(r => r.type === 'food' && r.data.mealType === course);
      if (only) return rewrite(ctx, batch, [], '🗑️ Vymazal som:', batch);
      if (!gone.length) return { text: `Na ${MEAL_AS[course as MealType]} v ten deň nemám nič zapísané, takže nie je čo vymazať.`, actions: [], intent: 'edit' };
      return wipe(ctx, gone, `🗑️ Vymazal som ${ago ? `záznamy na ${MEAL_AS[course as MealType]}` : `dnešné záznamy na ${MEAL_AS[course as MealType]}`}:`);
    }
    // "vymaž všetko z dneška", "zmaž celý dnešný deň": celý deň, nie iba posledný zápis
    const day = dropsDay(full, clause) && /\bvsetk|\bcel\w* (?:\w+ )?(?:den|dna|dennik)\b/.test(full) && !hitsIn(rest, ctx, false).length && !strange(full).length ? (/\bdnes/.test(full) ? 0 : /\bpredvceraj/.test(full) ? 2 : /\bvceraj/.test(full) ? 1 : findWhen(full.replace(/\b(?:teraz|prave)\b/g, ' ').replace(/\b(?:z|zo) (pondelka|utorka|stredy|stvrtka|piatka|soboty|nedele)\b/, (_all, d) => `v ${FROM_DAY[d]}`), now)?.daysAgo ?? null) : null;
    if (day !== null) {
      const type: EntryType = /\b(?:cvicen|trening|pohyb|aktivit|sport)/.test(full) ? 'exercise' : 'food';
      const gone = diary(ctx, type).filter(r => r.id && toEntryDay(r.data, now) === day).reverse(), label = dayLabel(day, now);
      if (!gone.length) return { text: `${label.replace(/^./, c => c.toUpperCase())} nemám zapísané žiadne ${type === 'food' ? 'jedlo' : 'cvičenie'}, takže nie je čo vymazať.`, actions: [], intent: 'edit' };
      const rest0 = (['food', 'exercise', 'weight', 'sleep', 'mood', 'stress'] as EntryType[]).some(t => t !== type && diary(ctx, t).some(r => toEntryDay(r.data, now) === day));
      const r = wipe(ctx, gone, `🗑️ Vymazal som ${type === 'food' ? 'všetko jedlo' : 'všetko cvičenie'} (${label}):`);
      return { ...r, text: `${r.text}\n\n${rest0 ? 'Ostatné záznamy z toho dňa ostali. ' : ''}Ak to bol omyl, napíš „vráť to späť“.` };
    }
    if (/\bvsetk/.test(rest) && batch.length && !strange(clause).length) return rewrite(ctx, batch, [], '🗑️ Vymazal som celý posledný zápis:', batch);
    if (!rest && batch.length === 1 && /\b(?:ju|ho|to|ten|tu)\b/.test(full) && !/\bzaznam/.test(full)) return change(ctx, batch, batch[0], null, '🗑️ Vymazal som:');
    if (rest) {
      const all = [...batch, ...(['food', 'exercise', 'weight', 'sleep', 'mood', 'stress'] as EntryType[]).flatMap(t => diary(ctx, t))];
      const when = findWhen(full, now, message), meal = findMeal(rest);
      const inside = when || meal ? all.filter(r => (!when || toEntryDay(r.data, now) === when.daysAgo) && (!meal || r.data.mealType === meal)) : all;
      const row = named(rest, inside, ctx) || (inside.length === 1 && (when || meal) ? inside[0] : null);
      const swapTo = row?.type === 'food' && /\b(?:namiesto|miesto) (?:neho|nej|nich|toho|tej|nej)\b|\b(?:a|ale) (?:daj|pridaj|zapis|dopln)\w*\b/.test(full) ? hitsIn(full, ctx, false).filter(h => h.item.name !== baseName(row.data.name))[0] : undefined;
      if (row && swapTo) return change(ctx, batch, row, foodEntry(likeBefore(swapTo, row.data), row.data.mealType, row.data.date || (row.id ? row.data.timestamp : undefined)), '✅ Vymenil som:');
      const part = row && fewer(ctx, batch, row, clause);
      if (part) return part;
      if (row) return change(ctx, batch, row, null, '🗑️ Vymazal som:');
      const other = /\b(?:namiesto|miesto) (?:neho|nej|nich|toho|tej)\b/.test(full) ? hitsIn(full, ctx, false).slice(1) : [];
      if (other.length) {
        const r = add(ctx, other.map(h => ({ type: 'food', data: foodEntry(h, findMeal(full) || mealByHour(now.getHours()), dateFor(when?.daysAgo ?? 0, undefined, now)) })), '✅ Zapísané:');
        return { ...r, text: `${r.text}\n\nTo prvé jedlo v denníku nevidím, takže nebolo čo vymazať.` };
      }
      if (hitsIn(rest, ctx, false).length) return { text: 'Toto jedlo v denníku za posledné dni nevidím, takže som nič nevymazal.', actions: [], intent: 'edit' };
    }
    return null;      // "zmaž posledný záznam" rieši vrátenie späť
  }
  if (question) return null;

  // --- to isté čo včera, ako ráno, ešte raz ---
  if (REPEAT.test(full) && !/\b(?:citim|spal|nalad)/.test(full)) {
    const source = full.slice(full.search(REPEAT));
    // "zapíš to isté aj na včera": deň hovorí, kam to má ísť, nie odkiaľ
    const onto = /\b(?:na|za|do|k|aj) (?:vcera\w*|predvcer\w*|dnes\w*|pondel\w*|utor\w*|stred\w*|stvrt\w*|piat\w*|sobot\w*|nedel\w*)\b/.exec(source);
    if (onto && batch.length && !/\b(?:ako|co) (?:aj )?(?:v |vo )?(?:vcera|predvcer|pondel|utor|stred|stvrt|piat|sobot|nedel)/.test(source)) {
      const day = findWhen(onto[0].replace(/^(?:na|za|do|k|aj) (?=pondel|utor|stred|stvrt|piat|sobot|nedel)/, 'v '), now);
      if (day) return add(ctx, batch.map(r => moved(r, day, findMeal(source), now)), `✅ Zapísané aj ${day.label}:`);
    }
    const when = findWhen(source, now), meal = /\b(?:rano|ranajk)/.test(source) ? 'breakfast' : findMeal(source);
    const lead = full.slice(0, full.search(REPEAT)), target = findMeal(lead), day = findWhen(lead, now);
    let rows: Row[] = [];
    // "ovsená kaša s čučoriedkami, tú istú čo včera": len to pomenované, nie celé raňajky
    const said = hitsIn(lead.replace(/\bdobr[eyu] (?:rano|vecer|den|noc|obed)\b/g, all => ' '.repeat(all.length)), ctx, false);
    if (said.length && (when || meal)) {
      const old = diary(ctx, 'food').filter(r => toEntryDay(r.data, now) === (when?.daysAgo ?? 0)), same = said.map(h => old.find(r => baseName(r.data.name) === h.item.name) || (h.end ? named(lead.slice(h.at, h.end), old, ctx) : null));
      const next = said.map((h, i): Row => same[i] ? copyOf(same[i]!, target ? { mealType: target } : {}) : { type: 'food', data: foodEntry(h, target || mealByHour(now.getHours()), dateFor(day?.daysAgo ?? 0, target || undefined, now)) });
      const r = add(ctx, next, '✅ Zapísané:');
      return same.every(x => x) ? r : { ...r, text: `${r.text}\n\n${dayLabel(when?.daysAgo ?? 0, now).replace(/^./, c => c.toUpperCase())} to v denníku nemáš, preto rátam bežnú porciu. Ak to bolo inak, napíš mi gramy.` };
    }
    if (when || meal) {
      const from = when?.daysAgo ?? 0;
      rows = diary(ctx, 'food').filter(r => toEntryDay(r.data, now) === from && (!(meal || target) || r.data.mealType === (meal || target))).reverse();
      if (/\b(?:cvic|odcvic|trening|beh|bez|pohyb|prechadz|plav|posil)/.test(full)) rows = diary(ctx, 'exercise').filter(r => toEntryDay(r.data, now) === from).reverse();
      if (!rows.length) return { text: 'Taký záznam v denníku nemám. Napíš mi, čo si jedol, a zapíšem to.', actions: [], intent: 'edit' };
    } else if (batch.length) rows = batch;
    if (rows.length) return add(ctx, rows.map(r => day?.daysAgo ? moved(r, day, target, now) : copyOf(r, r.type === 'food' && target ? { mealType: target } : {})), day?.daysAgo ? `✅ Zapísané (${day.label}):` : '✅ Zapísané znova:');
  }

  // --- "a manžel zjedol druhé": o mojom zápise to nič nehovorí ---
  if (batch.length && words.length <= 10 && THEY_ATE.test(full) && !/\b(?:som|sme|ja|mi|mne)\b/.test(full) && !(NOT_MINE.test(full) && /\b(?:to|ho|ju|ich|ten|ta|tie|tu)\b|\bnezap\w*|\bnerat\w*/.test(full))
    && (amountOrMore.test(full) || hitsIn(full, ctx, false).some(h => !foods.some(r => baseName(r.data.name) === h.item.name)))) {
    return { text: '👌 Rozumiem, to je porcia niekoho iného. Tvoj zápis nechávam tak, ako je. Ak si z toho niečo mal aj ty, napíš mi koľko.', actions: [], intent: 'ok', firm: true, memory: ctx.memory };
  }
  const size0 = portion(full, ctx, batch, foods);
  if (size0) return size0;
  const late = instead(full, ctx, batch, foods);
  if (late) return late;
  // "rezeň som nemal, mal som guláš": popreté zmizne, to druhé zapíše engine
  const cut = /^(.*?\bne(?:mal|jed|zjed|dal|pil|vypil)\w*[^,;.]*)[,;.]\s*(.+)$/.exec(message.normalize('NFC')) , first = cut && norm(cut[1]), next = cut ? norm(cut[2]) : '';
  if (first && (EAT_VERB.test(next) || LOG_VERB.test(next)) && !/^(?:lebo|ak|ked|aby|ze|kym)\b/.test(next) && hitsIn(next, ctx, false).length) {
    const off = notEaten(first, ctx, batch, foods, cut![1]);
    if (off && (off.memory?.topic === 'removed' || /^🤔/.test(off.text))) return off;
  }
  // "halušky som včera jedol len polovicu", "z pizze som včera zjedla len dva kúsky": záznam už je, mení sa len koľko
  if (/\b(?:len|iba)\b/.test(full) && EAT_VERB.test(full) && words.length <= 9 && !/\bne\w+l[aio]?\b|\beste\b/.test(full)) {
    const one = hitsIn(full, ctx, false), day = dayOf(full, now) ?? 0, meal = findMeal(full);
    const row = one.length === 1 && one[0].at < full.search(/\b(?:len|iba)\b/) ? diary(ctx, 'food').find(r => baseName(r.data.name) === one[0].item.name && toEntryDay(r.data, now) === day && (!meal || r.data.mealType === meal)) : undefined;
    if (row) {
      const less = /\b(?:polovic|polk)/.test(full), size = readAmount(full.slice(full.search(/\b(?:len|iba)\b/))), data = less ? scale(row.data, 0.5) : size && size.minutes === undefined ? resize(row.data, size) : null;
      if (data && data.calories > 0 && data.calories < 8000) return change(ctx, batch, row, data, '✅ Opravil som:');
    }
  }
  const denied = notEaten(full, ctx, batch, foods, message);
  if (denied) return denied;
  const kind = property(full, ctx, batch, foods);
  if (kind) return kind;
  if (!batch.length) return null;
  const title = naming(rest0(full), ctx, batch, foods);
  if (title) return title;
  // --- "tie hranolky zjedol kamarát", "jablko nezapisuj, zjedla ho dcéra" ---
  if (foods.length && NOT_MINE.test(full) && words.length <= 12 && !/\b(?:som|sme|ja)\b/.test(full)) {
    const mine = hitsIn(full, ctx, false), gone = mine.length ? foods.filter(r => mine.some(h => h.item.name === baseName(r.data.name))) : foods.length === 1 && /\b(?:to|ho|ju|ich)\b/.test(full) ? foods : [];
    const part = gone.length === 1 && /\b(?:druh|tret|posledn|jed(?:en|nu|no|na)\b)/.test(full) ? fewer(ctx, batch, gone[0], full) : null;
    if (part) return part;
    if (gone.length) return rewrite(ctx, batch, batch.filter(r => !gone.includes(r)), '🗑️ Vymazal som:', gone);
  }
  // "nie včera, to bolo predvčerom": popretý deň neplatí
  const when = findWhen(full.replace(/\b(?:nie|nebol\w*|neboli) (?:to )?(?:(?:v|vo|na|uz) )?\w+/g, ' '), now) || findWhen(full, now), meal = findMeal(full);

  // --- "ten guláš daj radšej na večeru, na obed som ho iba varila" ---
  const order = message.split(/[,;.!?]/).map(norm).find(c => /\b(?:daj|dajme|presun|preloz|prehod|prepis|zarad|hod|patri|patria)\b/.test(c) && (findMeal(c) || findWhen(c, now)));
  if (order && !EAT_VERB.test(order) && readAmount(order) === null) {
    const own = hitsIn(order, ctx, false), rows = [...foods, ...diary(ctx, 'food').filter(r => toEntryDay(r.data, now) <= 1)];
    const row = own.length && /\b(?:ten|ta|to|tie|tu|radsej|presun|preloz|prehod|prepis|patri|patria)\b/.test(order) ? rows.find(r => own.some(h => h.item.name === baseName(r.data.name))) : undefined;
    if (row) {
      const day = findWhen(order, now), to = findMeal(order), next = moved(row, day, to, now);
      const where = [day ? day.label : '', to ? `na ${MEAL_AS[to as MealType]}` : ''].filter(Boolean).join(' ');
      return change(ctx, batch, row, next.data, `✅ Presunul som ${where}:`);
    }
  }

  // --- "a v utorok tiež", "aj včera" ---
  if (when && words.length <= 7 && /\b(?:tiez|takisto|rovnako|to iste|znova|aj)\b/.test(full) && !hitsIn(full, ctx, false).length && !findActivities(full).length && readAmount(full) === null) {
    return add(ctx, batch.map(r => moved(r, when, meal, now)), `✅ Zapísané aj ${when.label}:`);
  }

  // --- "a včera 3", "v utorok 45 min": to isté jedlo či pohyb v iný deň, len iné množstvo ---
  if (when && words.length <= 6 && !marked0(full) && (!WAS.test(full) || /\b(?:som|si) (?:\w+ )?(?:mal|mala|dal|dala)\b|\b(?:mal|mala|dal|dala) som\b/.test(full) && batch.length === 1 && when.daysAgo !== toEntryDay(batch[0].data, now)) && !hitsIn(full, ctx, false).length && !findActivities(full).length && !/\b(?:spal|spala|vaz|vah|nalad|stres|kcal|kalor)\w*/.test(full)) {
    const size = readAmount(full.replace(/\b\d{1,2}\.(?: ?\d{1,2}\.)?/g, ' ')), row = batch[batch.length - 1];
    if (size && !size.kcal && row.type === 'food' && size.minutes === undefined) {
      const data = resize(row.data, size.bare !== undefined ? { grams: size.bare } : size);
      if (data && data.calories > 0 && data.calories < 8000) return add(ctx, [moved({ type: 'food', data }, when, meal, now)], `✅ Zapísané (${when.label}):`);
    } else if (size?.minutes && row.type === 'exercise' && num(row.data.duration)) {
      const data = { ...row.data, duration: Math.round(size.minutes), caloriesBurned: Math.round(num(row.data.caloriesBurned) * size.minutes / num(row.data.duration)) };
      return add(ctx, [moved({ type: 'exercise', data }, when, null, now)], `✅ Zapísané (${when.label}):`);
    }
  }

  // --- "hranolky boli včera, pivo dnes" ---
  const pieces = message.split(/[,;]|\sa\s/).map(norm).filter(Boolean);
  if (foods.length > 1 && pieces.length > 1 && !EAT_VERB.test(full)) {
    const plan = pieces.map(t => ({ row: named(t, foods, ctx), when: findWhen(t, now), meal: findMeal(t) }));
    if (plan.every(x => x.row && (x.when || x.meal)) && plan.every(x => readAmount(pieces[plan.indexOf(x)]) === null)) {
      const next = batch.map(r => { const x = plan.find(y => y.row === r); return x ? moved(r, x.when, x.meal, now) : r; });
      return rewrite(ctx, batch, next, '✅ Presunul som:', next);
    }
  }

  const said = full.replace(/^a (?!to\b)/, '');
  const marked = NO.test(said), rest = said.replace(NO, '').trim();
  const was = WAS.test(full), swap = /\b(?:ale|namiesto|miesto|vymen|zamen|zmen|oprav|skor|myslel\w*)\b/.test(full);
  const acts = findActivities(full), amount = readAmount(rest || full);
  const lead = foods.length ? named(full, foods, ctx) || (foods.length === 1 ? foods[0] : foods[foods.length - 1]) : named(full, batch, ctx) || batch[batch.length - 1];

  // --- "o 15 minút dlhšie", "o 50 g menej" ---
  const by = /\bo (\d+(?:\.\d+)?|pol|hodinu|stvrt) ?(min\w*|hodin\w*|hod|h|g|gram\w*|ml|kcal|kalori\w*|kus\w*|ks)? ?(viac|dlhs\w*|menej|krats\w*)\b/.exec(full);
  if (by) {
    const sign = /^(?:viac|dlhs)/.test(by[3]) ? 1 : -1, n = by[1] === 'hodinu' ? 1 : by[1] === 'stvrt' ? 0.25 : parseNumber(by[1])!;
    const hours = by[1] === 'hodinu' || /^h/.test(by[2] || ''), row = batch.filter(r => r.type === (hours || /^min/.test(by[2] || '') || /^(?:dlhs|krats)/.test(by[3]) ? 'exercise' : 'food')).pop();
    if (row?.type === 'exercise') {
      const old = num(row.data.duration), next = Math.round(old + sign * n * (hours ? 60 : 1));
      if (old && next > 0) return change(ctx, batch, row, { ...row.data, duration: next, caloriesBurned: Math.round(num(row.data.caloriesBurned) * next / old) }, '✅ Opravil som:');
    } else if (row) {
      const old = gramsOf(row.data.name), piece = itemOf(row.data.name)?.piece, kcal = /^k(?:cal|al)/.test(by[2] || '');
      const data = kcal ? resize(row.data, { kcal: num(row.data.calories) + sign * n }) : old ? resize(row.data, { grams: old + sign * n * (/^(?:g|ml)/.test(by[2] || '') ? 1 : piece || 1) }) : null;
      if (data && data.calories > 0) return change(ctx, batch, row, data, '✅ Opravil som:');
    }
  }

  // --- iný pohyb alebo iné trvanie: "skôr rýchla chôdza", "a prechádzka len 45 min" ---
  const sport = batch.filter(r => r.type === 'exercise');
  if (acts.length && sport.length) {
    const kept = acts.filter(a => !new RegExp('\\b(?:nie|nebol\\w*|namiesto|ani)(?: to| som| na| bol\\w*)*(?: ani)? *$').test(full.slice(0, a.start)));
    const old = sport.find(r => acts.some(a => a.item.name === r.data.type && !kept.includes(a))) || (sport.length === 1 ? sport[0] : null);
    const fresh = kept.find(a => !sport.some(r => r.data.type === a.item.name));
    const same = kept.map(a => sport.find(r => r.data.type === a.item.name)).find(Boolean);
    const minutes = amount?.minutes ?? null;
    if (fresh && old && (marked || swap || /\bneb(?:ol|ola|olo|oli)\b/.test(full))) {
      const d = old.data, was1 = ACTIVITIES.find(a => a.name === d.type), dur = Math.round(minutes ?? num(d.duration));
      const kcal = was1 ? num(d.caloriesBurned) * fresh.item.met / was1.met * dur / Math.max(1, num(d.duration)) : num(d.caloriesBurned);
      return change(ctx, batch, old, { ...d, type: fresh.item.name, duration: dur, caloriesBurned: Math.round(kcal) }, '✅ Opravil som:');
    }
    if (same && minutes && minutes <= 720 && !/\b(?:este|znova|dalsi\w*|druh\w*)\b/.test(full) && (marked || swap || /\b(?:len|iba|bol[aoi]?|trval\w*|vlastne|mal[aoi]?)\b/.test(full)) && !/\b(?:som (?:bol|bola|isiel|isla|siel|sla)|(?:isiel|isla|siel|sla) som)\b/.test(full)) {
      return change(ctx, batch, same, { ...same.data, duration: Math.round(minutes), caloriesBurned: Math.round(num(same.data.caloriesBurned) * minutes / Math.max(1, num(same.data.duration))) }, '✅ Opravil som:');
    }
  }
  // nová aktivita, váha či spánok nie je oprava jedla
  if (!marked && !foods.some(f => full.includes(norm(baseName(f.data.name)))) && (acts.length || /\b(?:vaz|spal|spala|spanok|nalad|stres|citim)\w*/.test(full))) return null;

  // --- "s vodou, nie s mliekom": kalórie to nemení, ak tam mlieko nebolo zapísané ---
  if (foods.length && words.length <= 8 && /\b(?:s|so|na|vo) (?:cist\w* )?vod(?:ou|e|u)\b/.test(full) && !amount && !hitsIn(full, ctx, false).length) {
    const milk = foods.find(r => /mliek/.test(norm(r.data.name))), only = foods.length === 1;
    if (milk && !only && /\bmliek/.test(full)) return change(ctx, batch, milk, null, '🗑️ Vymazal som:');
    if (!milk) return { text: 'Jasné, s vodou. Kalórie sa tým nemenia, zápis nechávam tak.', actions: [], intent: 'ok', memory: ctx.memory };
  }

  // --- "nie plnotučné, polotučné": nový druh toho istého jedla ---
  const own = hitsIn(rest || full, ctx, false);
  if (foods.length && !own.length && (marked || /\bnie\b/.test(full)) && words.length <= 8 && !amount && !when && !meal) {
    const row = lead, noun = tokens(norm(baseName(row.data.name)).replace(/[()]/g, '')).pop() || '';
    const wanted = tokens(full.replace(/\b(?:nie|nebol\w*|bez) (?:to |ten |ta )?\w+/g, ' ').replace(NO, '')).filter(isContentWord);
    const hit = row.type === 'food' && wanted.length ? findFoods(`${wanted.join(' ')} ${noun}`).hits[0] : undefined;
    if (hit && hit.item.name !== baseName(row.data.name)) {
      hit.grams = gramsOf(row.data.name) ?? hit.grams;
      return change(ctx, batch, row, foodEntry(hit, row.data.mealType, row.data.date), '✅ Opravil som:');
    }
  }
  const hits = own.length || !(marked || swap) || when || meal || amount ? own : hitsIn(rest || full, ctx);

  // --- presunúť na iný deň alebo jedlo dňa ---
  if ((when || meal) && (foods.length || when && /\b(?:bolo to|to bolo|presun|patri)\b/.test(full)) && !hits.length && words.length <= (marked ? 16 : /^(?:to|vlastne to) (?:bol\w*|vsak bol\w*)\b/.test(full) ? 14 : 9) && /\b(?:to|bol|bola|bolo|boli|presun|daj|zapis|patri|myslel\w*|mal\w*|nie)\b/.test(full) && amount === null) {
    // "bola to večera, nie obed"
    const wanted = (/\bnie\b/.test(full) && meal ? findMeal(full.replace(/\bnie (?:na )?\w+/, '')) || meal : meal) as MealType | null;
    const next = batch.map(r => moved(r, when, wanted, now));
    const where = [when ? when.label : '', wanted ? `na ${MEAL_AS[wanted]}` : ''].filter(Boolean).join(' ');
    return rewrite(ctx, batch, next, `✅ Presunul som ${where}:`, next);
  }

  // --- ešte jeden, ešte 100 g, "a poobede ešte jeden" ---
  if (/\b(?:este|dalsi\w*|druh[yuae]|potom|neskor|nasledne)\b/.test(full) && foods.length && !hits.length && words.length <= 7 && !marked && !/\b(?:nie|ostava|zostava|chyba|kolko)\b/.test(full)) {
    const left = words.filter(w => isContentWord(w) && !findWhen(w, now) && !findMeal(w) && !/^(este|dalsi\w*|potom|neskor|nasledne|druh\w*|taky\w*|rovnak\w*|zjed\w*|vecer|rano|poobede)$/.test(w));
    const more = amount || { count: 1 };
    if (!left.length && more.kcal === undefined && more.minutes === undefined) {
      const last = foods[foods.length - 1], one = itemOf(last.data.name);
      const data = more.count === 1 && !one?.piece && !one?.slice ? last.data : resize(last.data, more.bare !== undefined ? { grams: more.bare } : more);
      if (data) return add(ctx, [when || meal ? moved({ type: 'food', data }, when, meal as MealType, now) : copyOf({ type: 'food', data }, data.date ? { date: data.date } : {})], '✅ Pridané:');
    }
  }

  // --- nedojedené: "jedno som nechala na tanieri", "polovicu som nechal" ---
  if (foods.length && /\b(?:nechal|nedojed|vratil|vyhodil|nezjed|nedopil|zvysil|ostal|zostal)\w*\b/.test(full) && !/\bnechal\w* (?:som )?si\b/.test(full)) {
    const row = named(full, foods, ctx) || (foods.length === 1 && !hits.length ? foods[0] : null), size = row && gramsOf(row.data.name), piece = row && itemOf(row.data.name)?.piece;
    if (row && /\bpol(?:ovic\w*|ku|ka)?\b|\bpolk\w*/.test(full)) return change(ctx, batch, row, scale(row.data, 0.5), '✅ Opravil som:');
    const n = amount?.count ?? 0;
    if (row && size && amount?.grams && amount.grams < size) return change(ctx, batch, row, scale(row.data, (size - amount.grams) / size), '✅ Opravil som:');
    if (row && size && piece && n && n * piece < size) return change(ctx, batch, row, scale(row.data, (size - n * piece) / size), '✅ Opravil som:');
    if (row && known(hits, foods).length && !amount) return change(ctx, batch, row, null, '🗑️ Vymazal som:');
  }

  // --- "tej milky bola len štvrtina", "zjedol som len tretinu" ---
  const share = /\b(?:(dve|2|tri|3) )?(tretin|stvrtin|osmin)\w*\b/.exec(full), cake = share && !EAT_VERB.test(full.replace(/\bzjed\w* som\b|\bsom zjed\w*/g, '')) && words.length <= 9 ? named(full, foods, ctx) || (foods.length === 1 && !hits.length ? foods[0] : null) : null;
  if (share && cake) {
    const item = itemOf(cake.data.name), g = gramsOf(cake.data.name), full1 = /cokol|milk/.test(norm(cake.data.name)) ? 100 : item ? item.piece ?? item.portion : g;
    const f = (share[1] ? parseNumber(share[1]) ?? 1 : 1) / (share[2] === 'tretin' ? 3 : share[2] === 'stvrtin' ? 4 : 8);
    if (g && full1) return change(ctx, batch, cake, scale(cake.data, full1 * f / g), '✅ Opravil som:');
  }

  // --- "kecám, zjedol som len polku" ---
  if (foods.length === 1 && !hits.length && words.length <= 9 && /\b(?:zjed\w*|len|iba|bol[aoi]?)\b/.test(full) && /\b(?:polk[auy]|polovic[uay])\b(?! (?:porci|tanier|mis))/.test(full) && (marked || /\bzjed\w*|\b(?:len|iba)\b/.test(full))) {
    return change(ctx, batch, foods[0], scale(foods[0].data, 0.5), '✅ Opravil som:');
  }

  // --- "zjedol som celú", "sorry, malé" ---
  if (foods.length === 1 && !hits.length && words.length <= 9 && /\bcel(?:u|y|e|a|ych)\b/.test(full) && !amount) {
    const row = foods[0], item = itemOf(row.data.name), g = gramsOf(row.data.name);
    const target = item ? item.piece ?? item.portion : 0;
    if (g && target > g) return change(ctx, batch, row, scale(row.data, target / g), '✅ Opravil som:');
  }
  const small = foods.length && ONLY_SMALL.exec(rest);
  if (small && !hits.length && !/\bporci/.test(full)) {
    const row = lead, item = itemOf(row.data.name), g = gramsOf(row.data.name);
    if (item && g && row.type === 'food') {
      const again = findFoods(`${/^mal|^mens/.test(small[1]) ? 'male' : 'velke'} ${norm(item.aliases[0])}`).hits[0];
      if (again && again.item === item && again.grams !== g) return change(ctx, batch, row, scale(row.data, again.grams / g), '✅ Opravil som:');
    }
  }

  const same = known(hits, foods);
  // "tyčinka mala 135 kcal", "tá ryba mala asi 300 g": menuje riadok, ktorý tu už je
  const tells = amount && !EAT_VERB.test(full) && !LOG_VERB.test(full) && /\b(?:mal[aoi]?|ma|bol[aoi]?|je|vazil\w*|boli)\b/.test(full);
  const older = tells && hits.length && /\b(?:ten|ta|to|tie|tych|toho|tej|tu|vlastne|len|iba)\b/.test(full) ? diary(ctx, 'food').filter(r => toEntryDay(r.data, now) === 0) : [];
  const about = tells ? (foods.length ? named(full, foods, ctx) : null) || named(full, older, ctx) : null;
  const fresh = about ? [] : hits.filter(h => !same.includes(h));

  // --- "šalát" a potom "caesar s kuracím, 350 g": presnejší názov toho istého jedla ---
  if (foods.length === 1 && own.length === 1 && !fresh.some(h => h !== own[0]) && !EAT_VERB.test(full) && !LOG_VERB.test(full) && words.length <= 9 && !/^(?:a|aj|plus|este|potom|k)\b/.test(full) && !findActivities(full).length) {
    const row = foods[0], old = tokens(norm(baseName(row.data.name)))[0] || '';
    if (own[0].item.name !== baseName(row.data.name) && old.length > 3 && tokens(norm(own[0].item.name)).some(w => stem(w) === stem(old))) {
      return change(ctx, batch, row, foodEntry(own[0], row.data.mealType, row.data.date), '✅ Upresnil som:');
    }
  }

  // --- "prepáč, boli 4 a s tvarohom": iný počet a náplň navyše ---
  if (foods.length && fresh.length && amount?.count && (marked || was) && /(?:^| )(?:s|so) (?:[a-z]+ )?$/.test((rest || full).slice(0, fresh[0].at)) && lead.type === 'food' && fresh.every(h => !h.explicit || h.count === amount.count)) {
    const main = foods.find(r => (itemOf(r.data.name)?.piece ?? 0) >= 40) || lead, data = resize(main.data, { count: amount.count });
    const after = batch[batch.indexOf(main) + 1], filling = after?.type === 'food' && TOPPING.test(after.data.name) ? after : null;
    if (data) {
      const extra = fresh.map(h => ({ type: 'food' as const, data: foodEntry({ ...h, explicit: false, grams: h.item.side ?? Math.min(h.item.portion, 60) }, main.data.mealType, main.data.date) }));
      return rewrite(ctx, batch, batch.filter(r => r !== filling).flatMap(r => r === main ? [{ type: r.type, data }, ...extra] : [r]), '✅ Opravil som:', [{ type: 'food', data }, ...extra]);
    }
  }
  // --- "bol to dvojitý toast": to isté jedlo, iná veľkosť ---
  if (foods.length && hits.length === 1 && same.length === 1 && /^(?:(?:nie|no|a|vlastne) )*(?:bol|bola|bolo|boli) to\b/.test(full) && (hits[0].explicit || hits[0].sized)) {
    const row = foods.find(r => baseName(r.data.name) === hits[0].item.name)!;
    return change(ctx, batch, row, foodEntry(hits[0], row.data.mealType, row.data.date), '✅ Opravil som:');
  }

  // --- "bol to rohlík s maslom": k zapísanému rožku pribudne maslo ---
  if (foods.length && fresh.length === 1 && same.length === 1 && /^(?:to )?bol[aoi]? to\b|^to bol[aoi]?\b/.test(rest || full) && /(?:^| )(?:s|so) (?:[a-z]+ )?$/.test((rest || full).slice(0, fresh[0].at)) && amount === null) {
    const main = foods.find(r => baseName(r.data.name) === same[0].item.name)!;
    return add(ctx, [{ type: 'food', data: foodEntry({ ...fresh[0], grams: fresh[0].item.side ?? Math.min(fresh[0].item.portion, 30) }, main.data.mealType, main.data.date) }], '✅ Doplnil som:');
  }
  // --- iné jedlo: "nie rožok ale bageta", "bola to morka", "nie plnotučné, polotučné" ---
  if (foods.length && fresh.length === 1 && (marked || swap || /\bnie\b/.test(full) || /^(?:to )?(?:nebol|nebola|nebolo|neboli)\b/.test(full) || /^(?:to )?(?:bol|bola|bolo|boli) to\b|^(?:bol|bola|boli)\b(?! (?:\w+ )?(?:som|sme)\b)/.test(full)) && !MORE.test(full) && !ALSO(full) && words.length <= 14
    && (!/\bne(?:mal|jed|zjed|dal|pil|vypil)\w*/.test(full) || /\b(?:ale|len|iba|namiesto|miesto)\b|\bbol\w* to\b/.test(full))) {
    const old = same.length ? foods.find(r => baseName(r.data.name) === same[0].item.name)! : named(full, foods, ctx) || (foods.length === 1 ? foods[0] : null);
    if (old) {
      const hit = fresh[0];
      const before = gramsOf(old.data.name), was1 = itemOf(old.data.name);
      // množstvo ostáva, keď ho používateľ predtým povedal v gramoch, inak bežná porcia nového jedla
      if (!hit.explicit && !hit.sized && before && was1 && before !== was1.portion && before !== was1.piece) {
        const count = was1.piece ? before / was1.piece : 0;
        // z 55 g tyčinky nebude 55 g banánu, ale jeden banán
        hit.grams = count && Number.isInteger(count) && hit.item.piece ? count * hit.item.piece : hit.item.piece && before < hit.item.piece * 0.6 ? hit.item.piece : before;
      }
      const data = foodEntry(hit, old.data.mealType, old.data.date);
      return change(ctx, batch, old, data, '✅ Opravil som:');
    }
  }

  // --- nemal som to: "chlieb som nemal" ---
  if (foods.length && same.length && !fresh.length && amount === null && /\bne(?:mal|jed|zjed|dal|pil|vypil|bol)\w*|\bnie\b/.test(full) && words.length <= 8 && !LONG_AGO.test(full) && !leftover(full, hits).length) {
    const row = foods.find(r => baseName(r.data.name) === same[0].item.name)!;
    return change(ctx, batch, row, null, '🗑️ Vymazal som:');
  }

  // --- iné množstvo: "nie, bolo to 200 g", "vlastne dva", "malo to 650 kcal", "na obale má 190 kcal" ---
  const alone = /^(?:asi |tak |cca |skor |len |iba |presne |bolo to |boli to |bola to |toho bolo |bolo toho |bolo ich |boli |mal\w* som (?:len |iba )?)*[\d/.]+ ?\w*$/.test(rest || full) || /^(?:asi |tak |skor |len |iba |boli |bolo ich |mal\w* som (?:len |iba )?)*\w+$/.test(rest || full);
  const label = (amount?.kcal ?? amount?.per100) !== undefined && !EAT_VERB.test(full) && /\b(?:na obale|podla obalu|na etikete|pise|pisu|ma|mal[aoi]?|je|bolo)\b/.test(full) && !LOG_VERB.test(full);
  // "6 km, cca 40 min" po "bola som behať": správa je len miera toho pohybu
  const measures = sport.length > 0 && /^(?:(?:asi|cca|tak|okolo|priblizne|nejak\w*|presne|zhruba|za|a|po|\d+(?:\.\d+)?|km|k|kilometr\w*|min\w*|hod\w*|h|pol|stvrt)(?: |$))+$/.test(full);
  const far = measures && !amount?.minutes ? /\b(\d+(?:\.\d+)?) ?(?:km|kilometr\w*)\b/.exec(full) : null;
  const pace = far ? { Beh: 6.2, 'Chôdza': 12, 'Prechádzka': 12, Turistika: 15, Bicykel: 3, 'Plávanie': 30, 'Korčuľovanie': 4 }[String(sport[sport.length - 1].data.type)] : undefined;
  if (far && pace && amount) { delete amount.count; delete amount.bare; amount.minutes = Math.round(+far[1] * pace); }
  const target = about || ((/\b(?:trval\w*|zabral\w*)\b/.test(full) || amount?.minutes !== undefined) && sport.length ? sport[sport.length - 1] : lead);
  // "večer som mala 2 rožky", "a ešte jedno pivo", "dnes 3 pivá" po včerajšku: nová porcia, nie oprava tej prvej
  const again = hits.length > 0 && !marked && !swap && !/\b(?:ten|ta|tie|tu|tej|tych|toho)\b/.test(full) && (/\b(?:este|dalsi\w*|znova|opat|druhykrat|potom|neskor|nasledne)\b/.test(full)
    || !!meal && target.type === 'food' && meal !== target.data.mealType || !!when && when.daysAgo !== toEntryDay(target.data, now));
  if (again) return null;
  if (amount && !fresh.length && words.length <= (target.type === 'exercise' ? 22 : 14) && (marked || measures || was || swap || alone || /\b(?:trval\w*|zabral\w*)\b/.test(full) || about || label || same.length)) {
    if (target.type === 'food' && amount.minutes === undefined) {
      const fix: Amount = amount.bare !== undefined ? (/\bkcal|kalor/.test(full) || !gramsOf(target.data.name) ? { kcal: amount.bare } : { grams: amount.bare }) : amount;
      if (label && !about && foods.length > 1 && foods.length === batch.length && !/\bta\b|\bten\b/.test(full)) {
        // údaj o celom jedle sa rozdelí pomerne
        const sum = foods.reduce((s, r) => s + num(r.data.calories), 0);
        const next = amount.kcal === undefined ? [] : batch.map(r => ({ type: r.type, data: resize(r.data, { kcal: num(r.data.calories) / Math.max(1, sum) * amount.kcal! }) }));
        if (next.length && /\bspolu\b|\bdokopy\b|\bvsetko\b|\bto\b/.test(full)) return rewrite(ctx, batch, next, '✅ Opravil som:', next);
      }
      const data = resize(target.data, fix);
      if (data && data.calories < 8000) return change(ctx, batch, target, data, '✅ Opravil som:');
    } else if (target.type === 'exercise') {
      const minutes = amount.minutes ?? amount.bare ?? amount.count;
      if (minutes && minutes <= 720 && num(target.data.duration)) {
        const data = { ...target.data, duration: Math.round(minutes), caloriesBurned: Math.round(num(target.data.caloriesBurned) * minutes / num(target.data.duration)) };
        return change(ctx, batch, target, data, '✅ Opravil som:');
      }
    } else if (target.type !== 'food') {
      const n = amount.minutes !== undefined ? amount.minutes / 60 : amount.bare ?? amount.count ?? (amount.grams !== undefined ? amount.grams / 1000 : undefined);
      const key = { weight: 'weight', sleep: 'hours', mood: 'score', stress: 'level' }[target.type as 'weight'];
      const range = { weight: [30, 300], sleep: [1, 16], mood: [1, 10], stress: [1, 10] }[target.type as 'weight'];
      if (n !== undefined && n >= range[0] && n <= range[1]) return change(ctx, batch, target, { ...target.data, [key]: n }, '✅ Opravil som:');
    }
  }
  return null;
}

/** Množstvo pri zámene: gramy ostávajú, bežná porcia sa zmení na bežnú porciu nového jedla. */
function likeBefore(hit: FoodHit, old: any): FoodHit {
  const before = gramsOf(old.name), was = itemOf(old.name);
  if (hit.explicit || hit.sized || !before || !was || before === was.portion || before === was.piece) return hit;
  const count = was.piece ? before / was.piece : 0;
  return { ...hit, grams: count && Number.isInteger(count) && hit.item.piece ? count * hit.item.piece : before };
}

/** "namiesto mlieka tam bola voda", "ráno som nemal kašu, ale praženicu": platí aj pre staršie dnešné záznamy. */
function instead(full: string, ctx: CoachContext, batch: Row[], foods: Row[]): EngineResult | null {
  // "vymeň ryžu za zemiaky"
  const order = /^(?:(?:prosim\w*|mi|ta|tak|mozes|vies|a) )*(?:vymen|zamen|nahrad)(?:te|it)? (?:(?:mi|prosim\w*) )*(.+?) za (.+)$/.exec(full);
  if (order) {
    const gone = findFoods(order[1], customIndex(ctx.customFoods)).hits, fresh = findFoods(order[2], customIndex(ctx.customFoods)).hits;
    if (!gone.length || !fresh.length) return null;
    const day = dayOf(order[1], ctx.now), meal = findMeal(order[1]), rows = [...(day === null ? foods : []), ...diary(ctx, 'food').filter(r => toEntryDay(r.data, ctx.now) === (day ?? 0))].filter(r => !meal || r.data.mealType === meal);
    const row = gone.length === 1 ? named(order[1], rows, ctx) : null;
    if (/^(?:menu|meal|pantry)/.test(ctx.memory?.topic || '') && day === null) return still(`🤔 Myslíš denník, alebo návrh jedla? V denníku to zmením, keď napíšeš „vymeň dnešnú …“. Iný návrh ti dám, keď napíšeš, čo nechceš, napríklad „daj mi niečo bez toho“.`);
    if (!row || fresh.length > 1) return still(row ? '🤔 Neviem zameniť jedno jedlo za viac naraz, preto som nič nezmenil. Napíš mi to po jednom.' : `${gone[0].item.name} ${dayLabel(day ?? 0, ctx.now)} v denníku nevidím, preto som nič nezmenil.`);
    return change(ctx, batch, row, foodEntry(likeBefore(fresh[0], row.data), row.data.mealType, row.data.date || (row.id ? row.data.timestamp : undefined)), '✅ Vymenil som:');
  }
  const swap = /^(.*?)\b(?:namiesto|miesto) (\w+(?: \w+)?)(.*)$/.exec(full), not = swap ? null : /\b(?:ne(?:mal|jed|zjed|dal|pil|vypil)\w* (?:som )?(?:si )?|nebol\w* (?:to )?(?=(?!s |so )))(?:na \w+ )?(.+?) (?:ale|iba|len|bol\w* to|to bol\w*) (?:som (?:mal\w* )?|bol\w* to |to bol\w* )?(.+)$/.exec(full);
  if (!swap && !not || tokens(full).length > 14) return null;
  // "ten koláčik nebol makový ale tvarohový" mení druh, nie jedlo
  if (not && /^nebol/.test(not[0]) && hitsIn(full.slice(0, not.index), ctx, false).length) return null;
  const out = swap ? swap[2] : not![1], into = swap ? `${swap[1]} ; ${swap[3]}` : not![2];
  // "praženica z 3 vajec": vajcia sú to, z čoho je
  const hit = findFoods(into, customIndex(ctx.customFoods)).hits.filter((h, i, all) => !i || !/^ (?:z|zo|s|so) (?:\w+ )?$/.test(into.slice(all[0].end, h.at))), meal = not ? findMeal(full) : null, day = findWhen(full, ctx.now)?.daysAgo ?? 0;
  if (hit.length !== 1 || !findFoods(out, customIndex(ctx.customFoods)).hits.length) return null;
  // "dal som si zemiaky namiesto ryže" je zápis, nie oprava
  if (swap && EAT_VERB.test(full) || swap && LOG_VERB.test(full) && !foods.length) return null;
  const rows = [...foods, ...diary(ctx, 'food').filter(r => toEntryDay(r.data, ctx.now) === day)];
  const row = named(out, rows.filter(r => !meal || r.data.mealType === meal), ctx) || named(out, foods, ctx);
  if (!row || row.type !== 'food' || baseName(row.data.name) === hit[0].item.name) return null;
  const fresh = hit[0].item.name === 'Voda' ? { ...hit[0], grams: gramsOf(row.data.name) ?? hit[0].grams } : likeBefore(hit[0], row.data);
  return change(ctx, batch, row, foodEntry(fresh, meal || row.data.mealType, row.data.date), '✅ Opravil som:');
}

/** "ešte nikdy som nejedol", "dlho som nemal": nehovorí o zápise */
const LONG_AGO = /\b(?:este|nikdy|dlho|roky|rok|mesiac\w*|tyzden\w*|uz|odkedy|skoro|takmer|chcem|nechcem|by|aby|preto|kvoli|lebo|ani raz)\b/;
/** Čo ostane z popretia, keď sa odoberie jedlo, sloveso, deň a výplň: "ryžu som nejedla celú" → celú. Vtedy jedlo zjedol, len inak. */
function leftover(full: string, hits: FoodHit[]): string[] {
  const rest = hits.slice().sort((a, b) => b.at - a.at).reduce((s, h) => `${s.slice(0, h.at)} ${s.slice(h.end)}`, full);
  return rest.split(' ').filter(w => w && !/^(?:ne(?:mal|jed|zjed|dal|pil|vypil|bol)\w*|som|sme|si|to|ten|ta|tu|tie|tych|toho|tej|vlastne|nakoniec|vobec|predsa|len|ani|a|aj|tiez|dnes\w*|vcera\w*|predvcer\w*|teraz|na|v|vo|k|po|ranajk\w*|rano|obed\w*|vecer\w*|desiat\w*|olovrant\w*|poobede|doobeda|pondel\w*|utor\w*|stred\w*|stvrt\w*|piat\w*|sobot\w*|nedel\w*|pomyl\w*|omyl\w*|prepac|pardon|sorry|sa|nie|no|ale|teda|ja|naozaj|vazne|urcite|ziadn\w*|prosim\w*|\d+\.?)$/.test(w));
}
/** "Ryža (varená)" → „ryžu“ by bolo treba skloňovať, preto len hlavný názov */
const plainName = (r: Row) => `to: ${baseName(r.data.name).replace(/ *\(.*\)/, '').toLowerCase()}`;
const unclear = (r: Row): EngineResult => still(`🤔 ${r.data.name} nechávam v denníku, lebo neviem, či to mám zmazať. Ak si to nemal vôbec, napíš „zmaž ${plainName(r)}“. Ak bolo iné množstvo, napíš mi koľko, napríklad „bolo to 100 g“.`);
/** "jablko som nejedla", "jogurt nebol 1 ale 2": popretý záznam môže byť aj starší než posledný zápis. */
function notEaten(said: string, ctx: CoachContext, batch: Row[], foods: Row[], message: string): EngineResult | null {
  const full = said.replace(NO, '').replace(/\bani\b/g, 'a');
  if (!/\bne(?:mal|jed|zjed|dal|pil|vypil|bol)\w*/.test(full) || tokens(full).length > 10 || LONG_AGO.test(full)) return null;
  const ago = findWhen(full, ctx.now, message)?.daysAgo ?? 0, own = findFoods(full, customIndex(ctx.customFoods)).hits, amount = readAmount(full);
  if (!own.length) return null;
  const rows = [...foods, ...diary(ctx, 'food').filter(r => toEntryDay(r.data, ctx.now) === ago)];
  const points = /\b(?:ten|ta|to|tu|tie|tych|toho|tej)\b/.test(full);
  const found = own.map(h => rows.find(r => baseName(r.data.name) === h.item.name) || (points || findMeal(full) ? named(full.slice(h.at, h.end), points ? rows : rows.filter(r => r.data.mealType === findMeal(full)), ctx) : null));
  // "nemal na večeru ale na obed": jedlo ostáva, mení sa len kedy
  const tail = /\bale (?:som ju |som ho |som |az |uz )*(.+)$/.exec(full);
  if (tail && own.length === 1 && found[0] && (findMeal(tail[1]) || findWhen(tail[1], ctx.now)) && !strange(tail[1]).length && readAmount(tail[1]) === null) {
    const before = full.slice(0, tail.index), meal = findMeal(before), day = findWhen(before, ctx.now)?.daysAgo ?? 0, to = findMeal(tail[1]), when = findWhen(tail[1], ctx.now);
    const same = [...foods, ...diary(ctx, 'food')].filter(r => baseName(r.data.name) === baseName(found[0]!.data.name) && toEntryDay(r.data, ctx.now) === day), row = same.find(r => r.data.mealType === meal) || same[0];
    const where = [when ? when.label : '', to ? `na ${MEAL_AS[to as MealType]}` : ''].filter(Boolean).join(' ');
    if (row) return change(ctx, batch, row, moved(row, when, to, ctx.now).data, `✅ Presunul som ${where}:`);
  }
  // "ryžu som nemal so sójovkou": sójovka je len spôsob, nie druhé popreté jedlo
  const extra = own.some((h, i) => !found[i] && /(?:^| )(?:s|so|bez) (?:\w+ )?$/.test(full.slice(0, h.at))), hit0 = found.find(Boolean);
  if (hit0 && extra && !tail) return unclear(hit0);
  if (own.length === 1 && !hit0 && !tail && !amount && (ctx.pending || batch.length) && ago === 0 && !leftover(full, own).length) return still(`👌 ${own[0].item.name} dnes v denníku nemáš, takže nie je čo vymazať.`);
  if (found.some(r => !r) || /\bale (?!\d|jed|dv|tri|styri|pat)/.test(full)) return null;
  const all = (found as Row[]).filter((r, i, list) => list.indexOf(r) === i);
  if (amount) {
    if (all.length === 1 && amount.minutes === undefined && !/\b(?:ale|len|iba)\b/.test(full)) return still(`🤔 Koľko to teda bolo? ${all[0].data.name} nechávam zatiaľ v denníku. Napíš napríklad „bolo to 100 g“, alebo „zmaž to“, ak si to nemal vôbec.`);
    if (all.length !== 1 || amount.minutes !== undefined) return null;
    const data = resize(all[0].data, amount.bare !== undefined ? { grams: amount.bare } : amount);
    return data && data.calories < 8000 ? change(ctx, batch, all[0], data, '✅ Opravil som:') : null;
  }
  if (!/\bne(?:mal|jed|zjed|dal|pil|vypil)\w*/.test(full)) return null;
  if (leftover(full, own).length) return unclear(all[0]);
  return dropRows(ctx, batch, all);
}

const BACK = /^(?:(?:nie|no|ale|prosim|radsej|pardon|sorry|a) )*(?:(?:to )?(?:vrat|daj|hod)\w* (?:mi )?(?:to |ho |ju |ich )?(?:(?:este |zase )?(?:spat|naspat|nazad)|do povodn\w*|na povodn\w*|ako (?:to )?bol[oa]?)|(?:spat|naspat|undo|krok spat)|(?:zrus|stornuj|vrat)\w* (?:tu |poslednu )?(?:opravu|zmenu|upravu))(?: \w+){0,3}$|^(?:(?:nie|no|ale|prosim|radsej|pardon|sorry|a) )*(?:to )?vrat(?:te)?(?: (?:mi|to|ho|ju|ich|prosim))*$/;
/** "vráť späť" hneď po oprave: vráti pôvodné množstvo, nevymaže celý zápis. */
export function revert(full: string, ctx: CoachContext): EngineResult | null {
  const old = ctx.replaced, now = ctx.lastBatch;
  if (!ctx.canUndo || !old?.length || !now?.length || ctx.memory?.last === 'cut' || !BACK.test(full)) return null;
  return { ...edited(ctx, now, old, '↩️ Opravu som zrušil, v denníku je zase:', [{ kind: 'undo' }, ...old.map(r => ({ kind: 'save' as const, type: r.type, data: r.data, label: '' }))], old), intent: 'edit' };
}

/** "ten syr bol tavený", "ten koláčik nebol makový ale tvarohový", "nie, ten chlieb bol s masťou a cibuľou" */
/** "hranolky boli malé", "z guláša som polovicu nechal", "zjedol som len pol hranoliek": zmení sa len jedlo, o ktorom je reč, aj keď sa zapísalo skôr. */
const HALF = /\b(?:polovic\w*|spolovic\w*|polk[auy]|spolky|pol)\b/, LEFT = /\b(?:len|iba|nechal\w*|nedojed\w*|dojed\w*|nezjed\w*|vratil\w*|vyhodil\w*|zostal\w*|ostal\w*|zvysil\w*|nedopil\w*|spolovic\w*)\b/;
const BIG = /^(?:velk\w*|vacs\w*|obrovsk\w*|poriadn\w*)$/, TINY = /^(?:mal[yaeiuo]|malej|mens\w*|drobn\w*|mal(?:ick|insk)\w*)$/;
const SIZE_TALK = /^(?:nie|no|a|ale|vlastne|inak|ten|ta|to|tie|tu|ti|tych|toho|tej|z|zo|bol[aoi]?|porci\w*|kus\w*|dost|celkom|trochu|ovela|o|nieco|len|iba|fakt|velmi|dnes\w*|tak\w*|asi|skor|tanier\w*|misk\w*|ako|zvycajne|obvykle|bezne|normalne|nez|je|aj|moj\w*)$/;
function portion(full: string, ctx: CoachContext, batch: Row[], foods: Row[]): EngineResult | null {
  if (tokens(full).length > 11 || /\d|\b(?:este|dalsi\w*|znova|zajtra|keby|ak|nabuduce|chcem|mozem|budem|dam|litr\w*|kil\w*|dec\w*)\b/.test(full) || (findWhen(full, ctx.now)?.daysAgo ?? 0) > 0) return null;
  const words = tokens(full), half = HALF.test(full) && (LEFT.test(full) && !/\bnechal\w* (?:som )?si\b/.test(full) || /\bdal[aio]?\b/.test(full) && !/\bsi\b/.test(full));
  const size = half || /\b(?:som|sme)\b/.test(full) || EAT_VERB.test(full) || !/\bbol[aoi]?\b|\bporci\w*/.test(full) ? 0 : words.some(w => BIG.test(w)) ? 1.4 : words.some(w => TINY.test(w)) ? 0.7 : 0;
  if (!half && !size) return null;
  // slová o zvyšku nech nezmenia, o akom jedle je reč
  const plain = full.replace(half ? /\b(?:polovic\w*|spolovic\w*|polk[auy]|spolky|pol|len|iba|nechal\w*|nedojed\w*|dojed\w*|nezjed\w*|vratil\w*|vyhodil\w*|zostal\w*|ostal\w*|zvysil\w*|nedopil\w*|z|zo)\b/g : /\b(?:velk\w*|vacs\w*|obrovsk\w*|poriadn\w*|mal[yaeiuo]|malej|mens\w*|drobn\w*|porci\w*|tanier\w*|misk\w*)\b/g, all => ' '.repeat(all.length));
  const hits = hitsIn(plain, ctx, false), meal = findMeal(full);
  if (!hits.length || !half && leftOf(full, hits).some(w => !BIG.test(w) && !TINY.test(w) && !SIZE_TALK.test(w))) return null;
  // "dal som polovicu hranoliek": komu, to musí byť povedané
  if (half && !LEFT.test(full) && !leftOf(full, hits).some(w => w.length > 3 && !HALF.test(w) && !/^(?:dal[aio]?|dnes\w*|som|sme)$/.test(w))) return null;
  const today = diary(ctx, 'food').filter(r => toEntryDay(r.data, ctx.now) === 0 && (!meal || r.data.mealType === meal));
  // "na večeru som mal len pol rezňa" po rezni na obed je nové jedlo
  const near = foods.filter(r => !meal || r.data.mealType === meal);
  const find = (h: FoodHit) => near.find(r => baseName(r.data.name) === h.item.name) || named(plain.slice(h.at, h.end), near, ctx) || (half || /\bbol[aoi]?\b/.test(full) ? today.find(r => baseName(r.data.name) === h.item.name) : null);
  const rows = hits.map(find).filter((r, i, all): r is Row => !!r && r.type === 'food' && all.indexOf(r) === i);
  if (!rows.length || hits.some((h, i) => !find(h) && !(i && /(?:^| )(?:s|so) (?:\w+ )?$/.test(plain.slice(0, h.at))))) return null;
  const next = (r: Row): Row => {
    const g = gramsOf(r.data.name), item = itemOf(r.data.name);
    if (half) return { type: 'food', data: /\bpol\b/.test(full) && item?.piece && item.piece >= 40 && g && g > item.piece ? scale(r.data, item.piece / 2 / g) : scale(r.data, 0.5) };
    const sized = item && g === (item.piece ?? item.portion) ? findFoods(`${size > 1 ? 'velke' : 'male'} ${norm(item.aliases[0])}`).hits[0] : undefined;
    return { type: 'food', data: scale(r.data, g && sized && sized.item === item && sized.grams !== g ? sized.grams / g : size) };
  };
  if (rows.length === 1) return change(ctx, batch, rows[0], next(rows[0]).data, '✅ Opravil som:');
  if (!rows.every(r => batch.includes(r))) return null;
  const after = batch.map(r => rows.includes(r) ? next(r) : r);
  return rewrite(ctx, batch, after, '✅ Opravil som:', after.filter((_r, i) => rows.includes(batch[i])));
}
/** Slová vety bez pomenovaných jedál. */
const leftOf = (full: string, hits: FoodHit[]) => tokens(hits.slice().sort((a, b) => b.at - a.at).reduce((s, h) => `${s.slice(0, h.at)} ${s.slice(h.end)}`, full));

const rest0 = (full: string) => full.replace(NO, '').trim();
/** "mal som obed 650 kcal" a potom "bolo to vyprážané kura s kašou": pribudne názov, povedané kalórie ostanú. */
function naming(full: string, ctx: CoachContext, batch: Row[], foods: Row[]): EngineResult | null {
  const row = foods.length === 1 ? foods[0] : null, name = row ? norm(baseName(row.data.name)) : '';
  if (!row || !num(row.data.calories) || num(row.data.protein) || !/^(?:jedlo|obed|vecera|ranajky|desiata|olovrant|snack|zapis|kalorie|nieco|bez nazvu)\b/.test(name)) return null;
  if (!/^(?:to )?bol[aoi]? to\b|^to bol[aoi]?\b/.test(full) || readAmount(full)?.kcal !== undefined) return null;
  const hits = hitsIn(full, ctx, false), kcal = num(row.data.calories);
  if (!hits.length) return null;
  const parts = hits.map(h => foodEntry(h, row.data.mealType, row.data.date)), sum = (key: string) => parts.reduce((s, p) => s + num((p as any)[key]), 0), all = sum('calories'), f = all ? kcal / all : 0;
  const data = { ...row.data, name: hits.map((h, i) => i ? h.item.name.toLowerCase() : h.item.name).join(' a '), calories: kcal, protein: round(sum('protein') * f, 1), carbs: round(sum('carbs') * f, 1), fats: round(sum('fats') * f, 1) };
  return change(ctx, batch, row, data, '✅ Doplnil som názov, tvoje kalórie ostávajú:');
}

/** "pivo bolo nealko", "čaj bol s medom", "pizza bola so šunkou": spresní jedlo, ktoré už zapísané je. */
function specify(full: string, ctx: CoachContext, batch: Row[], foods: Row[]): EngineResult | null {
  const m = /^(?:(?:a|no|vlastne|inak|aha) )*((?:[a-z]+ )?[a-z]+) bol[aoi]? (?:to )?((?:[a-z]+ ?){1,6})$/.exec(full);
  if (!m || findWhen(m[2], ctx.now) || findMeal(m[2]) || /\b(?:pre|na|od|pred|po|vcera|moj\w*|jeho|jej)\b/.test(m[2])) return null;
  const own = customIndex(ctx.customFoods), rows = [...foods, ...diary(ctx, 'food').filter(r => toEntryDay(r.data, ctx.now) === 0)];
  if (findFoods(m[1], own).hits.length !== 1) return null;
  const row = named(m[1], rows, ctx), wanted = m[2].trim(), base = row && baseName(row.data.name);
  if (!row || row.type !== 'food') return null;
  const topped = /^(?:s|so) /.test(wanted), noun = m[1].split(' ').pop()!, meant = tokens(wanted).filter(isContentWord);
  if (!topped && (!meant.length || meant.length > 2)) return null;
  const whole = (topped ? [`${m[1]} ${wanted}`] : [`${meant.join(' ')} ${noun}`, `${noun} ${meant.join(' ')}`]).map(t => findFoods(t, own).hits).find(h => topped ? h.length : h.length === 1 && h[0].item.name !== base);
  if (!whole) return null;
  const main = whole[0], date = row.data.date || (row.id ? row.data.timestamp : undefined);
  const extra = whole.slice(1).filter(h => !rows.some(r => baseName(r.data.name) === h.item.name && r.data.mealType === row.data.mealType));
  if (main.item.name === base || topped && stem(tokens(norm(main.item.name))[0]) !== stem(tokens(norm(base!))[0]) && whole.length > 1) {
    if (extra.length) { const added: Row[] = extra.map(h => ({ type: 'food', data: foodEntry(h, row.data.mealType, date) })); return batch.includes(row) ? rewrite(ctx, batch, batch.flatMap(r => r === row ? [r, ...added] : [r]), '✅ Doplnil som:', [row, ...added]) : add(ctx, added, '✅ Doplnil som:'); }
    return { text: `👍 ${base} už v denníku je a rátam v tom aj toto, preto zápis nechávam tak. Ak toho bolo viac alebo menej, napíš mi, koľko gramov.`, actions: [], intent: 'ok', memory: ctx.memory };
  }
  if (whole.length > 1) return null;
  return change(ctx, batch, row, foodEntry(likeBefore(main, row.data), row.data.mealType, date), '✅ Upresnil som:');
}

const TRAIT = /^(?:(?:nie|no|a|ale|vlastne|este|oprava|pardon|prepac|sorry) )*(?:ten|ta|to|tie|tu|ti) ((?:[a-z]+ ){0,2}?[a-z]+) (ne)?bol[aoi]?(?: to)? (.+)$/;
function property(full: string, ctx: CoachContext, batch: Row[], foods: Row[]): EngineResult | null {
  const m = TRAIT.exec(full);
  if (!m && !/\d/.test(full) && tokens(full).length <= 9 && !EAT_VERB.test(full)) return specify(full, ctx, batch, foods);
  if (!m || tokens(full).length > 14 || EAT_VERB.test(m[3]) || readAmount(m[3]) !== null || /\b(?:tretin|stvrtin|polovic|polk|mal[yaeou]\b|velk|mens|vacs|cel[yaeu]\b)/.test(m[3]) || findWhen(m[3], ctx.now) || findMeal(m[3])) return null;
  const noun = m[1].split(' ').pop()!, was = tokens(m[3]);
  if (!findFoods(m[1], customIndex(ctx.customFoods)).hits.length) return null;
  const rows = [...foods, ...diary(ctx, 'food').filter(r => toEntryDay(r.data, ctx.now) === 0)];
  const wrong = m[2] || was[0] === 'nie' ? findFoods(`${was[was[0] === 'nie' ? 1 : 0]} ${noun}`).hits[0] : undefined;
  const row = (wrong && rows.find(r => baseName(r.data.name) === wrong.item.name)) || named(m[1], rows, ctx);
  if (!row || row.type !== 'food') return null;
  const wanted = /\b(?:ale|len|iba) /.test(m[3]) ? m[3].replace(/^.*\b(?:ale|len|iba) /, '') : m[2] ? '' : m[3].replace(/ (?:a )?nie .*$/, '');
  if (!wanted) return null;
  if (/^(?:s|so) /.test(wanted)) {
    const extra = findFoods(wanted, customIndex(ctx.customFoods)).hits.filter(h => h.item.name !== baseName(row.data.name));
    if (!extra.length) return null;
    const added: Row[] = extra.map(h => ({ type: 'food', data: foodEntry(h.explicit || h.sized ? h : { ...h, grams: h.item.side ?? Math.min(h.item.portion, h.item.drink ? 30 : 30) }, row.data.mealType, row.data.date || (row.id ? row.data.timestamp : undefined)) }));
    if (!batch.includes(row)) return add(ctx, added, '✅ Doplnil som:');
    // "Chlieb s maslom" je jeden záznam: ostane chlieb a pribudne, čo na ňom naozaj bolo
    const plain = /^\S+ (?:s|so) /.test(baseName(row.data.name)) && /^(?:nie|no|oprava|pardon|prepac|sorry|vlastne)\b/.test(full) ? findFoods(noun).hits[0] : undefined;
    if (plain) { const base: Row = { type: 'food', data: foodEntry(plain, row.data.mealType, row.data.date) }; return rewrite(ctx, batch, batch.flatMap(r => r === row ? [base, ...added] : [r]), '✅ Opravil som:', [base, ...added]); }
    const next = batch[batch.indexOf(row) + 1], old = next && next.type === 'food' && next.data.mealType === row.data.mealType && TOPPING.test(next.data.name) ? next : null;
    return rewrite(ctx, batch, batch.filter(r => r !== old).flatMap(r => r === row ? [r, ...added] : [r]), old ? `✅ Opravil som (${baseName(old.data.name)} už neplatí):` : '✅ Doplnil som:', [row, ...added]);
  }
  const kinds = tokens(wanted).filter(w => w.length > 3 && isContentWord(w)).slice(0, 2).join(' ');
  const hit = kinds ? [`${kinds} ${noun}`, `${noun} ${kinds}`].map(t => findFoods(t).hits).find(h => h.length === 1 && h[0].item.name !== baseName(row.data.name))?.[0] : undefined;
  if (hit) return change(ctx, batch, row, foodEntry(likeBefore(hit, row.data), row.data.mealType, row.data.date), '✅ Opravil som:');
  return { text: `👍 ${baseName(row.data.name)} už v denníku je a kalórie sa tým takmer nemenia, nechávam to tak. Ak toho bolo viac alebo menej, napíš mi koľko gramov.`, actions: [], intent: 'ok', memory: ctx.memory };
}

const known = (hits: FoodHit[], foods: Row[]) => hits.filter(h => foods.some(r => baseName(r.data.name) === h.item.name));
