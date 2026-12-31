import { When, findMeal, findWhen } from './clauses';
import { CoachContext, num, toEntryDay } from './context';
import { findActivities } from './detect-body';
import { ORDER } from './remove';
import { MEAL_AS, Row, add, change, diary, gramsOf, hitsIn, moved, named, readAmount, resize, scale } from './dialog';
import { FOODS } from './food-db';
import { baseName } from './food-text';
import type { MealType } from './meal-planner';
import type { EngineResult } from './parse';
import { tokens } from './text';

/**
 * Veta, ktorá hovorí o zázname, čo už v denníku je: "beh bol len 4 km", "tú ryžu z obeda
 * oprav na 120 g", "tá včerajšia pizza bola len polovica", "bicykel presuň na včera".
 * Nájde ten riadok a zmení ho, aby z opravy nevznikol druhý zápis.
 */

const DAYS = 'pondel|utor|stred|stvrt|piat|sobot|nedel';
const SOURCE = new RegExp(`\\b(?:z|zo) (?:(?:dnes|vceraj|predvceraj)\\w* )?(?:obeda|ranajok|vecere|desiaty|olovrantu|vcera\\w*|predvcera\\w*|dneska|dnes|rana|${DAYS.split('|').map(d => d + '\\w*').join('|')})\\b|\\b(?:dnesn|vcerajs|predvcerajs|rann|obedn|obedov|vecern|pondelk?ov|utorkov|stredajs|stvrtkov|piatkov|sobot(?:n|ajs)|nedeln)(?:y|a|e|u|i|ej|eho|ie|iu|ia|ich|ych)\\b`, 'g');

/** Odkiaľ záznam je. Zvyšok vety už potom hovorí len o zmene. */
function sourceOf(full: string, now: Date): { ago: number | null; meal: MealType | null; rest: string } {
  let ago: number | null = null, meal: MealType | null = null;
  const rest = full.replace(SOURCE, all => {
    if (/predvcer/.test(all)) ago = 2; else if (/vcera/.test(all)) ago = 1; else if (/dnes|rann|\brana\b/.test(all)) ago = 0;
    const day = new RegExp(`\\b(${DAYS})`).exec(all);
    if (day) ago = findWhen(`v ${({ pondel: 'pondelok', utor: 'utorok', stred: 'stredu', stvrt: 'stvrtok', piat: 'piatok', sobot: 'sobotu', nedel: 'nedelu' } as Record<string, string>)[day[1]]}`, now)?.daysAgo ?? null;
    if (/obed/.test(all)) meal = 'lunch'; else if (/ranaj|rann|\brana\b/.test(all)) meal = 'breakfast'; else if (/\bvecer(?!a\w)/.test(all) && !/vcera/.test(all)) meal = 'dinner'; else if (/desiat|olovrant/.test(all)) meal = 'snack';
    return ' '.repeat(all.length);
  });
  return { ago, meal, rest };
}

const POINTS = /(?:^|\s)(?:ten|ta|tu|to|tie|tych|tej|toho|ti)(?: (?!bol|som|mal|je\b|sme|si\b|iste|co\b)\w+)? +$/;
const OPENS = /^ *(?:(?:a|no|ale|nie|vlastne|inak|este|hej|aha|pardon|sorry|oprava|prepac|ten|ta|to|tu|tie|cize|teda) +)*$/;
const TELLS = /^ +(?:\w+ )?(?:bol[aoi]?|trval\w*|mal[aoi]?|nebol\w*)\b/;
const ORDERS = /\b(?:oprav|uprav|zmen|presun|preloz|prehod|posun|prepis)\w*\b/;
const ATE = /\b(?:zjed|jed[ol]|vypil|pil[ai]?\b|dojed|zapis|pridaj|este|dalsi|znova)\w*/;
const MISTAKE = /\b(?:omyl\w*|nedopatren\w*|zle zapis\w*|zapisal\w* (?:to )?(?:zle|naopak))\b/;
const NOT_DONE = /\b(?:som|sme) (?:\w+ )?ne(?:bol|jed|mal|zjed|beh|bezal|cvicil|plaval|bicykl|pil|vypil)\w*|\bne(?:bol|jed|mal|zjed|beh|bezal|cvicil|plaval|pil|vypil)\w* (?:som|sme)\b/;
/** Koľko minút trvá kilometer v bežnom tempe, podľa toho istého sa odhaduje aj nový zápis. */
export const MIN_PER_KM: Record<string, number> = { Beh: 6.2, 'Chôdza': 12, 'Prechádzka': 12, Turistika: 15, Bicykel: 3, 'Plávanie': 30, 'Korčuľovanie': 4 };

