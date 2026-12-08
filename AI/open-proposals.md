<!-- Offene Punkte, die noch nicht zu einem OpenSpec-Change geworden sind.
     Format: # <Kategorie>, darunter ## <Titel>, gefolgt von einer freien Beschreibung.
     Ein Eintrag wird gelöscht, sobald daraus ein Change unter openspec/changes/ entstanden ist
     (der Change trägt dazu die Zeile "Source: AI/open-proposals.md" in proposal.md). -->

# Directory-Search

## Offen: Aufbewahrungsregel läuft nirgends
Die 2026-09-10 beschlossene Regel — ein föderiertes Konto verschwindet, sobald ein voller LDAP-Sync es in der Quelle nicht mehr findet (Capability `realm-directory-integrity`) — ist nicht scharf geschaltet: beide Provider stehen auf `fullSyncPeriod=-1`/`changedSyncPeriod=-1`, es läuft also kein periodischer Sync. Und Keycloaks voller Sync *entfernt* von sich aus nichts; er importiert und aktualisiert nur. Was tatsächlich aufräumt, ist der Mechanismus, der beim Provider-Split am 2026-09-13 sichtbar wurde (siehe [[keycloak-dead-federation-link-deletes-on-read]]): ein Konto, dessen Provider es nicht mehr findet, wird beim nächsten Zugriff gelöscht. Zu klären, bevor die Regel als umgesetzt gilt.

Dazu am 2026-09-13 beobachtet: **manuell ausgelöste Syncs setzen `lastSync` nicht.** Nach zwei vollen Syncs über `ldap-teachers` steht dort immer noch gar kein `lastSync`, und `ldap-students` trägt unverändert seinen Wert vom 2025-10-19. Damit ist „Sync changed users" hier kein Delta: auf `ldap-teachers` beginnt das Fenster bei 1970 (also faktisch ein Full Sync), auf `ldap-students` im Oktober 2025. Solange kein periodischer Sync läuft, ist „Sync all users" die einzige Variante mit vorhersagbarem Verhalten — bei 1.978 Konten kostet sie ohnehin nur Sekunden (heute: 3,1 s für 1.721 Studenten, 1,0 s für 250 Lehrer).

# Permissions

# Gradebook

## Skala pro Kurs, und MCP-Schreibwerkzeuge fürs Notenbuch (Skala, Spalte, Ergebnisse mit Notiz, Freigabe)
Aufgekommen am 2026-12-08 in `htl-claude` (Lehrkraft-Sicht über den MCP-Server von htl.dev). Teil (1) der MCP-Schreib-Serie, siehe Kommentar unter "# MCP"; die Skala-Anpassung gehört hierher. Der MCP-Endpoint (archiviert 2026-12-01, `mcp-endpoint`) kann das Notenbuch nur lesen (`get_gradebook`, `get_results`); "grading DA/tests" steht dort ausdrücklich als späterer Change.

**Anlass, konkret.** Kurs 4bhif WMC (courseId 1), Spalte 6 (kind `test`, Kategorie manualTests) des Offline-Tests 12 "Quarkus REST Basics", 2026-11-30. Claude hat die Abgaben korrigiert und hält in einer Markdown-Datei pro Schüler `username`, Punkte von 100, Note und einen persönlichen Rückmeldetext. Alles muss danach von Hand in die Web-Oberfläche getippt werden: Skala 88/75/63/50 -> 87/74/62/50, `maxPoints` der Spalte auf 100, Punkte für ~26 Schüler, pro Schüler die Notiz in der Spalte, dann "Alle freigeben". Fehlende Schüler bekommen keinen Eintrag.

**Was es schon gibt** (alles hinter `requireTeacher` und `visibleRecord(classScope)`, Präfix `/exam/api`, in `exam/routes-gradebook.js` bzw. `exam/routes-tests.js`):
- `PUT /scale` -> `updateScale(db, thresholds)` (`exam/gradebook.js`), Body `{ thresholds: { 1: 87, 2: 74, 3: 62, 4: 50 } }`. **Die Skala ist heute global** (eine Tabelle `grading_scale` für alle Kurse der Instanz, Spec `gradebook` "One global grading scale"): jede Lehrkraft verschiebt damit die Noten aller Kurse.

