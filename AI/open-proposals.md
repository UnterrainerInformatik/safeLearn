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

## Stunden eines Kurses für Kolleginnen und Kollegen eintragen
Heute trägt jede Lehrkraft nur ihre **eigenen** Stunden ein (`course-timetable`: „A teacher SHALL enter and remove only their own lessons“, `PUT /courses/:id/lessons` setzt immer die Stunden des Aufrufers). Ein Admin sieht jede Klasse und kann deshalb auch dort Stunden anhaken, wo er nicht eingetragen ist; die Spec lässt das ausdrücklich stehen („An admin's lessons in a class the admin is not entered in SHALL stay“).

Anlass (Gerald, 2026-12-18): auf htl.dev hat Gerald als Admin in `4ahif · WMC` (eingetragen sind dort nur Franz und Stefan Schraml) die Stunden der Kollegen angehakt - Montag 1., 5. (`1POSEVS`, eine Zusatzstunde in WMC) und 10. Einheit. Sie stehen damit unter seinem Namen, er bekommt für sie die Warnungen „nicht vorbereitet“ auf der Startseite und der Kursseite, und die Kollegen haben die Stunden nicht. Nicht von Hand korrigieren: nach dem Change die drei Stunden den richtigen Lehrern zuordnen, Anzeigename `1POSEVS` bleibt.

Gewünscht (Gerald, 2026-12-18):
- In jeder angehakten Zelle des Stundenplans steht neben dem optionalen Anzeigenamen eine **Mehrfachauswahl der Lehrkräfte** dieser Stunde: meist 1, oft 2, selten 3.
- Damit kann eine Lehrkraft (und ein Admin) den Kollegen das Eintragen abnehmen; die Warnungen bekommen nur die, deren Stunde es ist.

Entschieden (Gerald, 2026-12-19):
- **Auswahl:** die in der Klasse eingetragenen Lehrkräfte (`class-teachers`); beim Anhaken ist man selbst vorausgewählt.
- **Rechte:** jede Lehrkraft, die die Klasse sieht, darf die Lehrkräfte jeder Stunde des Kurses setzen, wie Lehrpläne „jede Lehrkraft darf alles“; Undo wie überall.
- **Admin ohne Eintrag in der Klasse:** darf Stunden setzen, aber nicht sich selbst wählen (er steht nicht in der Auswahl) - genau der Fall oben.
- **Anzeigename** gehört zur Stunde (Zelle: Kurs, Wochentag, Einheit), nicht mehr zu einer Lehrkraft; heute steht er je Zeile `course_lesson` (Lehrkraft, Wochentag, Einheit, Name), das Datenmodell wird also umgestellt (eine Stunde mit n Lehrkräften).
- **MCP:** `update_course` nimmt je Stunde `teachers` statt nur der eigenen; `get_course` liefert sie.
- Startseite und Kursseite zählen weiter nur Stunden, deren Lehrkraft man ist.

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

## Gehalten pro Eintrag statt pro Stunde, „gekommen bis / weiter ab“
Nach planning-bricks als eigener Change vorschlagen (Gerald, 2026-12-19: erst planning-bricks fertig, dann `/clear`, dann `/opsx:propose`).

Heute ist „held“ eine Markierung der **Stunde** (`plan_held`, im Menü der Stunde, frühestens am Tag der Stunde). Push und Pull springen über gehaltene Stunden, beim Ziehen von Stunden bleiben sie stehen. „Not finished“ setzt in der nächsten nicht gehaltenen Stunde fort. Eine gehaltene Stunde ist nie „offen“, der Lesson Plan scheint dort also nicht durch. Auch die MCP-Tools (`get_lesson_log`, `set_lesson_log`, `shift_lesson_log`) tragen es.

Gewünscht:
- Gehalten ist eine Eigenschaft des **Eintrags** (Vortrag, Test, Text), nicht der Stunde. Ein Eintrag ist **geplant** oder **gehalten**; gehalten heißt fix: Er wandert beim Nachrücken nicht mit. Ein Test wird typischerweise gehalten.
- **Teilweise gehalten:** „gekommen bis: <Text>“ (z. B. „Kapitel 4“). Der Eintrag bekommt die Notiz „bis: Kapitel 4“ und wird gehalten. In der nächsten Stunde entsteht automatisch derselbe Eintrag mit „weiter ab: Kapitel 4“, der frei weiter nach hinten verschoben werden kann. Das erweitert das heutige „Not finished“ um diesen Text.
- Die **Vergangenheit bleibt immer voll änderbar**, auch zum Nachtragen für Kollegen, die nichts eintragen. Fest sind nur gehaltene Einträge.
- Am Baustein wird ein gehaltener Eintrag mit einem **✓** gezeigt.
- Bestand: Eine bisher gehaltene Stunde wird zu „alle ihre Einträge gehalten“.
- Für Schüler gilt alles in der Vergangenheit als passiert, unabhängig von „gehalten“ (das ist schon die Optik aus planning-bricks).

## Farbige Art-Tags im Seiten-Picker, TOPICS aufgeklappt
Eingang 2026-12-18 (Gerald). Im Dialog „Seiten hinzufügen“ der Unterrichtsplanung (`pickPages` in `exam/client/handout-picker.js`) zeigen die Seiten ihre Art (PRES, EXE, TECH, …) noch nicht. Sie sollen dieselben farbigen Tags tragen wie im Curriculum-Panel und in den Zellen (`kindBadge` in `exam/client/curriculum.js`), und zwar **überall, wo eine Seite ausgesucht wird**: Plan, Curriculum, Prognose, Infoseite des Kurses, Hausübungs-Angabe (`pickHandout`).

Dazu: der Baum im Picker der Unterrichtsplanung startet mit aufgeklapptem `TOPICS/`-Ordner (Layout von secureLectures, siehe [[securelectures-topics-layout]]), statt ganz zugeklappt. Offen: nur `TOPICS` fix, oder generell „der Ordner, aus dem zuletzt gewählt wurde“?
