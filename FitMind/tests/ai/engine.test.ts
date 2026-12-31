import { describe, expect, it } from 'vitest';
import { CoachContext } from '../../src/app/ai/context';
import { EngineAction, respond } from '../../src/app/ai/engine';
import { buildDayPlan, buildWeekPlan, missingIngredients, shoppingList } from '../../src/app/ai/meal-planner';
import { buildWorkoutPlan, workoutPlanText } from '../../src/app/ai/planner';
import { norm, parseNumber, stem } from '../../src/app/ai/text';

function context(overrides: Partial<CoachContext> = {}): CoachContext {
  const now = new Date(2026, 10, 16, 13, 0, 0);
  return {
    now,
    profile: {
      firstName: 'Test', age: 25, gender: 'male', height: 180,
      currentWeight: 82, targetWeight: 76, fitnessGoal: 'lose_weight', activityLevel: 'moderate'
    },
    entries: { food: [], exercise: [], weight: [], mood: [], sleep: [], stress: [] },
    ...overrides
  };
}

type Save = Extract<EngineAction, { kind: 'save' }>;
const saves = (message: string, ctx = context()) =>
  respond(message, ctx).actions.filter((a): a is Save => a.kind === 'save');

describe('text helpers', () => {
  it('strips diacritics and separates numbers from units', () => {
    expect(norm('Zjedol som 200g ryže')).toBe('zjedol som 200 g ryze');
    expect(norm('81,5 kg')).toBe('81.5 kg');
  });

  it('reads thousands before kcal and mixed fractions', () => {
    for (const t of ['1 200 kcal', '1,200 kcal', '1.200 kcal', '1200kcal', '1\u00a0200 kcal']) expect(norm(t), t).toBe('1200 kcal');
    for (const t of ['12 500 kJ', '12.500 kJ', '12,500 kj']) expect(norm(t), t).toBe('12500 kj');
    for (const t of ['120 000 kJ', '120.000 kJ', '120,000 kj']) expect(norm(t), t).toBe('120000 kj');
    expect(norm('ryža 150 200 kcal')).toBe('ryza 150 200 kcal');
    expect(norm('ryža 150 g 200 kcal')).toBe('ryza 150 g 200 kcal');
    expect(norm('1,5 kg')).toBe('1.5 kg');
    expect(norm('1 1/2 pohára')).toBe('1.5 pohara');
    expect(norm('½ pohára')).toBe('1/2 pohara');
    expect(norm('2½ pohára')).toBe('2.5 pohara');
  });

  it('stems Slovak case endings to a common form', () => {
    expect(stem('ryzu')).toBe(stem('ryza'));
    expect(stem('halusiek')).toBe(stem('halusky'));
    expect(stem('paradajok')).toBe(stem('paradajky'));
  });

  it('reads number words', () => {
    expect(parseNumber('dve')).toBe(2);
    expect(parseNumber('pol')).toBe(0.5);
    expect(parseNumber('1/2')).toBe(0.5);
  });
});

describe('food logging', () => {
  it('logs several foods with counts', () => {
    const result = saves('Na raňajky som mal 2 vajcia, chlieb s maslom a kávu s mliekom');
    expect(result.map(a => a.type)).toEqual(['food', 'food', 'food']);
    expect(result[0].data.name).toContain('Vajce (110 g)');
    expect(result[0].data.mealType).toBe('breakfast');
    expect(result[2].data.category).toBe('drink');
  });

  it('uses explicit weights when given', () => {
    const [rice, chicken] = saves('ryža 150 g a kuracie prsia 200 g');
    expect(rice.data.calories).toBe(195);
    expect(chicken.data.calories).toBe(320);
  });

  it('estimates portions from a description without weights', () => {
    const [normal] = saves('zjedol som tanier guláša');
    const [large] = saves('zjedol som veľký tanier guláša');
    expect(large.data.calories).toBeGreaterThan(normal.data.calories);
  });

  it('understands a double portion and genitive plural', () => {
    const [entry] = saves('mal som dvojitú porciu halušiek');
    expect(entry.data.name).toContain('Bryndzové halušky (700 g)');
  });

  it('adds calories for fried preparation', () => {
    const [plain] = saves('zjedol som 150 g kuracích pŕs');
    const [fried] = saves('zjedol som 150 g vyprážaných kuracích pŕs');
    expect(fried.data.calories).toBeGreaterThan(plain.data.calories);
  });

  it('accepts an unknown dish with stated calories', () => {
    const [entry] = saves('zjedol som trdelníkový pohár 650 kcal');
    expect(entry.data.calories).toBe(650);
  });

  it('estimates an unknown dish by type instead of refusing', () => {
    const result = respond('zjedol som babkinu zeleninovú zapekanku', context());
    const [entry] = result.actions.filter((a): a is Save => a.kind === 'save');
    expect(entry.data.name).toContain('(odhad)');
    expect(entry.data.calories).toBeGreaterThan(100);
  });

  it('does not log a question or a plan as food', () => {
    expect(saves('koľko kalórií má banán?')).toHaveLength(0);
    expect(saves('vegetariánsky jedálniček na 1800 kcal bez vajec')).toHaveLength(0);
    expect(respond('koľko kalórií má banán?', context()).intent).toBe('nutrition');
  });

  it('rescales the last entry on "bola to veľká porcia"', () => {
    const ctx = context({
      canUndo: true,
      lastBatch: [{ type: 'food', data: { name: 'Guláš (300 g)', calories: 390, protein: 30, carbs: 18, fats: 22 } }]
    });
    const result = respond('bola to veľká porcia', ctx);
    expect(result.intent).toBe('adjust');
    expect(result.actions[0]).toEqual({ kind: 'undo' });
    expect((result.actions[1] as Save).data.calories).toBe(546);
  });
});

