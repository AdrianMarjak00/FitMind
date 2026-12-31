import { Injectable, inject } from '@angular/core';
import { Firestore, doc, setDoc, Timestamp } from '@angular/fire/firestore';
import { Observable, from, map, catchError, of, switchMap } from 'rxjs';
import { UserProfile } from '../models/user-profile.interface';
import { FitDataService } from './fit-data.service';
import { queued } from './queued';

/** Profil používateľa (users/{uid}). Záznamy denníka má na starosti FitDataService. */
@Injectable({ providedIn: 'root' })
export class UserFitnessService {
  private firestore = inject(Firestore);
  private data = inject(FitDataService);

  /** Vytvorí profil pri registrácii. */
  createUserProfile(profile: UserProfile): Observable<void> {
    if (!profile.userId) throw new Error('User ID is required');
    // merge: polia, ktoré už profil má (napríklad diéta od trénera), ostanú
    // váha zadaná na začiatku je prvé váženie, od nej sa meria celý pokrok; keby sa neuložila, profil platí aj tak
    return this.write(profile.userId, { ...profile, createdAt: profile.createdAt || Timestamp.now() }).pipe(
      switchMap(() => from(this.data.addEntry(profile.userId, 'weight', { weight: profile.currentWeight })).pipe(catchError(() => of('')))),
      map(() => undefined)
    );
  }

  getUserProfile(userId: string): Observable<UserProfile | null> {
    return from(this.data.getProfile(userId)).pipe(map(profile => profile && { ...profile, userId } as UserProfile));
  }

  updateProfile(userId: string, updates: Partial<UserProfile>): Observable<void> {
    return this.write(userId, updates);
  }

  private write(userId: string, fields: object): Observable<void> {
    return from(this.data.changeProfile(() =>
      queued(setDoc(doc(this.firestore, 'users', userId), { ...fields, updatedAt: Timestamp.now() }, { merge: true }))));
  }
}
