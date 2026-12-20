<!-- Offene Punkte, die noch nicht zu einem OpenSpec-Change geworden sind.
     Format: # <Kategorie>, darunter ## <Titel>, gefolgt von einer freien Beschreibung.
     Ein Eintrag wird gelöscht, sobald daraus ein Change unter openspec/changes/ entstanden ist
     (der Change trägt dazu die Zeile "Source: AI/open-proposals.md" in proposal.md). -->

# Directory-Search

## Offen: Aufbewahrungsregel läuft nirgends
Die 2026-09-10 beschlossene Regel — ein föderiertes Konto verschwindet, sobald ein voller LDAP-Sync es in der Quelle nicht mehr findet (Capability `realm-directory-integrity`) — ist nicht scharf geschaltet: beide Provider stehen auf `fullSyncPeriod=-1`/`changedSyncPeriod=-1`, es läuft also kein periodischer Sync. Und Keycloaks voller Sync *entfernt* von sich aus nichts; er importiert und aktualisiert nur. Was tatsächlich aufräumt, ist der Mechanismus, der beim Provider-Split am 2026-09-13 sichtbar wurde (siehe [[keycloak-dead-federation-link-deletes-on-read]]): ein Konto, dessen Provider es nicht mehr findet, wird beim nächsten Zugriff gelöscht. Zu klären, bevor die Regel als umgesetzt gilt.

Dazu am 2026-09-13 beobachtet: **manuell ausgelöste Syncs setzen `lastSync` nicht.** Nach zwei vollen Syncs über `ldap-teachers` steht dort immer noch gar kein `lastSync`, und `ldap-students` trägt unverändert seinen Wert vom 2025-10-19. Damit ist „Sync changed users" hier kein Delta: auf `ldap-teachers` beginnt das Fenster bei 1970 (also faktisch ein Full Sync), auf `ldap-students` im Oktober 2025. Solange kein periodischer Sync läuft, ist „Sync all users" die einzige Variante mit vorhersagbarem Verhalten — bei 1.978 Konten kostet sie ohnehin nur Sekunden (heute: 3,1 s für 1.721 Studenten, 1,0 s für 250 Lehrer).

# Planung

## Reste aus homework-from-lesson-plan: Abgabe-Element, Notenbuch ohne Schüler, HÜ-Spalten ohne Angabe
Aus dem Change `homework-from-lesson-plan` (2026-12-20) bewusst ausgelassen, damit er klein bleibt:
- **Abgabe-Element in der Stoffplanung.** Ein eigener Eintrag „Abgabe von <HW-Seite>“ in einer späteren Lektion, dessen Datum statt Ausgabe + 7 Tage gilt. Heute folgt die Abgabe immer dem Ausgabetag, bis man sie im Notenbuch tippt oder den Abgabe-Baustein zieht.
- **`get_gradebook` ohne Schüler.** Eine Variante nur mit Spalten (Name, Art, Datum, Angabe, `dueFollows`), ohne Ergebnisse. Das volle Notenbuch eines Kurses ist über 50 KB groß; seit `coveredByTask` und `handoutPath` im Lehrstoff ist es seltener nötig, aber für Spalten-Überblicke immer noch der einzige Weg.
- **Hinweis für HÜ-Spalten ohne Angabe.** Ältere Spalten (CDI 1, Quarkus First Backend 1 in 4BHIF, Software Architecture Diagram in 5AHIF/5CHIF) haben keine Angabe-Datei. Sie werden darum nicht als „ausgegeben“ erkannt, und ihre HW-Seite erscheint als geplante HÜ. Ein MCP-Hinweis „Spalte ohne Angabe, passende HW-Seite im Lehrstoff gefunden: `update_column handout=...`?“ oder eine einmalige Zuordnung würde das auflösen.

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
