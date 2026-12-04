// src/app/app.ts
import { Component, signal, inject, OnInit, effect } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { Header } from './Shared/header/header';
import { Footer } from "./Shared/footer/footer";
import { BottomNav } from './Shared/bottom-nav/bottom-nav';
import { AuthService } from './services/auth.service';
import { filter } from 'rxjs';
import { initNativeShell } from './services/native';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, Header, Footer, BottomNav],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {
  protected readonly title = signal('FitMind');
  private router = inject(Router);
  private auth = inject(AuthService);
  /** Prihlásený používateľ dostane na mobile spodnú navigáciu ako v appke. */
  protected readonly signedIn = signal(false);

  constructor() {
    effect(() => document.body.classList.toggle('has-bottom-nav', this.signedIn()));
  }

  ngOnInit() {
    initNativeShell();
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