## 1. Contract from the Classroom 50 sources

- [ ] 1.1 Pin the upstream commit of foundation50/classroom50 and vendor `cli/shared/testdata/{invite_vectors,roster_row_cases,roster_header_cases,team_description_cases}.json` under `test/fixtures/classroom50/` with a README naming commit and date
- [ ] 1.2 Read `roster invite`, `roster sync`, `configrepo/invite_team.go`, `students_csv.go` and the web app's roster sync-on-open (`rosterMetadataMerge.ts` and its callers); record in design.md (D2) every API call, its order, the commit message of each roster write, and whether the web app's sync overwrites non-empty names or e-mails (Open Question 2)

## 2. Data

- [ ] 2.1 Add `exam/migrations/036-submission-roster.sql`: `platform_account` and `course_roster_sync` as in D3; closed-year triggers on `course_roster_sync` only
- [ ] 2.2 Migration test: existing courses have no sync row, a link survives the year change and course deletion, closed-year writes to `course_roster_sync` refused, a GitHub id and a student each linked at most once per platform

## 3. Classroom 50 roster adapter

- [ ] 3.1 New `exam/submission-platform/classroom50-roster.js`: CSV parse/stringify ported from Classroom 50 (canonical header, extra columns round-trip, formula guard, keep rule, staff roles), passing every vendored row and header vector
- [ ] 3.2 Invite team: name hash, provisional description, secret before the e-mail, record bytes, hash check on read; passing `invite_vectors` and `team_description_cases`
- [ ] 3.3 Adapter methods (D1): `readRoster`, `pendingInvitations` (live, failed, invite teams with members), `writeRoster` with `sha` and retry, `inviteByEmail` (team, `POST /orgs/{org}/invitations` with both team ids, dismiss failed record); `active: false` and unparseable files refused; `roster` added to `capabilities`
- [ ] 3.4 Extend `test/fake-github.js`: teams with members and descriptions, org invitations (live, failed, accept), `roster.csv` in the config repo
- [ ] 3.5 Adapter tests against the fake: round trip leaves untouched rows byte-identical, concurrent write keeps both, invite then accept then fold deletes the team after the roster commit, tampered team description is left standing, archived classroom refused, token never in an error

## 4. Plan and apply

- [ ] 4.1 New `exam/roster-sync.js` `buildPlan(course)` with matching as in D4 (linked id, e-mail, names in either order with normalisation, pending rows, staff rows ignored) and the groups of the spec; directory addresses from `heldDirectoryPeople()`, refused while the directory is not loaded (D7)
- [ ] 4.2 `applyPlan(course, planId, untick, picks)` as in D5: rebuild, apply unchanged lines only, links, one roster write, invitations, team cleanup; changed lines reported back
- [ ] 4.3 Link removal by a teacher of a course whose plan shows the link; `login` refreshed when an id shows up with a new login
- [ ] 4.4 Plan tests with fixtures shaped like 2627-WMC (e-mail-only classroom with mixed case, names-only classroom, swapped names, an `onmicrosoft.com` alias, duplicate names, a staff row, a pending row, a leaver, a GitHub id linked to someone else): expected groups per spec scenario; "a correct roster" yields no Invite, Needs you or No longer in the roster

## 5. Automatic runs

- [ ] 5.1 Hook roster add/remove/re-add in `exam/classes.js`: queue one automatic run per bound course with `first_applied_at`, after the commit, serialised per course (D6)
- [ ] 5.2 Panel open triggers an automatic run at most every 5 minutes per course
- [ ] 5.3 Automatic apply restricted to links by id, Invite, Fill in and Record accepted; `waiting`, `last_result`, `last_error` stored; a failed run never fails the roster change
- [ ] 5.4 Tests: no run before the first apply, join mid-year invites, GitHub down records the error and retry invites, name matches and resends never applied automatically, two quick roster changes give one run at a time

## 6. Routes

- [ ] 6.1 `exam/routes-submission.js`: plan (preview), apply, retry, sync state with counts, per-student states for the roster page, remove link; through `classScope`, refused for students and student view; absent without the roster capability or in an unbound course
- [ ] 6.2 Route tests: rights, preview writes nothing to the fake, stale plan id, changed lines reported, closed year refused

## 7. Client

- [ ] 7.1 Course settings: sync panel below the binding (last run, automatic or not, counts, waiting, error with retry, note that invitations come from the bot account)
- [ ] 7.2 Plan dialog: groups with checkboxes (first five ticked), "Needs you" rows with a student picker from the course's roster, "No longer in the roster" without actions, apply and result summary
- [ ] 7.3 Roster page: state column (linked with login, invited, expired, not in the classroom) for teachers of a bound course; remove-link action
- [ ] 7.4 i18n keys under `exam.submission.roster.*` in `i18n/de.json` and `i18n/en.json` (same keys, BabelEdit format)

## 8. MCP

- [ ] 8.1 `sync_roster` in `exam/mcp-tools/submission.js` (D8): plan without `apply`, apply with `planId`, `untick`, `picks`; absent without the roster capability
- [ ] 8.2 MCP tests against the fake; list it on `/ai` (`middlewares/mcp/ai-page.js`) and in `docs-mcp.md`

## 9. Live dry run, verification, docs, rollout

- [ ] 9.1 `tools/roster-sync-dry-run.js` (D9): read-only `buildPlan` for a course or an org/classroom ↔ class pair, prints counts per group only (no names, logins or e-mails)
- [ ] 9.2 Run it with Gerald against 2627-WMC's bound courses, fix matching rules until every student links with no "Needs you", record the counts and the Keycloak e-mail domain count (Open Question 1) in design.md
- [ ] 9.3 Browser check with the fake GitHub: bind a demo course, preview, apply the first sync, add a demo student to the roster ⇒ invitation appears in the fake, accept in the fake ⇒ panel shows linked
- [ ] 9.4 Update `docs-exam-module.md` and `AI/architecture.md` (component map, new tables, outbound calls, invitations by the bot)
- [ ] 9.5 Run the full `npm test` once at the end
- [ ] 9.6 Rollout with Gerald (design, Migration Plan): first sync of one course on htl.dev, check the roster in Classroom 50's web app, then the other bound courses
