<!-- Offene Punkte, die noch nicht zu einem OpenSpec-Change geworden sind.
     Format: # <Kategorie>, darunter ## <Titel>, gefolgt von einer freien Beschreibung.
     Ein Eintrag wird gelöscht, sobald daraus ein Change unter openspec/changes/ entstanden ist
     (der Change trägt dazu die Zeile "Source: AI/open-proposals.md" in proposal.md). -->

# Reader

# Directory-Search

## Offen: Aufbewahrungsregel läuft nirgends
Die 2026-09-10 beschlossene Regel — ein föderiertes Konto verschwindet, sobald ein voller LDAP-Sync es in der Quelle nicht mehr findet (Capability `realm-directory-integrity`) — ist nicht scharf geschaltet: beide Provider stehen auf `fullSyncPeriod=-1`/`changedSyncPeriod=-1`, es läuft also kein periodischer Sync. Und Keycloaks voller Sync *entfernt* von sich aus nichts; er importiert und aktualisiert nur. Was tatsächlich aufräumt, ist der Mechanismus, der beim Provider-Split am 2026-09-13 sichtbar wurde (siehe [[keycloak-dead-federation-link-deletes-on-read]]): ein Konto, dessen Provider es nicht mehr findet, wird beim nächsten Zugriff gelöscht. Zu klären, bevor die Regel als umgesetzt gilt.

Dazu am 2026-09-13 beobachtet: **manuell ausgelöste Syncs setzen `lastSync` nicht.** Nach zwei vollen Syncs über `ldap-teachers` steht dort immer noch gar kein `lastSync`, und `ldap-students` trägt unverändert seinen Wert vom 2025-10-19. Damit ist „Sync changed users" hier kein Delta: auf `ldap-teachers` beginnt das Fenster bei 1970 (also faktisch ein Full Sync), auf `ldap-students` im Oktober 2025. Solange kein periodischer Sync läuft, ist „Sync all users" die einzige Variante mit vorhersagbarem Verhalten — bei 1.978 Konten kostet sie ohnehin nur Sekunden (heute: 3,1 s für 1.721 Studenten, 1,0 s für 250 Lehrer).

# Planung

## Ein Lehrplan pro Fach über alle Schulstufen
Idee von Gerald (2026-12-30), entstanden nach `course-done-earlier`. Anlass: Kubernetes steht laut Gesetz im Lehrplan der 5. Klasse (WMC 5), wird an der Schule aber für alle Klassen in der 4. unterrichtet. Das lässt sich heute nicht sagen: Ein Lehrplan ist ein Jahr mit zwei Semestern (`curriculum_block.semester`, `legal_competence.semester`, `forecast_lesson.semester`), er kennt keine Schulstufe, und k8s kann nicht in den Lehrplan der 4. wandern, weil der das Gesetz abbildet. „Früher erledigt" (`course_done_earlier`) hängt am Kurs, gilt pro Klasse und Jahr und müsste jedes Jahr in jedem 5.-Klasse-Kurs neu angehakt werden. Das ist für die Ausnahme gedacht, nicht für die Regel.

Geralds Vorschlag: eine Ansicht für alle Schulstufen eines Fachs. Die Kapitel sind Blöcke (Java, JPA, LLMs, Parallel Computing, k8s, OAuth, …), und das zusammen ist der Lehrplan. Darüber eine Übersichtsseite mit dem Gesamtlehrplan und der Aufteilung auf die Blöcke, danach wie bisher die Planung auf Stundenbasis.

Einschätzung von Claude (noch nicht von Gerald bestätigt): die richtige Richtung, weil es Gesetz und Schule trennt.
- **Gesetz:** in welcher Schulstufe eine gesetzliche Kompetenz verlangt ist.
- **Schule:** in welcher Schulstufe ein Block unterrichtet wird.
- **„Vorgezogen" und „später" ergeben sich von selbst:** Liegt der Block in der 4., seine gesetzliche Kompetenz aber in der 5., zeigt die 5. „wurde in der letzten Schulstufe gemacht" und die 4. „aus der nächsten Schulstufe vorgezogen", ohne dass jemand etwas anhakt.
- **Übersichtsseite als Matrix:** Blöcke gegen Schulstufen, daneben die gesetzlichen Kompetenzen je Stufe mit der Aussage, welcher Block sie wo abdeckt. Lücken und Doppeltes werden dort sichtbar.
- **Stundenplanung bleibt pro Schulstufe:** Stoffplanung und Kursbuch arbeiten auf den Blöcken, die der Stufe des Kurses zugeteilt sind.
- **Die Kurs-Marke „Früher erledigt" bleibt** für Ausnahmen (eine abweichende Klasse, Quereinsteiger).

**Fächerkoordination** (Gerald, 2026-12-30): Diese Ebene ist auch für die Abstimmung zwischen den Fächern wichtig. Beispiel: Wann macht die POSE-Lehrkraft Java und startet mit JPA Basics, und wann kommen im Datenbank-Fach die Grundlagen, die dafür nötig sind? Die Übersicht sollte deshalb mehrere Fächer nebeneinander auf derselben Zeitachse (Schulstufe, Semester) zeigen können, und ein Block sollte sagen können, was er aus einem anderen Fach voraussetzt. Dann fällt auf, wenn ein Block vor seiner Voraussetzung liegt. Offen: ob das eine eigene Seite über mehrere Lehrpläne ist, ob Voraussetzungen auf Blöcke oder auf Kompetenzen zeigen, und wie genau die Zeitachse sein muss (Semester reicht, oder Wochen aus der Stoffplanung).

