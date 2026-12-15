import { TestBed } from '@angular/core/testing';
import { ChangeDetectorRef } from '@angular/core';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { routes } from '../../app.routes';
import { Job } from '../../models/job.model';
import { HomeComponent } from './home.component';
import { JobSidebarComponent } from '../shared/job-sidebar/job-sidebar.component';

const listeners = vi.hoisted(() => new Map<string, (snapshot: { val: () => unknown }) => void>());

vi.mock('firebase/database', () => ({
  getDatabase: () => ({}),
  ref: (_db: unknown, path: string) => ({ path }),
  get: async () => ({ val: () => null }),
  onValue: (reference: { path: string }, callback: (snapshot: { val: () => unknown }) => void) => {
    listeners.set(reference.path, callback);
    return () => listeners.delete(reference.path);
  }
}));

const currentJob: Job = {
  id: 'current', company: 'Bank', title: 'Analyst', jobType: 'Current Openings',
  description: '', createdDate: '2026-11-17'
};
const careerJob: Job = {
  id: 'career', company: 'Tech', title: 'Engineer', jobType: 'Career',
  experience: 'Freshers', description: '', createdDate: '2026-11-17'
};
const walkInJob: Job = {
  ...careerJob, id: 'walk-in', jobType: 'Recent Walk-ins'
};

