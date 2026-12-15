import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { HeaderComponent } from './header.component';

vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  browserLocalPersistence: {},
  setPersistence: async () => {},
  onAuthStateChanged: (_auth: unknown, callback: (user: null) => void) => { callback(null); return () => {}; },
  signOut: async () => {}
}));

@Component({ template: '' })
class CategoryPage {}

describe('Header category menu', () => {
  beforeEach(async () => {
    vi.spyOn(HeaderComponent.prototype, 'ngOnInit').mockImplementation(() => {});
    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [provideRouter([
        { path: '', component: CategoryPage },
        { path: 'latest-notifications', component: CategoryPage },
        { path: 'jobcategories/:category', component: CategoryPage },
        { path: 'article/:title', component: CategoryPage }
      ])]
    }).compileComponents();
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows the menu beside the account and opens the category drawer', () => {
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.componentInstance.authLoading = false;
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const link = element.querySelector<HTMLAnchorElement>('.brand')!;
    const button = element.querySelector<HTMLButtonElement>('.header-menu-button')!;
    expect(link.getAttribute('aria-label')).toBe('Free Job Updates home');
    expect(link.querySelector('.brand-name')?.textContent?.trim()).toBe('FreeJobUpdates.com');
    expect(link.querySelector('img')).toBeNull();
    expect(button.parentElement?.classList.contains('header-actions')).toBe(true);
    expect(button.nextElementSibling?.classList.contains('header-account')).toBe(true);
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('.category-drawer')?.classList.contains('open')).toBe(true);
  });

  it('shows an accessible header search control', () => {
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.componentInstance.showSearch = true;
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('button[aria-label="Search jobs"]')).not.toBeNull();
    expect(element.querySelector('input[type="search"]#job-search')).not.toBeNull();
  });

  it('shows search only on home and keeps home query parameters in sync', async () => {
    vi.mocked(HeaderComponent.prototype.ngOnInit).mockRestore();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/?q=Analyst&extra=keep');
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    await fixture.whenStable();
    fixture.detectChanges();
    expect(input.value).toBe('Analyst');
    input.value = '  Engineer  ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.nativeElement.querySelector('form.header-search').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(router.url).toBe('/?q=Engineer&extra=keep');

    await router.navigateByUrl('/?q=Bank');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(input.value).toBe('Bank');
    input.value = '   ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.nativeElement.querySelector('form.header-search').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(router.url).toBe('/');

    await router.navigateByUrl('/jobcategories/career?q=Analyst');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[type="search"]')).toBeNull();
    await router.navigateByUrl('/article/role?id=existing');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[type="search"]')).toBeNull();
    await router.navigateByUrl('/?q=New%20role');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('input[type="search"]').value).toBe('New role');
  });

  it('expands and collapses the six job type links', () => {
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.componentInstance.toggleCategories();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const button = element.querySelectorAll<HTMLButtonElement>('.category-group-toggle')[0];
    expect(element.querySelector('#job-type-menu')).toBeNull();
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect([...element.querySelectorAll('#job-type-menu a')].map((link) => ({
      text: link.textContent?.trim(), href: link.getAttribute('href')
    }))).toEqual([
      { text: 'Current Openings', href: '/latest-notifications' },
      { text: 'Upcoming Jobs', href: '/jobcategories/upcoming-jobs' },
      { text: 'Career', href: '/jobcategories/career' },
      { text: 'Syllabus', href: '/jobcategories/syllabus' },
      { text: 'Results', href: '/jobcategories/results' },
      { text: 'Recent Walk-ins', href: '/jobcategories/recent-walk-ins' }
    ]);
    button.click();
    fixture.detectChanges();
    expect(element.querySelector('#job-type-menu')).toBeNull();
  });

  it('shows the new menu and expands experience links, closing the drawer on selection', async () => {
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.componentInstance.toggleCategories();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect([...element.querySelectorAll('.category-drawer nav > a, .category-drawer nav > button')]
      .map((item) => item.textContent?.trim())).toEqual([
      'All latest notifications', 'Job types', 'Fresher & experienced jobs',
      'Recent walk-ins', 'Official Career Links'
    ]);
    expect(element.querySelector('#private-job-menu')).toBeNull();
    const button = element.querySelector<HTMLButtonElement>('[aria-controls="experience-job-menu"]')!;
    expect(element.querySelector('#experience-job-menu')).toBeNull();
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect([...element.querySelectorAll('#experience-job-menu a')].map((link) => ({
      text: link.textContent?.trim(), href: link.getAttribute('href')
    }))).toEqual([
      { text: 'Fresher', href: '/jobcategories/private-freshers' },
      { text: 'Experienced', href: '/jobcategories/private-experienced' },
      { text: 'Fresher & Experienced', href: '/jobcategories/private-freshers-experienced' }
    ]);
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(element.querySelector('#experience-job-menu')).toBeNull();
    button.click();
    fixture.detectChanges();
    element.querySelector<HTMLAnchorElement>('#experience-job-menu a:last-child')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/jobcategories/private-freshers-experienced');
    expect(fixture.componentInstance.categoriesOpen).toBe(false);
  });
});
