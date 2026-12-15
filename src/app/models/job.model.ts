export const JOB_TYPES = [
  'Current Openings',
  'Upcoming Jobs',
  'Career',
  'Syllabus',
  'Results',
  'Recent Walk-ins'
] as const;

export type JobType = typeof JOB_TYPES[number];
export type JobStatus = 'Active' | 'Inactive';

export interface Job {
  id: string;
  title: string;
  company: string;
  companyImage?: string;
  jobThumbnailImage?: string;
  jobIcon?: string;
  jobType?: JobType;
  location?: string;
  status?: JobStatus;
  experience?: string;
  totalPosts?: number | null;
  fullInformationTableFormat?: string;
  fullJobInformation?: string;
  walkInDate?: string;
  walkInEndDate?: string;
  lastDateToApply?: string;
  description: string | null;
  companyOfficialUrl?: string;
  otherLink?: string;
  applyPdfLink?: string;
  youtubeUrl?: string;
  createdBy?: string;
  createdDate: string;
  updatedDate?: string;
}

export function jobCreatedTime(job: Job): number {
  const value = new Date(job.createdDate || '').getTime();
  return Number.isNaN(value) ? 0 : value;
}

export function getJobSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'job';
}

export function getJobLink(job: Job): string[] {
  return ['/article', getJobSlug(job.title || '')];
}

export const DEFAULT_JOB_CATEGORIES = JOB_TYPES;

export const CATEGORY_ROUTE_PREFIX = 'jobcategories';

export const CATEGORY_ROUTE_SLUGS: Record<string, string> = {
  'All': 'all',
  'Current Openings': 'current-openings',
  'Upcoming Jobs': 'upcoming-jobs',
  'Career': 'career',
  'Syllabus': 'syllabus',
  'Results': 'results',
  'Recent Walk-ins': 'recent-walk-ins',
  'Freshers': 'freshers',
  'Experienced': 'experienced',
  'B.Tech': 'b-tech',
  'Degree': 'degree',
  'Any Graduate': 'any-graduate',
  'Vishakhapatnam': 'vishakhapatnam',
  'Hyderabad': 'hyderabad',
  'Bengaluru': 'bengaluru'
};

export function getCategoryRouteSlug(category: string): string {
  return CATEGORY_ROUTE_SLUGS[category] || category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getCategoryRouteCommands(category: string): string[] {
  if (category === 'Current Openings') return ['/latest-notifications'];
  return ['/', CATEGORY_ROUTE_PREFIX, getCategoryRouteSlug(category)];
}

export function normalizeJobType(value: object): JobType {
  const record = value as Record<string, unknown>;
  const rawType = typeof record['jobType'] === 'string' ? record['jobType'].trim() : '';
  if ((JOB_TYPES as readonly string[]).includes(rawType)) return rawType as JobType;

  const normalizedType = rawType.toLocaleLowerCase();
  const privateJobType = typeof record['privateJobType'] === 'string'
    ? record['privateJobType'].trim().toLocaleLowerCase()
    : '';
  if (
    normalizedType.includes('walk-in') ||
    normalizedType === 'walk-ins' ||
    privateJobType === 'walk-in' ||
    record['walkInDrive'] === true
  ) return 'Recent Walk-ins';

  if (['government jobs', 'current jobs', 'current opening', 'current openings'].includes(normalizedType)) {
    return 'Current Openings';
  }
  if (normalizedType === 'upcoming' || normalizedType === 'upcoming jobs') return 'Upcoming Jobs';
  if (normalizedType === 'syllabus') return 'Syllabus';
  if (normalizedType === 'results') return 'Results';
  if (normalizedType === 'career') return 'Career';
  if (record['sector'] === 'Private') return 'Career';
  return rawType ? 'Career' : 'Current Openings';
}

export function normalizeJobRecord(id: string, value: object): Job {
  const record = value as Record<string, unknown>;
  const normalized: Record<string, unknown> = { ...record };
  delete normalized['sector'];
  delete normalized['privateJobType'];
  delete normalized['walkInDrive'];
  delete normalized['teluguJobFullInformation'];
  return { ...normalized, id, jobType: normalizeJobType(record), status: record['status'] === 'Inactive' ? 'Inactive' : 'Active' } as Job;
}

export interface JobFilterCategory {
  label: string;
  slug: string;
  jobType?: JobType;
  experience?: string;
}

export const JOB_TYPE_FILTERS: JobFilterCategory[] = JOB_TYPES.map((jobType) => ({
  label: jobType,
  slug: getCategoryRouteSlug(jobType),
  jobType
}));

export const EXPERIENCE_JOB_FILTERS: JobFilterCategory[] = [
  { label: 'Fresher', slug: 'private-freshers', experience: 'Fresher' },
  { label: 'Experienced', slug: 'private-experienced', experience: 'Experienced' },
  { label: 'Fresher & Experienced', slug: 'private-freshers-experienced', experience: 'Fresher, Experienced' }
];

export const JOB_FILTER_CATEGORIES: JobFilterCategory[] = [
  ...JOB_TYPE_FILTERS,
  ...EXPERIENCE_JOB_FILTERS
];

export function getJobTypeForLegacyCategory(value: string): JobType | null {
  const normalized = value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const aliases: Record<string, JobType> = {
    government: 'Current Openings',
    'government-jobs': 'Current Openings',
    'current-jobs': 'Current Openings',
    'current-openings': 'Current Openings',
    'upcoming-jobs': 'Upcoming Jobs',
    career: 'Career',
    'career-tips': 'Career',
    syllabus: 'Syllabus',
    results: 'Results',
    'walk-ins': 'Recent Walk-ins',
    'recent-walk-ins': 'Recent Walk-ins',
    'private-walk-ins': 'Recent Walk-ins',
    'it-walk-ins': 'Recent Walk-ins',
    'bpo-non-it-walk-ins': 'Recent Walk-ins',
    'banking-walk-ins': 'Recent Walk-ins',
    'pharma-walk-ins': 'Recent Walk-ins',
    'it-jobs': 'Career',
    'bpo-non-it-jobs': 'Career',
    'banking-jobs': 'Career',
    'pharma-jobs': 'Career',
    'private-jobs': 'Career'
  };
  return aliases[normalized] || null;
}
