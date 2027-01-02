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

## Nach den Vorlagen: eigene Blöcke und Linienwechsel
Rest der Idee „Vorlagen: eine Ebene zwischen Schule und Klasse" (Gerald, 2027-01-01). Die Linie selbst (Plätze, Kernkompetenzen, Block → Kernkompetenz, Besitzer:innen, Kopie, Klasse folgt und koppelt sich ab, Selektor am Board, MCP) ist der Change `curriculum-lines`. Der Linienwechsel mit Datum samt „Kompetenzen über die Jahre“ ist der Change `line-takeover` (archiviert 2027-01-01 als `2027-01-01-line-takeover`). Übrig:

**Später, ohne Zuschnitt:** Zwei Verordnungen nebeneinander (`gaps.md`, Vorschlag mit Versionen), FV als eigene Rolle. Der Teil „Angebote gegen geplante Seiten" ist der Change `block-page-offers` (archiviert 2027-01-02 als `2027-01-02-block-page-offers`); er beantwortet auch die Frage, ob eine Seite schon im Block als optional markiert wird (Standard/Angebot). Das Kurs-Kennzeichen „absichtlich nicht gemacht" samt dem Label „Angebot" zur Planungszeit ist der Change `course-not-done` (archiviert 2027-01-02 als `2027-01-02-course-not-done`). Die Untergrenze „mindestens eine Kernkompetenz pro gesetzlicher Kompetenz" mit der Liste für den AV ist der Change `legal-competence-floor` (archiviert 2027-01-02 als `2027-01-02-legal-competence-floor`). Die Prognose der Abdeckung (UC-M5) ist der Eintrag unten und der Change `coverage-forecast`.

Betrifft voraussichtlich `curriculum-lines`, `class-curriculum`, `competences`, `curriculum-grades`, `mcp-planning-tools`. Die UI-Arbeit mit dem Skill `impeccable`.

## Prognose der Abdeckung: welche gesetzliche Kompetenz eine Klasse heuer nicht mehr abdeckt
Herausgelöst aus „Nach den Vorlagen" (Gerald, 2027-01-02; UC-M5). Das Klassenbuch-Raster zählt schon die Stunden der Stoffplanung, die nicht mehr ins Semester passen, sagt aber nicht, welche gesetzliche Kompetenz (GK) das trifft. Entschieden: eine GK ist abgedeckt, sobald eine ihrer Kernkompetenzen beurteilt ist; unterrichtet und beurteilt werden getrennt benannt (Warnung „wird nicht mehr unterrichtet", milder Hinweis „noch nicht beurteilt"); bis Ende des laufenden Schuljahrs, Offenes aus früheren Jahren getrennt und nur aus erfassten Jahren; ein Kurs ohne Stoffplanung sagt das ehrlich, geschätzt wird nicht; zu sehen auf der Seite „Abdeckung", im Fach-Blatt am Board der Klasse, im Klassenbuch-Raster und über ein MCP-Lesetool. Es informiert nur. Ob ein anderes Fach die GK übernimmt, gehört nicht dazu.

Change: `coverage-forecast` (vorgeschlagen 2027-01-02).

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
