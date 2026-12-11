# DevTrack

**Track smarter. Resolve faster. Ship confidently.**

DevTrack is a full-stack MERN issue tracking and project management platform built for the Frigga Cloud Software Developer Intern technical assessment. It enables engineering teams, project owners, and developers to manage projects, track issues with atomic `KEY-###` sequences, collaborate via comments and activity feeds, triage work on a drag-and-drop Kanban board, analyze delivery metrics, and import/export CSV datasets.

---

## Core Features

- **Authentication & Session Security:** Cookie-based JWT sessions (`HttpOnly`, `SameSite=Lax`, production `Secure`), server-side `Session` revocation via `jti` on logout, CSRF token enforcement (`X-CSRF-Token`), `bcrypt` password hashing, Helmet headers, strict CORS origin validation, trusted-proxy configuration (`TRUST_PROXY`), and rate limiting.
- **Projects & Membership:** Create, edit, paginate, and archive projects; add/remove team members by email with owner/member authorization and transactional unassignment of active issues when a member is removed.
- **Issues & Kanban Board:** Full issue CRUD, atomic `KEY-001` sequence generation, search/filtering/sorting/pagination, drag-and-drop Kanban board (`@dnd-kit/core`) with optimistic React Query updates, rollback on error, and keyboard-accessible status controls.
- **Collaboration & Activity History:** Issue comments, project/issue/dashboard activity timelines with linked issue references (`issueKey` and `title`), and graceful handling of deleted issues.
- **Analytics & Data Center:** Live MongoDB-aggregated KPIs (cohort-scoped reopened rate, event-based resolution trends, MTTR, backlog growth, issue aging, developer workload, project health score, filtered activity heatmap) and transactional CSV import (`512 KB` / `250` rows) + formula-sanitized CSV/JSON export.

---

## Technology Stack

- **Frontend:** React 19, Vite 8, React Router 7, TanStack React Query 5, Axios, React Hook Form, Zod, Recharts, `@dnd-kit/core`, `lucide-react`, Tailwind CSS 4
- **Backend:** Node.js 24, Express 5, Mongoose 9, `jsonwebtoken`, `bcrypt`, `zod`, `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, `pino-http`
- **Database:** MongoDB (Replica Set required for multi-document transactions)
- **Testing & Tooling:** Vitest 5, Supertest 7, React Testing Library 16, `mongodb-memory-server-core`, ESLint 10, Prettier 3, GitHub Actions CI

---

## Application Architecture

```mermaid
flowchart LR
  UI["React + Vite Client (Lazy Routes)"] -->|Axios + HttpOnly Cookie + X-CSRF-Token| API["Express.js REST API (/api/v1)"]
  API --> MW["Helmet, CORS, Rate Limit, Origin & Scoped Body Parsers"]
  MW --> AUTH["JWT + Session Store (jti) + CSRF + Zod Validation"]
  AUTH --> SVC["Service Layer (Transactions, Project Write Locks, Analytics)"]
  SVC --> DB[("MongoDB Replica Set (Mongoose)")]
```

1. **React Frontend:** Route-level `React.lazy` + `Suspense` code splitting, `SessionProvider` for session restoration, and TanStack React Query for server-state caching and optimistic Kanban mutations.
2. **REST API & Middleware:** Scoped JSON body limits (`32 KB` standard, `768 KB` on `/api/v1/data/import*` enforcing `512 KB` CSV content), trusted-origin checks, CSRF verification, and `TRUST_PROXY`-aware rate limiting.
3. **Service Layer & Transactions:** Multi-document MongoDB transactions (`lockedProject` write-lock pattern) keep project sequences, issue creation, CSV imports, membership removal, and activity logs atomic.
4. **Mongoose Models:** `User`, `Session`, `Project`, `Issue`, `Comment`, `Activity`, and `SeedManifest`.

---

## Repository Structure

```text
devtrack-mern/
├── .github/workflows/ci.yml
├── client/
│   ├── src/
│   │   ├── auth/            # SessionContext & SessionProvider
│   │   ├── components/      # Shell, Brand, IssueFormModal, Common UI
│   │   ├── constants/       # Shared Zod schemas & status/priority maps
│   │   ├── context/         # ToastContext
│   │   ├── pages/           # Auth, Overview, Projects, ProjectDetail, Issues, IssueDetail, Kanban, MyIssues, Analytics, DataCenter, Settings
│   │   ├── services/        # Axios API client
│   │   └── tests/           # auth.test.jsx, issues.test.jsx, kanban.test.jsx
│   ├── .env.example
│   └── vite.config.js
├── docs/
│   ├── analytics.md
│   ├── api-documentation.md
│   ├── architecture.md
│   ├── code0-usage.md
│   ├── data-dictionary.md
│   ├── data-generation.md
│   ├── known-limitations.md
│   ├── requirements.md
│   ├── testing.md
│   └── screenshots/
├── postman/
│   └── DevTrack.postman_collection.json
└── server/
    ├── scripts/             # seed.js & seed-generator.js
    ├── src/
    │   ├── config/          # env.js & db.js (transaction readiness)
    │   ├── middleware/      # errors.js & project-access.js
    │   ├── models/          # Mongoose schemas (incl. Session & SeedManifest)
    │   ├── routes/          # auth.js & tracking.js
    │   ├── services/        # session, tracking, dashboard, analytics, data-center
    │   └── validators/      # Zod request/query schemas
    ├── tests/               # foundation, tracking, analytics-data, remediation
    └── .env.example
