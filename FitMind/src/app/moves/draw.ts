import { Body, Key, Leg, P, add, dir, dist, lengthOf, momentAt, soleOf, solve } from './rig';

/** Svaly, ktoré vie figurína rozsvietiť. */
export type Muscle = 'quads' | 'adductors' | 'hams' | 'glutes' | 'calves' | 'chest' | 'lats' | 'upback' | 'lowback' | 'abs' | 'obliques' | 'shoulders' | 'biceps' | 'triceps';

/** Náradie okolo figuríny. */
export type Prop =
  | { t: 'box'; x: number; y: number; w: number; h: number; soft?: boolean }
  | { t: 'line'; a: P; b: P; w: number; soft?: boolean }
  /** činka alebo tyč pri pohľade od konca */
  | { t: 'bar'; on: 'hand' | 'neck' | 'hip'; r: number; /** aj druhá ruka, pri pohľade spredu */ both?: boolean }
  | { t: 'dumbbell'; /** uhol rukoväte; bez neho ide k divákovi */ tilt?: number; both?: boolean; /** len v bližšej ruke, alebo jedna v oboch */ one?: boolean }
  /** lanko alebo guma od bodu k ruke či členku */
  | { t: 'cable'; from: P; to: 'hand' | 'ankle'; band?: boolean; /** spredu aj zrkadlovo z druhej strany */ both?: boolean }
  /** valec trenažéra, ktorý sa opiera o členok */
  /** rameno stroja od čapu k rukoväti */
  | { t: 'lever'; from: P }
  | { t: 'roller'; /** pred holeňou */ front?: boolean }
  /** opierka nad kolenom alebo plošina pod kolenami */
  | { t: 'knee'; under?: boolean }
  /** opierky zvonka alebo zvnútra kolien pri pohľade spredu */
  | { t: 'knees'; side: 1 | -1 }
  /** plošina leg pressu pod chodidlom */
  | { t: 'sled' }
  /** krabica v rukách; ruky ju držia za boky */
  | { t: 'load'; w: number; h: number }
  | { t: 'dot'; at: P; r: number };

export interface Scene { keys: Key[]; props?: Prop[]; main: Muscle[]; also?: Muscle[]; /** zem sa posúva s chodcom */ walk?: number; /** rozostup značiek na zemi; cyklus musí byť jeho násobok, inak zem preskočí */ tick?: number; /** pohľad zhora nemá zem */ above?: boolean; }

const SKIN = '#d8a17c', SKIN_FAR = '#9c7359', SHIRT = '#e4ebe5', SHIRT_FAR = '#9fa8a1', SHORT = '#4a5a50', SHORT_FAR = '#333f38';
const SHOE = '#f4f7f4', SHOE_FAR = '#a9b2ab', HAIR = '#3a2a20', STEEL = '#aab3ac', GEAR = '#59655d', SOFT = '#39443d', LIT = '61,220,132', BAND = '#ffb84d', BAD = '255,96,96';
type Ctx = CanvasRenderingContext2D;

/** Zúžený valec medzi dvoma bodmi. */
function taper(c: Ctx, a: P, b: P, ra: number, rb: number, fill: string | CanvasGradient): void {
  const d = dist(a, b), w = Math.atan2(b[1] - a[1], b[0] - a[0]);
  c.fillStyle = fill;
  c.beginPath();
  if (d <= Math.abs(ra - rb) + 0.01) { const big = ra > rb; c.arc(...(big ? a : b), big ? ra : rb, 0, 7); c.fill(); return; }
  const k = Math.acos((ra - rb) / d);
  c.arc(a[0], a[1], ra, w + k, w - k + Math.PI * 2);
  c.arc(b[0], b[1], rb, w - k, w + k);
  c.closePath();
  c.fill();
}
function stroke(c: Ctx, a: P, b: P, w: number, color: string): void {
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
}
const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Svietiaci sval pozdĺž kosti, posunutý k prednej (+) alebo zadnej (−) strane. */
function glow(c: Ctx, a: P, b: P, from: number, to: number, side: number, r: number, power: number, rgb = LIT): void {
  const p = mix(a, b, from), q = mix(a, b, to), w = Math.atan2(b[1] - a[1], b[0] - a[0]), off: P = [-Math.sin(w) * side, Math.cos(w) * side];
  const m = add(mix(p, q, 0.5), off), half = dist(p, q) / 2 + r * 0.6;
  c.save();
  c.translate(...m); c.rotate(w); c.scale(half, r);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${rgb},${0.95 * power})`); g.addColorStop(0.65, `rgba(${rgb},${0.7 * power})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill();
  c.restore();
}