describe('other diary entries', () => {
  it('logs exercise with duration and burned calories', () => {
    const [run] = saves('bol som behať 30 minút');
    expect(run.type).toBe('exercise');
    expect(run.data.duration).toBe(30);
    expect(run.data.caloriesBurned).toBeGreaterThan(200);
  });

  it('converts distance to minutes', () => {
    const [run] = saves('zabehol som 5 km');
    expect(run.data.duration).toBe(30);
  });

  it('does not log a future plan', () => {
    expect(saves('chcem ísť zajtra behať 5 km')).toHaveLength(0);
  });

  it('logs weight, sleep, mood and stress', () => {
    expect(saves('vážim 81,5 kg')[0].data.weight).toBe(81.5);
    expect(saves('spal som zle, len 5 hodín')[0].data).toMatchObject({ hours: 5, quality: 'poor' });
    expect(saves('nálada 8/10')[0].data.score).toBe(8);
    expect(saves('stres 8 z 10 kvôli práci')[0].data.level).toBe(8);
  });

  it('logs several kinds of entries from one message', () => {
    const types = saves('včera som odcvičil hodinu v posilke a spal som 7 a pol hodiny').map(a => a.type).sort();
    expect(types).toEqual(['exercise', 'sleep']);
  });

  it('does not treat food eaten after training as a workout', () => {
    expect(saves('dal som si banán po tréningu').map(a => a.type)).toEqual(['food']);
  });
});

describe('questions and advice', () => {
  const intent = (message: string) => respond(message, context()).intent;

  it('routes common questions to the right intent', () => {
    expect(intent('koľko mi dnes ostáva?')).toBe('today');
    expect(intent('ako sa mi darilo tento týždeň')).toBe('weekly');
    expect(intent('čo si mám dať na večeru?')).toBe('meal');
    expect(intent('zostav mi tréningový plán')).toBe('plan');
    expect(intent('jedálniček na týždeň')).toBe('menu-week');
    expect(intent('nákupný zoznam')).toBe('shopping');
    expect(intent('koľko bielkovín potrebujem?')).toBe('topic:protein');
    expect(intent('bmi')).toBe('bmi');
  });

  it('answers pain questions with a safety message first', () => {
    expect(intent('boli ma koleno pri drepoch')).toBe('topic:injury');
  });

  it('marks unrelated questions as fallback', () => {
    expect(respond('kto vyhral majstrovstvá sveta', context()).fallback).toBe(true);
  });
});

describe('meal planner', () => {
  it('only uses ingredients that exist in the food database', () => {
    expect(missingIngredients()).toEqual([]);
  });

  it('builds a day plan close to the calorie target', () => {
    const plan = buildDayPlan(context(), { calories: 2000, seed: 1 });
    expect(Math.abs(plan.calories - 2000)).toBeLessThan(200);
    expect(plan.meals.length).toBeGreaterThanOrEqual(3);
  });

  it('respects diet and excluded ingredients', () => {
    const plan = buildDayPlan(context(), { vegan: true, exclude: ['Tofu'], seed: 2 });
    const names = plan.meals.flatMap(m => m.ingredients.map(i => i.name));
    expect(names).not.toContain('Tofu');
    expect(names).not.toContain('Kuracie prsia');
    expect(names).not.toContain('Vajce');
  });

  it('builds a stable week plan and a matching shopping list', () => {
    const first = buildWeekPlan(context(), { seed: 7 });
    const second = buildWeekPlan(context(), { seed: 7 });
    expect(first.days).toHaveLength(7);
    expect(second.days.map(d => d.meals.map(m => m.name))).toEqual(first.days.map(d => d.meals.map(m => m.name)));
    expect(shoppingList(first).length).toBeGreaterThan(5);
  });
});