```

---

## Installation and Setup

### Prerequisites

- **Node.js:** `24.x` (see `.nvmrc`) and `npm`
- **MongoDB:** Replica Set (e.g., `mongod --replSet rs0` + `rs.initiate()`) or MongoDB Atlas cluster. Standalone `mongod` instances without transaction support are rejected at startup.

### Setup Steps

From the `devtrack-mern` directory:

```sh
npm ci --prefix client
npm ci --prefix server
```

1. Copy `server/.env.example` to `server/.env` and configure:
   - `PORT=5000`
   - `MONGODB_URI=` (your MongoDB replica-set URI)
   - `JWT_SECRET=` (random string, at least 32 characters)
   - `JWT_EXPIRES_IN=1h`
   - `CLIENT_URL=http://localhost:5173`
   - `TRUST_PROXY=false` (set to hop count or trusted subnet behind a reverse proxy)
2. Copy `client/.env.example` to `client/.env` (`VITE_API_URL=/api/v1`, `VITE_API_PROXY_TARGET=http://127.0.0.1:5000`).
3. Optional development seed data (refuses to run when `NODE_ENV=production`):

```sh
npm run seed --prefix server
```

4. Start backend (`http://localhost:5000`) and frontend (`http://localhost:5173`) in separate terminals:

```sh
npm run dev --prefix server
npm run dev --prefix client
```

---

## Demo Data

The seed generator (`server/scripts/seed-generator.js`) creates 24 users, 8 projects, 500 issues, 1,200 comments, and 3,000 activities over a 180-day window (defaulting to the current date, or deterministic with `--date=YYYY-MM-DD`).

- **Existing-User Remapping:** Pre-existing users matched by normalized email retain their `_id`, password, and profile; all seeded projects, issues, comments, and activities remap to the persisted IDs.
- **Idempotency & Recovery:** `SeedManifest` tracks seed-owned records and expected counts across collections, recovering partial seeds non-destructively and aborting safely on unrelated project-key collisions.
- **Safe Reset & Dry Run:**
  ```sh
  node server/scripts/seed.js --reset --dry-run
  npm run seed:reset --prefix server -- --confirm
  ```
- **Isolated Demo Credentials (local development only):** `owner@devtrack.local` / `DemoPass123!` (created only when seeding).

See [docs/data-generation.md](docs/data-generation.md) for full details.

---

## API Documentation

- **Base URL:** `/api/v1` (proxied in dev from `http://localhost:5173/api/v1` to `http://127.0.0.1:5000`)
- **Postman Collection:** [postman/DevTrack.postman_collection.json](postman/DevTrack.postman_collection.json)
- **Full Contract:** [docs/api-documentation.md](docs/api-documentation.md)

| Area                  | Endpoints                                                                                                                                                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health                | `GET /health`, `GET /ready`                                                                                                                                                                                                              |
| Auth                  | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/me`, `POST /auth/logout`                                                                                                                                         |
| Projects              | `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `PATCH /projects/:id/archive`, `POST /projects/:id/members`, `DELETE /projects/:id/members/:userId`, `GET /projects/:id/activity`                         |
| Issues & Comments     | `GET /issues`, `POST /issues`, `GET /issues/:id`, `PATCH /issues/:id`, `PATCH /issues/:id/status`, `PATCH /issues/:id/assign`, `DELETE /issues/:id`, `GET /issues/:id/activity`, `GET/POST /issues/:id/comments`, `DELETE /comments/:id` |
| Dashboard & Analytics | `GET /dashboard/stats`, `GET /dashboard/activity`, `GET /analytics`                                                                                                                                                                      |
| Data Center           | `GET /data/summary`, `POST /data/import/preview`, `POST /data/import`, `GET /data/export`                                                                                                                                                |

