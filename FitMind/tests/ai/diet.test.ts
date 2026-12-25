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

  it('rozumie vlastným alergiám, zoznamom aj tomu, čo človek nemá rád', () => {
    for (const [say, list] of [
      ['mám alergiu na jahody a kiwi', ['alergia na jahody', 'alergia na kiwi']], ['alergia arašidy a sója', ['bez arašidov', 'bez sóje']], ['som alergický na sezam, horčicu a zeler', ['alergia na sezam', 'alergia na horčicu', 'alergia na zeler']],
      ['mám alergiu na mlieko', ['bez mlieka']], ['mám intoleranciu na mlieko', ['bez laktózy']], ['vadí mi mlieko', ['bez laktózy']], ['nejem ryby', ['bez rýb']], ['nejem bravčové', ['bez bravčového']],
      ['orechy mi nerobia dobre, opúcham z nich', ['bez orechov']], ['nemám rád tvaroh a cibuľu, čo na raňajky?', ['vynechať: tvaroh', 'vynechať: cibuľu']], ['nesmiem jesť paradajky', ['vynechať: paradajky']]
    ] as Array<[string, string[]]>) {
      const r = respond(say, ctx());
      expect(diet(r), say).toEqual(list);
      expect(r.actions.filter(a => a.kind === 'save'), say).toEqual([]);
    }
    const c = ctx(['alergia na jahody', 'vynechať: tvaroh']);
    for (const rec of recipesFor(c)) expect(norm(rec.foods.join(', '))).not.toMatch(/jahod|tvaroh/);
    expect(respond('som vegetarián a na obed som mal šošovicovú polievku', ctx()).actions.filter(a => a.kind === 'save')).toHaveLength(1);
  });

  it('nezapamätá si, čo nie je pravda, bolo kedysi alebo sa netýka jedla', () => {
    for (const s of ['prestal som byť vegán', 'nie je pravda že som vegán', 'zabudni že som vegán', 'predtým som bola vegetariánka', 'som vegetarián len v piatok', 'od dnes nejem cukor', 'nejem veľa', 'nemôžem jesť večer', 'mám alergiu na peľ', 'mám alergiu na lieky', 'manželka je vegetariánka, ja jem všetko'])
      expect(diet(respond(s, ctx())), s).toBeUndefined();
    for (const s of ['prestal som byť vegán', 'nie je pravda že som vegán', 'zabudni že som vegán', 'už viac nie som vegánka', 'už jem všetko', 'zruš všetky obmedzenia']) expect(diet(respond(s, ctx(['vegánska strava']))), s).toEqual([]);
    expect(diet(respond('nemám alergiu na orechy', ctx(['bez orechov', 'bez rýb'])))).toEqual(['bez rýb']);
    // o denníku, nie o alergii
    expect(diet(respond('vymaž orechy', ctx(['bez orechov'])))).toBeUndefined();
  });

  it('„vymaž to“ hneď po zapamätaní zruší obmedzenie, nie posledné jedlo', () => {
    const first = respond('som vegán', { ...ctx(), canUndo: true, lastBatch: [{ type: 'food', data: { name: 'Rožok (45 g)', calories: 131 } }] });
    for (const s of ['vymaž to', 'zruš to', 'to nie je pravda, vymaž to']) {
      const r = respond(s, { ...ctx(diet(first)), canUndo: true, lastBatch: [{ type: 'food', data: { name: 'Rožok (45 g)', calories: 131 } }], memory: first.memory });
      expect(r.actions, s).toEqual([{ kind: 'diet', list: [] }]);
    }
  });

  it('nechá v profile, čo si tam človek napísal sám, a znesie aj obyčajný text', () => {
    expect(diet(respond('mám celiakiu', ctx(['alergia na sezam', 'málo soli'])))).toEqual(['alergia na sezam', 'málo soli', 'bez lepku']);
    expect(diet(respond('som vegán', ctx(['už nie: bez lepku'], ['celiakia'])))).toEqual(['už nie: bez lepku', 'vegánska strava']);
    const text = ctx(); text.profile.dietaryRestrictions = 'vegetarian, halal'; text.profile.medicalConditions = 'celiakia';
    expect(profileDiets(text)).toEqual(['bez lepku', 'vegetariánska strava', 'bez bravčového']);
    expect(() => respond('ahoj', text)).not.toThrow();
  });

  it('na „môžem si dať?“ odpovie podľa obmedzení', () => {
    for (const [d, food] of [['bez lepku', 'pizzu'], ['bez lepku', 'pivo'], ['bez lepku', 'rezeň'], ['bez laktózy', 'halušky'], ['bez mlieka', 'cheesecake'], ['bez vajec', 'majonézu'], ['bez rýb', 'sushi'], ['bez orechov', 'nutellu'], ['bez sóje', 'sushi'], ['vegetariánska strava', 'guláš'], ['vegánska strava', 'pizzu'], ['bez bravčového', 'šunku'], ['alergia na sezam', 'hummus'], ['alergia na jahody', 'jahody']])
      expect(respond(`môžem si dať ${food}?`, ctx([d])).text, `${d}: ${food}`).toMatch(/^(?:🚫|🤔)/);
    for (const [d, food] of [['bez lepku', 'ryžu'], ['bez laktózy', 'rezeň'], ['bez vajec', 'banán'], ['vegetariánska strava', 'pizzu'], ['bez orechov', 'opekané zemiaky'], ['bez rýb', 'pomarančový džús']]) expect(respond(`môžem si dať ${food}?`, ctx([d])).text, `${d}: ${food}`).not.toMatch(/^(?:🚫|🤔)/);
    expect(respond('zjedol som pizzu', ctx(['bez lepku'])).text).toContain('155');
    expect(respond('zjedol som bezlepkovú pizzu', ctx(['bez lepku'])).text).not.toContain('155');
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
