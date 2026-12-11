# Synthetic Data Generation

DevTrack includes a deterministic synthetic dataset generator (`server/scripts/seed-generator.js`) powered by `@faker-js/faker` (`faker.seed(20261210)`).

## Dataset Scale
- **24** fictional users (`owner@devtrack.local`, `member@devtrack.local`, and 22 generated engineers)
- **8** projects (`AUTH`, `ECOM`, `PORT`, `CLOUD`, `PAY`, `MOB`, `DATA`, `DEVOPS`)
- **500** issues distributed across the 8 projects (or compact mode with 2 projects / 16 issues via `--compact`)
- **1,200** technical comments
- **3,000** activity records (including `issue_created`, `status_changed`, `priority_changed`, `assignee_changed`, `comment_added`, and reopened transitions)
- **180 days** of historical engineering activity relative to the reference date (defaults to current date at runtime; deterministic when `--date=YYYY-MM-DD` and `seedValue` are supplied)

## Integrity Guarantees
- **Transaction Readiness:** Seed persistence runs inside a multi-document MongoDB transaction and verifies replica-set or `mongos` support via `ensureTransactionSupport()`.
- **Existing-User ID Remapping:** Existing accounts matched by normalized email preserve their `_id`, password hash, and profile; all generated project owners, members, issue reporters/assignees, comment authors, and activity actors are remapped to the persisted user IDs before insertion.
- **Manifest-Scoped Ownership & Safe Recovery:** A `SeedManifest` record tracks `ownedUserIds`, `reusedUserIds`, `ownedProjectIds`, and `expectedCounts`. Repeated runs verify completeness across all collections, recover partial seed states non-destructively, and abort on project-key collisions with unrelated projects.
- **Safe Reset Scope:** `--reset` deletes only records positively owned by `SeedManifest`, preserving reused pre-existing accounts and unrelated user projects. Legacy databases without a manifest abort safely instead of deleting by email domain.
- **Production Safety:** `server/scripts/seed.js` refuses to run if `NODE_ENV === 'production'`.

## Commands
Run from `devtrack-mern/`:

- **Idempotent Seed:**
  ```sh
  npm run seed --prefix server
  ```
- **Verify Dataset:**
  ```sh
  npm run seed:verify --prefix server
  ```
- **Dry-Run Reset (Preview Affected Counts):**
  ```sh
  node server/scripts/seed.js --reset --dry-run
  ```
- **Confirmed Safe Reset:**
  ```sh
  npm run seed:reset --prefix server -- --confirm
  ```
- **Isolated Demo Database & Custom Reference Date:**
  ```sh
  node server/scripts/seed.js --demo --date=2026-12-10 --reset --confirm
  ```
