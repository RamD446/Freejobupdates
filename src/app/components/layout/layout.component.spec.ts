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
    expect(link.getAttribute('aria-label')).toBe('Follow job alerts on WhatsApp');
  });

  it('places the YouTube follow link next to job alerts', async () => {
    await TestBed.configureTestingModule({
      imports: [LayoutComponent],
      providers: [provideRouter([])]
    }).compileComponents();
    const fixture = TestBed.createComponent(LayoutComponent);
    fixture.detectChanges();
    const alerts = fixture.nativeElement.querySelector('.mobile-job-alerts') as HTMLAnchorElement;
    const link = alerts.nextElementSibling as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://www.youtube.com/@TheIQPower03');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(link.getAttribute('aria-label')).toBe('Follow us on YouTube');
    expect(link.querySelector('.bi-youtube')).not.toBeNull();
  });
});
