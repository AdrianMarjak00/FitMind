import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';

import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCheckboxModule } from '@angular/material/checkbox';

import { AuthService } from '../../services/auth.service';
import { UserFitnessService } from '../../services/user-fitness.service';
import { UserProfile } from '../../models/user-profile.interface';
import { bmiText, checkBody, checkPerson, cleanProfile } from '../../services/account-check';

@Component({
  selector: 'app-complete-profile',
  standalone: true,
  templateUrl: './complete-profile.html',
  styleUrls: ['./complete-profile.scss'],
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
export class CompleteProfileComponent implements OnInit, OnDestroy {
  currentStep = 1;
  isLoading = false;
  errorMsg = '';

  userEmail = '';
  userId = '';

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

  medicalConditionsText = '';
  consent = false;

  constructor(
    private auth: AuthService,
    private userFitnessService: UserFitnessService,
    private router: Router
  ) {}

  private account?: Subscription;

  ngOnDestroy(): void { this.account?.unsubscribe(); }

  ngOnInit(): void {
    this.account = this.auth.getCurrentUser().subscribe(user => {
      if (!user) {
        this.router.navigate(['/login']);
        return;
      }
      this.userId = user.uid;
      this.userEmail = user.email || '';
      // kto už profil má, sem prišiel omylom a vyplnením by si ho prepísal
      this.auth.checkUserHasProfile(user.uid).subscribe({ next: has => { if (has && !this.isLoading) this.router.navigate(['/dashboard']); }, error: () => undefined });

      // Predvyplň meno ak je dostupné z Google/Apple
      if (user.displayName) {
        const nameParts = user.displayName.split(' ');
        this.profile.firstName = nameParts[0] || '';
        this.profile.lastName = nameParts.slice(1).join(' ') || '';
      }
    });
  }

  nextStep(): void {
    this.errorMsg = checkPerson(this.profile) || checkBody(this.profile);
    if (!this.errorMsg) this.currentStep = 2;
  }

  previousStep(): void {
    this.errorMsg = '';
    this.currentStep = 1;
  }

  calculateBMI(): string {
    return bmiText(this.profile);
  }

  saveProfile(): void {
    if (this.currentStep < 2) return this.nextStep();
    this.errorMsg = checkPerson(this.profile) || checkBody(this.profile)
      || (this.consent ? '' : 'Bez súhlasu so spracovaním údajov o zdraví nemôžeme profil uložiť.');
    if (this.errorMsg || this.isLoading) return;

    this.isLoading = true;
    const now = new Date();
    this.userFitnessService.createUserProfile({
      userId: this.userId, email: this.userEmail.toLowerCase(), ...cleanProfile(this.profile),
      medicalConditions: this.medicalConditionsText.split(',').map(v => v.trim()).filter(Boolean),
      healthConsentAt: now, createdAt: now, updatedAt: now
    }).subscribe({
      next: () => {
        this.isLoading = false;
        this.router.navigate(['/dashboard']);
      },
      error: () => {
        this.isLoading = false;
        this.errorMsg = 'Chyba pri ukladaní profilu. Skús to znova.';
      }
    });
  }
}
