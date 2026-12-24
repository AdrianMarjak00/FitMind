import { AfterViewInit, Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { productCode } from '../../ai/barcode';
import { FoodChoice } from '../../ai/food-search';
import { FoodLookupService } from '../../services/food-lookup.service';

/** Výsledok: výrobok, alebo len kód, ktorý zatiaľ nikto nepozná (hodnoty opíše používateľ z obalu). */
export interface ScanResult { code: string; food: FoodChoice | null; }

interface Detector { detect(source: CanvasImageSource | Blob): Promise<Array<{ rawValue: string }>>; }
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'qr_code', 'data_matrix'];

const AIM = 'Namier na čiarový alebo QR kód.';
const LINK = 'Tento QR kód je len odkaz, výrobok v ňom nie je. Namier na čiarový kód.';

/**
 * Čítačka kódov: v Chrome a na Androide použije zabudovanú, inde (iPhone, Firefox)
 * dotiahne ZXing vo WebAssembly z nášho servera. Obraz z kamery neopúšťa zariadenie.
 */
async function createDetector(): Promise<Detector> {
  const Native = (globalThis as any).BarcodeDetector;
  if (Native) {
    const supported: string[] = await Native.getSupportedFormats().catch(() => []);
    if (supported.includes('ean_13')) return new Native({ formats: FORMATS.filter(f => supported.includes(f)) });
  }
  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => path.endsWith('.wasm') ? new URL('vendor/' + path, document.baseURI).href : prefix + path } });
  return new BarcodeDetector({ formats: FORMATS as any });
}

@Component({
  selector: 'app-scanner',
  standalone: true,
  imports: [FormsModule, MatDialogModule, MatIconModule],
  template: `
    <header>
      <h2 mat-dialog-title>Naskenuj obal</h2>
      <button type="button" class="round" mat-dialog-close aria-label="Zavrieť skener"><mat-icon aria-hidden="true">close</mat-icon></button>
    </header>

    <div class="view" [class.is-off]="state() === 'nocamera' || state() === 'denied'">
      <video #video playsinline muted aria-hidden="true"></video>
      @if (state() === 'nocamera' || state() === 'denied') {
        <p class="off">
          <mat-icon aria-hidden="true">no_photography</mat-icon>
          {{ state() === 'denied'
            ? 'Kamera je zakázaná. Povoľ ju pre túto stránku v nastaveniach prehliadača alebo použi fotku či číslo.'
            : 'Kameru sa nepodarilo spustiť. Vyber fotku kódu alebo opíš číslo pod čiarami.' }}
        </p>
      } @else {
        <span class="frame" [class.is-hit]="state() === 'searching'" aria-hidden="true"><i></i></span>
      }
      @if (hasTorch()) {
        <button type="button" class="round torch" (click)="toggleTorch()" [attr.aria-pressed]="torch()" aria-label="Svetlo">
          <mat-icon aria-hidden="true">{{ torch() ? 'flash_on' : 'flash_off' }}</mat-icon>
        </button>
      }
    </div>

    <p class="status" role="status" [class.is-empty]="!message()">{{ message() }}</p>

    <form (ngSubmit)="submitCode()">
      <input type="text" inputmode="numeric" autocomplete="off" name="code" placeholder="Číslo pod čiarami" aria-label="Číslo pod čiarovým kódom" [(ngModel)]="typed">
      <button type="submit" [disabled]="!typed.trim() || state() === 'searching'">Hľadať</button>
      <label class="photo">
        <mat-icon aria-hidden="true">photo_camera</mat-icon><span>Fotka</span>
        <input type="file" accept="image/*" class="visually-hidden" (change)="fromPhoto($event)">
      </label>
    </form>
    <p class="source">Údaje o výrobkoch: <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>. Obraz z kamery sa nikam neposiela.</p>
  `,
  styleUrl: './scanner.scss'
})
export class Scanner implements AfterViewInit, OnDestroy {
  private lookup = inject(FoodLookupService);
  private ref = inject(MatDialogRef<Scanner, ScanResult>);
  private userId: string = inject(MAT_DIALOG_DATA).userId;
  private video = viewChild.required<ElementRef<HTMLVideoElement>>('video');

  state = signal<'starting' | 'scanning' | 'searching' | 'denied' | 'nocamera'>('starting');
  message = signal('Spúšťam kameru…');
  hasTorch = signal(false);
  torch = signal(false);
  typed = '';

