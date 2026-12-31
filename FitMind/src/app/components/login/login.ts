import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { User } from '@angular/fire/auth';

import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { AuthService } from '../../services/auth.service';
import { authError, isEmail } from '../../services/account-check';
import { isNativeApp } from '../../services/native';
import { afterLogin, pendingSave } from '../../pot/pending';

@Component({
  selector: 'app-login',
  standalone: true,
  templateUrl: './login.html',
  styleUrls: ['./login.scss'],
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatButtonModule,
    MatInputModule,
    MatIconModule,
    MatProgressSpinnerModule
  ]
})
export class LoginComponent {
  email = '';
  password = '';
  errorMsg = '';
  successMsg = '';
  isLoading = false;
  isResetMode = false;
  hidePassword = true;
  /** Prihlásenie cez Google potrebuje v natívnej appke vlastnú konfiguráciu – zatiaľ len na webe. */
  readonly socialLogin = !isNativeApp;

  /** Prišiel sem uložiť porciu z hrnca, po prihlásení sa uloží. */
  readonly savingPlate = !!pendingSave();

  constructor(
    private auth: AuthService,
    private router: Router
  ) {}

  toggleResetMode(status: boolean): void {
    this.isResetMode = status;
    this.errorMsg = '';
    this.successMsg = '';
  }

  login(): void {
    this.errorMsg = !this.email.trim() || !this.password ? 'Vyplň e-mail aj heslo.' : isEmail(this.email) ? '' : 'E-mail nemá správny tvar.';
    if (this.errorMsg) return;
    this.isLoading = true;

    this.auth.login(this.email.trim(), this.password).subscribe({
      next: user => this.enter(user),
      error: err => {
        this.isLoading = false;
        this.errorMsg = authError(err, 'Nesprávny e-mail alebo heslo.');
      }
    });
  }

  resetPassword(): void {
    if (!isEmail(this.email)) {
      this.errorMsg = this.email.trim() ? 'E-mail nemá správny tvar.' : 'Zadaj svoj e-mail.';
      return;
    }

    this.isLoading = true;
    this.errorMsg = '';
    this.successMsg = '';

    this.auth.sendPasswordResetEmail(this.email.trim()).subscribe({
      next: () => {
        this.isLoading = false;
        this.successMsg = 'Ak k tomuto e-mailu existuje účet, poslali sme naň odkaz na nové heslo. Pozri aj spam.';
      },
      error: err => {
        this.isLoading = false;
        this.errorMsg = authError(err, 'E-mail sa nepodarilo odoslať. Skús to znova.');
      }
    });
  }

  loginWithGoogle(): void {
    this.errorMsg = '';
    this.isLoading = true;

    this.auth.loginWithGoogle().subscribe({
      next: user => this.enter(user),
      error: (err) => {
        this.isLoading = false;
        this.errorMsg = authError(err, 'Prihlásenie cez Google zlyhalo.');
      }
    });
  }

  /** Po prihlásení: kto ešte nemá profil, najprv ho vyplní. */
  private enter(user: User): void {
    this.auth.checkUserHasProfile(user.uid).subscribe({
      next: (hasProfile) => {
        this.isLoading = false;
        if (hasProfile) {
          this.router.navigateByUrl(afterLogin());
        } else {
          this.router.navigate(['/complete-profile']);
        }
      },
      // profil sa nedal overiť: prihlásený už je, chýbajúci profil si appka vypýta neskôr
      error: () => {
        this.isLoading = false;
        this.router.navigateByUrl(afterLogin());
      }
    });
  }
}