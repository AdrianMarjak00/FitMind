/**
 * Ukážka appky bez registrácie: fit-mind.sk/ukazka.
 * Beží v jednej karte prehliadača, s vymyslenými údajmi v pamäti; nič sa neukladá ani neodosiela.
 */
const KEY = 'fm-demo';

function detect(): boolean {
  try {
    const path = location.pathname;
    if (path.startsWith('/ukazka')) sessionStorage.setItem(KEY, '1');
    else if (/^\/(login|register|complete-profile)/.test(path)) sessionStorage.removeItem(KEY);
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export const isDemo = detect();

/** Odíde z ukážky celým načítaním stránky, aby sa vrátili skutočné služby. */
export function leaveDemo(to = '/'): void {
  try { sessionStorage.removeItem(KEY); } catch { /* súkromný režim */ }
  location.assign(to);
}
