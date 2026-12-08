## 1. Database and store

- [ ] 1.1 Migration `exam/migrations/032-reader-preference.sql`: table `reader_preference (username PK, config, last_visited_url, updated_at)` (D2)
- [ ] 1.2 `reader-preferences.js`: export the same-path check, `maxConfigBytes` and the last-visited length limit so both stores share them (D2)
- [ ] 1.3 New `exam/preferences.js`: `account(req)` with row read, one-time copy via `fetchAccount` (`INSERT ... ON CONFLICT DO NOTHING`, re-read), errors propagated as a failed lookup and `SessionEndedError` passed through (D3, D5)
- [ ] 1.4 `exam/preferences.js`: `read` (refresh token, answer `{ accessTokenDecoded: { config }, accountLookups }`), `write` (validate, size bound, update `config` only, `false` on failure), `rememberLastVisited` (same-path check, update `last_visited_url` only, log on failure) (D2, D4, D5)
- [ ] 1.5 `exam/index.js`: put `preferenceStore` in the result of `init()`

## 2. Core wiring

- [ ] 2.1 `permission-context.js`: `registerPreferenceAccount(fn)`; the context calls it instead of `fetchAccount` when registered, under Keycloak only; `applyWrittenAttribute` unchanged (D1)
- [ ] 2.2 `app.js`: when the module is active and the mode is `keycloak`, register the store's `account` and use the store as `preferences` for `/userattributes` and remembering the last visited page (D1)
- [ ] 2.3 Check with grep that nothing else reads `accessTokenDecoded.config`, `attributes.config` or `attributes.lastVisitedUrl` past the store (design risks)

## 3. Retention

- [ ] 3.1 `exam/retention.js`: delete the `reader_preference` rows of the deleted usernames in the same transaction, not counted in the report (D6)

## 4. Docs

- [ ] 4.1 `docs-exam-module.md`: where preferences live with the module, the one-time copy, rollback behaviour
- [ ] 4.2 `AI/architecture.md`: preference storage per tier
- [ ] 4.3 `AI/exam-module-plan.md` section 10: mark the preferences follow-up as done

## 5. Tests

- [ ] 5.1 Server tests: first read copies `config`/`lastVisitedUrl` from a stubbed account and creates the row; a second read does not call the account; an account without attributes yields an empty row and defaults; a failing account lookup creates no row and settles on defaults; the account is never written
- [ ] 5.2 Server tests: a `config` write and a later `lastVisitedUrl` write keep both values; an oversize or non-object block is refused; a foreign-host last visited URL is not stored; a database failure settles on defaults and a failed write answers `false` without a Keycloak write
- [ ] 5.3 Server test (`test/exam-year-change.test.js`): a due leaver's preference row is removed and not counted; a teacher's row stays
- [ ] 5.4 Browser checks: lookup-count expectations in `test/checks/permissions.js` and `test/checks/search.js` hold for the module run (no lookup after the first) and the run without the module (one per page); toggles and "start with last visited page" work in both runs
- [ ] 5.5 Run the affected checks, then the full `npm test` once at the end
