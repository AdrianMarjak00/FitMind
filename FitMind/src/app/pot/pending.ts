// Tanier, ktorý si používateľ ťuknutím vyžiadal uložiť, kým sa otvorí appka alebo kým sa prihlási.
// Zapisuje ho len tlačidlo „Uložiť do denníka“. Samotný odkaz od kuchára do denníka nikdy nič neuloží.
const KEY = 'fm-pot-save', MINUTES = 60;

/** first = ťuklo sa na verejnej stránke, appka ešte nevie, či je niekto prihlásený. */
export function askSave(hash: string, first = false): void {
  try { sessionStorage.setItem(KEY, JSON.stringify({ hash, at: Date.now(), first })); } catch { /* súkromný režim: v appke ťukne ešte raz */ }
}

export function pendingSave(): string | null {
  try {
    const { hash, at } = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    return typeof hash === 'string' && Date.now() - at < MINUTES * 60000 ? hash : null;
  } catch { return null; }
}

/** Prvý raz sa neprihlásený človek pošle na prihlásenie. Keď sa odtiaľ vráti tlačidlom Späť, už nie. */
export function takeFirst(): boolean {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    if (!saved.first) return false;
    sessionStorage.setItem(KEY, JSON.stringify({ ...saved, first: false }));
    return true;
  } catch { return false; }
}

export function clearSave(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* nič tam nie je */ }
}

/** Kam po prihlásení: k rozrobenému tanieru, inak na prehľad. */
export function afterLogin(): string {
  const hash = pendingSave();
  return hash ? `/varim#${hash}` : '/dashboard';
}