All responses use `{ success, message, data }` (with `errors` array on validation errors) and never expose stack traces, database credentials, or JWT secrets.

---

## Testing & Quality Checks

```sh
npm run lint --prefix server
npm run format:check --prefix server
npm run lint --prefix client
npm run format:check --prefix client
npm test --prefix server
npm test --prefix client
npm run build --prefix client
```

Latest verified local execution results:

- **Server lint & format:** `eslint .` (`0` errors) and `prettier --check .` passed.
- **Client lint & format:** `eslint .` (`0` errors, `3` existing `react-refresh/only-export-components` warnings) and `prettier --check .` passed.
- **Client unit/component tests (`vitest run`):** `3` test files (`auth.test.jsx`, `issues.test.jsx`, `kanban.test.jsx`), `12/12` tests passed.
- **Client production build (`vite build`):** succeeded (`501.86 kB` main entry chunk, `159.48 kB` gzip; route-level chunks split).
- **Server integration tests (`vitest run`):** `4` test files (`foundation.test.js`, `tracking.test.js`, `analytics-data.test.js`, `remediation.test.js`) against isolated `MongoMemoryReplSet` instances.

---

## AI Development Experience — Code0

During the development of **DevTrack**, I used **Code0**, an AI-native engineering workspace developed by Frigga Cloud, to assist with codebase understanding, software architecture analysis, security auditing, database integrity, debugging, and quality assurance.

Code0 helped me navigate the MERN codebase, understand relationships between frontend and backend modules, identify potential defects, evaluate implementation approaches, and prepare regression testing strategies.

The development approach focused on using AI as an engineering assistant while maintaining developer responsibility for implementation decisions, code review, testing, and validation.

### Development Workflow

```mermaid
flowchart LR
    A[Identify Problem] --> B[Code0 Analysis]
    B --> C[Review Findings]
    C --> D[Implement Improvements]
    D --> E[Testing and Validation]
    E --> F[Documentation]
    E -->|Defect Identified| B
```

### Code0 Development Activities

| Activity | Development Task                        | Code0 Contribution                                                   |
| -------- | --------------------------------------- | -------------------------------------------------------------------- |
| 01       | Codebase Understanding and Architecture | Architecture analysis, component relationships, configuration review |
| 02       | Security and REST API Audit             | Authentication, authorization, transaction safety and API security   |
| 03       | MongoDB Integration and Data Integrity  | Database relationships, seed integrity and transaction analysis      |
| 04       | Debugging and Refactoring               | Analytics calculation defect identification and correction strategy  |
| 05       | Testing and Quality Assurance           | Test coverage analysis and regression testing recommendations        |

---

### Activity 1 — Codebase Understanding and Architecture Analysis

**Objective**

Understand the complete application architecture and identify opportunities to improve maintainability, configuration consistency, and performance.

**How Code0 Assisted**

Code0 analyzed the DevTrack codebase and examined:

- React frontend architecture.
- Express.js backend architecture.
- REST API communication.
- Route-service-model separation.
- MongoDB schemas and relationships.
- Authentication and authorization workflows.
- React Query state management.
- Middleware and error handling.
- Development and production configuration.

**Key Findings**

- Potential inconsistency between frontend proxy and backend server ports.
- Opportunities for route-level lazy loading.
- Opportunities to improve configuration consistency.
- Transaction management considerations.
- Authentication session lifecycle considerations.

**Development Contribution**

The findings informed the application improvement plan, with an emphasis on preserving the existing architecture, improving configuration reliability, and maintaining clear separation of responsibilities.

**Learning Outcome**

This activity improved my understanding of full-stack application architecture, API communication, component organization, configuration management, and maintainable software design.

---

### Activity 2 — Security and REST API Audit

**Objective**

Identify potential security vulnerabilities and improve the reliability of authentication, authorization, and protected API operations.

**How Code0 Assisted**

Code0 reviewed:

- JWT authentication and session management.
- HttpOnly cookie configuration.
- CSRF protection.
- Password hashing.
- Project membership authorization.
- Input validation.
- API rate limiting.
- CSV import security.
- HTTP request-size restrictions.
- Reverse-proxy configuration.

**Key Findings**

| Finding                                 | Recommended Improvement                   |
| --------------------------------------- | ----------------------------------------- |
| JWT validity after logout               | Server-side session revocation            |
| CSV import authorization race condition | Transactional authorization revalidation  |
| Potential partial CSV persistence       | Atomic MongoDB transactions               |
| JSON parser and CSV size mismatch       | Route-specific request-size configuration |
| Reverse-proxy rate-limiting behavior    | Validated trusted-proxy configuration     |

