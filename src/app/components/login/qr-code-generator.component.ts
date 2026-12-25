import { ChangeDetectorRef, Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { toDataURL, toString } from 'qrcode';

@Component({
  selector: 'app-qr-code-generator',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="qr-generator" aria-labelledby="qr-generator-title">
      <h2 id="qr-generator-title">QR Code Generator</h2>
      <form (ngSubmit)="generate()" novalidate>
        <label for="qr-url">Destination URL</label>
        <input id="qr-url" name="qrUrl" type="url" [(ngModel)]="url"
          (ngModelChange)="clearResult()" placeholder="https://example.com"
          [disabled]="generating" [attr.aria-invalid]="error ? 'true' : null"
          aria-describedby="qr-url-help qr-error">
        <small id="qr-url-help">Use a complete https:// or http:// URL.</small>
        <button type="submit" [disabled]="generating">
          {{ generating ? 'Generating...' : 'Generate QR Code' }}
        </button>
      </form>
      <p id="qr-error" class="qr-error" role="alert">{{ error }}</p>
      <div *ngIf="imageUrl" class="qr-result">
        <img [src]="imageUrl" alt="QR code for the destination URL" width="320" height="320">
        <a class="qr-download" [href]="downloadUrl" download="qr-code.png">Download QR Code</a>
      </div>
    </section>
  `,
  styles: [`
    .qr-generator { max-width: 640px; padding: 24px 0; }
    h2 { color: #202a34; font-size: 21px; margin: 0 0 12px; }
    p, small { color: #687581; line-height: 1.5; }
    form { display: grid; gap: 10px; }
    label { color: #202a34; font-size: 13px; font-weight: 650; }
    input { border: 1px solid #cbd5e1; border-radius: 6px; font: inherit; min-width: 0; padding: 12px; width: 100%; box-sizing: border-box; }
    button, .qr-download { background: #16466b; border: 1px solid #16466b; border-radius: 6px; color: #fff; cursor: pointer; font: inherit; padding: 10px 16px; text-decoration: none; width: fit-content; }
    button:disabled { cursor: wait; opacity: .65; }
    input:focus-visible, button:focus-visible, a:focus-visible { outline: 2px solid #2563eb; outline-offset: 3px; }
    .qr-error { color: #b91c1c; }
    .qr-result { align-items: start; display: grid; gap: 14px; }
    img { background: #fff; height: auto; max-width: 100%; width: 320px; }
  `]
})
export class QrCodeGeneratorComponent {
  url = '';
  destinationUrl = '';
  imageUrl = '';
  downloadUrl = '';
  error = '';
  generating = false;

  constructor(private cdr: ChangeDetectorRef) {}

  clearResult(): void {
    this.destinationUrl = '';
    this.imageUrl = '';
    this.downloadUrl = '';
    this.error = '';
  }

  async generate(): Promise<void> {
    if (this.generating) return;
    this.clearResult();
    const destination = this.url.trim();
    try {
      const parsed = new URL(destination);
      if (!['http:', 'https:'].includes(parsed.protocol) || !/^https?:\/\//i.test(destination)) {
        throw new Error('Invalid web URL');
      }
    } catch {
      this.error = 'Enter a valid web URL starting with https:// or http://.';
      return;
    }

    this.generating = true;
    try {
      const options = { errorCorrectionLevel: 'M' as const, margin: 4, width: 320 };
      const [svg, png] = await Promise.all([
        toString(destination, { ...options, type: 'svg' }),
        toDataURL(destination, options)
      ]);
      this.imageUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      this.downloadUrl = png;
      this.destinationUrl = destination;
    } catch {
      this.error = 'Unable to generate the QR code. Try a shorter URL.';
    } finally {
      this.generating = false;
      this.cdr.markForCheck();
    }
  }
}