function shoe(c: Ctx, leg: Leg, fill: string): void {
  const { toe, heel } = soleOf(leg), up = dir(leg.foot + 90);
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(...heel); c.lineTo(...toe);
  c.quadraticCurveTo(...add(add(toe, dir(leg.foot, 4)), up, 3), ...add(add(toe, dir(leg.foot, -2)), up, 5.5));
  c.lineTo(...add(add(leg.ankle, dir(leg.foot), 4), up, 2));
  c.lineTo(...add(add(leg.ankle, dir(leg.foot), -5), up, 2));
  c.quadraticCurveTo(...add(add(heel, dir(leg.foot, -2.5)), up, 4), ...heel);
  c.fill();
  c.lineWidth = 1.6; c.lineCap = 'round'; c.strokeStyle = 'rgba(0,0,0,.35)';
  c.beginPath(); c.moveTo(...heel); c.lineTo(...toe); c.stroke();
}

function plate(c: Ctx, at: P, r: number): void {
  c.fillStyle = 'rgba(120,134,125,.28)'; c.strokeStyle = STEEL; c.lineWidth = 2;
  c.beginPath(); c.arc(...at, r, 0, 7); c.fill(); if (r > 5) c.stroke();
  c.fillStyle = STEEL; c.beginPath(); c.arc(...at, 2.6, 0, 7); c.fill();
}
function dumbbell(c: Ctx, at: P, tilt?: number): void {
  if (tilt === undefined) { c.fillStyle = '#7c8a81'; c.beginPath(); c.arc(...at, 7, 0, 7); c.fill(); c.strokeStyle = '#c3ccc5'; c.lineWidth = 1.4; c.stroke(); c.fillStyle = '#c3ccc5'; c.beginPath(); c.arc(...at, 2, 0, 7); c.fill(); return; }
  const d = dir(tilt);
  stroke(c, add(at, d, -9), add(at, d, 9), 2.6, STEEL);
  for (const s of [-1, 1]) { const m = add(at, d, 9 * s); stroke(c, add(m, dir(tilt + 90), -4.5), add(m, dir(tilt + 90), 4.5), 6, '#7c8a81'); }
}

function head(c: Ctx, b: Body): void {
  const w = b.neck * Math.PI / 180;
  c.save();
  c.translate(...b.head); c.rotate(w - Math.PI / 2);   // y = k temenu, x = dopredu
  c.fillStyle = SKIN;
  c.beginPath(); c.ellipse(0, 0, 9.3, 11.5, 0, 0, 7); c.fill();
  if (b.view === 'side') {
    c.beginPath(); c.moveTo(8.4, 3); c.lineTo(11.6, -1.6); c.lineTo(8.2, -3); c.fill();
    c.fillStyle = HAIR;
    c.beginPath(); c.moveTo(7.6, 6.4); c.quadraticCurveTo(2, 6, 0.5, 2); c.quadraticCurveTo(-3, 1, -3.4, -4.5); c.lineTo(-8.6, -4);
    c.quadraticCurveTo(-12.6, 6, -5.5, 11.4); c.quadraticCurveTo(4, 15, 9, 8); c.closePath(); c.fill();
    c.fillStyle = '#22302a'; c.beginPath(); c.arc(5.9, 1.2, 1.1, 0, 7); c.fill();
  } else {
    c.fillStyle = HAIR;
    c.beginPath(); c.moveTo(-9.4, 1); c.quadraticCurveTo(-11, 14, 0, 13.4); c.quadraticCurveTo(11, 14, 9.4, 1); c.quadraticCurveTo(7, 7, 0, 6.4); c.quadraticCurveTo(-7, 7, -9.4, 1); c.fill();
    c.fillStyle = '#22302a'; for (const x of [-3.6, 3.6]) { c.beginPath(); c.arc(x, 0.4, 1.1, 0, 7); c.fill(); }
  }
  c.restore();
}

