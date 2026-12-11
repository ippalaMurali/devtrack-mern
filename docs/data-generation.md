# Synthetic Data Generation

DevTrack includes a deterministic synthetic dataset generator (`server/scripts/seed-generator.js`) powered by `@faker-js/faker` (`faker.seed(20261210)`).

## Dataset Scale
- **24** fictional users (`owner@devtrack.local`, `member@devtrack.local`, and 22 generated engineers)
- **8** projects (`AUTH`, `PORTAL`, `DEPLOY`, `BILLING`, `NOTIFY`, `SEARCH`, `MOBILE`, `OBS`)
- **500** issues distributed across the 8 projects
- **1,200** technical comments
- **3,000** activity records (including `issue_created`, `status_changed`, `priority_changed`, `assignee_changed`, `comment_added`, and reopened transitions)
- **180 days** of historical engineering activity

## Integrity Guarantees
- **Project Membership:** Every issue's `reporter` and `assignee`, every comment's `author`, and every activity's `actor` belong to that project's `owner` or `members`.
- **Chronological Consistency:** `issue.createdAt` falls within `[now - 180d, now]`; `resolvedAt >= createdAt` for resolved/closed issues; `updatedAt >= createdAt`; comments and activities fall within `[issue.createdAt, issue.updatedAt]`.
- **Production Safety:** `server/scripts/seed.js` refuses to run if `NODE_ENV === 'production'`.

## Commands
Run from `devtrack-mern/`:

- **Idempotent Seed:**
  ```sh
  npm run seed --prefix server
  ```
  Checks whether the 8 synthetic project keys already exist and skips insertion if present.
- **Confirmed Destructive Reset:**
  ```sh
  npm run seed:reset --prefix server -- --confirm
  ```
  Requires `--confirm` (or `SEED_RESET_CONFIRM=yes`), clears the target development/demo collections, and re-seeds the full dataset.
- **Isolated Demo Database:**
  Pass `--demo` (or set `SEED_MONGODB_URI`) to target `devtrack_demo` instead of the default development database:
  ```sh
  node server/scripts/seed.js --demo --reset --confirm
  ```
