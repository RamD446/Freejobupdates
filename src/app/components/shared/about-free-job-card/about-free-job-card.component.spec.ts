import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { HomeComponent } from '../../home/home.component';
import { JobFullInformation } from '../../job-full-information/job-full-information';
import { CareerLinksComponent } from '../../career-links/career-links.component';
import { LoginComponent } from '../../login/login.component';
import { FooterComponent } from '../../footer/footer.component';

describe('Free Job Updates card visibility', () => {
  beforeEach(async () => {
    vi.spyOn(HomeComponent.prototype, 'ngOnInit').mockImplementation(() => {});
    vi.spyOn(JobFullInformation.prototype, 'ngOnInit').mockImplementation(() => {});
    vi.spyOn(CareerLinksComponent.prototype, 'ngOnInit').mockImplementation(() => {});
    vi.spyOn(LoginComponent.prototype, 'ngOnInit').mockImplementation(() => {});
    await TestBed.configureTestingModule({
      imports: [HomeComponent, JobFullInformation, CareerLinksComponent, LoginComponent, FooterComponent],
      providers: [provideRouter([])]
    }).compileComponents();
  });

  afterEach(() => vi.restoreAllMocks());

  function update<T>(fixture: ComponentFixture<T>): HTMLElement {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the card in the first footer column, not inside the home content', () => {
    const fixture = TestBed.createComponent(HomeComponent);
    expect(update(fixture).querySelector('.about-free-job-card')).toBeNull();
    fixture.componentInstance.loading = false;
    expect(update(fixture).querySelector('.about-free-job-card')).toBeNull();
    const footer = TestBed.createComponent(FooterComponent);
    const element = update(footer);
    const card = element.querySelector('.about-free-job-card');
    expect(card?.querySelector('h2')?.textContent).toBe('About Free Job Updates');
    expect(card?.textContent).toContain('Free Job Updates');
    expect(element.querySelector('.footer-grid')?.firstElementChild?.tagName).toBe('APP-ABOUT-FREE-JOB-CARD');
    expect(element.querySelectorAll('.about-free-job-card')).toHaveLength(1);
  });

  it('does not show the card on a job details page', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    fixture.componentInstance.loading = false;
    expect(update(fixture).querySelector('.about-free-job-card')).toBeNull();
  });

  it('does not show the card on the career links page', () => {
    const fixture = TestBed.createComponent(CareerLinksComponent);
    fixture.componentInstance.loading = false;
    expect(update(fixture).querySelector('.about-free-job-card')).toBeNull();
  });

  it('does not show the card on the login page', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.componentInstance.authLoading = false;
    expect(update(fixture).querySelector('.about-free-job-card')).toBeNull();
  });
});
