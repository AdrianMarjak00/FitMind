import { Injectable } from '@angular/core';
import { Observable, BehaviorSubject, from } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { CoachContext, CustomFood, EMPTY_ENTRIES, EntryType, Memory, PendingFood } from '../ai/context';
import { goalProgress, recommendations, weeklyReport } from '../ai/coach';
import { EngineResult, respond } from '../ai/engine';
import { historyDays } from '../ai/history';
import { IntentFile, intentsReady, loadIntents } from '../ai/intent-model';
import { toDate, preview } from '../ai/text';
import { FoodLookupService } from './food-lookup.service';
import { FitDataService } from './fit-data.service';
import { GameService } from './game.service';
import { LlmService } from './llm.service';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  lastMessage: string;
}

export interface WeeklyReport {
  period: string;
  week_start: string;
  week_end: string;
  summary: any;
  achievements: string[];
  areas_to_improve: string[];
  recommendations: string[];
  goal_progress: any;
  overall_rating: string;
  overall_message: string;
}

export interface MonthlyReport {
  period: string;
  month_start: string;
  month_end: string;
  summary: any;
  trends: any;
  achievements: string[];
  recommendations: string[];
}

export interface GoalProgress {
  user_id: string;
  goals: string[];
  progress_items: Array<{
    goal: string;
    target: string;
    current: string;
    difference: string;
    percentage: number;
    on_track: boolean;
  }>;
}

export interface ChatResponse {
  odpoved: string;
  saved_entries: string[];
  /** 'engine' = vlastný FitMind engine, 'llm' = model v zariadení. */
  source: 'engine' | 'llm';
}

/**
 * AI tréner bez servera. Správu spracuje vlastný engine (src/app/ai),
 * záznamy sa uložia priamo do Firestore a konverzácia tiež.
 * Na voľné otázky môže odpovedať voliteľný model v zariadení (LlmService).
 */
@Injectable({
  providedIn: 'root'
})
export class AiService {
  private messagesSubject = new BehaviorSubject<ChatMessage[]>([]);
  public messages$ = this.messagesSubject.asObservable();

  private conversationsSubject = new BehaviorSubject<Conversation[]>([]);
  private activeConversationIdSubject = new BehaviorSubject<string | null>(null);

  public conversations$ = this.conversationsSubject.asObservable();
  public activeConversationId$ = this.activeConversationIdSubject.asObservable();

  /** Záznamy uložené v tomto rozhovore – aby sa dal posledný vrátiť späť. */
  private savedStack: Array<Array<{ type: EntryType; id: string; data: any }>> = [];
  /** Čo daný zápis nahradil, keď to bola oprava. */
  private replaced = new Map<string, Array<{ type: EntryType; data: any }>>();

  /** Jedlá naučené od používateľa – načítajú sa raz a potom sa držia v pamäti. */
  private customFoods: CustomFood[] | null = null;
  private customFoodsUser = '';
  /** Neznáme jedlo, na ktorého kalórie sa tréner naposledy pýtal. */
  private pending: PendingFood | undefined;
  private intentsLoading: Promise<void> | null = null;
  /** O čom bola reč v predošlej odpovedi, aby sa dalo nadviazať („a včera?“). */
  private memory: Memory | undefined;

  /** Komu patrí to, čo je teraz na obrazovke a v pamäti. */
  private owner = '';
  /** Zmení sa pri každom novom, prepnutom alebo zmazanom rozhovore, aby sa neskorá odpoveď nezapísala do iného. */
  private epoch = 0;
  private saving: Promise<void> = Promise.resolve();

  constructor(private data: FitDataService, private llm: LlmService, private lookup: FoodLookupService, private game: GameService) { }

  /** Prihlásil sa niekto iný bez obnovenia stránky: po predošlom tu nesmie nič ostať. */
  private enter(userId: string): void {
    if (this.owner === userId) return;
    const changed = !!this.owner;
    this.owner = userId;
    if (!changed) return;
    this.forget();
    this.customFoods = null;
    this.messagesSubject.next([]);
    this.conversationsSubject.next([]);
    this.activeConversationIdSubject.next(null);
  }

  // === CHAT ===

  sendMessage(userId: string, message: string, conversationId?: string): Observable<ChatResponse> {
    return from(this.handleMessage(userId, message, conversationId));
  }

