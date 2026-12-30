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

## Lehrplan über alle Schulstufen: was noch offen ist
Der Change `subject-curriculum` (2026-12-30) hat umgesetzt: ein Lehrplan pro Fach über alle Schulstufen, Schulstufe an Block, Gesetzes-Kompetenz, Kompetenz und Stoffplanung, die Übersichtsseite, die Seite je Schulstufe, die Schulstufe des Kurses aus dem Klassennamen und das Übernehmen eines Blocks einer anderen Schulstufe. Zwei Teile der ursprünglichen Idee (Gerald, 2026-12-30) hat er ausgelassen:

**Kompetenzen über die Jahre.** Was in einer früheren Schulstufe tatsächlich beurteilt wurde, soll in der späteren zählen (dieselben Schüler:innen). Heute sagt das Notenbuch der 5. nur, dass eine in die 4. vorgezogene Kompetenz nicht mehr geschuldet ist; ob sie in der 4. wirklich beurteilt wurde, sagt es nicht. Vor einem Change zu klären: Woran wird ein:e Schüler:in über die Jahre erkannt (Benutzername), und was gilt für Wiederholer:innen und Quereinsteiger:innen?

**Fächerkoordination.** Mehrere Fächer nebeneinander auf derselben Zeitachse (Schulstufe, Semester), und ein Block sagt, was er aus einem anderen Fach voraussetzt. Beispiel: Wann macht die POSE-Lehrkraft Java und startet mit JPA Basics, und wann kommen im Datenbank-Fach die Grundlagen dafür? Dann fällt auf, wenn ein Block vor seiner Voraussetzung liegt. Offen: ob das eine eigene Seite über mehrere Lehrpläne ist und woran eine Voraussetzung hängt (Block oder Kompetenz).

Betrifft voraussichtlich die Specs `curriculum-grades`, `competences`, `gradebook`.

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
