# Code0 Development Record

This document records the five structured Code0-assisted development and remediation activities performed on DevTrack (`devtrack-mern`). Only genuine observed findings, code changes, and executed verification results are recorded; personal manual verification and production deployment checks remain marked pending until executed by the repository owner.

## Final assessment verification note

The Code0 task lifecycle controls were unavailable in the final assessment environment. With approval, the alternative workflow used repository source inspection, the existing Vitest suites, Node 24 quality commands, and browser verification. This limitation is recorded rather than claiming an unavailable Code0 task execution.

---

## Activity 1 — Codebase Understanding and Architecture Analysis

- **Objective:** Perform a fresh, source-based architecture and code-quality review of the current `DevTrack` (`devtrack-mern`) implementation; verify the previously recorded development proxy and route-performance changes; record an accurate architecture and mark the repository owner's independent verification as pending.
- **Code0 assistance:** Reviewed the current local working tree, package manifests, source files, configuration examples, README, architecture/limitations documents, and this activity record. Ran the client production build. No application source files were changed for this review.
- **Files inspected:**
  - Frontend: `client/package.json`, `client/.env.example`, `client/vite.config.js`, `client/src/main.jsx`, `client/src/App.jsx`, `client/src/auth/SessionProvider.jsx`, `client/src/auth/context.js`, `client/src/services/api.js`, `client/src/components/Shell.jsx`, `client/src/components/issues/IssueFormModal.jsx`, `client/src/components/ui/Common.jsx`, `client/src/context/ToastContext.jsx`, `client/src/constants/tracking.js`, `client/src/pages/Overview.jsx`, `client/src/pages/Projects.jsx`, `client/src/pages/ProjectDetail.jsx`, `client/src/pages/Issues.jsx`, `client/src/pages/IssueDetail.jsx`, `client/src/pages/Kanban.jsx`, `client/src/pages/Analytics.jsx`, and `client/src/pages/DataCenter.jsx`.
  - Backend: `server/package.json`, `server/.env.example`, `server/src/server.js`, `server/src/app.js`, `server/src/config/env.js`, `server/src/config/db.js`, `server/src/models/index.js`, `server/src/middleware/errors.js`, `server/src/middleware/project-access.js`, `server/src/routes/auth.js`, `server/src/routes/tracking.js`, `server/src/services/session.js`, `server/src/services/tracking.js`, `server/src/services/dashboard.js`, `server/src/services/analytics.js`, `server/src/services/data-center.js`, and `server/src/validators/tracking.js`.
  - Supporting documentation: `README.md`, `docs/architecture.md`, `docs/known-limitations.md`, and `docs/code0-usage.md`.

### Architecture findings

