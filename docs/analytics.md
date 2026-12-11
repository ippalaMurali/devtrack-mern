# Advanced Analytics & Data Center

## Analytics Endpoint & Authorization
- **Endpoint:** `GET /api/v1/analytics`
- **Filters:** `dateFrom`, `dateTo`, `project`, `priority`, `status`, `assignee` (`me` or `ObjectId`).
- **Authorization:** `projectIds(req.user._id)` is resolved before any MongoDB aggregation `$match` stage executes. If a user passes a `project` ID they do not own or belong to, the scoped project list is empty and zeroed metrics are returned—preventing cross-project data leakage.

## Metric Definitions
- **Resolution Percentage:** `((resolved + closed) / totalIssues) * 100` (returns `0` when `totalIssues === 0`).
- **Mean Time to Resolution (MTTR):** Average of `(resolvedAt - createdAt)` in hours across issues with a non-null `resolvedAt`.
- **Overdue Active Issues:** Issues with `status` in `['open', 'in_progress']` and `dueDate < startOfTodayUTC`.
- **Issue Aging:** Active issues (`open` / `in_progress`) bucketed via `$bucket` into `< 7 days`, `7–14 days`, `15–30 days`, and `> 30 days` based on `now - createdAt`.
- **Reopened Issue Rate:** Distinct issues with an `Activity` record where `action === 'status_changed'` and `changes` contains `before: 'resolved' | 'closed'` and `after: 'open' | 'in_progress'`, divided by `totalIssues` (`* 100`).
- **Developer Workload:** `$group` by `assignee` + `$lookup` on `users` counting `total`, `open` (`open` + `in_progress`), `resolved` (`resolved` + `closed`), and `critical`.
- **Project Health Score (0–100):** Weighted score per project:
  `round(resolutionRate * 0.60 + (100 - overdueRate) * 0.25 + (100 - criticalOpenRate) * 0.15)`.
- **Backlog Growth:** Cumulative `created - resolved` per day across the selected date range.
- **Activity Heatmap:** Daily `Activity` event counts grouped via `$dateToString`.

## Data Center Security Controls
- **CSV Import (`POST /api/v1/data/import/preview`, `POST /api/v1/data/import`):**
  - Enforces a `512 KB` payload limit and `250` rows per upload.
  - Validates every row with Zod (`title`, `type`, `priority`, `status`, `description`, `dueDate`).
  - Detects both in-database and in-CSV duplicate titles.
  - Verifies project membership before preview or commit.
- **Authorized Export (`GET /api/v1/data/export?format=csv|json`):**
  - Scoped strictly to `projectIds(req.user._id)`.
  - Sanitizes CSV cells against spreadsheet formula injection by prefixing values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.
