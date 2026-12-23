import { ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../../../config/firebase.config';
import {
  CATEGORY_ROUTE_PREFIX, EXPERIENCE_JOB_FILTERS, getCategoryRouteCommands, JOB_TYPE_FILTERS
} from '../../models/job.model';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css'
})
export class HeaderComponent implements OnInit, OnDestroy {
  categoriesOpen = false;
  authLoading = true;
  isSignedIn = false;
  userEmail = '';
  profileOpen = false;
  query = '';
  private stopAuth: (() => void) | null = null;
  private routerSubscription: Subscription | null = null;
  readonly categoryRoutePrefix = CATEGORY_ROUTE_PREFIX;

  jobTypesOpen = false;
  experienceOpen = false;
  readonly categoryRouteCommands = getCategoryRouteCommands;
  readonly jobTypeFilters = JOB_TYPE_FILTERS;
  readonly experienceJobFilters = EXPERIENCE_JOB_FILTERS;

  constructor(
    private cdr: ChangeDetectorRef,
    private hostElement: ElementRef<HTMLElement>,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.syncQueryFromUrl();
    this.routerSubscription = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.syncQueryFromUrl();
    });
    this.stopAuth = onAuthStateChanged(auth, (user) => {
      this.isSignedIn = Boolean(user);
      this.userEmail = user?.email || '';
      if (!user) this.profileOpen = false;
      this.authLoading = false;
      this.cdr.detectChanges();
    });
  }

  ngOnDestroy(): void {
    this.stopAuth?.();
    this.routerSubscription?.unsubscribe();
  }

  get isHomePage(): boolean {
    return (this.router.parseUrl(this.router.url).root.children['primary']?.segments.length ?? 0) === 0;
  }

  private syncQueryFromUrl(): void {
    this.cdr.markForCheck();
    const queryStart = this.router.url.indexOf('?');
    if (queryStart < 0) {
      this.query = '';
      return;
    }
    this.query = new URLSearchParams(this.router.url.slice(queryStart + 1)).get('q') || '';
  }

  applySearch(): void {
    const currentUrl = this.router.url.split('?')[0];
    const search = this.query.trim();
    void this.router.navigateByUrl(search ? `${currentUrl}?q=${encodeURIComponent(search)}` : currentUrl);
  }

  toggleCategories(): void {
    this.categoriesOpen = !this.categoriesOpen;
    this.profileOpen = false;
  }

  toggleProfile(): void {
    if (!this.isSignedIn) return;
    this.profileOpen = !this.profileOpen;
    this.categoriesOpen = false;
  }

  async signOutFromHeader(): Promise<void> {
    this.closeMenus();
    await signOut(auth);
  }

  closeMenus(): void {
    this.categoriesOpen = false;
    this.profileOpen = false;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeMenus();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.profileOpen && !this.hostElement.nativeElement.contains(event.target as Node)) {
      this.profileOpen = false;
    }
  }
}