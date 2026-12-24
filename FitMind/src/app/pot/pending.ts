// Tanier, ktorý si používateľ ťuknutím vyžiadal uložiť, kým sa otvorí appka alebo kým sa prihlási.
// Zapisuje ho len tlačidlo „Uložiť do denníka“. Samotný odkaz od kuchára do denníka nikdy nič neuloží.
const KEY = 'fm-pot-save', MINUTES = 60;

export function askSave(hash: string): void {
  try { sessionStorage.setItem(KEY, JSON.stringify({ hash, at: Date.now() })); } catch { /* súkromný režim: v appke ťukne ešte raz */ }
}

export function pendingSave(): string | null {
  try {
    const { hash, at } = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    return typeof hash === 'string' && Date.now() - at < MINUTES * 60000 ? hash : null;
  } catch { return null; }
}

export function clearSave(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* nič tam nie je */ }
}

/** Kam po prihlásení: k rozrobenému tanieru, inak na prehľad. */
export function afterLogin(): string {
  const hash = pendingSave();
  return hash ? `/varim#${hash}` : '/dashboard';
}