/** Koľko svetla má sval: hlavný naplno, pomocný menej. */
type Power = (m: Muscle) => number;

function legOf(c: Ctx, l: Leg, far: boolean, lit: Power, front = false): void {
  taper(c, l.knee, l.ankle, 6.2, 3.8, far ? SKIN_FAR : SKIN);
  taper(c, l.hip, l.knee, 9.6, 6.4, far ? SKIN_FAR : SKIN);
  taper(c, l.hip, mix(l.hip, l.knee, 0.55), 10.2, 8.9, far ? SHORT_FAR : SHORT);
  if (front) taper(c, l.ankle, add(l.ankle, dir(l.foot), 3.5), 4.4, 5.6, SHOE); else shoe(c, l, far ? SHOE_FAR : SHOE);
  const dim = far ? 0.45 : 1;
  if (lit('quads')) glow(c, l.hip, l.knee, 0.2, 0.9, 4, 5.4, lit('quads') * dim);
  if (front && lit('adductors')) glow(c, l.hip, l.knee, 0.1, 0.9, l.hip[0] > l.knee[0] ? 3 : -3, 6, lit('adductors'));
  if (front && lit('glutes')) glow(c, l.hip, l.knee, -0.1, 0.5, l.hip[0] > l.knee[0] ? -6 : 6, 7, lit('glutes'));
  if (lit('hams')) glow(c, l.hip, l.knee, 0.25, 0.9, -4, 4.8, lit('hams') * dim);
  if (lit('calves')) glow(c, l.knee, l.ankle, 0.08, 0.55, -2.4, 4.2, lit('calves') * dim);
}

function armOf(c: Ctx, a: Body['arm'], far: boolean, lit: Power): void {
  taper(c, a.elbow, a.hand, 4.4, 2.9, far ? SKIN_FAR : SKIN);
  taper(c, a.shoulder, a.elbow, 5.8, 4.5, far ? SKIN_FAR : SKIN);
  taper(c, a.shoulder, mix(a.shoulder, a.elbow, 0.45), 6.8, 6, far ? SHIRT_FAR : SHIRT);
  c.fillStyle = far ? SKIN_FAR : SKIN; c.beginPath(); c.arc(...a.hand, 4, 0, 7); c.fill();
  const dim = far ? 0.45 : 1;
  if (lit('biceps')) glow(c, a.shoulder, a.elbow, 0.3, 0.9, 2, 3.8, lit('biceps') * dim);
  if (lit('triceps')) glow(c, a.shoulder, a.elbow, 0.25, 0.9, -2.2, 3.8, lit('triceps') * dim);
  if (lit('shoulders')) glow(c, a.shoulder, a.elbow, -0.08, 0.32, 0, 6, lit('shoulders') * dim);
}