describe('workout planner', () => {
  it('adapts the number of training days', () => {
    expect(buildWorkoutPlan(context()).days).toHaveLength(4);
    expect(buildWorkoutPlan(context(), 5).days).toHaveLength(5);
    expect(buildWorkoutPlan(context(), 9).days).toHaveLength(5);
  });

  it('komu by bežný plán uškodil, dostane pokojný a bez chudnutia', () => {
    for (const extra of [{ pregnant: true }, { recovering: true }, { pregnant: true, nursing: true }, { medicalConditions: ['infarkt'] }, { age: 17 }, { currentWeight: 48, height: 175 }]) {
      const c = context();
      c.profile = { ...c.profile, fitnessGoal: 'lose_weight', ...extra };
      for (const days of [3, 4, 5]) {
        const plan = buildWorkoutPlan(c, days);
        expect(plan.days, JSON.stringify(extra)).toHaveLength(days);
        expect(workoutPlanText(plan), JSON.stringify(extra)).not.toMatch(/HIIT|naplno|deficit|schudnúť/);
      }
    }
    const mum = context();
    mum.profile = { ...mum.profile, pregnant: true };
    expect(buildWorkoutPlan(mum).summary).toContain('gynekológ');
    expect(workoutPlanText(buildWorkoutPlan(mum))).not.toMatch(/Bench|Drepy|mŕtvy|Plank/i);
  });
});

describe('unknown and branded foods', () => {
  it('knows branded snacks, including number-first names', () => {
    const result = saves('teraz som mal liter polotučného mlieka a jednu 46 g tribitku');
    expect(result.map(a => a.data.name)).toEqual(['Polotučné mlieko (1000 ml)', '3Bit (46 g)']);
    expect(saves('mal som s tým mliekom ešte 3bit 1ks').map(a => a.data.name)).toEqual(['3Bit (46 g)']);
  });

  it('asks about an unknown item instead of dropping it silently', () => {
    const result = respond('mal som liter mlieka a jednu 40 g bombičku', context());
    expect(result.actions.filter(a => a.kind === 'save')).toHaveLength(1);
    expect(result.pending).toMatchObject({ name: 'Bombičku', count: 1 });
    expect(result.text).toContain('ešte nepoznám');
  });

  it('asks when only an unknown item with a count is mentioned', () => {
    const result = respond('mal som bombičku 2 ks', context());
    expect(result.intent).toBe('ask');
    expect(result.pending).toMatchObject({ name: 'Bombičku', count: 2 });
  });

  it('logs and learns the food when the user answers with a number', () => {
    const result = respond('240', context({ pending: { name: 'Bombička', count: 2 } }));
    const save = result.actions.find((a): a is Save => a.kind === 'save');
    expect(save?.data).toMatchObject({ name: 'Bombička ×2', calories: 480 });
    expect(result.actions).toContainEqual({ kind: 'learn', food: { name: 'Bombička', calories: 240 } });
  });

  it('uses a learned food next time, in any grammatical case', () => {
    const ctx = context({ customFoods: [{ name: 'Bombička', calories: 240 }] });
    expect(saves('zjedol som bombičku', ctx)[0].data).toMatchObject({ name: 'Bombička', calories: 240 });
    expect(saves('zjedol som 2 bombičky', ctx)[0].data.calories).toBe(480);
  });

  it('learns a food logged with explicit calories', () => {
    const result = respond('zjedol som gofru 380 kcal', context());
    expect(result.actions).toContainEqual({ kind: 'learn', food: { name: 'Gofru', calories: 380 } });
  });

  it('handles "a čo tá …" after a food log', () => {
    const ctx = context({ lastBatch: [{ type: 'food', data: { name: 'Polotučné mlieko (1000 ml)', calories: 470 } }] });
    expect(respond('a čo tá tribitka', ctx).actions.filter(a => a.kind === 'save')).toHaveLength(1);
    const unknown = respond('a čo tá bombička', ctx);
    expect(unknown.intent).toBe('ask');
    expect(unknown.pending?.name).toBe('Bombička');
  });

  it('logs a food once when two words name the same thing', () => {
    expect(saves('zjedol som oreo sušienky')).toHaveLength(1);
    expect(saves('dal som si deli tyčinku')).toHaveLength(1);
    expect(saves('zjedol som 2 vajcia a 2 vajcia')).toHaveLength(2);
  });

  it('tolerates a typo in a food name', () => {
    expect(saves('zjedol som jogrut')[0].data.name).toContain('jogurt');
    expect(saves('zjedol som 2 banny')[0].data.name).toContain('Banán');
  });

  it('does not ask about non-food words with numbers', () => {
    expect(respond('zjedol som 2 vajcia pred 3 hodinami', context()).pending).toBeUndefined();
    expect(respond('mal som 2 schôdzky', context()).pending).toBeUndefined();
  });
});

