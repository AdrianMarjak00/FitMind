import { Injectable, inject, signal } from '@angular/core';
import { PlansPatch, PlansState, emptyPlans, mergePlans, oldKeys, readPlans } from '../plans/plans';
import { FitDataService } from './fit-data.service';
import { NotifyService } from './notify.service';

/** Nastavenia jedálnička, nákup a odškrtnuté cviky. Bez účtu platia len do zatvorenia stránky. */
@Injectable({ providedIn: 'root' })
export class PlansService {
  private data = inject(FitDataService);
  private notify = inject(NotifyService);
  private uid = '';
  readonly state = signal<PlansState>(emptyPlans());

  /** Volá sa pri otvorení jedálnička a tréningu, aby ukázali aj to, čo sa odškrtlo v inom zariadení. */
  async load(uid: string): Promise<void> {
    if (uid !== this.uid) { this.uid = uid; this.state.set(emptyPlans()); }
    if (!uid) return;
    try {
      const raw = await this.data.getPlans(uid);
      if (uid === this.uid) this.state.set(readPlans(raw));
    } catch (err) {
      console.warn('[plány] nepodarilo sa načítať', err);
    }
  }

  change(patch: PlansPatch): void {
    this.state.update(s => readPlans(mergePlans(s, patch)));
    if (!this.uid) return;
    this.data.savePlans(this.uid, patch).catch(err => {
      console.warn('[plány] nepodarilo sa uložiť', err);
      void this.load(this.uid);
      this.notify.error('Zmenu sa nepodarilo uložiť. Skontroluj pripojenie a skús to znova.');
    });
  }

  tick(group: 'bought' | 'done', key: string, name: string, on: boolean): void {
    const map = group === 'bought' ? this.state().bought : this.state().train.done;
    const patch = { ...Object.fromEntries(oldKeys(map, new Date()).map(k => [k, null])), [key]: { [name]: on || null } };
    this.change(group === 'bought' ? { bought: patch } : { train: { done: patch } });
  }
}
