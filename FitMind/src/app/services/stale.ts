/**
 * Po nasadení novej verzie už na serveri nie sú kúsky starej. Kto má appku otvorenú z predtým,
 * tomu sa ďalšia obrazovka nenačíta a ťuknutie vyzerá, že nič nerobí. Vtedy sa stránka raz načíta
 * nanovo, rovno na obrazovke, na ktorú chcel ísť.
 */
const KEY = 'fm-stale-reload', WAIT = 60_000;

/** Hlásenia Safari, Chrome a Firefoxu, keď sa kúsok appky nedá načítať. */
export function isStaleChunk(error: unknown): boolean {
  const text = String((error as any)?.message ?? error ?? '');
  return /dynamically imported module|Importing a module script failed|valid JavaScript MIME type|Loading chunk|Unable to preload/i.test(text);
}

/** Vráti true, ak sa stránka načíta nanovo. Najviac raz za minútu, aby sa netočila dookola. */
export function reloadIfStale(error: unknown, url: string, env: { now: number; online: boolean; store: Pick<Storage, 'getItem' | 'setItem'>; go: (url: string) => void }): boolean {
  if (!env.online || !isStaleChunk(error)) return false;
  try {
    if (env.now - Number(env.store.getItem(KEY) || 0) < WAIT) return false;
    env.store.setItem(KEY, String(env.now));
  } catch { return false; }
  env.go(url);
  return true;
}
