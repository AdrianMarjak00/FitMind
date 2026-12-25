// src/app/app.ts
import { Component, signal, inject, OnInit, effect } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { Header } from './Shared/header/header';
import { Footer } from "./Shared/footer/footer";
import { BottomNav } from './Shared/bottom-nav/bottom-nav';
import { AuthService } from './services/auth.service';
import { filter } from 'rxjs';
import { initNativeShell } from './services/native';
import { InstallService } from './services/install.service';
import { DemoBar } from './Shared/demo-bar/demo-bar';
import { isDemo } from './demo/demo-mode';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, Header, Footer, BottomNav, DemoBar],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {
  protected readonly title = signal('FitMind');
  private router = inject(Router);
  private auth = inject(AuthService);
  /** Prihlásený používateľ dostane na mobile spodnú navigáciu ako v appke. */
  protected readonly signedIn = signal(false);
  protected readonly isDemo = isDemo;
  /** Vzniká už tu, lebo prehliadač ponúkne inštaláciu hneď po načítaní stránky. */
  private install = inject(InstallService);

  constructor() {
    effect(() => document.body.classList.toggle('has-bottom-nav', this.signedIn()));
  }

  ngOnInit() {
    initNativeShell();
    document.body.classList.toggle('is-demo', isDemo);
    this.auth.getCurrentUser().subscribe(user => this.signedIn.set(!!user));

    // Toto poistí scroll nahor pri každej úspešnej zmene URL
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd)
    ).subscribe(() => {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: 'instant' // 'instant' zabezpečí okamžitý skok bez animácie
      });
    });
  }
}