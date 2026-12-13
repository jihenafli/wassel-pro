# WASSEL PRO — Frontend & Auth hardening patch

## Included in this patch

- Redesigned public landing page with a responsive premium logistics SaaS visual system.
- Reworked the post-login shell: tenant sidebar, mobile navigation, header and company identity.
- Reworked dashboard with live API requests for shipments, clients and drivers; no fabricated KPI values are displayed.
- Replaced static demo data in shipment, client, driver and finance pages with API-backed lists and honest empty/error states.
- Added a client-side session gate for tenant pages using `GET /api/auth/me`; a user is redirected to login when the session is not valid, and redirected to their own tenant slug if the URL slug does not match.
- Added automatic `x-csrf-token` header forwarding from the readable CSRF cookie for non-safe API requests.
- Registration now sets the tenant RLS context inside its SQL transaction before inserting tenant-owned records.
- JWT strategy now checks that the signed token still exists as an unexpired server-side session, so deleting the session on logout revokes access.
- Improved French metadata and responsive layouts.

## Important validation notes

- TypeScript/TSX syntax transpilation was checked for 93 source files with no syntax diagnostics.
- A full Next/Nest production build and database integration test could not be completed in this environment because dependency installation did not finish.
- The existing SQL migration and several backend services still have a schema naming inconsistency: initial migration columns created from unquoted camelCase identifiers are folded by PostgreSQL (for example `companyId` becomes `companyid`), while many operational SQL queries expect snake_case (`company_id`). This needs a dedicated, reviewed database migration before operational modules can be considered production-ready.
- Registration and login must be verified against the user's actual PostgreSQL database. This patch does not claim that the complete MVP is production-ready.

## Run locally (Windows PowerShell)

From the project root:

```powershell
npm install
npm run start:dev --workspace=@wassel/api
```

In a second PowerShell window:

```powershell
npm run dev --workspace=@wassel/web
```

Open `http://localhost:3001/` (or the port printed by Next.js), then test `/register`, `/login`, and the tenant dashboard.

Keep the existing `.env` private. The API must have a strong `SESSION_SECRET` and a valid `DATABASE_URL`. Do not overwrite a database containing data.
