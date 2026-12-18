<!-- Offene Punkte, die noch nicht zu einem OpenSpec-Change geworden sind.
     Format: # <Kategorie>, darunter ## <Titel>, gefolgt von einer freien Beschreibung.
     Ein Eintrag wird gelöscht, sobald daraus ein Change unter openspec/changes/ entstanden ist
     (der Change trägt dazu die Zeile "Source: AI/open-proposals.md" in proposal.md). -->

# Directory-Search

## Offen: Aufbewahrungsregel läuft nirgends
Die 2026-09-10 beschlossene Regel — ein föderiertes Konto verschwindet, sobald ein voller LDAP-Sync es in der Quelle nicht mehr findet (Capability `realm-directory-integrity`) — ist nicht scharf geschaltet: beide Provider stehen auf `fullSyncPeriod=-1`/`changedSyncPeriod=-1`, es läuft also kein periodischer Sync. Und Keycloaks voller Sync *entfernt* von sich aus nichts; er importiert und aktualisiert nur. Was tatsächlich aufräumt, ist der Mechanismus, der beim Provider-Split am 2026-09-13 sichtbar wurde (siehe [[keycloak-dead-federation-link-deletes-on-read]]): ein Konto, dessen Provider es nicht mehr findet, wird beim nächsten Zugriff gelöscht. Zu klären, bevor die Regel als umgesetzt gilt.

Dazu am 2026-09-13 beobachtet: **manuell ausgelöste Syncs setzen `lastSync` nicht.** Nach zwei vollen Syncs über `ldap-teachers` steht dort immer noch gar kein `lastSync`, und `ldap-students` trägt unverändert seinen Wert vom 2025-10-19. Damit ist „Sync changed users" hier kein Delta: auf `ldap-teachers` beginnt das Fenster bei 1970 (also faktisch ein Full Sync), auf `ldap-students` im Oktober 2025. Solange kein periodischer Sync läuft, ist „Sync all users" die einzige Variante mit vorhersagbarem Verhalten — bei 1.978 Konten kostet sie ohnehin nur Sekunden (heute: 3,1 s für 1.721 Studenten, 1,0 s für 250 Lehrer).

# Planung

<!-- Drei Einträge, in dieser Reihenfolge; jeder baut auf dem davor auf, und alle auf dem Change
     course-timetable (Stunden eines Kurses: Wochentag + Einheit je Lehrkraft), der freie Tage ausklammert.
     Stand der Vorlagen im Korpus von secureLectures (2026-12-18, Nextcloud-Freigabe):
     - Lehrplan:       lesson-plans/WMC Curriculum 4th Year.md (auch 5th Year, POSE 3rd Year)
     - Forecast:       4-WMC-forcast/forcast.md, 5-WMC-forcast/forcast.md (nur Lehrer)
     - Stundentabelle: <Klasse>/26-27 - <Klasse> - WS.md und …SS.md (Klasse und ihre Lehrer)
     Entschieden (Gerald, 2026-12-18): Lehrplan, Forecast und Stundentabelle erzeugt und verwaltet künftig der
     Server, nicht der Markdown-Korpus; der Bestand wird übertragen, sobald das Feature steht. -->

## Mehrere Stoffplanungen pro Lehrplan, der Kurs wählt eine
Heute hat ein Lehrplan genau eine Stoffplanung (`forecast_lesson.curriculum_id`), und ein Kurs kann sie nur ein- oder ausblenden (`course.forecast`, ein Boolean). Ein Lehrer oder ein Lehrer-Gespann, das „etwas anderes macht“, kann damit nur die gemeinsame Stoffplanung ändern und trifft alle Kurse dieses Lehrplans.

