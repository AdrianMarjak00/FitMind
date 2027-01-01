import { Injectable, computed, inject, signal } from '@angular/core';
import { EntryType } from '../ai/context';
import { GameEntry, GamePatch, News, advance, album, daysToRead, emptyState, level, newsText, points, readState, retract, toGameEntry, weekTasks } from '../game/game';
import { play } from '../fx/sound';
import { DiaryChange, FitDataService } from './fit-data.service';

const none = (): News => ({ foods: [], tasks: [], level: '' });
const TYPES: EntryType[] = ['food', 'exercise', 'mood', 'sleep', 'stress', 'weight'];

/**
 * Zbierka jedál, týždenné úlohy a úroveň. Všetko sa počíta z denníka;
 * do databázy ide len výsledok (users/{uid}/game/state), aby sa história nečítala stále dokola.
 */
@Injectable({ providedIn: 'root' })
export class GameService {
  private data = inject(FitDataService);
  private uid = '';
  private entries = signal<GameEntry[]>([]);
  private now = signal(new Date());
  private news: News = none();
  private readonly opened = Date.now();
  private loading: Promise<void> | null = null;
  /** Čo sa zapísalo, kým sa zbierka načítavala. */
  private early: DiaryChange[] = [];

  readonly state = signal(emptyState());
  readonly status = signal<'loading' | 'ready' | 'failed'>('loading');
  /** Jedlá nájdené od otvorenia appky, na obrazovke dostanú značku. */
  readonly fresh = signal<ReadonlySet<string>>(new Set());

  /** Čo sa práve oslavuje (Shared/party). */
  readonly party = signal<News | null>(null);

  readonly tasks = computed(() => weekTasks(this.state(), this.entries(), this.now()));
  readonly points = computed(() => points(this.state()));
  readonly level = computed(() => level(this.points()));
  readonly album = computed(() => album(this.state()));

  constructor() { this.data.changes.subscribe(change => this.onChange(change)); }

  /** Volá sa pri prihlásení, odhlásení a pri otvorení Prehľadu či Zbierky. */
  start(uid = this.uid): Promise<void> {
    if (uid !== this.uid) {
      this.uid = uid;
      this.loading = null;
      this.early = [];
      this.news = none();
      this.entries.set([]);
      this.state.set(emptyState());
      this.fresh.set(new Set());
      this.party.set(null);
      this.status.set('loading');
    }
    this.now.set(new Date());
    if (!uid) return Promise.resolve();
    return this.loading ??= this.load(uid).catch(err => {
      console.warn('[zbierka] nepodarilo sa načítať', err);
      if (uid === this.uid) { this.loading = null; this.early = []; this.status.set('failed'); }
    });
  }

  private async load(uid: string): Promise<void> {
    const state = readState(await this.data.getGame(uid)), now = new Date(), days = daysToRead(state, now);
    const lists = await Promise.all(TYPES.map(type => this.data.getEntries(uid, type, days, type === 'food' ? 2000 : 300)
      .then(list => list.map(e => ({ entry: toGameEntry(type, e), isNew: Date.parse(e.timestamp) >= this.opened })))));
    if (uid !== this.uid) return;
    // čo sa zapísalo už po otvorení (tanier z Hrnca hneď po prihlásení), sa má aj oznámiť
    const all = lists.flat(), old = all.flatMap(e => e.entry && !e.isNew ? [e.entry] : []);
    const result = advance(state, old, now);
    this.entries.set(old);
    this.state.set(result.state);
    this.status.set('ready');
    this.save(result.patch);
    for (const e of all) if (e.entry && e.isNew) this.count(e.entry, now);
    this.early.splice(0).forEach(change => this.onChange(change));
  }

  private onChange({ userId, type, id, data }: DiaryChange): void {
    if (userId !== this.uid) return;
    if (this.status() !== 'ready') { if (this.loading) this.early.push({ userId, type, id, data }); return; }
    const now = new Date();
    this.now.set(now);
    if (!data) {
      const gone = this.entries().find(e => e.id === id && e.type === type);
      if (!gone) return;
      const rest = this.entries().filter(e => e !== gone);
      this.entries.set(rest);
      const result = retract(this.state(), rest, gone, now);
      this.state.set(result.state);
      this.save(result.patch);
      return;
    }
    const entry = toGameEntry(type, { ...data, id });
    if (entry) this.count(entry, now);
  }

  private count(entry: GameEntry, now: Date): void {
    if (this.entries().some(e => e.id === entry.id && e.type === entry.type)) return;
    this.entries.update(list => [...list, entry]);
    const before = this.state(), result = advance(before, this.entries(), now);
    this.state.set(result.state);
    const found = Object.keys(result.state.found).filter(x => !before.found[x]);
    if (found.length) this.fresh.update(set => new Set([...set, ...found]));
    this.addNews(result.news);
    this.save(result.patch);
  }

  private addNews(news: News): void {
    if (this.state().off) return;
    const old = this.news;
    this.news = { foods: [...old.foods, ...news.foods], tasks: [...old.tasks, ...news.tasks], level: news.level || old.level };
  }

  /** Volá sa po uložení zápisu: ozve sa a novinky ukáže oslava. Vráti ich aj ako text, druhé volanie už prázdny. */
  takeNews(): string {
    const news = this.news, text = newsText(news);
    this.news = none();
    if (text) this.party.set(news);
    play(news.level ? 'level' : news.foods.length ? 'found' : news.tasks.length ? 'task' : 'saved');
    return text;
  }

  /** Zápis hneď po otvorení appky: chvíľu počká, kým sa zbierka načíta, potvrdenie však nezdrží. */
  soon(): Promise<unknown> { return Promise.race([this.start(), new Promise(r => setTimeout(r, 1200))]); }

  /** Potvrdenie zápisu. Novinky v ňom nie sú, tie ukáže a prečíta oslava. */
  withNews(message: string): string { this.takeNews(); return message; }

  setOff(off: boolean): void {
    this.state.update(s => ({ ...s, off }));
    this.save({ off });
  }

  setSkip(id: string, skip: boolean): void {
    this.state.update(s => {
      const next = { ...s.skip };
      if (skip) next[id] = true; else delete next[id];
      return { ...s, skip: next };
    });
    this.save({ skip: { [id]: skip || null } });
  }

  private save(patch: GamePatch | null): void {
    if (patch && this.uid) this.data.saveGame(this.uid, patch).catch(err => console.warn('[zbierka] nepodarilo sa uložiť', err));
  }
}
