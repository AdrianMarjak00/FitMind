import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

export interface ConfirmOptions { title: string; text?: string; action: string; }

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    @if (data.text) { <mat-dialog-content>{{ data.text }}</mat-dialog-content> }
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="false">Zrušiť</button>
      <button mat-flat-button class="danger-btn" [mat-dialog-close]="true">{{ data.action }}</button>
    </mat-dialog-actions>
  `
})
export class ConfirmDialog {
  readonly data = inject<ConfirmOptions>(MAT_DIALOG_DATA);
}
