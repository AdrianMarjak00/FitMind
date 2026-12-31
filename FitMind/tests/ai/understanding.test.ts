import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { CoachContext } from '../../src/app/ai/context';
import { respond } from '../../src/app/ai/engine';
import { loadCatalog } from '../../src/app/ai/food-catalog';
import { classify, intentsReady, loadIntents } from '../../src/app/ai/intent-model';

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const sentences: Array<[string, string]> = readdirSync('scripts/intents').filter(f => f.endsWith('.json')).sort()
  .flatMap(f => Object.entries(json(`scripts/intents/${f}`).intents as Record<string, string[]>).flatMap(([id, list]) => list.map(s => [id, s] as [string, string])));

const context = (extra: Partial<CoachContext> = {}): CoachContext => ({
  now: new Date(2026, 10, 17, 13, 0, 0),
  profile: { firstName: 'Test', age: 30, gender: 'male', height: 180, currentWeight: 82, targetWeight: 78, fitnessGoal: 'lose_weight', activityLevel: 'moderate' } as any,
  entries: { food: [], exercise: [], weight: [], mood: [], sleep: [], stress: [] },
  ...extra
});
const saved = (message: string) => respond(message, context()).actions.filter(a => a.kind === 'save').map((a: any) => a.data.name || a.data.type || a.type);

beforeAll(() => {
  loadCatalog(json('public/data/foods.json'));
  loadIntents(json('public/data/intents.json'));
});

describe('learned recogniser', () => {
  it('is loaded and sure about what it was taught', () => {
    expect(intentsReady()).toBe(true);
    const some = sentences.filter((_, i) => i % 17 === 0), right = some.filter(([id, s]) => classify(s)?.id === id).length;
    expect(right / some.length).toBeGreaterThan(0.9);
  });

  it('never crashes, never answers empty and never claims a save it did not make', () => {
    const bad: string[] = [];
    sentences.filter((_, i) => i % 5 === 0).forEach(([, s]) => {
      const r = respond(s, context());
      if (!r.text.trim()) bad.push(`prázdna: ${s}`);
      if (/(?:Zapísané|[Zz]apísal som|Mám to zapísané)[^.]*:/.test(r.text) && !r.actions.some(a => a.kind === 'save')) bad.push(`tvrdí zápis: ${s}`);
      if (/undefined|NaN|\[object/.test(r.text)) bad.push(`pokazený text: ${s}`);
    });
    expect(bad).toEqual([]);
  }, 20000);

  it('logs almost nothing when people only ask', () => {
    const asking = sentences.filter(([id]) => !/^(?:log_|undo|future|other_person)/.test(id)).filter((_, i) => i % 5 === 0);
    const wrong = asking.filter(([, s]) => saved(s).length);
    expect(wrong.length / asking.length).toBeLessThan(0.02);
  }, 20000);

  it('works without the model too', () => {
    expect(saved('zjedol som 2 vajcia')).toEqual(['Vajce (110 g)']);
  });
});

describe('coach details', () => {
  it('counts a finished dish once, without its ingredients', () => {
    expect(saved('poke bowl s lososom na večeru')).toHaveLength(1);
    expect(saved('pizza so šunkou na obed')).toHaveLength(1);
    expect(saved('na obed 2 taniere kuracieho rizota')).toEqual(['Rizoto (700 g)']);
    expect(saved('na obed burger s hranolkami')).toHaveLength(2);
    expect(saved('na obed cestoviny s lososom')).toHaveLength(2);
  });

  it('reads decimals before a drink as litres', () => {
    expect(saved('vypil som 0,3 koly')).toEqual(['Cola (300 ml)']);
    expect(saved('vypil som 0,5 piva')).toEqual(['Pivo (500 ml)']);
  });

  it('gives each person their own food', () => {
    expect(saved('dala som malému mrkvovú kašičku a sebe šunkovú bagetu')).toHaveLength(1);
    expect(saved('manžel mal pizzu, ja len šalát')).toHaveLength(1);
  });

  it('ignores time and equipment that are only mentioned', () => {
    expect(saved('som v hoteli, 20 min času, žiadne činky. aký tréning?')).toEqual([]);
    expect(saved('mám 10 minút a kúsok koberca')).toEqual([]);
  });

  it('does not crash on "nerátam" and does not delete when asked how to delete', () => {
    expect(() => respond('daj mi recept, kde nič nerátam', context())).not.toThrow();
    const r = respond('na čo mám kliknúť, aby som odstránil obed?', context({ lastBatch: [{ type: 'food', data: { name: 'Rezeň (150 g)', calories: 400, mealType: 'lunch' } }], canUndo: true } as any));
    expect(r.actions).toEqual([]);
  });

  it('answers new topics', () => {
    const intent = (s: string) => respond(s, context()).intent;
    expect(intent('môžem cvičiť v sede na stoličke?')).toBe('topic:chair');
    expect(intent('lekárka vraví, že mám menej soliť, čím dochutím polievku?')).toBe('topic:salt');
    expect(intent('prečo mám ráno o kilo viac ako večer?')).toBe('topic:water_weight');
    expect(intent('kedy mám jesť pred zápasom?')).toBe('topic:workout-fuel');
  });

  it('suggests a meal from what is at home instead of logging it', () => {
    for (const say of ['mám doma jogurt a jahody', 'doma mám zemiaky a vajcia', 'v chladničke mám len tvaroh a banán', 'mám doma ryžu, vajcia a papriku']) {
      const r = respond(say, context());
      expect(r.actions, say).toEqual([]);
      expect(r.intent, say).toBe('pantry');
    }
    expect(respond('mám doma ryžu, vajcia a papriku', context()).text).toContain('Opekaná ryža s vajcom');
    expect(saved('doma som zjedol pizzu')).toHaveLength(1);
  });

  it('does not log food that was packed but not eaten', () => {
    expect(saved('zobral som si do práce krabičku s kuraťom a bulgurom, ale nestihol som to zjesť')).toEqual([]);
    expect(saved('dala som si jogurt a zabudla som ho zjesť')).toEqual([]);
    expect(saved('mala som rezeň so šalátom, ale nezjedla som ho celý')).toHaveLength(2);
  });

  it('compares weight with an earlier day in a follow-up', () => {
    const day = (ago: number) => new Date(2026, 10, 17 - ago, 7, 0, 0).toISOString();
    const ctx = context({ entries: { food: [], exercise: [], weight: [{ weight: 85.4, timestamp: day(28) }, { weight: 83.8, timestamp: day(7) }], mood: [], sleep: [], stress: [] } as any });
    const first = respond('dnes vážim 83', ctx);
    expect(first.memory?.query?.metric).toBe('weight');
    expect(respond('a koľko som mal pred týždňom?', { ...ctx, memory: first.memory }).text).toContain('83,8');
    expect(respond('a pred 4 týždňami', { ...ctx, memory: first.memory }).text).toContain('85,4');
  });
});
