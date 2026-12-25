import { TestBed } from '@angular/core/testing';
import jsQR from 'jsqr';
import { QrCodeGeneratorComponent } from './qr-code-generator.component';

function scanSvg(imageUrl: string): string | undefined {
  const svg = decodeURIComponent(imageUrl.slice(imageUrl.indexOf(',') + 1));
  const element = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const size = Number(element.getAttribute('viewBox')!.split(' ')[2]);
  const path = element.querySelector('path[stroke]')!.getAttribute('d')!;
  const scale = 6;
  const width = size * scale;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  let x = 0;
  let y = 0;
  for (const match of path.matchAll(/([Mm])(\d+) ([\d.]+)|h(\d+)/g)) {
    if (match[1]) {
      x = match[1] === 'M' ? Number(match[2]) : x + Number(match[2]);
      y = match[1] === 'M' ? Number(match[3]) : y + Number(match[3]);
    } else {
      const length = Number(match[4]);
      for (let row = Math.floor(y) * scale; row < (Math.floor(y) + 1) * scale; row++) {
        for (let col = x * scale; col < (x + length) * scale; col++) {
          const offset = (row * width + col) * 4;
          pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = 0;
        }
      }
      x += length;
    }
  }
  return jsQR(pixels, width, width)?.data;
}

describe('QR Code Generator', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [QrCodeGeneratorComponent] }).compileComponents();
  });

  it('generates a downloadable QR image that decodes to the exact destination URL', async () => {
    const fixture = TestBed.createComponent(QrCodeGeneratorComponent);
    const component = fixture.componentInstance;
    component.url = '  https://example.com/jobs?q=engineer&location=India#apply  ';
    await component.generate();
    fixture.detectChanges();
    expect(component.error).toBe('');
    expect(scanSvg(component.imageUrl)).toBe(component.url.trim());
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('img')?.getAttribute('src')).toBe(component.imageUrl);
    expect(element.querySelector('a[download]')?.getAttribute('href')).toBe(component.downloadUrl);
    expect(component.downloadUrl).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
    expect(element.querySelector('a[download]')?.getAttribute('download')).toBe('qr-code.png');
    await fixture.whenStable();
    const input = element.querySelector<HTMLInputElement>('input')!;
    input.value = 'https://example.com/changed';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('img')).toBeNull();
    expect(element.querySelector('a[download]')).toBeNull();
    expect(component.downloadUrl).toBe('');
  });

  it.each(['', 'not a URL', 'example.com', 'javascript:alert(1)', 'ftp://example.com', 'https:example.com'])(
    'rejects invalid or non-web destination %s', async (url) => {
      const fixture = TestBed.createComponent(QrCodeGeneratorComponent);
      fixture.componentInstance.url = url;
      await fixture.componentInstance.generate();
      fixture.detectChanges();
      expect(fixture.componentInstance.imageUrl).toBe('');
      expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('valid web URL');
    }
  );

  it('reports URLs exceeding QR capacity without leaving a stale preview', async () => {
    const fixture = TestBed.createComponent(QrCodeGeneratorComponent);
    const component = fixture.componentInstance;
    component.url = 'http://example.com/';
    await component.generate();
    expect(scanSvg(component.imageUrl)).toBe(component.url);
    component.url = `https://example.com/${'a'.repeat(5000)}`;
    await component.generate();
    expect(component.imageUrl).toBe('');
    expect(component.error).toContain('Try a shorter URL');
    expect(component.generating).toBe(false);
  });

});
