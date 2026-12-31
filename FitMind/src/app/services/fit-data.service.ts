import { Injectable, Injector, inject, runInInjectionContext } from '@angular/core';
import {
  Firestore, Timestamp, collection, deleteDoc, deleteField, doc, getDoc, getDocs, getDocsFromServer,
  limit, orderBy, query, setDoc, where, writeBatch
} from '@angular/fire/firestore';
import { Subject } from 'rxjs';
import { GamePatch } from '../game/game';
import { CoachEntries, CustomFood, EntryType } from '../ai/context';
import { norm } from '../ai/text';
import { toDate } from '../ai/text';
import { queued } from './queued';

export interface StoredMessage { role: 'user' | 'assistant'; content: string; timestamp: string | null; }
/** Zápis alebo zmazanie v denníku; počúva ho zbierka (GameService). */
export interface DiaryChange { userId: string; type: EntryType; id: string; /** chýba pri zmazaní */ data?: any; }
export interface StoredConversation {
  id: string; title: string; createdAt: string | null; updatedAt: string | null; lastMessage: string;
}

/**
 * Jediné miesto, kde aplikácia číta a zapisuje dáta používateľa.
 * Nahrádza pôvodný Python backend – všetko ide priamo do Firestore
 * pod users/{uid}/…, prístup stráži firestore.rules.
 */
@Injectable({ providedIn: 'root' })
export class FitDataService {
  private firestore = inject(Firestore);
  readonly changes = new Subject<DiaryChange>();
  private injector = inject(Injector);

  static readonly COLLECTIONS: Record<EntryType, string> = {
    food: 'foodEntries',
    exercise: 'workoutEntries',
    stress: 'stressEntries',
    mood: 'moodEntries',
    sleep: 'sleepEntries',
    weight: 'weightEntries'
  };

  private run<T>(fn: () => Promise<T>): Promise<T> {
    return runInInjectionContext(this.injector, fn);
  }

  private iso(ts: any): string | null {
    const d = toDate(ts);
    return d ? d.toISOString() : null;
  }

  private entries(userId: string, type: EntryType) {
    return collection(this.firestore, 'users', userId, FitDataService.COLLECTIONS[type]);
  }

  // ---------------- Profil ----------------

  getProfile(userId: string): Promise<any | null> {
    return this.run(async () => {
      const snap = await getDoc(doc(this.firestore, 'users', userId));
      return snap.exists() ? snap.data() : null;
    });
  }

  /** Čo človek nesmie alebo nechce jesť; tréner podľa toho vyberá jedlá. */
  saveDiet(userId: string, list: string[]): Promise<void> {
    return this.saveProfileFields(userId, { dietaryRestrictions: list });
  }

  /** Doplní do profilu len vymenované polia. */
  saveProfileFields(userId: string, fields: Record<string, unknown>): Promise<void> {
    return this.run(() => queued(setDoc(doc(this.firestore, 'users', userId), fields, { merge: true })));
  }

  // ---------------- Záznamy ----------------

