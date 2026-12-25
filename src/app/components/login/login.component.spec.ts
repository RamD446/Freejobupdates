import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import * as database from 'firebase/database';
import * as XLSX from 'xlsx';
import { Job, normalizeJobRecord } from '../../models/job.model';
import { LoginComponent } from './login.component';
import { TiptapEditorComponent } from '../shared/tiptap-editor/tiptap-editor.component';
import { By } from '@angular/platform-browser';

vi.mock('firebase/database', () => ({
  getDatabase: () => ({}),
  ref: () => ({}),
  push: () => ({ key: 'new-job' }),
  onValue: () => () => {},
  remove: async () => {},
  update: async () => {},
  set: async () => {}
}));

vi.mock('xlsx', () => ({
  read: () => ({ SheetNames: ['Jobs'], Sheets: { Jobs: {} } }),
  writeFile: () => {},
  utils: {
    book_new: () => ({}),
    json_to_sheet: (_rows: unknown[]) => ({}),
    book_append_sheet: () => {},
    sheet_to_json: () => []
  }
}));

@Component({ template: '' })
class JobDetailsDestination {}

describe('LoginComponent job editor', () => {
  beforeEach(async () => {
    vi.spyOn(LoginComponent.prototype, 'ngOnInit').mockImplementation(() => {});
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [provideRouter([{ path: 'article/:title', component: JobDetailsDestination }])]
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('disables sign-in for an empty email or while signing in', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    component.authLoading = false;
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.login-submit');
    expect(button.disabled).toBe(true);

    for (const email of [null, '   ', 'publisher@example.test']) {
      component.email = email;
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      expect(button.disabled).toBe(!email?.trim());
    }

    component.isLoading = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
  });

  async function createEditor() {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    component.authLoading = false;
    component.user = {
      uid: 'publisher', email: 'publisher@example.test', emailVerified: true,
      isAnonymous: false, metadata: {}, providerData: [], refreshToken: '',
      tenantId: null, displayName: null, phoneNumber: null, photoURL: null,
      providerId: 'firebase', delete: vi.fn(), getIdToken: vi.fn(),
      getIdTokenResult: vi.fn(), reload: vi.fn(), toJSON: vi.fn()
    };
    component.startCreate();
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  async function createJobList(count: number) {
    const fixture = await createEditor();
    fixture.componentInstance.closeForm();
    fixture.componentInstance.jobs = Array.from({ length: count }, (_, index) => ({
      id: `job-${index + 1}`, title: `Role ${index + 1}`, company: 'Employer',
      description: '', createdDate: '2026-01-01', jobType: index < 50 ? 'Current Openings' : 'Career'
    }));
    fixture.detectChanges();
    return fixture;
  }

  async function editThumbnailJob() {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    component.jobs = [{ ...component.draft, id: 'existing-job', title: 'New role', company: 'Employer' }];
    component.startEdit(component.jobs[0]);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  it('opens the QR generator tab without showing prompts or job listings', async () => {
    const fixture = await createJobList(0);
    const element = fixture.nativeElement as HTMLElement;
    const tab = [...element.querySelectorAll<HTMLButtonElement>('.admin-tabs button')]
      .find((button) => button.textContent === 'QR Code Generator')!;
    tab.click();
    fixture.detectChanges();
    expect(tab.getAttribute('aria-current')).toBe('page');
    expect(element.querySelector('app-qr-code-generator')).not.toBeNull();
    expect(element.querySelector('.prompt-table')).toBeNull();
    expect(element.textContent).not.toContain('No prompts yet.');
    expect(element.querySelector('.admin-job-list')).toBeNull();
  });

  it('creates and edits prompts with a plain-text description', async () => {
    const fixture = await createJobList(0);
    const component = fixture.componentInstance;
    component.activeTab = 'prompts';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No prompts yet.');
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.career-toolbar .primary-button')!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('textarea[name="promptDescription"]')).not.toBeNull();
    component.promptDraft = { name: '  Job prompt  ', description: 'First line\n  Second line  ' };
    const add = vi.spyOn(database, 'push');
    await component.savePrompt();
    expect(add).toHaveBeenCalledWith(expect.anything(), { name: 'Job prompt', description: 'First line\n  Second line  ' });
    expect(component.promptFormOpen).toBe(false);

    component.prompts = [{ id: 'prompt-1', name: 'Job prompt', description: 'Original' }];
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[aria-label="Edit Job prompt"]')!.click();
    fixture.detectChanges();
    expect(component.promptDraft).toEqual({ name: 'Job prompt', description: 'Original' });
    component.promptDraft.description = 'Updated\ntext';
    const save = vi.spyOn(database, 'set');
    const reference = vi.spyOn(database, 'ref');
    await component.savePrompt();
    expect(reference).toHaveBeenCalledWith(expect.anything(), 'prompts/prompt-1');
    expect(save).toHaveBeenCalledWith(expect.anything(), { name: 'Job prompt', description: 'Updated\ntext' });
  });

  it('copies the description and confirms before deleting a prompt', async () => {
    const fixture = await createJobList(0);
    const component = fixture.componentInstance;
    component.activeTab = 'prompts';
    component.prompts = [{ id: 'prompt-1', name: 'Example', description: 'Copy this\nexactly' }];
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[aria-label="Copy Example"]')!.click();
    await fixture.whenStable();
    expect(writeText).toHaveBeenCalledWith('Copy this\nexactly');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const remove = vi.spyOn(database, 'remove');
    await component.deletePrompt(component.prompts[0]);
    expect(remove).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    const reference = vi.spyOn(database, 'ref');
    await component.deletePrompt(component.prompts[0]);
    expect(reference).toHaveBeenCalledWith(expect.anything(), 'prompts/prompt-1');
    expect(remove).toHaveBeenCalled();
  });

  it('shows a prompt description only in its dismissible view dialog', async () => {
    const fixture = await createJobList(0);
    const component = fixture.componentInstance;
    component.activeTab = 'prompts';
    component.prompts = [{ id: 'prompt-1', name: 'Example', description: 'First line\nSecond line' }];
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.prompt-table')?.textContent).not.toContain('First line');
    const trigger = element.querySelector<HTMLButtonElement>('button[aria-label="View description Example"]')!;
    trigger.click();
    fixture.detectChanges();
    const dialog = element.querySelector<HTMLElement>('[aria-labelledby="prompt-view-title"]')!;
    expect(dialog.querySelector('.prompt-description')?.textContent).toBe('First line\nSecond line');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close prompt description');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(element.querySelector('[aria-labelledby="prompt-view-title"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps unsaved prompts open on errors and reports clipboard failures', async () => {
    const fixture = await createJobList(0);
    const component = fixture.componentInstance;
    component.startCreatePrompt();
    component.promptDraft = { name: 'Example', description: 'Text' };
    vi.spyOn(database, 'push').mockImplementation(() => { throw new Error('Denied'); });
    await component.savePrompt();
    expect(component.promptFormOpen).toBe(true);
    expect(component.notice).toContain('Unable to save prompt');
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) } });
    await component.copyPrompt({ id: 'prompt-1', name: 'Example', description: 'Text' });
    expect(component.notice).toContain('Unable to copy');
  });

  function stubImageProcessing(result: string, delayed = false): () => void {
    let finish = () => {};
    vi.stubGlobal('FileReader', class {
      result = result;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL(): void { this.onload?.(); }
    });
    vi.stubGlobal('Image', class {
      width = 100;
      height = 100;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        finish = () => this.onload?.();
        if (!delayed) queueMicrotask(finish);
      }
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(result);
    return () => finish();
  }

  it('navigates from each View link to the corresponding published job', async () => {
    const fixture = await createJobList(2);
    fixture.componentInstance.jobs[1].title = 'Developer & Analyst';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();

    const links = fixture.nativeElement.querySelectorAll('.admin-job-row .admin-job-actions a') as NodeListOf<HTMLAnchorElement>;
    expect(links[0].getAttribute('href')).toBe('/article/role-1?id=job-1');
    expect(links[1].getAttribute('href')).toBe('/article/developer-analyst?id=job-2');
    expect(links[1].getAttribute('aria-label')).toBe('View Developer & Analyst');
    links[1].click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/article/developer-analyst?id=job-2');
  });

  it('provides a navigable View link when a title has no Latin letters', async () => {
    const fixture = await createJobList(1);
    fixture.componentInstance.jobs[0].title = '!!!';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.admin-job-actions a')?.getAttribute('href')).toBe('/article/job?id=job-1');
  });

  it('previews the thumbnail, job details, description and groups of four information rows', async () => {
    const fixture = await createJobList(2);
    Object.assign(fixture.componentInstance.jobs[1], {
      companyImage: 'https://example.test/logo.png', jobThumbnailImage: 'data:image/png;base64,YWJj', totalPosts: 12, lastDateToApply: '2026-12-01',
      description: 'First line\nSecond line',
      fullInformationTableFormat: 'Location: Hyderabad\nSalary: 10:00\nType: Full time\nAge: 18\nOfficial Website:\nhttps://www.upsc.gov.in/\nQualification: Degree'
    });
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector<HTMLButtonElement>('button[aria-label="Image preview Role 2"]')!;
    trigger.click();
    fixture.detectChanges();
    const dialog = element.querySelector<HTMLElement>('[aria-labelledby="image-preview-title"]')!;
    expect(dialog.querySelector('.preview-thumbnail-content img')?.getAttribute('src')).toBe('data:image/png;base64,YWJj');
    expect(dialog.textContent).not.toContain('Role 2');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close image preview');

    const next = () => {
      dialog.querySelector<HTMLButtonElement>('.preview-navigation button:last-child')!.click();
      fixture.detectChanges();
    };
    next();
    expect(dialog.textContent).toContain('Role 2');
    expect(dialog.textContent).toContain('Employer');
    expect(dialog.textContent).toContain('12');
    expect(dialog.textContent).toContain('2026-12-01');
    expect(dialog.querySelector('.preview-company-image img')?.getAttribute('src')).toBe('https://example.test/logo.png');
    next();
    expect(dialog.textContent).toContain('First line');
    expect(dialog.textContent).toContain('Second line');
    expect(dialog.textContent).not.toContain('FREE JOB UPDATES');
    next();
    expect(dialog.querySelectorAll('.preview-rows > div')).toHaveLength(4);
    expect(dialog.textContent).not.toContain('FREE JOB UPDATES');
    expect(dialog.textContent).toContain('10:00');
    expect(dialog.textContent).not.toContain('Qualification');
    next();
    expect(dialog.querySelectorAll('.preview-rows > div')).toHaveLength(2);
    const website = dialog.querySelector('.preview-rows > div')!;
    expect(website.querySelector('dt')?.textContent).toBe('Official Website:');
    expect(website.querySelector('dd')?.textContent).toContain('https://www.upsc.gov.in/');
    expect(website.querySelector('.preview-row-icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(dialog.textContent).toContain('Qualification');
    expect(dialog.textContent).toContain('5 / 5');
    expect(dialog.querySelector<HTMLButtonElement>('.preview-navigation button:last-child')?.disabled).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(element.querySelector('[aria-labelledby="image-preview-title"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('shows a description slide even when optional preview details are absent', async () => {
    const fixture = await createJobList(1);
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('button[aria-label="Image preview Role 1"]')!.click();
    fixture.detectChanges();
    expect(element.querySelector('.preview-slide')?.textContent).toContain('No thumbnail image provided.');
    element.querySelector<HTMLButtonElement>('.preview-navigation button:last-child')!.click();
    fixture.detectChanges();
    expect(element.querySelector('.preview-slide')?.textContent).toContain('Not specified');
    element.querySelector<HTMLButtonElement>('.preview-navigation button:last-child')!.click();
    fixture.detectChanges();
    expect(element.querySelector('.preview-slide')?.textContent).toContain('No description provided.');
    expect(element.querySelector('.preview-navigation')?.textContent).toContain('3 / 3');
    element.querySelector<HTMLButtonElement>('[aria-label="Close image preview"]')!.click();
    fixture.detectChanges();
    expect(element.querySelector('[aria-labelledby="image-preview-title"]')).toBeNull();
  });

  it('shows the walk-in dates on the second slide', async () => {
    const fixture = await createJobList(1);
    Object.assign(fixture.componentInstance.jobs[0], { jobType: 'Recent Walk-ins', walkInDate: '2026-12-01', walkInEndDate: '2026-12-02' });
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('button[aria-label="Image preview Role 1"]')!.click();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.preview-navigation button:last-child')!.click();
    fixture.detectChanges();
    expect(element.querySelector('.preview-slide')?.textContent).toContain('Walk-in date');
    expect(element.querySelector('.preview-slide')?.textContent).toContain('2026-12-01');
    expect(element.querySelector('.preview-slide')?.textContent).toContain('2026-12-02');
  });

  it('only shows the thumbnail editor when editing a job', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('.thumbnail-field')).toBeNull();
    component.startEdit({ ...component.draft, id: 'existing-job' });
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.thumbnail-field')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.editor-grid').lastElementChild.classList.contains('thumbnail-field')).toBe(true);
    component.startCreate();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.thumbnail-field')).toBeNull();
  });

  it('saves image-only thumbnails and displays them on the first preview slide', async () => {
    const fixture = await editThumbnailJob();
    const component = fixture.componentInstance;
    component.draft.title = 'New role';
    component.draft.company = 'Employer';
    const image = 'data:image/png;base64,YWJj';
    stubImageProcessing(image);
    const thumbnail = fixture.nativeElement.querySelector('.thumbnail-field') as HTMLElement;
    const input = thumbnail.querySelector('input[type="file"]') as HTMLInputElement;
    const editor = fixture.debugElement.query(By.css('app-tiptap-editor[name="jobThumbnailImage"]')).componentInstance as TiptapEditorComponent;
    expect(thumbnail.querySelector('button[aria-label="Bold"]')).toBeNull();
    expect(thumbnail.querySelector('button[aria-label="Add image"]')).not.toBeNull();
    editor.editor!.commands.insertContent('Text is not allowed');
    expect(component.draft.jobThumbnailImage).not.toContain('Text is not allowed');
    Object.defineProperty(input, 'files', { value: [new File(['image'], 'job.png', { type: 'image/png' })] });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(component.draft.jobThumbnailImage).toContain(image));
    fixture.detectChanges();
    expect(thumbnail.querySelector('.tiptap-editor img')?.getAttribute('src')).toBe(image);

    const save = vi.spyOn(database, 'set');
    const html = component.draft.jobThumbnailImage;
    await component.saveJob();
    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ jobThumbnailImage: html }));
    component.startEdit(component.jobs[0]);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.draft.jobThumbnailImage).toBe(html);
    expect(fixture.nativeElement.querySelector('.thumbnail-field .tiptap-editor img')?.getAttribute('src')).toBe(image);
    component.closeForm();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[aria-label="Image preview New role"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.preview-thumbnail-content img')?.getAttribute('src')).toBe(image);
    expect(fixture.nativeElement.querySelector('.preview-thumbnail-content strong')).toBeNull();
    fixture.nativeElement.querySelector('.preview-navigation button:last-child').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.preview-thumbnail-content')).toBeNull();
  });

  it('preserves existing formatted thumbnails when saving other fields', async () => {
    const fixture = await editThumbnailJob();
    const component = fixture.componentInstance;
    const html = '<p>Legacy text</p><img src="data:image/png;base64,YWJj">';
    component.startEdit({ ...component.jobs[0], jobThumbnailImage: html });
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const save = vi.spyOn(database, 'set');
    await component.saveJob();
    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ jobThumbnailImage: html }));
  });

  it('rejects pasted text in the thumbnail editor', async () => {
    const fixture = await editThumbnailJob();
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { items: [], types: ['text/plain'], getData: () => 'Pasted text' } });
    fixture.nativeElement.querySelector('.thumbnail-field .ProseMirror').dispatchEvent(paste);
    fixture.detectChanges();
    expect(paste.defaultPrevented).toBe(true);
    expect(fixture.nativeElement.querySelector('.thumbnail-field .image-error')?.textContent).toContain('Paste an image');
    expect(fixture.componentInstance.draft.jobThumbnailImage).not.toContain('Pasted text');
  });

  it('pastes an image into the thumbnail editor', async () => {
    const fixture = await editThumbnailJob();
    const component = fixture.componentInstance;
    const image = 'data:image/jpeg;base64,YWJj';
    const file = new File(['image'], 'paste.jpg', { type: 'image/jpeg' });
    stubImageProcessing(image);
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { items: [{ type: 'image/jpeg', getAsFile: () => file }], files: [file], types: ['Files'], getData: () => '' } });
    fixture.nativeElement.querySelector('.thumbnail-field .ProseMirror').dispatchEvent(paste);
    await vi.waitFor(() => expect(component.draft.jobThumbnailImage).toContain(image));
    fixture.detectChanges();
    expect(paste.defaultPrevented).toBe(true);
  });

  it('reports thumbnail processing failures and ignores results after the form is closed', async () => {
    const fixture = await editThumbnailJob();
    const component = fixture.componentInstance;
    const finish = stubImageProcessing('data:image/png;base64,YWJj', true);
    const input = fixture.nativeElement.querySelector('.thumbnail-field input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File(['bad'], 'bad.png', { type: 'image/png' })] });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.thumbnailLoading).toBe(true);
    expect(fixture.nativeElement.querySelector('.editor-footer button[type="submit"]').disabled).toBe(true);
    component.closeForm();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    component.startCreate();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    finish();
    await fixture.whenStable();
    expect(component.draft.jobThumbnailImage).toBe('');
    component.startEdit(component.jobs[0]);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const secondInput = fixture.nativeElement.querySelector('.thumbnail-field input[type="file"]') as HTMLInputElement;
    Object.defineProperty(secondInput, 'files', { value: [new File(['bad'], 'bad.txt', { type: 'text/plain' })] });
    secondInput.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.thumbnail-field .image-error')?.textContent).toContain('Choose an image file');
    });
  });

  it('copies the selected job details including the full notification HTML', async () => {
    const fixture = await createJobList(2);
    Object.assign(fixture.componentInstance.jobs[1], {
      description: 'Role description', fullInformationTableFormat: 'Location: Hyderabad',
      fullJobInformation: '<p>Complete <strong>notification</strong></p>',
      companyOfficialUrl: 'https://example.test', totalPosts: 5, jobIcon: 'bi-bank'
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('button[aria-label^="Copy job "]') as NodeListOf<HTMLButtonElement>;
    expect(buttons[1].previousElementSibling?.textContent).toBe('Image preview');
    buttons[1].click();
    await fixture.whenStable();
    fixture.detectChanges();

    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain('Job title: Role 2');
    expect(text).toContain('Company: Employer');
    expect(text).toContain('Description: Role description');
    expect(text).toContain('Job information rows: Location: Hyderabad');
    expect(text).toContain('Full notification (HTML): <p>Complete <strong>notification</strong></p>');
    expect(text).toContain('Official URL: https://example.test');
    expect(text).toContain('Total Posts: 5');
    expect(text).toContain('Job icon: bi-bank');
    expect(fixture.nativeElement.textContent).toContain('Job details copied to the clipboard.');
  });

  it('reports a clipboard copy failure', async () => {
    const fixture = await createJobList(1);
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Permission denied')) } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[aria-label="Copy job Role 1"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent)
      .toContain('Unable to copy job details.');
  });

  it('shares the selected published job with its details link and dates', async () => {
    const fixture = await createJobList(2);
    fixture.componentInstance.jobs[1].lastDateToApply = '2026-12-01';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    const buttons = fixture.nativeElement.querySelectorAll('button[aria-label^="Share "]') as NodeListOf<HTMLButtonElement>;
    expect(buttons).toHaveLength(2);
    buttons[1].click();
    await fixture.whenStable();
    fixture.detectChanges();

    const message = writeText.mock.calls[0][0] as string;
    expect(message).toContain('Role 2');
    expect(message).toContain(new URL('/article/role-2?id=job-2', window.location.origin).href);
    expect(message).toContain('Apply by: 1 December 2026');
    expect(fixture.nativeElement.textContent).toContain('Job message copied. Paste it to share.');
  });

  it('shows an error when sharing a published job fails', async () => {
    const fixture = await createJobList(1);
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Permission denied')) } });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[aria-label="Share Role 1"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent)
      .toContain('Unable to share this job.');
  });

  it('paginates published jobs in groups of 50 with bounded navigation', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const fixture = await createJobList(101);
    const element: HTMLElement = fixture.nativeElement;
    const previous = element.querySelector<HTMLButtonElement>('.admin-pagination button:first-child')!;
    const next = element.querySelector<HTMLButtonElement>('.admin-pagination button:last-child')!;
    expect(element.querySelectorAll('.admin-job-row')).toHaveLength(50);
    expect(previous.disabled).toBe(true);
    expect(next.disabled).toBe(false);

    next.click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.admin-job-row')).toHaveLength(50);
    expect(element.querySelector('.admin-job-info strong')?.textContent).toBe('Role 51');

    next.click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.admin-job-row')).toHaveLength(1);
    expect(element.querySelector('.admin-job-info strong')?.textContent).toBe('Role 101');
    expect(element.querySelector('.admin-pagination span')?.textContent).toBe('Page 3 of 3');
    expect(next.disabled).toBe(true);
    expect(previous.disabled).toBe(false);

    previous.click();
    fixture.detectChanges();
    expect(element.querySelector('.admin-job-info strong')?.textContent).toBe('Role 51');
  });

  it('resets pagination when searching or filtering and handles 50 or zero matches', async () => {
    const fixture = await createJobList(101);
    const component = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    const search = element.querySelector<HTMLInputElement>('#admin-search')!;
    const filter = element.querySelector<HTMLSelectElement>('#admin-type')!;
    component.page = 3;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();

    search.value = 'Role 101';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(component.page).toBe(1);
    expect(element.querySelectorAll('.admin-job-row')).toHaveLength(1);
    expect(element.querySelector('.admin-pagination')).toBeNull();

    search.value = '';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    component.page = 2;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    filter.value = 'Current Openings';
    filter.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.page).toBe(1);
    expect(element.querySelectorAll('.admin-job-row')).toHaveLength(50);
    expect(element.querySelector('.admin-pagination')).toBeNull();

    search.value = 'No matching role';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelectorAll('.admin-job-row')).toHaveLength(0);
    expect(element.querySelector('.admin-pagination')).toBeNull();
    expect(element.querySelector('.state-panel')?.textContent).toBe('No jobs match this view.');
  });

  it.each([false, true])('keeps a valid page when the last job is deleted (failure: %s)', async (fails) => {
    const fixture = await createJobList(51);
    const component = fixture.componentInstance;
    component.page = 2;
    if (fails) vi.spyOn(database, 'remove').mockRejectedValueOnce(new Error('Permission denied'));
    component.requestDelete(component.jobs[50]);

    await component.confirmDelete();
    fixture.detectChanges();

    expect(component.page).toBe(fails ? 2 : 1);
    expect(fixture.nativeElement.querySelectorAll('.admin-job-row')).toHaveLength(fails ? 1 : 50);
    expect(component.noticeType).toBe(fails ? 'error' : 'success');
  });

  it('requires confirmation before deleting all jobs, including filtered jobs', async () => {
    const fixture = await createJobList(2);
    const component = fixture.componentInstance;
    const write = vi.spyOn(database, 'update');
    component.search = 'Role 1';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const button = [...element.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Delete all jobs')!;
    button.click();
    fixture.detectChanges();
    expect(element.querySelector('[aria-labelledby="delete-all-jobs-title"]')?.textContent).toContain('including jobs not shown');
    expect(write).not.toHaveBeenCalled();
    component.cancelDeleteAllJobs();
    expect(write).not.toHaveBeenCalled();
    component.requestDeleteAllJobs();
    await component.confirmDeleteAllJobs();
    expect(write).toHaveBeenCalledOnce();
    expect(write.mock.calls[0][1]).toEqual({ jobs: null, topJobs: null });
    expect(component.pendingDeleteAllJobs).toBe(false);
    expect(component.noticeType).toBe('success');
  });

  it('keeps the confirmation open and reports a failed delete', async () => {
    const fixture = await createJobList(1);
    const component = fixture.componentInstance;
    vi.spyOn(database, 'update').mockRejectedValueOnce(new Error('Permission denied'));
    component.requestDeleteAllJobs();
    await component.confirmDeleteAllJobs();
    fixture.detectChanges();
    expect(component.pendingDeleteAllJobs).toBe(true);
    expect(component.jobs).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('[aria-labelledby="delete-all-jobs-title"] [role="alert"]')?.textContent)
      .toContain('Unable to delete all jobs');
  });

  it('disables deleting all jobs when none exist', async () => {
    const fixture = await createJobList(0);
    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
      .find((item) => item.textContent?.trim() === 'Delete all jobs')!;
    expect(button.disabled).toBe(true);
  });

  it('prevents cancelling or submitting twice while deleting', async () => {
    const fixture = await createJobList(1);
    const component = fixture.componentInstance;
    let finish!: () => void;
    const write = vi.spyOn(database, 'update').mockReturnValueOnce(new Promise<void>((resolve) => { finish = resolve; }));
    component.requestDeleteAllJobs();
    const deletion = component.confirmDeleteAllJobs();
    component.cancelDeleteAllJobs();
    await component.confirmDeleteAllJobs();
    expect(component.pendingDeleteAllJobs).toBe(true);
    expect(write).toHaveBeenCalledOnce();
    finish();
    await deletion;
    expect(component.pendingDeleteAllJobs).toBe(false);
  });

  it('offers only the six job types and no Sector or private hiring controls', async () => {
    const fixture = await createEditor();
    const element: HTMLElement = fixture.nativeElement;
    const companyRow = element.querySelector('.job-company-row')!;
    expect(companyRow.querySelector('input[name="company"]')).not.toBeNull();
    expect(companyRow.querySelector('input[name="totalPosts"]')).not.toBeNull();
    expect(companyRow.querySelectorAll('input[type="checkbox"]')).toHaveLength(2);
    expect(fixture.componentInstance.jobTypes).toEqual([
      'Current Openings', 'Upcoming Jobs', 'Career', 'Syllabus', 'Results', 'Recent Walk-ins'
    ]);
    expect(element.querySelectorAll('input[name="jobType"]')).toHaveLength(6);
    expect(element.querySelectorAll('.job-type-options input[name="jobType"]')).toHaveLength(6);
    expect(element.querySelector('input[name="sector"]')).toBeNull();
    expect(element.querySelector('input[name="privateJobType"]')).toBeNull();
    expect(element.querySelector('input[name="walkInDrive"]')).toBeNull();
  });

  it('publishes without an icon picker and preserves existing icons when editing', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    component.draft.title = 'New role';
    component.draft.company = 'Employer';
    const save = vi.spyOn(database, 'set');
    expect(fixture.nativeElement.querySelector('input[name="jobIcon"]')).toBeNull();
    await component.saveJob();
    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ title: 'New role', location: 'All India' }));

    component.startEdit({ ...component.jobs[0], jobIcon: 'bi-bank' });
    await component.saveJob();
    expect(save).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ jobIcon: 'bi-bank' }));
  });

  it('shows company images, selected icons, and globe fallbacks in the dashboard', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    component.closeForm();
    component.jobs = [
      { id: 'one', title: 'One', company: 'Employer', description: '', createdDate: '', companyImage: 'https://example.test/logo.png', jobIcon: 'bi-bank' },
      { id: 'two', title: 'Two', company: 'Employer', description: '', createdDate: '', jobIcon: 'bi-laptop' },
      { id: 'three', title: 'Three', company: 'Employer', description: '', createdDate: '' }
    ];
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const badges = fixture.nativeElement.querySelectorAll('.admin-job-badge') as NodeListOf<HTMLElement>;
    expect(badges[0].querySelector('img')?.getAttribute('src')).toBe('https://example.test/logo.png');
    expect(badges[1].querySelector('.bi-laptop')).not.toBeNull();
    expect(badges[2].querySelector('.bi-globe')).not.toBeNull();
  });

  it('uses the rich-text editor only for the English full notification', async () => {
    const fixture = await createEditor();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('app-tiptap-editor[name="fullJobInformation"]')).not.toBeNull();
    expect(element.querySelector('app-tiptap-editor[name="fullJobInformation"] button[aria-label="Bold"]')).not.toBeNull();
    expect(element.querySelector('app-tiptap-editor[name="teluguJobFullInformation"]')).toBeNull();
    expect(element.querySelector('textarea[name="fullJobInformation"]')).toBeNull();
  });

  it('does not open the image picker when clicking the notification editor', async () => {
    const fixture = await createEditor();
    const element: HTMLElement = fixture.nativeElement;
    const imageInput = element.querySelector<HTMLInputElement>('app-tiptap-editor input[type="file"]')!;
    const imageClick = vi.fn();
    imageInput.addEventListener('click', imageClick);

    element.querySelector<HTMLElement>('app-tiptap-editor .tiptap-editor')!.click();

    expect(imageClick).not.toHaveBeenCalled();
  });

  it('keeps company and apply URL as independent text fields', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    component.careerLinks = [
      { id: 'career-1', companyName: 'Example Company', officialUrl: 'https://example.test', sector: 'Private' }
    ];
    const companyInput = fixture.nativeElement.querySelector('input[name="company"]') as HTMLInputElement;
    const applyInput = fixture.nativeElement.querySelector('input[name="otherLink"]') as HTMLInputElement;
    component.draft.companyOfficialUrl = 'https://custom.test';
    companyInput.value = 'Example Company';
    companyInput.dispatchEvent(new Event('input', { bubbles: true }));
    applyInput.value = 'https://apply.test';
    applyInput.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(companyInput.type).toBe('text');
    expect(applyInput.type).toBe('text');
    expect(component.draft.company).toBe('Example Company');
    expect(component.draft.otherLink).toBe('https://apply.test');
    expect(component.draft.companyOfficialUrl).toBe('https://custom.test');
    expect(fixture.nativeElement.querySelector('.company-suggestions')).toBeNull();
  });

  it('lets publishers select both experience choices independently', async () => {
    const fixture = await createEditor();
    const choices = fixture.nativeElement.querySelectorAll('.experience-picker input[type="checkbox"]') as NodeListOf<HTMLInputElement>;
    choices[0].click();
    choices[1].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.draft.experience).toBe('Freshers, Experienced');
    expect(fixture.nativeElement.querySelectorAll('.experience-picker .selected')).toHaveLength(2);
    choices[0].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.draft.experience).toBe('Experienced');
    expect(fixture.nativeElement.querySelectorAll('.experience-picker .selected')).toHaveLength(1);
  });

  it('offers Upcoming Jobs and preserves the job type when editing', async () => {
    const fixture = await createEditor();
    const element: HTMLElement = fixture.nativeElement;
    const choices = [...element.querySelectorAll('input[name="jobType"]')];
    expect(choices.map((input) => input.parentElement?.textContent?.trim()))
      .toEqual(['Current Openings', 'Upcoming Jobs', 'Career', 'Syllabus', 'Results', 'Recent Walk-ins']);
    const upcoming = [...element.querySelectorAll<HTMLInputElement>('input[name="jobType"]')]
      .find((input) => input.parentElement?.textContent?.trim() === 'Upcoming Jobs');
    expect(upcoming).toBeDefined();
    upcoming?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.draft.jobType).toBe('Upcoming Jobs');

    fixture.componentInstance.startEdit({ ...fixture.componentInstance.draft, id: 'upcoming-job' });
    expect(fixture.componentInstance.draft.jobType).toBe('Upcoming Jobs');
  });

  it('offers optional locations for current openings and walk-ins, clearing them when the type changes', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    const detailsRow = element.querySelector('.job-details-row')!;
    expect(detailsRow.querySelector('select[name="location"]')).not.toBeNull();
    expect(detailsRow.querySelector('input[name="jobStatus"]')).not.toBeNull();
    expect(detailsRow.querySelector('input[name="lastDateToApply"]')).not.toBeNull();
    let select = element.querySelector<HTMLSelectElement>('select[name="location"]')!;
    expect([...select.options].map((option) => option.value)).toEqual(['', 'All India', 'Andhra Pradesh', 'Telangana']);
    expect(select.value).toBe('All India');
    select.value = 'Telangana';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.draft.location).toBe('Telangana');
    [...element.querySelectorAll<HTMLInputElement>('input[name="jobType"]')]
      .find((input) => input.parentElement?.textContent?.trim() === 'Recent Walk-ins')!.click();
    fixture.detectChanges();
    select = element.querySelector<HTMLSelectElement>('select[name="location"]')!;
    expect([...select.options].map((option) => option.value)).toEqual(['', 'Hyderabad', 'Visakhapatnam', 'Bengaluru']);
    expect(component.draft.location).toBe('');
    select.value = 'Visakhapatnam';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    component.draft.title = 'Walk-in role';
    component.draft.company = 'Employer';
    const save = vi.spyOn(database, 'set');
    await component.saveJob();
    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ location: 'Visakhapatnam' }));
    component.startEdit(component.jobs[0]);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelector<HTMLSelectElement>('select[name="location"]')?.value).toBe('Visakhapatnam');
    [...element.querySelectorAll<HTMLInputElement>('input[name="jobType"]')]
      .find((input) => input.parentElement?.textContent?.trim() === 'Career')!.click();
    fixture.detectChanges();
    expect(element.querySelector('select[name="location"]')).toBeNull();
    expect(component.draft.location).toBe('');
    [...element.querySelectorAll<HTMLInputElement>('input[name="jobType"]')]
      .find((input) => input.parentElement?.textContent?.trim() === 'Current Openings')!.click();
    fixture.detectChanges();
    expect(component.draft.location).toBe('All India');
  });

  it('preserves an existing location outside the current dropdown options', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    component.startEdit({ ...component.draft, id: 'legacy', location: 'Chennai' });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('select[name="location"]').value).toBe('Chennai');
    component.startEdit({ ...component.draft, id: 'legacy-empty', location: undefined });
    expect(component.draft.location).toBe('');
  });

  it('defaults to active and saves, displays, and edits an inactive status', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    expect(component.draft.status).toBe('Active');
    const inactive = fixture.nativeElement.querySelector('input[name="jobStatus"][value="Inactive"]') as HTMLInputElement;
    inactive.click();
    fixture.detectChanges();
    expect(component.draft.status).toBe('Inactive');
    component.draft.title = 'Inactive role';
    component.draft.company = 'Employer';
    const save = vi.spyOn(database, 'set');
    await component.saveJob();
    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: 'Inactive' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.admin-job-info')?.textContent).toContain('Inactive');
    component.startEdit(component.jobs[0]);
    expect(component.draft.status).toBe('Inactive');
    component.startEdit({ ...component.jobs[0], status: undefined });
    expect(component.draft.status).toBe('Active');
  });

  it('prefills the author and saves the default when the field is cleared', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    expect(component.draft.createdBy).toBe('yalla ramana');
    component.draft.title = 'New role';
    component.draft.company = 'Employer';
    component.draft.createdBy = '   ';
    const save = vi.spyOn(database, 'set');

    await component.saveJob();

    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      createdBy: 'yalla ramana'
    }));
  });

  it('preserves a custom author when publishing', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    component.draft.title = 'New role';
    component.draft.company = 'Employer';
    component.draft.createdBy = 'Custom publisher';
    const save = vi.spyOn(database, 'set');

    await component.saveJob();

    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      createdBy: 'Custom publisher'
    }));
  });

  it('saves the official, apply, and PDF URLs with the job', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    const urlRow = fixture.nativeElement.querySelector('.job-urls-row') as HTMLElement;
    expect(urlRow.querySelector('input[name="companyOfficialUrl"]')).not.toBeNull();
    expect(urlRow.querySelector('input[name="otherLink"]')).not.toBeNull();
    expect(urlRow.querySelector('input[name="applyPdfLink"]')).not.toBeNull();
    component.draft.title = 'New role';
    component.draft.company = 'Employer';
    component.draft.companyOfficialUrl = 'https://employer.test/careers';
    component.draft.otherLink = 'https://employer.test/apply';
    component.draft.applyPdfLink = 'https://employer.test/notice.pdf';
    const save = vi.spyOn(database, 'set');

    await component.saveJob();

    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      companyOfficialUrl: 'https://employer.test/careers',
      otherLink: 'https://employer.test/apply',
      applyPdfLink: 'https://employer.test/notice.pdf'
    }));
  });

  it('normalizes legacy job classifications and does not save removed classification fields', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    const legacyJob = {
      ...component.draft, id: 'legacy-job', title: 'Legacy role', company: 'Employer',
      jobType: 'IT Jobs', sector: 'Private', privateJobType: 'Walk-in', walkInDrive: true,
      walkInDate: '2026-12-01'
    };
    component.startEdit(normalizeJobRecord('legacy-job', legacyJob));
    expect(component.draft.jobType).toBe('Recent Walk-ins');
    expect('sector' in component.draft).toBe(false);
    expect('privateJobType' in component.draft).toBe(false);
    expect('walkInDrive' in component.draft).toBe(false);

    const save = vi.spyOn(database, 'set');
    await component.saveJob();

    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      jobType: 'Recent Walk-ins', walkInDate: '2026-12-01'
    }));
    expect(save.mock.calls[0][1]).not.toHaveProperty('sector');
    expect(save.mock.calls[0][1]).not.toHaveProperty('privateJobType');
    expect(save.mock.calls[0][1]).not.toHaveProperty('walkInDrive');
  });

  it('uses the Recent Walk-ins job type to show and save its date', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    expect(component.jobTypes).toContain('Recent Walk-ins');
    expect(element.textContent).toContain('Recent Walk-ins');
    component.draft.jobType = 'Recent Walk-ins';
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('input[name="walkInDate"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[name="walkInEndDate"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[name="lastDateToApply"]')).toBeNull();

    component.draft.title = 'Recent walk-in role';
    component.draft.company = 'Employer';
    component.draft.walkInDate = '2026-12-01';
    component.draft.walkInEndDate = '2026-12-02';
    const save = vi.spyOn(database, 'set');
    await component.saveJob();
    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      jobType: 'Recent Walk-ins',
      walkInDate: '2026-12-01', walkInEndDate: '2026-12-02'
    }));
    component.startEdit(component.jobs[0]);
    expect(component.draft.walkInEndDate).toBe('2026-12-02');
    expect(save.mock.calls[0][1]).not.toHaveProperty('sector');
    expect(save.mock.calls[0][1]).not.toHaveProperty('privateJobType');
    expect(save.mock.calls[0][1]).not.toHaveProperty('walkInDrive');
  });

  it('rejects a walk-in end date without a start or before the start', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    component.draft.title = 'Walk-in role';
    component.draft.jobType = 'Recent Walk-ins';
    component.draft.walkInEndDate = '2026-06-12';
    const save = vi.spyOn(database, 'set');
    await component.saveJob();
    expect(save).not.toHaveBeenCalled();
    expect(component.notice).toContain('walk-in start date');
    component.draft.walkInDate = '2026-06-13';
    await component.saveJob();
    expect(save).not.toHaveBeenCalled();
    expect(component.formOpen).toBe(true);
    component.draft.walkInEndDate = '2026-06-13';
    await component.saveJob();
    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ walkInEndDate: '2026-06-13' }));
  });

  it('exports jobs with a single canonical job type column', async () => {
    const fixture = await createEditor();
    fixture.componentInstance.jobs = [{
      id: 'walk-in', title: 'Recent walk-in role', company: 'Employer',
      jobType: 'Recent Walk-ins', location: 'Hyderabad', status: 'Inactive', description: '', createdDate: '', walkInDate: '2026-12-01', walkInEndDate: '2026-12-02', jobThumbnailImage: 'data:image/png;base64,YWJj'
    } satisfies Job];
    const sheet = vi.spyOn(XLSX.utils, 'json_to_sheet');
    const write = vi.spyOn(XLSX, 'writeFile');

    fixture.componentInstance.exportJobs();

    const rows = sheet.mock.calls[0][0] as Array<Record<string, unknown>>;
    const headers = sheet.mock.calls[0][1]?.header;
    expect(rows[0]).toMatchObject({ 'Job type': 'Recent Walk-ins', 'Job location': 'Hyderabad', 'Job status': 'Inactive', 'Walk-in date': '2026-12-01', 'Walk-in end date': '2026-12-02' });
    expect(headers).toContain('Job location');
    expect(headers).toContain('Walk-in end date');
    expect(headers).toContain('Job status');
    expect(headers).toContain('Job thumbnail image');
    expect(rows[0]['Job thumbnail image']).toBe('data:image/png;base64,YWJj');
    expect(write).toHaveBeenCalledWith(expect.anything(), expect.stringMatching(/\.xlsx$/), { bookType: 'xlsx' });
    expect(rows[0]).not.toHaveProperty('Sector');
    expect(rows[0]).not.toHaveProperty('Private hiring type');
    expect(headers).not.toContain('Sector');
    expect(headers).not.toContain('Private hiring type');
  });

  it('round-trips long thumbnail HTML across spreadsheet columns without splitting emoji', async () => {
    const fixture = await createEditor();
    const html = '<p>' + 'a'.repeat(32763) + '\uD83D\uDE00' + 'x'.repeat(32767 * 9) + '</p>';
    fixture.componentInstance.jobs = [{
      id: 'job', title: 'Role', company: 'Employer', description: '', createdDate: '', jobThumbnailImage: html
    }];
    const sheet = vi.spyOn(XLSX.utils, 'json_to_sheet');
    fixture.componentInstance.exportJobs();
    const row = (sheet.mock.calls[0][0] as Array<Record<string, string>>)[0];
    const chunks = Object.entries(row).filter(([key]) => key.startsWith('Job thumbnail image'));
    expect(chunks.length).toBeGreaterThan(10);
    expect(chunks.every(([, value]) => value.length <= 32767 && !/[\uD800-\uDBFF]$/.test(value))).toBe(true);
    vi.spyOn(XLSX.utils, 'sheet_to_json').mockReturnValue([row] as never);
    const add = vi.spyOn(database, 'push');
    const event = { target: { files: [{ arrayBuffer: async () => new ArrayBuffer(0) }], value: 'jobs.xlsx' } } as unknown as Event;
    await fixture.componentInstance.importJobs(event);
    expect(add.mock.calls[0][1]).toMatchObject({ jobThumbnailImage: html });
  });

  it('imports legacy classification columns into the single job type field', async () => {
    const fixture = await createEditor();
    const row = {
      'Job title': 'Walk-in role', Company: 'Employer', 'Job type': 'IT Jobs',
      Sector: 'Private', 'Private hiring type': 'Walk-in', 'Job location': 'Hyderabad', 'Walk-in date': '2026-12-01', 'Walk-in end date': '2026-12-02', 'Job status': 'inactive', 'Job thumbnail image': 'data:image/png;base64,YWJj'
    };
    vi.spyOn(XLSX.utils, 'sheet_to_json').mockReturnValue([row] as never);
    const add = vi.spyOn(database, 'push');
    const event = {
      target: {
        files: [{ arrayBuffer: async () => new ArrayBuffer(0) }],
        value: 'jobs.xlsx'
      }
    } as unknown as Event;

    await fixture.componentInstance.importJobs(event);

    expect(add).toHaveBeenCalled();
    const saved = add.mock.calls[0][1] as Record<string, unknown>;
    expect(saved).toMatchObject({ jobType: 'Recent Walk-ins', location: 'Hyderabad', status: 'Inactive', walkInDate: '2026-12-01', walkInEndDate: '2026-12-02' });
    expect(saved['jobThumbnailImage']).toBe('data:image/png;base64,YWJj');
    expect(saved).not.toHaveProperty('sector');
    expect(saved).not.toHaveProperty('privateJobType');
    expect(saved).not.toHaveProperty('walkInDrive');
  });

  it('rejects an invalid imported walk-in range', async () => {
    const fixture = await createEditor();
    vi.spyOn(XLSX.utils, 'sheet_to_json').mockReturnValue([{
      'Job title': 'Role', Company: 'Employer', 'Job type': 'Recent Walk-ins',
      'Walk-in date': '2026-06-13', 'Walk-in end date': '2026-06-12'
    }] as never);
    const add = vi.spyOn(database, 'push');
    const event = { target: { files: [{ arrayBuffer: async () => new ArrayBuffer(0) }], value: 'jobs.xlsx' } } as unknown as Event;
    await fixture.componentInstance.importJobs(event);
    expect(add).not.toHaveBeenCalled();
    expect(fixture.componentInstance.notice).toContain('Invalid walk-in dates');
  });

  it('defaults missing spreadsheet status to active and rejects invalid values', async () => {
    const fixture = await createEditor();
    const row = { 'Job title': 'Role', Company: 'Employer' };
    const read = vi.spyOn(XLSX.utils, 'sheet_to_json').mockReturnValue([row] as never);
    const add = vi.spyOn(database, 'push');
    const event = { target: { files: [{ arrayBuffer: async () => new ArrayBuffer(0) }], value: 'jobs.xlsx' } } as unknown as Event;
    await fixture.componentInstance.importJobs(event);
    expect(add.mock.calls[0][1]).toMatchObject({ status: 'Active' });
    add.mockClear();
    read.mockReturnValue([{ ...row, 'Job status': 'paused' }] as never);
    await fixture.componentInstance.importJobs(event);
    expect(add).not.toHaveBeenCalled();
    expect(fixture.componentInstance.notice).toContain('Invalid job status');
  });

  it('leaves the video empty by default and preserves a supplied video through save and edit', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    expect(component.draft.youtubeUrl).toBe('');
    component.draft.title = 'New role';
    component.draft.company = 'Employer';
    const youtubeUrl = 'https://www.youtube.com/watch?v=8Tr_JiktpBk&list=PLVlQHNRLflP-jc5Fbhfdhzv52AWYq836j&index=2';
    component.draft.youtubeUrl = youtubeUrl;
    const save = vi.spyOn(database, 'set');
    await component.saveJob();
    expect(save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ youtubeUrl }));
    component.startEdit(component.jobs[0]);
    expect(component.draft.youtubeUrl).toBe(youtubeUrl);
  });

  it('does not save Telugu full notification content', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    expect('teluguJobFullInformation' in component.draft).toBe(false);
    component.draft.title = 'New role';
    component.draft.company = 'Employer';
    const save = vi.spyOn(database, 'set');

    await component.saveJob();

    expect(save).toHaveBeenCalled();
    expect(save.mock.calls[0][1]).not.toHaveProperty('teluguJobFullInformation');
  });

  it('drops legacy Telugu notification content when editing an existing job', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    const legacyJob = {
      ...component.draft,
      id: 'legacy-job',
      title: 'Legacy role',
      company: 'Employer'
    };
    Object.assign(legacyJob, { teluguJobFullInformation: '<p>Legacy Telugu details</p>' });
    component.startEdit(legacyJob);
    expect('teluguJobFullInformation' in component.draft).toBe(false);
    const save = vi.spyOn(database, 'set');

    await component.saveJob();

    expect(save).toHaveBeenCalled();
    expect(save.mock.calls[0][1]).not.toHaveProperty('teluguJobFullInformation');
  });

  it('rejects invalid video URLs without publishing', async () => {
    const fixture = await createEditor();
    const component = fixture.componentInstance;
    component.draft.title = 'New role';
    component.draft.youtubeUrl = 'https://example.test/video';
    const save = vi.spyOn(database, 'set');
    await component.saveJob();
    expect(save).not.toHaveBeenCalled();
    expect(component.noticeType).toBe('error');
    expect(component.notice).toContain('valid YouTube video URL');
    expect(component.formOpen).toBe(true);
  });
});
