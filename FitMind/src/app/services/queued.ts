import { Subject } from 'rxjs';

/**
 * Zápis do Firestore sa dokončí až po odpovedi servera. Bez siete je už uložený v zariadení a odošle sa sám,
 * preto naň obrazovka nečaká. Chyba, ktorá príde včas (napríklad zamietnutý prístup), sa neskryje.
 */
let waiting = 0;
/** Zápis, ktorý server odmietol až po tom, čo obrazovka povedala „uložené“. */
export const lostWrites = new Subject<unknown>();
/** Koľko zápisov z tohto okna ešte server nepotvrdil. */
export const unsentWrites = (): number => waiting;

export function queued(work: Promise<unknown>, wait = 6000): Promise<void> {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  let timer: ReturnType<typeof setTimeout>;
  let late = false;
  waiting++;
  const done = work.finally(() => waiting--).then(() => undefined, err => {
    if (!late) throw err;
    console.error('Odložený zápis zlyhal:', err);
    lostWrites.next(err);
  });
  const patience = new Promise<void>(ok => { timer = setTimeout(() => { late = true; ok(); }, offline ? 50 : wait); });
  return Promise.race([done, patience]).finally(() => clearTimeout(timer));
}