- **Practical problem:** DevTrack gives engineering teams one place to manage projects and memberships, identify and prioritize issues, coordinate status/assignees/comments, review work on a Kanban board, inspect delivery metrics, and import/export issue data. The `Overview()` component in `client/src/pages/Overview.jsx` presents workspace KPIs and activity; `createIssue()` and `listIssues()` in `server/src/services/tracking.js` create stable project-prefixed issue keys and scope records to accessible projects.
- **Structure and technologies:** This is a split client/API MERN application. `client/src/` contains `auth/`, `components/`, `constants/`, `context/`, `pages/`, `services/`, `styles.css`, and `tests/`. `server/src/` contains `config/`, `middleware/`, `models/`, `routes/`, `services/`, and `validators/`; backend tests and seed scripts are separate under `server/tests/` and `server/scripts/`. The package manifests declare React 19, Vite 8, React Router 7, TanStack Query 5, Axios, React Hook Form, Zod, dnd-kit, Recharts and Tailwind 4; Node 24, Express 5, Mongoose 9, MongoDB, JWT, bcrypt, Helmet, CORS, cookie-parser, express-rate-limit and Pino; Vitest, Supertest and Testing Library support testing.
- **Component hierarchy and client state:** `client/src/main.jsx` mounts `QueryClientProvider`, `BrowserRouter`, `SessionProvider` and `App`. In `client/src/App.jsx`, `App()` wraps `Suspense` and the routes in `ErrorBoundary` and `ToastProvider`; `Protected()` redirects unauthenticated users, and authenticated routes render `Shell()` from `client/src/components/Shell.jsx`, with pages through its `Outlet`. Each page import is loaded with `React.lazy`. `SessionProvider()` in `client/src/auth/SessionProvider.jsx` and `useSession()` in `client/src/auth/context.js` own session status and actions; TanStack Query owns API/server state and invalidation; `ToastProvider()` in `client/src/context/ToastContext.jsx` handles notifications; forms such as `IssueFormModal()` use React Hook Form/Zod and local component state. `Kanban()` in `client/src/pages/Kanban.jsx` uses optimistic `setQueryData` and restores the previous board cache on mutation failure.
- **REST request/response lifecycle:** Page query functions call the shared Axios instance in `client/src/services/api.js` (`/api/v1` by default, credentials enabled, 12-second timeout, `AbortSignal` passed from queries). Its request interceptor adds `X-CSRF-Token` to state-changing requests when a session token is available. `createApp()` in `server/src/app.js` applies request logging, Helmet, exact-origin credentialed CORS, rate limiting, no-store/origin checks, JSON parsing and cookie parsing before `/api/v1/auth` and `/api/v1` routes. Ordinary JSON bodies are limited to 32 KB; import endpoints use a 768 KB parser limit while CSV content is separately capped at 512 KB. `trackingRoutes()` and its `send()` helper in `server/src/routes/tracking.js` use `parse()` from `server/src/validators/tracking.js` for query/parameter validation and `validate()` from `server/src/middleware/errors.js` for body validation, delegate domain work to services, and return `{ success, message, data }` for JSON API responses. The `/data/export` route sends the generated CSV or JSON download body directly. `handleError()` in `server/src/middleware/errors.js` maps validation, duplicate-key, parse/size and database-availability errors to a normalized envelope. The client `errorMessage()` and `SessionProvider()` handle UI errors, 401 session clearing and query invalidation.
- **Authentication and authorization:** `issueSession()` and `authenticate()` in `server/src/services/session.js` issue/validate HS256 JWTs in an HttpOnly, SameSite=Lax cookie (Secure in production), record/check `jti` in `Session`, and check CSRF tokens with a timing-safe comparison in `requireCsrf()`. `authRoutes()` in `server/src/routes/auth.js` hashes passwords with bcrypt and exposes registration, login, current-session, profile-update and logout routes. `projectScope()`/`requireProject()` in `server/src/middleware/project-access.js` and `visibleIssue()`/`lockedProject()` in `server/src/services/tracking.js` scope records to owner/member access; project-owner operations, issue delete rules and comment delete rules are enforced by `updateProject()` and `mutateIssue()`.
- **MongoDB model and indexes:** `server/src/models/index.js` defines `User`, `Project`, `Issue`, `Comment`, `Activity`, `Session` and `SeedManifest`. ObjectId references connect project owners/members to users; issues to project/reporter/assignee; comments to issue/author; activities to project/optional issue/actor; and sessions to users. Schemas use timestamps and strict writes. Unique indexes cover normalized user email, project key, issue key, session `jti` and seed-manifest name. Other declared indexes cover project owner/member lookups, issue `(project,status)`, `(project,priority)`, `(assignee,status)`, comment `(issue,createdAt)`, activity `(project,createdAt)`/`(issue,createdAt)`, session expiry TTL and `(user,revokedAt)`. These are MongoDB references, not relational foreign-key constraints.
- **Services, middleware and transactions:** There is no separate controller directory: `authRoutes()` and `trackingRoutes()` in `server/src/routes/` adapt HTTP requests, while `server/src/services/tracking.js`, `dashboard.js`, `analytics.js`, `data-center.js` and `session.js` hold reusable business/data operations. `transaction()` wraps project/issue/comment mutations in `mongoose.connection.transaction`; `lockedProject()` rechecks membership/archive state and increments the project version inside the transaction. `createIssue()` atomically allocates a sequence and records activity; `updateProject()` handles membership removal/unassignment; `mutateIssue()` updates or removes issues/comments; `commitCsvImport()` in `server/src/services/data-center.js` writes imported issues and activities transactionally. `seedDatabase()` in `server/scripts/seed-generator.js` also uses a transaction. `ensureTransactionSupport()` in `server/src/config/db.js` rejects standalone MongoDB; `server/src/server.js` checks topology and initializes model indexes before listening. `handleError()` centralizes async error mapping; `requireProject()` handles project-level access.
- **Main workflows:** `Overview()` in `client/src/pages/Overview.jsx` loads stats, analytics, recent/assigned issues, project previews and activity; `dashboard()` in `server/src/services/dashboard.js` aggregates accessible issue totals. `Projects()` requests 12 projects per page and supports creation; `projectSummaries()` in `server/src/services/tracking.js` returns project counts; `ProjectDetail()` supports owner edits, archive and member management. `Issues()` provides debounced search, filters, sorting and 15-row pagination; `IssueDetail()` manages issue fields, status, assignee, comments and activity. `Kanban()` filters by project and moves issues by drag/drop or accessible status select. `Analytics()` sends date/project/status/priority/assignee filters; `getAnalytics()` in `server/src/services/analytics.js` runs aggregation pipelines for trends, workload, health, aging, reopen rate and activity heatmap. `DataCenter()` previews and commits CSV imports and downloads JSON/CSV; `previewCsvImport()`, `commitCsvImport()` and `exportDataset()` in `server/src/services/data-center.js` validate and process these workflows.
- **Development and production configuration:** `defineConfig()` in `client/vite.config.js` reads `VITE_API_PROXY_TARGET` and defaults to `http://127.0.0.1:5000`; `client/.env.example` uses the same value. `api` in `client/src/services/api.js` uses `VITE_API_URL` or `/api/v1`. `readConfig()` in `server/src/config/env.js` defaults `PORT` to `5000`, validates Mongo URI, JWT settings, exact `CLIENT_URL` and `TRUST_PROXY`, and requires HTTPS `CLIENT_URL` in production. `cookieOptions()` in `server/src/services/session.js` sets Secure cookies in production. `createApp()` in `server/src/app.js` is an API app and does not serve the built client; deployment therefore needs a separately hosted client plus an API routing/proxy arrangement and matching `CLIENT_URL`. The repository has a CI workflow but no deployment manifest in its root; no production deployment or live browser configuration was verified in this review.