  /** Záznamy za posledných N kalendárnych dní (1 = dnes), od najnovšieho; `until` = najneskôr dokedy. */
  getEntries(userId: string, type: EntryType, days = 30, max = 100, until: Date | null = null): Promise<any[]> {
    return this.run(async () => {
      const from = new Date();
      from.setHours(0, 0, 0, 0);
      from.setDate(from.getDate() - (Math.max(1, days) - 1));
      const q = query(
        this.entries(userId, type),
        where('timestamp', '>=', Timestamp.fromDate(from)),
        ...(until ? [where('timestamp', '<=', Timestamp.fromDate(until))] : []),
        orderBy('timestamp', 'desc'),
        limit(max)
      );
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ ...d.data(), id: d.id, timestamp: this.iso(d.data()['timestamp']) }));
    });
  }

  /** Uloží záznam; pole `date` (ISO) sa zmení na timestamp, inak sa použije aktuálny čas. */
  addEntry(userId: string, type: EntryType, data: any): Promise<string> {
    return this.run(async () => {
      const clean: any = {};
      Object.keys(data || {}).forEach(key => {
        if (data[key] !== undefined && key !== 'date' && key !== 'id') clean[key] = data[key];
      });
      const when = toDate(data?.date) || toDate(data?.timestamp) || new Date();
      clean.timestamp = Timestamp.fromDate(when);
      const ref = doc(this.entries(userId, type));
      await queued(setDoc(ref, clean));
      this.changes.next({ userId, type, id: ref.id, data: clean });
      return ref.id;
    });
  }

  deleteEntry(userId: string, type: EntryType, entryId: string): Promise<void> {
    return this.run(async () => {
      await queued(deleteDoc(doc(this.entries(userId, type), entryId)));
      this.changes.next({ userId, type, id: entryId });
    });
  }

  /** Váženia za obdobie. Kto sa dlho nevážil, dostane aspoň to posledné: stále platí viac než váha z registrácie. */
  private async weights(userId: string, days: number, max: number): Promise<any[]> {
    const recent = await this.getEntries(userId, 'weight', days, max);
    return recent.length ? recent : this.getEntries(userId, 'weight', 3650, 1);
  }

  /** Všetko, čo AI tréner potrebuje na odpoveď – jedným paralelným načítaním. */
  async getCoachEntries(userId: string, span = 7): Promise<CoachEntries> {
    const safe = (type: EntryType, days: number, max: number) =>
      this.getEntries(userId, type, days, max).catch(() => []);
    const many = span > 31 ? 250 : 60;
    const [food, exercise, weight, mood, sleep, stress] = await Promise.all([
      safe('food', span, span > 31 ? 2000 : span > 7 ? 400 : 200), safe('exercise', span, many * 2), this.weights(userId, Math.max(30, span), many).catch(() => []),
      safe('mood', span, many), safe('sleep', span, many), safe('stress', span, many)
    ]);
    return { food, exercise, weight, mood, sleep, stress };
  }

  // ---------------- Jedlá naučené od používateľa ----------------

  getCustomFoods(userId: string): Promise<CustomFood[]> {
    return this.run(async () => {
      const snap = await getDocs(query(collection(this.firestore, 'users', userId, 'customFoods'), limit(300)));
      return snap.docs
        .map(d => ({ ...(d.data() as CustomFood), name: String(d.data()['name'] || ''), calories: Number(d.data()['calories']) || 0 }))
        .filter(f => f.name && (f.calories > 0 || !!f.per100));
    });
  }

  /** Uloží (alebo prepíše) jedlo pod kľúčom z jeho názvu, takže sa nezdvojuje. */
  saveCustomFood(userId: string, food: CustomFood): Promise<void> {
    return this.run(async () => {
      // dva výrobky sa môžu volať rovnako, číslo z obalu má každý svoje
      const id = food.barcode ? `ean-${food.barcode}` : norm(food.name).replace(/[^a-z0-9]+/g, '-').slice(0, 80) || 'jedlo';
      await queued(setDoc(doc(this.firestore, 'users', userId, 'customFoods', id), {
        ...Object.fromEntries(Object.entries(food).filter(([, v]) => v !== undefined)), updatedAt: Timestamp.now()
      }));
    });
  }

  // ---------------- Zbierka (src/app/game) ----------------

  getGame(userId: string): Promise<any | null> {
    return this.run(async () => {
      const snap = await getDoc(doc(this.firestore, 'users', userId, 'game', 'state'));
      return snap.exists() ? snap.data() : null;
    });
  }

  /** Zapíše len zmenené polia, aby si dva telefóny zbierku neprepísali; null pole zmaže. */
  saveGame(userId: string, patch: GamePatch): Promise<void> {
    const clean = (v: any): any => v === null ? deleteField() : typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)])) : v;
    return this.run(() => queued(setDoc(doc(this.firestore, 'users', userId, 'game', 'state'), clean(patch), { merge: true })));
  }

  // ---------------- Konverzácie ----------------

  private conversations(userId: string) {
    return collection(this.firestore, 'users', userId, 'conversations');
  }

  getConversations(userId: string, max = 50): Promise<StoredConversation[]> {
    return this.run(async () => {
      const snap = await getDocs(query(this.conversations(userId), orderBy('updatedAt', 'desc'), limit(max)));
      return snap.docs.map(d => {
        const data = d.data();
        return {
          id: d.id,
          title: data['title'] || 'Bez názvu',
          createdAt: this.iso(data['createdAt']),
          updatedAt: this.iso(data['updatedAt']),
          lastMessage: data['lastMessage'] || ''
        };
      });
    });
  }

  createConversation(userId: string, title = 'Nová konverzácia'): Promise<string> {
    return this.run(async () => {
      const now = Timestamp.now();
      const ref = doc(this.conversations(userId));
      await queued(setDoc(ref, { title, createdAt: now, updatedAt: now, lastMessage: '' }));
      return ref.id;
    });
  }

  deleteConversation(userId: string, conversationId: string): Promise<void> {
    return this.run(() => queued(this.wipeConversation(userId, conversationId, false)));
  }

  /** `sure`: správy sa čítajú zo servera, nie z kópie v zariadení (pri mazaní účtu nesmie nič zostať). */
  private wipeConversation(userId: string, conversationId: string, sure: boolean): Promise<void> {
    return this.run(async () => {
      const convRef = doc(this.conversations(userId), conversationId);
      const messages = await (sure ? getDocsFromServer : getDocs)(collection(convRef, 'messages'));
      for (let i = 0; i < messages.docs.length; i += 400) {
        const batch = writeBatch(this.firestore);
        messages.docs.slice(i, i + 400).forEach(m => batch.delete(m.ref));
        await batch.commit();
      }
      await deleteDoc(convRef);
    });
  }

  getMessages(userId: string, conversationId: string, max = 50): Promise<StoredMessage[]> {
    return this.run(async () => {
      const ref = collection(doc(this.conversations(userId), conversationId), 'messages');
      const snap = await getDocs(query(ref, orderBy('timestamp', 'desc'), limit(max)));
      return snap.docs.reverse().map(d => ({
        role: d.data()['role'] === 'assistant' ? 'assistant' : 'user',
        content: d.data()['content'] || '',
        timestamp: this.iso(d.data()['timestamp'])
      }));
    });
  }

  /** Uloží dvojicu správ (otázka + odpoveď) a aktualizuje náhľad konverzácie. */
  saveExchange(userId: string, conversationId: string, userText: string, aiText: string, title?: string): Promise<void> {
    return this.run(async () => {
      const convRef = doc(this.conversations(userId), conversationId);
      const messages = collection(convRef, 'messages');
      const now = Date.now();
      // naraz, aby v histórii nikdy nezostala otázka bez odpovede
      const batch = writeBatch(this.firestore);
      batch.set(doc(messages), { role: 'user', content: userText, timestamp: Timestamp.fromMillis(now) });
      batch.set(doc(messages), { role: 'assistant', content: aiText, timestamp: Timestamp.fromMillis(now + 1) });
      const preview = aiText.replace(/\s+/g, ' ').slice(0, 60) + (aiText.length > 60 ? '...' : '');
      const update: any = { updatedAt: Timestamp.fromMillis(now + 1), lastMessage: preview };
      if (title) update.title = title;
      batch.update(convRef, update);
      await queued(batch.commit());
    });
  }

  // ---------------- Export a zmazanie účtu ----------------

  /** Všetko, čo o používateľovi máme, v jednom objekte (na stiahnutie). */
  exportAll(userId: string): Promise<Record<string, any>> {
    return this.run(async () => {
      const read = async (...path: string[]) => {
        const snap = await getDocsFromServer(collection(this.firestore, 'users', userId, ...path));
        return snap.docs.map(d => {
          const data: any = { id: d.id, ...d.data() };
          for (const key of ['timestamp', 'createdAt', 'updatedAt']) if (data[key]) data[key] = this.iso(data[key]);
          return data;
        });
      };
      const out: Record<string, any> = { profile: await this.getProfile(userId) };
      for (const key of ['createdAt', 'updatedAt']) if (out['profile']?.[key]) out['profile'][key] = this.iso(out['profile'][key]);
      for (const [type, name] of Object.entries(FitDataService.COLLECTIONS)) out[type] = await read(name);
      out['customFoods'] = await read('customFoods');
      out['game'] = await read('game');
      out['conversations'] = await read('conversations');
      for (const chat of out['conversations']) chat.messages = await read('conversations', chat.id, 'messages');
      return out;
    });
  }

  /** Zmaže celý denník, rozhovory a nakoniec profil. Nedá sa vrátiť. */
  deleteAllData(userId: string): Promise<void> {
    return this.run(async () => {
      const chats = await getDocsFromServer(this.conversations(userId));
      for (const chat of chats.docs) await this.wipeConversation(userId, chat.id, true);
      for (const name of [...Object.values(FitDataService.COLLECTIONS), 'customFoods', 'game']) {
        const snap = await getDocsFromServer(collection(this.firestore, 'users', userId, name));
        for (let i = 0; i < snap.docs.length; i += 400) {
          const batch = writeBatch(this.firestore);
          snap.docs.slice(i, i + 400).forEach(d => batch.delete(d.ref));
          await batch.commit();
        }
      }
      await deleteDoc(doc(this.firestore, 'users', userId));
    });
  }
}
