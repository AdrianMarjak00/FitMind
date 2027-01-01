import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Clip } from '../../moves/clips';
import { GEAR_NAMES, Lang, WORDS } from '../../moves/words';
import { MoveDemo } from './move-demo';
import { UI } from './ui-text';

export interface MoveDialogData { clips: Clip[]; lang: Lang; }

/** Okno s ukážkou. Keď má cvik viac verzií (klik aj bench press), prepína sa medzi nimi hore. */
@Component({
  selector: 'app-move-dialog',
  standalone: true,
  imports: [MatDialogModule, MatIconModule, MoveDemo],
  template: `
    <header>
      <h2 mat-dialog-title>{{ words(clip()).name }}</h2>
      <button type="button" class="close" mat-dialog-close [attr.aria-label]="ui.close"><mat-icon aria-hidden="true">close</mat-icon></button>
    </header>
    <mat-dialog-content>
      @if (data.clips.length > 1) {
      <div class="versions" role="group" [attr.aria-label]="ui.variant">
        @for (c of data.clips; track c.id) {
        <button type="button" [class.active]="c === clip()" [attr.aria-pressed]="c === clip()" (click)="clip.set(c)">{{ words(c).name }}<small>{{ gear(c) }}</small></button>
        }
      </div>
      }
      <app-move-demo [clip]="clip()" [lang]="data.lang"></app-move-demo>
    </mat-dialog-content>
  `,
  styleUrl: './move-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MoveDialog {
  protected readonly data = inject<MoveDialogData>(MAT_DIALOG_DATA);
  protected readonly ui = UI[this.data.lang];
  protected readonly clip = signal(this.data.clips[0]);
  protected words(c: Clip) { return WORDS[c.id][this.data.lang]; }
  protected gear(c: Clip): string { return GEAR_NAMES[c.gear][this.data.lang]; }
}

export function openMoves(dialog: MatDialog, clips: Clip[], lang: Lang = 'sk'): void {
  if (clips.length) dialog.open(MoveDialog, { data: { clips, lang }, panelClass: 'move-dialog', width: '560px', maxWidth: '100vw', maxHeight: 'calc(100dvh - 24px)', autoFocus: 'dialog' });
}