Gewünscht (Gerald, 2026-12-18):
- Ein Lehrplan hat beliebig viele **Stoffplanungen**, jede ein eigener Datensatz mit Namen. Jede speist sich immer aus genau diesem einen Lehrplan; was neu ist, wird in den Lehrplan eingetragen, nicht an ihm vorbei in die Stoffplanung.
- **Ein Kurs (eine Klasse in einem Fach) wählt eine** Stoffplanung (`course.lesson_plan_id` statt des Booleans); mehrere Kurse/Klassen können dieselbe teilen.
- „Wir machen etwas anderes“: Stoffplanung kopieren, umbenennen, den eigenen Kurs darauf umhängen.
- **Rechte:** jede Lehrkraft darf alles, wie bei Lehrplänen.
- Die Lehrplan-Seite listet seine Stoffplanungen mit den Kursen, die sie verwenden. Wählt man dort eine, die genau einer der eigenen Kurse verwendet, wählt die Bar diesen Kurs mit; verwenden sie mehrere, bleibt die aktuelle Wahl der Bar.
- Die Bar (Planung → Stoffplanung) führt zur Stoffplanung *des Kurses*.
- Migration: die bestehende Stoffplanung jedes Lehrplans wird seine erste benannte; Kurse, die sie heute einblenden, zeigen auf sie.
- MCP: `list_lesson_plans`; `get_lesson_plan`/`set_lesson_plan` nehmen eine `lessonPlanId` (Anlegen ohne, mit `curriculumId`); `update_course` wählt die Stoffplanung des Kurses. Der Skill `generate-lesson-plan` legt eine neue an oder überschreibt eine bestehende.
- Folgt auf planning-names-and-tabs (Namen: Lehrplan / Stoffplanung / Lehrstoff).

## Termine (Events) im Kalender: Matura, Notenschluss
Heute kennt der Kalender (`school-calendar`) nur **freie Zeit**: `time_off` (044) hält Einträge der Schule, einer Klasse oder eines Kurses mit `kind` holiday / vacation / free, ganze Tage oder Einheiten eines Tages, und an ihnen findet kein Unterricht statt. Die Jahresansicht zeigt sie als Schraffur bzw. Muster je Art. Die Datumsauswahl (`sl-date-input`, `marks`: `{ tone, title }`) markiert Tage mit Punkt (`own`), Ring (`other`) oder durchgestrichen (`off`), mit `title` als Tooltip und im zugänglichen Namen.

Gewünscht (Gerald, 2026-12-18): **Termine**, die keine freie Zeit sind und den Unterricht nicht ausfallen lassen, im Kalender eintragen.

Entschieden (Gerald, 2026-12-18):
- **Arten:** drei feste mit je eigener fester Farbe - **Matura schriftlich**, **Matura mündlich**, **Notenschluss** (farblich besonders hervorgehoben) - und eine vierte Art **Sonstiges** mit Freitext-Namen in einer weiteren eigenen Farbe.
- **Keine Uhrzeiten:** Termine sind ganze Tage bzw. Zeiträume von Tagen (auch der Notenschluss hat keine Uhrzeit).
- **Ebenen** wie bei `time_off`: Schule, Klasse, Kurs. Matura betrifft typischerweise die Abschlussklassen, der Notenschluss die ganze Schule (je Semester).
- **Rechte:** auf Schulebene nur ein Admin, auf Klassen- und Kursebene die Lehrkräfte, die die Klasse sehen. Für freie Tage gilt das heute schon (`checkAccess` in `exam/calendar.js`: Schulebene schreibt nur ein Admin); im Proposal für Termine und freie Tage gleich halten und in UI und MCP prüfen.
- **Darstellung:** im Kalender **Punkte** (oder ein ähnliches Zeichen) statt Schraffur, damit ein Termin auf einem freien Tag und auf einem Unterrichtstag lesbar bleibt; in den **Datumsauswahlen** (Termin eines Tests, Spaltendatum, Abgabe einer Hausübung, geplanter Projektstart …) markiert, mit **Mouseover-Erklärung** (Art und Name), wie heute `marks` mit `title`. Farbe nie allein: Form bzw. Text tragen die Bedeutung mit.
- **Wirkung:** ein **Hinweis, wenn ein Test (Termin, Spalte) nach dem Notenschluss** seines Semesters liegt.
- **Sichtbar** auch auf der Startseite („Deine nächsten Stunden“ bzw. die nächsten Tage), im Lehrstoff (Info-Spalte der Woche) und **für Schüler** (ihr Lehrstoff, ggf. `/exam/my`).
- **MCP:** `get_calendar` liefert die Termine mit; ein Tool zum Setzen und Löschen (etwa `set_event`) wie `set_time_off`, mit denselben Rechten.

# Permissions

# Gradebook


# Exam


# MCP

# Server


# Tests

