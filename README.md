# Freejobupdates

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.0.1.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

The website branding is "Free Job Updates". Homepage SEO metadata, social
sharing metadata, canonical URL, and website structured data use
`https://freejobupdates.com/`; the structured search URL uses the homepage
`q` query parameter.

Job type filters use `/jobcategories/<category>` URLs, except Current Openings,
which uses `/latest-notifications`. The legacy `/last-notification` and
`/jobcategories/current-openings` URLs remain supported. The six job types are Current Openings, Upcoming Jobs,
Career, Syllabus, Results, and Recent Walk-ins.
Searches use the `q` query parameter and can be combined with a category. The
main job card labels the current category or search results and shows job
linked titles with posted dates in a table. It shows pagination
in its footer when more than one page is available. The
Top 6 jobs appear only on the unfiltered home page. Older government, private,
and walk-in category links remain supported and map to the new job types.
Each Top 6 card shows the job title and post count when provided.
Top 6 cards display three per row on larger screens and two per row in
equal-height rows on mobile.
All displayed post counts use a red animated fire icon; animation is disabled
when the visitor prefers reduced motion.
The sidebar lists up to 10 active jobs with an application deadline or walk-in
end date (or single walk-in date) in the next seven calendar days, including
today, ordered by nearest deadline in the visitor's local time zone.
Job details use `/article/<job-title>?id=<job-id>` URLs and fetch the selected
job by ID. The same three job sidebar cards appear on the right, or below the
details on mobile. The job title is followed by the created date, publisher,
and share and WhatsApp follow controls. Existing ID-based job URLs remain supported.
Text and highlight colors selected in the full-notification editor appear on job details.

The header menu and footer Quick links show All latest notifications, an
expandable Job types group with the six options, and an expandable Fresher &
experienced jobs group.
The experience group offers Fresher, Experienced, and Fresher & Experienced;
the last option requires both experience types, and these filters cover all job
types. Official Career Links and footer Publisher sign in remain available.
The drawer scrolls to keep all links accessible on mobile.
The header stays at the top of the viewport when scrolling in either direction.
Internal footer links also scroll to the top, including links to the current page.
The fixed mobile navigation groups WhatsApp and YouTube links under Follow update.

The publisher dashboard shows 50 published jobs per page, with Previous/Next
controls, a View link to each job's details, and Copy job and Share actions.
The QR Code Generator tab accepts a complete HTTP or HTTPS URL and generates
only a QR code, with a preview and SVG download. Scanning with a phone camera
or Google Lens offers the entered URL to open. Changing the URL clears the
previous preview; invalid or overly long URLs show an error.
Delete all jobs requires confirmation and permanently removes every job, including
filtered-out jobs, and clears the Top 6 selection.
The Prompts tab lets publishers create, view, edit, delete, and copy plain-text prompt
descriptions. Prompts are stored in the `prompts` database collection; like
other data under the current database rules, they are publicly readable.
After creating a job, Edit job supports an optional rich thumbnail at the end of
the form: upload or paste images only. Existing formatted thumbnail text is
preserved until the thumbnail is changed. Images are compressed before saving,
with higher resolution retained for thumbnails. Larger images may be resized or
converted to WebP; re-upload older images to improve
their quality. The content appears on the first Image preview slide. Job details appear
on the second slide, followed by the description and information, with four
label-and-value pairs per information slide. Spreadsheet exports
split long thumbnail HTML across numbered Job thumbnail image columns; imports
join these columns back together.
Copy job copies the populated job fields to the clipboard, including the full
notification as HTML. Search and
job-type changes return to the first page. Job exports use XLSX to preserve
image data and include all jobs, not just the visible page; imports accept XLS
and XLSX files.
Job status defaults to Active for new jobs and older records without a status.
Inactive jobs remain editable in the dashboard but are hidden from homepage
listings, sidebars, category searches, and Top 6 cards. Spreadsheet import and
export support the Job status column; an empty status defaults to Active.
The job editor uses a single Job type field with the six options above; Sector
and private hiring type are not part of job records or spreadsheet exports.
Its options stay in one row, scrollable on narrow screens.
Job location is optional for Current Openings (All India, Andhra Pradesh, Telangana)
and Recent Walk-ins (Hyderabad, Visakhapatnam, Bengaluru). New Current Openings
default to All India, and the default creator is yalla ramana. Job spreadsheets
include a Job location column.
The job editor groups location, status and applicable dates in a compact row,
company, total posts and experience in another, and official, apply and PDF
URLs in a third; these rows stack on mobile.
Description and job information also appear side by side on larger screens.
Company and apply URL are independent text fields; entering a company does not
change the official URL.
Legacy job records and spreadsheet columns are normalized when loaded/imported.
Career Links retain their separate Sector field. Telugu full notifications are
not edited, imported, exported, or displayed.
Job listings and details show the company image when available, otherwise a
previously saved icon or a globe. Failed company images use the same fallback.
Recent Walk-ins can have an optional end date. A date range is shown on listings,
job details, and shared messages; existing single-date jobs remain unchanged.
Spreadsheet import/export includes Walk-in end date (YYYY-MM-DD).

Job sharing includes the title, job-details link, available application/walk-in
dates, and a message encouraging sharing with job seekers. Browsers without
native sharing copy the complete message to the clipboard instead.

Create/Edit job includes an optional YouTube video URL, empty by default.
Valid watch, short-link, Shorts, live, and embed URLs display a responsive video
on the job-details page using YouTube's privacy-enhanced player. Spreadsheet
import/export preserves this field as `YouTube URL`.
The site's Content Security Policy permits `https://www.youtube-nocookie.com`
in `frame-src` for this embedded player.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
