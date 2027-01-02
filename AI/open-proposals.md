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

**Später, ohne Zuschnitt:** Die Prognose der Abdeckung (UC-M5), zwei Verordnungen nebeneinander (`gaps.md`, Vorschlag mit Versionen), FV als eigene Rolle. Der Teil „Angebote gegen geplante Seiten" ist der Change `block-page-offers` (archiviert 2027-01-02 als `2027-01-02-block-page-offers`); er beantwortet auch die Frage, ob eine Seite schon im Block als optional markiert wird (Standard/Angebot). Das Kurs-Kennzeichen „absichtlich nicht gemacht" samt dem Label „Angebot" zur Planungszeit ist der Change `course-not-done` (archiviert 2027-01-02 als `2027-01-02-course-not-done`). Die Untergrenze „mindestens eine Kernkompetenz pro gesetzlicher Kompetenz" mit der Liste für den AV ist der Eintrag unten und der Change `legal-competence-floor`.

Betrifft voraussichtlich `curriculum-lines`, `class-curriculum`, `competences`, `curriculum-grades`, `mcp-planning-tools`. Die UI-Arbeit mit dem Skill `impeccable`.

## Untergrenze: mindestens eine Kernkompetenz pro gesetzlicher Kompetenz, Liste für den AV
Herausgelöst aus „Nach den Vorlagen" (Gerald, 2027-01-02). Eine Vorlage braucht pro gesetzlicher Kompetenz mindestens eine Kernkompetenz; heute sagt das nur die erste Seite eines Lehrplans, pro Jahrgang und für die gerade gewählte Vorlage. Entschieden: eine eigene Seite „Abdeckung" pro Schulart (vom Board der Schulart und aus der Planungs-Liste der Leiste), dazu ein MCP-Lesetool; jede Lehrkraft liest sie; geprüft werden alle Vorlagen und die eigenen Planungen der Klassen, Vorlagen ohne Klasse getrennt am Ende; zwei Befunde getrennt benannt („GK ohne KK" und „GK hat KKs, aber kein genutzter Block deckt eine davon"); nichts blockiert; dazu ein Zähler im Band der ersten Seite und im Fach-Blatt am Board. AV = Admin. Die Prognose (UC-M5) gehört nicht dazu.

Change: `legal-competence-floor` (vorgeschlagen 2027-01-02).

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
