/**
 * Značka pre úvodnú stránku, že je tu niekto prihlásený. Úvod je samostatná stránka bez Firebase,
 * takže inak by prihlásenému ponúkal prihlásenie. Nie je v nej kto to je a k ničomu neoprávňuje.
 * Číta ju aj landing-src/signed.ts.
 */
const KEY = 'fm-in';

export function rememberSignedIn(on: boolean): void {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* súkromný režim */ }
}

export function wasSignedIn(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
