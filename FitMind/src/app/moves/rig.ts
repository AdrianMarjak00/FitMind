/**
 * Pohyblivá figurína na ukážky cvikov. Póza je pár uhlov a bodov, kosti majú pevnú dĺžku,
 * takže telo sa pri pohybe nenaťahuje. Jednotka je centimeter, figurína má 180 cm, y rastie nahor, zem je 0.
 * Čistá matematika bez prehliadača, kreslí ju draw.ts.
 */
export type P = [number, number];

export const BONE = { shank: 43, thigh: 43, torso: 50, neck: 24, upper: 29, fore: 30, toe: 18, sole: 8 };

/** Končatina: buď cieľ (ruka, členok) a lakeť či koleno sa dopočíta, alebo smery oboch kostí v stupňoch. */
export interface Limb {
  at?: P;
  /** cieľ voči ramenu: [pozdĺž trupu k hlave, dopredu] */
  grip?: P;
  /** stehno / nadlaktie */
  u?: number;
  /** predkolenie / predlaktie */
  l?: number;
  /** skrátenie, keď končatina mieri aj k divákovi */
  k?: number;
  /** kĺb na opačnú stranu */
  flip?: boolean;
  /** smer chodidla, 0 = rovno na zemi */
  foot?: number;
}

/** Póza zboku. Koreň je panva (`hip`), alebo bližší členok (`ankle` + smery `shin` a `thigh` nahor). */
export interface SidePose {
  hip?: P; ankle?: P; shin?: number; thigh?: number;
  torso: number;
  /** vyhrbenie (+) a prehnutie (−) chrbta v cm */
  curve?: number;
  /** predklon hlavy voči trupu */
  head?: number;
  /** posun ramena */
  sh?: P;
  foot?: number;
  leg?: Limb; leg2?: Limb; arm: Limb; arm2?: Limb;
}

/** Ruka spredu: odtiahnutie od tela (0 = visí, 90 = vodorovne, 180 = hore) a skrátenie kostí. */
export interface FrontArm { u: number; l: number; uk?: number; lk?: number; }
/** Póza spredu alebo zhora. */
export interface FrontPose { c: P; axis: number; legs: number; spread?: number; /** sediaci: o koľko sú kolená širšie než boky; stehná mieria k divákovi */ sit?: number; arm: FrontArm; arm2?: FrontArm; }
export type Pose = SidePose | FrontPose;

export interface Leg { hip: P; knee: P; ankle: P; foot: number; }
export interface Arm { shoulder: P; elbow: P; hand: P; }
export interface Body {
  view: 'side' | 'front';
  hip: P; mid: P; shoulder: P; head: P;
  /** smer od panvy k ramenám a smer krku */
  torso: number; neck: number;
  leg: Leg; leg2: Leg; arm: Arm; arm2: Arm;
  /** o koľko cm ruka alebo noha nedočiahla na svoj cieľ; správna ukážka má 0 */
  miss: number;
}

const RAD = Math.PI / 180;
export const dir = (deg: number, len = 1): P => [Math.cos(deg * RAD) * len, Math.sin(deg * RAD) * len];
export const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];
export const dist = (a: P, b: P): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const angle = (a: P, b: P): number => Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
/** Druhú končatinu kúsok odsunie, nech ju vidno. */
const FAR: P = [4, 2];

/** Dve kosti z bodu a do cieľa; kĺb je na strane +90° (koleno), lakeť má side −1. */
function bend(a: P, goal: P, l1: number, l2: number, side: number): { joint: P; end: P; miss: number } {
  const want = dist(a, goal), min = Math.abs(l1 - l2) + 0.01, d = Math.min(l1 + l2 - 0.001, Math.max(min, want));
  const w = want < 0.001 ? 0 : angle(a, goal), along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  return { joint: add(add(a, dir(w, along)), dir(w + 90 * side, off)), end: add(a, dir(w, d)), miss: Math.abs(want - d) < 0.02 ? 0 : Math.abs(want - d) };
}

