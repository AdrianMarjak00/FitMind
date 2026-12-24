/**
 * Postava z vodorovných obrysov, ktorej tvar určuje BMI.
 *
 * Čistý TypeScript bez knižníc: používa ju appka (karta Postava) aj úvodná stránka.
 * Telo je zoznam rezov (elíps) od chodidiel po temeno; kreslia sa zdola nahor,
 * vyšší rez zakryje zadnú časť nižšieho, takže vzniká dojem objemu.
 * Miery vychádzajú z bežných proporcií dospelého pri BMI 22 a rastú podľa toho,
 * ako s BMI rastie obvod pása, bokov či stehien (pás najviac). Je to ilustrácia, nie meranie.
 */

export type Sex = 'male' | 'female' | 'other';

/** Rez tela v metroch: výška, stred, polomery, sklon nohy/ruky rieši posun stredu. */
interface Ring { y: number; x: number; z: number; rx: number; rz: number; part: 0 | 1 | 2; }
/** Kľúčový bod: [výška 0–1, polšírka, polhĺbka, stred x, stred z, prírastok šírky a hĺbky na 1 BMI] */
type Key = [number, number, number, number, number, number, number];

const TORSO: Record<'male' | 'female', Key[]> = {
  male: [
    [0.470, 0.085, 0.080, 0, 0.000, .0016, .0020],
    [0.500, 0.158, 0.102, 0, -.004, .0026, .0028],
    [0.530, 0.166, 0.110, 0, -.006, .0031, .0036],
    [0.570, 0.156, 0.103, 0, 0.000, .0040, .0056],
    [0.610, 0.142, 0.095, 0, 0.004, .0046, .0068],
    [0.650, 0.144, 0.096, 0, 0.004, .0042, .0060],
    [0.700, 0.158, 0.106, 0, 0.004, .0033, .0042],
    [0.752, 0.176, 0.113, 0, 0.004, .0028, .0034],
    [0.764, 0.236, 0.108, 0, 0.000, .0034, .0028],
    [0.786, 0.226, 0.092, 0, -.002, .0030, .0024],
    [0.804, 0.178, 0.076, 0, -.004, .0024, .0020],
    [0.822, 0.108, 0.066, 0, -.006, .0018, .0016],
    [0.834, 0.074, 0.062, 0, -.004, .0013, .0013],
    [0.848, 0.061, 0.059, 0, 0.000, .0011, .0012]
  ],
  female: [
    [0.470, 0.085, 0.080, 0, 0.000, .0018, .0020],
    [0.500, 0.172, 0.108, 0, -.006, .0034, .0030],
    [0.530, 0.176, 0.114, 0, -.010, .0037, .0036],
    [0.570, 0.156, 0.101, 0, -.002, .0042, .0050],
    [0.615, 0.126, 0.085, 0, 0.002, .0045, .0060],
    [0.650, 0.125, 0.086, 0, 0.004, .0040, .0054],
    [0.700, 0.140, 0.104, 0, 0.012, .0030, .0040],
    [0.735, 0.148, 0.114, 0, 0.018, .0027, .0036],
    [0.752, 0.152, 0.106, 0, 0.012, .0025, .0032],
    [0.764, 0.204, 0.096, 0, 0.004, .0032, .0026],
    [0.786, 0.194, 0.080, 0, -.002, .0027, .0021],
    [0.804, 0.152, 0.066, 0, -.004, .0021, .0018],
    [0.822, 0.090, 0.057, 0, -.006, .0015, .0014],
    [0.834, 0.063, 0.054, 0, -.004, .0011, .0011],
    [0.848, 0.052, 0.052, 0, 0.000, .0009, .0010]
  ]
};
const HEAD: Key[] = [
  [0.848, 0.057, 0.057, 0, 0.000, .0010, .0011],
  [0.868, 0.055, 0.060, 0, 0.006, .0012, .0012],
  [0.882, 0.054, 0.070, 0, 0.014, .0011, .0010],
  [0.902, 0.068, 0.088, 0, 0.012, .0008, .0006],
  [0.930, 0.077, 0.099, 0, 0.006, .0005, .0003],
  [0.958, 0.076, 0.097, 0, 0.000, .0002, .0001],
  [0.982, 0.057, 0.074, 0, -.002, 0, 0],
  [0.997, 0.020, 0.028, 0, -.002, 0, 0]
];
const LEG: Key[] = [
  [0.000, 0.040, 0.112, 0.112, 0.052, .0001, .0001],
  [0.014, 0.042, 0.104, 0.112, 0.044, .0001, .0001],
  [0.032, 0.036, 0.062, 0.111, 0.012, .0002, .0002],
  [0.052, 0.035, 0.042, 0.110, 0.000, .0003, .0003],
  [0.100, 0.041, 0.046, 0.109, -.006, .0006, .0006],
  [0.180, 0.056, 0.061, 0.106, -.012, .0009, .0009],
  [0.240, 0.052, 0.057, 0.102, -.006, .0009, .0009],
  [0.285, 0.055, 0.060, 0.098, 0.004, .0010, .0010],
  [0.350, 0.069, 0.076, 0.095, 0.004, .0016, .0016],
  [0.420, 0.081, 0.090, 0.092, 0.002, .0022, .0022],
  [0.475, 0.086, 0.099, 0.090, -.002, .0025, .0026]
];
const ARM: Key[] = [
  [0.395, 0.018, 0.028, 0.292, 0.030, .0001, .0001],
  [0.425, 0.028, 0.042, 0.288, 0.026, .0002, .0002],
  [0.455, 0.027, 0.034, 0.282, 0.018, .0002, .0003],
  [0.480, 0.026, 0.028, 0.278, 0.012, .0003, .0003],
  [0.540, 0.036, 0.038, 0.266, 0.004, .0006, .0006],
  [0.590, 0.041, 0.042, 0.254, -.002, .0008, .0008],
  [0.630, 0.040, 0.043, 0.244, -.004, .0009, .0009],
  [0.690, 0.047, 0.051, 0.230, -.004, .0014, .0014],
  [0.764, 0.050, 0.056, 0.198, -.002, .0013, .0013]
];

