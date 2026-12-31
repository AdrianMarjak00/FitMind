import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { loadIntents } from '../../src/app/ai/intent-model';
import { talk } from './talk';

beforeAll(() => loadIntents(JSON.parse(readFileSync('public/data/intents.json', 'utf8'))));

it('samotné kalórie po zápise opravia jedlo, nie sú to kalórie na celý deň', () => {
  for (const say of ['350 kcal', 'asi 350 kcal', '350 kalórií']) {
    const t = talk(['zjedol som tortu', say], { empty: true });
    expect(t.last.text, say).not.toContain('príliš málo');
    expect(t.entries.food.map((f: any) => f.calories), say).toEqual([350]);
  }
  for (const say of ['chcem jesť 350 kcal denne', 'jem 600 kcal']) expect(talk([say], { empty: true }).last.text, say).toContain('príliš málo');
});
