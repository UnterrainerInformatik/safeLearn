Source: AI/open-proposals.md ("Foto-Import nur mit `student-images`, ohne `admin`", Gerald, 2026-12-29)

## Why

Importing students' photos needs `student-images` **and** `admin` today, so a class teacher who holds `student-images` cannot refresh the photos of their own class and has to ask an admin. The role `student-images` already says who may handle photos; the class a teacher is entered in already says whose.

## What Changes

- The photo import (the page `/exam/photos`, its matching and storing routes, the MCP import tools and the entry **Photos** in the Misc list) is open to a session that acts as a teacher and holds `student-images`. `admin` is no longer needed. `teacher` stays a precondition, as on every teacher's page, so the student view closes the import too.
- A session that is no admin imports only photos of students of its own classes: a student on the roster of a class the session sees, the rule the photo route already serves by. The server enforces it in the matching, in storing a photo and in confirming an MCP import, not only the page. An admin holding `student-images` imports for every class, as today.
- The summary of the photos held follows the same scope: a session that is no admin gets the counts of its own classes' students only, and is not told of photos without a person.
- Deleting photos stays an admin's: the delete route keeps its gate and answers `403` without `admin`, and the page offers the delete controls to admins only. That an import replaces a stored photo is no deletion in this sense.
- The gates lose "admin" from their names where they no longer ask for it; specs, docs, the core skill `import-student-photos` and the MCP tool descriptions follow.

Decided by Gerald (2026-12-29): own classes only without `admin`, enforced on the server; deleting stays with `admin`. Taken as proposed by the session that handed the request over, and open to Gerald's veto in review: the summary is narrowed to the own classes, and `teacher` stays a precondition.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `student-photos`: who imports (a teacher holding `student-images`, within their classes; an admin for all), what the summary shows to whom, that deleting stays an admin's, and the scope of an import started over MCP.
- `mcp-photo-import`: the import tools ask for `teacher` and `student-images` instead of a photo admin, and match and store only within the caller's classes.

## Impact

- Code: `exam/gate.js` (gates), `exam/routes-photos.js`, `exam/photos.js` (matching and summary take a scope), `exam/photo-imports.js` and `exam/mcp-tools/photos.js`, `exam/mcp-tools/index.js` (gate), `exam/bar.js` (the Misc entry), `exam/client/photos.js` (delete controls for admins only), the MCP instructions where they name the photo rule.
- Tests: `test/exam-photos.test.js` (the case "A teacher who is no admin" expects a refusal today), `test/mcp-photo-import.test.js`, `test/exam-class-scope.test.js`, the browser group of the photo import in `test/exam.test.js`.
- Docs: `docs-exam-module.md`, `docs-permissions.md`, `docs-mcp.md`, `docs-development.md`, `AI/architecture.md`, `skills/import-student-photos/SKILL.md`, and the Purpose lines of both specs.
- No migration, no new dependency, no change to who may **see** a photo.
