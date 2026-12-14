import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { onValue, ref, runTransaction } from 'firebase/database';
import { db } from '../../../config/firebase.config';
import { Job, normalizeJobRecord } from '../../models/job.model';
import { combineLatest, Subscription } from 'rxjs';
import { shareJobMessage } from '../../utils/job-share';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { youtubeEmbedUrl } from '../../utils/youtube';
import { PageLoaderComponent } from '../shared/page-loader/page-loader.component';
import { jobInformationRows, jobPlainText } from '../../utils/job-information';

@Component({
  selector: 'app-job-full-information',
  standalone: true,
  imports: [CommonModule, RouterModule, PageLoaderComponent],
  templateUrl: './job-full-information.html',
  styleUrls: ['./job-full-information.css']
})
export class JobFullInformation implements OnInit, OnDestroy {
  job: Job | null = null;
  loading = true;
  shareMessage = '';
  private routeSubscription: Subscription | null = null;
  private stopJob: (() => void) | null = null;
  private loadedJobId: string | null = null;

  constructor(private route: ActivatedRoute, private cdr: ChangeDetectorRef, private sanitizer: DomSanitizer) {}

  private cachedYoutubeUrl = '';
  private cachedVideoUrl: SafeResourceUrl | null = null;

  get videoUrl(): SafeResourceUrl | null {
    const value = this.job?.youtubeUrl || '';
    if (value !== this.cachedYoutubeUrl) {
      this.cachedYoutubeUrl = value;
      const embedUrl = youtubeEmbedUrl(value);
      this.cachedVideoUrl = embedUrl ? this.sanitizer.bypassSecurityTrustResourceUrl(embedUrl) : null;
    }
    return this.cachedVideoUrl;
  }

  ngOnInit(): void {
    this.routeSubscription = combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(([params, queryParams]) => {
      const jobId = params.get('id') || queryParams.get('id');
      if (jobId) {
        if (jobId !== this.loadedJobId) {
          this.loadedJobId = jobId;
          this.loadJob(jobId);
        }
      } else {
        this.loadedJobId = null;
        this.stopJob?.();
        this.stopJob = null;
        this.job = null;
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  ngOnDestroy(): void {
    this.routeSubscription?.unsubscribe();
    this.stopJob?.();
  }

  private loadJob(jobId: string): void {
    this.beginLoading();
    this.stopJob = onValue(ref(db, `jobs/${jobId}`), (snapshot) => {
      this.job = snapshot.exists() ? normalizeJobRecord(jobId, snapshot.val() as object) : null;
      this.loading = false;
      this.cdr.detectChanges();
    }, () => {
      this.job = null;
      this.loading = false;
      this.cdr.detectChanges();
    });

    void runTransaction(ref(db, 'stats/jobClicks'), (count) => (count || 0) + 1);
  }

  private beginLoading(): void {
    this.loading = true;
    this.job = null;
    window.scrollTo({ top: 0, behavior: 'auto' });
    this.cdr.detectChanges();
    this.stopJob?.();
  }

  get detailRows(): Array<[string, string]> {
    return jobInformationRows(this.job?.fullInformationTableFormat || '');
  }

  get descriptionText(): string {
    return this.plainText(this.job?.description || '');
  }

  get hasFullJobInformation(): boolean {
    return this.hasRichTextContent(this.job?.fullJobInformation);
  }

  get displayedFullJobInformation(): string {
    return this.job?.fullJobInformation || '';
  }

  plainText(value: string): string {
    return jobPlainText(value);
  }

  displayDate(value?: string): string {
    if (!value) return 'Recently posted';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  async shareJob(): Promise<void> {
    if (!this.job) return;
    this.shareMessage = '';
    const url = window.location.href;
    this.shareMessage = await shareJobMessage(this.job, url);
    this.cdr.markForCheck();
  }

  private hasRichTextContent(value?: string | null): boolean {
    const content = value || '';
    const text = content.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;|&#xA0;/gi, ' ').trim();
    return Boolean(text || /<img\b/i.test(content));
  }
}