import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { HeaderComponent } from './header.component';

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
        { path: 'article/:title', component: CategoryPage },
        { path: 'login', component: CategoryPage }
      ])]
    }).compileComponents();
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows the menu before search and account and opens the category drawer', () => {
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.componentInstance.authLoading = false;
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const button = element.querySelector<HTMLButtonElement>('.header-menu-button')!;
    const home = button.nextElementSibling as HTMLAnchorElement;
    expect(home.getAttribute('aria-label')).toBe('Free Job Updates home');
    expect([...home.querySelectorAll('span')].map((word) => word.textContent)).toEqual(['Free', 'Job Alerts']);
    expect(home.querySelector('img')).toBeNull();
    expect(home.getAttribute('href')).toBe('/');
    expect(home.nextElementSibling?.classList.contains('header-search-bar')).toBe(true);
    expect(home.nextElementSibling?.nextElementSibling?.classList.contains('header-account')).toBe(true);
    expect(element.querySelector('.header-login-link')).toBeNull();
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('.category-drawer')?.classList.contains('open')).toBe(true);
    expect(element.querySelector('.category-drawer nav a[routerLink="/login"]')).toBeNull();
  });

  it('shows a header search control', () => {
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[aria-label="Search jobs"]')).not.toBeNull();
    expect(element.querySelector('input[type="search"]')).not.toBeNull();
  });

  it('shows search only on the home page as routes change', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(HeaderComponent);
    for (const [url, visible] of [
      ['/?q=Analyst', true],
      ['/article/example?id=123', false],
      ['/latest-notifications', false],
      ['/jobcategories/career', false],
      ['/login', false],
      ['/', true]
    ] as const) {
      await router.navigateByUrl(url);
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.header-search-bar') !== null, url).toBe(visible);
    }
  });

  it('searches from the home page', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.componentInstance.query = 'Analyst';
    fixture.detectChanges();
    fixture.componentInstance.applySearch();
    await fixture.whenStable();
    expect(router.url).toBe('/?q=Analyst');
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
