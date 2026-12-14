import { Routes } from '@angular/router';
import { CATEGORY_ROUTE_PREFIX } from './models/job.model';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./components/home/home.component').then((module) => module.HomeComponent) },
  { path: 'latest-notifications', loadComponent: () => import('./components/home/home.component').then((module) => module.HomeComponent), data: { category: 'current-openings' } },
  { path: 'last-notification', redirectTo: 'latest-notifications', pathMatch: 'full' },
  { path: `${CATEGORY_ROUTE_PREFIX}/:category`, loadComponent: () => import('./components/home/home.component').then((module) => module.HomeComponent) },
  { path: 'official-career-links', loadComponent: () => import('./components/career-links/career-links.component').then((module) => module.CareerLinksComponent) },
  { path: 'article/:title', loadComponent: () => import('./components/job-full-information/job-full-information').then((module) => module.JobFullInformation) },
  { path: 'job/:id/:title', loadComponent: () => import('./components/job-full-information/job-full-information').then((module) => module.JobFullInformation) },
  { path: 'job-details/:id/:title', loadComponent: () => import('./components/job-full-information/job-full-information').then((module) => module.JobFullInformation) },
  { path: 'login', loadComponent: () => import('./components/login/login.component').then((module) => module.LoginComponent) },
  { path: '**', redirectTo: '' }
];