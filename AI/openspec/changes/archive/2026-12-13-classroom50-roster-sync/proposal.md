Source: AI/open-proposals.md — **Roster aus safeLearn nach Classroom 50 abgleichen**

## Why

A Classroom 50 roster is kept by hand today. Gerald invites every student, then corrects the roster until each row carries the right person. All of 2627-WMC's rosters are correct right now for exactly that reason. The module already knows who attends a class (the safeLearn roster, from Keycloak) and has a token that owns every Classroom 50 org (`submission-platform`). So the server can keep the classroom's roster in step by itself. A student added in safeLearn gets the invitation, and every row carries the student's name. `download-classroom` then no longer meets `NO NAME IN ROSTER`, and the group submissions entry gets a reliable GitHub account ↔ safeLearn student mapping to build on.

The live rosters show that no single field can serve as the key (counts only, read 2026-12-13). Three classrooms carry the school mail on almost every row but hardly any names. Four carry names on almost every row but no mail. The mails also come in mixed case and in one case as an `onmicrosoft.com` alias. The first sync therefore has to link the rows that exist, and from then on the link holds by GitHub's immutable account id. Because the rosters are correct now, that first sync is also the test: it must link every student and propose no change other than filling in what is missing.

## What Changes

- **Account link per student.** The server records which GitHub account (immutable id, current login) belongs to which safeLearn student. The record is per instance, not per classroom, so a student linked once is recognized in every later classroom and org.
- **Sync plan with preview.** In a bound course, "Sync with Classroom 50" compares the course's roster with the classroom's `roster.csv` and shows a plan before anything is written. The plan covers: rows to link (by e-mail, case ignored, then by first and last name), students to invite, names and school mail to fill in, accepted invitations to record, expired invitations to send again, and what needs the teacher (ambiguous or unmatched rows). The teacher can pick the student for an unmatched row and untick any line.
- **Invitation by e-mail as Classroom 50 does it.** A missing student is invited to the org through their school address, which works without a GitHub account. The invitation is recorded the way the Classroom 50 web app and `gh teacher roster invite` record it (pending row, invite team), so all three tools see it as pending. An accepted invitation is folded into its row and linked.
- **Never removes.** A student in the classroom who is no longer on the safeLearn roster is only shown ("no longer in the roster"). Removing them stays a manual step in Classroom 50. Rows of staff and rows the server cannot match are never changed.
- **Automatic after the first sync.** Once a course's first sync was confirmed, the server syncs that course by itself whenever its class's roster changes (a student added), and when a teacher opens the course's platform panel. An automatic run invites and fills in, but never links a row by name or resends an expired invitation. Anything that needs a decision waits for the next sync with preview.
- **State the teacher sees.** The course's platform panel shows when it last synced, how many students are linked, invited (pending/expired) or missing, and the last error with a retry. Failures never block a roster change in safeLearn.
- **MCP**: a tool returns the sync plan of a course and applies it on request, with the same rules and the browser's checks.

## Capabilities

### New Capabilities
- `submission-roster`: the account link between platform accounts and safeLearn students, the sync plan (link, invite, fill in, fold accepted, resend, leave alone), its preview and confirmation, automatic syncs after the first, the never-remove rule, invitation states, failure handling, rights, and the MCP tool. Classroom 50 is the only adapter; the capability is offered only while the platform declares it.

### Modified Capabilities
- `submission-platform`: the platform seam gains the `roster` capability, and the Classroom 50 adapter writes `roster.csv` and sends org invitations by e-mail with the same file and team conventions it already follows for `assignments.json`.

## Impact

- **Database**: new migration with `platform_account` (platform, student username, account id, login, linked at/by, how linked) and `course_roster_sync` (course, first sync confirmed at, last run, last result, last error). Closed-year triggers on the per-course table. The account link has no year and survives the year change.
- **Server**: `exam/submission-platform/classroom50.js` gains reading and writing of `roster.csv` (CSV round-trip of unknown columns, formula escaping as Classroom 50 does), org invitations by e-mail with the invite team, folding of accepted invitations. New `exam/roster-sync.js` builds and applies the plan. Hook in `exam/classes.js` (roster change ⇒ automatic sync of bound courses). The school mail comes from the directory service (`heldDirectoryPeople`).
- **Token**: the bot account must be org owner (it already is). The invitation sends GitHub's mail in the bot's name.
- **Client**: course settings get the sync panel with plan dialog. Roster pages show a student's link state.
- **i18n**: keys under `exam.submission.roster.*` in `i18n/de.json` and `i18n/en.json`.
- **MCP**: new tool in `exam/mcp-tools/submission.js`, `docs-mcp.md`, `/ai`.
- **Tests**: unit and route tests against `test/fake-github.js`, extended with teams, org invitations and `roster.csv`. Live Classroom 50 is never touched by `npm test`. Before rollout, a read-only dry run against 2627-WMC is expected to link every student.
- **Docs**: `docs-exam-module.md`, `AI/architecture.md`.
