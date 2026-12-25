import { describe, expect, it } from 'vitest';
import { CoachContext } from '../../src/app/ai/context';
import { dietsHere, dietsSaid, fitsDiets, profileDiets } from '../../src/app/ai/diet';
import { respond } from '../../src/app/ai/engine';
import { MealType, recipesFor, suggestMeals } from '../../src/app/ai/meal-planner';
import { norm } from '../../src/app/ai/text';

const ctx = (list: string[] = [], health: string[] = []): CoachContext => ({
  profile: { gender: 'female', age: 30, height: 168, currentWeight: 65, targetWeight: 60, activityLevel: 'moderate', fitnessGoal: 'lose_weight', dietaryRestrictions: list, medicalConditions: health },
  entries: { food: [], exercise: [], weight: [], mood: [], sleep: [], stress: [] }, now: new Date('2026-05-12T12:00:00')
});
const diet = (r: ReturnType<typeof respond>) => (r.actions.find(a => a.kind === 'diet') as any)?.list as string[] | undefined;
/** čo sa v návrhu nesmie objaviť */
const BAD: Record<string, RegExp> = {
  'bez lepku': /chlieb|cestov|kuskus|tortill|musli|ovsen|knackebrot/, 'bez laktózy': /tvaroh|jogurt|\bsyr|mozzarell|cottage|proteinovy|(?:^|, )mlieko/, 'bez vajec': /\bvajce/, 'bez rýb': /losos|tuniak|\bryba/,
  'bez orechov': /orech|arasid/, 'bez arašidov': /arasid/, 'bez sóje': /tofu/, 'vegánska strava': /kurac|morc|hovad|losos|tuniak|ryba|mlet|sunk|vajce|tvaroh|jogurt|\bsyr|mozzarell|cottage|\bmed\b/, 'vegetariánska strava': /kurac|morc|hovad|losos|tuniak|ryba|mlet|sunk/
};

describe('alergie a diéty', () => {
  it.each(Object.keys(BAD))('%s: žiadny recept, jedálniček ani návrh neobsahuje, čo človek nesmie', id => {
    const c = ctx([id]);
    for (const rec of recipesFor(c)) expect(norm(rec.foods.join(', ')), rec.name).not.toMatch(BAD[id]);
    for (const type of ['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]) {
      expect(recipesFor(c).filter(r => r.type === type).length, `${id}, ${type}`).toBeGreaterThan(1);
      for (let i = 0; i < 20; i++) for (const meal of suggestMeals(c, type, 500)) expect(norm(meal.ingredients.map(x => x.name).join(', '))).not.toMatch(BAD[id]);
    }
    for (const say of ['jedálniček na týždeň', 'jedálniček na dnes', 'nákupný zoznam na týždeň', 'čo si dať na večeru?']) {
      const text = respond(say, c).text.split('\n').filter(l => /•/.test(l)).join('\n');
      expect(norm(text), `${id}: ${say}`).not.toMatch(BAD[id]);
    }
  });

  it('všetko naraz: radšej nič než niečo, čo človek nesmie', () => {
    const all = Object.keys(BAD), c = ctx(all);
    for (const rec of recipesFor(c)) expect(rec.foods.every(f => fitsDiets(f, all))).toBe(true);
    expect(() => respond('jedálniček na týždeň', c)).not.toThrow();
    expect(() => respond('čo na raňajky?', c)).not.toThrow();
  });

  it('povie to raz a tréner si to zapamätá', () => {
    expect(diet(respond('mám celiakiu, čo na večeru?', ctx()))).toEqual(['bez lepku']);
    expect(diet(respond('som alergická na orechy', ctx(['bez lepku'])))).toEqual(['bez lepku', 'bez orechov']);
    expect(diet(respond('som vegán', ctx()))).toEqual(['vegánska strava']);
    expect(diet(respond('čo na večeru?', ctx(['bez lepku'])))).toBeUndefined();
    expect(respond('mám intoleranciu na laktózu, tip na rýchlu snídani?', ctx()).text).toContain('Tipy na raňajky');
  });

  it('dá sa to aj zrušiť, a to aj keď to stojí v zdravotných údajoch', () => {
    expect(diet(respond('už jem lepok', ctx(['bez lepku', 'bez rýb'])))).toEqual(['bez rýb']);
    const list = diet(respond('už môžem vajcia', ctx([], ['alergia na vajcia'])))!;
    expect(profileDiets(ctx(list, ['alergia na vajcia']))).toEqual([]);
  });

  it('neuloží, čo platí len dnes, je neisté alebo je o niekom inom', () => {
    for (const s of ['dnes nejem mäso, čo na večeru?', 'mám asi celiakiu?', 'ako zistím, či mám celiakiu?', 'manžel má celiakiu, čo mu uvariť?', 'priateľka je vegánka', 'nemám celiakiu', 'chcem byť vegán', 'nemám alergiu na orechy']) expect(dietsSaid(norm(s)), s).toEqual([]);
    expect(dietsHere(norm('manžel má celiakiu, čo mu uvariť?'))).toEqual(['bez lepku']);
    for (let i = 0; i < 20; i++) expect(norm(respond('manžel má celiakiu, čo mu uvariť na obed?', ctx()).text)).not.toMatch(/chlieb|cestov|kuskus/);
  });

  it('pri všeobecnej rade upozorní na to, čo človek nesmie', () => {
    expect(respond('aké potraviny majú veľa bielkovín?', ctx(['bez laktózy'])).text).toMatch(/vynechaj: .*tvaroh/);
    expect(respond('aké potraviny majú veľa bielkovín?', ctx()).text).not.toContain('vynechaj:');
    expect(norm(respond('mám doma vajcia, kura a ryžu, čo navariť?', ctx(['bez vajec'])).text)).not.toMatch(/vajc|prazenic|omelet/);
  });

  it('z choroby sa nestane jedlo', () => {
    const r = respond('mám celiakiu a na obed som mala 150 g ryže s kuraťom', ctx());
    expect(r.actions.filter(a => a.kind === 'save').map(a => (a as any).data.name.replace(/ \(\d+ g\)$/, ''))).toEqual(['Ryža (varená)', 'Kuracie prsia']);
  });
});