**Entschieden (Gerald, 2026-12-08): je Kurs eine Skala.** Das ist der erste Teil dieses Changes und betrifft auch die Web-Oberfläche:
- Modell: Schwellen pro Kurs (Spalten am `course` oder eigene Tabelle `course_scale`), Migration kopiert die aktuelle globale Skala in jeden bestehenden Kurs. Ein neuer Kurs startet mit 88/75/63/50 (oder einer Instanz-Vorgabe, falls `grading_scale` als Vorgabe stehen bleibt – entscheiden im Design). Beim Jahreswechsel (`createNextClass` mit `courseIds`) und bei `copyTest` in einen anderen Kurs: die Skala des Kurses gilt, kopierte Kurse übernehmen die Skala ihres Vorgängers.
- Lesen: `readScale(db)` wird `readScale(db, courseId)`; Aufrufer heute in `exam/gradebook.js` (Spalten, Ergebnisse, Papier-Ergebnisse), `exam/live.js` (Note in der Live-Ansicht), `exam/attempts.js` (Note nach Abgabe) – jeder kennt seinen Kurs über Test/Spalte. Migration `019-participation-grades.sql` liest `grading_scale` in SQL; prüfen, ob das ein View ist, der pro Kurs umgebaut werden muss.
- Route: `GET|PUT /scale` wird `GET|PUT /courses/:id/scale` (Class-Scope wie die übrigen Kurs-Routen); im Konfigurations-Sheet des Kurses statt auf einer globalen Seite.
- Spec `gradebook`: "One global grading scale" -> "Each course has its own grading scale"; `docs-exam-module.md`.
- `PUT /assessments/:id` -> `updateColumn(db, id, { name?, date?, maxPoints?, groupFactor? })`. Abgelehnt: Spalte eines Tests auf Papier (409 `columnComputed`), Wechsel Punkte <-> Prozent bei vorhandenen Ergebnissen, ein Ergebnis über dem neuen Maximum (400 `resultAboveMax`). Ein neues Maximum rechnet alle Ergebnisse in einer Transaktion um.
- `PUT /assessments/:id/results/:username` -> `setResult(db, columnId, username, { points | percent | grade | mark })`, `DELETE ...` -> `deleteResult`. Nur Schüler der Klassenliste (`requireRosterEntry`), Punkte 0..max, UPSERT. Im Arbeitsstand (offline-live-view-grade, uncommitted) ruft die Route danach `notifyColumnResult(db, columnId, username)` (`exam/live.js`) für die Anwesenheitsseite.
- `PUT /courses/:id/notes/:column/:username` -> `setNote(db, courseId, columnKey, username, text)`, `DELETE` -> `deleteNote`. Das ist die Notiz pro Schüler pro Spalte ("Notiz" im Sheet, Tabelle `result_note`). `columnKey` ist die Spalten-id oder `test-<id>` (Online-Test). Leerer Text löscht, max. 4000 Zeichen, UPSERT.
- `PUT|DELETE /tests/:id/release` -> `setRelease(db, testId, released)` (`exam/tests.js`, Change `offline-test-grade-release`, Tasks fertig, noch nicht archiviert). **Freigabe gibt es pro Offline-Test, nicht pro Spalte**: eine manuelle Spalte ohne Test ist sofort sichtbar. Bis zur Freigabe sieht der Schüler weder Ergebnis noch Notiz der Spalte.
- **Keine Sichtbarkeits-Option pro Notiz.** `commentVisible` gibt es nur für den Kommentar zur Semesternote (`setSemesterGrade`). Eine Notiz sieht der Schüler, sobald die Spalte für ihn sichtbar ist; der Schutz davor ist die Freigabe.

