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

/** Odkaz na úvodnú stránku ukážku ukončí, inak by v nej človek ostal aj po návrate. */
if (isDemo) {
  document.addEventListener('click', event => {
    if (!(event.target as Element | null)?.closest?.('a[href="/"]')) return;
    try { sessionStorage.removeItem(KEY); } catch { /* súkromný režim */ }
  }, true);
}

/** Odíde z ukážky celým načítaním stránky, aby sa vrátili skutočné služby. */
export function leaveDemo(to = '/'): void {
  try { sessionStorage.removeItem(KEY); } catch { /* súkromný režim */ }
  location.assign(to);
}
