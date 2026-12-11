# Requirements and acceptance criteria

## 1. Requirements specification

The team needs one record of what broke, who owns the fix and how far it has progressed. Projects define the privacy boundary. Each issue belongs to exactly one project.

| User | Workflow | Observable result |
|---|---|---|
| New user | Register, sign in, refresh a protected page, sign out | The browser restores the session on refresh. An expired session returns the user to sign-in. |
| Project owner | Create a project, add an existing user by email, remove a member, archive a project | Members see their project immediately. Removed members lose access on the next request. |
| QA reporter | File a bug with title, description, priority and optional due date | DevTrack assigns a permanent human-readable key and records the reporter. |
| Developer | Open My Issues, inspect the report, change status, comment | The table, board, detail page and activity feed agree after refresh. |
| Team lead | Filter issues and review project health | Counts, distributions and recent activity reflect only accessible records. |

Proposed permissions: owners manage membership and settings. Current owners and members may create, edit, assign, comment on and transition project issues. Only an owner or the issue's reporter with current project access can delete it. Comment authors and project owners can delete comments. Archiving freezes project and issue edits while retaining read access and owner control over membership removal. No email invitation is required.

The interface includes sign-in, registration, overview, projects, issue list, issue details, Kanban, My Issues, settings/profile and error states. Use the brief's dark theme, violet accent, labeled status indicators and visible keyboard focus. On small screens, keep issue title, status and assignee visible, with secondary fields available in details. Every board operation must have a keyboard-accessible status control and failed moves must restore the previous state.


## 5. Prioritized features

1. **First working slice:** register, login, create project, add member, create and assign an issue, update status, refresh and verify persistence. Include authorization tests as each endpoint lands.
2. **Assessment scope:** project editing and archiving, searchable paginated issues, My Issues, accessible Kanban with rollback, scoped analytics, comments, activity, responsive states, profile and logout. Include tests, Code0 evidence and setup documentation in the relevant milestone.
3. **After the core passes:** hosted demonstration and screenshots of verified workflows. Optional enhancements include password change, theme switching, Docker and Playwright automation.


## 6. Milestones and review gates

| Phase | Reviewable output | Exit check |
|---|---|---|
| 1A · Current review | This specification and environment inventory | Approve scope, permissions and data semantics. |
| 1B · Initialize | Git repository, client/server manifests, lockfiles, linting, formatting, environment examples and planning docs | Clean install and lint commands execute. Review before Phase 2. |
| 2 · Backend foundation | Express, configuration, readiness, models, authentication and access helpers | Register/login/me/logout work against an isolated database. |
| 3 · Backend features | Project, member, issue, comment, activity and dashboard APIs | Owner/member/outsider integration suite and Postman workflow succeed. |
| 4 · Frontend foundation | Responsive shell, routing, authentication, session handling | Fresh login and protected-page refresh work. |
| 5 · Core UI | Project management, issue list, detail, My Issues, Kanban and analytics | Two users complete the issue lifecycle. |
| 6 · Verification | Automated results, accessibility checks, regression fixes and actual Code0 records | Critical scenarios below pass with recorded evidence. |
| 7 · Submission | README, CI, security review, screenshots and verified deployment if feasible | Clean clone reproduces the demo. Record actual CI and hosting results. |

Use the Code0 VS Code extension during at least three genuine activities, such as tracing an authorization check, reviewing a schema change, and diagnosing a failing UI test. Record the task, input, observed response, changes accepted or rejected, independent verification and outcome at the time of use. Include dates and related commits where available.


## 10. Acceptance criteria

- A fresh account sees zero-valued metrics and an empty issue list. A valid session survives refresh, and a logged-out browser cannot open protected data.
- A project owner can add an existing registered account. Another project’s users cannot read, mutate, list, count or discover private issues or activity by ID. Removed members immediately lose server-side access.
- Concurrent requests receive distinct issue keys. An assignee must be a current project participant. Only the owner or an authorized reporter can delete an issue. Archived projects retain readable history.
- Search, filters, sorting and pagination compose. A 101-item result with a page size of 100 returns one item on page two, with the same total under both requests.
- Dragging or using the status selector persists the same transition. A failed save restores the old column and announces the error. Activity and issue detail agree after refresh.
- With four accessible issues, one in each status, resolution is 50%. With none it is 0%. Resolved and closed appear separately. An overdue issue has an open or in_progress status and a due date before today; use UTC calendar dates consistently. Proposed default dashboard scope includes archived projects in historical totals.
- The team can reproduce the app from its README, see actual screenshots and test outcomes, and trace at least three real Code0 activities. Review staged and tracked files for secrets before public release.