**Vorgeschlagene Tools** (in `exam/mcp-tools.js`, Adapter wie die vorhandenen: `tool(...)`, `seen(req, kind, id)`, Ablehnungen über `asTeacher` als `ToolRefusal` mit `field: message`-Zeilen, Effekte über `actions.js`):
- `set_grade_scale { courseId, thresholds: { 1, 2, 3, 4 } }` -> `[{ grade, minPercent }]`. `updateScale(db, courseId, …)`; die Noten des Kurses folgen sofort. `get_gradebook` liefert die Skala des Kurses mit. `writes`.
- `update_column { columnId, name?, date?, maxPoints?, groupFactor? }` -> die Spalte wie `getColumn`. `updateColumn`. `writes`.
- `check_results { columnId, results: [...] }` -> `{ problems, plan }`, ändert nichts (Vorbild `check_questions`). `plan` pro Eintrag: `username`, Punkte vorher/nachher, Note nach aktueller Skala, Notiz neu/geändert/gelöscht/gleich; dazu `notInBatch` (Schüler der Klassenliste ohne Eintrag, z. B. Fehlende). `reads`.
- `set_results { columnId, results: [{ username, points? | percent? | grade? | mark?, note? }] }` -> `{ column, results: [{ username, points, grade, note }] }`. Alles oder nichts in einem `inTransaction` (verschachtelbar, `exam/classes.js`): ein ungültiger Eintrag -> Ablehnung mit einer Zeile pro Problem (`results[3].points: ...`), nichts geschrieben. Pro Eintrag `setResult` und, wenn `note` vorkommt, `setNote(db, courseId, String(columnId), ...)`; `note: ""` löscht die Notiz, fehlendes `note` lässt sie stehen; `points: null` löscht das Ergebnis (`deleteResult`) wie ein geleertes Feld im Sheet. `notifyColumnResult` erst nach dem Commit; dafür eine gemeinsame Funktion in `actions.js` (etwa `setResultsAnnounced`), die auch die Route nutzt. **Idempotent**: derselbe Batch nochmal ergibt denselben Stand; wer nicht im Batch steht, bleibt unberührt. Obergrenze z. B. 200 Einträge. `writes` (`idempotentHint: true` erwägen).
- `release_test { testId, released?: true }` -> der Test wie `getTest`. `setRelease`; `released: false` nimmt die Freigabe zurück. Nur Offline-Tests (sonst 409). `writes`, nicht destruktiv (umkehrbar).

Ablauf für den Anlass: `set_grade_scale { courseId: 1, … }` -> `update_column { columnId: 6, maxPoints: 100 }` -> `check_results` -> Lehrkraft bestätigt den Plan -> `set_results` -> Lehrkraft prüft im Sheet -> `release_test { testId: 12 }`.

**Rechte.** Genau die der angemeldeten Lehrkraft, über dieselbe Kette wie die Routen; eine Spalte einer fremden Klasse ist 404, ein Schüler 403. Die schreibenden Tools landen von selbst in "Tools that change data ... Ask the teacher before you call one of them" der Server-Instructions (`middlewares/mcp/index.js` filtert nach `readOnlyHint`). In `serverInstructions` (`middlewares/mcp/ai-page.js`) zusätzlich: "set_grade_scale changes the grades of every column of that course at once. release_test shows the test's results and notes to its students. Call check_results and show the teacher the plan before set_results."

**Nicht dabei:** Spalten anlegen oder löschen, Semester-Overrides und deren Kommentar, Notizen in Online-Test-Spalten über diesen Batch, Korrektur von Tests auf Papier (Fragen-Noten, `paper-grades.js`), Löschen von Einträgen, die nicht im Batch stehen ("ersetze die ganze Spalte"), Gewichte und Kategorien des Kurses.

**Doku.** `docs-mcp.md`, Tabelle "Tools": eine Zeile pro neuem Tool mit "Like" (`PUT /exam/api/courses/:id/scale`, `PUT /exam/api/assessments/:id`, `PUT …/results/:username` + `PUT /exam/api/courses/:id/notes/:column/:username`, `PUT|DELETE /exam/api/tests/:id/release`), Hinweis auf die Skala pro Kurs und auf alles oder nichts; die Einleitung ("reads results and the gradebook") um "enters results and notes, releases a test" ergänzen.

