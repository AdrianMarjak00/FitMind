// Scéna so zariadeniami: pri posúvaní sa z jedného mobilu poskladá celá zostava.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
const stage = '#zariadenia .devs';
const mm = gsap.matchMedia();

mm.add('(min-width: 1024px) and (min-height: 600px)', () => {
  const box = document.querySelector<HTMLElement>(stage)!;
  // mobil začína v strede javiska a väčší
  const phone = box.querySelector<HTMLElement>('.dev--iphone')!;
  const mid = () => box.clientWidth / 2 - (phone.offsetLeft + phone.offsetWidth / 2);
  gsap.timeline({
    defaults: { ease: 'none', duration: 1 },
    scrollTrigger: { trigger: '#zariadenia', start: 'top top', end: 'bottom bottom', scrub: 0.6, invalidateOnRefresh: true }
  })
    .fromTo(phone, { x: mid, scale: 1.34, transformOrigin: '50% 100%' }, { x: 0, scale: 1, ease: 'power2.inOut' }, 0.15)
    .fromTo('.dev--laptop', { scale: 0.84, yPercent: 14, transformOrigin: '50% 100%' }, { scale: 1, yPercent: 0, ease: 'power2.out' }, 0.3)
    .fromTo('.dev--laptop', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, 0.3)
    .fromTo('.dev--tablet', { x: () => -box.clientWidth * 0.62 }, { x: 0, ease: 'power2.out' }, 0.5)
    .fromTo('.dev--android', { x: () => box.clientWidth * 0.5 }, { x: 0, ease: 'power2.out' }, 0.7)
    .to({}, { duration: 0.35 });
});

mm.add('(max-width: 1023px)', () => {
  gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: stage, start: 'top 90%', end: 'top 25%', scrub: 0.5 } })
    .from('.dev--laptop', { y: 50, scale: 0.94 }, 0)
    .from('.dev--tablet', { y: 90 }, 0)
    .from('.dev--iphone', { y: 130 }, 0)
    .from('.dev--android', { y: 170 }, 0);
});
