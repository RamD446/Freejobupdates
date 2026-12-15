import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { LayoutComponent } from './layout.component';

@Component({ template: '' })
class Page {}

describe('Mobile navigation', () => {
  afterEach(() => vi.restoreAllMocks());

  it('focuses header search without leaving the current page', async () => {
    await TestBed.configureTestingModule({
      imports: [LayoutComponent],
      providers: [provideRouter([])]
    }).compileComponents();
    const fixture = TestBed.createComponent(LayoutComponent);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#job-search') as HTMLInputElement;
    const focus = vi.spyOn(input, 'focus');
    const lookup = vi.spyOn(document, 'getElementById').mockReturnValue(input);
    const button = fixture.nativeElement.querySelector('.mobile-bottom-nav button[aria-label="Search jobs"]') as HTMLButtonElement;
    button.click();
    expect(focus).toHaveBeenCalledOnce();
    focus.mockRestore();
    lookup.mockRestore();
  });

  it('opens home before focusing search from another page', async () => {
    await TestBed.configureTestingModule({
      imports: [LayoutComponent],
      providers: [provideRouter([{ path: '', component: Page }, { path: 'article/:title', component: Page }])]
    }).compileComponents();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/article/role?id=123');
    const fixture = TestBed.createComponent(LayoutComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#job-search')).toBeNull();
    const originalLookup = document.getElementById.bind(document);
    const lookup = vi.spyOn(document, 'getElementById').mockImplementation((id) =>
      id === 'job-search' ? fixture.nativeElement.querySelector('input[type="search"]') : originalLookup(id)
    );
    const focus = vi.spyOn(HTMLInputElement.prototype, 'focus');
    fixture.nativeElement.querySelector('.mobile-bottom-nav button[aria-label="Search jobs"]').click();
    await fixture.whenStable();
    expect(router.url).toBe('/');
    expect(focus).toHaveBeenCalledOnce();
    focus.mockRestore();
    lookup.mockRestore();
  });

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
});
