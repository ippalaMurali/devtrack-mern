# Architecture and data model

## 2. Technical architecture and technology choices

Deploy one React client, one Express application and one MongoDB database. In development, Vite proxies /api/v1 to Express. Prefer the same public origin in production, with /api forwarded to Express or the built client served by Express. This keeps the browser's cookie and request-origin behavior consistent.

| Technology | Responsibility and reason |
|---|---|
| React, Vite, React Router | Build reusable views, run the local development server and support direct navigation to individual issues. |
| Tailwind CSS, CSS variables, Lucide | Share the specified colors, spacing, focus styles and icons across forms, cards and navigation. Use short CSS transitions with reduced-motion support. |
| Axios, TanStack Query, React Context | Axios sends credentialed API requests. Query owns lists, detail caches and mutation rollback. Context exposes the current user and session actions. Clear private query data on logout or account change. |
| React Hook Form, Zod | Connect accessible field errors to forms. Enforce authoritative field and query schemas again at the API. |
| dnd-kit, Recharts | Support board movement and display scoped issue distributions. Include text counts and a status selector. |
| Node.js, Express | Run a single JavaScript backend. Routes select middleware, controllers translate HTTP, services enforce business rules and Mongoose models persist changes. |
| MongoDB, Mongoose | Store issues and comments independently, enforce unique keys and aggregate authorized dashboard data. |
| JWT, bcrypt, cookie-parser | Hash passwords and support short-lived signed sessions in HttpOnly cookies. Logout clears the cookie. A copied JWT can remain valid until expiry under the proposed stateless design. |
| Helmet, CORS, express-rate-limit, dotenv, Pino | Set headers, restrict browser origins, bound request rates, validate configuration and record diagnostic events with credential redaction. |
| Vitest, Testing Library, Supertest, Postman | Exercise business rules, accessible UI behavior, real HTTP middleware and the two-account demo. |
| GitHub Actions, Atlas, Render/Vercel | Run reproducible checks, host MongoDB and serve the API and client after the local workflows pass. |

Request example: when a developer moves an issue, the client updates its board cache, then submits a status change. Express validates the session, origin, input and current project membership. The service writes the transition and its activity entry together using a MongoDB transaction. The client refreshes related queries on success or restores its cached state on failure. Use a replica set for development and integration tests that exercise transactions.


## 3. Database relationship design

| Collection | Main fields and relationships | Constraints / indexes |
|---|---|---|
| User | name, email, passwordHash, optional avatarUrl, timestamps | Unique normalized email. Exclude passwordHash from ordinary queries. |
| Project | name, immutable key, description, owner → User, members with user reference and role, status, issueSequence, timestamps | Unique uppercase key. Index owner and members.user for access queries. Store owner once on the project. Reject duplicate membership. |
| Issue | issueKey, project → Project, reporter and optional assignee → User, title, description, type, priority, status, labels, dueDate, resolvedAt, timestamps | Unique issueKey. Index (project,status), (project,priority), (assignee,status). |
| Comment | issue → Issue, author → User, content, timestamps | Index (issue,createdAt). Resolve access via the parent issue. |
| Activity | project → Project, optional issue → Issue, actor → User, action, allowlisted changes, createdAt | Index (project,createdAt) and (issue,createdAt). Persist minimal change data. |

Allocate each issue number with an atomic increment on its project. Format 1 as DEV-001 and preserve the full number after 999. Gaps are acceptable. An issue's project, key and reporter are immutable. Removing a member clears their active assignments and preserves authorship. Coordinate removal and assignment against the same project revision to prevent stale concurrent assignments. On issue deletion, remove its comments and issue timeline in the same transaction and keep a project-level deletion event containing the key. A required history-write failure aborts its mutation and yields a retryable service error.

Types: bug, feature, task, improvement. Priorities: critical, high, medium, low. Statuses: open, in_progress, resolved, closed. Allow reopening. Set resolvedAt on entry into either completed state, preserve it between completed states and clear it on reopening.


## 8. Proposed repository layout

Create directories when they acquire a real file.

```text
devtrack-mern/
  client/
    src/{components,features,layouts,pages,routes,services,context,styles,tests}/
    src/{App.jsx,main.jsx}
    vite.config.js, package.json, package-lock.json, .env.example
  server/
    src/{config,controllers,models,routes,middleware,services,validators,utils,constants}/
    src/{app.js,server.js}
    tests/, scripts/, package.json, package-lock.json, .env.example
  docs/
    requirements.md, architecture.md, api-documentation.md
    testing.md, code0-usage.md, known-limitations.md, screenshots/
  postman/
  .github/workflows/ci.yml
  README.md, .gitignore, .prettierrc, LICENSE (after license selection)
```

Keep app construction separate from starting the HTTP listener so that Supertest can use the same app as production. The server environment example will define NODE_ENV, PORT, MONGODB_URI, JWT_SECRET, JWT_EXPIRES_IN and CLIENT_URL. Client configuration requires only VITE_API_URL=/api/v1. Git must ignore actual secrets and local environment files.