Vorgeschlagene Teilung in Changes (Schritt 3 kam mit der Fächerkoordination dazu):
3. Fächerübersicht: mehrere Lehrpläne nebeneinander und Voraussetzungen zwischen Blöcken, baut auf 1 auf.

Die ersten beiden:
1. Schulstufe am Block, ein Lehrplan pro Fach, Übersichtsseite; Planungsseiten filtern auf die Stufe des Kurses; bestehende Lehrpläne (WMC 4, WMC 5) werden zusammengeführt, samt Stoffplanungen, Kompetenzen und Häkchen.
2. Kompetenzen über die Jahre: Was in einer früheren Schulstufe tatsächlich beurteilt wurde, zählt in der späteren (dieselben Schüler:innen). Das ist ehrlicher als „stand in der 4. im Plan".

Vor einem Change mit Gerald zu klären:
- Woher kennt ein Kurs seine Schulstufe? Aus dem Klassennamen (5AHIF → 5), als Feld an der Klasse oder als Wahl am Kurs neben dem Lehrplan?
- Bleiben die zwei Semester je Schulstufe an Block, gesetzlicher Kompetenz und Stoffplanung, wie sie sind?
- Gehört eine Stoffplanung dann zu Lehrplan und Schulstufe?
- Wie werden bestehende Lehrpläne zusammengeführt: von Hand auf einer Seite oder per Migration, und was passiert mit gleichnamigen Blöcken und Kompetenzen?
- Was sehen Schüler:innen und der Reader-Guide von Blöcken anderer Schulstufen?
- Für Schritt 2: Woran wird ein:e Schüler:in über die Jahre erkannt (Benutzername), und was gilt für Wiederholer:innen und Quereinsteiger:innen?

Betrifft voraussichtlich die Specs `curriculum`, `competences`, `lesson-forecast`, `lesson-plan`, `mcp-planning-tools`, `gradebook`, `reader-lesson-guide`.

# Permissions

## Foto-Import nur mit `student-images`, ohne `admin`
Auftrag von Gerald (2026-12-29, übermittelt aus der htl-claude-Session): Für den Import von Schülerfotos soll nur noch `student-images` nötig sein, kein `admin`. Seite `/exam/photos`, API, MCP-Import (`begin`/`get`/`confirm`/`discard_photo_import`) und der Eintrag „Photos“ im Misc-Menü sollen für eine Lehrkraft mit `student-images` ohne `admin` funktionieren.

Ist-Zustand: `requirePhotoAdmin` und `photoAdminPage` in `exam/gate.js` verlangen `student-images` + `teacher` + `admin`; `exam/routes-photos.js` schützt damit summary, match, PUT und delete sowie die Seite; MCP-Gate `photoAdmin` in `exam/mcp-tools/photos.js`. Das Ansehen (`GET /exam/photos/:username`) ist schon `student-images` + Klassen-Scope und bleibt so.

Von Gerald entschieden (laut der anderen Session):
- Ohne `admin` nur Fotos von Schülern der eigenen Klassen importieren: serverseitig über `classScope` bei match, `PUT /exam/api/photos/:username` und MCP-confirm, nicht nur in der Oberfläche. Admins mit `student-images` weiterhin für alle Klassen. Tests für eigene und fremde Klasse.
- Löschen bleibt bei `admin`: `POST /exam/api/photos/delete` behält das bisherige Gate und antwortet ohne `admin` mit 403; die Seite zeigt die Lösch-Bedienung nur Admins; beides mit Test. Dass ein Import ein vorhandenes Foto ersetzt, ist kein Löschen in diesem Sinn.

Noch mit Gerald zu klären (Vorschlag der anderen Session): Summary ohne `admin` ebenfalls nur für eigene Klassen; `teacher` bleibt Voraussetzung wie bei allen Lehrerseiten.

Mitziehen: Namen der Gates (nicht mehr „Admin“), Specs `student-photos` und `mcp-photo-import`, `docs-exam-module.md`, `docs-permissions.md`, `docs-mcp.md`, `docs-development.md`, `AI/architecture.md`, `skills/import-student-photos/SKILL.md`, MCP-Beschreibungen, `test/exam-photos.test.js` (der Fall „A teacher who is no admin“ erwartet derzeit eine Ablehnung) und die MCP-Tests.

# Gradebook


# Exam


# MCP

# Server


# Tests

<!-- Geprüft und verworfen (2026-12-18): exam.test.js nach Gruppen auswählen. Mit V8-Coverage je Gruppe gemessen:
     auf Dateiebene nutzen fast alle Gruppen dieselben Dateien (frame.js, classes.js, tests.js); auf Funktionsebene
     sparen kleine Korrekturen viel (0-100 s statt 633 s), größere UI-Änderungen fast nichts (450-633 s), und die Karte
     müsste immer wieder 20 min lang neu vermessen werden und sieht CSS und Übersetzungen nicht. -->

# Skills

# UI/UX Lehrer-Bereich
