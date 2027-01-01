import { describe, expect, it, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fromOpenFoodFacts, productCode, validGtin } from '../../src/app/ai/barcode';
import { loadCatalog } from '../../src/app/ai/food-catalog';
import { entryName, portionOf, searchFoods } from '../../src/app/ai/food-search';
import { STEPS, halfWidth, place } from '../../src/app/figure/body';

beforeAll(() => { loadCatalog(JSON.parse(readFileSync('public/data/foods.json', 'utf8'))); });

describe('čiarové a QR kódy', () => {
  it('overí kontrolnú číslicu', () => {
    expect(validGtin('3017624010701')).toBe(true);
    expect(validGtin('3017624010702')).toBe(false);
    expect(validGtin('96385074')).toBe(true);
    expect(validGtin('123')).toBe(false);
  });
  it('zjednotí UPC-A a medzery', () => {
    expect(productCode('3 017624 010701')).toBe('3017624010701');
    expect(productCode('036000291452')).toBe('0036000291452');
  });
  it('vytiahne číslo výrobku z QR kódu GS1 Digital Link', () => {
    expect(productCode('https://id.gs1.org/01/03017624010701/10/ABC123')).toBe('3017624010701');
    expect(productCode('https://znacka.example/01/3017624010701?17=270101')).toBe('3017624010701');
    expect(productCode('010301762401070117270101')).toBe('3017624010701');
  });
  it('bežný odkaz ani text nie je výrobok', () => {
    expect(productCode('https://fit-mind.sk/')).toBeNull();
    expect(productCode('')).toBeNull();
  });
});

describe('výrobok z Open Food Facts', () => {
  const nutriments = { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 };
  it('prevedie názov, značku a balenie', () => {
    const f = fromOpenFoodFacts('1', { product_name: 'Tyčinka', brands: 'Sedita,Iná', quantity: '50 g', nutriments })!;
    expect(f).toMatchObject({ name: 'Tyčinka, Sedita', kcal: 539, piece: 50, amount: 50, unit: 'g' });
  });
  it('kalórie dopočíta z kJ, bez nich výrobok odmietne', () => {
    expect(fromOpenFoodFacts('1', { product_name: 'X1', nutriments: { energy_100g: 418.4 } })!.kcal).toBe(100);
    expect(fromOpenFoodFacts('1', { product_name: 'X1', nutriments: {} })).toBeNull();
  });
  it('nápoj je v ml', () => {
    expect(fromOpenFoodFacts('1', { product_name: 'Kofola', quantity: '0,5 l', categories_tags: ['en:beverages'], nutriments })).toMatchObject({ unit: 'ml', amount: 500 });
  });
});

describe('hľadanie počas písania', () => {
  const names = (q: string) => searchFoods(q).map(f => f.name.toLowerCase());
  it.each([['horal', 'horalky'], ['rohlik', 'rožok'], ['kurac', 'kuracie prsia'], ['tvaroh', 'tvaroh'], ['pečeň losos', ''], ['nutel', 'nutella']])('%s', (q, expected) => {
    if (expected) expect(names(q).slice(0, 4).some(n => n.includes(expected))).toBe(true);
  });
  it('jedno písmeno nehľadá a nezmysel nič nenájde', () => {
    expect(names('a')).toEqual([]);
    expect(names('xqzwv')).toEqual([]);
  });
  it('stihne to medzi stlačeniami kláves', () => {
    const t = performance.now();
    for (const q of ['ho', 'hor', 'mlieko', 'jogurt bi', 'syr']) searchFoods(q);
    expect((performance.now() - t) / 5).toBeLessThan(60);
  });
  it('prepočíta porciu a pomenuje záznam ako tréner', () => {
    const f = { name: 'Horalky', unit: 'g' as const, kcal: 530, protein: 7, carbs: 56, fats: 30, amount: 50 };
    expect(portionOf(f, 50)).toEqual({ calories: 265, protein: 3.5, carbs: 28, fats: 15 });
    expect(entryName(f, 50)).toBe('Horalky (50 g)');
    expect(entryName({ ...f, unit: 'porcia' }, 1)).toBe('Horalky');
  });
});

describe('postava', () => {
  const widthAt = (bmi: number, sex: 'male' | 'female', at: number) => halfWidth(bmi, sex, 0, at * 780) + halfWidth(bmi, sex, 1, at * 780);
  it('pás aj boky rastú s BMI bez skokov', () => {
    for (const sex of ['male', 'female'] as const) for (const at of [.36, .44]) {
      let prev = widthAt(13, sex, at);
      for (let b = 13.5; b <= 50; b += .5) {
        const w = widthAt(b, sex, at);
        expect(w, `${sex} ${b}`).toBeGreaterThanOrEqual(prev);
        expect(w - prev, `${sex} ${b}`).toBeLessThan(8);
        prev = w;
      }
    }
  });
  it('každé BMI padne medzi dva susedné stupne', () => {
    for (let b = 10; b < 60; b += .7) {
      const { i, t } = place(b);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(STEPS.length - 1);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThanOrEqual(1);
    }
    expect(STEPS.map(b => place(b).i + place(b).t)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(place(24)).toMatchObject({ i: 1, t: 1 });
  });
});
