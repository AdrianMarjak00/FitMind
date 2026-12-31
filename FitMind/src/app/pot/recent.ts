// Posledné hrnce, ktoré kuchár poslal, nabral si z nich alebo im spravil štítok. Sú len v tomto prehliadači.
import { Lang } from './parse';

export const RECENT_MAX = 6;
/** Čo treba na otvorenie (hash) a na opätovné uvarenie (draft = celá rozpísaná obrazovka kuchára). */
export interface RecentPot<D = unknown> { hash: string; title: string; cooked: number; kcal: number; draft: D; }

const key = (lang: Lang) => lang === 'sk' ? 'fm-pot-recent' : `fm-pot-recent-${lang}`;

export function loadRecent<D>(lang: Lang): RecentPot<D>[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key(lang)) ?? '[]');
    return Array.isArray(list) ? list.filter(p => typeof p?.hash === 'string' && typeof p.title === 'string' && Number.isFinite(p.cooked) && Number.isFinite(p.kcal) && typeof p.draft?.text === 'string').slice(0, RECENT_MAX) : [];
  } catch { return []; }
}

const store = (lang: Lang, list: RecentPot[]) => { try { localStorage.setItem(key(lang), JSON.stringify(list)); } catch { /* súkromný režim */ } };

/** Ten istý hrniec (rovnaký názov a deň) po úprave starý záznam nahradí. */
export function remember(lang: Lang, pot: RecentPot): void {
  const same = (p: RecentPot) => p.hash === pot.hash || (p.cooked === pot.cooked && p.title === pot.title && !!pot.title);
  store(lang, [pot, ...loadRecent(lang).filter(p => !same(p))].slice(0, RECENT_MAX));
}

export function forget(lang: Lang, hash: string): void { store(lang, loadRecent(lang).filter(p => p.hash !== hash)); }
