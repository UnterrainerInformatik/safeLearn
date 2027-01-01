---
name: demo-realm-second-accounts
description: The demo realm has student2, teacher2 and admin2 since 2026-12-18, so the exam suite runs beside the other browser checks
metadata:
  type: project
---

On 2026-12-18 Gerald asked for a second set of accounts in the demo realm (`safeLearn` on `auth.unterrainer.info`), with the same passwords as the first: `student2`, `teacher2`, `admin2`. Created through the directory-service client ([[directory-service-write-rights]]) with the `safeLearn` client roles of the originals.

On 2027-01-01 Gerald chose a further pair for the change `photo-import-without-admin`: `phototeacher` and `phototeacher2` (both with the password `phototeacher`, client roles `teacher` and `student-images`, no `admin`), created the same way. The harness logs them in as `sharedSession("photoTeacher")`, outside `knownRoles`, so the content suite's login count stays; `tools/test-run.mjs` gives the twin to the exam lane through `SAFELEARN_TEST_PHOTO_TEACHER_USER`. `teacher` stays without `student-images` on purpose.

**Why:** preferences live at the Keycloak account, so two test lanes at once need two sets. `tools/test-run.mjs` gives the second set to `test/exam.test.js`.

**How to apply:** If a role is added to `student`, `teacher` or `admin` in the demo realm, add it to the twin as well. One difference is on purpose: `teacher` also holds `realm-management` roles (`view-users`, `view-realm`, `query-users`), `teacher2` does not, because the password is public. Ports: the realm accepts 8080, 8081, 8087 to 8090 and (since 2026-12-21) 8093 on localhost; Gerald's machine has Docker containers on 8087 and 8088, and his overmind-gui dev server on 8080. The shared test lane therefore runs on 8093 (harness default since 2026-12-21, Gerald's decision); 8081 stays free for the WYSIWYG container. 8093 was added to the `safeLearn` client's redirect URIs with the directory-service credentials from `.env` (manage-clients).