<!-- Geprüft und verworfen (2026-12-18): exam.test.js nach Gruppen auswählen. Mit V8-Coverage je Gruppe gemessen:
     auf Dateiebene nutzen fast alle Gruppen dieselben Dateien (frame.js, classes.js, tests.js); auf Funktionsebene
     sparen kleine Korrekturen viel (0-100 s statt 633 s), größere UI-Änderungen fast nichts (450-633 s), und die Karte
     müsste immer wieder 20 min lang neu vermessen werden und sieht CSS und Übersetzungen nicht. -->

## Zeitlimit pro Testdatei
Am 2026-12-18 hing `npm test` über eine Stunde in der Unit-Stufe, ohne dass es auffiel: `test/corpus-watcher.test.js` wartete in `afterEach` auf ein `close()`, das nie zurückkam (Fehler im Watcher, inzwischen behoben). Der Runner (`tools/test-run.mjs`) startet `node --test` ohne Zeitlimit, und weil die Spec-Ausgabe nach Datei geordnet ist, blieb auch die Ausgabe aller anderen Dateien der Stufe stehen; die Browser-Lanes starteten nie.

Idee: `--test-timeout` setzen, damit ein hängender Check nach ein paar Minuten als Fehler mit Namen endet, statt die Suite zu blockieren. Zu klären:
- Wert: Unit-Checks brauchen Sekunden, einzelne Browser-Checks unter Last auch mal eine Minute; eventuell je Lane ein eigenes Limit (unit kurz, browser länger).
- Prüfen, ob `--test-timeout` auch Hooks wie `afterEach` begrenzt oder nur Tests; falls nur Tests, bräuchte ein hängender Hook (wie hier) bräuchte zusätzlich ein Zeitlimit am Hook selbst oder ein Gesamtlimit je Lane im Runner, das den Prozess beendet und die laufende Datei meldet.
- Die Harness hat eigene Wartezeiten (Puppeteer); das Limit muss darüber liegen, damit deren aussagekräftigere Meldungen nicht verdeckt werden.

# Skills

# UI/UX Lehrer-Bereich

<!-- Sechs Proposals aus der Durchsicht vom 2026-12-16, in dieser Reihenfolge abzuarbeiten: jedes baut auf dem davor auf.
     Ein Eintrag = ein OpenSpec-Change (/opsx:propose). Material dazu:
     - Skizzen "nachher": AI/ui-review/sketches.html (im Browser öffnen; die Heute-Bilder darin fehlen im Repo,
       die Skizzen selbst sind HTML). Dieselbe Seite mit Bildern: https://claude.ai/artifact/SZCopJ1hXKLc6XAtrEjYoj
     - Screenshots "heute" neu erzeugen (Testinstanz auf 8089, synthetische Daten, ~25 min), vom Repo-Root:
       node AI/ui-review/shots/driver.mjs shots.mjs      Ausgabe: AI/ui-review/shots/png/ (gitignored)
       Teilmenge: SHOTS_FILTER='gradebook' davor. Messwerte: node AI/ui-review/shots/driver.mjs probe.mjs
     Nach jedem Proposal dieselben Screenshots neu ziehen und gegen die Skizze halten.
     Die Skizzen zeigen Aufbau und Dichte; Farben und Abstände sind nicht verbindlich. -->

## Farbige Art-Tags im Seiten-Picker, TOPICS aufgeklappt
Eingang 2026-12-18 (Gerald). Im Dialog „Seiten hinzufügen“ der Unterrichtsplanung (`pickPages` in `exam/client/handout-picker.js`) zeigen die Seiten ihre Art (PRES, EXE, TECH, …) noch nicht. Sie sollen dieselben farbigen Tags tragen wie im Curriculum-Panel und in den Zellen (`kindBadge` in `exam/client/curriculum.js`), und zwar **überall, wo eine Seite ausgesucht wird**: Plan, Curriculum, Prognose, Infoseite des Kurses, Hausübungs-Angabe (`pickHandout`).

Dazu: der Baum im Picker der Unterrichtsplanung startet mit aufgeklapptem `TOPICS/`-Ordner (Layout von secureLectures, siehe [[securelectures-topics-layout]]), statt ganz zugeklappt. Offen: nur `TOPICS` fix, oder generell „der Ordner, aus dem zuletzt gewählt wurde“?