**Development Contribution**

Code0 provided targeted remediation strategies and regression testing recommendations for authentication, transaction safety, request validation, and deployment security.

The recommendations were incorporated into the consolidated application improvement plan.

**Learning Outcome**

This activity strengthened my understanding of secure REST API development, session lifecycle management, CSRF protection, authorization boundaries, and transactional database operations.

---

### Activity 3 — MongoDB Integration and Data Integrity

**Objective**

Improve the reliability, consistency, and maintainability of MongoDB data operations and application-generated demo datasets.

**How Code0 Assisted**

Code0 examined:

- Mongoose schemas and relationships.
- User, project, issue, comment, and activity references.
- Database seed generation.
- Existing-user handling.
- Seed idempotency.
- Transaction management.
- Database reset behavior.
- Dashboard and analytics aggregation.
- Data filtering and pagination.

**Key Findings**

- Existing demo-user IDs could produce inconsistent references during seed generation.
- Independent database writes could result in partially generated datasets.
- Existing project records alone were insufficient to establish seed completeness.
- Email-domain-based reset operations could affect unrelated accounts.
- Fixed seed reference dates could reduce the relevance of time-based analytics.
- Analytics metrics required consistent filtering and clearly defined reporting populations.

**Recommended Improvements**

- Complete generated-to-persisted user ID mapping.
- Transactional seed persistence.
- Non-destructive partial seed recovery.
- Explicit seed ownership tracking.
- Scoped database reset operations.
- Configurable seed reference dates.
- Referential integrity regression tests.
- Consistent analytics filtering.

**Development Contribution**

The database analysis informed improvements to seed generation, data consistency, transactional operations, and analytics reliability.

**Verification Status**

The initial source-code review was completed. Code0 task lifecycle controls were unavailable in the final assessment environment, so the approved alternative workflow used repository inspection, the existing Vitest suites, Node 24 quality commands, and browser verification.

The backend test suite executed successfully with 29/29 tests under Node 24. Running the seed script against a personal local replica-set database remains a separate manual verification step.

**Learning Outcome**

This activity improved my understanding of MongoDB relationships, database transactions, referential integrity, idempotent operations, and safe database management.

---

### Activity 4 — Debugging and Refactoring

**Objective**

Identify and resolve incorrect business logic affecting analytics calculations.

**Problem Identified**

Code0 identified a potential defect in the reopened-issue rate calculation that could produce a percentage greater than 100%.

The numerator counted reopened issues based on activity events, while the denominator counted issues created within the selected reporting period.

These calculations could represent different issue populations.

**Example Reproduction Scenario**

| Parameter                                         | Value |
| ------------------------------------------------- | ----- |
| Older issues reopened during the reporting period | 2     |
| Issues created within the reporting period        | 1     |
| Eligible newly created issues reopened            | 0     |
| Previously reported calculation                   | 200%  |
| Expected corrected calculation                    | 0%    |

**Root Cause**

The reopened-issue numerator was not consistently restricted to the same filtered issue cohort used by the denominator.

**How Code0 Assisted**

- Traced the analytics calculation through the backend service.
- Identified inconsistent filtering logic.
- Explained the underlying mathematical defect.
- Proposed a consistent issue-cohort calculation.
- Recommended distinct issue counting.
- Identified relevant date-range and authorization considerations.
- Proposed regression test scenarios.

**Correction Strategy**

The proposed calculation restricts reopened issues to the same eligible issue population used by the denominator.

The approach also accounts for:

- Project filters.
- Status filters.
- Priority filters.
- Assignee filters.
- Creation-date boundaries.
- Reopen-event date boundaries.
- Duplicate reopen events.
- Zero-denominator scenarios.

**Regression Test Scenarios**

| Scenario                                              | Expected Result |
| ----------------------------------------------------- | --------------- |
| Older reopened issues outside the eligible cohort     | 0%              |
| Two reopened issues out of ten eligible issues        | 20%             |
| One eligible issue reopened multiple times out of ten | 10%             |
| All eligible issues reopened                          | 100%            |
| No eligible issues                                    | 0%              |

**Development Contribution**

Code0 assisted in identifying the root cause and defining a correction strategy that addresses the calculation itself rather than concealing incorrect results by limiting percentages to 100%.

The expected results above represent regression acceptance criteria, not claimed test execution results.

**Learning Outcome**

This activity strengthened my debugging, analytical reasoning, business-logic validation, and regression testing skills.

