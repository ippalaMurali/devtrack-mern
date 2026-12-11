# Known Limitations

1. **Stateless JWT Logout:** Signing out clears the `HttpOnly` session cookie on the client, but because sessions use stateless JWTs without a server-side revocation store, an intercepted token remains valid until its configured `JWT_EXPIRES_IN` expiration (`1h` by default).
2. **MongoDB Replica Set Requirement:** Issue creation and activity logging rely on multi-document MongoDB transactions. Local development requires a MongoDB replica set (or Atlas cluster); standalone `mongod` instances without `--replSet` are not supported.
3. **Issue Sequence Gaps:** `Project.issueSequence` is incremented atomically before inserting an `Issue`. If an issue insert fails validation or aborts after sequence allocation, a gap in `DEV-001`, `DEV-002`, etc. can occur.
4. **In-App Member Addition Only:** Project owners add existing registered users by email. Automated email invitations and password reset emails are not implemented.
5. **Frontend Bundle Chunking:** `vite build` currently emits a single main JS bundle (`~992 kB` unminified / `~297 kB` gzipped) without route-level `React.lazy` splitting.
6. **Test Coverage Scope:** Backend tests run against an isolated `MongoMemoryReplSet`, and frontend tests run in `jsdom` with mocked HTTP responses; automated Playwright browser E2E tests are not included.
7. **Deployment & Code0 Log:** Production deployment (Render/Vercel/Atlas) and genuine Code0 VS Code extension activity entries in `docs/code0-usage.md` are left to be completed by the repository owner.