```mermaid
flowchart LR
  subgraph Browser["Browser / React client"]
    Root["main.jsx: QueryClientProvider + BrowserRouter + SessionProvider"]
    App["App.jsx: ErrorBoundary + ToastProvider + Suspense"]
    Guard["Protected routes"]
    Shell["Shell layout / Outlet"]
    AuthPages["Auth pages: login / register"]
    Pages["Lazy pages: Overview, Projects, Issues, Kanban, Analytics, Data Center"]
    Query["TanStack Query: server cache and mutation lifecycle"]
    Axios["Axios: /api/v1, credentials, CSRF header"]
    Root --> App
    App --> AuthPages
    App --> Guard --> Shell --> Pages
    Pages --> Query --> Axios
  end
  Proxy["Vite dev proxy: VITE_API_PROXY_TARGET"]
  Prod["Production client host / API proxy (deployment-specific)"]
  API["Express REST API"]
  Axios -->|development /api/v1| Proxy --> API
  Axios -->|production API URL| Prod --> API
  subgraph Server["server/src"]
    API --> MW["createApp middleware: Pino, Helmet, CORS, rate limit, origin, parsers"]
    MW --> AuthRoutes["/auth routes + session/CSRF"]
    MW --> Routes["tracking routes + Zod validation"]
    Routes --> Services["tracking / dashboard / analytics / data-center services"]
    AuthRoutes --> Session["JWT + Session service"]
    Session --> Models
    Services --> Models["Mongoose models"]
  end
  Models --> DB[("MongoDB replica set or mongos")]
```

### Improvements verified

