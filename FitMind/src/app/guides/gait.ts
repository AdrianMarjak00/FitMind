import { BONE, Key, P, SidePose, add, dir } from '../moves/rig';

/**
 * Beh a chôdza figuríny. Oproti cvikom sa telo nezastavuje medzi pózami, preto sa celý krok počíta
 * z fázy 0–1 (0 = dopad bližšej nohy) a na kľúče sa rozseká nahusto.
 */
export interface Gait {
  /** dĺžka dvojkroku v cm a krokov za minútu */
  stride: number; cadence: number;
  /** aká časť cyklu je noha na zemi; nad 0,5 je to chôdza, pod 0,5 beh s letom */
  stance: number;
  /** ako ďaleko pred bokmi noha dopadne */
  reach: number;
  /** uhol chodidla pri dopade: 0 = naplocho, plus = na pätu */
  strike: number;
  hip: number; bounce: number; torso: number;
  /** ako vysoko ide členok pri švihu */
  lift: number;
  arm: { swing: number; bend: number };
}

/** Plynulá krivka cez body [fáza, hodnota]. */
function curve(points: P[], x: number): number {
  let i = 0;
  while (i < points.length - 2 && x > points[i + 1][0]) i++;
  const slope = (k: number): number => {
    const a = points[Math.max(0, k - 1)], b = points[Math.min(points.length - 1, k + 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const [x0, y0] = points[i], [x1, y1] = points[i + 1], d = x1 - x0, t = Math.min(1, Math.max(0, (x - x0) / d)), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * d * slope(i) + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * d * slope(i + 1);
}

/** Členok, keď chodidlo stojí na päte (uhol nad 0) alebo na špičke (pod 0). `x` je miesto, kde by stál naplocho. */
function planted(x: number, foot: number): P {
  const pivot: P = foot > 0 ? [x - 6, 0] : [x + BONE.toe, 0];
  return add(add(pivot, dir(foot), foot > 0 ? 6 : -BONE.toe), dir(foot - 90), -BONE.sole);
}

/** Noha vo fáze 0–1 voči bokom. */
function foot(g: Gait, u: number): { at: P; foot: number } {
  const flatBy = g.strike ? 0.16 * g.stance : 0, heelOff = g.stance * 0.55, toeOff = -52;
  const onGround = (v: number) => {
    const f = v < flatBy ? g.strike * (1 - v / flatBy) : v > heelOff ? toeOff * ((v - heelOff) / (g.stance - heelOff)) ** 1.6 : 0;
    return { at: planted(g.reach - v * g.stride, f), foot: f };
  };
  if (u <= g.stance) return onGround(u);
  const a = onGround(g.stance), z = onGround(0), s = g.stance, span = 1 - s, run = s < 0.5;
  const at = (k: number) => s + span * k;
  const xs: P[] = [[s, a.at[0]], [at(0.25), a.at[0] + (run ? -4 : 14)], [at(0.55), run ? 2 : 2], [at(0.82), g.reach + (run ? 7 : 4)], [1, z.at[0]]];
  const ys: P[] = [[s, a.at[1]], [at(0.25), g.lift * (run ? 0.92 : 1)], [at(0.55), g.lift * (run ? 0.95 : 0.72)], [at(0.82), z.at[1] + (run ? 15 : 7)], [1, z.at[1]]];
  const fs: P[] = [[s, a.foot], [at(0.25), run ? -74 : -44], [at(0.55), run ? -36 : -6], [at(0.82), g.strike * 0.9], [1, z.foot]];
  return { at: [curve(xs, u), curve(ys, u)], foot: curve(fs, u) };
}

const wrap = (u: number): number => ((u % 1) + 1) % 1;

/** Celé telo vo fáze kroku; boky putujú dopredu. */
export function stepPose(g: Gait, u: number): SidePose {
  const x = u * g.stride, run = g.stance < 0.5;
  // beh: telo je najnižšie uprostred opory. Chôdza: vtedy najvyššie.
  const y = g.hip + (run ? -1 : 1) * g.bounce * Math.cos(4 * Math.PI * (u - g.stance / 2));
  const leg = (v: number) => { const f = foot(g, wrap(v)); return { at: [x + f.at[0], f.at[1]] as P, foot: f.foot }; };
  // ruka ide vždy s opačnou nohou
  const arm = (v: number) => { const a = -97 - g.arm.swing * Math.cos(2 * Math.PI * v); return { u: a, l: a + g.arm.bend }; };
  return { hip: [x, y], torso: g.torso, head: (90 - g.torso) * -0.6, leg: leg(u), leg2: leg(u + 0.5), arm: arm(u), arm2: arm(u + 0.5) };
}

const PARTS = 40;
/** Jeden dvojkrok ako slučka. Kľúč so `step` 0 alebo 1 hovorí, ktorá noha práve dopadla. */
export function gaitKeys(g: Gait): Key[] {
  const move = 120 / g.cadence / PARTS;
  const keys = Array.from({ length: PARTS }, (_, i): Key => ({ pose: stepPose(g, i / PARTS), hold: 0, move, step: i < PARTS / 2 ? 0 : 1, next: i + 1 < PARTS / 2 ? 0 : 1 }));
  // posledná póza = prvá o dvojkrok ďalej, slučka preto neskočí
  const first = stepPose(g, 0), shift = (p: P): P => [p[0] + g.stride, p[1]];
  const end: SidePose = { ...first, hip: shift(first.hip!), leg: { ...first.leg, at: shift(first.leg!.at!) }, leg2: { ...first.leg2, at: shift(first.leg2!.at!) } };
  return [...keys, { pose: end, hold: 0.0001, move: 0, step: 1, next: 1 }];
}

/** Rýchlosť, pri ktorej sa na beh a chôdzu pozeráme, v cm za sekundu. Mení sa len počet krokov, rýchlosť pri behu nie. */
const RUN = 250;
/** Dĺžka jedného kroku v cm. */
export const runStep = (cadence: number): number => RUN * 60 / cadence;
export const walkStep = (cadence: number): number => 52 + (cadence - 80) * 0.45;

/** Ľahký beh: pri rovnakom tempe viac krokov znamená kratší krok a dopad bližšie k telu. */
export function running(cadence: number): Gait {
  const step = runStep(cadence), long = (step - 91) / 12;
  return { stride: step * 2, cadence, stance: 0.37, reach: 21 + long * 7, strike: Math.max(0, 5 + long * 7), hip: 87.5, bounce: 2.6 + long * 0.8, torso: 84, lift: 46, arm: { swing: 30, bend: 92 } };
}
/** Príliš dlhý krok: noha dopadá ďaleko pred telo, na pätu a s takmer vystretým kolenom. */
export const overstride = (): Gait => ({ stride: 230, cadence: 140, stance: 0.35, reach: 38, strike: 24, hip: 85.5, bounce: 3.8, torso: 91, lift: 44, arm: { swing: 36, bend: 84 } });
export function walking(cadence: number): Gait {
  const step = walkStep(cadence);
  return { stride: step * 2, cadence, stance: 0.61, reach: step * 0.46, strike: 16, hip: 90.5, bounce: 1.3, torso: 88, lift: 21, arm: { swing: 12 + (cadence - 80) * 0.2, bend: 14 + (cadence - 80) * 0.3 } };
}