export const isFront = (p: Pose): p is FrontPose => 'c' in p;

export function solve(pose: Pose): Body { return isFront(pose) ? solveFront(pose) : solveSide(pose); }

function solveSide(p: SidePose): Body {
  let miss = 0;
  const hip = p.ankle ? add(add(p.ankle, dir(p.shin ?? 90, BONE.shank)), dir(p.thigh ?? 90, BONE.thigh)) : p.hip || [0, 94];
  const back = dir(p.torso + 90), base = add(hip, dir(p.torso, BONE.torso)), shoulder = add(base, p.sh || [0, 0]);
  const mid = add(add(hip, dir(p.torso, BONE.torso / 2)), back, p.curve || 0);
  const neck = p.torso - (p.head || 0), head = add(base, dir(neck, BONE.neck));

  const leg = (limb: Limb | undefined, far: boolean): Leg => {
    const from = far ? add(hip, FAR) : hip, foot = limb?.foot ?? p.foot ?? 0;
    if (!limb && p.ankle) {
      const ankle = far ? add(p.ankle, FAR) : p.ankle;
      return { hip: from, knee: add(ankle, dir(p.shin ?? 90, BONE.shank)), ankle, foot };
    }
    if (limb?.at) {
      const r = bend(from, far ? add(limb.at, FAR) : limb.at, BONE.thigh, BONE.shank, limb.flip ? -1 : 1);
      miss = Math.max(miss, r.miss);
      return { hip: from, knee: r.joint, ankle: r.end, foot };
    }
    const knee = add(from, dir(limb?.u ?? -90, BONE.thigh));
    return { hip: from, knee, ankle: add(knee, dir(limb?.l ?? limb?.u ?? -90, BONE.shank)), foot };
  };
  const arm = (limb: Limb, far: boolean): Arm => {
    const from = far ? add(shoulder, FAR) : shoulder, k = limb.k ?? 1;
    const goal = limb.at || (limb.grip && add(add(shoulder, dir(p.torso, limb.grip[0])), back, -limb.grip[1]));
    if (goal) {
      const r = bend(from, far ? add(goal, FAR) : goal, BONE.upper * k, BONE.fore * k, limb.flip ? 1 : -1);
      miss = Math.max(miss, r.miss);
      return { shoulder: from, elbow: r.joint, hand: r.end };
    }
    const elbow = add(from, dir(limb.u ?? -90, BONE.upper * k));
    return { shoulder: from, elbow, hand: add(elbow, dir(limb.l ?? limb.u ?? -90, BONE.fore * k)) };
  };
  const near = leg(p.leg, false), far = leg(p.leg2 || p.leg, true);
  const arm1 = arm(p.arm, false), arm2 = arm(p.arm2 || p.arm, true);
  return { view: 'side', hip, mid, shoulder, head, torso: p.torso, neck, leg: near, leg2: far, arm: arm1, arm2, miss };
}

function solveFront(p: FrontPose): Body {
  const hip = p.c, shoulder = add(hip, dir(p.axis, BONE.torso)), head = add(shoulder, dir(p.axis, BONE.neck));
  // side +1 = vpravo od osi tela (pri stoji vpravo na obrazovke)
  const arm = (a: FrontArm, side: number): Arm => {
    const from = add(shoulder, dir(p.axis - 90 * side, 17));
    const way = (deg: number) => dir(p.axis + 180 + deg * side);
    const elbow = add(from, way(a.u), BONE.upper * (a.uk ?? 1));
    return { shoulder: from, elbow, hand: add(elbow, way(a.l), BONE.fore * (a.lk ?? 1)) };
  };
  const leg = (side: number): Leg => {
    const from = add(hip, dir(p.axis - 90 * side, 8)), way = p.legs + (p.spread ?? 3) * side;
    if (p.sit !== undefined) {
      const knee = add(from, [side * p.sit, -5]);
      return { hip: from, knee, ankle: add(knee, [0, -BONE.shank + 4]), foot: 270 };
    }
    const knee = add(from, dir(way, BONE.thigh));
    return { hip: from, knee, ankle: add(knee, dir(way, BONE.shank)), foot: way };
  };
  return { view: 'front', hip, mid: add(hip, dir(p.axis, BONE.torso / 2)), shoulder, head, torso: p.axis, neck: p.axis,
    leg: leg(1), leg2: leg(-1), arm: arm(p.arm, 1), arm2: arm(p.arm2 || p.arm, -1), miss: 0 };
}

