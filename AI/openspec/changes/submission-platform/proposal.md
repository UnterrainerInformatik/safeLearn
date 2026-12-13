Source: AI/open-proposals.md — **Abgabe-Plattform: Abstraktion, Konfiguration, Token am Server** and **Abgabe automatisch anlegen, Link als Variable**

## Why

Every project, offline test and homework whose work is handed in as a repository costs the teacher a round trip to Classroom 50 today: create the assignment there, copy its accept link, and paste the link into the handout's `REPO_LINK` variable or hand it round. The module already knows everything this takes (course, class, name, due date). Classroom 50 has no server of its own: its state is files in the org's `classroom50` repository, written through the GitHub REST API. So the safeLearn server can create the assignment by itself, without an LLM and without the teacher. This change lays the groundwork for the later backlog entries (roster sync, lock, group submissions, download via MCP). It does that behind a platform abstraction, so another product can replace Classroom 50 later.

## What Changes

- **Submission platform abstraction** in the exam module. A platform declares what it can do: create or update an assignment and give its accept link. Later changes add roster sync, lock, groups and listing submissions. Classroom 50 is the first and only adapter. It talks to the GitHub REST API directly and does not need `gh` on the server.
- **One platform account per instance.** The operator configures the platform and one GitHub token as server secrets, typically a bot account that owns every Classroom 50 org. There is no token UI. Without that configuration, nothing in this change is visible and every project, test and homework behaves exactly as today, with `REPO_LINK` set by hand.
- **Course binding.** A course can name its Classroom 50 org and classroom, for example `2627-WMC` / `4ihif`, in the course's settings and through MCP `update_course`. The server checks on saving that the token can read that classroom. A new class built from last year's does not inherit the binding.
- **Automatic assignment on creation.** Creating a project, an offline test or a homework in a bound course offers "Create assignment in Classroom 50", ticked by default. The server registers the assignment: a slug derived from the name and unique in the classroom, the display name, the due date from the column's date, and an optional template repository. The assignment can be reached by its link only and is not listed. A column created without one can get it later with a button. Later changes to the column's name or date update the assignment's display name and due date; the slug never changes.
- **The link is filled by the module.** While a column has an assignment, `REPO_LINK` in the handouts of its offline test or project is filled with the accept link, read-only like `CLASS`. A value the teacher set before is kept and comes back if the assignment is gone.
- **Homework on the student's page.** Students on the roster see each homework that has an assignment and is not yet due on `/exam/my`, in a section of its own with the accept link. The teacher sees the link in the column's dialog with a copy button.
- **Failures do not block the module.** If GitHub refuses or is unreachable, the column is still created. Its dialog or page shows the failure with the platform's reason and a retry button.
- **MCP**: `create_column` and `create_test` accept the assignment option and a template; `update_course` sets the binding; reading a column or project shows its assignment and link. Deleting a column never deletes the Classroom 50 assignment or any student repository. The confirmation says so.

## Capabilities

### New Capabilities
- `submission-platform`: the platform abstraction, the instance configuration, the course binding, creating and updating an assignment for a project, offline test or homework, its state and retry, `REPO_LINK` filled from the accept link, the homework section on `/exam/my`, and the Classroom 50 adapter's observable rules (slug, due date, link format, unlisted).

### Modified Capabilities
- `mcp-school-year-tools`: `update_course` and reading a course carry the course's binding.
- `mcp-gradebook-tools`: creating a column of kind homework or project takes the assignment option and a template. Reading a column shows its assignment.
- `exam-navigation`: `/exam/my` gets a homework section, shown only while a homework with an assignment is open.

## Impact

- **Database**: new migration with the course binding (`course_platform`: course, org, classroom) and `submission_assignment` (assessment, platform, org, classroom, slug, template, state, error, accept link, timestamps). Both get closed-year triggers. Neither is copied by the year change or the next-class builder.
- **Server**: new `exam/submission-platform/` (registry and interface, `classroom50.js` adapter over the GitHub Contents API with `sha`-checked writes and retry on conflict); hooks in `exam/gradebook.js` (create, rename, date change, delete note), `exam/tests.js` (offline test creation), `exam/projects.js` and `exam/tests.js` (auto variable `REPO_LINK`); `exam/classes.js` (binding); routes for binding, retry and link.
- **Configuration**: new secrets `SUBMISSION_PLATFORM` and `CLASSROOM50_TOKEN` in `.env.template`, `docs-exam-module.md` and the deployment config of both instances. The secureLectures deployment needs its own value.
- **Client**: course settings (binding with check), creation dialogs (checkbox, template), column dialog, test and project page (assignment state, link, retry), `/exam/my` homework section.
- **i18n**: new keys in `i18n/de.json` and `i18n/en.json`.
- **MCP**: tool schemas in `exam/mcp-tools/`, `docs-mcp.md`.
- **Tests**: unit tests against a fake GitHub (no network). Live Classroom 50 is never touched by `npm test`.
- **Docs**: `docs-exam-module.md`, `AI/architecture.md`.
