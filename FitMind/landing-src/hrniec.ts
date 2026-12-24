// Ukážka hrnca na úvodnej stránke: tlačidlami sa naberá, hrniec ubúda a tanier sa plní. Počíta rovnaký kód ako /hrniec/.
import { firstShare, plate, STEP, suggestParts } from '../src/app/pot/core';
import { PlateDrawing, PotDrawing } from '../src/app/pot/draw';
import { parsePot } from '../src/app/pot/parse';
import { TEXT } from '../src/app/pot/text';

const root = document.querySelector<HTMLElement>('[data-scoop]')!;
const t = TEXT.sk;
const { title, items } = parsePot(root.dataset['scoop']!, 'sk');
const { unit, parts } = suggestParts(title, items, 'sk');
const pot = { items, unit, parts };
const step = STEP[unit];
let n = firstShare(pot);

const pic = new PotDrawing(t.potAlt), dish = new PlateDrawing(t.plateAlt);
root.querySelector('[data-scoop-pic]')!.replaceChildren(pic.el, dish.el);
const [less, more] = root.querySelectorAll('button');
const out = (name: string, text: string) => { root.querySelector(`[data-scoop-${name}]`)!.textContent = text; };

function draw(): void {
  const p = plate(pot, n);
  pic.update(items, 1 - p.share, parts);
  dish.update(items, p.share);
  out('n', `${t.num(n)} ${t.unit(unit, n)}`);
  out('kcal', t.num(Math.round(p.kcal / 10) * 10));
  out('protein', t.num(Math.round(p.protein)));
  less.disabled = n <= step;
  more.disabled = n >= parts;
}
const move = (d: number) => { n = Math.min(parts, Math.max(step, n + d * step)); draw(); };
less.addEventListener('click', () => move(-1));
more.addEventListener('click', () => move(1));
draw();
