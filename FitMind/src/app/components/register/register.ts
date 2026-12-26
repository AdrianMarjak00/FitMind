import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';

import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCheckboxModule } from '@angular/material/checkbox';

import { sendEmailVerification, ActionCodeSettings, User } from '@angular/fire/auth';

import { AuthService } from '../../services/auth.service';
import { UserFitnessService } from '../../services/user-fitness.service';
import { UserProfile } from '../../models/user-profile.interface';
import { authError, bmiText, checkBody, checkPerson, cleanProfile, isEmail } from '../../services/account-check';

@Component({
  selector: 'app-register',
  standalone: true,
  templateUrl: './register.html',
  styleUrls: ['./register.scss'],
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatButtonModule,
    MatInputModule,
    MatSelectModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatCheckboxModule
  ]
})
export class RegisterComponent {

  email = '';
  password = '';
  confirmPassword = '';

  hidePassword = true;
  hideConfirmPassword = true;

  currentStep = 1;
  isLoading = false;
  errorMsg = '';

  gdprConsent = false;
  private created?: User;

  profile: Partial<UserProfile> = {
    firstName: '',
    lastName: '',
    age: 25,
    gender: 'male',
    height: 170,
    currentWeight: 70,
    targetWeight: 65,
    fitnessGoal: 'maintain',
    activityLevel: 'moderate'
  };

  constructor(
    private auth: AuthService,
    private userFitnessService: UserFitnessService,
    private router: Router
  ) {}

  // =========================
  // STEP NAVIGATION
  // =========================

  nextStep(): void {
    this.errorMsg = '';

    if (!this.validateCurrentStep()) {
      return;
    }

    if (this.currentStep < 3) {
      this.currentStep++;
    }
  }

  previousStep(): void {
    this.errorMsg = '';
    if (this.currentStep > 1) {
      this.currentStep--;
    }
  }

  // =========================
  // VALIDATION
  // =========================

  private validateCurrentStep(): boolean {
    this.errorMsg = this.stepError();
    return !this.errorMsg;
  }

  private stepError(): string {
    if (this.currentStep === 1) {
      if (!this.profile.firstName?.trim() || !this.profile.lastName?.trim()) return checkPerson(this.profile);
      if (!this.email.trim()) return 'Zadaj e-mail.';
      if (!isEmail(this.email)) return 'E-mail nemá správny tvar, napríklad jana@priklad.sk.';
      if (this.password.length < 8) return 'Heslo musí mať aspoň 8 znakov.';
      if (this.password !== this.confirmPassword) return 'Heslá sa nezhodujú.';
      return checkPerson(this.profile);
    }
    if (this.currentStep === 2) return checkBody(this.profile);
    if (!this.profile.fitnessGoal || !this.profile.activityLevel) return 'Vyber cieľ a úroveň aktivity.';
    return this.gdprConsent ? '' : 'Bez súhlasu so spracovaním údajov o zdraví ti účet nemôžeme založiť.';
  }

  calculateBMI(): string {
    return bmiText(this.profile);
  }

  // =========================
  // REGISTER
  // =========================

  register(): void {
    // Enter v prvých krokoch pokračuje ďalej, účet sa zakladá až v poslednom
    if (this.currentStep < 3) return this.nextStep();
    if (this.isLoading || !this.validateCurrentStep()) return;

    this.isLoading = true;
    // účet už mohol vzniknúť a zlyhať len uloženie profilu, vtedy sa skúša iba to
    if (this.created) return this.saveProfile(this.created);

    this.auth.register(this.email.trim(), this.password).subscribe({
      next: user => {
        this.created = user;
        this.saveProfile(user);
      },
      error: err => {
        this.isLoading = false;
        this.errorMsg = authError(err, 'Účet sa nepodarilo vytvoriť. Skús to znova.');
      }
    });
  }

  private saveProfile(user: User): void {
    const now = new Date();
    this.userFitnessService.createUserProfile({
      userId: user.uid, email: (user.email || this.email).trim().toLowerCase(), ...cleanProfile(this.profile),
      medicalConditions: [], healthConsentAt: now, createdAt: now, updatedAt: now
    }).subscribe({
      next: () => {
        const settings: ActionCodeSettings = { url: 'https://fit-mind.sk/dashboard', handleCodeInApp: false };
        // e-mail sa dá poslať znova z Prehľadu, registráciu preto nezdržuje
        sendEmailVerification(user, settings).catch(err => console.warn('Overovací e-mail sa neodoslal:', err?.code));
        this.isLoading = false;
        this.router.navigate(['/dashboard']);
      },
      error: () => {
        this.isLoading = false;
        this.errorMsg = 'Účet je vytvorený, len profil sa nepodarilo uložiť. Skús to znova.';
      }
    });
  }
}
