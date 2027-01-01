import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { halfWidth, place, remap } from '../src/app/figure/body';

it('postava sa s každým polkilom zväčší aspoň o kúsok a nikde neskočí', () => {
  for (const sex of ['male', 'female'] as const) for (const cm of [150, 178, 200]) {
    const waist = (kg: number) => halfWidth(kg / (cm / 100) ** 2, sex, 0, 300) + halfWidth(kg / (cm / 100) ** 2, sex, 1, 300);
    const from = Math.ceil(17 * (cm / 100) ** 2), to = Math.floor(45 * (cm / 100) ** 2);
    for (let kg = from; kg < to; kg += .5) {
      const step = waist(kg + .5) - waist(kg);
      expect(step, `${sex} ${cm} cm ${kg} kg`).toBeGreaterThan(0);
      expect(step, `${sex} ${cm} cm ${kg} kg`).toBeLessThan(5);
    }
  }
  expect(place(20.5).t).toBe(1);
  expect(remap(357, [0, 120, 357, 780], [0, 114, 375, 780])).toBe(375);
});

it('karta Postava číta váhu aj pri prvom behu, inak by postava pri posúvaní stála', () => {
  const src = readFileSync('src/app/Shared/body-card/body-card.ts', 'utf8');
  expect(src).not.toMatch(/effect\(\(\) => this\.figure\?\./);
});
