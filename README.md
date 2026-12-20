# factori.com • People Operations v3.1.0

## React and Vite

The hosted client is in `ui/`. React 19 loads the application form and each role dashboard on demand. TypeScript checks component props and workflow models. The shared workspace uses React's useSyncExternalStore. Vite compiles the TSX and Sass, then writes hashed assets to `dist/assets`.

Node.js serves the production build and enforces permissions. This version keeps the existing MongoDB Atlas workspace, API, activation links and role logins. No reset or data migration is required. A restart ends active sessions.

### Local demo

Use Node.js 24. Run `npm ci --ignore-scripts` followed by `npm run demo`. Open http://127.0.0.1:3913 and sign in as hr, manager, employee or ceo using the temporary password from the terminal. Use fictional records only. Changes are discarded when the demo server stops.

### Development and tests

For hot reload, keep the demo running and run `npm run dev` in a second terminal. Open http://127.0.0.1:5173. Vite forwards API requests to the local demo server. For the complete workflow including invitation links use port 3913.

Run `npm test` for the TypeScript check, Vite production build, API and access tests, and legacy offline preview tests. The root HTML files are retained for the legacy preview only.

### React rehearsal

1. In a private window, use Apply for a role at /apply. Upload a fictional PDF or DOCX résumé (up to 5 MB) and save the private status URL. It expires in 30 days. Never use personal records.
2. As HR, refresh Hiring, find the candidate, review the keyword matches and schedule a 30-minute interview in IST. On the candidate page, refresh status, confirm the slot and download the calendar file. Rescheduling requires another confirmation.
3. Refresh Hiring, evaluate, generate and release the offer. Accept on the applicant page. Refresh Hiring, open Offer and start onboarding. HR can now create a one-time activation link, assign a manager and review documents. Use separate browser profiles for different accounts.
4. Activate the employee account. Review the offer, appointment and NDA under Profile & letters. In Onboarding & KYC, download and submit both generated samples and acknowledge induction. In HR → Onboarding, verify each sample or return it with a reason. In Learning complete the lesson and assessment. Day 30 remains pending until the assigned manager submits feedback in Probation. Day 60 and 90 feedback appears in HR → Performance too.
5. In Time & leave import fictional clock data with header `employeeId,date,in,out` and values like `FC1014,2026-12-01,09:00,17:00` for an unrecorded day in the selected month. Check exceptions before exporting the monthly payroll estimate.

This is a rehearsal. Keyword matches support human review. Calendar downloads, in-app reminders and CSV imports do not connect to external calendars, messaging services or biometric devices. The KYC queue accepts generated text samples only. No real identity check or signature is performed.

### Résumé handling

Uploads are parsed in a separate process. Use an unlocked PDF with selectable text or a standard DOCX. The server computes the percentage of role keywords matched and flags duplicate submissions by name, role and file digest. HR confirms the next step. In Hiring, use View résumé for the extracted text and matched or missing keywords. Download résumé returns an attachment with the original bytes.

The hosted demo uses the demo_resumes collection in the existing database. The local rehearsal uses memory. Only HR can access the files. The 30-day status link expiry does not erase files. A workspace reset removes linked uploads along with the other demo records. Use fictional files only. Production use requires malware scanning and a retention policy.

### Hosted workflows

- HR → User accounts creates employee and manager links for hires. Each username has a separate sign-in. Share the single-use link privately within 24 hours. Under Reporting managers, choose Assign manager. Only activated managers in the same department can be selected. New hires start with HR. Existing Engineering records default to the demo manager. Managers can only act on their own reports.
- HR or manager → Training → Assign training adds a lesson, deadline and one-question check. Employees complete these in Learning. A failed check allows a retry. Role induction remains a separate two-question assessment. The overview certification count measures role induction.
- HR → Assessments tracks submissions. Passing certificates and HR letters support Print / Save PDF. Use A4 with browser headers and footers off.
- Employees submit their own task reports. HR and managers review progress. Refresh between sessions to load new records.

## Dashboard update

Version 1.3.0 brings a blue HR sidebar, a filterable work queue and an employee directory. Use Ctrl+K or ⌘K in HR to find people, candidates and pages. All four roles use compact page headings. Sign-in includes a password visibility control.

Version 1.2.0 adds responsive sidebars, a hiring chart and department breakdown for the CEO, team workload and approval views for the manager, and a live India clock, weekly calendar and notification history for employees. Charts use the signed-in account’s scoped data. On phones, open the menu at the top left.

Independent interview demo. Use fictional data only. The hosted Node.js application shares an Atlas workspace across four roles. The legacy offline HTML and SQLite previews are single-user HR demos only.

