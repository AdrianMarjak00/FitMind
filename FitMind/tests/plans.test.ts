import { describe, expect, it } from 'vitest';
import { EMPTY_ENTRIES } from '../src/app/ai/context';
import { shoppingList, weekSeed } from '../src/app/ai/meal-planner';
import { buildWorkoutPlan } from '../src/app/ai/planner';
import { ACTIVITIES } from '../src/app/ai/exercise-db';
import { dateKey, dayMenu, emptyPlans, mergePlans, oldKeys, readPlans, weekMenu, workoutEntry } from '../src/app/plans/plans';
import { moodInsight, sleepInsight, stepsOn, weightInsight } from '../src/app/components/dashboard/insights';
import { respond } from '../src/app/ai/engine';

const NOW = new Date(2026, 11, 31, 15, 0);   // štvrtok
const ctx = { profile: { gender: 'male', age: 31, height: 183, currentWeight: 81.5, targetWeight: 76, fitnessGoal: 'lose_weight', activityLevel: 'moderate', targetCalories: 2330 }, entries: { ...EMPTY_ENTRIES }, now: NOW } as any;
const menu = () => emptyPlans().menu;
const at = (back: number, h = 8) => new Date(2026, 11, 31 - back, h).toISOString();

describe('jedálniček na deň a na týždeň', () => {
  it('je celý týždeň rovnaký, aj cez Nový rok, a ďalší týždeň iný', () => {
    expect(weekSeed(new Date(2026, 11, 28))).toBe(weekSeed(new Date(2027, 0, 3, 23, 59)));
    expect(weekSeed(new Date(2027, 0, 4))).not.toBe(weekSeed(NOW));
    const week = weekMenu(ctx, menu(), NOW);
    expect(week.map(d => dateKey(d.date))).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(dayMenu(ctx, menu(), NOW)).toEqual(week[3].plan);
    expect(dayMenu(ctx, menu(), new Date(2027, 0, 1, 7))).toEqual(week[4].plan);
  });
  it('iný návrh zmení len ten deň', () => {
    const before = weekMenu(ctx, menu(), NOW), after = weekMenu(ctx, { ...menu(), swap: { '2026-12-31': 1 } }, NOW);
    expect(after[3].plan.meals.map(m => m.name)).not.toEqual(before[3].plan.meals.map(m => m.name));
    expect(after.filter((_, i) => i !== 3)).toEqual(before.filter((_, i) => i !== 3));
  });
  it('každá kombinácia obmedzení má jedlo na celý týždeň a drží sa cieľa', () => {
    for (const diet of ['all', 'vegetarian', 'vegan'] as const) for (const noLactose of [false, true]) for (const noGluten of [false, true]) for (const highProtein of [false, true]) for (const meals of [3, 5]) {
      const week = weekMenu(ctx, { ...menu(), diet, noLactose, noGluten, highProtein, meals }, NOW), name = JSON.stringify({ diet, noLactose, noGluten, highProtein, meals });
      expect(week.every(d => d.plan.meals.length === meals), name).toBe(true);
      expect(week.every(d => d.plan.calories > d.plan.target * 0.8 && d.plan.calories < d.plan.target * 1.15), name).toBe(true);
      expect(shoppingList({ days: week.map(d => d.plan) }).length, name).toBeGreaterThan(5);
    }
  });
  it('viac bielkovín znamená viac bielkovín', () => {
    const calm = { ...ctx, profile: { ...ctx.profile, fitnessGoal: 'maintain' } };
    const sum = (highProtein: boolean) => weekMenu(calm, { ...menu(), highProtein }, NOW).reduce((s, d) => s + d.plan.protein, 0);
    expect(sum(true)).toBeGreaterThan(sum(false));
  });
});

