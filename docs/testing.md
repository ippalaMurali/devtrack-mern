# Testing strategy

## 7. Testing strategy

Use Vitest and Supertest against an isolated MongoDB replica set. Refuse to reset any database outside the dedicated test configuration. Build fixtures for owner, member, outsider and two unrelated projects. Test membership removal with an existing login cookie.

| Layer | Specific checks |
|---|---|
| Auth / access | Normalized duplicate email, invalid credentials, password byte limit, absent/expired sessions, CSRF rejection, forged resource references, member attempting owner actions. |
| Project / issue | Create/edit/archive, membership lifecycle, invalid assignee, parallel issue creation with distinct keys, issue deletion and cleanup, literal search, filters and page boundaries. |
| Analytics / history | Empty data, reopen transition, overdue date boundary, activity-write failure with rollback, no cross-project rows or counts. |
| React | Accessible form errors, protected route, loading/error/empty states, filters reset pagination, keyboard transition and simulated failed drag with rollback. |
| Manual demo | Register two users, add one to a project, file and assign an issue, change priority, move it, comment, refresh, verify activity and counts, logout and revisit a protected page. Repeat detail access as an outsider. |
| CI / deployment | Clean npm ci installs, lint, backend tests, frontend tests and build. On the actual host verify readiness, cookies, deep links, project creation, persisted board state and logout. |


## Phase 1 verification

On Linux x86_64 with Node 24.22.3 and npm 11.21.3, both packages passed clean npm ci installs, ESLint and Prettier checks. Vite produced the client production build. A bcrypt hash/compare smoke check passed using the installed native binary. npm warned about the host proxy setting and the unapproved bcrypt install script. Application, database and browser workflow tests begin with their respective features.

## Phase 2 verification

From the repository root, run `npm test --prefix server`. On its first run the suite downloads a MongoDB 7.0.26 binary. It starts a temporary single-node replica set over loopback TCP, creates its own database, and shuts the set down after testing. The suite never reads the application's MONGODB_URI.

13 automated cases passed on Node 24 and Linux x86_64. They exercise configuration validation, readiness with and without a database, the account lifecycle, invalid registration, cookie expiration handling, rejected origins and CSRF tokens, rate limiting and project-role checks after a membership change. The project access middleware is tested directly against persisted projects. HTTP integration for project and issue routes belongs to Phase 3.

The workspace initially rejected MongoDB 8.0.16 at startup because its allocator could not read CPU topology. MongoDB 7.0.26 with TCP and the Unix-domain listener disabled ran successfully here.


## Phase 3 verification

19 backend cases passed across the two Vitest suites against isolated MongoDB replica sets. The new HTTP tests cover the owner/member/outsider workflow, concurrent key allocation, membership/assignment races, comments and deletion, transaction rollback, reopened issues, filtered pagination (including the 101st result), archive behavior and dashboard visibility. ESLint and Prettier checks passed.

The Postman collection ran through Newman against the normal server entry point: 12 requests, 14 passing assertions. Its first run identified a missing CSRF header on logout. Adding the session token to that request fixed the collection. Browser workflows are scheduled for the frontend phases.


## Phase 4 verification

Ran the frontend Vitest suite (5 passing cases), backend regression suite (19 passing cases), client ESLint, Prettier and a Vite production build. The component tests check protected-route redirection, session restoration and retry states, client validation, password visibility, and rejected credentials.

Ran a Chromium browser against Vite, Express and an isolated MongoDB replica set. It opened a protected account URL, registered a fictional user, signed in, returned to the requested page, refreshed, loaded real overview totals, navigated using the mobile drawer at 390px, signed out and confirmed private navigation redirected to login. Screenshots in docs/screenshots come from this workflow. Project and issue management screens are scheduled for Phase 5.
