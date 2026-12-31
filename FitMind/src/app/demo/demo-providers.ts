import { ApplicationConfig, Injectable } from '@angular/core';
import { EMPTY, Observable, Subject, of } from 'rxjs';
import { CoachEntries, CustomFood, EntryType } from '../ai/context';
import { AuthService } from '../services/auth.service';
import { DiaryChange, FitDataService, StoredConversation, StoredMessage } from '../services/fit-data.service';
import { UserFitnessService } from '../services/user-fitness.service';
import { PlansPatch, mergePlans } from '../plans/plans';
import { DEMO_PROFILE, DEMO_UID, buildDemoEntries } from './demo-data';
import { leaveDemo } from './demo-mode';

const DEMO_USER = {
  uid: DEMO_UID, email: DEMO_PROFILE.email, emailVerified: true, displayName: DEMO_PROFILE.firstName, providerData: []
};

/** Dáta ukážky v pamäti. Rovnaké metódy ako FitDataService, bez Firestore. */
@Injectable()
class DemoDataService {
  profile: any = { ...DEMO_PROFILE };
  readonly changes = new Subject<DiaryChange>();
  private all = buildDemoEntries();
  private plans: any = null;
  private foods: CustomFood[] = [];
  private conversations: StoredConversation[] = [];
  private messages = new Map<string, StoredMessage[]>();
  private nextId = 1;

  async getProfile() { return { ...this.profile }; }

  async getEntries(_uid: string, type: EntryType, days = 30, max = 100, until: Date | null = null): Promise<any[]> {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() - (Math.max(1, days) - 1));
    return this.all[type]
      .filter(e => new Date(e.timestamp) >= from && (!until || new Date(e.timestamp) <= until))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, max)
      .map(e => ({ ...e }));
  }

  async addEntry(userId: string, type: EntryType, data: any): Promise<string> {
    const { date, id: _id, timestamp, ...rest } = data || {};
    const id = `demo-new-${this.nextId++}`;
    const entry = { ...rest, id, timestamp: new Date(date || timestamp || Date.now()).toISOString() };
    this.all[type].push(entry);
    this.changes.next({ userId, type, id, data: entry });
    return id;
  }

  async deleteEntry(userId: string, type: EntryType, id: string): Promise<void> {
    this.all[type] = this.all[type].filter(e => e.id !== id);
    this.changes.next({ userId, type, id });
  }

  async getCoachEntries(uid: string, span = 7): Promise<CoachEntries> {
    const [food, exercise, weight, mood, sleep, stress] = await Promise.all([
      this.getEntries(uid, 'food', span, 2000), this.getEntries(uid, 'exercise', span, 400), this.getEntries(uid, 'weight', Math.max(30, span), 60),
      this.getEntries(uid, 'mood', span, 60), this.getEntries(uid, 'sleep', span, 60), this.getEntries(uid, 'stress', span, 60)
    ]);
    return { food, exercise, weight, mood, sleep, stress };
  }

  async saveDiet(_uid: string, list: string[]): Promise<void> { this.profile.dietaryRestrictions = list; }

  async saveProfileFields(_uid: string, fields: Record<string, unknown>): Promise<void> { Object.assign(this.profile, fields); }

  async getCustomFoods() { return [...this.foods]; }
  async saveCustomFood(_uid: string, food: CustomFood) { this.foods.push(food); }

  // GameService si stav drží sám, ukážka ho po obnovení stránky zráta nanovo
  async getGame() { return null; }
  async saveGame() { /* v ukážke sa nič neukladá */ }
  async getPlans() { return this.plans; }
  async savePlans(_uid: string, patch: PlansPatch) { this.plans = mergePlans(this.plans, patch); }
  refresh() { /* všetko je v pamäti */ }
  async changeProfile(write: () => Promise<void>) { await write(); }

  async getConversations() { return [...this.conversations]; }

  async createConversation(_uid: string, title = 'Nová konverzácia'): Promise<string> {
    const id = `demo-chat-${this.nextId++}`;
    const now = new Date().toISOString();
    this.conversations.unshift({ id, title, createdAt: now, updatedAt: now, lastMessage: '' });
    this.messages.set(id, []);
    return id;
  }

  async deleteConversation(_uid: string, id: string) {
    this.conversations = this.conversations.filter(c => c.id !== id);
    this.messages.delete(id);
  }

  async getMessages(_uid: string, id: string) { return [...(this.messages.get(id) || [])]; }

  async saveExchange(_uid: string, id: string, question: string, answer: string, title?: string) {
    const timestamp = new Date().toISOString();
    this.messages.get(id)?.push(
      { role: 'user', content: question, timestamp }, { role: 'assistant', content: answer, timestamp });
    const chat = this.conversations.find(c => c.id === id);
    if (chat) Object.assign(chat, { updatedAt: timestamp, lastMessage: answer.slice(0, 60) }, title ? { title } : {});
  }

  async exportAll() { return { profile: this.profile, ...this.all }; }
  async deleteAllData() { /* v ukážke niet čo mazať */ }
}

const data = new DemoDataService();
// keď FitDataService dostane novú metódu, ukážka sa bez nej nezostaví
const _complete: { [K in keyof FitDataService]: unknown } = data;

/** Vždy „prihlásený“ vymyslený používateľ; odhlásenie ukážku zavrie. */
@Injectable()
class DemoAuthService {
  getCurrentUser(): Observable<any> { return of(DEMO_USER); }
  isAdmin() { return of(false); }
  logout(): Observable<void> { leaveDemo('/'); return EMPTY; }
  leaving = false;
  async forgetDevice() { /* v ukážke sa nič neukladá */ }
  checkUserHasProfile() { return of(true); }
  isEmailVerified() { return true; }
  sendVerificationEmail() { return EMPTY; }
  needsPassword() { return false; }
  async deleteAccount() { leaveDemo('/'); }
}

@Injectable()
class DemoUserFitnessService {
  getUserProfile(): Observable<any> { return of({ ...data.profile }); }
  updateProfile(_uid: string, updates: any): Observable<void> { Object.assign(data.profile, updates); return of(undefined); }
}

export const demoConfig: ApplicationConfig = {
  providers: [
    { provide: FitDataService, useValue: _complete },
    { provide: AuthService, useClass: DemoAuthService },
    { provide: UserFitnessService, useClass: DemoUserFitnessService }
  ]
};
