// Postava podľa BMI: tá istá figurína ako v appke (src/app/figure/body.ts).
import { BodyFigure, Sex } from '../src/app/figure/body';
import { bmiLabel } from '../src/app/ai/context';

const root = document.querySelector<HTMLElement>('[data-body]');
if (root) {
  const canvas = root.querySelector('canvas')!;
  const height = root.querySelector<HTMLInputElement>('[name=height]')!;
  const weight = root.querySelector<HTMLInputElement>('[name=weight]')!;
  const text = (k: string, v: string) => { root.querySelector(`[data-b=${k}]`)!.textContent = v; };
  const sex = () => root.querySelector<HTMLInputElement>('[name=sex]:checked')!.value as Sex;
  const bmi = () => +weight.value / (+height.value / 100) ** 2;
  // vyšší človek je vyšší aj na javisku (205 cm = celá výška)
  const tall = () => +height.value / +height.max;
  const figure = new BodyFigure(canvas, bmi(), sex(), tall());
  const update = () => {
    const b = bmi(), m2 = (+height.value / 100) ** 2;
    text('height', `${height.value} cm`);
    text('weight', `${weight.value} kg`);
    text('bmi', b.toFixed(1).replace('.', ','));
    text('label', bmiLabel(b));
    text('range', `${Math.ceil(18.5 * m2)} až ${Math.floor(24.9 * m2)} kg`);
    for (const i of [height, weight]) i.style.setProperty('--at', `${(+i.value - +i.min) / (+i.max - +i.min) * 100}%`);
    figure.set(b, sex(), tall());
  };
  root.addEventListener('input', update);
  update();
}
