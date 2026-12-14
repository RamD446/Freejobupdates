import { ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { browserSessionPersistence, onAuthStateChanged, setPersistence, signInWithEmailAndPassword, signOut, User } from 'firebase/auth';
import { onValue, push, ref, remove, set, update } from 'firebase/database';
import * as XLSX from 'xlsx';
import { auth, db } from '../../../config/firebase.config';
import { getJobLink, JOB_TYPES, Job, normalizeJobRecord, normalizeJobType } from '../../models/job.model';
import { TiptapEditorComponent } from '../shared/tiptap-editor/tiptap-editor.component';
import { CompanyImageComponent } from '../shared/company-image/company-image.component';
import { PageLoaderComponent } from '../shared/page-loader/page-loader.component';
import { youtubeEmbedUrl } from '../../utils/youtube';
import { shareJobMessage } from '../../utils/job-share';
import { validWalkInRange } from '../../utils/walk-in-date';
import { jobInformationRows, jobPlainText } from '../../utils/job-information';

interface CareerLink {
  id: string;
  companyName: string;
  officialUrl: string;
  sector: 'Government' | 'Private';
  governmentType?: string;
  state?: string;
}

interface SavedPrompt {
  id: string;
  name: string;
  description: string;
}

const DEFAULT_CREATED_BY = 'Freejobinfoartmation -team';
const CAREER_COLUMNS = ['Company Name', 'Official URL', 'Sector', 'Government Type', 'State'] as const;
const EXCEL_CELL_LIMIT = 32767;

function thumbnailChunks(value: string): string[] {
  const chunks: string[] = [];
  for (let start = 0; start < value.length;) {
    let end = Math.min(start + EXCEL_CELL_LIMIT, value.length);
    if (end < value.length && /[\uD800-\uDBFF]/.test(value[end - 1])) end--;
    chunks.push(value.slice(start, end));
    start = end;
  }
  return chunks;
}

function thumbnailColumn(index: number): string {
  return index === 0 ? 'Job thumbnail image' : `Job thumbnail image ${index + 1}`;
}

const JOB_ICONS = [
  ['bi-bank', 'Bank'], ['bi-mortarboard-fill', 'Education'], ['bi-people-fill', 'People'], ['bi-globe', 'Global'],
  ['bi-gear-fill', 'Engineering'], ['bi-heart-pulse-fill', 'Healthcare'], ['bi-laptop', 'Laptop'], ['bi-code-slash', 'Code']
].map(([id, label]) => ({ id, label }));

function emptyDraft(): Job {
  return {
    id: '', title: '', company: '', companyImage: '', jobThumbnailImage: '',
    jobType: 'Current Openings', location: '', status: 'Active', experience: '', totalPosts: null, fullInformationTableFormat: '',
    fullJobInformation: '', walkInDate: '', walkInEndDate: '', lastDateToApply: '', description: '',
    companyOfficialUrl: '', otherLink: '', applyPdfLink: '', youtubeUrl: '', createdBy: DEFAULT_CREATED_BY, createdDate: ''
  };
}

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, TiptapEditorComponent, CompanyImageComponent, PageLoaderComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit, OnDestroy {
  user: User | null = null;
  authLoading = true;
  isLoading = false;
  email: string | null = '';
  password = '';
  loginError = '';
  jobs: Job[] = [];
  careerLinks: CareerLink[] = [];
  activeTab: 'jobs' | 'careerLinks' | 'topJobs' | 'prompts' = 'jobs';
  prompts: SavedPrompt[] = [];
  promptDraft = { name: '', description: '' };
  editingPromptId: string | null = null;
  promptFormOpen = false;
  savingPrompt = false;
  deletingPromptId: string | null = null;
  viewedPrompt: SavedPrompt | null = null;
  private promptViewTrigger: HTMLElement | null = null;
  @ViewChild('promptViewClose') set promptViewClose(button: ElementRef<HTMLButtonElement> | undefined) {
    button?.nativeElement.focus();
  }
  careerDraft = { companyName: '', officialUrl: '', sector: 'Government' as 'Government' | 'Private', governmentType: '', state: '' };
  topJobIds: string[] = [];
  selectedTopJobId = '';
  savingTopJobs = false;
  editingCareerId: string | null = null;
  careerFormOpen = false;
  savingCareer = false;
  importingCareers = false;
  pendingDeleteJob: Job | null = null;
  pendingDeleteAllJobs = false;
  deletingAllJobs = false;
  private deleteAllTrigger: HTMLElement | null = null;
  @ViewChild('deleteAllCancel') set deleteAllCancel(button: ElementRef<HTMLButtonElement> | undefined) {
    button?.nativeElement.focus();
  }
  previewJob: Job | null = null;
  previewIndex = 0;
  previewDescription = '';
  previewRows: Array<Array<[string, string]>> = [];
  private previewTrigger: HTMLElement | null = null;
  @ViewChild('previewClose') set previewClose(button: ElementRef<HTMLButtonElement> | undefined) {
    button?.nativeElement.focus();
  }
  deleting = false;
  search = '';
  filter = 'All job types';
  page = 1;
  readonly pageSize = 50;
  readonly jobLink = getJobLink;
  draft = emptyDraft();
  thumbnailLoading = false;
  titleError = false;
  jobIconError = false;
  editingId: string | null = null;
  formOpen = false;
  saving = false;
  companySearchOpen = false;
  importing = false;
  notice = '';
  shareMessage = '';
  noticeType: 'success' | 'error' | 'info' = 'info';
  jobTypes = JOB_TYPES;
  readonly currentOpeningLocations = ['All India', 'Andhra Pradesh', 'Telangana'];
  readonly walkInLocations = ['Hyderabad', 'Visakhapatnam', 'Bengaluru'];
  jobIcons = JOB_ICONS;
  private stopAuth: (() => void) | null = null;
  private stopJobs: (() => void) | null = null;
  private stopCareers: (() => void) | null = null;
  private stopTopJobs: (() => void) | null = null;
  private stopPrompts: (() => void) | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private cdr: ChangeDetectorRef, private router: Router) {}

  ngOnInit(): void {
    this.stopAuth = onAuthStateChanged(auth, (user) => {
      this.user = user;
      this.authLoading = false;
      if (user) {
        this.loadJobs();
        this.loadCareers();
        this.loadTopJobs();
        this.loadPrompts();
      }
      else {
        this.pendingDeleteAllJobs = false;
        this.thumbnailLoading = false;
        this.closeImagePreview();
        this.stopJobs?.();
        this.stopCareers?.();
        this.stopTopJobs?.();
        this.stopPrompts?.();
        this.jobs = [];
        this.careerLinks = [];
        this.topJobIds = [];
        this.prompts = [];
        this.promptFormOpen = false;
        this.editingPromptId = null;
        this.closePromptView();
        this.cdr.detectChanges();
      }
    });
  }

  ngOnDestroy(): void {
    this.thumbnailLoading = false;
    this.stopAuth?.();
    this.stopJobs?.();
    this.stopCareers?.();
    this.stopTopJobs?.();
    this.stopPrompts?.();
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
  }

  get filteredJobs(): Job[] {
    const query = this.search.trim().toLowerCase();
    return this.jobs.filter((job) => {
      const matchesType = this.filter === 'All job types' || job.jobType === this.filter;
      return matchesType && (!query || `${job.title} ${job.company}`.toLowerCase().includes(query));
    });
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.filteredJobs.length / this.pageSize));
  }

  get visibleJobs(): Job[] {
    const start = (this.page - 1) * this.pageSize;
    return this.filteredJobs.slice(start, start + this.pageSize);
  }

  setPage(page: number): void {
    this.page = Math.min(Math.max(1, page), this.pageCount);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  openImagePreview(job: Job, event: Event): void {
    this.previewTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.previewJob = job;
    this.previewIndex = 0;
    this.previewDescription = jobPlainText(job.description || '');
    const rows = jobInformationRows(job.fullInformationTableFormat || '');
    this.previewRows = [];
    for (let index = 0; index < rows.length; index += 4) {
      this.previewRows.push(rows.slice(index, index + 4));
    }
  }

  closeImagePreview(): void {
    this.previewJob = null;
    this.previewTrigger?.focus();
    this.previewTrigger = null;
  }

  get previewSlideCount(): number {
    return 3 + this.previewRows.length;
  }

  trapPreviewFocus(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const dialog = event.currentTarget;
    if (!(dialog instanceof HTMLElement)) return;
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]'));
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  async shareJob(job: Job): Promise<void> {
    this.shareMessage = '';
    const path = this.router.serializeUrl(this.router.createUrlTree(this.jobLink(job), { queryParams: { id: job.id } }));
    this.shareMessage = await shareJobMessage(job, new URL(path, window.location.origin).href);
    this.cdr.markForCheck();
  }

  async copyJob(job: Job): Promise<void> {
    this.shareMessage = '';
    const fields: Array<[string, string | number | null | undefined]> = [
      ['Job ID', job.id], ['Job title', job.title], ['Company', job.company],
      ['Company image URL', job.companyImage], ['Job thumbnail image', job.jobThumbnailImage], ['Job icon', job.jobIcon],
      ['Job type', job.jobType], ['Job location', job.location], ['Job status', job.status], ['Experience', job.experience],
      ['Total Posts', job.totalPosts], ['Walk-in date', job.walkInDate],
      ['Walk-in end date', job.walkInEndDate], ['Last date to apply', job.lastDateToApply],
      ['Description', job.description], ['Job information rows', job.fullInformationTableFormat],
      ['Full notification (HTML)', job.fullJobInformation], ['Official URL', job.companyOfficialUrl],
      ['Apply URL', job.otherLink], ['PDF URL', job.applyPdfLink], ['YouTube URL', job.youtubeUrl],
      ['Created by', job.createdBy], ['Created date', job.createdDate], ['Updated date', job.updatedDate]
    ];
    const text = fields
      .filter(([, value]) => value !== null && value !== undefined && value !== '')
      .map(([label, value]) => `${label}: ${value}`)
      .join('\n\n');

    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard is not available in this browser.');
      await navigator.clipboard.writeText(text);
      this.shareMessage = 'Job details copied to the clipboard.';
    } catch (error) {
      console.error('Unable to copy job details', error);
      this.shareMessage = 'Unable to copy job details. Please try again.';
    }
    this.cdr.markForCheck();
  }

  get availableTopJobs(): Job[] {
    const selectedIds = new Set(this.selectedTopJobs.map((job) => job.id));
    return this.jobs.filter((job) => !selectedIds.has(job.id));
  }

  get companyOptions(): string[] {
    const companyNames = this.careerLinks.map((link) => link.companyName.trim()).filter(Boolean);
    if (this.editingId && this.draft.company.trim()) companyNames.push(this.draft.company.trim());
    return [...new Set(companyNames)]
      .sort((first, second) => first.localeCompare(second));
  }

  get filteredCompanyOptions(): string[] {
    const query = this.draft.company.trim().toLocaleLowerCase();
    return this.companyOptions.filter((companyName) => companyName.toLocaleLowerCase().includes(query));
  }

  selectCompany(companyName: string): void {
    this.draft.company = companyName;
    this.draft.companyOfficialUrl = this.careerLinks.find((link) =>
      link.companyName.trim().toLocaleLowerCase() === companyName.trim().toLocaleLowerCase()
    )?.officialUrl.trim() || '';
    this.companySearchOpen = false;
  }

  onCompanyInput(event: Event): void {
    this.companySearchOpen = true;
    const target = event.currentTarget;
    if (!(target instanceof HTMLInputElement)) return;
    const companyName = target.value.trim().toLocaleLowerCase();
    this.draft.companyOfficialUrl = this.careerLinks.find((link) =>
      link.companyName.trim().toLocaleLowerCase() === companyName
    )?.officialUrl.trim() || '';
  }

  get selectedTopJobs(): Job[] {
    const jobsById = new Map(this.jobs.map((job) => [job.id, job]));
    return this.topJobIds.map((id) => jobsById.get(id)).filter((job): job is Job => Boolean(job));
  }

  async login(): Promise<void> {
    this.loginError = '';
    this.isLoading = true;
    try {
      await setPersistence(auth, browserSessionPersistence);
      await signInWithEmailAndPassword(auth, this.email?.trim() || '', this.password);
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
      if (['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/user-not-found', 'auth/wrong-password'].includes(code)) this.loginError = 'Invalid email or password. Please try again.';
      else if (code === 'auth/invalid-email') this.loginError = 'Enter a valid email address.';
      else this.loginError = error instanceof Error ? error.message : 'Unable to sign in. Check your credentials.';
      this.isLoading = false;
    }
  }

  async logout(): Promise<void> {
    await signOut(auth);
    this.thumbnailLoading = false;
    this.closeImagePreview();
    this.formOpen = false;
    this.editingId = null;
    this.careerFormOpen = false;
    this.editingCareerId = null;
    this.promptFormOpen = false;
    this.editingPromptId = null;
    this.closePromptView();
  }

  private loadJobs(): void {
    this.stopJobs?.();
    this.isLoading = true;
    this.stopJobs = onValue(ref(db, 'jobs'), (snapshot) => {
      const data = snapshot.val() as Record<string, object> | null;
      this.jobs = data ? Object.entries(data).map(([id, item]) => normalizeJobRecord(id, item)) : [];
      this.jobs.sort((first, second) => this.time(second.createdDate) - this.time(first.createdDate));
      this.page = Math.min(this.page, this.pageCount);
      this.isLoading = false;
      this.cdr.detectChanges();
    }, () => {
      this.notice = 'Could not load jobs. Check your database access rules.';
      this.isLoading = false;
      this.cdr.detectChanges();
    });
  }

  private loadCareers(): void {
    this.stopCareers?.();
    this.stopCareers = onValue(ref(db, 'careerLinks'), (snapshot) => {
      const data = snapshot.val() as Record<string, Omit<CareerLink, 'id'>> | null;
      this.careerLinks = data ? Object.entries(data).map(([id, item]) => ({ id, ...item })) : [];
      this.careerLinks.sort((first, second) => first.companyName.localeCompare(second.companyName));
      this.cdr.detectChanges();
    }, () => this.showNotice('Could not load career links. Check your database access rules.', 'error'));
  }

  private loadTopJobs(): void {
    this.stopTopJobs?.();
    this.stopTopJobs = onValue(ref(db, 'topJobs'), (snapshot) => {
      const value = snapshot.val();
      this.topJobIds = Array.isArray(value)
        ? value.filter((id: unknown): id is string => typeof id === 'string').slice(0, 6)
        : [];
      this.cdr.detectChanges();
    }, () => this.showNotice('Could not load the Top 6 Jobs selection.', 'error'));
  }

  private loadPrompts(): void {
    this.stopPrompts?.();
    this.stopPrompts = onValue(ref(db, 'prompts'), (snapshot) => {
      const data = snapshot.val() as Record<string, Omit<SavedPrompt, 'id'>> | null;
      this.prompts = data ? Object.entries(data).map(([id, item]) => ({ ...item, id })) : [];
      this.prompts.sort((first, second) => first.name.localeCompare(second.name));
      this.cdr.detectChanges();
    }, () => this.showNotice('Could not load prompts. Check your database access rules.', 'error'));
  }

  openPromptView(prompt: SavedPrompt, event: Event): void {
    this.promptViewTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.viewedPrompt = prompt;
  }

  closePromptView(): void {
    this.viewedPrompt = null;
    this.promptViewTrigger?.focus();
    this.promptViewTrigger = null;
  }

  startCreatePrompt(): void {
    this.promptDraft = { name: '', description: '' };
    this.editingPromptId = null;
    this.promptFormOpen = true;
    this.dismissNotice();
  }

  startEditPrompt(prompt: SavedPrompt): void {
    this.promptDraft = { name: prompt.name, description: prompt.description };
    this.editingPromptId = prompt.id;
    this.promptFormOpen = true;
    this.dismissNotice();
  }

  closePromptForm(): void {
    if (this.savingPrompt) return;
    this.promptFormOpen = false;
    this.editingPromptId = null;
  }

  async savePrompt(): Promise<void> {
    if (this.savingPrompt) return;
    const name = this.promptDraft.name.trim();
    const description = this.promptDraft.description;
    if (!name || !description.trim()) {
      this.showNotice('Enter a prompt name and description.', 'error');
      return;
    }
    this.savingPrompt = true;
    const editingId = this.editingPromptId;
    try {
      const record = { name, description };
      if (editingId) await set(ref(db, `prompts/${editingId}`), record);
      else await push(ref(db, 'prompts'), record);
      this.promptFormOpen = false;
      this.editingPromptId = null;
      this.showNotice(editingId ? 'Prompt updated.' : 'Prompt created.', 'success');
    } catch {
      this.showNotice('Unable to save prompt. Check database permissions.', 'error');
    } finally {
      this.savingPrompt = false;
      this.cdr.detectChanges();
    }
  }

  async deletePrompt(prompt: SavedPrompt): Promise<void> {
    if (this.deletingPromptId || !window.confirm(`Delete the prompt "${prompt.name}"?`)) return;
    this.deletingPromptId = prompt.id;
    try {
      await remove(ref(db, `prompts/${prompt.id}`));
      this.showNotice('Prompt deleted.', 'success');
    } catch {
      this.showNotice('Unable to delete prompt. Check database permissions.', 'error');
    } finally {
      this.deletingPromptId = null;
      this.cdr.detectChanges();
    }
  }

  async copyPrompt(prompt: SavedPrompt): Promise<void> {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard is not available.');
      await navigator.clipboard.writeText(prompt.description);
      this.showNotice('Prompt description copied.', 'success');
    } catch {
      this.showNotice('Unable to copy the prompt. Check clipboard permissions and try again.', 'error');
    }
  }

  async addTopJob(): Promise<void> {
    const jobId = this.selectedTopJobId;
    if (!jobId || this.selectedTopJobs.length >= 6 || !this.jobs.some((job) => job.id === jobId) || this.savingTopJobs) return;
    const nextIds = [...this.selectedTopJobs.map((job) => job.id), jobId];
    await this.saveTopJobIds(nextIds, 'Job added to the Top 6.');
    if (this.topJobIds.includes(jobId)) this.selectedTopJobId = '';
  }

  async removeTopJob(jobId: string): Promise<void> {
    if (this.savingTopJobs) return;
    const nextIds = this.selectedTopJobs.map((job) => job.id).filter((id) => id !== jobId);
    await this.saveTopJobIds(nextIds, 'Job removed from the Top 6.');
  }

  private async saveTopJobIds(ids: string[], successMessage: string): Promise<void> {
    this.savingTopJobs = true;
    try {
      await set(ref(db, 'topJobs'), ids);
      this.topJobIds = ids;
      this.showNotice(successMessage, 'success');
    } catch {
      this.showNotice('Unable to update Top 6 Jobs. Check database permissions.', 'error');
    } finally {
      this.savingTopJobs = false;
      this.cdr.detectChanges();
    }
  }

  startCreateCareer(sector: 'Government' | 'Private'): void {
    this.careerDraft = { companyName: '', officialUrl: '', sector, governmentType: '', state: '' };
    this.editingCareerId = null;
    this.careerFormOpen = true;
    this.dismissNotice();
  }

  startEditCareer(link: CareerLink): void {
    this.careerDraft = {
      companyName: link.companyName, officialUrl: link.officialUrl, sector: link.sector || 'Government',
      governmentType: link.governmentType || '', state: link.state || ''
    };
    this.editingCareerId = link.id;
    this.careerFormOpen = true;
    this.dismissNotice();
  }

  closeCareerForm(): void {
    if (this.savingCareer) return;
    this.careerFormOpen = false;
    this.editingCareerId = null;
  }

  async saveCareer(): Promise<void> {
    if (this.savingCareer) return;
    const companyName = this.careerDraft.companyName.trim();
    const officialUrl = this.careerDraft.officialUrl.trim();
    if (!companyName || !/^https?:\/\/\S+$/i.test(officialUrl)) {
      this.showNotice('Enter a company name and a valid Official URL.', 'error');
      return;
    }
    this.savingCareer = true;
    const wasEditing = Boolean(this.editingCareerId);
    try {
      const record = {
        companyName, officialUrl, sector: this.careerDraft.sector,
        governmentType: this.careerDraft.governmentType.trim(), state: this.careerDraft.state.trim()
      };
      if (this.editingCareerId) await set(ref(db, `careerLinks/${this.editingCareerId}`), record);
      else await push(ref(db, 'careerLinks'), record);
      this.closeCareerFormAfterSave();
      this.showNotice(wasEditing ? 'Career link updated.' : 'Career link created.', 'success');
    } catch {
      this.showNotice('Unable to save career link. Check database permissions.', 'error');
    } finally {
      this.savingCareer = false;
      this.cdr.detectChanges();
    }
  }

  private closeCareerFormAfterSave(): void {
    this.careerFormOpen = false;
    this.careerDraft = { companyName: '', officialUrl: '', sector: 'Government', governmentType: '', state: '' };
    this.editingCareerId = null;
  }

  async deleteCareer(link: CareerLink): Promise<void> {
    if (!window.confirm(`Delete the career link for ${link.companyName}?`)) return;
    try {
      await remove(ref(db, `careerLinks/${link.id}`));
      this.showNotice('Career link deleted.', 'success');
    } catch {
      this.showNotice('Unable to delete career link. Check database permissions.', 'error');
    }
  }

  exportCareers(): void {
    const rows = this.careerLinks.map(({ companyName, officialUrl, sector, governmentType, state }) => ({
      'Company Name': companyName, 'Official URL': officialUrl, Sector: sector || 'Government',
      'Government Type': governmentType || '', State: state || ''
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows, { header: [...CAREER_COLUMNS] }), 'Career Links');
    XLSX.writeFile(workbook, `career-links-${new Date().toISOString().slice(0, 10)}.xls`, { bookType: 'xls' });
  }

  async importCareers(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.importingCareers) return;
    this.importingCareers = true;
    this.dismissNotice();
    let imported = 0;
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      let skipped = 0;
      let foundHeaders = false;
      let foundData = false;
      let observedHeaders = '';
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
        if (!observedHeaders) {
          observedHeaders = rows.slice(0, 10)
            .map((row) => row.map((value) => String(value ?? '').trim()).filter(Boolean).join(' | '))
            .filter(Boolean).slice(0, 2).join(' / ').slice(0, 180);
        }
        const headerIndex = rows.findIndex((row) => {
          const headers = row.map((value) => this.normalizeExcelHeader(value));
          const hasCompany = headers.some((header) =>
            ['companyname', 'company', 'organizationname', 'organisationname', 'organization', 'organisation', 'department', 'name', 'nameoforganization', 'nameoforganisation', 'institutionname', 'agencyname', 'authorityname', 'ministryname', 'boardname'].includes(header) ||
            /(company|organization|organisation|department|institution|agency|authority|ministry|board|commission|employer)/.test(header)
          );
          const hasUrl = headers.some((header) =>
            /(url|website|webpage|weblink|portal|site|hyperlink|link)/.test(header)
          );
          return hasCompany && hasUrl;
        });
        if (headerIndex < 0) continue;

        foundHeaders = true;
        const headers = rows[headerIndex].map((value) => this.normalizeExcelHeader(value));
        const column = (names: string[], pattern?: RegExp): number => {
          const exactIndex = headers.findIndex((header) => names.some((name) => header === this.normalizeExcelHeader(name)));
          return exactIndex >= 0 ? exactIndex : pattern ? headers.findIndex((header) => pattern.test(header)) : -1;
        };
        const companyColumn = column(
          ['Company Name', 'Company', 'Organization Name', 'Organisation Name', 'Organization', 'Organisation', 'Department', 'Name', 'Name of Organization', 'Name of Organisation', 'Institution Name', 'Agency Name', 'Authority Name', 'Ministry Name', 'Board Name'],
          /(company|organization|organisation|department|institution|agency|authority|ministry|board|commission|employer)/
        );
        const officialColumn = column(
          ['Official URL', 'Official Website', 'Website', 'Official Site', 'Official Website URL', 'Website URL', 'Official Website Link', 'Official Link'],
          /(official|website|webpage|weblink|url|link)/
        );
        const sectorColumn = column(['Sector', 'Category']);
        const governmentTypeColumn = column(['Government Type', 'Organization Type', 'Organisation Type', 'Type of Government']);
        const stateColumn = column(
          ['State', 'State Name', 'State/UT', 'State / UT', 'State/UT Name', 'State / UT Name', 'Union Territory', 'Location'],
          /(state|unionterritory|location)/
        );

        for (const row of rows.slice(headerIndex + 1)) {
          if (!row.some((value) => String(value ?? '').trim())) continue;
          foundData = true;
          const companyName = String(row[companyColumn] ?? '').trim();
          const officialUrl = this.normalizeImportedUrl(officialColumn >= 0 ? row[officialColumn] : '');
          if (!companyName || !officialUrl) {
            skipped += 1;
            continue;
          }
          const sector = String(row[sectorColumn] ?? '').trim().toLowerCase().includes('private') ? 'Private' : 'Government';
          const governmentType = String(row[governmentTypeColumn] ?? '').trim();
          const state = String(stateColumn >= 0 ? row[stateColumn] : '').trim();
          await push(ref(db, 'careerLinks'), { companyName, officialUrl, sector, governmentType, state });
          imported += 1;
        }
      }
      if (!foundHeaders) {
        this.showNotice(`No data imported. Could not identify company and website columns. Found: ${observedHeaders || 'no readable headers'}.`, 'error');
      } else if (!foundData) {
        this.showNotice('No career data rows found below the column headers.', 'error');
      } else if (!imported) {
        this.showNotice(`No career links imported. ${skipped} row(s) have a missing company name or invalid URL.`, 'error');
      } else if (skipped) {
        this.showNotice(`Imported ${imported} career links. Skipped ${skipped} row(s) with missing company names or invalid URLs.`, 'info');
      } else {
        this.showNotice(`Imported ${imported} career links.`, 'success');
      }
    } catch {
      this.showNotice(imported ? `Imported ${imported} career links before an error. Check database permissions and retry the remaining rows.` : 'Could not import career links. Check the spreadsheet and database permissions.', 'error');
    } finally {
      this.importingCareers = false;
      this.cdr.detectChanges();
    }
  }

  startCreate(): void {
    this.thumbnailLoading = false;
    this.draft = emptyDraft();
    this.titleError = false;
    this.jobIconError = false;
    this.editingId = null;
    this.formOpen = true;
    this.dismissNotice();
  }

  get jobLocationOptions(): readonly string[] {
    if (this.draft.jobType === 'Current Openings') return this.currentOpeningLocations;
    if (this.draft.jobType === 'Recent Walk-ins') return this.walkInLocations;
    return [];
  }

  onJobTypeChange(): void {
    if (this.draft.location && !this.jobLocationOptions.includes(this.draft.location)) this.draft.location = '';
  }

  startEdit(job: Job): void {
    this.thumbnailLoading = false;
    const editableJob = normalizeJobRecord(job.id, job);
    if (/^data:image\/(?:png|jpeg);base64,[a-z0-9+/]+={0,2}$/i.test(editableJob.jobThumbnailImage || '')) {
      editableJob.jobThumbnailImage = `<img src="${editableJob.jobThumbnailImage}">`;
    }
    this.draft = {
      ...emptyDraft(), ...editableJob,
      companyImage: job.companyImage || '',
      experience: job.experience || ''
    };
    this.titleError = false;
    this.jobIconError = false;
    this.editingId = job.id;
    this.formOpen = true;
    this.dismissNotice();
  }

  isExperienceSelected(value: string): boolean {
    return (this.draft.experience || '').split(/[,|]/).map((item) => item.trim()).includes(value);
  }

  toggleExperience(value: string, checked: boolean): void {
    const values = (this.draft.experience || '').split(/[,|]/).map((item) => item.trim()).filter((item) => item && item !== value);
    if (checked) values.push(value);
    this.draft.experience = values.join(', ');
  }

  closeForm(): void {
    if (this.saving) return;
    this.thumbnailLoading = false;
    this.formOpen = false;
    this.editingId = null;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.previewJob) this.closeImagePreview();
    else if (this.viewedPrompt) this.closePromptView();
    else if (this.pendingDeleteAllJobs) this.cancelDeleteAllJobs();
    else if (this.pendingDeleteJob) this.cancelDelete();
    else if (this.careerFormOpen) this.closeCareerForm();
    else if (this.promptFormOpen) this.closePromptForm();
    else this.closeForm();
  }

  async saveJob(): Promise<void> {
    if (this.saving || this.thumbnailLoading) return;
    if (!this.draft.title.trim()) {
      this.titleError = true;
      return;
    }
    this.titleError = false;
    if (!this.jobIcons.some((icon) => icon.id === this.draft.jobIcon)) {
      this.jobIconError = true;
      return;
    }
    this.jobIconError = false;
    if (this.draft.jobType === 'Recent Walk-ins' && !validWalkInRange(this.draft.walkInDate || '', this.draft.walkInEndDate || '')) {
      this.showNotice('Enter a walk-in start date and an end date on or after it.', 'error');
      return;
    }
    const youtubeUrl = this.draft.youtubeUrl?.trim() || '';
    if (youtubeUrl && !youtubeEmbedUrl(youtubeUrl)) {
      this.showNotice('Enter a valid YouTube video URL or leave it empty.', 'error');
      return;
    }
    const wasEditing = Boolean(this.editingId);
    this.dismissNotice();
    const record = {
      ...this.draft,
      title: this.draft.title.trim(),
      jobType: normalizeJobType(this.draft),
      youtubeUrl,
      createdBy: this.draft.createdBy?.trim() || DEFAULT_CREATED_BY,
      companyImage: (this.draft.companyImage || '').trim(),
      walkInDate: this.draft.jobType === 'Recent Walk-ins' ? this.draft.walkInDate || '' : '',
      walkInEndDate: this.draft.jobType === 'Recent Walk-ins' ? this.draft.walkInEndDate || '' : '',
      lastDateToApply: this.draft.jobType === 'Current Openings' ? this.draft.lastDateToApply || '' : '',
      totalPosts: Number.isInteger(Number(this.draft.totalPosts)) && Number(this.draft.totalPosts) > 0 ? Number(this.draft.totalPosts) : null
    };
    const { id, ...data } = record;
    const jobRef = this.editingId ? ref(db, `jobs/${this.editingId}`) : push(ref(db, 'jobs'));
    const jobId = this.editingId || jobRef.key;
    if (!jobId) {
      this.showNotice('Unable to save this job. Please try again.', 'error');
      return;
    }

    const originalJob = this.jobs.find((job) => job.id === jobId) || null;
    const savedAt = new Date().toISOString();
    const createdDate = wasEditing ? data.createdDate || savedAt : savedAt;
    const optimisticJob: Job = {
      ...data,
      id: jobId,
      createdDate,
      ...(wasEditing ? { updatedDate: savedAt } : {})
    };

    if (wasEditing) this.jobs = this.jobs.map((job) => job.id === jobId ? optimisticJob : job);
    else this.jobs = [optimisticJob, ...this.jobs];
    this.jobs.sort((first, second) => this.time(second.createdDate) - this.time(first.createdDate));
    this.formOpen = false;
    this.editingId = null;
    this.draft = emptyDraft();
    this.saving = true;
    this.showNotice('Saving job...', 'info', false);
    this.cdr.detectChanges();

    try {
      if (wasEditing) await set(jobRef, { ...data, updatedDate: savedAt });
      else await set(jobRef, { ...data, createdDate: createdDate });
      this.showNotice(wasEditing ? 'Job updated.' : 'Job published.', 'success');
    } catch {
      if (originalJob) this.jobs = this.jobs.map((job) => job.id === jobId ? originalJob : job);
      else this.jobs = this.jobs.filter((job) => job.id !== jobId);
      this.showNotice('Unable to save. Check the Firebase database rules for this account.', 'error');
    } finally {
      this.saving = false;
      this.cdr.detectChanges();
    }
  }

  requestDelete(job: Job): void {
    this.pendingDeleteJob = job;
  }

  requestDeleteAllJobs(event?: Event): void {
    if (this.isLoading || this.deletingAllJobs || this.saving || this.importing || !this.jobs.length) return;
    this.dismissNotice();
    this.deleteAllTrigger = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.pendingDeleteAllJobs = true;
  }

  cancelDeleteAllJobs(): void {
    if (this.deletingAllJobs) return;
    this.pendingDeleteAllJobs = false;
    this.deleteAllTrigger?.focus();
    this.deleteAllTrigger = null;
  }

  async confirmDeleteAllJobs(): Promise<void> {
    if (!this.pendingDeleteAllJobs || this.deletingAllJobs) return;
    this.deletingAllJobs = true;
    this.showNotice('Deleting all jobs...', 'info', false);
    try {
      await update(ref(db), { jobs: null, topJobs: null });
      this.pendingDeleteAllJobs = false;
      this.deleteAllTrigger = null;
      this.showNotice('All jobs deleted.', 'success');
    } catch {
      this.showNotice('Unable to delete all jobs. Check database permissions.', 'error');
    } finally {
      this.deletingAllJobs = false;
      this.cdr.detectChanges();
    }
  }

  cancelDelete(): void {
    if (this.deleting) return;
    this.pendingDeleteJob = null;
  }

  async confirmDelete(): Promise<void> {
    const job = this.pendingDeleteJob;
    if (!job || this.deleting) return;
    const previousJobs = this.jobs;
    const previousPage = this.page;
    this.deleting = true;
    this.pendingDeleteJob = null;
    this.jobs = this.jobs.filter((item) => item.id !== job.id);
    this.page = Math.min(this.page, this.pageCount);
    this.showNotice('Deleting job...', 'info', false);
    try {
      await remove(ref(db, `jobs/${job.id}`));
      this.showNotice('Job deleted.', 'success');
    } catch {
      this.jobs = previousJobs;
      this.page = Math.min(previousPage, this.pageCount);
      this.showNotice('Unable to delete this job. Check database permissions.', 'error');
    } finally {
      this.deleting = false;
      this.cdr.detectChanges();
    }
  }

  exportJobs(): void {
    let maxThumbnailChunks = 1;
    const rows = this.jobs.map((job) => {
      const jobType = normalizeJobType(job);
      const chunks = thumbnailChunks(job.jobThumbnailImage || '');
      maxThumbnailChunks = Math.max(maxThumbnailChunks, chunks.length);
      return {
        'Job title': job.title || '', Company: job.company || '',
        'Job type': jobType, 'Job location': job.location || '', 'Job status': job.status || 'Active', 'Last date to apply': jobType === 'Current Openings' ? job.lastDateToApply || '' : '',
        'Total posts': job.totalPosts || '',
        'Walk-in date': jobType === 'Recent Walk-ins' ? job.walkInDate || '' : '',
        'Walk-in end date': jobType === 'Recent Walk-ins' ? job.walkInEndDate || '' : '',
        'Experience type': job.experience || '',
        'Company image URL': job.companyImage || '', ...Object.fromEntries(chunks.map((chunk, index) => [thumbnailColumn(index), chunk])), 'Official URL': job.companyOfficialUrl || '',
        'Apply URL': job.otherLink || '', 'PDF URL': job.applyPdfLink || '', 'YouTube URL': job.youtubeUrl || '', 'Created by': job.createdBy || '',
        'Job icon': job.jobIcon || '', Description: job.description || '',
        'Job information rows': job.fullInformationTableFormat || '', 'Full notification': job.fullJobInformation || ''
      };
    });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows, { header: [
      'Job title', 'Company', 'Job type', 'Job location', 'Job status', 'Last date to apply',
      'Walk-in date', 'Walk-in end date', 'Experience type', 'Company image URL', ...Array.from({ length: maxThumbnailChunks }, (_, index) => thumbnailColumn(index)), 'Official URL', 'Apply URL',
      'PDF URL', 'YouTube URL', 'Created by', 'Total posts', 'Job icon', 'Description', 'Job information rows',
      'Full notification'
    ] }), 'Jobs');
    XLSX.writeFile(workbook, `freejob-jobs-${new Date().toISOString().slice(0, 10)}.xlsx`, { bookType: 'xlsx' });
  }

  async importJobs(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.importing = true;
    this.dismissNotice();
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      let imported = 0;
      for (const row of rows) {
        const title = this.excelValue(row, ['Job title', 'Title']).trim();
        const company = this.excelValue(row, ['Company', 'Company name']).trim();
        if (!title || !company) continue;
        const status = this.excelValue(row, ['Job status', 'Status']).trim().toLowerCase();
        if (status && status !== 'active' && status !== 'inactive') {
          this.showNotice(`Invalid job status for ${title}. Use Active or Inactive. ${imported} job(s) imported.`, 'error');
          return;
        }
        const importedType = this.excelValue(row, ['Job type']).trim();
        const importedSector = this.excelValue(row, ['Sector']).trim();
        const hiringType = this.excelValue(row, ['Private hiring type', 'PrivateJobType']);
        const jobType = normalizeJobType({
          jobType: importedType,
          sector: importedSector,
          privateJobType: hiringType,
          walkInDrive: importedType.toLocaleLowerCase().includes('walk-in')
        });
        const totalPosts = Number(this.excelValue(row, ['Total posts', 'Total vacancies', 'Vacancies']));
        const walkInDate = jobType === 'Recent Walk-ins' ? this.excelValue(row, ['Walk-in date']).trim() : '';
        const walkInEndDate = jobType === 'Recent Walk-ins' ? this.excelValue(row, ['Walk-in end date']).trim() : '';
        if (!validWalkInRange(walkInDate, walkInEndDate)) {
          this.showNotice(`Invalid walk-in dates for ${title}. Use YYYY-MM-DD and an end date on or after the start. ${imported} job(s) imported.`, 'error');
          return;
        }
        const youtubeUrl = this.excelValue(row, ['YouTube URL', 'youtubeUrl']).trim();
        if (youtubeUrl && !youtubeEmbedUrl(youtubeUrl)) {
          throw new Error(`Invalid YouTube video URL for job: ${title}`);
        }
        const thumbnailParts = Object.entries(row)
          .map(([key, value]) => ({ key: this.normalizeExcelHeader(key), value: String(value ?? '') }))
          .filter(({ key }) => /^jobthumbnailimage[0-9]+$/.test(key))
          .sort((a, b) => Number(a.key.slice(17)) - Number(b.key.slice(17)));
        const jobThumbnailImage = this.excelValue(row, ['Job thumbnail image', 'jobThumbnailImage']) + thumbnailParts.map(({ value }) => value).join('');
        await push(ref(db, 'jobs'), {
          youtubeUrl,
          title, company, companyImage: this.excelValue(row, ['Company image URL', 'CompanyImageHtml', 'CompanyImage']),
          jobThumbnailImage,
          jobIcon: this.excelValue(row, ['Job icon', 'JobIcon']), jobType, location: this.excelValue(row, ['Job location', 'Location']).trim(), status: status === 'inactive' ? 'Inactive' : 'Active',
          totalPosts: Number.isInteger(totalPosts) && totalPosts > 0 ? totalPosts : null,
          experience: this.excelValue(row, ['Experience type', 'Experience']), description: this.excelValue(row, ['Description', 'JobDescription']),
          companyOfficialUrl: this.excelValue(row, ['Official URL', 'Company Official URL', 'CompanyOfficialURL']),
          otherLink: this.excelValue(row, ['Apply URL', 'Official application URL', 'ApplyOfficialLink']), applyPdfLink: this.excelValue(row, ['PDF URL', 'ApplyPdfLink']),
          fullInformationTableFormat: this.excelValue(row, ['Job information rows', 'FullInformationImagesHtml', 'FullInformationTableFormat']),
          fullJobInformation: this.excelValue(row, ['Full notification', 'FullJobInformationHtml', 'FullJobInformation']),
          walkInDate, walkInEndDate,
          lastDateToApply: jobType === 'Current Openings' ? this.excelValue(row, ['Last date to apply']) : '',
          createdBy: this.excelValue(row, ['CreatedBy']),
          createdDate: new Date().toISOString()
        });
        imported += 1;
      }
      this.showNotice(`Imported ${imported} jobs.`, 'success');
    } catch {
      this.showNotice('Could not import this spreadsheet. Check its format and try again.', 'error');
    } finally {
      this.importing = false;
      this.cdr.detectChanges();
    }
  }

  dismissNotice(): void {
    this.notice = '';
    if (this.noticeTimer) {
      clearTimeout(this.noticeTimer);
      this.noticeTimer = null;
    }
  }

  private showNotice(message: string, type: 'success' | 'error' | 'info', autoDismiss = true): void {
    this.notice = message;
    this.noticeType = type;
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = autoDismiss
      ? setTimeout(() => {
          this.notice = '';
          this.noticeTimer = null;
          this.cdr.detectChanges();
        }, 4000)
      : null;
    this.cdr.detectChanges();
  }

  private excelValue(row: Record<string, unknown>, names: string[]): string {
    const entries = Object.entries(row).map(([key, value]) => [this.normalizeExcelHeader(key), String(value ?? '')]);
    for (const name of names) {
      const key = this.normalizeExcelHeader(name);
      const match = entries.find(([entry]) => entry === key);
      if (match) return match[1];
    }
    return '';
  }

  private normalizeExcelHeader(value: unknown): string {
    return String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  private normalizeImportedUrl(value: unknown): string {
    const url = String(value ?? '').trim();
    if (!url) return '';
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url) && !/^https?:\/\//i.test(url)) return '';
    const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    return /^https?:\/\/\S+$/i.test(normalized) ? normalized : '';
  }

  private time(value?: string): number {
    const date = new Date(value || '').getTime();
    return Number.isNaN(date) ? 0 : date;
  }
}