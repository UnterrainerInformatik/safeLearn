## Context

See proposal.md for the motivation. Today three places ask for `student-images` + `teacher` + `admin`: `requirePhotoAdmin` (the API routes summary, match, store, delete), `photoAdminPage` (the page) and the MCP gate `photoAdmin` (the four import tools). The bar offers **Photos** with `images && admin`. Seeing a photo (`GET /exam/photos/:username`) already asks `student-images` and the request's class scope: a session that is no admin receives a photo only of a student on the roster of a class it sees, a left entry included.

Two things shape the approach:

- The matching and the summary work on the **directory** (people and their class roles), while the class scope works on the **module's** classes and rosters (`classScope`, `class_teacher`, `roster_entry`).
- The MCP upload has no session: the one-time token alone authorizes it, and the matching happens there.

## Goals / Non-Goals

**Goals:**
- One rule for "whose photo": what a session may import is exactly what the photo route would serve it.
- Enforced on the server at every write (store route, MCP confirm) and at every answer that names a person (matching, summary, MCP report).

**Non-Goals:**
- No change to who sees a photo, to the photo checks (format, size), or to the export tool.
- No new role and no per-class import right beyond `class_teacher`.
- Deleting by a teacher, also of the own class.

## Decisions

**D1: Two gates instead of one.** `requirePhotoImport` / `photoImportPage` ask `student-images` and `teacher`; `requirePhotoAdmin` stays as it is and guards the delete route alone. The MCP gate becomes `photoImport` with the same check. The bar offers **Photos** with `images` (the shell is a teacher's already). *Alternative:* one gate and an `admin` check inside the delete handler; rejected, because the refusal would then sit behind the handler instead of in front of it, unlike every other gate of the module.

**D2: The scope is the roster, as on the photo route.** A helper beside `classScope` answers, for a request, either "every student" (admin) or the set of usernames on a roster of a class the session sees, left entries included. The photo route, the matching, the store route, the summary and the MCP import all ask this one helper, so seeing and importing cannot drift apart. *Alternative:* compare the directory's class role of a student with the names of the teacher's classes. Rejected: it is a second rule beside the photo route's, it depends on class names matching across two systems, and a teacher could then import a photo they are not shown afterwards.
Consequence: a class without a roster yet takes no photos from its teacher; the roster comes first. An admin is not affected.

**D3: Outside the scope means "not there" in the matching.** For a session that is no admin, only students in scope are candidates, by file name and by class and names alike. A photo that fits only a student outside lands in `unmatched`; an ambiguous one keeps only the candidates in scope and becomes `matched` with one left. So the matching tells nothing about students of other classes, as the photo route's `404` does.

**D4: Storing outside the scope is refused with `403`.** `PUT /exam/api/photos/:username` for a student outside the scope stores nothing. A `403` and not the route's `400 noStudent`: the page never sends such a request after D3, so this is a refusal of a forged call, and the module words those as `403`.

**D5: The summary is narrowed, and says whether deleting is offered.** For a session that is no admin: the total and the counts per directory class count only photos of students in scope; `withoutPerson` is not told (null). The answer carries `mayDelete`, true for an admin; the page draws the delete controls and the list of photos without a person only then. The delete route's own gate is the protection, the flag only decides what is drawn.

**D6: An MCP import carries its starter's scope.** The upload has no session, so `begin_photo_import` records with the import whether its starter sees every class; the upload matches with the starter's roster scope read from the database at that moment (D2, D3). `get_photo_import` answers from the held verdict. `confirm_photo_import` asks the scope again with the confirming request and stores only if every photo to be stored is in it; otherwise it refuses with `403`, stores nothing and leaves the import to expire. The window is 15 minutes, so this only catches a teacher taken out of a class in between. *Alternative:* match unscoped at upload and narrow at each read; rejected, because the upload's own answer (counts) would then be the unscoped one.

**D7: Names.** `requirePhotoAdmin` keeps its name (it still asks for an admin, for deleting); the new gates are named after importing. Comments, tool descriptions ("Admins holding student-images only") and docs follow.

## Risks / Trade-offs

- [A teacher replaces a good photo of an own student by a wrong one] → the same trust as entering that student's grades; the import records who imported and when, and an admin can import again.
- [The summary's counts per class use the directory's class, the scope the roster] → a student who left a class the teacher sees is counted under their present directory class; the count stays that of photos the teacher is shown.
- [A forgotten third place still asking for `admin`] → the tests walk page, every route and every tool as teacher with the role, own and foreign class.

## Migration Plan

No data changes. After the deploy a teacher holding `student-images` finds **Photos** under Misc. Rollback is the previous build.
