# Known Limitations

1. **MongoDB Replica Set Requirement:** Issue creation, CSV import, activity logging, and database seeding rely on multi-document MongoDB transactions. Local development requires a MongoDB replica set (or Atlas cluster); standalone `mongod` instances without `--replSet` are rejected at startup with an actionable error.
2. **Legacy Pre-Revocation JWTs:** Introducing `jti` session tracking in `Session` means any JWT issued prior to this change (without a `jti` claim) is rejected with `401 Invalid session` and requires signing in again.
3. **Issue Sequence Gaps on Deletion:** Failed transactions roll back `Project.issueSequence`, but deleting an existing issue intentionally leaves its historical `KEY-###` sequence unused so keys are never reused.
4. **In-App Member Addition Only:** Project owners add existing registered users by email. Automated email invitations and password reset emails are not implemented.
5. **Reverse Proxy Production Verification:** `TRUST_PROXY` configuration validation and Express `trust proxy` wiring are unit-tested, but real multi-hop reverse proxy IP forwarding (`X-Forwarded-For`) requires verification in the target deployment environment.
6. **Test Coverage Scope:** Backend tests run against an isolated `MongoMemoryReplSet`, and frontend tests run in `jsdom` with mocked HTTP responses; automated Playwright browser E2E tests are not included.
7. **Deployment & Manual Verification:** Production deployment (Render/Vercel/Atlas), live application screenshots for new pages, and personal manual end-to-end verification remain to be completed by the repository owner.
