## 1. Scan

- [ ] 1.1 Add the predicate for unfinished uploads (D5) and skip matching files in `snapshotDir` and `scanFilesInternal`; verify with a unit test that `notes.md.ocTransferId123456.part` is neither indexed nor reported as unreferenced, while `archive.part` is indexed
- [ ] 1.2 Guard each entry in `snapshotDir`, leaving the listing of the corpus root unguarded (D1); verify with a unit test that removes a folder from inside a mocked `fs.statSync` or `fs.readdirSync`, and one that a missing root rejects and leaves the previous navigation tree in place
- [ ] 1.3 Catch a failed read per file and log it (D1, D2), then correct snapshot, maps and difference (D3); verify with unit tests that delete the file from inside a mocked `fs.promises.readFile`: new file, known and modified file, file that comes back, and a read failing with `EACCES`

## 2. Watcher

- [ ] 2.1 Move the watcher into `corpus-watcher.js` with the `catch`, the `error` listener and the ignore rule (D4, D5), and call it from `app.js`; verify with unit tests on a temporary folder that a failing scan is logged and the next change scans again, that an emitted `error` does not throw, that a temp file triggers no scan, and that renaming it to its final name does
- [ ] 2.2 Verify the reload behavior is unchanged: start the application with `NEXT_AUTOSCAN=true`, edit, add and delete a file under `md/`, and compare the broadcasts in the log with those before the change; leave `md/` as it was

## 3. Wrap-up

- [ ] 3.1 Enter the new tests in `test/coverage-map.json` as `docs-testing.md` describes; verify `test/coverage.test.js` passes
- [ ] 3.2 Update `AI/architecture.md` (component map, autoscan entry, the crash as a settled observation); verify it names `corpus-watcher.js`
- [ ] 3.3 Run the affected tests first, then the full `npm test` once; verify it passes
- [ ] 3.4 After the merge into secureLectures and its deploy, move a folder with several files in the Nextcloud share and back; verify in the container log that the process did not restart and that no scan was triggered by a `.part` file
