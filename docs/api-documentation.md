# API contract

## 4. API contract

All paths below use /api/v1. JSON success responses contain success, message and data. Errors contain success=false, message and optional field/message entries. Collection results use data.items and data.pagination with page, limit, total and totalPages.

| Method and route                                                  | Input / output                                                                                                | Access                                       |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| POST /auth/register                                               | name, email, password, confirmPassword → public user, 201                                                     | Public, rate limited                         |
| POST /auth/login                                                  | email, password → user and session cookie, 200                                                                | Public, rate limited                         |
| GET /auth/me · POST /auth/logout                                  | Current user · clear session cookie                                                                           | Session                                      |
| PATCH /auth/me                                                    | name → updated profile                                                                                        | Self                                         |
| GET /projects · POST /projects                                    | Accessible summaries · name, key, description → project, 201                                                  | Session                                      |
| GET /projects/:id · PATCH /projects/:id                           | Details with members · edit name or description                                                               | Participant · owner                          |
| PATCH /projects/:id/archive                                       | Archive project, repeated call returns archived state                                                         | Owner                                        |
| POST /projects/:id/members · DELETE /projects/:id/members/:userId | Registered email → membership, 201 · remove membership                                                        | Owner                                        |
| GET /issues · POST /issues                                        | Scoped list · project, title, type, priority and optional description, assignee, labels, dueDate → issue, 201 | Participant                                  |
| GET /issues/:id · PATCH /issues/:id                               | Full detail · edit title, type, priority, description, labels, dueDate                                        | Participant                                  |
| PATCH /issues/:id/status · PATCH /issues/:id/assign               | status · assignee user ID or null                                                                             | Participant                                  |
| DELETE /issues/:id                                                | Delete issue and dependent records                                                                            | Owner or current participant who reported it |
| GET /issues/:id/comments · POST /issues/:id/comments              | Paged comments · content → comment, 201                                                                       | Participant                                  |
| DELETE /comments/:id                                              | Delete comment                                                                                                | Author with current access or owner          |
| GET /dashboard/stats · GET /dashboard/activity                    | Scoped metrics · paged recent events                                                                          | Session                                      |
| GET /projects/:id/activity · GET /issues/:id/activity             | Paged events                                                                                                  | Participant                                  |
| GET /health · GET /ready                                          | Process availability · database readiness, 503 if unavailable                                                 | Public, minimal output                       |

Example create request: POST /issues with {"project":"<project-id>","title":"Login spinner persists after timeout","type":"bug","priority":"high"}. The server derives the reporter, initial open status and issue key. Use GET /issues?assignee=me&status=open&page=1&limit=20 for My Issues. Recently created issues use the same list ordered by newest first.

Allowlist search, project, status, priority, assignee, sort, page and limit. Search key/title as bounded literal text (proposed maximum 100 characters). Default page size 20, maximum 100. Sort by allowlisted dates or title with an ID tie-breaker. Apply project scope before counts and pagination. Return 400 for invalid inputs, 401 for missing or expired sessions, 403 for prohibited actions on visible resources, 404 for missing or inaccessible private records, 409 for conflicts, 429 for throttling and generic 500/503 errors for failures.

Validate names (user 2–80, project 3–80), project key (proposed 2–8 uppercase alphanumerics starting with a letter), issue title (5–150), description (up to 5,000), dates, enums, IDs and membership. Validate password confirmation and require at least 8 characters and at most 72 UTF-8 bytes. Use explicit update fields, bounded JSON bodies, text-only rendering and redacted logs. Require a trusted browser origin on state-changing browser requests, including login, and a CSRF token on authenticated mutations. Return the session-bound CSRF token at login and /auth/me. Use Secure cookies in production and a precise origin allowlist.

## Phase 2 usage

Health, readiness and all five auth routes in the table are implemented. Registration returns a public user. Sign in separately to receive the HttpOnly cookie and data.csrfToken. GET /auth/me returns data.user and data.csrfToken. Send the exact configured Origin on every mutation, including requests from Postman. On PATCH /auth/me and POST /auth/logout, also send the session cookie and X-CSRF-Token. PATCH /auth/me accepts only name. Resource access middleware resolves the current project membership and role from MongoDB. Project detail and project activity use this middleware. Mutations repeat authorization inside the transaction.

Logout revokes the current server-side session identifier and expires the browser cookie. Replaying that copied JWT returns 401, while another login session for the same user remains valid. The default JWT lifetime is one hour. Rate limits currently apply per process and client IP; production proxy configuration needs verification before deployment.

## Phase 3 client integration

All project, issue, comment, activity and dashboard endpoints listed above are available. Every write requires the session cookie, matching Origin and X-CSRF-Token. Use a replica set locally or on Atlas.

- Paginated lists return data.items and data.pagination. Issue reads populate project with its key, name and status, and reporter/assignee with their public display names. Mutation responses contain IDs for references. Refresh detail and list queries following a write.
- Issue creation requires project, title, type and priority. dueDate accepts an ISO calendar date (YYYY-MM-DD) or null. Assign with {"assignee":"<participant-id>"} or clear with {"assignee":null}. Use the status endpoint to reopen a resolved or closed issue.
- Project summaries include issueCounts and progress. Dashboard stats include totalProjects, totalIssues, byStatus, byPriority, critical, overdue and resolutionPercentage. Counts include accessible archived projects.
- Use /issues?assignee=me for personal assignments and /issues?sort=-createdAt for recent issues. Search treats punctuation literally. Date and title sorting support ascending and descending directions.
- Archiving prevents ordinary edits while allowing the owner to remove membership. Member removal clears active assignments. Completed issues retain historical assignees; reopening an issue clears the assignee if they have since left.
- Mutations acquire a project document write lock and commit their activity in the same MongoDB transaction. A history-write failure returns a service error and rolls back the change. Serializing writes per project trades throughput for consistency at this team's scale.

## Analytics and Data Center

The current application also exposes:

| Method and route          | Input / output                                                                                                                | Access      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------- |
| GET /analytics            | Date/project/status/priority/assignee filters → scoped metric summaries, trends, workload, health, aging and activity heatmap | Session     |
| GET /data/summary         | Data Center summary and dataset counts                                                                                        | Session     |
| POST /data/import/preview | Project ID and CSV text → validation summary and preview rows                                                                 | Participant |
| POST /data/import         | Project ID and CSV text → committed import counts                                                                             | Participant |
| GET /data/export          | CSV or JSON dataset download selected by query parameters                                                                     | Session     |

CSV import is limited to 250 rows and 512 KB of CSV content. Preview and commit are authorization-scoped; commit rechecks project membership/archive state inside the transaction.