**Checks** (`test/mcp-tools.test.js`, Describe "the exam tools", frische DB mit `anna`/`ben`, Offline-Test mit Handouts):
- `set_grade_scale` ergibt dasselbe wie `updateScale`; falsche Reihenfolge -> 400 mit Feld; ändert nur den genannten Kurs (zweiter Kurs behält seine Noten); fremder Kurs -> 404.
- Skala pro Kurs ohne MCP (`test/exam.test.js` / Gradebook-Checks): Migration übernimmt die globale Skala in jeden Kurs; Live-Ansicht, Abgabe und Sheet rechnen mit der Skala ihres Kurses; Jahreswechsel kopiert sie.
- `update_column` setzt `maxPoints`; ein Ergebnis über dem neuen Maximum -> 400; Spalte eines Tests auf Papier -> 409.
- `check_results` nennt Probleme und Plan, `notInBatch` enthält `ben`, die DB bleibt unverändert.
- `set_results` mit einem unbekannten `username` -> abgelehnt, auch für `anna` weder Ergebnis noch Notiz; danach gültig: Punkte und Notiz da, `ben` ohne Eintrag; derselbe Batch nochmal -> gleicher Stand; `note: ""` löscht; `otherTeacher` -> 404, `student` -> 403.
- Vor `release_test` zeigt `resultsOf(db, "anna")` weder Ergebnis noch Notiz, danach beides; `released: false` nimmt es zurück; Online-Test -> 409.
- Mit offline-live-view-grade: `listen(sittingId, ...)` hört nach `set_results` ein `result` pro Schüler.
- "every tool": die neuen Schreib-Tools mit `readOnlyHint: false`, `check_results` mit `true`, destruktiv weiterhin nur `end_sitting`. `test/mcp-endpoint.test.js`: die Instructions enthalten die neuen Hinweise.

# Exam

# MCP

<!-- Die Schreib-Lücken des MCP-Endpoints, am 2026-12-08 aus `htl-claude` gesammelt und auf vier Changes verteilt:
     (1) Skala pro Kurs + Notenbuch -> Eintrag unter "# Gradebook", (2) Schuljahr/Klassen/Kurse, (3) Tests und Fragenpool,
     (4) Fotos als Skill mit Import-Tools. Gemeinsam für alle: jedes Tool ist ein Adapter über die Service-Funktion der Browser-Route
     (mcp-endpoint D4), gleiche Rechte, gleiche Ablehnungen; Effekte über `exam/actions.js`. Jeder Change ergänzt
     `docs-mcp.md` (Tabelle "Tools", Einleitung), den "Primer" (`/ai` und `serverInstructions` in
     `middlewares/mcp/ai-page.js`) und die Checks in `test/mcp-tools.test.js` / `test/mcp-endpoint.test.js`.
     Reihenfolge-Vorschlag: (1) -> (3) -> (2) -> (4). -->

## MCP: Schuljahr, Klassen und Kurse anlegen und bearbeiten
Aufgekommen am 2026-12-08 in `htl-claude`. Über MCP sieht eine Lehrkraft heute nur `list_courses`; ein neues Schuljahr, eine Klasse mit Klassenliste oder ein Kurs muss in der Web-Oberfläche angelegt werden. Ziel: alles, was die Seiten von `class-roster`, `class-teachers` und `school-year-change` können, auch als Tool – mit genau den Rechten der Routen in `exam/routes-classes.js`.

