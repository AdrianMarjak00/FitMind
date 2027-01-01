// src/app/app.ts
import { Component, signal, inject, OnInit, effect } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { Header } from './Shared/header/header';
import { Footer } from "./Shared/footer/footer";
import { BottomNav } from './Shared/bottom-nav/bottom-nav';
import { AuthService, hasBody } from './services/auth.service';
import { filter } from 'rxjs';
import { initNativeShell } from './services/native';
import { GameService } from './services/game.service';
import { InstallService } from './services/install.service';
import { DemoBar } from './Shared/demo-bar/demo-bar';
import { Party } from './Shared/party/party';
import { SoundService } from './services/sound.service';
import { isDemo } from './demo/demo-mode';
import { NotifyService } from './services/notify.service';
import { FitDataService } from './services/fit-data.service';
import { lostWrites } from './services/queued';
import { rememberSignedIn } from './services/signed-hint';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, Header, Footer, BottomNav, DemoBar, Party],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {
  protected readonly title = signal('FitMind');
  private router = inject(Router);
  private auth = inject(AuthService);
  private notify = inject(NotifyService);
  protected game = inject(GameService);
  private data = inject(FitDataService);
  /** Komu sme už overili, že má vyplnený profil. */
  private ready = '';
  /** Prihlásený používateľ dostane na mobile spodnú navigáciu ako v appke. */
  protected readonly signedIn = signal(false);
  protected readonly isDemo = isDemo;
  /** Vzniká už tu, lebo prehliadač ponúkne inštaláciu hneď po načítaní stránky. */
  private install = inject(InstallService);

  /** Pripraví zvuky na prvé ťuknutie. */
  private sound = inject(SoundService);

  constructor() {
    effect(() => document.body.classList.toggle('has-bottom-nav', this.signedIn()));
  }

  private uid = '';

  /** Účet bez profilu (prerušená registrácia, prvé prihlásenie cez Google) by v appke videl len prázdne čísla. */
  private needProfile() {
    const uid = this.uid;
    if (!uid || uid === this.ready || !/^\/(?:dashboard|ai-chat|jedalnicek|training|settings|zbierka)/.test(this.router.url)) return;
    this.data.getProfile(uid).then(profile => {
      if (hasBody(profile)) this.ready = uid;
      else if (uid === this.uid) this.router.navigate(['/complete-profile']);
    }, () => { /* bez siete sa to overí nabudúce */ });
  }

  ngOnInit() {
    initNativeShell();
    document.body.classList.toggle('is-demo', isDemo);
    this.auth.getCurrentUser().subscribe(user => {
      const uid = user?.uid || '', changed = this.uid && this.uid !== uid;
      this.uid = uid;
      this.signedIn.set(!!user);
      if (!isDemo) rememberSignedIn(!!user);
      // odhlásenie v inej karte: táto by ďalej ukazovala cudzí denník a jej zápisy by sa stratili
      if (changed && !this.auth.leaving) return location.assign('/login');
      this.game.start(uid);
      this.needProfile();
    });
    lostWrites.subscribe(() => this.notify.error('Posledný zápis server neprijal, v denníku nie je. Skús ho zapísať znova.'));
    window.addEventListener('offline', () => this.signedIn() && !isDemo && this.notify.ok('Si bez internetu. Zápisy ostanú v zariadení a odošlú sa po pripojení.'));

    // Toto poistí scroll nahor pri každej úspešnej zmene URL
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd)
    ).subscribe(() => {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: 'instant' // 'instant' zabezpečí okamžitý skok bez animácie
      });
      this.needProfile();
    });
  }
}