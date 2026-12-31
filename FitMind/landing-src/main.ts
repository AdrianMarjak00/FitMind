import { greetSignedIn } from './signed';

greetSignedIn();

// Úvodná stránka: malý zavádzač. Ťažšie časti (tréner, postava, scéna) sa stiahnu,
// až keď sa k nim návštevník blíži. Zostavenie: npm run build:landing
const near = (id: string, margin: string, load: () => void) => {
  const el = document.getElementById(id);
  if (!el) return;
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); load(); } }, { rootMargin: margin });
  io.observe(el);
};
const part = (name: string) => import(new URL(name + '.js', import.meta.url).href)
  .catch(err => console.warn('[web]', name, err));

near('trener', '600px', () => part('coach'));
near('databaza', '600px', () => part('coach'));
near('postava', '500px', () => part('figure'));
near('hrniec', '600px', () => part('hrniec'));
if (matchMedia('(prefers-reduced-motion: no-preference)').matches) near('zariadenia', '900px', () => part('scene'));

// na mobile by pevné tlačidlo dole prekrývalo pole, do ktorého sa práve píše
const typing = document.querySelector('.live__foot');
if (typing) new IntersectionObserver(([e]) => document.documentElement.classList.toggle('is-chatting', e.isIntersecting)).observe(typing);

// --- Inštalácia -------------------------------------------------------------
const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
const system = ios ? 'ios' : /Android/.test(ua) ? 'android' : 'pc';
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-os]')];

function pick(os: string, focus = false): void {
  tabs.forEach(t => {
    const on = t.dataset['os'] === os;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    if (on && focus) t.focus();
    document.getElementById(t.getAttribute('aria-controls')!)!.hidden = !on;
  });
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => pick(t.dataset['os']!));
  t.addEventListener('keydown', e => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (step) { e.preventDefault(); pick(tabs[(i + step + tabs.length) % tabs.length].dataset['os']!, true); }
  });
});
if (tabs.length) pick(system);

// Android, Windows a Mac v Chrome/Edge: prehliadač ponúkne inštaláciu jedným ťuknutím
type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let offer: InstallEvent | null = null;
const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-install]')];
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  offer = e as InstallEvent;
  buttons.forEach(b => b.hidden = false);
});
addEventListener('appinstalled', () => buttons.forEach(b => b.hidden = true));
buttons.forEach(b => b.addEventListener('click', async () => {
  if (!offer) return;
  await offer.prompt();
  offer = null;
  buttons.forEach(x => x.hidden = true);
}));
