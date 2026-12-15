## 1. Server

- [ ] 1.1 Read `CONVENTIONS.md` from the instance's skills folder and add the tool `get_conventions` (design D1). Verify with tests in `test/mcp-skills.test.js`: present, missing, edited between two calls, unreadable (logged once), and never listed as a skill.
- [ ] 1.2 Name the tool in the server instructions. Verify with the instructions test in `test/mcp-endpoint.test.js`.
- [ ] 1.3 Describe file and tool in `docs-mcp.md` and `AI/architecture.md`. Verify that the docs checks pass.

## 2. Skills

- [ ] 2.1 Write the shared section "Where files go" (design D3) and add it to the eight material skills. Verify with a test that the copies are identical.
- [ ] 2.2 Adapt input and output in `generate-presentation`, `generate-exercise` and `generate-handout`, README files and `presentation.md` included (design D4). Verify that every fixed path or name left is marked as a default.
- [ ] 2.3 The same for `generate-homework`, `generate-test`, `generate-shorttest` and `translate-material`. Verify as in 2.2.
- [ ] 2.4 Add the questions per unit to `generate-online-test-questions` (design D6). Verify that a file for two units passes `check_questions.py` and the server's `check_questions`.
- [ ] 2.5 Free the scripts from name and folder checks (design D5): `build_handout.py`, `build_homework.py`, `build_shorttest_pdf.py`, `check_test.py`, `check_questions.py`, `check_exercise.py`, `check_slides.py`. Verify each with one file named by default and one named as in secureLectures, and that a missing class, date or group is still reported.

## 3. Release

- [ ] 3.1 Run the targeted checks, then the whole `npm test` once. Verify that it passes.
- [ ] 3.2 Commit and push, merge into secureLectures and push. Verify that a deploy run starts for HEAD and that `get_conventions` answers on htl.dev.

## 4. secureLectures content

- [ ] 4.1 Write `CONVENTIONS.md` into the Nextcloud skills folder (design D7). Verify that `get_conventions` returns it.
- [ ] 4.2 Bring `grade-tests` (names, links, template) in line. Verify that no old name pattern is left and that its version changed in `list_skills`.
- [ ] 4.3 Check `Anleitung.md`, `General Instructions.md`, `Teacher Instructions.md` and `_template-quickie.md` in `TOPICS/` for old folders and names, and correct them. Verify with a search for `presentations/`, `technologies/`, `exercises/`, `handouts/`, `Ex - ` and `HW - `.
- [ ] 4.4 Update the installed skills from the server. Verify that every `.safelearn-skill.json` has the manifest's version.
- [ ] 4.5 Try it once: questions for one empty unit, and the target path the exercise skill proposes for the same unit. Verify the path, the name and the category.