function torsoSide(c: Ctx, b: Body, lit: Power, bad: boolean): void {
  const chest = add(mix(b.mid, b.shoulder, 0.55), dir(b.torso - 90), 1.5);
  taper(c, b.shoulder, b.head, 5.4, 5, SKIN);
  taper(c, b.hip, b.mid, 10.6, 9.4, SHIRT);
  taper(c, b.mid, chest, 9.4, 11.6, SHIRT);
  taper(c, chest, b.shoulder, 11.6, 7.4, SHIRT);
  taper(c, b.hip, add(b.hip, dir(b.torso, 5)), 10.8, 10.4, SHORT);
  const m = b.mid, h = b.hip, s = b.shoulder;
  // vľavo od smeru panva → ramená je chrbát
  if (lit('abs')) { glow(c, h, m, 0.25, 1, -5, 4.6, lit('abs')); glow(c, m, s, 0, 0.3, -5.5, 4.4, lit('abs')); }
  if (lit('obliques')) glow(c, h, m, 0.3, 1.3, 0, 5, lit('obliques'));
  if (lit('chest')) glow(c, m, s, 0.35, 0.95, -6, 5.4, lit('chest'));
  if (lit('lats')) glow(c, m, s, -0.25, 0.7, 4.5, 5.6, lit('lats'));
  if (lit('upback')) glow(c, m, s, 0.5, 1, 5.5, 4.6, lit('upback'));
  if (lit('lowback')) glow(c, h, m, 0.3, 1.1, 6, 4.2, lit('lowback'));
  if (bad) { glow(c, h, m, 0.45, 1, 5, 6, 0.9, BAD); glow(c, m, s, 0, 0.45, 5, 6, 0.9, BAD); }
}
function glutes(c: Ctx, b: Body, lit: Power): void {
  if (!lit('glutes')) return;
  // sedací sval je medzi chrbtom a zadnou stranou stehna
  const thigh = Math.atan2(b.leg.knee[1] - b.hip[1], b.leg.knee[0] - b.hip[0]), back = (b.torso + 90) * Math.PI / 180, under = thigh - Math.PI / 2;
  const w: P = [Math.cos(back) + Math.cos(under), Math.sin(back) + Math.sin(under)], n = Math.hypot(...w) || 1, at = add(b.hip, [w[0] / n, w[1] / n], 5);
  glow(c, add(at, dir(b.torso, -4)), add(at, dir(b.torso, 4)), 0, 1, 0, 7.4, lit('glutes'));
}

function torsoFront(c: Ctx, b: Body, lit: Power): void {
  const up = dir(b.torso), out = dir(b.torso - 90), at = (x: number, y: number): P => add(add(b.hip, out, x), up, y);
  taper(c, b.shoulder, b.head, 5.6, 5, SKIN);
  c.fillStyle = SHIRT;
  c.beginPath(); c.moveTo(...at(-13, -2)); c.quadraticCurveTo(...at(-10.5, 18), ...at(-16, 36)); c.quadraticCurveTo(...at(-20, 46), ...at(-17, 53)); c.quadraticCurveTo(...at(-8, 57), ...at(0, 56));
  c.quadraticCurveTo(...at(8, 57), ...at(17, 53)); c.quadraticCurveTo(...at(20, 46), ...at(16, 36)); c.quadraticCurveTo(...at(10.5, 18), ...at(13, -2)); c.closePath(); c.fill();
  c.fillStyle = SHORT;
  c.beginPath(); c.moveTo(...at(-13, 7)); c.lineTo(...at(13, 7)); c.lineTo(...at(17, -7)); c.lineTo(...at(-17, -7)); c.closePath(); c.fill();
  for (const s of [-1, 1]) {
    if (lit('chest')) glow(c, at(3 * s, 41), at(13 * s, 43), 0, 1, 0, 6, lit('chest'));
    if (lit('obliques')) glow(c, at(9.5 * s, 10), at(11 * s, 31), 0, 1, 0, 4, lit('obliques'));
  }
  if (lit('abs')) glow(c, at(0, 10), at(0, 32), 0, 1, 0, 5, lit('abs'));
}

