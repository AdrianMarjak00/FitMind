/**
 * Postava podľa BMI: každé kilo má vlastnú figurínu. Vzniká zo šiestich nakreslených stupňov.
 *
 * Bez knižníc: používa ju appka (karta Postava) aj úvodná stránka.
 * Obrázky stoja na rovnakej výške a strede. Oba susedné stupne sa najprv pretvarujú na rovnaký tvar
 * (golier, lem trička a lem šortiek na rovnakú výšku, každý riadok na rovnakú šírku) a až potom sa zmiešajú,
 * takže sa nič nezdvojí a prechod nikde neskočí.
 * Je to ilustrácia, nie meranie.
 */
import { OUTLINES } from './outlines';

export type Sex = 'male' | 'female' | 'other';

/** BMI, pri ktorom platí ten-ktorý obrázok. */
export const STEPS = [17, 20.5, 24, 28, 33, 40];
const CELL_W = 344, CELL_H = 780, ROW = 6, ROWS = CELL_H / ROW;

/** Medzi ktorými dvoma stupňami BMI leží a ako ďaleko. Mimo rozsahu sa telo ešte trochu zúži či rozšíri. */
export function place(bmi: number): { i: number; t: number; stretch: number } {
  const last = STEPS.length - 1;
  const b = Math.min(STEPS[last], Math.max(STEPS[0], bmi));
  let i = 0;
  while (i < last - 1 && b > STEPS[i + 1]) i++;
  const over = Math.max(0, Math.min(10, bmi - STEPS[last])), under = Math.max(0, Math.min(3, STEPS[0] - bmi));
  return { i, t: (b - STEPS[i]) / (STEPS[i + 1] - STEPS[i]), stretch: 1 + over * .008 - under * .012 };
}

/** V akej výške má ktorý stupeň golier, lem trička a lem šortiek. */
const MARKS: Record<'male' | 'female', number[][]> = {
  male: [[120, 357, 518], [120, 359, 520], [119, 360, 523], [117, 363, 526], [115, 373, 537], [114, 375, 546]],
  female: [[125, 336, 493], [124, 337, 491], [124, 338, 488], [122, 343, 492], [120, 355, 497], [118, 367, 506]]
};
const marks = (sex: 'male' | 'female', step: number): number[] => [0, ...MARKS[sex][step], CELL_H];
/** Prenesie výšku `y` z jednej sady značiek do druhej. */
export function remap(y: number, from: number[], to: number[]): number {
  let k = 0;
  while (k < from.length - 2 && y > from[k + 1]) k++;
  return to[k] + (y - from[k]) / (from[k + 1] - from[k]) * (to[k + 1] - to[k]);
}

/** Vyhladená polšírka tela v riadku (side 0 = vľavo, 1 = vpravo); pri prstoch a šortkách by inak obrys skákal. */
const smooth = new Map<string, number[]>();
function edge(sex: 'male' | 'female', step: number, side: 0 | 1): number[] {
  const key = `${sex}${step}${side}`;
  let e = smooth.get(key);
  if (!e) {
    const raw = OUTLINES[sex][step], at = (r: number) => raw[Math.max(0, Math.min(ROWS - 1, r)) * 2 + side];
    e = Array.from({ length: ROWS }, (_, r) => {
      let sum = 0;
      for (let k = -4; k <= 4; k++) sum += at(r + k);
      return Math.max(8, sum / 9);
    });
    smooth.set(key, e);
  }
  return e;
}

const at = (e: number[], y: number): number => {
  const r = Math.max(0, Math.min(ROWS - 1, y / ROW - .5)), r0 = Math.floor(r), r1 = Math.min(ROWS - 1, r0 + 1);
  return e[r0] + (e[r1] - e[r0]) * (r - r0);
};

/** Polšírka tela pri danom BMI vo výške `y` (0 = temeno, 780 = chodidlá). */
export function halfWidth(bmi: number, sex: 'male' | 'female', side: 0 | 1, y: number): number {
  const { i, t, stretch } = place(bmi), a = marks(sex, i), b = marks(sex, i + 1), now = a.map((v, k) => v + (b[k] - v) * t);
  const from = at(edge(sex, i, side), remap(y, now, a)), to = at(edge(sex, i + 1, side), remap(y, now, b));
  return (from + (to - from) * t) * stretch;
}