- **Development proxy mismatch: resolved for defaults.** `defineConfig()` in `client/vite.config.js` targets port `5000` by default, matching `client/.env.example`, `server/.env.example` and `readConfig()` in `server/src/config/env.js`. The target remains separately configurable; if backend `PORT` changes, `VITE_API_PROXY_TARGET` must be changed to match.
- **Route-level loading performance: implemented and build-verified.** The `React.lazy` page imports in `client/src/App.jsx` and `App()` route tree split views. A fresh `npm run build --prefix client` succeeded and emitted separate page chunks (for example `Projects()` 6.06 kB, `Overview()` 10.90 kB, `Analytics()` 34.68 kB and `Kanban()` 41.42 kB). The entry chunk is 501.86 kB (159.48 kB gzip); Vite still warns that it exceeds its 500 kB threshold, and the build also emits a 446.56 kB `AreaChart` chunk. The previously recorded 1,076.65 kB baseline is documented in earlier Activity 1/5 text; this review verified the current build, not a second baseline build.
- **Related list improvements: present in source.** `Projects()` in `client/src/pages/Projects.jsx` uses server pagination at 12 per page, and `Analytics()` in `client/src/pages/Analytics.jsx` loops through every project page at 100 per request rather than stopping at the first 100. The activity helper in `trackingRoutes()` (`server/src/routes/tracking.js`) populates `issueKey`/`title`; `Overview()` and `ProjectDetail()` render the issue links in `client/src/pages/Overview.jsx` and `client/src/pages/ProjectDetail.jsx`.

### Independent verification instructions

The repository owner's personal verification is **pending**. After configuring a MongoDB replica set and local environment files, start the API and Vite client as described in `README.md`. Independently check `/api/v1/health`, sign in, reload a nested route, exercise a CSRF-protected project/issue mutation, page through more than 12 projects, and confirm the Analytics project filter can reach projects beyond the first 100. Inspect the browser Network panel for route chunk requests and confirm issue links from both activity feeds. Run the documented client/server tests and client build if desired; record only results personally observed. No personal walkthrough or production deployment is claimed here.

### Actual outcome and remaining limitations

- **Actual outcome:** The current source implements the MERN architecture described above. The default development proxy is aligned, route-level lazy loading and related pagination changes are present, and the client production build passed. This review changed documentation only; the working tree's application changes were not rewritten.
- **Remaining limitations:** The production entry and chart chunks remain large, and there is no production deployment configuration or personal end-to-end verification in this activity. `Kanban()` (`client/src/pages/Kanban.jsx`), filter selectors (`Issues()`, `IssueFormModal()` and `DataCenter()`), and the corresponding requests in `server/src/routes/tracking.js` use a 100-item limit without loading further pages; `IssueDetail()` fetches fixed-size comment/activity windows. `paginate()` in `server/src/services/tracking.js` uses `skip` and a total count, which may become expensive at large offsets. `exportDataset()` in `server/src/services/data-center.js` materializes the full export in memory. `getAnalytics()` runs several aggregation queries concurrently per request and has no visible caching layer. On maintainability, frontend page components contain endpoint/query/mutation logic directly, and backend route handlers live alongside routing rather than in a distinct controller layer. MongoDB replica-set/sharded topology is required for transactional operations, and automated browser E2E tests are not included (`docs/known-limitations.md`).

---

## Activity 2 — Security and REST API Verification

- **Objective:** Perform a fresh verification of the updated authentication, authorization, REST validation, request limits and proxy controls; determine whether the five findings from the earlier audit are resolved.
- **Scope inspected:** JWT issuance/verification, server-side session revocation, expiry and cookie flags, CSRF and origin checks, bcrypt password hashing, project ownership/membership, unauthorized access, Zod validation, CORS, rate limiting, trusted proxy configuration, CSV authorization/transactions/body limits, environment validation and API error disclosure.

- **Code0 assistance:** A fresh source and working-tree audit was performed for the current `main` checkout. The current working tree contains uncommitted security remediation changes and `server/tests/remediation.test.js`; the audit used the working files rather than assuming the indexed commit was complete. Relevant source and tests were inspected, and the existing server suite was executed with `npm --prefix server test` from the repository root.

### Previous finding statuses

#### 1. JWT sessions remaining valid after logout

