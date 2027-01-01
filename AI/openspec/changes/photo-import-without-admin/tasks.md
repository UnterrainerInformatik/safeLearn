## 1. Gates and scope

- [x] 1.1 `exam/gate.js`: add `requirePhotoImport` and `photoImportPage` (`student-images` + teacher, no admin); keep `requirePhotoAdmin` for deleting and drop `photoAdminPage`; correct the comments
- [x] 1.2 Add the helper that answers a request's importable students (every student for an admin, else the usernames on rosters of the classes it sees, left entries included) and let `GET /exam/photos/:username` use it, unchanged in behaviour (design D2)
- [x] 1.3 `exam/mcp-tools/index.js`: gate `photoImport` in place of `photoAdmin`, with `asPhotoImport`

## 2. Import page and routes

- [x] 2.1 `exam/photos.js`: `matchPhotos` takes the scope and considers only students in it, by file name and by class and names (D3)
- [x] 2.2 `exam/photos.js`: `photoSummary` takes the scope: total and per class over students in scope, `withoutPerson` null for a session that is no admin (D5)
- [x] 2.3 `exam/routes-photos.js`: summary, match and store behind `requirePhotoImport`, the page behind `photoImportPage`, delete stays behind `requirePhotoAdmin`; the store route refuses a student outside the scope with `403` (D4); the summary answers `mayDelete`
- [x] 2.4 `exam/bar.js`: offer **Photos** under Misc to a teacher holding `student-images`, without `admin`
- [x] 2.5 `exam/client/photos.js`: draw the delete controls and the photos without a person only with `mayDelete`; check the page's texts (de/en JSON) for "admin" wording

## 3. MCP import

- [x] 3.1 `exam/photo-imports.js`: an import records at its start whether its starter sees every class; the upload matches within the starter's scope (D6)
- [x] 3.2 `confirmImport`: ask the confirming request's scope and refuse with `403`, storing nothing, when a photo to be stored is outside it
- [x] 3.3 `exam/mcp-tools/photos.js`: the four tools behind `photoImport`; descriptions say "teachers holding student-images, for their own classes; admins for all"; check the MCP instructions' photo rule (`mcp-endpoint`) for "admin" wording

## 4. Tests

- [x] 4.1 `test/exam-photos.test.js`: the case "A teacher who is no admin" now passes page, summary, match and store for an own class; foreign class unmatched, forged store `403`, delete `403`; teacher without the role, admin without the role and the student view refused; the summary's scope and `mayDelete`
- [x] 4.2 `test/mcp-photo-import.test.js`: teacher with the role imports an own class; an export with a foreign class; taken out of the class before confirming; teacher and admin without the role refused
- [x] 4.3 `test/exam-class-scope.test.js`: the photo route still serves by the shared helper (own class, left entry, foreign class `404`)
- [x] 4.4 Browser (`test/exam.test.js`, the photo import's group): a teacher holding `student-images` without `admin` finds **Photos** under Misc, imports for an own class and sees no delete control; done with an account pair of its own, `phototeacher`/`phototeacher2` (Gerald, 2027-01-01), so `teacher` stays without the role ([[demo-realm-second-accounts]])
- [x] 4.5 `npm run test:unit` and the touched browser groups green; ask Gerald before a full run

## 5. Docs and specs

- [x] 5.1 `docs-exam-module.md`, `docs-permissions.md`, `docs-mcp.md` (tool table and "The photo import"), `docs-development.md`, `AI/architecture.md` (routes table, "Students' photos")
- [x] 5.2 `skills/import-student-photos/SKILL.md`: who may import, and that a teacher imports the own classes only
- [x] 5.3 Purpose lines of `AI/openspec/specs/student-photos/spec.md` and `AI/openspec/specs/mcp-photo-import/spec.md`: no longer "an admin"
- [x] 5.4 `AI/memory/test-full-run-state.md`: add the change to "Changes since"
