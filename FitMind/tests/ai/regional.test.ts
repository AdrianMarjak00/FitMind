import { FOODS } from '../../src/app/ai/food-db';
import { describe, expect, it } from 'vitest';
import { respond } from '../../src/app/ai/engine';

// Slovenské, české, poľské, maďarské a rakúske jedlá a produkty z obchodov,
// ktoré tréner musí poznať aj bez katalógu Open Food Facts (src/app/ai/food-regional.ts).
const ctx = () => ({
  now: new Date(2026, 11, 4, 13, 0, 0),
  profile: { firstName: 'T', age: 25, gender: 'male', height: 180, currentWeight: 82, fitnessGoal: 'maintain', activityLevel: 'moderate' },
  entries: { food: [], exercise: [], weight: [], mood: [], sleep: [], stress: [] }
}) as any;

const firstSave = (food: string) =>
  respond(`zjedol som ${food}`, ctx()).actions.find((a: any) => a.kind === 'save') as any;

describe('regional foods', () => {
  const cases: [string, string][] = [
    ['horalky', 'Horalky'],
    ['deli tyčinku', 'Deli tyčinka'],
    ['chlebíček', 'Chlebíček'],
    ['buchty', 'Buchty'],
    ['utopence', 'Utopenec'],
    ['pierogi ruskie', 'Pirohy'],
    ['schabowy', 'Vyprážaný rezeň'],
    ['wiener schnitzel', 'Vyprážaný rezeň'],
    ['oscypek', 'Oštiepok'],
    ['gulášovku', 'Gulášová polievka'],
    ['gulyásleves', 'Gulášová polievka'],
    ['halászlé', 'Halászlé'],
    ['apfelstrudel', 'Štrúdľa'],
    ['krémeš', 'Krémeš'],
    ['zemiakové knedle', 'Zemiakové knedle'],
    ['gołąbki', 'Holubky'],
    ['sernik', 'Sernik'],
    ['twaróg', 'Tvaroh'],
    ['brezel', 'Preclík'],
    ['rohlík', 'Rožok'],
    ['budiš', 'Voda'],
    ['kofolu', 'Kofola']
  ];

  for (const [food, name] of cases) {
    it(`finds "${food}"`, () => {
      const save = firstSave(food);
      expect(save, food).toBeTruthy();
      expect(save.data.name).toContain(name);
    });
  }
});

it('every food has its own name', () => {
  const names = FOODS.map(f => f.name);
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
});