/** Jemnosť pásov, po ktorých sa telo rozťahuje (body obrázka). */
const BAND = 2;

/** Pridá postavu do `ctx` v mierke obrázka. Oba stupne sa sčítajú cez "lighter", takže telo nepriesvitnie. */
function addFigure(ctx: CanvasRenderingContext2D, img: HTMLImageElement, sex: 'male' | 'female', bmi: number, weight: number, width: number): void {
  const { i, t } = place(bmi), a = marks(sex, i), b = marks(sex, i + 1), now = a.map((v, k) => v + (b[k] - v) * t);
  const blend = t * t * (3 - 2 * t);
  const size = ([0, 1] as const).map(side => Array.from({ length: CELL_H / BAND }, (_, k) => halfWidth(bmi, sex, side, k * BAND + BAND / 2)));
  for (const [step, own, part] of [[i, a, 1 - blend], [i + 1, b, blend]] as Array<[number, number[], number]>) {
    if (part * weight < .004) continue;
    ctx.globalAlpha = part * weight;
    for (const side of [0, 1] as const) {
      const e = edge(sex, step, side), sx = step * CELL_W + (side ? CELL_W / 2 : 0);
      for (let y = 0; y < CELL_H; y += BAND) {
        const top = remap(y, now, own), tall = Math.min(CELL_H, remap(y + BAND, now, own)) - top;
        const w = CELL_W / 2 * size[side][y / BAND] / at(e, top + tall / 2);
        ctx.drawImage(img, sx, top, CELL_W / 2, tall, side ? width / 2 : width / 2 - w, y, w, BAND);
      }
    }
  }
  ctx.globalAlpha = 1;
}

const images = new Map<string, Promise<HTMLImageElement>>();
function load(sex: 'male' | 'female', base: string): Promise<HTMLImageElement> {
  const src = `${base}${sex}.webp`;
  let p = images.get(src);
  if (!p) {
    const img = new Image();
    img.src = src;
    p = img.decode().then(() => img);
    p.catch(() => images.delete(src));
    images.set(src, p);
  }
  return p;
}

/** Živá postava v plátne. K novej váhe prejde plynule a potom stojí, takže nežerie batériu. */
export class BodyFigure {
  private ctx: CanvasRenderingContext2D;
  /** plátno v mierke obrázkov, v ktorom sa stupne miešajú */
  private mixer = document.createElement('canvas');
  private shown: number;
  private tall: number;
  private tallTo: number;
  private img: Partial<Record<'male' | 'female', HTMLImageElement>> = {};
  /** 0 = muž, 1 = žena; medzi nimi sa prelína */
  private mix: number;
  private frame = 0;
  private last = 0;
  private rise = 0;
  private visible = false;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private resize: ResizeObserver;
  private seen: IntersectionObserver;

  /** `tall` je výška postavy voči plátnu (1 = na celú výšku). */
  constructor(private canvas: HTMLCanvasElement, private target: number, private sex: Sex, tall = 1, private base = '/assets/body/') {
    this.ctx = canvas.getContext('2d')!;
    this.mixer.width = Math.ceil(CELL_W * 1.2 / 2) * 2;
    this.mixer.height = CELL_H;
    this.shown = target;
    this.tall = this.tallTo = tall;
    this.mix = this.mixTo();
    this.resize = new ResizeObserver(() => { this.fit(); this.paint(); });
    this.resize.observe(canvas);
    this.seen = new IntersectionObserver(all => {
      // pri rýchlom posúvaní príde viac správ naraz, platí posledná
      this.visible = all[all.length - 1].isIntersecting;
      if (this.visible) { this.fetch(); this.wake(); }
    }, { rootMargin: '200px' });
    this.seen.observe(canvas);
  }

