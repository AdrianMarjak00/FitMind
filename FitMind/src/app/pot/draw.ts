// Kresby: hrniec v reze a tanier zhora. Kreslia sa zo skutočného zloženia, pohyb rieši CSS (pot.css).
import { calm } from '../fx/burst';
import { groups, Pot } from './core';

const NS = 'http://www.w3.org/2000/svg';
export type Layer = 'm' | 'v' | 's' | 'd' | 'f' | 'w';
/** Zhora nadol: omáčka je hore, mäso na dne. */
const ORDER: Layer[] = ['w', 'f', 'd', 'v', 's', 'm'];
let serial = 0;

const patterns = (id: string) => `
  <pattern id="${id}m" width="46" height="34" patternUnits="userSpaceOnUse"><rect x="5" y="4" width="19" height="13" rx="4" transform="rotate(-9 14 10)"/><rect x="26" y="18" width="16" height="12" rx="4" transform="rotate(12 34 24)"/></pattern>
  <pattern id="${id}v" width="38" height="28" patternUnits="userSpaceOnUse"><circle cx="9" cy="8" r="5"/><circle cx="28" cy="19" r="6"/><circle cx="21" cy="4" r="2.5"/></pattern>
  <pattern id="${id}s" width="30" height="22" patternUnits="userSpaceOnUse"><rect x="3" y="5" width="11" height="4" rx="2" transform="rotate(-24 8 7)"/><rect x="16" y="13" width="11" height="4" rx="2" transform="rotate(16 21 15)"/></pattern>
  <pattern id="${id}f" width="26" height="20" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="3"/><circle cx="18" cy="13" r="2"/></pattern>`;

const wave = 'M36 7' + ' q12 -9 24 0 t24 0'.repeat(6) + ' V260 H36 Z';

export interface Drawing { el: SVGSVGElement; }

export class PotDrawing implements Drawing {
  readonly el: SVGSVGElement;
  private layers = new Map<Layer, SVGGElement>();
  private marks: SVGGElement;
  private bubbles: SVGCircleElement[];
  private left = -1;

  constructor(label: string) {
    const id = `pt${++serial}`;
    this.el = document.createElementNS(NS, 'svg');
    this.el.setAttribute('viewBox', '0 0 360 268');
    this.el.setAttribute('class', 'pt-pot');
    this.el.setAttribute('role', 'img');
    this.el.setAttribute('aria-label', label);
    this.el.innerHTML = `
      <defs><clipPath id="${id}c"><path d="M46 40h268v166a38 38 0 0 1-38 38H84a38 38 0 0 1-38-38z"/></clipPath>${patterns(id)}</defs>
      <path class="pt-pot__handle" d="M38 74H22a13 13 0 0 0-13 13v12a13 13 0 0 0 13 13h16M322 74h16a13 13 0 0 1 13 13v12a13 13 0 0 1-13 13h-16"/>
      <path class="pt-pot__body" d="M38 30h284v176a46 46 0 0 1-46 46H84a46 46 0 0 1-46-46z"/>
      <g clip-path="url(#${id}c)">${ORDER.map(k => `<g class="pt-layer pt-fill-${k}" data-k="${k}"><path d="${wave}"/>${'mvsf'.includes(k) ? `<rect class="pt-bits" x="40" y="16" width="280" height="250" fill="url(#${id}${k})"/>` : ''}</g>`).join('')}<g class="pt-bubbles">${[84, 128, 176, 226, 274].map((x, i) => `<circle cx="${x}" cy="262" r="${[7, 4, 8, 5, 6][i]}"/>`).join('')}</g></g>
      <g class="pt-marks"></g>
      <path class="pt-pot__rim" d="M28 30h304"/>`;
    for (const g of this.el.querySelectorAll<SVGGElement>('.pt-layer')) this.layers.set(g.dataset['k'] as Layer, g);
    this.marks = this.el.querySelector<SVGGElement>('.pt-marks')!;
    this.bubbles = [...this.el.querySelectorAll<SVGCircleElement>('.pt-bubbles circle')];
  }