/** Výrez, do ktorého sa zmestí celý pohyb aj náradie. */
export function boundsOf(scene: Scene): [number, number, number, number] {
  let x0 = 1e9, y0 = scene.above ? 1e9 : -4, x1 = -1e9, y1 = -1e9;
  const see = (p: P, r: number) => { x0 = Math.min(x0, p[0] - r); x1 = Math.max(x1, p[0] + r); y0 = Math.min(y0, p[1] - r); y1 = Math.max(y1, p[1] + r); };
  const total = lengthOf(scene.keys);
  for (let i = 0; i < 24; i++) {
    const b = solve(momentAt(scene.keys, total * i / 24).pose), dx: P = scene.walk ? [-b.hip[0], 0] : [0, 0];
    see(add(b.head, dx), 14);
    for (const l of [b.leg, b.leg2]) { see(add(l.knee, dx), 9); see(add(l.ankle, dx), 9); see(add(soleOf(l).toe, dx), 2); }
    for (const a of [b.arm, b.arm2]) { see(add(a.elbow, dx), 6); see(add(a.hand, dx), 8); }
    for (const p of scene.props || []) {
      if (p.t === 'bar') see(barAt(p, b), p.r);
      if (p.t === 'load') { const o = add(loadAt(p, b), dx); see(o, 1); see(add(o, [p.w, p.h]), 1); }
    }
  }
  for (const p of scene.props || []) {
    if (p.t === 'box') { see([p.x, p.y], 2); see([p.x + p.w, p.y + p.h], 2); }
    if (p.t === 'line') { see(p.a, p.w / 2); see(p.b, p.w / 2); }
    if (p.t === 'cable' || p.t === 'lever') see(p.from, 5);
    if (p.t === 'dot') see(p.at, p.r + 1);
  }
  return [x0, y0, x1, y1];
}
/** Ľavý dolný roh krabice v rukách. */
function loadAt(p: Extract<Prop, { t: 'load' }>, b: Body): P { return add(b.arm.hand, [-p.w / 2, -p.h * 0.7]); }
function barAt(p: Extract<Prop, { t: 'bar' }>, b: Body): P {
  if (p.on === 'hand') return b.arm.hand;
  if (p.on === 'hip') return add(b.hip, dir(b.torso - 90), 14);
  return add(add(b.shoulder, dir(b.torso), -2), dir(b.torso + 90), 9);
}

export interface View { w: number; h: number; bounds?: [number, number, number, number]; /** ukazuje sa chyba */ bad?: boolean; /** miniatúra bez popisov a zeme navyše */ plain?: boolean; }

