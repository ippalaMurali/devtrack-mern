# Advanced Analytics & Data Center

## Analytics Endpoint & Authorization
- **Endpoint:** `GET /api/v1/analytics`
- **Filters:** `dateFrom`, `dateTo`, `project`, `priority`, `status`, `assignee` (`me` or `ObjectId`).
- **Date Range Validation:** `dateFrom` and `dateTo` must be valid ISO dates with `dateFrom <= dateTo`; invalid ranges return HTTP `400`.
- **Authorization:** `projectIds(req.user._id)` is resolved before any MongoDB aggregation `$match` stage executes. If a user passes a `project` ID they do not own or belong to, the scoped project list is empty and zeroed metrics are returned—preventing cross-project data leakage.

## Metric Definitions
- **Total Issues (Creation Cohort):** Issues matching `project`, `priority`, `status`, `assignee`, and `createdAt` within `[dateFrom, dateTo]`.
- **Resolution Percentage:** `((resolved + closed) / totalIssues) * 100` within the creation cohort (returns `0` when `totalIssues === 0`).
- **Mean Time to Resolution (MTTR):** Average of `(resolvedAt - createdAt)` in hours across cohort issues with a non-null `resolvedAt`.
- **Overdue Active Issues:** Cohort issues with `status` in `['open', 'in_progress']` and `dueDate < startOfTodayUTC`.
- **Issue Aging:** Active cohort issues (`open` / `in_progress`) bucketed via `$bucket` into `< 7 days`, `7–14 days`, `15–30 days`, and `> 30 days` based on `now - createdAt`.
- **Reopened Issue Rate (Cohort-Scoped):** Distinct issues in the same filtered creation cohort (`issueMatch`) that have an `Activity` record within `[dateFrom, dateTo]` where `action === 'status_changed'` and `changes` contains `before: 'resolved' | 'closed'` and `after: 'open' | 'in_progress'`, divided by `totalIssues` (`* 100`). Multiple reopen events on the same issue are counted once, and older issues outside the creation cohort do not inflate the rate above `100%`.
- **Resolution Trend (Event-Based):** Issues matching `project`, `priority`, `status`, and `assignee` whose `resolvedAt` falls within `[dateFrom, dateTo]`, grouped by `resolvedAt` date (includes older issues resolved during the reporting window).
- **Developer Workload:** `$group` by `assignee` + `$lookup` on `users` counting `total`, `open` (`open` + `in_progress`), `resolved` (`resolved` + `closed`), and `critical`.
- **Project Health Score (0–100):** Weighted score per project:
  `round(resolutionRate * 0.60 + (100 - overdueRate) * 0.25 + (100 - criticalOpenRate) * 0.15)`.
- **Backlog Growth:** Cumulative `created - resolved` per day across the selected date range.
- **Activity Heatmap:** Daily `Activity` event counts grouped via `$dateToString`. When issue-specific filters (`priority`, `status`, `assignee`) are active, project-level activities (`issue: null`) are excluded and issue activities are filtered against the matching issue attributes.

## Data Center Security Controls
- **CSV Import (`POST /api/v1/data/import/preview`, `POST /api/v1/data/import`):**
  - Scoped JSON body limit of `768 KB` on import endpoints (ordinary API endpoints retain `32 KB`), with strict `512 KB` (`524,288` UTF-8 bytes) CSV content enforcement and `250` rows per upload.
  - Validates every row with Zod (`title`, `type`, `priority`, `status`, `description`, `dueDate`).
  - Detects both in-database and in-CSV duplicate titles.
  - `commitCsvImport` executes inside a MongoDB transaction with `lockedProject` write-locking, revalidating project membership and archive status inside the transaction and rolling back all sequence increments, issues, and activity records on failure.
- **Authorized Export (`GET /api/v1/data/export?format=csv|json`):**
  - Scoped strictly to `projectIds(req.user._id)`.
  - Sanitizes CSV cells against spreadsheet formula injection by prefixing values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.
