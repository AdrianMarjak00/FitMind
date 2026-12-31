import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadCatalog } from '../../src/app/ai/food-catalog';
import { healthOf } from '../../src/app/ai/health';
import { loadIntents } from '../../src/app/ai/intent-model';
import { Limit, limitsTold } from '../../src/app/ai/limits';
import { buildWorkoutPlan } from '../../src/app/ai/planner';
import { norm } from '../../src/app/ai/text';
import { diary, now, profile, talk } from './talk';

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
loadIntents(json('public/data/intents.json')); loadCatalog(json('public/data/foods.json'));
const plan = (p: any, days?: number) => buildWorkoutPlan({ profile: { ...profile, ...p }, entries: diary(), now } as any, days);
const names = (p: any, days?: number) => plan(p, days).days.flatMap(d => [d.name, ...d.items.map(i => i.name)]).join('; ');
const BAD: Partial<Record<Limit, RegExp>> = {
  'koleno': /drep|výpad|leg press|\bbeh\b|HIIT|intervaly/i, 'chrbát': /mŕtvy|v predklone|drep|HIIT|\bbeh\b/i,
  'rameno': /bench|kliky|nad hlavu|zhyb|upažovanie|šikmej|HIIT/i, 'ruka': /bench|kliky|zhyb|biceps|triceps|mŕtvy|HIIT/i, 'členok': /výpad|výpony|\bbeh\b|HIIT|prechádzka/i
};

describe('training plan respects what was told to the coach', () => {
  it('hears it, saves it and keeps it for the next chat', () => {
    const cases: Array<[string, Limit[]]> = [
      ['bolia ma kolená, aký pohyb mám robiť?', ['koleno']], ['bolí ma rameno pri benchi', ['rameno']], ['tlak som mal 165 na 100, čo s tým?', ['tlak']], ['bolí ma chrbát zo sedenia', ['chrbát']],
      ['beriem metformín, môžem piť pivo?', ['cukor']], ['doktor mi povedal že mám vysoký cukor. Čo mám jesť?', ['cukor']], ['koleno ma bolí', ['koleno']], ['mám vysoký tlak a bolí ma koleno', ['koleno', 'tlak']]
    ];
    for (const [say, want] of cases) {
      const t = talk([say]);
      expect(t.profile.trainingLimits, say).toEqual(want);
      expect(t.last.text, say).toContain('Zapamätal som si');
      expect(t.last.actions.filter((a: any) => a.kind === 'save'), say).toEqual([]);
    }
    const two = talk(['bolí ma koleno', 'bolí ma koleno', 'tlak mám 160/95']);
    expect(two.profile.trainingLimits).toEqual(['koleno', 'tlak']);
    expect(two.all[1].text).not.toContain('Zapamätal som si');
    expect([...healthOf({ trainingLimits: ['tlak', 'cukor'] })]).toEqual(['pressure', 'diabetes']);
  });

  it('does not take jokes, soreness, normal values or other people', () => {
    for (const say of ['mamu bolia kolená', 'mám svalovicu v ramenách', 'koleno ma nebolí', 'tlak som mal 120 na 80', 'mám veľký tlak v práci', 'aby ma nebolel chrbát', 'čo ak ma začne bolieť koleno', 'manžel má cukrovku', 'cviky na chrbát', 'zjedol som bravčové koleno', 'bolí ma hlava', 'káva bez cukru', 'dal som si pečené koleno s chrenom'])
      expect(limitsTold(norm(say)), say).toEqual([]);
  });

  it('lets go when it is over', () => {
    const me = { trainingLimits: ['koleno', 'tlak'] };
    expect(talk(['koleno ma už nebolí'], me).profile.trainingLimits).toEqual(['tlak']);
    expect(talk(['tlak už mám v poriadku'], me).profile.trainingLimits).toEqual(['koleno']);
    expect(talk(['už ma to nebolí'], me).profile.trainingLimits).toEqual(['tlak']);
    expect(talk(['kedy ma už koleno nebude bolieť?'], me).profile.trainingLimits).toEqual(['koleno', 'tlak']);
  });

  it('never offers an exercise the sore place should not do, and never an empty day', () => {
    for (const fitnessGoal of ['lose_weight', 'gain_muscle', 'maintain', 'improve_health']) for (const days of [3, 4, 5]) {
      for (const [l, re] of Object.entries(BAD)) {
        const p = plan({ fitnessGoal, trainingLimits: [l] }, days);
        expect(names({ fitnessGoal, trainingLimits: [l] }, days), `${l} ${fitnessGoal} ${days}`).not.toMatch(re!);
        p.days.forEach(d => { expect(d.items.length, `${l} ${fitnessGoal} ${d.name}`).toBeGreaterThan(1); expect(new Set(d.items.map(i => i.name)).size).toBe(d.items.length); });
        expect(p.summary).toContain('ohľad na');
      }
      const bp = plan({ fitnessGoal, trainingLimits: ['tlak'] }, days);
      expect(bp.days.flatMap(d => d.items.map(i => i.detail)).join(';')).not.toMatch(/× 6–|naplno|45 s/);
      const all = plan({ fitnessGoal, trainingLimits: ['koleno', 'chrbát', 'rameno', 'ruka', 'členok', 'tlak', 'cukor'] }, days);
      all.days.forEach(d => expect(d.items.length, `all ${fitnessGoal} ${d.name}`).toBeGreaterThan(0));
    }
    expect(plan({}).limits).toBeUndefined();
    expect(names({}, 4)).toContain('HIIT');
  });
});

describe('whole plate and two weeks', () => {
  const kcal = (say: string) => talk([`zjedol som ${say}`], { empty: true }).entries.food;
  it('a big number after a mixed dish is the whole plate', () => {
    for (const [say, grams] of [['cestoviny s mletým mäsom 400g', 400], ['kuracie prsia s ryžou 400 g', 400], ['zemiaky s tvarohom 500 g', 500], ['tvaroh s medom 250 g', 250]] as Array<[string, number]>) {
      const rows = kcal(say);
      expect(rows, say).toHaveLength(2);
      expect(rows.reduce((s: number, f: any) => s + +/\((\d+) g\)/.exec(f.name)![1], 0), say).toBe(grams);
    }
    const more = talk(['zjedol som cestoviny s mletým mäsom 400g', 'nie, bolo to 500 g'], { empty: true });
    expect(more.last.text).toContain('na 500 g');
    expect(more.entries.food.reduce((s: number, f: any) => s + +/\((\d+) g\)/.exec(f.name)![1], 0)).toBe(500);
    expect(kcal('ryžu s kuracím mäsom 200 g').map((f: any) => f.name)).toContain('Kuracie prsia (200 g)');
    expect(kcal('ryža 200 g s kuracím 300 g').map((f: any) => f.name)).toEqual(['Ryža (varená) (200 g)', 'Kuracie prsia (300 g)']);
    expect(kcal('jogurt s orechmi 20 g').map((f: any) => f.name)).toContain('Orechy (20 g)');
  });

  it('compares this week with the last one', () => {
    for (const say of ['porovnaj tento týždeň s minulým', 'porovnaj s minulým týždňom', 'bol tento týždeň lepší ako minulý?']) expect(talk([say]).last.text, say).toContain('7 dní predtým');
    const t = talk(['porovnaj tento týždeň s minulým']).last.text;
    expect(t).toContain('nič zapísané');
    expect(t).not.toMatch(/slabší|zlyhal/);
    expect(talk(['porovnaj tento týždeň s minulým'], { empty: true }).last.text).toContain('nemám žiadne zápisy');
  });
});
