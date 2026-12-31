// Celý hrniec v odkaze. Všetko je za znakom #, a to prehliadač na server neposiela, takže nič neukladáme.
// Zápis: verzia · príznaky a jednotka · diely · deň · názov · suroviny (číslo riadku, gramy) · kontrolný bajt, v base64url.
import { INGREDIENTS } from './foods';
import { Pot, UNITS } from './core';

const VERSION = 1;
const MAX_TITLE = 60, MAX_ITEMS = 40;

export type Decoded = { pot: Pot; share: number | null } | { error: 'broken' | 'newer' };

const checksum = (bytes: number[]): number => bytes.reduce((h, b) => (h * 31 + b) & 0xff, 7);

/** Názov z odkazu píše niekto cudzí: bez riadiacich a neviditeľných znakov, najviac 60 znakov. */
export const cleanTitle = (s: string): string =>
  [...s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, MAX_TITLE).join('');

export function encodePot(pot: Pot): string {
  const out: number[] = [VERSION, UNITS.indexOf(pot.unit) | (pot.quiet ? 8 : 0) | (pot.partial ? 16 : 0)];
  const num = (n: number) => { n = Math.max(0, Math.round(n)); while (n > 127) { out.push(n & 127 | 128); n = Math.floor(n / 128); } out.push(n); };
  num(pot.parts * 2);
  num(pot.cooked);
  const title = new TextEncoder().encode(cleanTitle(pot.title));
  num(title.length); out.push(...title);
  const items = pot.items.filter(i => i.grams > 0).slice(0, MAX_ITEMS);
  num(items.length);
  for (const i of items) { num(i.id); num(i.grams); }
  out.push(checksum(out));
  return btoa(String.fromCharCode(...out)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Kód z odkazu, prípadne aj s tanierom: "AQ…" alebo "AQ….2.5". */
export function decodePot(hash: string): Decoded {
  const [code, ...rest] = hash.replace(/^#/, '').split('.');
  let bytes: number[];
  try {
    bytes = [...atob(code.replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0));
  } catch { return { error: 'broken' }; }
  if (bytes.length < 6) return { error: 'broken' };
  if (bytes[0] > VERSION && bytes[0] < 16) return { error: 'newer' };
  const check = bytes.pop();
  if (bytes[0] !== VERSION || checksum(bytes) !== check) return { error: 'broken' };

  let at = 1;
  const byte = () => { if (at >= bytes.length) throw new Error('koniec'); return bytes[at++]; };
  const num = () => { let n = 0, k = 1, b: number; do { b = byte(); n += (b & 127) * k; k *= 128; } while (b & 128 && k < 2 ** 35); return n; };
  try {
    const flags = byte(), unit = UNITS[flags & 7];
    const parts = num() / 2, cooked = num(), length = num();
    const title = cleanTitle(new TextDecoder().decode(new Uint8Array(bytes.slice(at, at += length))));
    const items = Array.from({ length: Math.min(MAX_ITEMS, num()) }, () => ({ id: num(), grams: num() }));
    if (!unit || !(parts > 0) || parts > 100000 || cooked > 40000 || !items.length) return { error: 'broken' };
    if (items.some(i => i.id >= INGREDIENTS.length)) return { error: 'newer' };
    if (items.some(i => i.grams > 100000)) return { error: 'broken' };
    const share = rest.length ? Number(rest.join('.')) : NaN;
    return {
      pot: { title, items, unit, parts, cooked, quiet: !!(flags & 8), partial: !!(flags & 16) },
      share: share > 0 && share <= parts ? share : null
    };
  } catch { return { error: 'broken' }; }
}
