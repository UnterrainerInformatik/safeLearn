## Context

`submission-platform` (archived 2026-12-13) gave the exam module a platform seam (`exam/submission-platform/`), one instance-wide GitHub token (bot `boterainer`, owner of every Classroom 50 org) and course bindings `{ org, classroom }`. This change adds the platform's second capability, `roster`.

What Classroom 50 does with a roster was read from foundation50/classroom50 at `4c7bf8f` (2026-12-11): `cli/gh-teacher/internal/roster/{invite,sync,roster}.go`, `internal/configrepo/{students_csv,invite_team}.go`, `internal/membership/membership.go`, `web/src/util/rosterCsv.ts`, `cli/shared/contract/contract.go`.

- `roster.csv` has the canonical header `username,first_name,last_name,email,section,github_id,role`. Unknown columns are kept cell by cell. Cells are guarded against CSV formula injection on write and unguarded on read. A row is kept when it has any of `username`, `github_id`, `email`, `first_name`, `last_name`. `role` is `student`, `teacher`, `hta`, `ta` or empty. It is refreshed from the classroom's teams.
- **Invitation by e-mail** (`roster invite`, and the web app's equivalent):
  1. Ensure an invite team `invite-<sha256(classroom \0 lower(email))[:16 hex]>`. The team is secret and holds no teacher. Its description is `{"schema":"classroom50/invite/v1","email":…,"classroom":…}` in Go's `json.Marshal` bytes.
  2. `POST /orgs/{org}/invitations` `{ email, role: "direct_member", team_ids: [classroomTeam.id, inviteTeam.id] }`.
  3. Append a pending row: e-mail only, no `username`, no `github_id`.
  4. Dismiss any failed (expired) invitation for that address.
- **Accepting** makes the account a member of both teams. GitHub then stops listing the address. The invite team is the only record of which address the account came from.
- **`roster sync`**, which the web app also runs when a teacher opens the roster, has two parts:
  - It folds each accepted invite into its pending row (login, id), checking that the description's e-mail hashes back to the team name, then deletes the team (push before delete).
  - It backfills missing `github_id`s from the classroom's own team members (never from a global user lookup). It never removes a row.
- Invitations expire after 7 days. An expired one shows in `GET /orgs/{org}/failed_invitations`.
- `cli/shared/testdata/{invite_vectors,roster_row_cases,roster_header_cases,team_description_cases}.json` pin the web app and the CLI to the same bytes. They can pin this adapter too.

The live rosters of `2627-WMC` (counts only, 2026-12-13) set the matching rules:

| Classroom | Rows | Rows with e-mail | Rows with names | Pending e-mail rows |
|---|---|---|---|---|
| 3bhif | 32 | 25 | 2 | 4 |
| 4ahif | 30 | 27 | 1 | 0 |
| 5bhif | 28 | 26 | 4 | 0 |
| 4bhif | 28 | 0 | 27 | 0 |
| 5ahif | 28 | 0 | 27 | 0 |
| 5chif | 26 | 0 | 25 | 0 |
| 4ihif | 17 | 2 | 15 | 0 |

Every account row has `username` and `github_id`. The e-mail domains are `students.htl-leonding.ac.at` in three spellings (case) and one `htblaleonding.onmicrosoft.com`. Gerald has checked every roster by hand, so they are correct.

safeLearn holds `student (username, given_name, family_name)` and `roster_entry (class_id, username, joined_at, left_at)`. It does not hold e-mail. The directory service holds the school address (`heldDirectoryPeople()`, Keycloak's `email`).

## Goals / Non-Goals

**Goals:**
- The server writes rosters, invite teams and invitations byte for byte as the CLI and the web app would. All three can then run on one classroom side by side, and the web app's own sync on open finishes the server's invitations correctly.
- The first sync proves itself on today's correct rosters. It links every student and proposes nothing beyond filling in blanks.
- After the first sync, keeping the classroom in step needs no click.

**Non-Goals:**
- Removing students, cancelling invitations, or changing team membership other than through the invitation. Leavers are only shown (decided 2026-12-13).
- Groups and teams (`teams.json`), locking, and downloading. Each is its own backlog entry.
- Syncing staff (teachers, TAs) into the classroom.
- Making the GitHub account a login method for safeLearn.

## Decisions

### D1 — `roster` capability on the seam

The adapter's `capabilities` gains `roster` and four methods:
- `readRoster(binding)`: parsed rows, header and `sha`, plus `classroom.json`'s `active` and team.
- `pendingInvitations(binding)`: live and failed invitations by e-mail, and the classroom's invite teams with their members.
- `writeRoster(binding, mutate)`: read, `mutate(rows)`, put with `sha` and retry, as for `assignments.json`.
- `inviteByEmail(binding, email)`: steps 1, 2 and 4 of the protocol above. The row is step 3, written by the caller through `writeRoster`.

`exam/roster-sync.js` builds and applies plans and knows nothing about GitHub. A second platform implements the same four methods.

### D2 — Port the CLI's protocol, pinned by its own test vectors

`exam/submission-platform/classroom50-roster.js` ports the CSV layer and the invite-team protocol:
- the CSV layer: header layout, extra columns, formula guard, keep rule, encoding and line endings;
- the invite-team protocol: name hash, provisional description, secret before e-mail, record bytes, hash check on fold, push before delete.

The repo vendors the four shared vector files under `test/fixtures/classroom50/` with the upstream commit in a README. Unit tests run every vector. A vector that fails means the port is wrong, not the vector. Updating the vendored files is a deliberate step when Classroom 50 changes its contract.

*Alternative*: write the rows and invitations in our own way and let Classroom 50 cope. That was rejected: the web app re-runs its sync on every open and rewrites rows that differ, so any byte drift turns into churn or into invitations it cannot fold.

**The protocol as read (task 1.2, `4c7bf8f`).** `cli/gh-teacher/internal/roster/{invite,sync}.go`, `configrepo/{invite_team,students_csv}.go`, `web/src/domain/students/{inviteRoster,rosterSync,reconcileRoster,inviteRecoveries}.ts`, `web/src/github-core/mutations/inviteTeams.ts`, `web/src/util/{rosterCsv,csv,inviteTeam,goJsonEscape,rosterMetadataMerge}.ts`:

- *Invite by e-mail*, in this order (CLI `sendOneEmailInvite`, web `bulkInviteByEmail`):
  1. `GET /user`: the acting login, to drop it from the team.
  2. `POST /orgs/{org}/teams` `{ name: invite-<hash>, privacy: "secret", description: "classroom50: preparing invite", notification_setting: "notifications_disabled" }`. On 422 the team exists: `GET /orgs/{org}/teams/{name}` adopts it.
  3. If its `privacy` is not `secret`: `PATCH /orgs/{org}/teams/{slug}` `{ privacy: "secret" }`. Refused if it still is not.
  4. `DELETE /orgs/{org}/teams/{slug}/memberships/{actor}` (GitHub adds the creator), then `GET /orgs/{org}/teams/{slug}/members`. Refused if anyone is left.
  5. `PATCH /orgs/{org}/teams/{slug}` `{ privacy: "secret", description: <record> }`. The e-mail is stored only now.
  6. `POST /orgs/{org}/invitations` `{ email, role: "direct_member", team_ids: [classroomTeam.id, inviteTeam.id] }`. If it fails for any reason other than a rate limit, the team is deleted, but only when step 2 created it. A 422 "already invited or a member" counts as skipped.
  7. `DELETE /orgs/{org}/invitations/{id}` for each failed (expired) invitation of the address (`GET /orgs/{org}/failed_invitations`), only after the new one is out.
  8. The pending row `username="", github_id="", first_name, last_name, email=<normalised>, section, role="student"`, appended only if no row carries the address yet. Commit: CLI `[Classroom 50] roster: add invited email to <classroom> (gh teacher roster invite)`, web `Add N invited email(s) to roster: <classroom>`.
- *Fold* (CLI `roster sync`, web `reconcileRoster`, which the roster page and the owner's visit run):
  1. `GET /orgs/{org}/teams` (all pages), filtered to slugs starting with `invite-`.
  2. `GET /orgs/{org}/invitations`: an e-mail invitation still pending maps to its team by the hash. That team is live and is not read.
  3. For each other team: `GET /orgs/{org}/teams/{slug}` and its members. Teams are skipped (`live`) when the record's classroom is another one, when the e-mail does not hash back to the slug, or when the team has more than one member. A team without a member that is older than 24 h and has no pending invitation is deleted as stale (the web does this, read-only passes skip it). One member who is on the classroom's student or staff team is the accepted invitee.
  4. One roster commit: the row carrying the invited e-mail (else the row with the invitee's id, else login) gets `username`, `github_id` and `email`, each **only where blank**. Commit: CLI `[Classroom 50] roster: sync <classroom> with GitHub (gh teacher roster sync)`, web `Sync roster from teams: <classroom>`.
  5. `DELETE /orgs/{org}/teams/{slug}` for each fold the committed roster provably records (identity plus e-mail plus id or login), after the commit.
- *The rest of the web's sync on open*: it appends a row (`username`, `github_id`, `role`) for each team member that no row names by id, login or e-mail. It sets `role` from the teams. It backfills a missing `github_id` from the team's own members, and a login from the id. It **never writes `first_name`, `last_name` or `section`, and never overwrites a non-empty `email`** (Open Question 2: answered, the server's filled-in names stay). `rosterMetadataMerge.ts` belongs to the CSV upload, not the sync; it also only overwrites with non-empty values.
- *Writing the CSV*: header `username,first_name,last_name,email,section,github_id,role` and then the extra columns in file order. Cells are trimmed (except extra cells), the formula guard `'` goes in front of `= + - @ \t \r` on every column but `github_id`, a cell is quoted when it holds `,`, `"`, `\r`, `\n` or a BOM, or starts or ends with a space (Papa 5), lines end in `\n` with a final `\n`, and rows failing the keep rule are dropped. A file with a header problem or a row whose width is off by more than one is refused for rewriting (web `parseRosterForRewrite`).
- *The server's own writes* follow the same order and shapes. Its roster commits read `[Classroom 50] roster: sync <classroom> (safeLearn)`. It writes the pending row before sending the invitation (D5), as the CLI's recovery expects ("a new invitation is being sent; the existing row is kept").

### D3 — Account link table, keyed by GitHub id

Migration `036-submission-roster.sql`:

- `platform_account (platform TEXT, account_id TEXT, username TEXT → student, login TEXT, linked_at, linked_by, linked_via TEXT CHECK IN ('email','name','pick','invite','id'), PRIMARY KEY (platform, account_id), UNIQUE (platform, username))`. It has no year and no closed-year trigger, because a link is a fact about a person. The year change does not touch it.
- `course_roster_sync (course_id PK → course ON DELETE CASCADE, first_applied_at NULL, last_run_at, last_run_kind CHECK IN ('preview','manual','auto'), last_result TEXT JSON (counts), last_error NULL, waiting INTEGER)`. It has closed-year triggers. A course built for a new year starts without a row, because its binding starts empty too.

`login` is refreshed whenever a row's `github_id` is seen with another `username`, because GitHub logins can be renamed. The id is what identifies the account.

### D4 — Matching order and normalisation

For each student row (`role` not a staff role):

1. A `github_id` that is already linked gives that student. A row whose link names a student who is not on the course's roster goes to "No longer in the roster".
2. The e-mail compared to the directory's address of each student on the course's roster: trimmed and lower-cased, local part and domain alike. Exactly one hit is a "Link" with `email`. More than one is "Needs you".
3. Otherwise first and last name, both required. They are compared after lower-casing, NFD with combining marks stripped, `ß` as `ss`, and whitespace runs collapsed. Order is ignored (first/last swapped also matches), because hand-kept rosters swap them. Exactly one hit is a "Link" with `name`. More than one, or none, is "Needs you".
4. A row with neither e-mail nor name and no link is "Needs you" with no candidate.

A pending e-mail row (no account yet) is matched by step 2 only and stands for an invited student, not a link. The `onmicrosoft.com` alias falls through to step 3. A student counts as "missing" only when no row is linked to them, no row matches them in this plan, and no pending row or live invitation carries their address. Only such a student is offered under "Invite". So a student is never invited twice, even by a plan built while the web app also invited them.

### D5 — The plan is a value, applied in one pass

`buildPlan(course)` reads the safeLearn roster (active entries), the directory addresses, the platform's roster and the invitations. It returns `{ lines: [{ id, group, username?, rowKey, before, after }], waiting, readAt }`, where `rowKey` is the row's `github_id`, else its normalised e-mail, else its line. The preview route stores the plan for 15 minutes keyed by course and session. Applying sends the plan id, the unticked line ids and the picks.

`applyPlan` then works in this order:
1. Rebuild the plan from fresh reads.
2. Apply only the lines that still exist with the same `before`. Changed lines go back as "changed since the preview".
3. Record links in the DB.
4. Do all roster changes through one `writeRoster` (fill in, fold, pending rows for the invitations about to be sent).
5. Send the invitations.
6. Delete the folded invite teams.

The pending row is written before the invitation is sent. If the send then fails, the next sync sees a pending row without a live invitation and offers "Resend". That matches how the CLI recovers ("a new invitation is being sent; the existing row is kept").

### D6 — Automatic runs

There are two triggers: a roster change of a class (`exam/classes.js` add, remove or re-add) and opening the sync panel. The class-roster hook finds the class's bound courses whose `first_applied_at` is set and queues one automatic run per course.

Runs are serialised per course, and a queued run replaces any run still waiting. They run after the DB commit, outside any transaction. A run uses `buildPlan` and applies only "Link" lines with `linked_via='id'` (rows already linked by id), "Invite", "Fill in" and "Record accepted". The remaining count goes to `waiting`.

Opening the panel runs at most once per 5 minutes per course. A roster change always runs. That keeps the web app's own sync-on-open and ours from fighting over an accepted invite: both fold the same way, and the loser of the `sha` race rereads and finds nothing left to do.

### D7 — School e-mail from the directory, not stored

The address is read from `heldDirectoryPeople()` at plan time. It is not copied into `student`. It is written into the classroom's roster, because Classroom 50 keys invitations and its own UI on it. A student whom the directory holds no address for is "Needs you" with reason "no school e-mail". If the directory cache is not loaded, the plan is refused with "directory not available yet", and automatic runs record that as their error. A plan built on half the data could invite nobody wrongly, but it would also link nobody by e-mail and fall back to names.

### D8 — UI and MCP

Per the UI-vs-MCP rule, syncing is something a teacher does without an LLM, so it gets UI and MCP:
- **Course settings, below the binding:** the sync panel with state and counts, "Sync with Classroom 50", and the plan dialog with groups, checkboxes and a picker for "Needs you".
- **Roster page:** a column with each student's state and GitHub login, visible only to teachers of a bound course.
- **MCP:** `sync_roster` (`course`, `apply?`, `planId?`, `untick?`, `picks?`) in `exam/mcp-tools/submission.js`. Without `apply` it returns the plan. With `apply` it applies it.

Routes go in `exam/routes-submission.js` through `classScope`.

### D9 — First check against the live classrooms

Before the UI exists, a script (`tools/roster-sync-dry-run.js`) runs `buildPlan` read-only for each of Gerald's bound courses on htl.dev, or for a given org/classroom ↔ class pair. It prints only counts per group. Expected for 2627-WMC: every student row linked, no "Invite" except students really missing, no "Needs you". Every "Needs you" row there points at a matching rule to fix, not at the roster. The script is run with Gerald, and its counts go into this design.

## Risks / Trade-offs

- [GitHub limits org invitations (50 per 24 h on some plans, more for older or paid orgs)] → A plan that invites more than the remaining quota is still allowed. Invitations refused with the rate-limit answer become "failed, retry later" per student, and the panel says why. A new class (~30) fits in one day.
- [The invitation mail comes from the bot account] → GitHub names the inviting account in its mail. The panel and the docs say that students get a mail from `boterainer` for the org. There is no technical fix short of a token per teacher, which `submission-platform` D4 rejected.
- [A wrong name match links the wrong account] → A name match never happens automatically (D6), only in a plan the teacher confirms, and it is shown with both names side by side. A link can be removed, and the next plan rematches.
- [Classroom 50 changes its roster or invite contract] → The vendored vectors and an unknown header shape refuse writes rather than guess. The next vendoring updates both sides deliberately.
- [The web app's sync-on-open and ours run at once] → Both fold identically and every write is `sha`-checked. The loser rereads and has nothing left. Folding deletes the invite team only after the roster commit landed, on both sides.
- [School e-mails are personal data] → They already sit in `roster.csv` today. The server writes only the address the directory holds, never logs it, and the MCP plan returns it only to teachers of the course, as `search_directory` does.

## Migration Plan

1. Deploy with the migration. No course has `first_applied_at`, so nothing runs by itself.
2. Run D9's dry run against 2627-WMC with Gerald, fix matching rules until it is clean, and record the counts.
3. Gerald applies the first sync for one course and checks in Classroom 50's web app that the roster looks unchanged apart from filled-in names and e-mails. Then he does the same for the other bound courses.
4. secureLectures gets the same code by the usual merge. It needs nothing beyond what `submission-platform` configured.

Rollback: removing the env variables hides the capability. Links and sync rows stay in the DB, and the rosters in Classroom 50 stay as written, which is a valid state for its own tools.

## Open Questions

- Whether Keycloak's `email` for students is `@students.htl-leonding.ac.at` for everyone. D9's dry run answers it in counts. If it is not, D7 needs a mapping rule.
- ~~Whether the web app's sync-on-open also refreshes `first_name`/`last_name` from GitHub profiles and would overwrite what the server filled in.~~ Answered by task 1.2: it never writes names or section and only fills a blank e-mail (D2).