---

### Activity 5 — Testing and Quality Assurance

**Objective**

Evaluate existing automated test coverage, identify important testing gaps, and improve application reliability.

**How Code0 Assisted**

Code0 reviewed the existing testing infrastructure, including:

- Vitest.
- Supertest.
- React Testing Library.
- Isolated MongoDB replica-set testing.
- Backend integration tests.
- Frontend component tests.
- Database transaction tests.

**Existing Coverage Reviewed**

- Authentication and session management.
- Project membership and permissions.
- Issue creation and status transitions.
- Concurrent issue-key allocation.
- Filtering and pagination.
- Comments.
- Transaction rollback.
- Seed idempotency.
- Protected frontend routes.
- Form validation.
- Loading, error, and empty states.

**Testing Gaps Identified**

| Testing Area       | Recommended Coverage                                     |
| ------------------ | -------------------------------------------------------- |
| Authentication     | Unauthorized writes and CSRF rejection                   |
| Project management | Creation contract, persisted ownership and validation    |
| Kanban             | Optimistic updates and failed-mutation rollback          |
| Analytics          | Exact metric calculations and date boundaries            |
| REST APIs          | Consistent error responses and sensitive-data protection |
| Database           | Existing-user references and transactional integrity     |

**Development Contribution**

Code0 helped define focused regression testing scenarios and a structured quality assurance plan covering frontend functionality, backend services, database consistency, and security.

**Test Execution Commands**

Backend integration tests:

```sh
npm test --prefix server
```

Frontend component tests:

```sh
npm test --prefix client
```

Production build:

```sh
npm run build --prefix client
```

Test results are recorded separately based on actual command execution.

**Learning Outcome**

This activity improved my understanding of integration testing, component testing, regression testing, error handling, and software quality assurance.

---

### Responsible Use of AI in Development

Code0 was used as an engineering assistant rather than a replacement for software development knowledge.

The development process followed these principles:

- Review AI-generated recommendations before implementation.
- Validate suggestions against the actual source code.
- Preserve existing functionality and architecture.
- Avoid unnecessary dependencies and architectural complexity.
- Protect credentials and sensitive configuration.
- Use isolated databases for destructive testing scenarios.
- Verify business logic through controlled regression scenarios.
- Record only genuine test execution results.
- Maintain transparent documentation of unresolved issues.
- Retain developer responsibility for final implementation decisions.

### Independent Verification

The independent verification process includes:

- Reviewing source-code modifications.
- Running backend integration tests.
- Running frontend component tests.
- Verifying production build output.
- Testing authentication and authorization workflows.
- Comparing MongoDB records with application statistics.
- Validating analytics calculations.
- Reviewing Kanban status transitions.
- Testing CSV import and export functionality.
- Reviewing Git changes before committing.

Verification is considered complete only after the corresponding checks have actually been performed.

### Development Skills Strengthened

Through these Code0-assisted development activities, I developed a deeper understanding of:

- Full-stack MERN application architecture.
- Secure REST API development.
- JWT authentication and authorization.
- MongoDB data modeling.
- Transaction management.
- Database integrity.
- React state management.
- Software debugging and refactoring.
- Business-logic validation.
- Automated regression testing.
- Technical documentation.
- Responsible AI-assisted software engineering.

### Conclusion

Code0 contributed to the development of DevTrack by supporting codebase exploration, identifying potential defects, recommending targeted improvements, and defining structured verification strategies.

The experience demonstrated how AI-assisted engineering can support software development productivity while maintaining an emphasis on code quality, security, reliability, independent understanding, and responsible development practices.

---

## Screenshots

- [Sign-in screen](docs/screenshots/sign-in.png)
- [Overview dashboard](docs/screenshots/overview.png)

Additional screenshots (Projects, Issues, Issue Detail, Kanban, Analytics, Data Center) can be placed in `docs/screenshots/` after manual verification.

---

## Known Limitations & Project Documents

See [docs/known-limitations.md](docs/known-limitations.md) for current limitations (replica-set requirement, legacy pre-`jti` JWT incompatibility, production proxy verification, and E2E scope).

- [Requirements, milestones and acceptance criteria](docs/requirements.md)
- [Architecture and database relationships](docs/architecture.md)
- [Analytics & Data Center](docs/analytics.md)
- [Synthetic data generation](docs/data-generation.md)
- [Proposed API contract](docs/api-documentation.md)
- [Testing strategy](docs/testing.md)
- [Known limitations](docs/known-limitations.md)
- [Code0 usage record](docs/code0-usage.md)
