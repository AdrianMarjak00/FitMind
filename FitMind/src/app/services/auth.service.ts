import { Injectable, inject, NgZone, Injector, runInInjectionContext } from '@angular/core';

import {
  Auth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  authState,
  User,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  EmailAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup
} from '@angular/fire/auth';
import { Firestore, clearIndexedDbPersistence, doc, getDoc, terminate, waitForPendingWrites } from '@angular/fire/firestore';
import { from, map, NEVER, Observable, switchMap, of, EMPTY, defer } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Router } from '@angular/router';
import { unsentWrites } from './queued';

/** Účty, ktoré sa na tomto zariadení odhlásili skôr, než sa ich zápisy odoslali. */
const UNSENT = 'fm-unsent';
const unsentOwners = (): string[] => {
  try { return JSON.parse(localStorage.getItem(UNSENT) || '[]'); } catch { return []; }
};
const saveUnsent = (ids: string[]): void => {
  try { localStorage.setItem(UNSENT, JSON.stringify(ids)); } catch { /* bez úložiska niet čo označiť, odhlásenie to nesmie zastaviť */ }
};

/** Profil bez výšky, veku alebo váhy je len útržok (napríklad diéta od trénera), appka z neho nič nevyráta. */
export const hasBody = (profile: any): boolean => ['height', 'age', 'currentWeight'].every(key => Number(profile?.[key]) > 0);

@Injectable({ providedIn: 'root' })
export class AuthService {
  private auth = inject(Auth);
  private firestore = inject(Firestore);
  private ngZone = inject(NgZone);
  private injector = inject(Injector);
  private router = inject(Router);
  /** Odchod z účtu práve beží v tejto karte, na konci sa appka načíta odznova sama. */
  leaving = false;
  private currentUser$ = authState(this.auth);

  private googleProvider = new GoogleAuthProvider();
  private appleProvider = new OAuthProvider('apple.com');

  constructor() {
    this.appleProvider.addScope('email');
    this.appleProvider.addScope('name');
  }

  register(email: string, password: string): Observable<User> {
    return from(createUserWithEmailAndPassword(this.auth, email, password)).pipe(
      map(res => res.user)
    );
  }

  login(email: string, password: string): Observable<User> {
    return from(signInWithEmailAndPassword(this.auth, email, password)).pipe(
      map(res => res.user)
    );
  }

  sendPasswordResetEmail(email: string): Observable<void> {
    return defer(() => 
      this.ngZone.run(() => sendPasswordResetEmail(this.auth, email))
    );
  }

  /** Odhlási, zmaže kópiu denníka zo zariadenia a načíta appku odznova, aby po človeku nič nezostalo ani v pamäti. */
  logout(): Observable<void> {
    return defer(async () => {
      this.leaving = true;
      try {
        await this.forgetDevice(() => signOut(this.auth));
      } catch (err) {
        this.leaving = false;
        throw err;
      }
      if (navigator.onLine === false && !navigator.serviceWorker?.controller) {
        // stránku teraz niet odkiaľ načítať, prehliadač by ukázal len chybu
        window.addEventListener('online', () => location.assign('/login'), { once: true });
        await this.ngZone.run(() => this.router.navigateByUrl('/login'));
      } else location.assign('/login');
    }).pipe(switchMap(() => NEVER));
  }

  /**
   * Čo sa ešte neodoslalo na server, sa nemaže: odošle sa, keď sa ten istý človek znova prihlási.
   * Kópia je spoločná pre všetky účty, preto ostáva, kým čaká hoci len jeden z nich.
   */
  async forgetDevice(before: () => Promise<unknown> = async () => undefined): Promise<void> {
    const uid = this.auth.currentUser?.uid || '';
    const others = unsentOwners().filter(id => id !== uid);
    let sent = await Promise.race([
      waitForPendingWrites(this.firestore).then(() => true, () => false),
      new Promise<boolean>(ok => setTimeout(() => ok(false), 3000))
    ]);
    // Firestore čaká aj na cudzie zápisy, ktoré sa teraz odoslať nedajú; vtedy rozhodujú zápisy z tohto okna
    if (!sent && others.length && navigator.onLine) sent = unsentWrites() === 0;
    await before();
    const keep = sent || !uid ? others : [...others, uid];
    saveUnsent(keep);
    if (keep.length) return;
    try {
      await terminate(this.firestore);
      await clearIndexedDbPersistence(this.firestore);
    } catch { /* kópiu drží iná karta, tá sa pri odhlásení načíta odznova */ }
  }

  getCurrentUser(): Observable<User | null> {
    return this.currentUser$;
  }

  isAdmin(): Observable<boolean> {
    return this.currentUser$.pipe(
      switchMap(user => {
        if (!user || !user.uid) {
          return of(false);
        }

        return runInInjectionContext(this.injector, () => {
          const adminRef = doc(this.firestore, 'admins', user.uid);
          return from(getDoc(adminRef)).pipe(
            map(adminDoc => {
              if (adminDoc.exists()) {
                const adminData = adminDoc.data();
                return adminData['isAdmin'] === true;
              }
              return false;
            }),
            catchError(() => {
              return of(false);
            })
          );
        });
      })
    );
  }

  loginWithGoogle(): Observable<User> {
    return defer(() =>
      this.ngZone.run(() => signInWithPopup(this.auth, this.googleProvider))
    ).pipe(map(res => res.user));
  }

  loginWithApple(): Observable<User> {
    return defer(() =>
      this.ngZone.run(() => signInWithPopup(this.auth, this.appleProvider))
    ).pipe(map(res => res.user));
  }

  sendVerificationEmail(userToVerify?: User): Observable<void> {
    const user = userToVerify || this.auth.currentUser;
    if (user) {
      return defer(() => this.ngZone.run(() => sendEmailVerification(user)));
    }
    return EMPTY;
  }

  isEmailVerified(): boolean {
    return this.auth.currentUser?.emailVerified ?? false;
  }

  checkUserHasProfile(uid: string): Observable<boolean> {
    return runInInjectionContext(this.injector, () => {
      const userRef = doc(this.firestore, 'users', uid);
      return from(getDoc(userRef)).pipe(
        map(docSnap => hasBody(docSnap.data()))
      );
    });
  }

  /** Má účet heslo (e-mail), alebo sa prihlasuje cez Google či Apple? */
  needsPassword(): boolean {
    return !!this.auth.currentUser?.providerData.some(p => p.providerId === 'password');
  }

  /**
   * Zmaže účet. Poradie je dôležité: najprv overenie totožnosti (Firebase ho pri mazaní vyžaduje),
   * potom údaje, kým na ne má používateľ právo, a až nakoniec samotný účet.
   */
  async deleteAccount(password: string, deleteData: (uid: string) => Promise<void>): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('not-signed-in');
    if (this.needsPassword()) {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email || '', password));
    } else {
      const apple = user.providerData.some(p => p.providerId === 'apple.com');
      await reauthenticateWithPopup(user, apple ? this.appleProvider : this.googleProvider);
    }
    await deleteData(user.uid);
    // údaje sú preč, krátky výpadok siete by nechal prázdny účet, preto to skúsi viackrát
    for (let attempt = 1; ; attempt++) {
      try {
        this.leaving = true;
        await deleteUser(user);
        // na zrušený účet už nemá kópia v zariadení prečo čakať
        saveUnsent(unsentOwners().filter(id => id !== user.uid));
        return;
      } catch (err: any) {
        this.leaving = false;
        if (attempt === 3 || err?.code !== 'auth/network-request-failed') throw err;
        await new Promise(done => setTimeout(done, attempt * 1500));
      }
    }
  }
}