**Was es schon gibt** (Präfix `/exam/api`, Service-Funktionen in `exam/classes.js`):
- Schuljahre (`requireTeacher`): `GET /years` (`listYears`, `currentYear`), `POST /years` (`createYear { name, startsOn, summerStartsOn, endsOn }`), `PUT /years/:id` (`renameYear`), `POST /years/:id/current` (`setCurrentYear`), `DELETE /years/:id` (`deleteYear`), `POST /years/:id/close` (`closeYear`, **endgültig**: danach ist im Jahr nichts mehr änderbar).
- Jahreswechsel (Admin): `GET|POST /years/:id/next-classes` (`nextYearProposal`, `createNextClass { from, students, teachers, courseIds }`).
- Klassen: `GET /years/:id/classes`, `GET /classes/:id` (Lehrkraft, im Class-Scope); `POST /years/:id/classes` (`createClass { name, students, teachers }`), `PUT /classes/:id` (`renameClass`), `DELETE /classes/:id`, `POST|DELETE /classes/:id/teachers…` (`enterTeacher`/`removeTeacher`) nur Admin.
- Klassenliste (Lehrkraft): `POST /classes/:id/roster` (`addToRoster`), `DELETE /classes/:id/roster/:username` (`removeFromRoster`, markiert als ausgetreten), `POST /classes/:id/names` (`refreshNames` aus dem Verzeichnis); Verzeichnis-Suche `GET /directory/classes`, `/directory/classes/:name`, `/directory/people`, `/directory/teachers` (Admin).
- Kurse (Lehrkraft): `POST /classes/:id/courses` (`createCourse { subject, language, weights, winterShare }`), `GET|PUT|DELETE /courses/:id` (`getCourse`, `updateCourse`, `deleteCourse`).

**Vorgeschlagene Tools** (`exam/mcp-tools.js`, gleiche Adapter-Muster; Admin-Tools brauchen ein `asAdmin` neben `asTeacher`, Prüfung wie `requireAdmin` in `exam/gate.js`):
- Lesen: `list_years` (Jahre + aktuelles), `list_classes { yearId }`, `get_class { classId }` (Klassenliste, Lehrkräfte, Kurse), `get_course { courseId }`, `search_directory { class? | query? }` (Klassen und Personen aus dem Verzeichnis, wie die Checkliste beim Anlegen).
- Schuljahr: `create_year`, `update_year { yearId, name?, … }`, `set_current_year`, `delete_year` (destruktiv), `close_year` (destruktiv, nicht umkehrbar, **nur Admin** – entschieden 2026-12-08: Tool über `asAdmin`, und die Web-Route `POST /years/:id/close` wird im selben Change von `api` auf `adminApi` gehoben; der Schließen-Knopf auf der Jahresseite nur für Admins, Spec `school-year-change` anpassen).
- Klasse (Admin): `create_class { yearId, name, students?, teachers? }`, `rename_class`, `delete_class` (destruktiv), `set_class_teachers { classId, add?, remove? }`; Jahreswechsel `propose_next_classes { yearId }` (liest) + `create_next_class { yearId, from, students, teachers, courseIds }`.
- Klassenliste (Lehrkraft): `update_roster { classId, add?: [username], remove?: [username] }` alles oder nichts in einem `inTransaction`, `refresh_names { classId }`.
- Kurs: `create_course { classId, subject, language?, weights?, winterShare?, scale? }`, `update_course { courseId, … }` (die Skala selbst über `set_grade_scale` aus dem Notenbuch-Change; `scale` beim Anlegen nur, wenn der vor diesem landet), `delete_course` (destruktiv; dieselbe Ablehnung wie die Route, wenn noch Tests/Spalten daran hängen).

**Primer.** `serverInstructions` nennen heute fest "end_sitting cannot be undone". Mit `close_year`, `delete_*` gibt es mehrere destruktive Tools: die Zeile aus `destructiveHint` erzeugen ("These cannot be undone: …"), wie Lese-/Schreibliste schon gefiltert werden. Zusätzlich: "close_year freezes a school year for good and is an admin's. Class and teacher tools are an admin's; a teacher gets 403." `/ai` bekommt einen Absatz "Schuljahr vorbereiten" mit dem Ablauf `list_years` -> `create_year` -> `propose_next_classes` -> `create_next_class` / `create_class` -> `create_course`.