describe('Home category routes', () => {
  beforeEach(async () => {
    listeners.clear();
    await TestBed.configureTestingModule({ providers: [provideRouter(routes)] }).compileComponents();
  });

  it('shows blinking dots and finding jobs text while loading', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/', HomeComponent);
    component.loading = true;
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();

    const loading = harness.routeNativeElement?.querySelector('.portal-loading-state');
    expect(loading?.querySelector('img')).toBeNull();
    expect(loading?.textContent).toContain('Finding jobs...');
    expect(loading?.querySelector('.loading-dots')?.getAttribute('aria-hidden')).toBe('true');
    expect(loading?.querySelectorAll('.loading-dots span')).toHaveLength(3);
    expect(loading?.querySelector('.loading-spinner')).toBeNull();
  });

  it('updates all homepage sections when job status changes and keeps legacy jobs active', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/', HomeComponent);
    await harness.fixture.whenStable();
    const emit = (path: string, value: unknown) => listeners.get(path)!({ val: () => value });
    const inactiveCurrent = { ...currentJob, id: 'hidden-current', title: 'Hidden current', status: 'Inactive' };
    const inactiveWalkIn = { ...walkInJob, id: 'hidden-walkin', title: 'Hidden walk-in', status: 'Inactive' };
    const records = { current: currentJob, walkIn: walkInJob, hiddenCurrent: inactiveCurrent, hiddenWalkIn: inactiveWalkIn };
    emit('topJobs', ['current', 'hiddenCurrent', 'hiddenWalkIn']);
    emit('jobs', records);
    harness.detectChanges();

    expect(component.filteredJobs.map((job) => job.id)).toEqual(['current', 'walkIn']);
    const sidebar = harness.routeDebugElement!.query(By.directive(JobSidebarComponent)).componentInstance as JobSidebarComponent;
    expect(sidebar.recentGovernmentJobs.map((job) => job.id)).toEqual(['current']);
    expect(sidebar.recentWalkIns.map((job) => job.id)).toEqual(['walkIn']);
    expect(component.topJobs.map((job) => job.id)).toEqual(['current']);
    expect(harness.routeNativeElement?.textContent).not.toContain('Hidden current');
    expect(harness.routeNativeElement?.textContent).not.toContain('Hidden walk-in');

    emit('jobs', { ...records, hiddenCurrent: { ...inactiveCurrent, status: 'Active' }, current: { ...currentJob, status: 'Inactive' } });
    harness.detectChanges();
    expect(component.topJobs.map((job) => job.id)).toEqual(['hiddenCurrent']);
    expect(sidebar.recentGovernmentJobs.map((job) => job.id)).toEqual(['hiddenCurrent']);
  });

  it('loads categories from their URL and retains old query filter links', async () => {
    const harness = await RouterTestingHarness.create();
    for (const [url, expectedIds] of [
      ['/latest-notifications', ['current']],
      ['/last-notification', ['current']],
      ['/jobcategories/current-openings', ['current']],
      ['/jobcategories/recent-walk-ins', ['walk-in']],
      ['/jobcategories/career', ['career']],
      ['/jobcategories/current-jobs', ['current']],
      ['/?category=government', ['current']]
    ] as const) {
      const component = await harness.navigateByUrl(url, HomeComponent);
      component.jobs = [currentJob, careerJob, walkInJob];
      harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
      harness.detectChanges();
      expect(component.filteredJobs.map((job) => job.id)).toEqual([...expectedIds]);
    }
  });

  it('shows the current listing heading in the card header', async () => {
    const harness = await RouterTestingHarness.create();
    for (const [url, heading] of [
      ['/', 'All jobs'],
      ['/latest-notifications', 'Current Openings'],
      ['/jobcategories/current-openings', 'Current Openings'],
      ['/?q=Analyst', 'Search results']
    ] as const) {
      const component = await harness.navigateByUrl(url, HomeComponent);
      component.loading = false;
      harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
      harness.detectChanges();
      const section = harness.routeNativeElement?.querySelector('.job-listings-card');
      expect(harness.routeNativeElement?.querySelector('.home-page')?.classList.contains('home-root'))
        .toBe(url !== '/latest-notifications' && !url.startsWith('/jobcategories/'));
      expect(section?.getAttribute('aria-labelledby')).toBe('job-listings-heading');
      expect(section?.querySelector(':scope > header h2')?.textContent?.trim()).toBe(heading);
      expect(section?.querySelector(':scope > .job-listings-body .job-card-list')).not.toBeNull();
    }
  });

  it('places working pagination in the card footer when there is more than one page', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/', HomeComponent);
    component.loading = false;
    component.jobs = Array.from({ length: 31 }, (_, index) => ({ ...currentJob, id: `job-${index}`, title: `Role ${index}` }));
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();
    const footer = harness.routeNativeElement?.querySelector('.job-listings-card > footer');
    expect(footer?.querySelector('nav')?.textContent).toContain('Page 1 of 2');
    expect(harness.routeNativeElement?.querySelectorAll('.job-card')).toHaveLength(30);
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    try {
      (footer?.querySelectorAll('button')[1] as HTMLButtonElement).click();
      harness.detectChanges();
      expect(footer?.textContent).toContain('Page 2 of 2');
      expect(harness.routeNativeElement?.querySelectorAll('.job-card')).toHaveLength(1);
    } finally {
      scroll.mockRestore();
    }
  });

  it('navigates to canonical category paths and back to all jobs while preserving search', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/?q=Analyst', HomeComponent);
    component.selectFilter('Current Openings');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/latest-notifications?q=Analyst');
    const filtered = await harness.navigateByUrl('/latest-notifications?q=Analyst', HomeComponent);
    expect(filtered.filter).toBe('Current Openings');
    expect(filtered.appliedQuery).toBe('Analyst');
    filtered.selectFilter('All jobs');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/?q=Analyst');
  });

  it('redirects the old notifications URL while preserving search', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/last-notification?q=Analyst', HomeComponent);
    expect(TestBed.inject(Router).url).toBe('/latest-notifications?q=Analyst');
    expect(component.filter).toBe('Current Openings');
    expect(component.appliedQuery).toBe('Analyst');
  });

  it('searches from the home form and preserves other query parameters', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/?extra=keep', HomeComponent);
    await harness.fixture.whenStable();
    component.loading = false;
    component.jobs = [currentJob, careerJob];
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();

    const input = harness.routeNativeElement!.querySelector('input#job-search') as HTMLInputElement;
    input.value = ' Analyst ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    harness.routeNativeElement!.querySelector('form.home-search-bar')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/?extra=keep&q=Analyst');
    expect(component.filteredJobs.map((job) => job.id)).toEqual(['current']);
  });

  it('shows Top 6 only on the unfiltered home page and hides them for category or search', async () => {
    const harness = await RouterTestingHarness.create();
    for (const [url, visible] of [
      ['/', true],
      ['/latest-notifications', false],
      ['/jobcategories/recent-walk-ins', false],
      ['/?q=Bank', false],
      ['/?category=government', false],
      ['/', true]
    ] as const) {
      const component = await harness.navigateByUrl(url, HomeComponent);
      component.jobs = [currentJob, careerJob];
      component.topJobs = [currentJob];
      component.loading = false;
      harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
      harness.detectChanges();
      expect(Boolean(harness.routeNativeElement?.querySelector('.top-jobs-section'))).toBe(visible);
    }
  });

  it('places search and social links above Top 6 and the job listings', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/', HomeComponent);
    component.loading = false;
    component.topJobs = [currentJob];
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();

    const column = harness.routeNativeElement!.querySelector('.jobs-column')!;
    expect(column.querySelector('.top-jobs-heading')?.textContent?.trim()).toBe('Trending Notifications');
    expect(column.querySelector('.trending-icon')?.getAttribute('aria-hidden')).toBe('true');
    expect([...column.children].map((element) => element.classList[0]))
      .toEqual(['home-actions', 'top-jobs-section', 'job-listings-card']);
    expect([...column.querySelector('.home-actions')!.children].map((element) => element.classList[0]))
      .toEqual(['search-bar', 'home-social-links']);
    const whatsapp = column.querySelector<HTMLAnchorElement>('.whatsapp-follow-card')!;
    expect(whatsapp.textContent?.trim()).toBe('Join job group');
    expect(whatsapp.getAttribute('href')).toBe('https://whatsapp.com/channel/0029VbCLJWjCRs1nIKjUlh3p');
    expect(whatsapp.querySelector('.bi-whatsapp')?.getAttribute('aria-hidden')).toBe('true');
    const youtube = column.querySelector<HTMLAnchorElement>('.youtube-videos-link')!;
    expect(youtube.textContent?.trim()).toBe('Watch job videos');
    expect(youtube.getAttribute('href')).toBe('https://www.youtube.com/@TheIQPower03');
    expect(youtube.querySelector('.bi-youtube')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows compact job links with the same details as recent walk-ins', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/', HomeComponent);
    component.loading = false;
    component.jobs = [{ ...currentJob, description: 'Role details', walkInDate: '2026-12-10', lastDateToApply: '2026-12-20', totalPosts: 5 }, careerJob];
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();

    const element: HTMLElement = harness.routeNativeElement!;
    expect(element.querySelector('.job-card-list')?.getAttribute('aria-label')).toBe('Job listings');
    expect(element.querySelector('.job-card-link')?.getAttribute('href'))
      .toBe('/article/analyst?id=current');
    const row = element.querySelector('.job-card')!;
    expect(row.querySelector('.job-card-title')?.textContent?.trim()).toBe(currentJob.title);
    expect(row.querySelector('small')?.textContent?.trim())
      .toBe(`${currentJob.company} · Posted: ${component.postedDate(currentJob.createdDate)}`);
    expect(row.textContent).not.toContain('Role details');
    expect(row.textContent).not.toContain('5 Posts');
    expect(row.textContent).not.toContain('Apply by:');
    expect(row.textContent).not.toContain('Walk-in:');
    const secondJob = element.querySelectorAll('.job-card')[1];
    expect(secondJob?.querySelector('small')?.textContent).toContain(careerJob.company);
    expect(secondJob?.textContent).not.toContain(careerJob.jobType);
    expect(secondJob?.textContent).not.toContain(careerJob.experience);
  });

  it('shows an arrow icon instead of company images or job icons in job listings', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/', HomeComponent);
    component.loading = false;
    component.jobs = [
      { ...currentJob, companyImage: 'https://example.test/logo.png', jobIcon: 'bi-bank' },
      { ...careerJob, jobIcon: 'bi-laptop' },
      { ...walkInJob }
    ];
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();
    const cards = harness.routeNativeElement!.querySelectorAll('.job-card');
    for (const card of cards) {
      expect(card.querySelector('.job-card-icon')?.getAttribute('aria-hidden')).toBe('true');
      expect(card.querySelector('.job-card-icon.bi-chevron-right')).not.toBeNull();
      expect(card.querySelector('app-company-image')).toBeNull();
    }
  });

  it('shows only Recent Walk-ins in the walk-in sidebar', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/', HomeComponent);
    component.loading = false;
    component.jobs = [currentJob, careerJob];
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('#walk-ins .sidebar-empty')?.textContent).toContain('No recent walk-ins');

    component.jobs = [currentJob, careerJob, walkInJob];
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();
    const walkIns = harness.routeNativeElement?.querySelector('#walk-ins');
    expect(walkIns?.querySelectorAll('.sidebar-job')).toHaveLength(1);
    expect(walkIns?.querySelector('.side-link')).not.toBeNull();
    const current = harness.routeNativeElement?.querySelector('#current-openings');
    expect([...harness.routeNativeElement!.querySelectorAll('.jobs-sidebar > section')].map((section) => section.id))
      .toEqual(['expiring-jobs', 'walk-ins', 'current-openings']);
    for (const [card, heading, title, button] of [
      [current, 'Recent government jobs', currentJob.title, 'More current openings'],
      [walkIns, 'Recent walk-ins', walkInJob.title, 'More walk-in jobs']
    ] as const) {
      expect(card?.querySelector(':scope > h2')?.textContent?.trim()).toBe(heading);
      expect(card?.querySelector(':scope > .side-section-body .sidebar-job strong')?.textContent?.trim()).toBe(title);
      expect(card?.querySelector(':scope > footer a')?.getAttribute('aria-label')).toBe(button);
    }
  });

  it('preserves search when navigating from sidebar category links', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/?q=Analyst', HomeComponent);
    component.loading = false;
    component.jobs = [currentJob, walkInJob];
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();

    const link = harness.routeNativeElement!.querySelector<HTMLAnchorElement>('#walk-ins .side-link')!;
    expect(link.getAttribute('href')).toBe('/jobcategories/recent-walk-ins?q=Analyst');
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    try {
      link.click();
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/jobcategories/recent-walk-ins?q=Analyst');
    } finally {
      scroll.mockRestore();
    }
  });

  it('lists up to 10 active jobs closing within seven days at the top of the sidebar', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/', HomeComponent);
    await harness.fixture.whenStable();
    const day = (offset: number): string => {
      const date = new Date();
      date.setHours(12, 0, 0, 0);
      date.setDate(date.getDate() + offset);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    };
    const records: Record<string, Job> = {};
    for (let index = 1; index <= 12; index++) {
      records[`closing-${index}`] = {
        ...currentJob, id: `closing-${index}`, title: `Closing ${index}`, lastDateToApply: day(Math.floor((index - 1) / 2))
      };
    }
    records['closing-1'] = { ...walkInJob, id: 'closing-1', title: 'Closing 1', walkInDate: day(-5), walkInEndDate: day(0) };
    records['closing-2'] = { ...walkInJob, id: 'closing-2', title: 'Closing 2', walkInDate: day(0) };
    records['past'] = { ...currentJob, id: 'past', lastDateToApply: day(-1) };
    records['later'] = { ...walkInJob, id: 'later', walkInDate: day(-3), walkInEndDate: day(7) };
    records['invalid'] = { ...currentJob, id: 'invalid', lastDateToApply: '2026-02-31' };
    records['inactive'] = { ...currentJob, id: 'inactive', status: 'Inactive', lastDateToApply: day(0) };
    listeners.get('jobs')!({ val: () => records });
    harness.detectChanges();

    const sidebar = harness.routeDebugElement!.query(By.directive(JobSidebarComponent)).componentInstance as JobSidebarComponent;
    expect(sidebar.expiringJobs.map(({ job }) => job.id))
      .toEqual(Array.from({ length: 10 }, (_, index) => `closing-${index + 1}`));
    const card = harness.routeNativeElement?.querySelector('#expiring-jobs');
    expect(card?.parentElement?.firstElementChild).toBe(card);
    expect(card?.querySelectorAll('.sidebar-job')).toHaveLength(10);
    expect(card?.querySelector('.sidebar-job')?.getAttribute('href')).toBe('/article/closing-1?id=closing-1');
    expect(card?.querySelector('.sidebar-job .closing-date')?.textContent).toContain('Closes:');

    component.jobs = [
      { ...currentJob, id: 'six-days', lastDateToApply: day(6) },
      { ...currentJob, id: 'seven-days', lastDateToApply: day(7) },
      { ...currentJob, id: 'today', lastDateToApply: day(0) },
      { ...currentJob, id: 'yesterday', lastDateToApply: day(-1) }
    ];
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();
    expect(sidebar.expiringJobs.map(({ job }) => job.id)).toEqual(['today', 'six-days']);
  });

  it('shows the title and available post count in each Top 6 card', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/', HomeComponent);
    component.loading = false;
    component.topJobs = [200, 1, undefined, 0, 50, 1000].map((totalPosts, index) => ({
      ...currentJob, id: `featured-${index + 1}`, title: `Featured job ${index + 1}`, totalPosts
    }));
    harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
    harness.detectChanges();

    const cards = [...harness.routeNativeElement!.querySelectorAll<HTMLAnchorElement>('.top-job-link')];
    expect(cards).toHaveLength(6);
    cards.forEach((card, index) => {
      const title = (card.querySelector('.top-job-title-prefix')?.textContent || '')
        + (card.querySelector('.top-job-title-last-word')?.textContent || '');
      expect(title.trim()).toBe(`Featured job ${index + 1}`);
      expect(card.getAttribute('href')).toBe(`/article/featured-job-${index + 1}?id=featured-${index + 1}`);
    });
    expect(cards.map((card) => card.querySelector('.job-post-count')?.textContent?.trim()))
      .toEqual(['200 Posts', '1 Post', undefined, undefined, '50 Posts', '1000 Posts']);
    expect(cards[0].querySelector('.post-count .bi-fire')?.getAttribute('aria-hidden')).toBe('true');
    expect(cards[0].querySelector('.top-job-title-last-word')?.parentElement)
      .toBe(cards[0].querySelector('.job-post-count')?.parentElement);
    expect(cards[0].textContent).toContain('Featured job 1 200 Posts');
  });

  it('filters each of the six job types and experience links', async () => {
    const harness = await RouterTestingHarness.create();
    const jobs: Job[] = [
      currentJob,
      { ...currentJob, id: 'upcoming', jobType: 'Upcoming Jobs' },
      careerJob,
      { ...careerJob, id: 'career-experienced', experience: 'Experienced' },
      { ...currentJob, id: 'syllabus', jobType: 'Syllabus' },
      { ...currentJob, id: 'results', jobType: 'Results' },
      walkInJob
    ];
    for (const [slug, ids] of [
      ['current-openings', ['current']],
      ['upcoming-jobs', ['upcoming']],
      ['career', ['career', 'career-experienced']],
      ['syllabus', ['syllabus']],
      ['results', ['results']],
      ['recent-walk-ins', ['walk-in']],
      ['it-jobs', ['career', 'career-experienced']],
      ['private-freshers', ['career', 'walk-in']],
      ['private-experienced', ['career-experienced']]
    ] as const) {
      const component = await harness.navigateByUrl(`/jobcategories/${slug}`, HomeComponent);
      component.jobs = jobs;
      harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
      harness.detectChanges();
      expect(component.filteredJobs.map((job) => job.id), slug).toEqual([...ids]);
    }
  });

  it('requires both experience types for the combined category while keeping individual filters inclusive', async () => {
    const harness = await RouterTestingHarness.create();
    const jobs: Job[] = [
      careerJob,
      { ...careerJob, id: 'experienced', experience: 'Experienced' },
      { ...careerJob, id: 'both', experience: 'Freshers, Experienced' },
      { ...careerJob, id: 'both-singular', experience: 'fresher & experienced' },
      { ...careerJob, id: 'no-experience', experience: '' },
      { ...currentJob, experience: 'Freshers, Experienced' },
      { ...walkInJob, experience: 'Fresher' }
    ];
    for (const [slug, ids] of [
      ['private-freshers-experienced', ['both', 'both-singular', 'current']],
      ['private-freshers', ['career', 'both', 'both-singular', 'current', 'walk-in']],
      ['private-experienced', ['experienced', 'both', 'both-singular', 'current']],
      ['freshers', ['career', 'both', 'both-singular', 'current', 'walk-in']],
      ['experienced', ['experienced', 'both', 'both-singular', 'current']]
    ] as const) {
      const component = await harness.navigateByUrl(`/jobcategories/${slug}`, HomeComponent);
      component.jobs = jobs;
      harness.routeDebugElement?.injector.get(ChangeDetectorRef).markForCheck();
      harness.detectChanges();
      expect(component.filteredJobs.map((job) => job.id), slug).toEqual([...ids]);
    }
  });
});
