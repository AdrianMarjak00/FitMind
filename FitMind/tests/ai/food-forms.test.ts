import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findFoods } from '../../src/app/ai/food-text';
import { norm } from '../../src/app/ai/text';

/** Slovenčina skloňuje: „s kuraťom“, „bez cukru“ aj „kuracích krídel“ musia nájsť to isté jedlo ako základný tvar. */
const LINES = readFileSync('tests/ai/fixtures/food-forms.txt', 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('#'));

/** Tvary v riadku: „kuracie krídla kuracích krídel“ sú dva dvojslovné tvary. */
function forms(line: string): string[] {
  const words = line.split(' '), same = (a: string, b: string) => norm(a).slice(0, 3) === norm(b).slice(0, 3);
  const next = words.findIndex((w, i) => i > 0 && same(w, words[0])), size = next < 0 ? words.length : next;
  return Array.from({ length: Math.ceil(words.length / size) }, (_, i) => words.slice(i * size, i * size + size).join(' '));
}
const food = (text: string) => findFoods(norm(text)).hits[0]?.item.name;

describe('skloňovanie jedál', () => {
  it('každý tvar nájde to isté jedlo', () => {
    const wrong = LINES.flatMap(line => {
      const all = forms(line), base = food(all[0]);
      return all.filter(f => !base || food(f) !== base).map(f => `${f}: ${food(f) || 'nenašiel'} namiesto ${base || '?'}`);
    });
    expect(wrong).toEqual([]);
  });

  it('jedlo nájde aj za spojkou „s“', () => {
    expect(findFoods(norm('ryza s kuratom')).hits.map(h => h.item.name)).toEqual(['Ryža (varená)', 'Kuracie prsia']);
  });
});