/** Špička a päta pri zemi. */
export function soleOf(leg: Leg): { toe: P; heel: P } {
  const f = dir(leg.foot), down = dir(leg.foot - 90);
  return { toe: add(add(leg.ankle, f, BONE.toe), down, BONE.sole), heel: add(add(leg.ankle, f, -6), down, BONE.sole) };
}

const REST: Array<[string, number]> = [['k', 1], ['curve', 0], ['head', 0], ['foot', 0]];
/** Medzi dvoma pózami: čísla sa prelínajú, ostatné ostáva. */
export function blend<T>(a: T, b: T, t: number): T {
  if (typeof a === 'number' && typeof b === 'number') return (a + (b - a) * t) as T;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => blend(v, b[i], t)) as T;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const out = { ...b, ...a } as Record<string, unknown>;
    for (const key of Object.keys(b)) if (key in (a as object)) out[key] = blend((a as any)[key], (b as any)[key], t);
    // plná dĺžka je 1, chýbajúce vyhrbenie či sklon 0; bez toho by póza na začiatku preskočila
    for (const [key, rest] of REST) if ((key in (a as object)) !== (key in (b as object))) out[key] = blend((a as any)[key] ?? rest, (b as any)[key] ?? rest, t);
    return out as T;
  }
  return a ?? b;
}

// === ČAS ===

export interface Key {
  pose: Pose;
  /** koľko sekúnd póza drží a koľko trvá pohyb k ďalšej */
  hold: number; move: number;
  /** pohyb k ďalšej póze je ten ťažký: výdych a svaly svietia */
  effort?: boolean;
  /** ktorý krok návodu sa práve deje: pri držaní a pri pohybe */
  step: number; next: number;
}
export interface Moment { pose: Pose; step: number; effort: number; breath: 'in' | 'out' | 'free'; }

export const lengthOf = (keys: Key[]): number => keys.reduce((sum, k) => sum + k.hold + k.move, 0);

export function momentAt(keys: Key[], time: number): Moment {
  const total = lengthOf(keys), still = !keys.some(k => k.effort);
  let t = ((time % total) + total) % total;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i], to = keys[(i + 1) % keys.length], before = keys[(i + keys.length - 1) % keys.length];
    if (t < k.hold) return { pose: k.pose, step: k.step, effort: still ? 1 : before.effort ? 0.8 : 0.45, breath: still ? 'free' : before.effort ? 'out' : 'in' };
    t -= k.hold;
    if (t < k.move) {
      const x = t / k.move, ease = x * x * (3 - 2 * x);
      return { pose: blend(k.pose, to.pose, ease), step: k.next, effort: still ? 1 : k.effort ? 1 : 0.55, breath: still ? 'free' : k.effort ? 'out' : 'in' };
    }
    t -= k.move;
  }
  return { pose: keys[0].pose, step: 0, effort: 0.5, breath: 'free' };
}

/** Okamih, keď je cvik najlepšie vidno: posledná póza kroku 2 (spodok drepu, vrch zhybu). */
export function peakOf(keys: Key[]): number {
  let t = 0, peak = 0;
  for (const k of keys) { if (k.step === 1 && (k.hold || !peak)) peak = t + Math.min(0.01, k.hold); t += k.hold + k.move; }
  return peak;
}

/** Kedy sa začína daný krok návodu. */
export function timeOfStep(keys: Key[], step: number): number {
  let t = 0;
  for (const k of keys) {
    if (k.step === step) return t;
    if (k.next === step) return t + k.hold;
    t += k.hold + k.move;
  }
  return 0;
}