- **Original problem:** `POST /api/v1/auth/logout` cleared the browser cookie but did not revoke the server-side JWT, so replaying a copied cookie could keep the session valid until token expiry.
- **Current implementation:** `server/src/models/index.js` defines `Session` with `jti`, `user`, `expiresAt`, `revokedAt`, a TTL index and a `(user, revokedAt)` index. `issueSession()` in `server/src/services/session.js` creates a random `jti`, signs an HS256 JWT with issuer `devtrack-api`, audience `devtrack-client`, subject and expiry, stores the active session and sets the HttpOnly cookie. `authenticate()` verifies algorithm, issuer, audience and expiry, requires `jti`/CSRF claims and confirms an active, matching session record. `revokeSession()` revokes the current `jti` on `/logout`; the cookie is then cleared.
- **Before/after:** Before, copied JWT cookies remained usable after logout. Now, replaying a logged-out session returns `401`, while a separate login for the same user remains valid.
- **Relevant paths/functions:** `server/src/models/index.js` (`session`); `server/src/services/session.js` (`issueSession`, `authenticate`, `revokeSession`, `requireCsrf`, `cookieOptions`); `server/src/routes/auth.js` (`authRoutes`, `/logout`).
- **Regression test:** `server/tests/remediation.test.js` contains the `SEC-01` test that logs out session A, rejects session A as `401`, and confirms session B is still `200`.
- **Verification procedure:** Run the automated test, then independently copy a valid session cookie, call logout, replay the copied cookie against `/api/v1/auth/me`, and verify a second login remains valid.
- **Status: Fixed and verified** by the passing server suite.

#### 2. CSV import authorization race

- **Original problem:** Authorization was based on the preview-time project membership check; a membership removal or archive change could occur before import, and `commitCsvImport` did not recheck access inside the write transaction.
- **Current implementation:** `commitCsvImport()` in `server/src/services/data-center.js` parses the CSV and enters `transaction()`, then calls `lockedProject()` from `server/src/services/tracking.js`. `lockedProject()` locks the project document, applies `projectScope(user)`, rejects missing projects with `404`, and rejects owner-only operations or archived projects according to options. The transaction rechecks membership through `projectScope()` and rechecks the archive state.
- **Before/after:** Before, a preview-authorized import could proceed after access changed. Now, removed members receive `404`, owners cannot import into archived projects, and the transaction repeats the check during a locked mutation.
- **Relevant paths/functions:** `server/src/services/data-center.js` (`commitCsvImport`, `authorizeProject`, `previewCsvImport`); `server/src/services/tracking.js` (`lockedProject`, `transaction`, `projectScope` integration).
- **Regression test:** `server/tests/remediation.test.js` removes a member and archives a project, then expects `404`/`409` and zero imports. It does not directly perform simultaneous membership removal and import.
- **Verification procedure:** Independently change membership or archive state between preview and commit, replay a valid preview request, and confirm no issues or sequence changes are written. A concurrent dual-operation test is also recommended.
- **Status: Fixed but runtime verification pending** for the exact simultaneous race; source and post-state automated checks pass.

#### 3. Non-transactional CSV import operations

- **Original problem:** CSV imports used sequential writes for the issue sequence, issue documents and activity records, allowing partial imports and sequence drift after a failure.
- **Current implementation:** `commitCsvImport()` wraps sequence increment, issue creation and activity creation in `mongoose.connection.transaction()`. Issue insertion and activity insertion are ordered, session-bound writes; a failure aborts the transaction.
- **Before/after:** Before, failures could leave issues or sequence/activity changes behind. Now, the injected `Activity.create()` failure rolls back project sequence and issue writes together.
- **Relevant paths/functions:** `server/src/services/data-center.js` (`commitCsvImport`); `server/src/services/tracking.js` (`transaction`); `server/src/models/index.js` (`Issue`, `Activity`, `Project`).
- **Regression test:** `server/tests/remediation.test.js` injects an `Activity.create()` failure and verifies zero issues and `issueSequence === 0`.
- **Verification procedure:** Re-run the automated rollback test and, for independent verification, inject a database failure during commit and query project/issue/activity collections afterward.
- **Status: Fixed and verified** by the passing transaction test.

#### 4. CSV request size and HTTP body-parser mismatch

