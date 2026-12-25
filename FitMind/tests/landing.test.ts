import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
// @ts-ignore – skript bez typov
import { bundle } from '../scripts/build-landing.mjs';

const lf = (s: string) => s.replace(/\r\n/g, '\n');

/** landing/ sa do webu len kopíruje. Keby sa zmenil tréner a skript nie, úvodná stránka by radila po starom. */
test('skripty úvodnej stránky sú zostavené z aktuálneho kódu (inak: npm run build:landing)', async () => {
  const { outputFiles } = await bundle(false);
  expect(outputFiles.length).toBe(4);
  for (const f of outputFiles) {
    expect(lf(readFileSync(f.path, 'utf8')) === lf(f.text), f.path).toBe(true);
  }
});

const page = readFileSync('landing/index.html', 'utf8');

test('čísla na úvodnej stránke sedia s dátami', async () => {
  const { FOODS } = await import('../src/app/ai/food-db');
  const { ACTIVITIES } = await import('../src/app/ai/exercise-db');
  const count = (f: string) => JSON.parse(readFileSync(f, 'utf8')).items.length as number;
  expect(page).toContain(`<dd class="t-stat">${count('public/data/foods.json').toLocaleString('sk-SK').replace(/\s/g, ' ')}</dd>`);
  expect(page).toContain(`<dd class="t-stat">${FOODS.length}</dd>`);
  expect(page).toContain(`<dd class="t-stat">${ACTIVITIES.length}</dd>`);
  const { RECIPE_COUNT } = await import('../src/app/ai/meal-planner');
  expect(page).toContain(`<dd class="t-stat">${RECIPE_COUNT}</dd>`);
  expect(count('public/data/codes.json')).toBeGreaterThan(21000);
});

test('štruktúrované dáta sú platný JSON a kontakt je skutočný', () => {
  const ld = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(page)![1];
  expect(JSON.parse(ld)['@graph'].length).toBe(3);
  expect(page).not.toContain('.example');
  expect(page).not.toContain('fonts.googleapis');
});
