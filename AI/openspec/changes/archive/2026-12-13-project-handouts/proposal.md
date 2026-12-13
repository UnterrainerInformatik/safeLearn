## Why

A project in the gradebook is today only a name, a date, an end-grade column and `+`/`−` columns. Its assignment travels outside the module: as a corpus page the whole class can read, or as a file handed round. Offline tests already solve exactly this for one or two handouts (`exam-handout`): a corpus file chosen as the handout, kept hidden by its own directive, served only to the students it is meant for, with `%%var NAME%%` filled with class, date and the teacher's values. Projects need the same, but with anything from one handout for the whole class to ten different ones, one per project group, and with a run that lasts weeks instead of a sitting's window.

## What Changes

- A gradebook project gets its own **project page** in the exam module, reached from the project's dialog in the sheet and from the course's list of tests, where a new project can also be created.
- A project holds **0 to 10 handouts**, each a corpus Markdown file chosen with the existing handout picker. Each handout defines one **project group**, numbered 1 to N in the handouts' order. With one handout, every student gets it; with two or more, each student of the course's roster is put in exactly one group.
- A **group table** on the project page puts each student in a group (one control per student, coloured by group), shows how many students each group has, and offers "distribute evenly at random" (second click to apply). Every student starts in group 1. Changes take effect at once, also while the project runs.
- A project is **started by the teacher** and **ended by the teacher**; nothing opens or closes by a date. While it runs, every student on the roster who has not left sees their group's handout on their Exams page, in a section of its own, without marking the Exams button as for an open test. An ended project can be started again.
- **Variables** work as on an offline test's handouts: one value list per project, shared by all its handouts, set and changed at any time. The module fills `CLASS` (the course's class), `DATE` (the day the project was started, or its planned start while it has not started) and `DUE_DATE` (the project's date in the gradebook). Starting is refused while a handout does not resolve or a variable has no value.
- **Preview, solution page and print** per handout, exactly as for an offline test's handout, with the project's variables filled.
- **Attachments** a served project handout references are served to that student while the handout is.
- **Copy to a parallel class**: the project page copies a project into another course the teacher sees (open school year), as a new project that has not started: same handouts in the same order, same teacher-set variable values, a name and a date asked for; no groups, results, `+`/`−` columns or planned start, since those belong to the other class.
- **MCP**: tools to read a project, copy it into another course, set its handouts, put students in groups (or distribute them evenly), set its variables, and start and end it, all through the browser's checks. Creating and deleting the project itself stays with the existing column tools.
- No change to the end grade, the `+`/`−` columns, the weights or any proposal. No change to offline tests.

## Capabilities

### New Capabilities
- `project-handout`: a gradebook project's page, its 0–10 handouts and their groups, the group table, the teacher-started run, serving the group's handout to the student, the project's variables (`CLASS`, `DATE`, `DUE_DATE`), its preview, solution page and print, and copying a project with its handouts into another course.
- `mcp-project-tools`: MCP tools to read a project, copy it into another course, set its handouts, groups and variables, and start and end it.

### Modified Capabilities
- `gradebook-sheet`: the project's dialog links to the project page; deleting a project also removes its handouts, groups and variable values, and is refused while the project runs.
- `attachment-access`: a project handout currently served to a session counts as a visible place for that session, as an offline test's handout does.
- `exam-navigation`: the student's page `/exam/my` lists running projects with a link to their handout, in a section of its own; a running project does not mark the Exams button.

## Impact

- **Database**: new migration with `project_handout` (project, position, corpus path), `project_group` (project, username, position), `project_variable` (project, name, value), and run columns on the project (`planned_start`, `started_at`, `ended_at`), each with the closed-year triggers every table with a path to `school_year` carries.
- **Server**: `exam/handout.js` generalised from groups A/B to a project's handout list for serving, variables and attachment checks; new `exam/projects.js` and `exam/routes-projects.js`; `exam/gradebook.js` (delete); `exam/routes-handout.js` (preview, solution, print for a project handout); copy in `exam/projects.js`.
- **Client**: new project page in `exam/client/` (handout list with picker, group table, variables, start/end), project section on the course's test list, project link in the sheet's project dialog, running projects on `/exam/my`.
- **i18n**: new keys in `i18n/de.json` and `i18n/en.json` (BabelEdit format).
- **MCP**: new tools in `exam/mcp-tools/` (likely `projects.js`), listed in `docs-mcp.md` and on `/ai`.
- **Tests**: content-verification and browser checks for the project page, the student's view and the MCP tools.
- **Docs**: `docs-exam-module.md`, `AI/architecture.md`.