**Entschieden:** `close_year` ist in Tool und Route Admin-Sache, damit bleibt "gleiche Rechte wie die Route" wahr. Die übrigen Jahres-Routen (anlegen, umbenennen, aktuell setzen, löschen) bleiben `requireTeacher`.

**Nicht dabei:** Aufbewahrung/Löschen von Abgängern (`/retention`, `purgeLeavers`), Sitzplan (`routes-seating.js`), Teilnehmer-Einstellungen im Kurs (`PUT /courses/:id/participants/:username`).

**Checks** (`test/mcp-tools.test.js`): jedes Tool ergibt dasselbe wie seine Service-Funktion; Lehrkraft -> 403 bei Admin-Tools; fremde Klasse -> 404; `update_roster` mit einem ungültigen Eintrag ändert nichts; `close_year` und `POST /exam/api/years/:id/close` als Lehrkraft ohne Admin -> 403, Schließen-Knopf für sie nicht da, als Admin danach `create_course` im Jahr -> abgelehnt; "every tool": die destruktiven Tools tragen `destructiveHint`, die Instructions nennen sie.

## MCP: Tests und Fragenpool bearbeiten und zusammenstellen (online und offline)
Aufgekommen am 2026-12-08 in `htl-claude`. Heute kann MCP Fragen prüfen und importieren (`check_questions`, `import_questions`), einen Test anlegen (`create_test`, online aus `questionIds` oder offline mit Handouts) und Sittings anlegen/starten/verlängern/beenden. Es fehlt: den Pool **lesen** (es gibt kein Tool, das Fragen auflistet – zum Zusammenstellen muss Claude die ids raten oder aus dem Import kennen), einen Test nachträglich ändern, kopieren, löschen, Fragen einzeln bearbeiten, Sittings umplanen.

**Was es schon gibt** (`requireTeacher` + Class-Scope, Präfix `/exam/api`):
- Pool lesen: `GET /pool/categories`, `GET /pool/questions` (Filter), `GET /pool/questions/:id` (`exam/routes-pool.js`, `exam/pool.js`).
- Pool bearbeiten (`exam/routes-pool-edit.js`, `exam/pool-edit.js`): `POST /pool/questions`, `PUT /pool/questions/:id`, `…/retire`, `…/revive`, `…/category`, `DELETE /pool/questions/:id`, `POST|PUT|DELETE /pool/categories…`.
- Importe (`exam/routes-pool-import.js`): `GET /pool/imports`, `DELETE /pool/imports/:id` (Import zurücknehmen), `POST /pool/questions/:id/reviewed`.
- Tests (`exam/routes-tests.js`, `exam/tests.js`): `PUT /tests/:id` (`updateTest { name, questionIds }`; Fragen eines geschriebenen Tests -> 409 `writtenQuestionsFixed`), `GET /tests/:id/copy-targets` + `POST /tests/:id/copy` (`copyTest`), `PUT /tests/:id/variables` (`setTestVariables`, Handout-Variablen), `DELETE /tests/:id` (geschrieben -> nur Admin), `POST /tests/:id/discard` (alles weg, mit Bestätigungszahl), `GET /tests/:id/preview`.
- Sittings: `PUT|DELETE /sittings/:id`, `POST /sittings/:id/reschedule` (löscht Versuche – mit Versuchen nur Admin).
- `PUT|DELETE /tests/:id/release` gehört zum Notenbuch-Eintrag (`release_test`), nicht hierher.

**Vorgeschlagene Tools:**
- Lesen: `list_questions { categoryId?, query?, type?, includeRetired?, notReviewed? }` (kurz: id, Titel, Typ, Kategorie, Punkte, geprüft), `get_question { questionId }` (vollständig, im Import-Format, damit Claude sie korrigiert wieder einspielen kann), `list_imports`, `preview_test { testId }` (Text, nicht HTML).
- Pool: `update_question { questionId, … }` (Format wie `import_questions`, eine Frage), `set_question_state { questionIds, retired?, reviewed?, categoryId? }` (Batch, alles oder nichts), `manage_category { create | rename | delete }`, `delete_question` (destruktiv), `undo_import { importId }` (destruktiv).
- Test: `update_test { testId, name?, questionIds? }` (Reihenfolge = Testreihenfolge), `copy_test { testId, courseId, name?, gradebookKind? }` (+ Ziele über `list_courses`), `set_test_variables { testId, values }`, `delete_test` (destruktiv), `discard_test { testId, attempts }` (destruktiv, `attempts` als Bestätigung wie im Browser).
- Sitting: `update_sitting { sittingId, opensAt?, closesAt?, durationMinutes?, participants? }`, `delete_sitting` (destruktiv), `reschedule_sitting` (destruktiv; die Live-Views erfahren es über `actions.js` wie bei der Route).

