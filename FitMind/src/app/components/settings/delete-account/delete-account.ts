import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { AuthService } from '../../../services/auth.service';
import { FitDataService } from '../../../services/fit-data.service';

const MESSAGES: Record<string, string> = {
  'auth/wrong-password': 'Heslo nesedí. Skús ho napísať znova.',
  'auth/invalid-credential': 'Heslo nesedí. Skús ho napísať znova.',
  'auth/too-many-requests': 'Priveľa pokusov. Počkaj pár minút a skús to znova.',
  'auth/popup-closed-by-user': 'Okno na overenie sa zavrelo. Účet ostal, nič sa nezmazalo.',
  'auth/network-request-failed': 'Bez internetu sa účet nedá zmazať. Skontroluj pripojenie.'
};

const PASSWORD = ['auth/wrong-password', 'auth/invalid-credential'];
const HALFWAY = 'Údaje sme už začali mazať, ale účet ešte existuje. Dokonči to tlačidlom Zmazať natrvalo alebo napíš na fitmind.supp@gmail.com.';

/** Zmazanie účtu aj so všetkými údajmi. Vyžaduje ho App Store, Google Play aj GDPR. */
@Component({
  selector: 'app-delete-account',
  standalone: true,
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Zmazať účet?</h2>
    <form (ngSubmit)="remove()">
      <mat-dialog-content>
        <p>Zmažeme profil, celý denník aj rozhovory s trénerom. Nedá sa to vrátiť, preto si údaje najprv stiahni, ak ich chceš mať.</p>
        @if (needsPassword) {
          <mat-form-field appearance="outline">
            <mat-label>Tvoje heslo</mat-label>
            <input matInput type="password" name="password" autocomplete="current-password" required [(ngModel)]="password">
          </mat-form-field>
        } @else {
          <p>Otvorí sa okno, v ktorom sa ešte raz prihlásiš.</p>
        }
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="busy()">{{ started() ? 'Zavrieť' : 'Nechať účet' }}</button>
        <button mat-flat-button class="danger-btn" type="submit" [disabled]="busy() || (needsPassword && !password)">
          {{ busy() ? 'Mažem…' : 'Zmazať natrvalo' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: [`
    p { margin: 0 0 16px; line-height: 1.55; }
    .error { color: var(--fm-danger); margin: 8px 0 0; }
  `]
})
export class DeleteAccount {
  private auth = inject(AuthService);
  private data = inject(FitDataService);
  private ref = inject(MatDialogRef<DeleteAccount>);

  readonly needsPassword = this.auth.needsPassword();
  password = '';
  busy = signal(false);
  error = signal('');
  /** Mazanie údajov sa už začalo. Údaje sa mažú pred účtom, lebo po zmazaní účtu by na ne nikto nemal právo. Ostáva zapnuté aj pri ďalšom pokuse. */
  started = signal(false);

  async remove(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.ref.disableClose = true;
    try {
      await this.auth.deleteAccount(this.password, uid => {
        this.started.set(true);
        return this.data.deleteAllData(uid);
      });
      this.ref.close(true);
    } catch (err: any) {
      console.error('Zmazanie účtu zlyhalo:', err);
      const halfway = this.started() && !PASSWORD.includes(err?.code);
      this.error.set(halfway ? HALFWAY + (err?.code === 'auth/too-many-requests' ? ' Bolo priveľa pokusov, preto chvíľu počkaj.' : '') : MESSAGES[err?.code] || 'Účet sa nepodarilo zmazať celý. Skús to znova alebo napíš na fitmind.supp@gmail.com.');
      this.ref.disableClose = false;
      this.busy.set(false);
    }
  }
}
