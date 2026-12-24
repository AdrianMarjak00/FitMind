import { Component } from '@angular/core';
import { leaveDemo } from '../../demo/demo-mode';

/** Pásik v ukážke: povie, že údaje sú vymyslené, a ponúkne vlastný účet. */
@Component({
  selector: 'app-demo-bar',
  standalone: true,
  template: `
    <aside class="demo-bar" aria-label="Ukážka appky">
      <p><b>Ukážka</b><span> s vymyslenými údajmi. Skús čokoľvek, nič sa neuloží.</span></p>
      <div class="demo-bar__actions">
        <button type="button" class="link" (click)="leave('/')">Zavrieť</button>
        <button type="button" class="cta" (click)="leave('/register')">Založiť účet</button>
      </div>
    </aside>
  `,
  styles: [`
    .demo-bar {
      box-sizing: border-box;
      height: 56px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px 24px;
      padding: 6px max(16px, env(safe-area-inset-right)) 6px max(16px, env(safe-area-inset-left));
      background: var(--fm-surface-2);
      border-bottom: 1px solid var(--fm-border);
      color: var(--fm-text-soft);
      font-size: 0.875rem;
    }
    p { margin: 0; }
    b { color: var(--fm-text); font-weight: 600; }
    .demo-bar__actions { display: flex; align-items: center; gap: 4px; flex: none; }
    button {
      min-height: 44px;
      padding: 0 12px;
      border: 0;
      background: none;
      color: var(--fm-text-soft);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .cta { color: var(--fm-primary); }
    @media (hover: hover) { button:hover { color: var(--fm-text); } }
    @media (max-width: 639px) {
      .demo-bar { justify-content: space-between; }
      p span { display: none; }
    }
  `]
})
export class DemoBar {
  readonly leave = leaveDemo;
}
