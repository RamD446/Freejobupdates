import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LayoutComponent } from './layout.component';

describe('Mobile navigation', () => {
  it('links job alerts to the WhatsApp channel in a new tab', async () => {
    await TestBed.configureTestingModule({
      imports: [LayoutComponent],
      providers: [provideRouter([])]
    }).compileComponents();
    const fixture = TestBed.createComponent(LayoutComponent);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('.mobile-bottom-nav .mobile-job-alerts') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://whatsapp.com/channel/0029VbCLJWjCRs1nIKjUlh3p');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(link.getAttribute('aria-label')).toBe('Job alerts on WhatsApp');
    expect(link.textContent?.trim()).toBe('Job Alerts');
  });

  it('shows YouTube videos as a separate mobile navigation link', async () => {
    await TestBed.configureTestingModule({
      imports: [LayoutComponent],
      providers: [provideRouter([])]
    }).compileComponents();
    const fixture = TestBed.createComponent(LayoutComponent);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('.mobile-youtube') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://www.youtube.com/@TheIQPower03');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(link.getAttribute('aria-label')).toBe('Videos on YouTube');
    expect(link.textContent?.trim()).toBe('Videos');
    expect(link.querySelector('.bi-youtube')).not.toBeNull();
  });
});