- **Original problem:** The global 32 KB JSON parser rejected valid CSV import bodies that could contain up to 512 KB of CSV text.
- **Current implementation:** `server/src/app.js` applies a 768 KB JSON parser only to `/api/v1/data/import` and `/api/v1/data/import/preview`, retains 32 KB for ordinary JSON and keeps UTF-8 CSV enforcement in `parseCsv()` at 512 KB. The previous basic mismatch is resolved for ordinary ASCII CSV. However, JSON escaping can enlarge tab-heavy or similarly encoded text enough to reach 413 KB before `parseCsv()` sees the CSV content; therefore the route-level JSON limit is not guaranteed to align with every valid 512 KiB CSV payload.
- **Before/after:** Before, CSV imports above 32 KB could be rejected. Current medium ASCII CSVs above 32 KB pass, while CSV text above 512 KB receives `413`. Worst-case JSON encoding can still reject a content-valid CSV due to parser size rather than CSV validation.
- **Relevant paths/functions:** `server/src/app.js` (`csvImportJson`, `csvImportPaths`); `server/src/services/data-center.js` (`MAX_CSV_BYTES`, `parseCsv`).
- **Regression test:** `server/tests/remediation.test.js` verifies ordinary JSON over 32 KB returns `413`, medium CSV above 32 KB passes preview, oversized CSV returns `413`, and malformed JSON returns a sanitized `400`.
- **Verification procedure:** Test ASCII, multibyte UTF-8 and tab-heavy CSV payloads immediately below and above 512 KB, and compare parser `413` responses with `parseCsv()` CSV-limit responses.
- **Status: Unresolved** because the route parser and CSV content limits are not fully worst-case aligned.

#### 5. Reverse-proxy rate-limiting configuration

- **Original problem:** Express did not configure `trust proxy`, so deployments behind a reverse proxy could rate-limit all clients by the proxy address instead of each forwarded client address.
- **Current implementation:** `parseTrustProxy()` in `server/src/config/env.js` rejects `true` and `true`-like values, accepts only a hop count or explicit loopback/link-local/unique-local/CIDR proxy definitions, and `createApp()` applies the result with `app.set('trust proxy', ...)`. The global limiter is 300 requests/minute and login is 20 requests/15 minutes.
- **Before/after:** Before, forwarding configuration was absent. The code now supports explicit hop/subnet settings, but `server/.env.example` sets `TRUST_PROXY=false`; without a deployment-specific proxy setting, clients behind a proxy can still share the proxy bucket.
- **Relevant paths/functions:** `server/src/config/env.js` (`parseTrustProxy`, `readConfig`); `server/src/app.js` (`createApp`, global and login limiters).
- **Regression tests:** `server/tests/remediation.test.js` validates safe and invalid proxy values and `trust proxy` application. `server/tests/foundation.test.js` verifies repeated login requests return `429` after the limit.
- **Verification procedure:** Configure only the actual trusted proxy hops/subnets, send requests with distinct `X-Forwarded-For` values, verify separate buckets and reject untrusted forwarding headers at the edge. Do not enable unrestricted `true`.
- **Status: Environment-dependent**; source configuration is fixed, but production proxy behavior is pending deployment verification.

### Security controls cross-check

- **JWT/cookies:** JWT verification uses the HS256 allowlist, issuer, audience and expiry. Cookies are HttpOnly, `SameSite=Lax`, and `Secure` in production. The environment validator requires a 32-character minimum JWT secret and exact HTTP origin in development or HTTPS origin in production.
- **CSRF/origin:** State-changing requests require matching `X-CSRF-Token` and the exact configured `Origin`/`CLIENT_URL`; CSRF comparison uses `timingSafeEqual`.
- **Password handling:** Registration and login use bcrypt cost 12, and registration limits password UTF-8 length to 72 bytes. Invalid usernames use a precomputed dummy hash before the generic `401`.
- **Authorization:** Project queries and mutations use `projectScope()`, with owner-only operations and membership/archive rechecks. CSV transaction writes revalidate project membership and state.
- **Validation/CORS/errors:** Zod strict request schemas validate auth/project/issue/query bodies and CSV rows. CORS is restricted to the configured exact origin with credentials. Parser and database errors are mapped to normalized `{ success, message, ... }` responses; malformed JSON is `Invalid JSON`, oversized requests are `Request body too large`, and generic `500` messages do not expose internals.
- **Remaining risk:** The CSV parser mismatch and production trusted-proxy configuration remain the only unresolved/environment-dependent findings. The suite does not cover live browser flows, a real multi-hop proxy, concurrent removal/import, or dependency advisories.

