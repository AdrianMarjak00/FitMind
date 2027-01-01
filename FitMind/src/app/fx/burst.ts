// Oslava: z miesta vyletia nakrájané kúsky, rovnaké tvary ako v Hrnci. Po dolete po nich nič neostane.
export const COLORS = ['#3ddc84', '#f2b84b', '#e8795a', '#efe6cf', '#9887ef', '#e24d8b'];
/** mrkva na kolieska, kocka, hranolček: šírka, výška, zaoblenie */
const CUTS = [[11, 11, '50%'], [13, 10, '3px'], [18, 6, '3px']] as const;

export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function burst(from: Element, count = 22, colors = COLORS): void {
  if (calm() || !from.animate) return;
  const box = from.getBoundingClientRect(), layer = document.createElement('div');
  layer.className = 'fm-burst';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:1300;contain:strict';
  const runs = Array.from({ length: count }, (_, i) => {
    const bit = document.createElement('i'), [w, h, r] = CUTS[i % CUTS.length];
    bit.style.cssText = `position:absolute;left:${box.left + box.width / 2 - w / 2}px;top:${box.top + box.height / 2 - h / 2}px;width:${w}px;height:${h}px;border-radius:${r};background:${colors[i % colors.length]};will-change:transform`;
    layer.append(bit);
    // rovnomerne do kruhu s malou náhodou, hore ďalej než dole
    const a = 2 * Math.PI * (i + Math.random() * 0.8) / count, far = 70 + Math.random() * 90;
    const x = Math.cos(a) * far * 1.25, y = Math.sin(a) * far - 50, turn = (Math.random() - 0.5) * 900;
    return bit.animate([
      { transform: 'translate(0,0) scale(.3)', opacity: 1, easing: 'cubic-bezier(.15,.8,.4,1)' },
      { transform: `translate(${x}px,${y}px) rotate(${turn * 0.6}deg) scale(1)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${x * 1.25}px,${y + 210}px) rotate(${turn}deg) scale(.8)`, opacity: 0 }
    ], { duration: 1100 + Math.random() * 500, fill: 'both' }).finished;
  });
  document.body.append(layer);
  void Promise.allSettled(runs).then(() => layer.remove());
}