Ablauf "Test zusammenstellen": `list_categories` -> `list_questions` -> (ggf. `check_questions`/`import_questions` für fehlende) -> `create_test` / `update_test` -> `preview_test` -> Lehrkraft bestätigt -> `create_sitting`.

**Primer.** In `serverInstructions`: "Questions you import are marked not reviewed; show the teacher preview_test before a test is scheduled. A written test's questions cannot change." In `/ai` den Ablauf oben. Die destruktive Liste kommt aus `destructiveHint` (siehe Eintrag Schuljahr/Klassen).

**Nicht dabei:** Korrektur von Tests auf Papier (`routes-paper.js`, Fragen-Noten), Versuche freigeben/löschen (`/attempts/:id…`), geschriebene Fragen entfernen (Admin, `removeWrittenQuestion`), Teilnahme/Anwesenheit einer Sitzung (`/sittings/:id/participants`, Gruppenvorschlag), Bilder/Anhänge in Fragen hochladen (prüfen, ob das Import-Format sie schon trägt).

**Checks:** `list_questions` sieht nur, was die Route sieht; `get_question` -> `update_question` round-trip ändert nichts; `update_test` mit Fragen eines geschriebenen Tests -> 409; `copy_test` in eine fremde Klasse -> 404; `discard_test` mit falscher Zahl -> abgelehnt; `reschedule_sitting` mit Versuchen als Lehrkraft -> 403; Annotations.

## Skill + MCP: Schülerfotos aus WebUntis importieren
Aufgekommen am 2026-12-08 in `htl-claude`. Heute: Lehrkraft fügt `tools/webuntis-photos.js` in die Konsole ihres WebUntis-Tabs ein, klickt sich Klasse für Klasse durch die Klassenbuch-Seiten, lädt `webuntis-photos-<datum>.json` herunter und lädt die Datei als Admin mit Rolle `student-images` auf `/exam/photos` hoch, prüft dort die Zuordnung (matched / ambiguous / unmatched) und speichert (Spec `student-photos`, Doku `tools/webuntis-photos.md`). Ziel: ein Skill, der den ganzen Ablauf erledigt, und MCP-Tools, die die Fotos an die richtige Stelle der Instanz bringen.

**Entschieden (Gerald, 2026-12-08):** Core-Skill `import-student-photos` in `skills/`, für alle Instanzen wie die übrigen Core-Skills (verteilt über `list_skills`/`get_skill_bundle`). Der Import selbst läuft über MCP, nicht über die Web-Seite.

**Grundsatz: die Bilder gehen nie durch den Modellkontext.** Fotos Minderjähriger als base64 in Tool-Argumenten lägen beim Anbieter und kosteten ~30 × bis 256 KB pro Klasse an Tokens. Darum trennt der Change Steuerung (MCP-Tools, nur Zahlen und ids) von den Bytes (direkter Upload der Exportdatei von der Platte), siehe [[pii-handling-real-data]].

