# factori.com • Render + Atlas v1.0.1

[Deploy to Render](https://render.com/deploy?repo=https://github.com/babu9598/factori.com)

Independent HR workflow prototype. Use fictional records only. All signed-in users share one demo workspace. The hosted demo uses HTTP Basic authentication over Render HTTPS. Keep the demo login private.

1. Review the free Singapore web service and enter the four environment variables in Render. ATLAS_HOST is the cluster hostname only, ending in .mongodb.net. ATLAS_USER and ATLAS_PASSWORD are the Atlas database username and raw password. Use a dedicated database account with readWrite on factori_hrms. DEMO_PASSWORD is a separate random password of at least 16 characters for username demo. Keep secrets out of Git.
2. In the Render service, open Connect → Outbound. Add its outbound CIDR ranges to the Atlas project IP access list. These ranges are shared. Do not enable worldwide database access.
3. Visit the service URL and sign in. The health endpoint checks process availability only. The authenticated GET /api/workspace reads the database. For a write test, save a sample task and check that it persists after refreshing. The first save creates the demo document in factori_hrms.workspaces. No SQLite records migrate automatically.
4. Automatic deployments are off. Use manual deployment for future commits. The Render server expects RENDER_EXTERNAL_HOSTNAME and PORT from Render. Run npm ci and npm test locally with Node 24. The cloud tests use a mock collection.

# factori.com • People Operations v1.0.0

Independent interview prototype by Babu P, built with AI assistance. This is a fictional demo with no affiliation, endorsement or connection to company systems. Never enter real HR information.

## Run it

Open index.html in Chrome or Edge. No installation, internet connection or credentials needed. Changes use browser storage where available. Reset demo restores the sample workspace. Start with 20 December 2026 as the simulated date.

For the local API version, use Node.js 24 and run `node server.mjs` from this folder. Visit http://127.0.0.1:3080 in your browser. No npm install needed. This mode starts a separate SQLite workspace in demo.sqlite. The GET and PUT /api/workspace endpoint saves a JSON snapshot with optimistic revision checking. A stale write returns 409. Run `node test.mjs` for the automated checks. Stop the server with Ctrl+C.

## Three-minute walkthrough

1. Overview shows headcount, training, reviews and deadlines. Switch between the company and a team. Team filtering applies only to Overview.
2. In Hiring, screen Aanya Rao against the role keywords. Confirm the review, schedule a simulated interview, record feedback and generate an offer. Preview a candidate message with Draft.
3. Simulate acceptance. Enter a fictional reference such as DOC-010, confirm checks and record provisioning. The demo clock moves to the joining date. Review the 30-day checklist and appointment letter under Letters & records.
4. Open Training, complete a role lesson and pass both questions in Assessments. Print the sample certificate.
5. Set the month to December 2026. Approve a leave or correction request in Time & leave. In Performance, record an achieved target and incentive. Verify the amount in Payroll inputs and export an illustrative Accounts CSV.
6. Assign work in Tasks, add a daily update, generate an increment letter and review the PF, ESI, professional tax and statutory checklist. In Exits record a resignation and clear assets, accounts and manager sign-off. Use zero notice to demo immediate exit. Review the estimated settlement.
7. Automation shows generated steps divided by all tracked steps per module for the selected reporting month. Activity shows chronological actions. Seed events are excluded from metrics. This is an illustrative counter, not production time savings or a verified unattended automation rate.

## Boundaries

- Keyword matching uses fixed role criteria. A human reviews evidence and controls every hiring transition. No AI inference, outbound delivery, calendar booking, document authentication or real account provisioning takes place.
- Attendance is manual. Estimated payroll uses annual CTC divided by 12, prorated for eligible calendar days. Missing days are flagged and assumed paid. Pending requests need review. No statutory calculations, filing, payment, signed letters or external integrations.
- One short lesson and two questions per sample role. Certificates are samples. Team views are filters, not access controls. The optional server is loopback-only for a trusted single operator. No authentication, production database schema, encryption, background scheduler or multi-user permissions.
- Before production use, add real identity and permissions, auditable approvals, secure file storage, validated payroll rules, integration retries, monitoring and HR/legal review.
