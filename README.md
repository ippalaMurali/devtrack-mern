# DevTrack

**Track smarter. Resolve faster. Ship confidently.**

DevTrack is a full-stack MERN issue tracking and bug management platform built for the Frigga Cloud Software Developer technical assessment. It provides project management, membership-scoped issue tracking, Kanban workflows, comments, activity history, and live dashboard analytics.

## Core features

- **Authentication & Security:** Cookie-based JWT sessions (`HttpOnly`), CSRF token enforcement, `bcrypt` password hashing, Helmet headers, CORS origin restriction, and rate limiting.
- **Projects & Membership:** Create, edit, and archive projects; add/remove team members by email with owner/member authorization.
- **Issues & Kanban:** Full issue CRUD, atomic `KEY-001` sequence generation, search/filtering/sorting/pagination, drag-and-drop Kanban board (`@dnd-kit/core`) with optimistic updates and keyboard-accessible status controls.
- **Collaboration & Analytics:** Issue comments, project/issue activity timelines, and live MongoDB-aggregated dashboard KPIs and Recharts visualizations.

## Architecture

```mermaid
flowchart LR
  UI["React + Vite Client"] -->|Axios + Cookies + CSRF| API["Express.js REST API (/api/v1)"]
  API --> MW["Auth, CSRF, Zod Validation, Rate Limit"]
  MW --> SVC["Service Layer & Dashboard Aggregations"]
  SVC --> DB[("MongoDB Replica Set (Mongoose)")]
```

## Local setup

Use Node.js 24 and npm. From the `devtrack-mern` directory:

```sh
npm ci --prefix client
npm ci --prefix server
```

1. Copy `server/.env.example` to `server/.env` and supply a development MongoDB replica-set URI (`MONGODB_URI`), a random `JWT_SECRET` (at least 32 characters), and `CLIENT_URL=http://localhost:5173`.
2. Copy `client/.env.example` to `client/.env` (`VITE_API_URL=/api/v1`).
3. Optional development seed data (refuses to run when `NODE_ENV=production`):

```sh
npm run seed --prefix server
```

4. Start the backend and frontend in separate terminals:

```sh
npm run dev --prefix server
npm run dev --prefix client
```

Open the URL printed by Vite (`http://localhost:5173`). Vite proxies `/api/v1` to `http://127.0.0.1:5000`.

## Quality checks & actual test results

```sh
npm run lint --prefix client
npm run lint --prefix server
npm run format:check --prefix client
npm run format:check --prefix server
npm test --prefix client
npm test --prefix server
npm run build --prefix client
```

Latest verified local execution results:

- **Server lint & format:** `eslint .` (`0` errors) and `prettier --check .` passed.
- **Server integration tests (`vitest run`):** `2` test files passed, `19/19` tests passed (`foundation.test.js` and `tracking.test.js` against an isolated `MongoMemoryReplSet`).
- **Client lint & format:** `eslint .` (`0` errors, `3` `react-refresh/only-export-components` warnings) and `prettier --check .` passed.
- **Client unit/component tests (`vitest run`):** `2` test files passed, `10/10` tests passed (`auth.test.jsx` and `issues.test.jsx`).
- **Client production build (`vite build`):** succeeded.

## CI/CD

Automated quality checks are configured in [ci.yml](.github/workflows/ci.yml) for pushes and pull requests to `main`.

## Screenshots

![DevTrack sign-in](docs/screenshots/sign-in.png)

![Overview for a new account](docs/screenshots/overview.png)

## Project documents

- [Requirements, milestones and acceptance criteria](docs/requirements.md)
- [Architecture and database relationships](docs/architecture.md)
- [Proposed API contract](docs/api-documentation.md)
- [Testing strategy](docs/testing.md)
- [Known limitations](docs/known-limitations.md)
- [Code0 usage record](docs/code0-usage.md)
- [Postman collection](postman/DevTrack.postman_collection.json)
