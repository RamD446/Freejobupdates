import { ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, PRIMARY_OUTLET, Router, RouterModule } from '@angular/router';
import { filter, Subscription } from 'rxjs';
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
  showSearch = false;
  private stopAuth: (() => void) | null = null;
  private navigationSubscription: Subscription | null = null;
  readonly categoryRoutePrefix = CATEGORY_ROUTE_PREFIX;

  jobTypesOpen = false;
  experienceOpen = false;
  readonly categoryRouteCommands = getCategoryRouteCommands;
  readonly jobTypeFilters = JOB_TYPE_FILTERS;
  readonly experienceJobFilters = EXPERIENCE_JOB_FILTERS;

  constructor(private cdr: ChangeDetectorRef, private hostElement: ElementRef<HTMLElement>, private router: Router) {}

  ngOnInit(): void {
    this.syncSearchFromUrl();
    this.navigationSubscription = this.router.events.pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.syncSearchFromUrl());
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
    this.navigationSubscription?.unsubscribe();
  }

  private syncSearchFromUrl(): void {
    const tree = this.router.parseUrl(this.router.url);
    this.showSearch = (tree.root.children[PRIMARY_OUTLET]?.segments.length || 0) === 0;
    this.query = this.showSearch ? tree.queryParamMap.get('q') || '' : '';
    this.cdr.markForCheck();
  }

  applySearch(): void {
    const query = this.query.trim();
    const tree = this.router.parseUrl(this.router.url);
    tree.queryParams = { ...tree.queryParams };
    if (query) tree.queryParams['q'] = query;
    else delete tree.queryParams['q'];
    void this.router.navigateByUrl(tree);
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