  /** left = aká časť hrnca ostala po nabratí (1 = plný). parts = čiarky po dieloch, 0 ich skryje. */
  update(items: Pot['items'], left = 1, parts = 0): void {
    const g = groups(items);
    const all = ORDER.reduce((s, k) => s + g[k], 0);
    const full = all ? 182 * Math.min(1, Math.max(0.42, all / 2600)) : 0;
    let y = 244 - full * left;
    for (const k of ORDER) {
      const h = all ? full * left * g[k] / all : 0;
      const el = this.layers.get(k)!;
      el.style.transform = `translateY(${(h > 0.5 ? y - 7 : 250).toFixed(1)}px)`;
      y += h;
    }
    // po každom nabratí hrniec zabuble; pri prvom kreslení je v pokoji
    if (this.left >= 0 && this.left !== left && full * left > 24 && !calm()) this.bubbles.forEach((b, i) => b.animate?.(
      [{ transform: 'none', opacity: 0 }, { opacity: 0.5, offset: 0.25 }, { transform: `translateY(${-full * left - 12}px)`, opacity: 0 }],
      { duration: 620 + i % 3 * 160, delay: i * 70, easing: 'ease-in' }));
    this.left = left;
    const n = parts >= 2 && parts <= 24 ? Math.floor(parts) : 0;
    this.marks.innerHTML = Array.from({ length: n }, (_, i) => `<path d="M46 ${(244 - full * (i + 1) / parts).toFixed(1)}h${(i + 1) % 5 ? 9 : 16}"/>`).join('');
  }
}

export class PlateDrawing implements Drawing {
  readonly el: SVGSVGElement;
  private food: SVGGElement;
  private share = -1;
  private id = `pl${++serial}`;

  constructor(label: string) {
    this.el = document.createElementNS(NS, 'svg');
    this.el.setAttribute('viewBox', '0 0 240 240');
    this.el.setAttribute('class', 'pt-plate');
    this.el.setAttribute('role', 'img');
    this.el.setAttribute('aria-label', label);
    this.el.innerHTML = `<defs>${patterns(this.id)}</defs><circle class="pt-plate__rim" cx="120" cy="120" r="114"/><circle class="pt-plate__well" cx="120" cy="120" r="90"/><g class="pt-plate__food"></g>`;
    this.food = this.el.querySelector<SVGGElement>('.pt-plate__food')!;
  }

  update(items: Pot['items'], share: number): void {
    const g = groups(items), solid = (['m', 'v', 's', 'd', 'f'] as Layer[]).filter(k => g[k] > 0);
    const sum = solid.reduce((s, k) => s + g[k], 0), grams = (sum + g.w) * share;
    const radius = 88 * Math.sqrt(Math.min(1, grams / 520)), inner = g.w > sum * 0.15 ? radius * Math.sqrt(sum / (sum + g.w)) : radius;
    let a = -Math.PI / 2, out = g.w > sum * 0.15 ? `<circle class="pt-fill-w" cx="120" cy="120" r="${radius.toFixed(1)}"/>` : '';
    for (const k of solid) {
      const b = a + 2 * Math.PI * g[k] / sum;
      const p = (t: number) => `${(120 + inner * Math.cos(t)).toFixed(1)} ${(120 + inner * Math.sin(t)).toFixed(1)}`;
      const d = solid.length === 1 ? `M${120 - inner} 120a${inner} ${inner} 0 1 0 ${2 * inner} 0a${inner} ${inner} 0 1 0 ${-2 * inner} 0` : `M120 120L${p(a)}A${inner.toFixed(1)} ${inner.toFixed(1)} 0 ${b - a > Math.PI ? 1 : 0} 1 ${p(b)}Z`;
      out += `<g class="pt-slice pt-fill-${k}"><path d="${d}"/>${'mvsf'.includes(k) ? `<path class="pt-bits" d="${d}" fill="url(#${this.id}${k})"/>` : ''}</g>`;
      a = b;
    }
    this.food.innerHTML = out;
    // naberačka dopadne: jedlo sa na tanieri trochu rozpľasne
    if (this.share >= 0 && share > this.share && !calm()) this.food.animate?.(
      [{ transform: 'scale(.9)' }, { transform: 'scale(1.05)', offset: 0.45 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
    this.share = share;
  }
}