**Vorgeschlagene Tools** (`exam/mcp-tools.js`, alle hinter derselben Prüfung wie `requirePhotoAdmin`: `student-images` + Lehrkraft + Admin; sonst 403):
- `begin_photo_import {}` -> `{ importId, uploadUrl, expiresAt }`. Legt einen Import an, gebunden an den Aufrufer, 15 min gültig, einmal benutzbar. `uploadUrl` = `<instanz>/exam/api/photo-imports/<zufälliges Token>`; das Token ist die einzige Berechtigung dieses einen Uploads (keine Session, kein Bearer – das MCP-Token bleibt beim Client). `writes`.
- Upload (kein Tool, eine Route): `POST /exam/api/photo-imports/:token` mit der Exportdatei als Body (Format `safelearn-student-photos`, design D5), Obergrenze z. B. 20 MB. Der Server liest jedes Bild mit den vorhandenen Prüfungen aus `exam/photos.js` (Header, ≤ 600 px, ≤ 256 KB; WebUntis liefert 134 × 200 JPEG, passt) und matcht mit `matchPhotos` gegen das gehaltene Verzeichnis. Antwort nur Zahlen. Gehalten wird der Import im Speicher bzw. einer Temp-Tabelle, nie als Datei im Korpus.
- `get_photo_import { importId }` -> pro Klasse `matched`, `ambiguous`, `unmatched`, `failed` als **Zahlen**, dazu `replaces` (wie viele schon ein Foto haben). Für die Mehrdeutigen nur `key` + Kandidaten-`username`s, damit die Lehrkraft wählen kann. `reads`.
- `confirm_photo_import { importId, choices?: { [key]: username } }` -> `{ stored, skipped }`. Speichert die Treffer (und die gewählten Mehrdeutigen) per `storePhoto`, alles in einer Transaktion, verwirft danach den Import. Nicht Gewähltes wird übersprungen. `writes`.
- `discard_photo_import { importId }` – verwirft, ohne zu speichern.

**Skill-Ablauf** (`skills/import-student-photos/`, mit einer Kopie von `tools/webuntis-photos.js`):
1. Voraussetzungen prüfen: htl-dev-MCP verbunden, `begin_photo_import` nicht 403 (sonst abbrechen und sagen, dass Admin + `student-images` nötig ist), Claude in Chrome verbunden, Lehrkraft in WebUntis eingeloggt.
2. Im WebUntis-Tab das Skript per `javascript_tool` laden; für jede gewünschte Klasse eine Stunde **nur dieser Klasse** in der sichtbaren Woche suchen, Klassenbuch öffnen, Klasse prüfen, "Add this register". Zurückgelesen werden nur die Zählungen des Panels.
3. "Download export"; die Datei im Download-Ordner finden.
4. `begin_photo_import` -> `curl --data-binary @<datei> <uploadUrl>` (Bytes direkt von der Platte zur Instanz) -> `get_photo_import` -> der Lehrkraft die Zahlen zeigen, Mehrdeutige klären -> nach Bestätigung `confirm_photo_import`.
5. Exportdatei löschen und das sagen.

**Primer.** `serverInstructions`: "Photos never go through tool arguments: begin_photo_import gives an upload URL; send the export file there from disk, then get_photo_import and confirm_photo_import after the teacher agreed. Report counts, never names." `/ai`: Verweis auf den Skill. `docs-mcp.md`: Tools-Tabelle (Like: `/exam/api/photos/match`, `PUT /exam/api/photos/:username`), Core-Skill-Liste. `tools/webuntis-photos.md`: Verweis auf den Skill. Spec `student-photos`: Import auch über MCP, neue Route mit Einmal-Token.

**Nicht dabei:** Fotos löschen über MCP (`/photos/delete` bleibt Web), Import einzelner Bilddateien ohne Export (der Web-Import kann das; später, wenn gebraucht).

**Checks:** `test/mcp-skills.test.js` (Layout; die Kopie von `webuntis-photos.js` gleicht `tools/webuntis-photos.js`, sonst driften sie). `test/mcp-tools.test.js`: Lehrkraft ohne Admin oder ohne `student-images` -> 403; Upload mit abgelaufenem oder benutztem Token -> 404/410; ein Bild über dem Limit landet in `failed`, der Rest bleibt; `confirm_photo_import` speichert genau die Treffer + Wahl, ein zweites Mal -> 404; kein Tool-Ergebnis enthält Bilddaten oder Namen.