export function refer(full: string, ctx: CoachContext, question: boolean): EngineResult | null {
  if (question || tokens(full).length > 18 || /\balebo\b|\bklikn\w*|\b(?:kde|kam)\b|\bako (?:to|sa|mam|mozem|by)\b/.test(full)) return null;
  const now = ctx.now, batch: Row[] = ctx.lastBatch || [], src = sourceOf(full, now);
  const food = diary(ctx, 'food'), sport = diary(ctx, 'exercise');

  // --- "a banán tiež" po vymazaní rožka zo včera ---
  const gone = ctx.memory?.topic === 'removed' ? ctx.memory.removed : undefined;
  if (gone?.length && tokens(full).length <= 5 && /\b(?:tiez|takisto|aj)\b/.test(full) && !ATE.test(full)) {
    const ago = toEntryDay(gone[0].data, now), row = hitsIn(full, ctx, false).length || findActivities(full).length ? named(full.replace(/\b(?:tiez|takisto|aj)\b/g, ' '), [...batch, ...food, ...sport].filter(r => toEntryDay(r.data, now) === ago), ctx) : null;
    if (row) return change(ctx, batch, row, null, '🗑️ Vymazal som:');
  }

  // --- "a dnes ráno 82,6" po zápise váhy ---
  const weighed = batch.length === 1 && batch[0].type === 'weight' ? num(batch[0].data.weight) : 0;
  const kilos = weighed ? /^(?:(?:a|potom|no|dnes\w*|vcera|predvcerom|rano|vecer|teraz|uz|len|bolo|to|v|vo|pondelok|utorok|stredu|stvrtok|piatok|sobotu|nedelu|som|vazil\w*|mal\w*) )+(\d{2,3}(?:\.\d+)?)(?: ?(?:kg|kil\w*))?$/.exec(full) : null;
  if (kilos && Math.abs(+kilos[1] - weighed) < weighed * 0.12) {
    const when = findWhen(full, now) || { daysAgo: 0, label: 'dnes' } as When, date = moved({ type: 'weight', data: {} }, when, null, now).data.date;
    return add(ctx, [{ type: 'weight', data: { weight: +kilos[1], ...(date ? { date } : {}) } }], when.daysAgo ? `✅ Zapísané (${when.label}):` : '✅ Zapísané do denníka:');
  }

  // --- "včera som nebol behať, to som zapísal omylom" ---
  if (MISTAKE.test(full) && NOT_DONE.test(full)) {
    const ago = findWhen(full, now)?.daysAgo ?? 0, row = named(full.replace(/\bnebeh/g, 'beh').replace(/\bneplav/g, 'plav').replace(/\bnecvic/g, 'cvic'), [...batch, ...food, ...sport].filter(r => toEntryDay(r.data, now) === ago), ctx);
    if (row) return change(ctx, batch, row, null, '🗑️ Dobre, vymazal som:');
  }

  const foods = hitsIn(src.rest, ctx, false), acts = findActivities(src.rest);
  // "nebol to rožok, ale bageta": zámena jedla je iná oprava
  if (/\bnebol[aoi]?\b/.test(full) || new Set(foods.map(h => h.item.name)).size > 1 && /\b(?:ale|nie|namiesto|miesto)\b/.test(full)) return null;
  // "ryže bolo 150 g a kuracieho 200 g", "ryžu zmaž a kuracie uprav na 100 g": dve jedlá, dve rôzne veci
  if (new Set(foods.map(h => h.item.name)).size > 1 && (ORDER.test(full) || (full.match(/\b(?:\d+(?:\.\d+)?|jeden|jedna|jednu|jedno|dva|dve|tri|styri|pat)\b/g) || []).length > 1)) return null;
  const name = [...foods.map(h => ({ at: h.at, end: h.end })), ...acts.map(a => ({ at: a.start, end: a.end }))].sort((a, b) => a.at - b.at)[0];
  if (!name) return null;
  const before = src.rest.slice(0, name.at), after = src.rest.slice(name.end), tail = `${before} ; ${after}`;
  const contrast = /\b(\d+(?:\.\d+)?) ?(?:g|gram\w*|ml|min\w*|ks|kus\w*|km)?(?: ;)? (?:a )?nie (?:\w+ )?(\d+(?:\.\d+)?)\b/.exec(tail) || null;
  const points = POINTS.test(before), opens = OPENS.test(before) && TELLS.test(after), orders = ORDERS.test(full);
  if (!contrast && !orders && (ATE.test(tail) || !points && !opens)) return null;
  // "ten guláš som dnes mal na obed" bez záznamu je nový zápis, to rozhodne až hľadanie riadku
  const scope = [...batch, ...food, ...sport].filter(r => {
    const day = toEntryDay(r.data, now);
    return (src.ago === null ? day === 0 || batch.includes(r) : day === src.ago) && (!src.meal || r.type !== 'food' || r.data.mealType === src.meal);
  });
  const word = src.rest.slice(name.at, name.end), same = scope.filter(r => named(word, [r], ctx));
  const row = contrast && same.find(r => gramsOf(r.data.name) === +contrast[2] || num(r.data.duration) === +contrast[2]) || same[0];
  if (!row) return orders && (points || src.ago !== null) ? { text: 'Taký záznam v denníku nevidím, preto som nič nemenil. Napíš mi, z ktorého dňa je, napríklad „tú včerajšiu pizzu oprav na 200 g“.', actions: [], intent: 'edit' } : null;
  if (contrast && !same.some(r => gramsOf(r.data.name) === +contrast[2] || num(r.data.duration) === +contrast[2]) && !orders && !points && !opens) return null;

  const cut = contrast ? tail.replace(/\bnie (?:\w+ )?\d+(?:\.\d+)?(?: ?(?:g|gram\w*|ml|min\w*|ks|kus\w*|km)\b)?/, ' ') : tail;
  const amount = readAmount(cut);
  // --- presun: "bicykel presuň na včera", "tá horalka bola až po obede okolo tretej" ---
  const when = findWhen(cut.replace(/\bnie (?:v |vo |na )?\w+/g, ' '), now), clock = /\b(?:okolo|o) (?:druhej|tretej|stvrtej|piatej|desiatej|jedenastej)\b/.test(cut);
  const meal = row.type === 'food' ? (clock ? 'snack' : findMeal(cut.replace(/\bnie (?:na )?\w+/g, ' '))) as MealType | null : null;
  const day = when && when.daysAgo !== toEntryDay(row.data, now) ? when : null, course = meal && meal !== row.data.mealType ? meal : null;
  if ((day || course) && (!amount || clock) && !/\b(?:polovic|polk|tretin|stvrtin)/.test(cut)) {
    const next = moved(row, day || (when ?? null), course, now), where = [day ? day.label : '', course ? `na ${MEAL_AS[course]}` : ''].filter(Boolean).join(' ');
    return change(ctx, batch, row, next.data, `✅ Presunul som ${where}:`);
  }
  if (row.type === 'exercise') {
    const old = num(row.data.duration), km = /\b(\d+(?:\.\d+)?) ?(?:km|kilomet\w*|kilak\w*)\b/.exec(cut), pace = MIN_PER_KM[String(row.data.type)];
    let minutes = amount?.minutes ?? null;
    if (minutes === null && km && pace) {
      // čas odhadnutý z kilometrov sa prepočíta, nameraný čas ostáva
      const guessed = Array.from({ length: 200 }, (_x, i) => (i + 1) / 2).some(k => Math.abs(k * pace - old) < 0.6 && Math.abs(k - +km[1]) > 0.2);
      if (!guessed) return { text: `👍 Rozumiem, ${String(+km[1]).replace('.', ',')} km. V denníku mám čas ${old} min a z neho rátam aj kalórie, preto zápis ostáva tak:\n  • 🏃 ${row.data.type}: ${old} min, približne ${Math.round(num(row.data.caloriesBurned))} kcal\n\nAk bol aj čas iný, napíš mi, koľko minút.`, actions: [], intent: 'edit', memory: ctx.memory };
      minutes = +km[1] * pace;
    }
    if (minutes && minutes <= 720 && old) {
      return change(ctx, batch, row, { ...row.data, duration: Math.round(minutes), caloriesBurned: Math.round(num(row.data.caloriesBurned) * minutes / old) }, '✅ Opravil som:');
    }
    return null;
  }
  const weight = gramsOf(row.data.name);
  // podiel zo záznamu z posledného zápisu rieši dialog.ts, tu ide o staršie
  const part = /\bpolovic\w*|\bpolk\w*|\bpol\b(?! (?:litr|kil|dec))/.test(cut) ? 0.5 : /\btretin\w*/.test(cut) ? 1 / 3 : /\bstvrtin\w*/.test(cut) ? 0.25 : 0;
  if (part && weight && !batch.includes(row)) return change(ctx, batch, row, scale(row.data, part), '✅ Opravil som:');
  if (amount && amount.minutes === undefined) {
    const data = resize(row.data, amount.bare !== undefined ? { grams: amount.bare } : amount);
    return data && data.calories >= 0 && data.calories < 8000 ? change(ctx, batch, row, data, '✅ Opravil som:') : null;
  }
  // --- "kebab bol v tortille": iný obal toho istého jedla ---
  const wrap = /^ +(?:bol\w* )(?:\w+ )?(?:v|vo) ((?:tortill|zeml|chleb|pit|plack|lavas|bulk|baget)\w*)/.exec(after);
  if (wrap) {
    const own = baseName(row.data.name), other = FOODS.find(f => f.name !== own && f.aliases.includes(`${word.trim()} v ${wrap[1]}`));
    if (!other) return { text: `👍 ${own} už v denníku je a obal v ňom rátam, preto to nechávam tak. Ak toho bolo viac alebo menej, napíš mi, koľko gramov.`, actions: [], intent: 'ok', memory: ctx.memory };
  }
  return null;
}
