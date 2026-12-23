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

  it('groups the WhatsApp and YouTube links under one Follow update label', async () => {
    await TestBed.configureTestingModule({
      imports: [LayoutComponent],
      providers: [provideRouter([])]
    }).compileComponents();
    const fixture = TestBed.createComponent(LayoutComponent);
    fixture.detectChanges();
    const alerts = fixture.nativeElement.querySelector('.mobile-job-alerts') as HTMLAnchorElement;
    const link = alerts.nextElementSibling as HTMLAnchorElement;
    const group = alerts.closest('.mobile-alert-group') as HTMLElement;
    expect(group.querySelectorAll('span')).toHaveLength(1);
    expect(group.querySelector('span')?.textContent).toBe('Follow update');
    expect(link.getAttribute('href')).toBe('https://www.youtube.com/@TheIQPower03');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(link.getAttribute('aria-label')).toBe('Follow us on YouTube');
    expect(link.querySelector('.bi-youtube')).not.toBeNull();
  });
});