  set(bmi: number, sex: Sex = this.sex, tall = this.tallTo): void {
    this.target = bmi;
    this.sex = sex;
    this.tallTo = tall;
    if (this.visible) { this.fetch(); this.wake(); }
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    this.seen.disconnect();
  }

  /** Kto pohlavie neuviedol, vidí strednú postavu. */
  private mixTo(): number { return this.sex === 'male' ? 0 : this.sex === 'female' ? 1 : .5; }

  private fetch(): void {
    for (const s of ['male', 'female'] as const) {
      if (this.img[s] || (s === 'male' ? this.mixTo() === 1 : this.mixTo() === 0)) continue;
      load(s, this.base).then(img => { this.img[s] = img; this.wake(); }, () => { /* bez siete ostane plátno prázdne, čísla fungujú ďalej */ });
    }
  }

  private fit(): void {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(this.canvas.clientWidth * dpr);
    this.canvas.height = Math.round(this.canvas.clientHeight * dpr);
  }

  private wake(): void {
    if (this.frame) return;
    this.last = 0;
    this.frame = requestAnimationFrame(t => this.tick(t));
  }

  private tick(t: number): void {
    this.frame = 0;
    const dt = this.last ? Math.min(.05, (t - this.last) / 1000) : .016;
    this.last = t;
    const ready = this.mixTo() === 1 ? !!this.img.female : this.mixTo() === 0 ? !!this.img.male : !!this.img.male && !!this.img.female;
    if (!ready) return;
    const near = (v: number, to: number, min: number) => this.calm || Math.abs(to - v) < min ? to : v + (to - v) * (1 - Math.exp(-dt * 9));
    this.shown = near(this.shown, this.target, .02);
    this.tall = near(this.tall, this.tallTo, .0006);
    this.mix = near(this.mix, this.mixTo(), .01);
    this.rise = this.calm ? 1 : Math.min(1, this.rise + dt / .9);
    this.paint();
    if (this.visible && (this.shown !== this.target || this.tall !== this.tallTo || this.mix !== this.mixTo() || this.rise < 1)) {
      this.frame = requestAnimationFrame(n => this.tick(n));
    }
  }

  private paint(): void {
    if (!this.canvas.width) this.fit();
    const { width: w, height: h } = this.canvas, ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    if (!this.rise) return;
    const k = Math.min(h / (CELL_H + 24), w / (CELL_W * 1.02)) * this.tall;
    const cx = w / 2, floor = h - 14 * k, top = floor - (CELL_H - 8) * k;
    const up = 1 - (1 - this.rise) ** 3;

    // podlaha: jemná svetlá elipsa, aby postava stála a nevisela
    const { male, female } = this.img;
    const wide = 150 * k * (1 + Math.max(0, this.shown - 24) * .012);
    ctx.save();
    ctx.translate(cx, floor - 8 * k);
    ctx.scale(1, .13);
    const disc = ctx.createRadialGradient(0, 0, 0, 0, 0, wide);
    disc.addColorStop(0, `rgba(238,242,238,${.15 * up})`);
    disc.addColorStop(1, 'rgba(238,242,238,0)');
    ctx.fillStyle = disc;
    ctx.fillRect(-wide, -wide, wide * 2, wide * 2);
    ctx.restore();

    const mix = this.mixer.getContext('2d')!, mw = this.mixer.width;
    mix.globalCompositeOperation = 'source-over';
    mix.clearRect(0, 0, mw, CELL_H);
    mix.globalCompositeOperation = 'lighter';
    // kým sa druhá sada nenačíta, ostáva prvá
    const part = male && female ? this.mix : female ? 1 : 0;
    if (male && part < 1) addFigure(mix, male, 'male', this.shown, 1 - part, mw);
    if (female && part > 0) addFigure(mix, female, 'female', this.shown, part, mw);

    ctx.save();
    if (up < 1) { ctx.beginPath(); ctx.rect(0, h * (1 - up), w, h); ctx.clip(); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.mixer, cx - mw / 2 * k, top, mw * k, CELL_H * k);
    ctx.restore();
  }
}