| Username | Permissions |
| --- | --- |
| ceo | Read-only headcount, monthly CTC estimates, pipeline, certifications and automation |
| hr | Full people operations, onboarding, letters, leave and payroll inputs |
| manager | Engineering team attendance, approvals and task and training assignment |
| employee | Leela Das, personal attendance, reports, training, reviews, estimated pay and letters |

## Walkthrough

Sign in as manager, assign a task to Leela Das and sign out. As employee, punch in, update the task and request a day of leave. Approve the request as manager. Refresh to see changes made elsewhere. Use separate browser profiles for simultaneous logins. HR can generate a one-time activation link from the onboarding checklist. The link lasts 24 hours. Deliver it privately. A new joiner can access work actions from the joining date. The CEO only sees aggregated records.

## Hosting

Use Node 24, npm ci, npm test and npm start. Configure ATLAS_HOST, ATLAS_USER and ATLAS_PASSWORD on Render for the factori_hrms database. Set ROLE_HASHES to a JSON object keyed by the four usernames with salted scrypt verifiers generated using hash() in access.mjs. Keep all credentials out of version control. The old shared login is disabled. Render supplies PORT and RENDER_EXTERNAL_HOSTNAME. The web service uses Render environment settings directly. render.yaml is a setup template for new services. Allow only the required outbound networks in Atlas. Automatic deploys are disabled. The health check reports process availability. Startup logs separately confirm the Atlas read and upsert.

This prototype uses a single workspace document with revision checks. Sessions expire after eight hours or on server restart. Activated accounts use the same employee scope as the demo employee. New letters carry employee IDs. Legacy name-only drafts remain HR-only. Payroll and leave rules are illustrative. HR reset affects all users. No real payments, account emails or statutory filings. Production use requires robust access auditing, identity recovery and reviewed HR rules.

## Legacy single-user preview

## Run it

Open index.html in Chrome or Edge. No installation, internet connection or credentials needed. Changes use browser storage where available. Reset demo restores the sample workspace. Start with 20 December 2026 as the simulated date.

For the local API version, use Node.js 24 and run `node server.mjs` from this folder. Visit http://127.0.0.1:3080 in your browser. No npm install needed. This mode starts a separate SQLite workspace in demo.sqlite. The GET and PUT /api/workspace endpoint saves a JSON snapshot with optimistic revision checking. A stale write returns 409. Run `node test.mjs` for the automated checks. Stop the server with Ctrl+C.

## Three-minute walkthrough

1. Overview shows headcount, training, reviews and deadlines. Switch between the company and a team. Team filtering applies only to Overview.
2. In Hiring, screen Aanya Rao against the role keywords. Confirm the review, schedule a simulated interview, record feedback and generate an offer. Preview a candidate message with Draft.
3. Simulate acceptance. Enter a fictional reference such as DOC-010, confirm checks and record provisioning. The demo clock moves to the joining date. Review the 30-day checklist and appointment letter under Letters & records.
4. Open Training and Assessments to inspect completion and print a sample certificate. Employee submissions require the hosted build or local React rehearsal.
5. Set the month to December 2026. Approve a leave or correction request in Time & leave. In Performance, record an achieved target and incentive. Verify the amount in Payroll inputs and export an illustrative Accounts CSV.
6. Assign work in Tasks, inspect daily updates, generate an increment letter and review the PF, ESI, professional tax and statutory checklist. In Exits record a resignation and clear assets, accounts and manager sign-off. Use zero notice to demo immediate exit. Review the estimated settlement.
7. Automation shows generated steps divided by all tracked steps per module for the selected reporting month. Activity shows chronological actions. Seed events are excluded from metrics. This is an illustrative counter, not production time savings or a verified unattended automation rate.

## Boundaries

- Keyword matching uses fixed role criteria. A human reviews evidence and controls every hiring transition. No AI inference, outbound delivery, calendar booking, document authentication or real account provisioning takes place.
- Attendance is manual. Estimated payroll uses annual CTC divided by 12, prorated for eligible calendar days. Missing days are flagged and assumed paid. Pending requests need review. No statutory calculations, filing, payment, signed letters or external integrations.
- One short lesson and two questions per sample role. Certificates are samples. In this offline preview, team views are filters. The optional server is loopback-only for a trusted single operator. No authentication, production database schema, encryption, background scheduler or multi-user permissions.
- Before production use, add real identity and permissions, auditable approvals, secure file storage, validated payroll rules, integration retries, monitoring and HR/legal review.
