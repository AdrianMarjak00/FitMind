import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { picture } from '../../game/art';

/** Obrázok jedla zo zbierky. Kresby sú naše vlastné konštanty, nič od používateľa. */
@Component({
  selector: 'app-food-pic',
  standalone: true,
  template: `<span [innerHTML]="svg()"></span>`,
  styles: [`:host, span { display: block; } :host ::ng-deep svg { display: block; width: 100%; height: auto; }`],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FoodPic {
  private clean = inject(DomSanitizer);
  readonly food = input.required<string>();
  protected svg = computed(() => this.clean.bypassSecurityTrustHtml(picture(this.food())));
}