  private stream: MediaStream | null = null;
  private detector: Promise<Detector> | null = null;
  private timer = 0;
  private closed = false;
  private ignored = '';
  private looking = false;
  /** snímky po sebe, ktoré čítačka nezvládla */
  private misses = 0;
  /** číslo aktuálneho čítania; staršie, čo ešte čaká na snímku, sa podľa neho samo skončí */
  private run = 0;
  private linkSeen = 0;

  async ngAfterViewInit(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) return this.noCamera('nocamera');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      if (this.closed) return this.stopCamera();
      const video = this.video().nativeElement;
      video.srcObject = this.stream;
      await video.play();
      const caps = this.stream.getVideoTracks()[0].getCapabilities?.() as any;
      this.hasTorch.set(!!caps?.torch);
      this.resume();
    } catch (err: any) {
      this.noCamera(err?.name === 'NotAllowedError' ? 'denied' : 'nocamera');
    }
  }

  ngOnDestroy(): void {
    this.closed = true;
    clearTimeout(this.timer);
    this.stopCamera();
  }

  async toggleTorch(): Promise<void> {
    if (!this.stream) return;
    const on = !this.torch();
    try {
      await this.stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on } as any] });
      this.torch.set(on);
    } catch { this.hasTorch.set(false); }
  }

  submitCode(): void {
    const code = productCode(this.typed);
    if (code) this.find(code);
    else this.message.set('Toto číslo nesedí. Opíš všetky číslice pod čiarami, býva ich 8, 12 alebo 13.');
  }

  async fromPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.message.set('Čítam kód z fotky…');
    try {
      const image = await createImageBitmap(file);
      const codes = await (await this.getDetector()).detect(image);
      const code = codes.map(c => productCode(c.rawValue)).find(Boolean);
      if (code) return void this.find(code);
      this.message.set('Na fotke som kód výrobku nenašiel. Odfoť ho zblízka a rovno.');
    } catch {
      this.message.set('Fotku sa nepodarilo prečítať. Skús inú alebo opíš číslo.');
    }
  }

  private getDetector(): Promise<Detector> {
    this.detector ??= createDetector().catch(err => { this.detector = null; throw err; });
    return this.detector;
  }

  private resume(message = AIM): void {
    this.message.set(message);
    if (!this.stream) return;
    this.state.set('scanning');
    clearTimeout(this.timer);
    this.tick(++this.run);
  }

  private async tick(run: number): Promise<void> {
    const over = () => this.closed || run !== this.run || this.state() !== 'scanning';
    if (over()) return;
    const video = this.video().nativeElement;
    try {
      if (video.readyState >= 2) {
        const found = await (await this.getDetector()).detect(video);
        // medzitým mohla začať hľadať fotka alebo opísané číslo
        if (over()) return;
        this.misses = 0;
        const code = found.map(f => productCode(f.rawValue)).find(c => c && c !== this.ignored);
        if (code) { navigator.vibrate?.(60); return void this.find(code); }
        if (found.length && !found.some(f => productCode(f.rawValue))) {
          this.linkSeen = Date.now();
          this.message.set(LINK);
        } else if (this.message() === LINK && Date.now() - this.linkSeen > 1500) {
          this.message.set(AIM);
        }
      }
    } catch (err) {
      console.warn('[skener]', err);
      // jedna zlá snímka nevadí, vypne sa až keď čítačka nefunguje vôbec
      if (over()) return;
      if (++this.misses >= 8) return this.noCamera('nocamera', 'Čítačku kódov sa nepodarilo načítať. Opíš číslo pod čiarami.');
    }
    this.timer = window.setTimeout(() => this.tick(run), 140);
  }

  private async find(code: string): Promise<void> {
    if (this.looking) return;
    this.looking = true;
    this.state.set('searching');
    this.message.set(`Hľadám výrobok ${code}…`);
    try {
      const food = await this.lookup.byCode(this.userId, code);
      if (!this.closed) this.ref.close({ code, food });
    } catch {
      this.looking = false;
      if (this.closed) return;
      this.ignored = code;
      this.typed = code;
      if (this.stream) this.resume('Bez internetu tento výrobok nenájdem. Skontroluj pripojenie a ťukni na Hľadať.');
      else { this.state.set('nocamera'); this.message.set('Bez internetu tento výrobok nenájdem. Skontroluj pripojenie a skús to znova.'); }
    }
  }

  private noCamera(state: 'denied' | 'nocamera', message = ''): void {
    this.stopCamera();
    this.state.set(state);
    this.message.set(message);
  }

  private stopCamera(): void {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.hasTorch.set(false);
    this.torch.set(false);
  }
}
