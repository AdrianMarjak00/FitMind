import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subscription, defer, forkJoin, from, of, switchMap } from 'rxjs';

// Material importy
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDividerModule } from '@angular/material/divider';
import { MatTabsModule } from '@angular/material/tabs';

import { MatDialog } from '@angular/material/dialog';
import { InstallCard } from '../../Shared/install-card/install-card';
import { GameService } from '../../services/game.service';
import { SoundService } from '../../services/sound.service';
import { FitDataService } from '../../services/fit-data.service';
import { bmiText, checkBody, checkPerson, cleanProfile } from '../../services/account-check';
import { isNativeApp } from '../../services/native';
import { NotifyService } from '../../services/notify.service';
import { DeleteAccount } from './delete-account/delete-account';
import { AuthService } from '../../services/auth.service';
import { UserFitnessService } from '../../services/user-fitness.service';
import { PaymentService, SubscriptionStatus } from '../../services/payment.service';
import { UserProfile } from '../../models/user-profile.interface';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    FormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatDividerModule,
    MatTabsModule,
    InstallCard
  ],
  templateUrl: './settings.html',
  styleUrl: './settings.scss'
})
export class SettingsComponent implements OnInit, OnDestroy {
  // Loading states
  isLoading = true;
  isSaving = false;
  isUploadingImage = false;
  isExporting = false;
  /** Profil sa nenačítal: formulár sa neukáže, aby predvyplnené hodnoty neprepísali skutočné. */
  loadFailed = false;
  private savedWeight = 0;

  // User data
  userId: string | null = null;
  userEmail: string = '';

  // Profile data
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

  profileImageUrl: string | null = null;

  // Subscription data
  subscription: SubscriptionStatus | null = null;
  readonly paymentsEnabled = environment.paymentsEnabled;

  private authSubscription?: Subscription;

  protected game = inject(GameService);
  protected sound = inject(SoundService);

  constructor(
    private authService: AuthService,
    private userFitnessService: UserFitnessService,
    private paymentService: PaymentService,
    private notify: NotifyService,
    private dialog: MatDialog,
    private data: FitDataService,
    private router: Router,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.authSubscription = this.authService.getCurrentUser().subscribe(user => {
      if (user) {
        this.userId = user.uid;
        this.userEmail = user.email || '';
        this.loadUserProfile();
        this.loadSubscriptionStatus();
      } else {
        this.router.navigate(['/login']);
      }
    });
  }

  ngOnDestroy(): void {
    this.authSubscription?.unsubscribe();
  }

  loadUserProfile(): void {
    if (!this.userId) return;

    this.isLoading = true;
    this.loadFailed = false;
    forkJoin([
      this.userFitnessService.getUserProfile(this.userId),
      // platí posledné váženie z denníka, nie váha z registrácie
      from(this.data.getEntries(this.userId, 'weight', 3650, 1).catch(() => []))
    ]).subscribe({
      next: ([profile, weights]) => {
        const latest = Number(weights[0]?.weight) || 0;
        if (profile) {
          this.profile = {
            firstName: profile.firstName || '',
            lastName: profile.lastName || '',
            // čo v profile chýba, ostane prázdne: vymyslené číslo by sa uložilo ako skutočné
            age: profile.age || undefined,
            gender: profile.gender || undefined,
            height: profile.height || undefined,
            currentWeight: latest || profile.currentWeight || undefined,
            targetWeight: profile.targetWeight || undefined,
            fitnessGoal: profile.fitnessGoal || 'maintain',
            activityLevel: profile.activityLevel || 'moderate'
          };
          this.savedWeight = Number(this.profile.currentWeight);
          this.profileImageUrl = (profile as any).profileImageUrl || null;
        }
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error loading profile:', err);
        this.isLoading = false;
        this.loadFailed = true;
      }
    });
  }

  loadSubscriptionStatus(): void {
    if (!this.userId) return;

    this.paymentService.getPaymentStatus(this.userId).subscribe({
      next: (response) => {
        this.subscription = response.subscription;
      },
      error: (err) => {
        console.error('Error loading subscription:', err);
      }
    });
  }

  saveProfile(): void {
    if (!this.userId || this.loadFailed || this.isSaving) return;

    const problem = checkPerson(this.profile) || checkBody(this.profile);
    if (problem) return this.showMessage(problem, true);

    this.isSaving = true;
    const uid = this.userId, profile = cleanProfile(this.profile);
    // nová váha je zároveň nové váženie, inak by Prehľad ďalej ukazoval starú
    const weighed = profile.currentWeight === this.savedWeight ? of('') : defer(() => this.data.addEntry(uid, 'weight', { weight: profile.currentWeight }));

    this.userFitnessService.updateProfile(uid, profile).pipe(switchMap(() => weighed)).subscribe({
      next: () => {
        this.isSaving = false;
        this.savedWeight = profile.currentWeight;
        this.showMessage('Profil je uložený.');
      },
      error: (err) => {
        console.error('Error saving profile:', err);
        this.isSaving = false;
        this.showMessage('Profil sa nepodarilo uložiť. Skús to znova.', true);
      }
    });
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    input.value = ''; // tá istá fotka sa dá vybrať aj druhýkrát

    // Validácia veľkosti (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      this.showMessage('Fotka je väčšia ako 5 MB. Vyber menšiu.', true);
      return;
    }

