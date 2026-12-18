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

## Forecast als Vorlage, Kachel und Warnung
Folgechange zur Stundentabelle. Gerald unterrichtet heuer denselben WMC-Stoff in allen vierten Klassen; damit die Tabelle nicht pro Klasse neu befüllt wird, gibt es den **Forecast** (`4-WMC-forcast/forcast.md`): dasselbe Raster, aber für das Fach und den Jahrgang, heute abgeleitet aus dem Lehrplan und dem Tempo des Vorjahrs, mit zwei Tests pro Semester und Pufferwochen.

- **Forecast erzeugen oder selbst bauen:** aus dem Lehrplan (Reihenfolge und Themengebiete) und wahlweise aus der Stundentabelle einer Klasse des Vorjahrs; danach bearbeitbar wie eine Stundentabelle. Er rechnet in Unterrichtswochen, nicht in Kalenderdaten.
- **Auf eine Klasse anwenden:** der Forecast legt sich auf die echten Einheiten des Kurses und überspringt, was frei ist oder entfällt. Die Klasse hält nur ihre echten Einträge; der Forecast scheint dahinter durch (keine Kopie) und die Klasse darf abweichen (Tempo, Vorbildung).
- **Der blasse Teil rückt mit** (Gerald, 2026-12-18): wird in der Klasse geschoben, rückt der noch nicht geplante Forecast dahinter mit, damit er nie Stoff zeigt, der schon dran war.
- **Forecast in Geisterschrift:** in der Tabelle der Klasse steht für die noch nicht geplanten Einheiten der Forecast blass da, trotzdem verlinkt. So wissen die Schüler ungefähr, was kommt, und können vorlesen; sobald die Lehrkraft die Einheit plant, ersetzt der echte Eintrag den blassen.
- **Abweichung sichtbar:** pro Klasse steht, wie weit sie gegenüber dem Forecast vor oder zurück ist; ein geänderter Forecast lässt sich auf die noch nicht gehaltenen Einheiten erneut anwenden.
- **Kachel** auf der Startseite der Lehrkraft: die nächsten Einheiten mit ihrem Inhalt.
- **Warnung**, wenn für die nächste Einheit oder die nächste Woche noch nichts oder zu wenig eingetragen ist.

Offen: wie ein Forecast auf Klassen passt, deren Wocheneinheiten anders liegen oder anders auf die Lehrkräfte verteilt sind (Spalten nach Rolle statt nach Wochentag?); ob „zu wenig vorbereitet" nur leere Einheiten meint oder auch Einträge ohne Unterlage.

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