  /** Naučený rozpoznávač zámeru (public/data/intents.json). Bez neho tréner funguje tiež, len menej vetám rozumie. */
  private ensureIntents(): Promise<void> {
    if (intentsReady()) return Promise.resolve();
    this.intentsLoading ??= fetch('data/intents.json')
      .then(res => res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status)))
      .then((file: IntentFile) => { loadIntents(file); })
      .catch(err => {
        console.warn('[AI] rozpoznávač sa nepodarilo načítať', err);
        this.intentsLoading = null;
      });
    return this.intentsLoading;
  }

  private async loadContext(userId: string, withCatalog = true, span = 7): Promise<CoachContext> {
    // pomalý internet nesmie zdržať odpoveď: po pár sekundách ide tréner aj bez nich
    if (withCatalog) await Promise.race([Promise.all([this.lookup.ensureCatalog(), this.ensureIntents()]), new Promise(r => setTimeout(r, 4000))]);
    let profileFailed = false;
    const [profile, entries] = await Promise.all([
      this.data.getProfile(userId).catch(err => { profileFailed = true; console.warn('[AI] profil sa nepodarilo načítať', err); return null; }),
      this.data.getCoachEntries(userId, span).catch(() => ({ ...EMPTY_ENTRIES }))
    ]);
    if (this.customFoods === null || this.customFoodsUser !== userId) {
      this.customFoods = await this.data.getCustomFoods(userId).catch(() => []);
      this.customFoodsUser = userId;
    }
    const last = this.savedStack[this.savedStack.length - 1];
    return {
      profile, entries, now: new Date(),
      customFoods: this.customFoods,
      pending: this.pending,
      memory: this.memory,
      canUndo: this.savedStack.length > 0,
      lastBatch: last?.map(e => ({ type: e.type, data: e.data })),
      replaced: last && this.replaced.get(last[0].id),
      profileFailed
    };
  }

  private async handleMessage(userId: string, message: string, conversationId?: string): Promise<ChatResponse> {
    this.enter(userId);
    const epoch = this.epoch, chat = conversationId || this.activeConversationIdSubject.value;
    /** medzitým si človek otvoril iný rozhovor */
    const here = () => this.epoch === epoch;
    const before = this.messagesSubject.value;
    const userMsg: ChatMessage = { role: 'user', content: message, timestamp: new Date() };
    this.messagesSubject.next([...before, userMsg]);

    try {
      const ctx = await this.loadContext(userId, true, historyDays(message, this.memory?.query));
      const result: EngineResult = respond(message, ctx);
      if (here()) { this.pending = result.pending; this.memory = result.memory; }
      let text = result.text;
      let source: 'engine' | 'llm' = 'engine';
      const saved: string[] = [];

      // 1. Vykonaj akcie enginu (zápisy do denníka, vrátenie späť)
      const batch: Array<{ type: EntryType; id: string; data: any }> = [];
      let failed = 0, kept = false, unsaid = false;
      // najprv sa uloží nové a až potom zmaže staré, aby sa pri výpadku nestratilo oboje
      const drops = result.actions.filter(a => a.kind === 'undo' || a.kind === 'remove');
      const stamp = new Date().toISOString();
      for (const action of result.actions) {
        if (action.kind === 'save') {
          try {
            const id = await this.data.addEntry(userId, action.type, action.data);
            // čas zápisu: oprava ráno po polnoci patrí stále k včerajšku
            batch.push({ type: action.type, id, data: { ...action.data, date: action.data.date || stamp } });
            if (action.label) saved.push(action.label);
          } catch (err) {
            console.error('[AI] zápis zlyhal', err);
            failed++;
          }
        } else if (action.kind === 'learn') {
          const key = action.food.name.toLowerCase();
          this.customFoods = [...(this.customFoods || []).filter(f => f.name.toLowerCase() !== key), action.food];
          this.data.saveCustomFood(userId, action.food).catch(err => console.warn('[AI] jedlo sa nepodarilo zapamätať', err));
        } else if (action.kind === 'diet') {
          try {
            await this.data.saveDiet(userId, action.list);
          } catch (err) {
            console.warn('[AI] obmedzenie sa nepodarilo uložiť', err);
            unsaid = true;
          }
        } else if (action.kind === 'profile') {
          try {
            await this.data.saveProfileFields(userId, action.fields);
          } catch (err) {
            console.warn('[AI] profil sa nepodarilo uložiť', err);
            unsaid = true;
          }
        }
      }
      if (drops.length) kept = !(failed ? false : await this.drop(userId, drops));
      if (kept && batch.length) {
        // oprava sa nepodarila celá: nové preč, pôvodné ostáva
        await Promise.all(batch.map(e => this.data.deleteEntry(userId, e.type, e.id).catch(() => undefined)));
        batch.length = 0;
      }
      if (batch.length && here()) {
        this.savedStack.push(batch);
        if (result.replaced) this.replaced.set(batch[0].id, result.replaced);
      }
      if (unsaid) {
        text = text.replace(/\n*🔖[\s\S]*$/u, '').replace(/^(?:✅ Dobre, (?:\*\*|tehotenstvo|dojčenie)|💚 (?:Gratulujem!|Dobre, denný cieľ)|🤰 Rozumiem to tak)[\s\S]*$/u, '') + '\n\n⚠️ Do profilu sa mi to teraz nepodarilo uložiť. Skontroluj pripojenie na internet a napíš mi to ešte raz.';
        text = text.trim();
      }
      if (kept) {
        text = batch.length || result.actions.some(a => a.kind === 'save')
          ? '⚠️ Opravu sa mi nepodarilo uložiť, pôvodný záznam ostáva v denníku. Skontroluj pripojenie na internet a skús to znova.'
          : '⚠️ Záznam sa mi nepodarilo vymazať, ostáva v denníku. Skontroluj pripojenie na internet a skús to znova.';
      } else if (failed) {
        text = failed === result.actions.filter(a => a.kind === 'save').length
          ? '⚠️ Záznam sa mi nepodarilo uložiť. Skontroluj pripojenie na internet a skús to znova.'
          : text + `\n\n⚠️ ${failed} záznam(y) sa nepodarilo uložiť, skús ich poslať znova.`;
      }

      // 2. Voľná otázka, ktorej engine nerozumel → model v zariadení (ak je zapnutý)
      if (result.fallback && this.llm.ready) {
        const reply = await this.llm.answer(message, ctx, before);
        if (reply) { text = reply; source = 'llm'; }
      }

      // 3. Zobraz odpoveď a ulož konverzáciu
      const aiMsg: ChatMessage = { role: 'assistant', content: text, timestamp: new Date() };
      if (here()) this.messagesSubject.next([...before, userMsg, aiMsg]);
      this.saving = this.saving.then(() => this.persist(userId, message, text, chat, here)).catch(err =>
        console.warn('[AI] konverzáciu sa nepodarilo uložiť', err));

      const news = batch.length ? this.game.takeNews() : '';
      if (news) saved.push(news);
      return { odpoved: text, saved_entries: saved, source };
    } catch (err) {
      if (here()) this.messagesSubject.next(before);
      throw err;
    }
  }

  /** Vymaže záznamy; keď sa niečo nepodarí, ostanú v pamäti a dajú sa vymazať znova. */
  private async drop(userId: string, actions: EngineResult['actions']): Promise<boolean> {
    try {
      for (const action of actions) {
        if (action.kind === 'remove') {
          await this.data.deleteEntry(userId, action.type, action.id);
          this.savedStack = this.savedStack.map(b => b.filter(e => e.id !== action.id)).filter(b => b.length);
        } else if (action.kind === 'undo') {
          const last = this.savedStack[this.savedStack.length - 1] || [];
          await Promise.all(last.map(e => this.data.deleteEntry(userId, e.type, e.id)));
          this.savedStack = this.savedStack.filter(b => b !== last);
        }
      }
      return true;
    } catch (err) {
      console.error('[AI] mazanie zlyhalo', err);
      return false;
    }
  }

  private async persist(userId: string, message: string, answer: string, conversationId: string | null, here: () => boolean): Promise<void> {
    let convId = conversationId || (here() ? this.activeConversationIdSubject.value : null);
    let title: string | undefined;
    if (!convId) {
      title = this.titleFrom(message);
      convId = await this.data.createConversation(userId, title);
      if (here()) this.activeConversationIdSubject.next(convId);
    } else {
      const current = this.conversationsSubject.value.find(c => c.id === convId);
      if (current && (current.title === 'Nová konverzácia' || !current.lastMessage)) {
        title = this.titleFrom(message);
      }
    }
    await this.data.saveExchange(userId, convId, message, answer, title);
    if (this.owner === userId) await this.touchConversation(userId, convId, answer, title);
  }

  private titleFrom(message: string): string {
    const clean = message.replace(/\s+/g, ' ').trim();
    return clean.length > 40 ? clean.slice(0, 40) + '…' : clean || 'Nová konverzácia';
  }

  /** Nový rozhovor: tréner nenadväzuje na starý. */
  private forget(): void {
    this.epoch++;
    this.savedStack = [];
    this.replaced.clear();
    this.pending = undefined;
    this.memory = undefined;
  }

  clearChat(): void {
    this.messagesSubject.next([]);
  }

  // === KONVERZÁCIE ===

  getConversations(userId: string): Observable<{ conversations: Conversation[] }> {
    return from(this.data.getConversations(userId)).pipe(
      map(list => ({
        conversations: list.map(c => ({
          id: c.id,
          title: c.title,
          lastMessage: c.lastMessage,
          createdAt: toDate(c.createdAt) || new Date(),
          updatedAt: toDate(c.updatedAt) || new Date()
        }))
      }))
    );
  }

  /** Zoznam rozhovorov po novej správe: posunie ho hore bez toho, aby sa celý čítal znova. */
  private async touchConversation(userId: string, id: string, answer: string, title?: string): Promise<void> {
    const list = this.conversationsSubject.value, old = list.find(c => c.id === id), now = new Date();
    if (!old && !title) return void await this.refreshConversations(userId);
    this.conversationsSubject.next([
      { id, title: title || old!.title, lastMessage: preview(answer), createdAt: old?.createdAt || now, updatedAt: now },
      ...list.filter(c => c !== old)
    ]);
  }

  private async refreshConversations(userId: string): Promise<Conversation[]> {
    const list = await new Promise<Conversation[]>((resolve, reject) =>
      this.getConversations(userId).subscribe({ next: r => resolve(r.conversations), error: reject }));
    this.conversationsSubject.next(list);
    return list;
  }

  loadConversations(userId: string): void {
    this.enter(userId);
    this.refreshConversations(userId).then(list => {
      // kým sa zoznam načítal, človek už mohol začať písať
      if (this.owner === userId && !this.activeConversationIdSubject.value && !this.messagesSubject.value.length && list.length > 0) {
        this.switchConversation(userId, list[0].id);
      }
    }).catch(() => { /* bez konverzácií sa dá pokračovať */ });
  }

  /** Prázdny rozhovor sa nikam neukladá, dokument vznikne až s prvou správou (persist). */
  newConversation(userId: string): void {
    this.enter(userId);
    this.activeConversationIdSubject.next(null);
    this.messagesSubject.next([]);
    this.forget();
  }

  deleteConversation(userId: string, conversationId: string): Observable<any> {
    return from(this.data.deleteConversation(userId, conversationId)).pipe(
      tap(() => {
        if (this.activeConversationIdSubject.value === conversationId) {
          this.activeConversationIdSubject.next(null);
          this.messagesSubject.next([]);
          this.forget();
        }
        this.loadConversations(userId);
      })
    );
  }

  switchConversation(userId: string, conversationId: string): void {
    this.activeConversationIdSubject.next(conversationId);
    this.forget();
    this.loadConversationMessages(userId, conversationId);
  }

  loadConversationMessages(userId: string, conversationId: string, limit: number = 50): void {
    this.data.getMessages(userId, conversationId, limit).then(messages => {
      if (this.activeConversationIdSubject.value !== conversationId) return;
      this.messagesSubject.next(messages.map(m => ({
        role: m.role,
        content: m.content,
        timestamp: toDate(m.timestamp) || new Date()
      })));
    }).catch(() => { /* história sa nenačítala */ });
  }

  getActiveConversationId(): string | null {
    return this.activeConversationIdSubject.value;
  }

  // === KOUČ ===

  getWeeklyReport(userId: string): Observable<{ user_id: string; report: WeeklyReport }> {
    return from(this.loadContext(userId, false)).pipe(
      map(ctx => ({ user_id: userId, report: weeklyReport(ctx) }))
    );
  }

  getPersonalizedRecommendations(userId: string): Observable<{
    user_id: string;
    recommendations: string[];
    count: number
  }> {
    return from(this.loadContext(userId, false)).pipe(
      map(ctx => {
        const list = recommendations(ctx);
        return { user_id: userId, recommendations: list, count: list.length };
      })
    );
  }

  getGoalProgress(userId: string): Observable<GoalProgress> {
    return from(this.loadContext(userId, false)).pipe(map(ctx => goalProgress(ctx, userId)));
  }

  /** Kontext používateľa pre ďalšie obrazovky (napr. tréningový plán). */
  getCoachContext(userId: string): Observable<CoachContext> {
    return from(this.loadContext(userId, false));
  }
}