    // Validácia typu
    if (!file.type.startsWith('image/')) {
      this.showMessage('Vyber súbor s obrázkom.', true);
      return;
    }

    this.uploadImage(file);
  }

  uploadImage(file: File): void {
    this.isUploadingImage = true;

    // Konverzia na base64 a uloženie do Firebase
    const failed = () => {
      this.isUploadingImage = false;
      this.showMessage('Túto fotku neviem otvoriť. Vyber JPG alebo PNG.', true);
    };
    const reader = new FileReader();
    reader.onerror = failed;
    reader.onload = () => {
      const base64 = reader.result as string;

      // Komprimácia obrázka cez canvas
      const img = new Image();
      img.onerror = failed;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSize = 200;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxSize) {
            height *= maxSize / width;
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width *= maxSize / height;
            height = maxSize;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.8);
        const before = this.profileImageUrl;
        this.profileImageUrl = compressedBase64;

        // Ulož do Firebase
        if (this.userId) {
          this.userFitnessService.updateProfile(this.userId, {
            profileImageUrl: compressedBase64
          } as any).subscribe({
            next: () => {
              this.isUploadingImage = false;
              this.showMessage('Fotka je uložená.');
            },
            error: () => {
              this.isUploadingImage = false;
              this.profileImageUrl = before;
              this.showMessage('Fotku sa nepodarilo nahrať. Skús to znova.', true);
            }
          });
        }
      };
      img.src = base64;
    };
    reader.readAsDataURL(file);
  }

  removeProfileImage(): void {
    if (!this.userId) return;

    const before = this.profileImageUrl;
    this.profileImageUrl = null;
    this.userFitnessService.updateProfile(this.userId, {
      profileImageUrl: null
    } as any).subscribe({
      next: () => {
        this.showMessage('Fotka je odstránená.');
      },
      error: () => {
        this.profileImageUrl = before;
        this.showMessage('Fotku sa nepodarilo odstrániť. Skús to znova.', true);
      }
    });
  }

  manageSubscription(): void {
    this.paymentService.getCustomerPortalUrl().subscribe({
      next: (response) => {
        window.location.href = response.url;
      },
      error: (err) => {
        console.error('Error opening portal:', err);
        if (err.status === 404) {
          this.showMessage('Najprv si aktivuj predplatné', true);
          this.router.navigate(['/training']);
        } else {
          this.showMessage('Chyba pri otváraní správy predplatného', true);
        }
      }
    });
  }

  upgradePlan(): void {
    this.router.navigate(['/training']);
  }

  logout(): void {
    this.authService.logout().subscribe({
      next: () => {
        this.router.navigate(['/login']);
      },
      error: (err) => {
        console.error('Logout error:', err);
      }
    });
  }

  /** Stiahne profil, denník aj rozhovory ako súbor JSON. */
  async exportData(): Promise<void> {
    if (!this.userId || this.isExporting) return;
    this.isExporting = true;
    try {
      const json = JSON.stringify(await this.data.exportAll(this.userId), null, 2);
      const name = `fitmind-${new Date().toISOString().slice(0, 10)}.json`;
      const file = new File([json], name, { type: 'application/json' });
      // natívna appka súbory nesťahuje, ponúkne ich cez Zdieľať
      if (isNativeApp && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') this.notify.error(navigator.onLine === false ? 'Na stiahnutie údajov treba internet.' : 'Údaje sa nepodarilo stiahnuť. Skús to znova.');
    } finally {
      this.isExporting = false;
    }
  }

  openDeleteAccount(): void {
    this.dialog.open(DeleteAccount, { width: '460px', maxWidth: 'calc(100vw - 32px)' }).afterClosed().subscribe(done => {
      if (done) this.authService.forgetDevice().finally(() => location.assign('/'));
    });
  }

  // Helpers
  getPlanName(): string {
    if (!this.subscription || this.subscription.status !== 'active') {
      return 'Bezplatný';
    }
    const names: Record<string, string> = {
      'free': 'Bezplatný',
      'basic': 'Štartovací plán',
      'pro': 'Progresívny Split'
    };
    return names[this.subscription.plan_type] || 'Bezplatný';
  }

  isPaidPlan(): boolean {
    return this.subscription?.status === 'active' &&
           (this.subscription?.plan_type === 'basic' || this.subscription?.plan_type === 'pro');
  }

  calculateBMI(): string {
    return bmiText(this.profile);
  }

  getBMICategory(): string {
    const bmi = parseFloat(this.calculateBMI().replace(',', '.'));
    if (isNaN(bmi)) return '';
    if (bmi < 18.5) return 'Podváha';
    if (bmi < 25) return 'Normálna váha';
    if (bmi < 30) return 'Nadváha';
    return 'Obezita';
  }

  private showMessage(message: string, isError = false): void {
    if (isError) this.notify.error(message);
    else this.notify.ok(message);
  }
}
