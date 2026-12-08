Source: AI/exam-module-plan.md, section 10 ("Follow-ups that the database enables": moving preferences and `lastVisitedUrl` out of Keycloak user attributes)

## Why

Under Keycloak a reader's preference block (`config`) and last visited page (`lastVisitedUrl`) live as user attributes of their Keycloak account. That costs a Keycloak account lookup on every rendered page and a full account write (`POST` of the whole attribute set) after every page. It also needs the per-account write chain in `keycloak-middleware.js` so that a late `lastVisitedUrl` write cannot put an old `config` back. The attributes are also lost whenever a federated account is deleted and imported again. The LDAP split of 2026-09-13 showed that this happens (see `keycloak-dead-federation-link-deletes-on-read`). The exam module already gives the instance a database keyed by directory username, so the preferences can move there. On 2026-12-08 Gerald asked for this change.

## What Changes

- When the exam module runs (`EXAM_MODULE=on` and the module started), the reader's preference block and last visited page are stored in the module's database, one row per directory username. Keycloak is no longer read or written for them.
- The first time a username is read and has no row yet, the stored Keycloak attributes `config` and `lastVisitedUrl` are copied into a new row once. No reader loses their settings, and nothing in Keycloak is changed or deleted, so a rollback finds the values as they were on the day of the switch.
- A rendered page under the database store causes no identity-provider lookup for preferences. `POST /userattributes` and the remembering of the last visited page become single-row writes.
- `GET /userattributes` answers with the same shape the page reads today (`accessTokenDecoded.config`). The page script does not change.
- Without the module (tier 2, or a module that failed to start), Keycloak stays the store, as today. With `AUTH=none` the cookies stay the store, as today.
- When a leaver's records are removed by the year change, their preference row is removed with them.

## Capabilities

### New Capabilities
- `reader-preference-store`: where a signed-in reader's preference block and last visited page are kept in each operating tier, including the one-time copy from Keycloak, how a failure of the store is settled, and the requirement that the database store adds no identity-provider lookup.

### Modified Capabilities
- `school-year-change`: "Data of students who have left is kept for the retention period, then removed" also removes the leaver's preference row. It is not a record of their schooling and is not counted in the report.

## Impact

- Database: a new migration (`032-reader-preference.sql`) with the table `reader_preference`.
- Server: `exam/` gains a preference store (read, write, remember last visited, copy from Keycloak) and hands it to `app.js` in the result of `init()`. `app.js` uses it in place of `keycloakIdentity.preferences` when the module is active. `permission-context.js` reads the account's preferences through the active store instead of calling `fetchAccount` directly. `exam/retention.js` deletes the row with the student. `keycloak-middleware.js` keeps `fetchAccount`/`setUserAttribute` for the Keycloak store and the one-time copy.
- No change to the page script, the MCP endpoint (fixed preferences stay as they are) or the anonymous cookie store.
- Tests: harness runs with the module now keep preferences in the run's own database instead of the shared demo accounts' Keycloak attributes. Lookup-count checks (`test/checks/permissions.js`, `test/checks/search.js`) need expectations for both stores.
- Docs: `docs-exam-module.md` and `AI/architecture.md` (where the preferences live), `AI/exam-module-plan.md` section 10 (the follow-up is done).