describe('real-world sentences from a sweep', () => {
  const names = (message: string) => saves(message).map(a => a.data.name);
  const intent = (message: string) => respond(message, context()).intent;

  it('does not confuse similar words with other foods', () => {
    expect(names('zjedol som pečené zemiaky')).toEqual(['Pečené zemiaky (200 g)']);
    expect(names('mal som pečené kuracie stehno s hranolkami')).toHaveLength(2);
    expect(names('mal som bravčový rezeň so zemiakovým šalátom')).toHaveLength(2);
    expect(names('zjedol som cuketu a baklažán na grile')).toEqual(['Cuketa (200 g)', 'Baklažán (200 g)']);
  });

  it('counts bread slices once', () => {
    expect(names('zjedol som 2 krajce chleba s maslom a šunkou')).toEqual(['Chlieb s maslom (120 g)', 'Šunka (40 g)']);
  });

  it('knows more generic foods', () => {
    expect(names('zjedol som 3 mandarínky')).toEqual(['Mandarínka (240 g)']);
    expect(names('zjedol som kukuričné lupienky s mliekom')[0]).toContain('Cornflakes');
    expect(names('mal som cestoviny s pestom')[0]).toContain('pestom');
    expect(names('mal som tvarohové knedle')[0]).toContain('Ovocné knedle');
  });

  it('understands weight without a verb and the daily intake question', () => {
    expect(saves('dnes ráno 80,2 kg')[0].data.weight).toBe(80.2);
    expect(intent('aký mám dnes príjem')).toBe('today');
  });

  it('answers steps, sauna, night eating and workout food questions', () => {
    expect(intent('koľko krokov mám denne prejsť')).toBe('topic:steps');
    expect(intent('bol som v saune')).toBe('topic:sauna');
    expect(intent('je dobré jesť v noci')).toBe('topic:evening-carbs');
    expect(intent('čo mám jesť pred tréningom')).toBe('topic:workout-fuel');
    expect(intent('čo mám jesť po tréningu')).toBe('topic:workout-fuel');
    expect(saves('prešiel som 8000 krokov')[0].type).toBe('exercise');
  });

  it('answers everyday questions about what is left, in any word order', () => {
    for (const q of ['koľko kalórií mi ešte ostáva?', 'koľko môžem ešte dnes zjesť?', 'koľko mi zostáva kalórií', 'koľko bielkovín mi chýba', 'koľko bielkovín som mal dnes'])
      expect(intent(q), q).toBe('today');
    for (const q of ['koľko kg mi ostáva', 'koľko mi chýba do cieľa']) expect(intent(q), q).toBe('weight');
    expect(intent('koľko vody mám piť')).toBe('topic:water');
    for (const q of ['daj mi tréning', 'chcem cvičiť doma']) expect(intent(q), q).toBe('plan');
  });

  it('logs both parts of a two-part meal and respects a calorie cap', () => {
    expect(saves('jedol som polievku a svíčkovou')).toHaveLength(2);
    expect(saves('mal som sviečkovú s knedľou')).toHaveLength(2);
    const capped = respond('poraď mi večeru do 500 kcal', context()).text;
    expect(capped).toContain('do 500 kcal');
    // hranica platí pre každý návrh, nie len pre priemer
    const sizes = (capped.match(/\*\* – (\d+) kcal/g) || []).map(m => +/(\d+) kcal/.exec(m)![1]);
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.every(k => k <= 500)).toBe(true);
  });

  it('writes decimals with a comma', () => {
    expect(respond('aké mám BMI', context()).text).toMatch(/\d,\d/);
  });
});

describe('čísla v bežnom zápise', () => {
  it('kalórie s oddelenými tisícmi sa neskrátia', () => {
    for (const t of ['zjedol som pizzu 1 200 kcal', 'zjedol som pizzu 1,200 kcal', 'zjedol som pizzu 1200 kcal']) {
      const [e] = saves(t);
      expect(e.data['calories'], t).toBe(1200);
    }
    const [own] = saves('zjedol som trdelníkový pohár 1 250 kcal');
    expect(own.data['calories']).toBe(1250);
    expect(own.data['name']).toBe('Trdelníkový pohár');
  });
  it('zlomky v množstve', () => {
    const kcal = (t: string) => saves(t)[0].data['calories'];
    const one = kcal('vypil som 1 pohár mlieka');
    expect(kcal('vypil som 1 1/2 pohára mlieka') / one).toBeCloseTo(1.5, 1);
    expect(kcal('vypil som ½ pohára mlieka') / one).toBeCloseTo(0.5, 1);
  });
});