### Test evidence

The server suite passed from `C:\Users\mural\Downloads\DevTrack\devtrack-mern`:

```text
Test Files  4 passed (4)
Tests       29 passed (29)
Duration    35.47s
```

The first invocation from `C:\Users\mural\Downloads` failed before test discovery because `C:\Users\mural\Downloads\server\package.json` did not exist; the application-root rerun is the recorded successful result.

### Independent verification steps

The repository owner or an assessor should independently start MongoDB and the API/client, provide local environment values without sharing credentials, and verify:

1. Valid login creates an HttpOnly session cookie and CSRF token; invalid login returns `401`.
2. Logout invalidates that copied cookie; reuse returns `401`; an unrelated login remains valid.
3. Requests without authentication, with a wrong project, or as a removed project member return `401`/`403`/`404` as appropriate.
4. Preview and commit a CSV above 32 KB, then test the exact 512 KB and worst-case escaped JSON boundaries.
5. Revoke membership or archive the project between preview and commit and confirm no import writes occur.
6. Send 21 login requests and verify `429` behavior, then verify deployment-specific `X-Forwarded-For` buckets through the actual reverse proxy.
7. Capture `docs/screenshots/02-security-api-verification.png` for the independent login, logout, unauthorized API and CSV checks. This screenshot was not present or verified in this activity.

### Concise technical interview explanation

The application now authenticates through a short-lived JWT whose `jti` is backed by an expiring MongoDB `Session` record. Logout revokes only that `jti`, while verification checks signature, algorithm, issuer, audience, expiry and active-session state. Mutating requests combine HttpOnly cookie authentication, origin validation and a timing-safe CSRF token check. Project operations are scoped to owner/member access, and CSV commits lock and recheck the project inside a MongoDB transaction before sequence, issue and activity writes. Zod and route-specific body parsers validate requests, CORS is exact-origin credentialed, and the API uses generic error envelopes. The remaining deployment-sensitive work is validating the trusted proxy configuration and closing the worst-case mismatch between encoded JSON request size and the 512 KB CSV content limit.

---

## Activity 3 — MongoDB Integration and Seed Data Integrity

- **Objective:** Fix existing-user ID remapping, add transactional seed persistence, safe recovery, manifest-scoped reset, dynamic reference dates, and startup transaction checks (`DB-01` through `DB-06`).
- **Prompt / Action Summary:** Audited `server/scripts/seed-generator.js`, `server/scripts/seed.js`, `server/src/server.js`, and `server/src/models/index.js`.
- **Code0 Assistance & Findings:**
  - `seedDatabase` mutated `u._id = existing._id` after `projects`, `issues`, `comments`, and `activities` were already generated, leaving dangling user references.
  - Seed writes were non-transactional, idempotency checked only project key count, reset deleted all `/@devtrack\.local$/` users, and `REFERENCE_DATE` was fixed at `2026-12-10`.
- **Implementation Decisions & Files Modified:**
  - `server/src/config/db.js`, `server/src/server.js`: Added `ensureTransactionSupport()` checking `hello` for replica-set or `mongos` topology on startup and before seeding.
  - `server/src/models/index.js`, `server/scripts/seed-generator.js`, `server/scripts/seed.js`: Added `SeedManifest` model; implemented `remapDatasetUserIds` across projects, members, issues, comments, and activities; wrapped seed/reset in `mongoose.connection.transaction`; added multi-collection completeness checks and partial seed recovery; restricted `--reset` to `SeedManifest`-owned records with `--dry-run` support; defaulted `seedDatabase` `referenceDate` to `new Date()` while preserving deterministic generation when `--date` and `seedValue` are supplied.
