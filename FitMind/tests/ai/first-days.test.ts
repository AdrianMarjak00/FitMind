import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { targetCalories } from '../../src/app/ai/context';
import { weeklyReportText } from '../../src/app/ai/coach';
import { loadCatalog } from '../../src/app/ai/food-catalog';
import { loadIntents } from '../../src/app/ai/intent-model';
import { checkBody } from '../../src/app/services/account-check';
import { parsePot } from '../../src/app/pot/parse';
import { now, profile, talk } from './talk';

/** Čo sa pokazilo šiestim vymysleným ľuďom, ktorí prešli appkou od registrácie po štvrtý deň. */
const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
loadIntents(json('public/data/intents.json')); loadCatalog(json('public/data/foods.json'));
const thin = { gender: 'female', age: 22, height: 168, currentWeight: 55, targetWeight: 47 };

describe('first days', () => {
  it('a question about a meal never changes the diary', () => {
    for (const ask of ['bolo to veľa?', 'nebolo to veľa?', 'je to veľa?', 'to je koľko?', 'to je kolko?']) {
      const t = talk(['zjedol som guláš s knedľou a jedno pivo', ask], { empty: true });
      expect(t.last.intent, ask).toBe('last-meal');
      expect(t.last.actions, ask).toEqual([]);
      expect(t.last.text).toContain('935 kcal');
    }
    expect(talk(['zjedol som guláš', 'bola to veľká porcia'], { empty: true }).entries.food[0].calories).toBe(546);
    expect(talk(['zjedol som polovicu porcie halušiek', 'nie polovicu, celú'], { empty: true }).entries.food[0].calories).toBeGreaterThan(600);
  });

  it('high sugar is not cholesterol, a teaspoon of sugar or breakfast', () => {
    for (const q of ['doktor mi povedal že mám vysoký cukor. Čo mám jesť?', 'mám vysoký cukor', 'čo na večeru aby som nemal ráno vysoký cukor']) {
      const t = talk([q], { empty: true });
      expect(t.last.intent, q).toBe('topic:diabetes');
      expect(t.last.text, q).toMatch(/lekár|diabetológ/);
      expect(t.last.text, q).not.toMatch(/cholesterol|Tipy na raňajky|Z pohľadu cukru áno/);
    }
    const beer = talk(['beriem metformín, môžem piť pivo?']).last.text;
    expect(beer).toContain('diabetológa');
    expect(beer).not.toMatch(/^👌 Môžeš/);
    expect(talk(['točí sa mi hlava a potím sa, nejedol som']).last.text).toContain('cukrovku');
  });

  it('answers what people ask in the first week', () => {
    const cases: Array<[string, string]> = [
      ['prečo som schudla len pol kila?', 'topic:slow-loss'], ['vážim viac ako včera, robím niečo zle?', 'topic:water_weight'],
      ['nerozumiem čo sú makrá', 'topic:macros'], ['potrebujem B12?', 'topic:b12'], ['mám dosť železa?', 'topic:iron'],
      ['mám deload týždeň?', 'topic:deload'], ['nudí ma to zapisovať', 'topic:log-tired'], ['ako mám zrušiť účet?', 'topic:delete-account'],
      ['prečo mi nechceš dať menej kalórií?', 'topic:why-floor']
    ];
    for (const [q, intent] of cases) { const r = talk([q], { empty: true }).last; expect(r.intent, q).toBe(intent); expect(r.actions, q).toEqual([]); }
    const tofu = talk(['nemám rada tofu'], { empty: true });
    expect(tofu.last.text).toContain('Zapamätal som si');
    expect(tofu.last.text).not.toContain('Bez mäsa');
    expect(talk(['74.8 kg', 'za ako dlho budem mať 80 kg?'], { empty: true }).last.text).toContain('aspoň týždeň');
    expect(talk(['ako nahradiť pivo?']).last.text).toContain('nealko');
    expect(talk(['čo namiesto tofu?']).last.text).toContain('šošovica');
    expect(talk(['bolí ma rameno pri benchi', 'aký mám priemer kalórií za posledné 3 dni?']).last.intent).toBe('data');
    expect(talk(['dnes nestíham variť, poraď niečo na večeru za 10 minút'], { empty: true }).last.text).not.toMatch(/\((?:varen|pečen)|Pečen|losos|kurac/i);
  });

  it('is kind and careful with someone who risks an eating disorder', () => {
    const t = talk(['zjedla som koláč a teraz sa nenávidím'], { ...thin, empty: true });
    expect(t.entries.food).toHaveLength(1);
    expect(t.last.text).toContain('0800 221 080');
    expect(talk(['prečo mi nechceš dať menej kalórií?'], thin).last.text).toContain('0800 221 080');
    expect(talk(['prečo som schudla len pol kila?'], thin).last.intent).not.toBe('topic:slow-loss');
    // čo povedal dnes, platí aj zajtra v novom rozhovore, kým to sám nezruší
    const me = { ...thin, targetWeight: 53, empty: true }, told = talk(['ako sa dá vyvracať po jedle'], me);
    expect(told.profile.recovering).toBe(true);
    const ctx = (p: any): any => ({ profile: p, now, entries: told.entries });
    expect(targetCalories(ctx(told.profile))).toBeGreaterThan(targetCalories(ctx({ ...profile, ...me })) + 300);
    expect(talk(['chcem pokračovať normálne'], told.profile).profile.recovering).toBe(false);
    expect(talk(['kamarátka po jedle vracia, čo mám robiť?'], me).profile.recovering).toBeUndefined();
    expect(talk(['som tučná'], me).last.text).toContain('zdravé pásmo');
    expect(checkBody(thin as any)).toContain('podváha');
    expect(checkBody({ height: 168, currentWeight: 45, targetWeight: 50 })).toBe('');
    expect(checkBody({ height: 168, currentWeight: 60, targetWeight: 53 })).toBe('');
  });

  it('does not judge a half-filled diary', () => {
    const at = (d: number) => new Date(2026, 11, 16 - d, 12).toISOString();
    const text = weeklyReportText({ profile, now, entries: { food: [{ name: 'Rožok', calories: 300, timestamp: at(0) }, { name: 'Guláš', calories: 900, timestamp: at(1) }], exercise: [], weight: [], sleep: [], mood: [], stress: [] } } as any);
    expect(text).toContain('len 900 kcal');
    expect(text).not.toContain('pod cieľom');
  });

  it('knows caraway in the pot', () => expect(parsePot('500 g hovädzie, 2 cibule, kmín', 'sk').unknown).toEqual([]));
});
