import { A11yModule } from '@angular/cdk/a11y';
import { Component, HostListener, inject, signal, OnInit } from '@angular/core';

import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth.service';
import { wasSignedIn } from '../../services/signed-hint';
import { SoundService } from '../../services/sound.service';
import { User } from '@angular/fire/auth';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [
    A11yModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    RouterModule,
    CommonModule
  ],
  templateUrl: './header.html',
  styleUrl: './header.scss'
})
export class Header implements OnInit {
  currentUser = signal<User | null>(null);
  /** Kým Firebase overí prihlásenie, rozhoduje značka z minula, aby ani rýchle ťuknutie na logo neodviedlo z appky. */
  inApp = signal(wasSignedIn());
  protected sound = inject(SoundService);
  isMobileMenuOpen = signal<boolean>(false);

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.authService.getCurrentUser().subscribe(user => {
      this.currentUser.set(user);
      this.inApp.set(!!user);
    });
  }

  toggleMobileMenu(): void {
    this.isMobileMenuOpen.update(state => !state);
  }

  @HostListener('document:keydown.escape')
  closeMobileMenu(): void { this.isMobileMenuOpen.set(false); }

  logout(): void {
    this.authService.logout().subscribe({
      next: () => {
        this.currentUser.set(null);
        this.isMobileMenuOpen.set(false); // Zavrie menu po odhlásení
        this.router.navigate(['/login']);
      }
    });
  }
}