- **Verification:** Verified via `server/tests/remediation.test.js` (`DB-01/02/03/04` test) and `server/tests/analytics-data.test.js`.
- **Remaining Verification:** Running `npm run seed --prefix server` against the owner's local replica-set database.

---

## Activity 4 — Debugging and Refactoring

- **Objective:** Resolve the `>100%` reopened-issue rate defect (`ANA-01`) and align analytics population/filter semantics (`ANA-02` through `ANA-05`).
- **Prompt / Action Summary:** Audited `server/src/services/analytics.js` and `server/src/validators/tracking.js`.
- **Code0 Assistance & Findings:**
  - `reopenRows` counted distinct reopened issues across `scopedIds` in the date range without restricting to the `issueMatch` creation cohort, allowing 2 older reopened issues + 1 eligible issue to produce `200%`.
  - `resolutionTrendRows` used `...issueMatch` (excluding older issues resolved in the window), `heatmapRows` ignored `priority`/`status`/`assignee` filters, and `dateFrom > dateTo` was not rejected.
- **Implementation Decisions & Files Modified:**
  - `server/src/services/analytics.js`: Added `$lookup` + `$unwind` + `$match: reopenIssueMatch` after `$group: { _id: '$issue' }` so only distinct reopened issues belonging to the exact `issueMatch` cohort are counted; changed `resolutionTrendRows` to use `baseIssueFilter` + `resolvedAt` range; filtered `heatmapPipeline` by matching issue attributes when issue filters are active; guarded `fromDate > toDate` with HTTP `400`.
  - `server/src/validators/tracking.js`: Added `.refine(...)` rejecting `dateFrom > dateTo` on `analyticsQuery`.
- **Verification:** Verified via `server/tests/remediation.test.js` (`ANA-01/03/04/05` exact reproduction test confirming `0%` instead of `200%`).
- **Remaining Verification:** Visual inspection of Analytics charts against seeded data in the browser.

---

## Activity 5 — Testing and Quality Assurance

- **Objective:** Expand backend and frontend test coverage for authentication, project creation, Kanban rollback, analytics accuracy, API error envelopes, and database integrity (`TEST-01` through `TEST-07`).
- **Prompt / Action Summary:** Reviewed `server/tests/*` and `client/src/tests/*`, added `server/tests/remediation.test.js` and `client/src/tests/kanban.test.jsx`, and executed Vitest, ESLint, Prettier, and Vite build checks.
- **Baseline Results:**
  - Server: `3` test files, `23/23` passed (`35.44s`).
  - Client: `2` test files, `10/10` passed (`44.08s`).
  - Client build: `1,076.65 kB` main bundle (`316.96 kB` gzip).
- **Bugs Discovered & Fixed During Testing:**
  - Missing `node:process` import in `client/vite.config.js` caught by `eslint`.
  - Missing `@vitest-environment jsdom` pragma in `client/src/tests/kanban.test.jsx` and stale `_id` assertion after partial seed recovery in `server/tests/remediation.test.js`.
- **Final Results:**
  - Client tests (`npm test --prefix client`): `3` test files, `12/12` passed (`32.55s`).
  - Server & Client ESLint: `0` errors (`3` existing `react-refresh/only-export-components` warnings in `Common.jsx` and `ToastContext.jsx`).
  - Prettier (`format:check`): passed on both `server` and `client`.
  - Client production build (`vite build`): succeeded (`501.86 kB` main entry chunk, `159.48 kB` gzip).
  - Server tests (`npm test --prefix server`): `4` test files (`foundation.test.js`, `tracking.test.js`, `analytics-data.test.js`, `remediation.test.js`), `29/29` passed under Node 24 (`24.26s`).
  - Client tests (`npm test --prefix client`): `3` test files (`auth.test.jsx`, `issues.test.jsx`, `kanban.test.jsx`), `12/12` passed under Node 24 (`51.84s`).
  - Client production build (`npm run build --prefix client`): succeeded under Node 24 (`23.92s`) with the existing 500 kB chunk warning.
- **Remaining Verification:** Personal manual verification checklist (Phase 8) by the repository owner.