describe('uložené nastavenia a odškrtnuté veci', () => {
  it('poškodený dokument obrazovku nezhodí', () => {
    expect(readPlans(null)).toEqual(emptyPlans());
    expect(readPlans({ menu: { meals: 99, diet: 'x', swap: [1], highProtein: 'áno' }, bought: { a: 5, b: { Vajcia: true, Ryža: 'x' } }, train: 'zle' }))
      .toEqual({ ...emptyPlans(), bought: { a: {}, b: { Vajcia: true } } });
  });
  it('odškrtnutie z dvoch telefónov sa spojí', () => {
    const one = mergePlans(emptyPlans(), { bought: { k: { Vajcia: true } } }), two = mergePlans(one, { bought: { k: { Ryža: true } } });
    expect(two.bought.k).toEqual({ Vajcia: true, Ryža: true });
    expect(mergePlans(two, { bought: { k: { Vajcia: null } } }).bought.k).toEqual({ Ryža: true });
  });
  it('staré zoznamy sa upratujú', () => {
    expect(oldKeys({ '2026-12-10': {}, '2026-12-14 Pondelok': {}, '2026-12-28-tyzden': {} }, NOW)).toEqual(['2026-12-10', '2026-12-14 Pondelok']);
  });
  it('každý tréning z plánu sa dá zapísať ako známy pohyb', () => {
    for (const fitnessGoal of ['lose_weight', 'gain_muscle', 'maintain', 'improve_health']) for (const days of [3, 4, 5])
      for (const day of buildWorkoutPlan({ ...ctx, profile: { ...ctx.profile, fitnessGoal } }, days).days) expect(ACTIVITIES.map(a => a.name)).toContain(workoutEntry(day.name).type);
  });
});

describe('porovnania na Prehľade', () => {
  it('spánok oproti včerajšku', () => {
    const nights = (today: number, before: number) => sleepInsight([{ hours: today, timestamp: at(0) }, { hours: before, timestamp: at(1) }], NOW);
    expect(nights(7.5, 6 + 50 / 60)).toEqual({ value: '7,5 h', text: 'o 40 minút viac ako včera' });
    expect(nights(6, 7.5)!.text).toBe('o 1 h 30 minút menej ako včera');
    expect(nights(7, 7)!.text).toBe('rovnako ako včera');
    expect(sleepInsight([{ hours: 7, timestamp: at(0) }], NOW)!.text).toBe('dnes v noci');
    expect(sleepInsight([], NOW)).toBeNull();
  });
  it('váha k cieľu', () => {
    expect(weightInsight(81.5, 76)).toEqual({ value: '81,5 kg', text: 'do cieľa 76 kg ostáva 5,5 kg' });
    expect(weightInsight(76, 76)!.text).toBe('si v cieli');
    expect(weightInsight(0, 76)).toBeNull();
  });
  it('nálada po sebe nad 7', () => {
    const days = (...scores: number[]) => moodInsight(scores.map((score, i) => ({ score, timestamp: at(i) })), NOW);
    expect(days(8, 9, 8, 5)).toEqual({ value: '8 z 10', text: 'Tri dni po sebe nad 7' });
    expect(days(8, 8, 8, 8, 8)!.text).toBe('5 dní po sebe nad 7');
    expect(days(8, 7)!.text).toBe('priemer za 30 dní');
    expect(moodInsight([], NOW)).toBeNull();
  });
  it('kroky od trénera aj z panelu sa sčítajú', () => {
    const save = respond('dnes som prešiel 8140 krokov', ctx).actions.find(a => a.kind === 'save') as any;
    expect(save.data).toMatchObject({ type: 'Chôdza', steps: 8140, duration: 81 });
    expect(stepsOn([{ steps: 8140, timestamp: at(0) }, { steps: 1000, timestamp: at(0, 14) }, { steps: 500, timestamp: at(1) }, { duration: 30, timestamp: at(0) }], NOW)).toBe(9140);
    expect((respond('chôdza 30 minút', ctx).actions[0] as any).data.steps).toBeUndefined();
  });
});
