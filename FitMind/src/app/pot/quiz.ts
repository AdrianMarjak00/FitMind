// Hádanka pre stolovníka: ktorá zo štyroch surovín v hrnci nie je. Počíta sa z odkazu, nič sa nikam neposiela.
import { Pot } from './core';
import { INGREDIENTS } from './foods';
import { plain } from './parse';

export interface Quiz { options: number[]; odd: number; }

/** Falošné suroviny. Len také, ktoré sa nedajú zameniť s inou surovinou v zozname. */
export const DECOYS = ['Salmon', 'Shrimp', 'Chickpeas', 'Rice (dry)', 'Bacon', 'Honey or syrup', 'Bananas', 'Avocado', 'Corn', 'Broccoli', 'Spinach', 'Olives', 'Chocolate', 'Poppy seeds', 'Duck', 'Pumpkin']
  .map(en => INGREDIENTS.findIndex(f => f.en === en));
const MIXED = INGREDIENTS.findIndex(f => f.en === 'Mixed vegetables');

/** Rovnaký hrniec dá každému pri stole rovnakú hádanku. */
export function quiz(pot: Pick<Pot, 'title' | 'items' | 'partial' | 'cooked'>): Quiz | null {
  // čo kuchár pridal a nedalo sa zrátať, by mohla byť práve „falošná“ surovina
  if (pot.partial) return null;
  let seed = pot.cooked + 7;
  for (const i of pot.items) seed = (seed * 31 + i.id * 7 + Math.round(i.grams)) % 2147483647;
  const next = (n: number) => (seed = (seed * 48271 + 11) % 2147483647) % n;
  const draw = (list: number[]) => list.splice(next(list.length), 1)[0];

  const inside = pot.items.filter(i => i.grams > 0 && !'wo'.includes(INGREDIENTS[i.id].group)).map(i => i.id);
  if (inside.length < 3) return null;
  const title = plain(pot.title), words = (id: number) => [INGREDIENTS[id].skAlias, INGREDIENTS[id].enAlias].join('|').split('|');
  const mixed = pot.items.some(i => i.id === MIXED);   // v zmesi zeleniny môže byť čokoľvek
  const out = DECOYS.filter(id => !(mixed && INGREDIENTS[id].group === 'v') && !pot.items.some(i => i.id === id) && !words(id).some(w => title.includes(plain(w).slice(0, 4))));
  if (!out.length) return null;
  const odd = draw(out), options = [draw(inside), draw(inside), draw(inside)];
  options.splice(next(4), 0, odd);
  return { options, odd };
}