/** Plynulý prechod medzi kľúčovými bodmi (monotónny kubický Hermit, bez prekmitov). */
function sample(keys: Key[], y: number, col: number): number {
  let i = 0;
  while (i < keys.length - 2 && y > keys[i + 1][0]) i++;
  const slope = (k: number) => (keys[k + 1][col] - keys[k][col]) / (keys[k + 1][0] - keys[k][0]);
  const tangent = (k: number) => {
    if (k <= 0) return slope(0);
    if (k >= keys.length - 1) return slope(keys.length - 2);
    const a = slope(k - 1), b = slope(k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = keys[i + 1][0] - keys[i][0], t = Math.min(1, Math.max(0, (y - keys[i][0]) / h)), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * keys[i][col] + (t3 - 2 * t2 + t) * h * tangent(i)
    + (3 * t2 - 2 * t3) * keys[i + 1][col] + (t3 - t2) * h * tangent(i + 1);
}

export function bodyRings(bmi: number, sex: Sex = 'other', step = 0.0108): Ring[] {
  // pod 22 sa telo zužuje pomalšie (kosti ostávajú), nad 45 sa tvar už nemení
  const d = Math.max(-7, Math.min(23, bmi - 22));
  const grow = d < 0 ? d * 0.95 : d;
  const mix = (y: number, col: number) => sex === 'other'
    ? (sample(TORSO.male, y, col) + sample(TORSO.female, y, col)) / 2 : sample(TORSO[sex], y, col);
  const shoulder = sex === 'male' ? 0.97 : sex === 'female' ? 0.86 : 0.91;
  const thigh = sex === 'female' ? 1.06 : 1;
  const rings: Ring[] = [];
  const add = (y: number, get: (col: number) => number, part: Ring['part'], side = 0, scale = 1, shift = 0) => rings.push({
    y, part,
    rx: Math.max(.008, (get(1) + get(5) * grow) * scale), rz: Math.max(.008, (get(2) + get(6) * grow) * scale),
    x: side * (get(3) + shift), z: get(4) + (part === 0 && y > .52 && y < .72 ? Math.max(0, grow) * .0016 : 0)
  });

  for (let y = 0; y <= 1; y += step) {
    if (y <= 0.475) for (const s of [-1, 1]) add(y, c => sample(LEG, y, c), 1, s, thigh, Math.max(0, grow) * .0012);
    // ruky sa pri širšom trupe odsunú, aby doň nevrastali
    if (y >= 0.395 && y <= 0.758) {
      const room = Math.max(0, mix(Math.max(.5, y), 1) + mix(Math.max(.5, y), 5) * grow + sample(ARM, y, 1) + sample(ARM, y, 5) * grow + .008 - sample(ARM, y, 3) * shoulder);
      const push = y < .70 ? room : room * Math.max(0, (.764 - y) / .064);
      for (const s of [-1, 1]) add(y, c => c === 3 ? sample(ARM, y, 3) * shoulder : sample(ARM, y, c), 2, s, sex === 'female' ? .9 : 1, push);
    }
    if (y >= 0.470 && y < 0.848) add(y, c => mix(y, c), 0);
    if (y >= 0.848) add(y, c => sample(HEAD, y, c), 0, 0, 1);
  }
  return rings;
}

export interface FigureStyle { line: [number, number, number]; fill: string; }

/** Nakreslí postavu do plátna. `turn` je otočenie v radiánoch, `rise` 0–1 odhaľuje telo od chodidiel. */
export function drawBody(ctx: CanvasRenderingContext2D, w: number, h: number, bmi: number, sex: Sex, turn: number, style: FigureStyle, rise = 1): void {
  const pitch = 0.17, tilt = Math.sin(pitch);
  const scale = Math.min(h / 1.86, w / 0.98);
  const cx = w / 2, floor = h / 2 + scale * 0.885;
  const tall = 1.75;
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const [r, g, b] = style.line;
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = 'round';

  const rings = bodyRings(bmi, sex).map(q => ({ ...q, depth: q.z * cos - q.x * sin }));
  // zdola nahor; v rovnakej výške najprv to, čo je ďalej od nás
  rings.sort((p, q) => p.y - q.y || p.depth - q.depth);

  // tieň na zemi
  const spread = scale * (0.26 + Math.max(0, bmi - 22) * 0.004);
  const ground = ctx.createRadialGradient(cx, floor, 0, cx, floor, spread);
  ground.addColorStop(0, `rgba(${r},${g},${b},.16)`);
  ground.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.save();
  ctx.translate(0, floor * (1 - .28));
  ctx.scale(1, .28);
  ctx.fillStyle = ground;
  ctx.fillRect(0, floor - spread, w, spread * 2);
  ctx.restore();

  const N = 30;
  const width = Math.max(1, scale / 290);
  for (const q of rings) {
    if (q.y > rise) continue;
    const x0 = q.x * cos + q.z * sin;
    const pts: Array<[number, number, number, number]> = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      // mierne hranatejšia elipsa pôsobí ako telo, nie ako rúrka
      const c = Math.cos(a), s = Math.sin(a), e = 0.88;
      const px = q.rx * Math.sign(c) * Math.abs(c) ** e, pz = q.rz * Math.sign(s) * Math.abs(s) ** e;
      const X = px * cos + pz * sin, Z = pz * cos - px * sin;
      pts.push([cx + (x0 + X) * scale, floor - q.y * tall * scale + (q.depth + Z) * tilt * scale, X / Math.max(q.rx, q.rz), Z]);
    }
    ctx.beginPath();
    pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.fillStyle = style.fill;
    ctx.fill();
    // predná polovica: svetlo zľava, okraje slabnú
    const edge = Math.min(1, (rise - q.y) / .06 + .001);
    ctx.lineWidth = width;
    for (let i = 0; i < N; i++) {
      const p = pts[i], n = pts[i + 1];
      const front = (p[3] + n[3]) / 2;
      if (front < 0) continue;
      const light = 0.42 + 0.58 * Math.max(0, 1 - Math.abs(p[2] + .32) * .95);
      ctx.strokeStyle = `rgba(${r},${g},${b},${(light * (rise < 1 ? .55 + .45 * edge : 1)).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(n[0], n[1]);
      ctx.stroke();
    }
  }
}

/** Živá postava v plátne: otáča sa, k novému BMI prejde plynule, mimo obrazovky stojí. */
export class BodyFigure {
  private ctx: CanvasRenderingContext2D;
  private shown: number;
  private turn = -0.45;
  private frame = 0;
  private last = 0;
  private visible = false;
  private born = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private resize: ResizeObserver;
  private seen: IntersectionObserver;

  constructor(private canvas: HTMLCanvasElement, private target: number, private sex: Sex, private style: FigureStyle) {
    this.ctx = canvas.getContext('2d')!;
    this.shown = target;
    this.resize = new ResizeObserver(() => { this.fit(); this.paint(); });
    this.resize.observe(canvas);
    this.seen = new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (this.visible) this.start(); else cancelAnimationFrame(this.frame);
    });
    this.seen.observe(canvas);
  }

  set(bmi: number, sex: Sex = this.sex): void {
    this.target = bmi;
    this.sex = sex;
    if (this.calm) { this.shown = bmi; this.paint(); }
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    this.seen.disconnect();
  }

  private fit(): void {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(this.canvas.clientWidth * dpr);
    this.canvas.height = Math.round(this.canvas.clientHeight * dpr);
  }

  private start(): void {
    if (this.calm) return this.paint();
    cancelAnimationFrame(this.frame);
    this.last = 0;
    this.frame = requestAnimationFrame(t => this.tick(t));
  }

  private tick(t: number): void {
    const dt = this.last ? Math.min(.05, (t - this.last) / 1000) : 0;
    this.last = t;
    this.born ||= t;
    this.turn += dt * 0.55;
    this.shown += (this.target - this.shown) * (1 - Math.exp(-dt * 7));
    this.paint(Math.min(1, (t - this.born) / 1100));
    if (this.visible) this.frame = requestAnimationFrame(n => this.tick(n));
  }

  private paint(p = 1): void {
    if (!this.canvas.width) this.fit();
    // postava sa natáča do strán (nie dookola), aby bolo stále vidno tvar trupu
    const angle = this.calm ? -0.5 : Math.sin(this.turn) * 0.95;
    drawBody(this.ctx, this.canvas.width, this.canvas.height, this.shown, this.sex, angle, this.style, 1 - (1 - p) ** 3 + (p >= 1 ? .01 : 0));
  }
}
