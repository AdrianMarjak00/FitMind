import { describe, expect, it } from 'vitest';
import { Sound, notes, pitch, play } from '../src/app/fx/sound';
import { FOODS } from '../src/app/game/album';
import { FACTS } from '../src/app/game/facts';

const ALL: Sound[] = ['saved', 'found', 'task', 'level', 'right', 'miss', 'scoop', 'food', 'step'];

describe('zvuky', () => {
  it('sú krátke a súčet hlasitostí nikdy neprebudí', () => {
    for (const s of ALL) {
      const list = notes(s, 1);
      expect(Math.max(...list.map(n => n.at + n.len)), s).toBeLessThan(2);
      // súčet doznievajúcich tónov pri nástupe každého z nich, krát hlasitosť výstupu 0,5
      for (const n of list) expect(list.filter(m => m.at <= n.at && m.at + m.len > n.at).reduce((x, m) => x + m.vol * 1.16 * (0.0001 / m.vol) ** ((n.at - m.at) / m.len), 0) * 0.5, s).toBeLessThan(1);
    }
  });
  it('pentatonika stúpa a po piatich tónoch je o oktávu vyššie', () => {
    for (let n = -5; n < 12; n++) expect(pitch(n + 1)).toBeGreaterThan(pitch(n));
    expect(pitch(5) / pitch(0)).toBeCloseTo(2);
  });
  it('pred prvým ťuknutím je ticho a nič nespadne', () => expect(() => play('saved')).not.toThrow());
});

it('každé jedlo zo zbierky má jednu krátku zaujímavosť', () => {
  expect(Object.keys(FACTS).sort()).toEqual(FOODS.map(f => f.id).sort());
  for (const [id, text] of Object.entries(FACTS)) { expect(text.length, id).toBeLessThan(110); expect(text, id).toMatch(/\.$/); }
});
