import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog } from '@angular/material/dialog';
import { Observable, map } from 'rxjs';
import { ConfirmDialog, ConfirmOptions } from '../Shared/confirm-dialog/confirm-dialog';

/** Jedno miesto pre krátke správy a potvrdenia. Nahrádza alert() a confirm() prehliadača. */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private snackBar = inject(MatSnackBar);
  private dialog = inject(MatDialog);

  ok(message: string): void {
    this.snackBar.open(message, undefined, { duration: Math.max(3000, message.length * 60), panelClass: 'snackbar-success' });
  }

  error(message: string): void {
    this.snackBar.open(message, 'Zavrieť', { duration: 7000, panelClass: 'snackbar-error', politeness: 'assertive' });
  }

  confirm(options: ConfirmOptions): Observable<boolean> {
    return this.dialog.open(ConfirmDialog, { data: options, width: '420px', maxWidth: 'calc(100vw - 32px)', autoFocus: 'first-tabbable' })
      .afterClosed().pipe(map(result => result === true));
  }
}
