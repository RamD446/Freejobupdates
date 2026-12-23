import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { JobFullInformation } from './job-full-information';
import { Job } from '../../models/job.model';

const listeners = vi.hoisted(() => new Map<string, (snapshot: { val: () => unknown; exists: () => boolean }) => void>());
const errors = vi.hoisted(() => new Map<string, () => void>());

vi.mock('firebase/database', () => ({
  getDatabase: () => ({}),
  ref: (_db: unknown, path: string) => ({ path }),
  onValue: (reference: { path: string }, callback: (snapshot: { val: () => unknown; exists: () => boolean }) => void, onError?: () => void) => {
    listeners.set(reference.path, callback);
    if (onError) errors.set(reference.path, onError);
    return () => { listeners.delete(reference.path); errors.delete(reference.path); };
  },
  runTransaction: async () => ({})
}));

describe('Job detail video', () => {
  beforeEach(async () => {
    listeners.clear();
    errors.clear();
    vi.spyOn(JobFullInformation.prototype, 'ngOnInit').mockImplementation(() => {});
    await TestBed.configureTestingModule({
      imports: [JobFullInformation], providers: [provideRouter([])]
    }).compileComponents();
  });

  afterEach(() => vi.restoreAllMocks());

  it('loads the selected article job directly by ID', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    const component = fixture.componentInstance;
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    component['loadJob']('current');
    listeners.get('jobs/current')!({
      val: () => ({ title: 'Current Role', description: 'Role details', createdDate: '' }),
      exists: () => true
    });
    fixture.detectChanges();
    expect(component.job?.id).toBe('current');
    expect(listeners.has('jobs')).toBe(false);
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toBe('Current Role');
    expect(fixture.nativeElement.textContent).toContain('Role details');
    expect(fixture.nativeElement.querySelector('app-job-sidebar')).toBeNull();
    expect(fixture.nativeElement.querySelector('.notification-heading')).toBeNull();
    expect(fixture.nativeElement.querySelector('.popular-companies')).toBeNull();
  });

  it('shows actions beside the title and publication details below without a breadcrumb', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    const component = fixture.componentInstance;
    component.loading = false;
    component.job = {
      id: 'job', title: 'Analyst', company: 'Bank', description: '', createdDate: '2026-12-06',
      createdBy: 'FreeJobUpdates - Team', walkInDate: '2026-12-10', totalPosts: 5, lastDateToApply: '2026-12-20',
      jobType: 'Recent Walk-ins', experience: 'Fresher',
      otherLink: 'https://example.test/apply'
    };
    fixture.detectChanges();
    const heading: HTMLElement = fixture.nativeElement.querySelector('.detail-heading');
    const facts = heading.querySelector('.detail-publication') as HTMLElement;
    expect(heading.textContent).not.toContain('Bank');
    expect(heading.textContent).not.toContain('Recent Walk-ins');
    expect(heading.textContent).not.toContain('Fresher');
    expect(heading.querySelector('.detail-date-card')).toBeNull();
    expect(heading.textContent).not.toContain('Walk-in date:');
    expect(heading.textContent).not.toContain('5 Posts');
    expect(fixture.nativeElement.querySelector('.breadcrumbs')).toBeNull();
    expect(fixture.nativeElement.querySelector('.publication-card')).toBeNull();
    const actions = heading.querySelector('.detail-heading-actions') as HTMLElement;
    const titleRow = heading.firstElementChild;
    expect(titleRow?.firstElementChild?.tagName).toBe('H1');
    expect(titleRow?.lastElementChild).toBe(actions);
    expect(titleRow?.nextElementSibling).toBe(facts);
    const share = actions.querySelector('button[aria-label="Share job"]') as HTMLButtonElement;
    expect(share).not.toBeNull();
    const follow = actions.querySelector('a[aria-label="Follow job alerts on WhatsApp"]') as HTMLAnchorElement;
    expect(share.querySelector('span')?.textContent).toBe('Share');
    expect(follow.querySelector('span')?.textContent).toBe('Follow');
    expect(share.lastElementChild?.classList.contains('bi-share')).toBe(true);
    expect(follow.lastElementChild?.classList.contains('bi-whatsapp')).toBe(true);
    const shareJob = vi.spyOn(component, 'shareJob').mockResolvedValue();
    share.click();
    expect(shareJob).toHaveBeenCalledOnce();
    expect(actions.textContent).not.toContain('Apply by:');
    expect([...facts.querySelectorAll('div')].map((cell) => cell.textContent?.trim()))
      .toEqual(['Created date: 6 December 2026', 'Posted by: FreeJobUpdates - Team']);
    expect(facts.querySelector('.bi-calendar-event-fill')?.getAttribute('aria-hidden')).toBe('true');
    expect(facts.querySelector('.bi-person-fill')?.getAttribute('aria-hidden')).toBe('true');
    expect([...facts.querySelectorAll('.visually-hidden')].map((label) => label.textContent?.trim()))
      .toEqual(['Created date:', 'Posted by:']);
    expect(facts.querySelector('time')?.getAttribute('datetime')).toBe('2026-12-06');
    expect(heading.textContent).not.toContain('Posted:');
    component.job.createdBy = '';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(facts.textContent).not.toContain('Posted by');
    expect(facts.textContent).toContain('6 December 2026');
  });

  it('shows the job title without a company image or job icon in the header', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    fixture.componentInstance.loading = false;
    fixture.componentInstance.job = {
      id: 'job', title: 'Analyst', company: 'Bank', description: '', createdDate: '',
      companyImage: 'https://example.test/logo.png', jobIcon: 'bi-bank'
    };
    fixture.detectChanges();
    const heading = fixture.nativeElement.querySelector('.detail-heading') as HTMLElement;
    expect(heading.querySelector('h1')?.textContent).toContain('Analyst');
    expect(heading.querySelector('app-company-image')).toBeNull();
    expect(fixture.nativeElement.querySelector('.detail-date-card')).toBeNull();
  });

  it.each([null, '', '   ', '<p></p>', '<p><br></p>'])(
    'hides the opportunity section when the description is empty (%s)',
    (description) => {
      const fixture = TestBed.createComponent(JobFullInformation);
      const component = fixture.componentInstance;
      component.loading = false;
      component.job = {
        id: 'empty-description-job', title: 'Analyst', company: 'Bank', description, createdDate: ''
      };
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).not.toContain('THE OPPORTUNITY');
      expect(fixture.nativeElement.querySelector('.detail-main > .detail-section')).toBeNull();
    }
  );

  it('shows the opportunity section when a description has content', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    const component = fixture.componentInstance;
    component.loading = false;
    component.job = {
      id: 'described-job', title: 'Analyst', company: 'Bank', description: '<p>Role details</p>', createdDate: ''
    };
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('THE OPPORTUNITY');
    expect(fixture.nativeElement.querySelector('.detail-main > .detail-section .rich-text')?.textContent).toBe('Role details');
  });

  it('shows job information under the job overview heading', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    fixture.componentInstance.loading = false;
    fixture.componentInstance.job = {
      id: 'job', title: 'Analyst', company: 'Bank', description: '', createdDate: '',
      fullInformationTableFormat: 'Location: Hyderabad'
    };
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('table[aria-label="Job information"]')?.textContent).toContain('Hyderabad');
    expect(element.querySelector('.job-glance-table thead th')?.textContent).toBe('JOB OVERVIEW');
    expect(element.textContent).not.toContain('JOB GLANCE');
  });

  it('loads the three sidebar cards with active jobs in newest-first order', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    const component = fixture.componentInstance;
    component.loading = false;
    component.job = {
      id: 'current', title: 'Current job', company: 'Bank', description: '', createdDate: ''
    };
    component['loadSidebarJobs']();
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    listeners.get('jobs')!({
      val: () => ({
        old: { title: 'Older opening', company: 'Bank', jobType: 'Current Openings', createdDate: '2024-01-01' },
        current: { title: 'Current job', company: 'Bank', jobType: 'Current Openings', createdDate: '2026-01-01', lastDateToApply: today },
        walk: { title: 'Walk-in job', company: 'Company', jobType: 'Recent Walk-ins', createdDate: '2025-01-01' },
        inactive: { title: 'Hidden job', company: 'Company', status: 'Inactive', jobType: 'Current Openings', createdDate: '2027-01-01', lastDateToApply: today }
      }),
      exists: () => true
    });
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const sidebar = element.querySelector('.detail-sidebar .jobs-sidebar')!;
    expect(sidebar.querySelector('#expiring-jobs')?.textContent).toContain('Current job');
    expect(sidebar.querySelector('#walk-ins')?.textContent).toContain('Walk-in job');
    const currentTitles = [...sidebar.querySelectorAll('#current-openings .sidebar-job strong')].map((item) => item.textContent?.trim());
    expect(currentTitles).toEqual(['Current job', 'Older opening']);
    expect(sidebar.textContent).not.toContain('Hidden job');
    expect(sidebar.querySelector('#walk-ins a.sidebar-job')?.getAttribute('href')).toContain('id=walk');
    expect(element.querySelector('.notification-heading')).toBeNull();
    expect(element.querySelector('.popular-companies')).toBeNull();
    component.ngOnDestroy();
    expect(listeners.has('jobs')).toBe(false);
  });

  it('shows an error instead of empty cards if the sidebar cannot load', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    const component = fixture.componentInstance;
    component.loading = false;
    component.job = { id: 'current', title: 'Current job', company: 'Bank', description: '', createdDate: '' };
    component['loadSidebarJobs']();
    errors.get('jobs')!();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.detail-sidebar [role="alert"]')?.textContent).toContain('More jobs are unavailable');
    expect(fixture.nativeElement.querySelector('app-job-sidebar')).toBeNull();
  });

  it('shows the full information without inserting links to other jobs', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    const component = fixture.componentInstance;
    component.loading = false;
    component.job = {
      id: 'current', title: 'Current job', company: 'Bank', description: '', createdDate: '',
      fullJobInformation: 'More details'
    };
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.detail-information-heading')).toBeNull();
    expect(element.querySelector('.full-job-information')?.textContent).toContain('More details');
    expect(element.querySelector('.notification-heading')).toBeNull();
    expect(element.querySelector('.jobs-sidebar')).toBeNull();
  });

  it('renders formatted full job information', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    const component = fixture.componentInstance;
    component.loading = false;
    component.job = {
      id: 'formatted-job', title: 'Analyst', company: 'Bank', description: '', createdDate: '',
      fullJobInformation: '<p>Read the <strong>full notification</strong>.</p>'
    };
    fixture.detectChanges();

    const notification = [...fixture.nativeElement.querySelectorAll('.detail-section')]
      .find((section: Element) => section.querySelector('.full-job-information'))
      ?.querySelector('.rich-text');
    expect(notification.querySelector('strong')?.textContent).toBe('full notification');
  });

  it.each([
    ['#111827', 'rgb(17, 24, 39)'],
    ['#2563eb', 'rgb(37, 99, 235)'],
    ['#dc2626', 'rgb(220, 38, 38)'],
    ['#15803d', 'rgb(21, 128, 61)'],
    ['#475569', 'rgb(71, 85, 105)']
  ])('renders the editor text color %s after sanitization', (color, expected) => {
    const fixture = TestBed.createComponent(JobFullInformation);
    fixture.componentInstance.loading = false;
    fixture.componentInstance.job = {
      id: 'colored', title: 'Role', company: 'Bank', description: '', createdDate: '',
      fullJobInformation: `<p><span style="color: ${color}">Colored text</span></p>`
    };
    fixture.detectChanges();
    const text = fixture.nativeElement.querySelector('.full-job-information span') as HTMLElement;
    expect(text.textContent).toBe('Colored text');
    expect(getComputedStyle(text).color).toBe(expected);
  });

  it.each([
    ['#fde68a', 'rgb(253, 230, 138)'],
    ['#bae6fd', 'rgb(186, 230, 253)'],
    ['#fecdd3', 'rgb(254, 205, 211)'],
    ['#bbf7d0', 'rgb(187, 247, 208)']
  ])('renders the editor highlight color %s with text color', (background, expected) => {
    const fixture = TestBed.createComponent(JobFullInformation);
    fixture.componentInstance.loading = false;
    fixture.componentInstance.job = {
      id: 'highlighted', title: 'Role', company: 'Bank', description: '', createdDate: '',
      fullJobInformation: `<p><span style="color: #dc2626; background-color: ${background}">Highlighted text</span></p>`
    };
    fixture.detectChanges();
    const text = fixture.nativeElement.querySelector('.full-job-information span') as HTMLElement;
    expect(getComputedStyle(text).backgroundColor).toBe(expected);
    expect(getComputedStyle(text).color).toBe('rgb(220, 38, 38)');
  });

  it('sanitizes unsafe notification HTML while retaining supported colors', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    fixture.componentInstance.loading = false;
    fixture.componentInstance.job = {
      id: 'unsafe', title: 'Role', company: 'Bank', description: '', createdDate: '',
      fullJobInformation: '<p><span style="color: rgb(220, 38, 38)" onclick="alert(1)">Red</span><a href="javascript:alert(1)">Link</a><script>alert(1)</script></p>'
    };
    fixture.detectChanges();
    const content = fixture.nativeElement.querySelector('.full-job-information') as HTMLElement;
    const red = content.querySelector('span')!;
    expect(getComputedStyle(red).color).toBe('rgb(220, 38, 38)');
    expect(red.hasAttribute('onclick')).toBe(false);
    expect(content.querySelector('script')).toBeNull();
    expect(content.querySelector('a')?.getAttribute('href')).not.toBe('javascript:alert(1)');
  });

  it('does not display legacy Telugu full notification content', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    const component = fixture.componentInstance;
    component.loading = false;
    component.job = {
      id: 'translated-job', title: 'Analyst', company: 'Bank', description: '', createdDate: '',
      teluguJobFullInformation: '<p>తెలుగు ఉద్యోగ వివరాలు</p>'
    } as Job;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.language-toggle-button')).toBeNull();
    expect(fixture.nativeElement.querySelector('.full-job-information')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('తెలుగు ఉద్యోగ వివరాలు');
  });

  it('renders all three important links below the full information', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    const component = fixture.componentInstance;
    component.loading = false;
    component.job = {
      id: 'links-job', title: 'Analyst', company: 'Bank', description: '', createdDate: '',
      fullJobInformation: 'More details',
      companyOfficialUrl: 'https://bank.test/careers',
      otherLink: 'https://bank.test/apply',
      applyPdfLink: 'https://bank.test/notice.pdf'
    };
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const moreInformation = [...element.querySelectorAll('.detail-section')]
      .find((section) => section.querySelector('.full-job-information'));
    const linksSection = element.querySelector('.important-links-section');
    expect(moreInformation?.nextElementSibling).toBe(linksSection);
    const table = element.querySelector('.important-links-table');
    expect(table?.querySelector('thead tr:first-child th')?.textContent?.trim()).toBe('IMPORTANT LINKS');
    expect(table?.querySelectorAll('thead tr').length).toBe(1);
    expect([...table!.querySelectorAll('tbody th')].map((cell) => cell.textContent?.trim()))
      .toEqual(['Official URL', 'Apply URL', 'PDF URL']);
    expect([...table!.querySelectorAll('tbody a')].map((link) => link.getAttribute('href')))
      .toEqual(['https://bank.test/careers', 'https://bank.test/apply', 'https://bank.test/notice.pdf']);
  });

  it('renders the saved video and removes the player when no video is set', () => {
    const fixture = TestBed.createComponent(JobFullInformation);
    const component = fixture.componentInstance;
    component.loading = false;
    component.job = {
      id: 'job', title: 'Analyst', company: 'Bank', description: '', createdDate: '',
      youtubeUrl: 'https://www.youtube.com/watch?v=8Tr_JiktpBk&list=playlist&index=2'
    };
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('iframe')?.getAttribute('src'))
      .toBe('https://www.youtube-nocookie.com/embed/8Tr_JiktpBk');
    expect(element.querySelector('.video-help')).toBeNull();
    component.job.youtubeUrl = '';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(element.querySelector('iframe')).toBeNull();
    component.job.youtubeUrl = 'https://example.test/video';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(element.querySelector('iframe')).toBeNull();
    expect(element.textContent).toContain("This job's video link is invalid.");
  });
});
