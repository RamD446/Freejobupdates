import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { get, onValue, ref } from 'firebase/database';
import { combineLatest, Subscription } from 'rxjs';
import { db } from '../../../config/firebase.config';
import { AboutFreeJobCardComponent } from '../shared/about-free-job-card/about-free-job-card.component';
import { PageLoaderComponent } from '../shared/page-loader/page-loader.component';
import { JobSidebarComponent } from '../shared/job-sidebar/job-sidebar.component';
import {
  getCategoryRouteCommands, getJobLink, getJobTypeForLegacyCategory,
  JOB_FILTER_CATEGORIES, Job, JobFilterCategory, normalizeJobRecord
} from '../../models/job.model';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, AboutFreeJobCardComponent, PageLoaderComponent, JobSidebarComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css', '../shared/post-count.css']
})
export class HomeComponent implements OnInit, OnDestroy {
  jobs: Job[] = [];
  topJobIds: string[] = [];
  topJobs: Job[] = [];
  loading = true;
  isCategoryPage = false;
  error = '';
  query = '';
  appliedQuery = '';
  filter = 'All jobs';
  page = 1;
  readonly pageSize = 30;
  readonly jobLink = getJobLink;
  private stopJobs: (() => void) | null = null;
  private stopTopJobs: (() => void) | null = null;
  private routeSubscription: Subscription | null = null;
  private activeCategory: JobFilterCategory | undefined;

  constructor(private route: ActivatedRoute, private router: Router, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.routeSubscription = combineLatest([this.route.paramMap, this.route.queryParamMap, this.route.data]).subscribe(([routeParams, params, data]) => {
      const routeCategory = typeof data['category'] === 'string' ? data['category'] : null;
      this.isCategoryPage = routeParams.has('category') || routeCategory !== null;
      this.query = params.get('q') || '';
      this.appliedQuery = this.query.trim();
      const category = routeParams.get('category') || routeCategory || params.get('category');
      this.activeCategory = JOB_FILTER_CATEGORIES.find((item) => item.slug === category);
      if (!this.activeCategory && category) {
        const legacyType = getJobTypeForLegacyCategory(category);
        this.activeCategory = JOB_FILTER_CATEGORIES.find((item) => item.jobType === legacyType && !item.experience);
      }
      this.filter = this.activeCategory?.label || this.filterFromQuery(category);
      this.page = 1;
      this.cdr.markForCheck();
    });

    const jobsRef = ref(db, 'jobs');
    const updateJobs = (data: Record<string, Record<string, unknown>> | null): void => {
      this.jobs = data ? Object.entries(data).map(([id, job]) => normalizeJobRecord(id, job))
        .filter((job) => job.status === 'Active') : [];
      this.jobs.sort((first, second) => this.createdTime(second) - this.createdTime(first));
      this.page = Math.min(this.page, this.pageCount);
      this.updateTopJobs();
      this.loading = false;
      this.error = '';
      this.cdr.detectChanges();
    };
    const showLoadError = (): void => {
      if (!this.jobs.length) this.error = 'Jobs are unavailable right now. Please try again shortly.';
      this.loading = false;
      this.cdr.detectChanges();
    };

    void get(jobsRef).then((snapshot) => updateJobs(snapshot.val()), showLoadError);
    this.stopJobs = onValue(jobsRef, (snapshot) => updateJobs(snapshot.val()), showLoadError);
    this.stopTopJobs = onValue(ref(db, 'topJobs'), (snapshot) => {
      const value = snapshot.val();
      this.topJobIds = Array.isArray(value)
        ? value.filter((id: unknown): id is string => typeof id === 'string').slice(0, 6)
        : [];
      this.updateTopJobs();
      this.cdr.detectChanges();
    }, () => {
      this.topJobIds = [];
      this.topJobs = [];
      this.cdr.detectChanges();
    });
  }

  ngOnDestroy(): void {
    this.stopJobs?.();
    this.stopTopJobs?.();
    this.routeSubscription?.unsubscribe();
  }

  get filteredJobs(): Job[] {
    const search = this.appliedQuery.toLowerCase();
    return this.jobs.filter((job) => {
      const categoryMatches = this.matchesFilter(job);
      const searchText = `${job.title || ''} ${job.company || ''} ${this.plainText(job.description || '')}`.toLowerCase();
      return categoryMatches && (!search || searchText.includes(search));
    });
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.filteredJobs.length / this.pageSize));
  }

  get visibleJobs(): Job[] {
    const start = (this.page - 1) * this.pageSize;
    return this.filteredJobs.slice(start, start + this.pageSize);
  }

  private updateTopJobs(): void {
    const jobsById = new Map(this.jobs.map((job) => [job.id, job]));
    this.topJobs = this.topJobIds.map((id) => jobsById.get(id)).filter((job): job is Job => Boolean(job));
  }

  topJobTitleParts(job: Job): { prefix: string; lastWord: string } {
    const title = (job.title || '').trim() || 'Untitled opportunity';
    const lastWordStart = title.search(/\S+$/);
    return { prefix: title.slice(0, lastWordStart), lastWord: title.slice(lastWordStart) };
  }

  get listingHeading(): string {
    if (this.appliedQuery) return 'Search results';
    if (this.activeCategory) return this.activeCategory.label;
    return this.filter;
  }

  applySearch(): void {
    this.appliedQuery = this.query.trim();
    this.page = 1;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: this.appliedQuery || null },
      queryParamsHandling: 'merge'
    });
  }

  selectFilter(filter: string): void {
    this.filter = filter;
    this.page = 1;
    const commands = filter === 'All jobs' ? ['/'] : getCategoryRouteCommands(filter);
    void this.router.navigate(commands, {
      queryParams: { q: this.appliedQuery || null }
    });
  }

  setPage(page: number): void {
    this.page = Math.min(Math.max(1, page), this.pageCount);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  postedDate(value?: string): string {
    if (!value) return 'Recently posted';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Recently posted' : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  private filterFromQuery(value: string | null): string {
    const legacyType = value ? getJobTypeForLegacyCategory(value) : null;
    if (legacyType) return legacyType;
    if (value === 'freshers') return 'Freshers';
    if (value === 'experienced') return 'Experienced';
    return 'All jobs';
  }

  private matchesFilter(job: Job): boolean {
    if (this.activeCategory) {
      const category = this.activeCategory;
      if (category.jobType && job.jobType !== category.jobType) return false;
      return !category.experience || category.experience.split(',').every((experience) =>
        (job.experience || '').toLowerCase().includes(experience.trim().toLowerCase())
      );
    }
    if (this.filter === 'All jobs') return true;
    if (this.filter === 'Freshers' || this.filter === 'Experienced') {
      const experience = this.filter === 'Freshers' ? 'fresher' : 'experienced';
      return (job.experience || '').toLowerCase().includes(experience);
    }
    return job.jobType === this.filter;
  }

  private createdTime(job: Job): number {
    const value = new Date(job.createdDate || '').getTime();
    return Number.isNaN(value) ? 0 : value;
  }

  private plainText(value: string): string {
    return value.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
  }

}