/** Nakreslí jeden okamih ukážky do plátna w × h. */
export function drawScene(c: Ctx, scene: Scene, time: number, v: View): void {
  const m = momentAt(scene.keys, time), b = solve(m.pose), [x0, y0, x1, y1] = v.bounds || boundsOf(scene);
  const pad = Math.min(v.w, v.h) * 0.06, s = Math.min((v.w - 2 * pad) / (x1 - x0), (v.h - 2 * pad) / (y1 - y0), v.h / 150);
  const ground = scene.above ? 0 : (v.h - (y1 - y0) * s) / 2, left = (v.w - (x1 - x0) * s) / 2;
  const follow = scene.walk ? b.hip[0] : 0;
  const main = scene.main, also = scene.also || [], pulse = 0.35 + 0.65 * m.effort;
  const lit: Power = x => main.includes(x) ? pulse : also.includes(x) ? 0.34 * pulse : 0;

  c.clearRect(0, 0, v.w, v.h);
  c.save();
  const baseY = scene.above ? (v.h + (y1 - y0) * s) / 2 : v.h - Math.max(pad, ground);
  c.translate(left - (x0 + (scene.walk ? follow : 0)) * s, baseY + y0 * s);
  c.scale(s, -s);

  if (!scene.above) {
    const from = follow + x0 - v.w / s, to = follow + x1 + v.w / s;
    c.fillStyle = 'rgba(238,242,238,.045)'; c.fillRect(from, -v.h / s, to - from, v.h / s);
    stroke(c, [from, -0.8], [to, -0.8], 1.6, 'rgba(238,242,238,.22)');
    const tick = scene.tick || 46;
    if (scene.walk) for (let x = Math.floor(from / tick) * tick; x < to; x += tick) stroke(c, [x, -7], [x + 14, -7], 1.6, 'rgba(238,242,238,.16)');
    // tieň pod telom
    const xs = [b.hip[0], b.shoulder[0], b.leg.ankle[0], b.leg2.ankle[0]], a = Math.min(...xs) - 12, z = Math.max(...xs) + 16;
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse((a + z) / 2, -2.5, (z - a) / 2, 3.2, 0, 0, 7); c.fill();
  }

  const props = scene.props || [];
  for (const p of props) {
    if (p.t === 'box') { c.fillStyle = p.soft ? SOFT : GEAR; c.beginPath(); c.roundRect(p.x, p.y, p.w, p.h, Math.min(3, p.w / 2, p.h / 2)); c.fill(); }
    if (p.t === 'line') stroke(c, p.a, p.b, p.w, p.soft ? SOFT : GEAR);
    if (p.t === 'cable') {
      const lines: Array<[P, P]> = [[p.from, p.to === 'ankle' ? b.leg.ankle : b.arm.hand]];
      if (p.both) lines.push([[-p.from[0], p.from[1]], b.arm2.hand]);
      for (const [from, end] of lines) { stroke(c, from, end, p.band ? 3 : 1.6, p.band ? BAND : STEEL); c.fillStyle = GEAR; c.beginPath(); c.arc(...from, p.band ? 3 : 5, 0, 7); c.fill(); }
    }
    if (p.t === 'lever') { stroke(c, p.from, b.arm2.hand, 4, SOFT); stroke(c, p.from, b.arm.hand, 4, GEAR); }
    if (p.t === 'sled') {
      const { toe, heel } = soleOf(b.leg), d = dir(b.leg.foot);
      stroke(c, add(heel, d, -10), add(toe, d, 12), 6, GEAR);
    }
    if (p.t === 'knee' && p.under) { const k = b.leg.knee, a = b.leg.ankle; stroke(c, [a[0] + 4, k[1] - 10], [k[0] + 8, k[1] - 10], 7, GEAR); stroke(c, [k[0] + 8, k[1] - 10], [58, k[1] - 10], 4, SOFT); }
    if (p.t === 'dumbbell' && b.view === 'side' && !p.one) dumbbell(c, b.arm2.hand, p.tilt);
  }

  if (b.view === 'front') {
    legOf(c, b.leg2, false, lit, true); legOf(c, b.leg, false, lit, true);
    torsoFront(c, b, lit); head(c, b);
    armOf(c, b.arm2, false, lit); armOf(c, b.arm, false, lit);
  } else {
    armOf(c, b.arm2, true, lit); legOf(c, b.leg2, true, lit);
    torsoSide(c, b, lit, !!v.bad && !!(m.pose as { curve?: number }).curve);
    legOf(c, b.leg, false, lit); glutes(c, b, lit);
    head(c, b);
    for (const p of props) if (p.t === 'load') {
      const [x, y] = loadAt(p, b);
      c.fillStyle = '#b98b56'; c.beginPath(); c.roundRect(x, y, p.w, p.h, 2); c.fill();
      c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x, y + p.h * 0.42, p.w, 3.5);
    }
    armOf(c, b.arm, false, lit);
  }

  for (const p of props) {
    if (p.t === 'bar') { plate(c, barAt(p, b), p.r); if (p.both) plate(c, b.arm2.hand, p.r); }
    if (p.t === 'dot') { c.fillStyle = STEEL; c.beginPath(); c.arc(...p.at, p.r, 0, 7); c.fill(); }
    if (p.t === 'dumbbell') { dumbbell(c, b.arm.hand, p.tilt); if (b.view === 'front' && p.both !== false) dumbbell(c, b.arm2.hand, p.tilt); }
    if (p.t === 'roller') { c.fillStyle = GEAR; c.beginPath(); c.arc(...add(add(b.leg.ankle, dir(b.leg.foot), p.front ? 8 : -7), dir(b.leg.foot + 90), p.front ? 4 : 0), 5.5, 0, 7); c.fill(); }
    if (p.t === 'knee' && !p.under) { const k = b.leg.knee; stroke(c, [k[0] - 14, k[1] + 10], [k[0] + 4, k[1] + 10], 8, GEAR); stroke(c, [k[0] + 4, k[1] + 10], [72, 52], 4, GEAR); }
    if (p.t === 'knees') for (const [l, s] of [[b.leg, 1], [b.leg2, -1]] as const) { const k = l.knee; stroke(c, [k[0] + 10.5 * s * p.side, k[1] - 7], [k[0] + 10.5 * s * p.side, k[1] + 7], 6, GEAR); }
  }
  c.restore();
}
