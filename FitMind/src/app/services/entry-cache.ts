import { EntryType } from '../ai/context';

/** Koľko záznamov sa číta naraz: aj 90 dní po dvadsať jedál, aby grafy, počty aj export sedeli. */
export const ENTRY_LIMIT = 2000;
/** Ako dlho sa záznamy z pamäte považujú za čerstvé. Potom sa server opýta znova, či nepribudlo niečo z iného zariadenia. */
export const FRESH_MS = 60_000;
/** Najširšie obdobie, ktoré sa drží v pamäti; staršie sa číta priamo. */
const WIDEST = 92;
const KEEP: Record<EntryType, number> = { food: 30, exercise: 30, mood: 30, stress: 30, sleep: 30, weight: 90 };

/** Prvý okamih obdobia, ktoré má `days` kalendárnych dní a končí dneškom. */
export function periodStart(days: number, now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - (Math.max(1, days) - 1));
}

type Read = (uid: string, type: EntryType, days: number, max: number, until: Date | null) => Promise<any[]>;
interface Shelf { from: number; at: number; list: Promise<any[]>; }

const time = (e: any): number => Date.parse(e.timestamp) || 0;

/**
 * Denník v pamäti. Prehľad, tréner, zbierka aj jedálniček chcú tie isté záznamy, len za iné obdobie;
 * bez tohto by každý z nich čítal databázu znova. Zápisy a mazania sa premietnu hneď.
 */
export class EntryCache {
  private shelves = new Map<string, Shelf>();

  constructor(private read: Read, private clock: () => number = Date.now) { }

  async get(uid: string, type: EntryType, days: number, max: number, until: Date | null = null): Promise<any[]> {
    if (days > WIDEST) return this.read(uid, type, days, max, until);
    const from = periodStart(days, new Date(this.clock())).getTime(), key = `${uid}/${type}`;
    let shelf = this.shelves.get(key);
    if (!shelf || shelf.from > from || this.clock() - shelf.at > FRESH_MS) shelf = this.load(uid, type, Math.max(days, KEEP[type]), key);
    const all = await shelf.list;
    // toľko záznamov, že sa nezmestili: staršia časť v pamäti chýba
    if (all.length >= ENTRY_LIMIT && time(all[all.length - 1]) > from) return this.read(uid, type, days, max, until);
    const end = until ? until.getTime() : Infinity, out: any[] = [];
    for (const e of all) {
      const t = time(e);
      if (t < from || out.length >= max) break;
      if (t <= end) out.push({ ...e });
    }
    return out;
  }

  private load(uid: string, type: EntryType, days: number, key: string): Shelf {
    const shelf: Shelf = {
      from: periodStart(days, new Date(this.clock())).getTime(), at: this.clock(),
      list: this.read(uid, type, days, ENTRY_LIMIT, null)
    };
    this.shelves.set(key, shelf);
    // neúspešné čítanie sa nesmie držať ako prázdny denník
    shelf.list.catch(() => { if (this.shelves.get(key) === shelf) this.shelves.delete(key); });
    return shelf;
  }

  /** Nový záznam, `timestamp` už ako ISO text. */
  put(uid: string, type: EntryType, entry: any): void {
    this.change(uid, type, list => [...list.filter(e => e.id !== entry.id), entry].sort((a, b) => time(b) - time(a)));
  }

  drop(uid: string, type: EntryType, id: string): void {
    this.change(uid, type, list => list.filter(e => e.id !== id));
  }

  private change(uid: string, type: EntryType, edit: (list: any[]) => any[]): void {
    const shelf = this.shelves.get(`${uid}/${type}`);
    if (!shelf) return;
    shelf.list = shelf.list.then(edit);
    shelf.list.catch(() => undefined);
  }

  clear(): void { this.shelves.clear(); }
}
