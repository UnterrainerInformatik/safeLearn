<!-- Offene Punkte, die noch nicht zu einem OpenSpec-Change geworden sind.
     Format: # <Kategorie>, darunter ## <Titel>, gefolgt von einer freien Beschreibung.
     Ein Eintrag wird gelöscht, sobald daraus ein Change unter openspec/changes/ entstanden ist
     (der Change trägt dazu die Zeile "Source: AI/open-proposals.md" in proposal.md). -->

# Directory-Search

## Offen: Aufbewahrungsregel läuft nirgends
Die 2026-09-10 beschlossene Regel — ein föderiertes Konto verschwindet, sobald ein voller LDAP-Sync es in der Quelle nicht mehr findet (Capability `realm-directory-integrity`) — ist nicht scharf geschaltet: beide Provider stehen auf `fullSyncPeriod=-1`/`changedSyncPeriod=-1`, es läuft also kein periodischer Sync. Und Keycloaks voller Sync *entfernt* von sich aus nichts; er importiert und aktualisiert nur. Was tatsächlich aufräumt, ist der Mechanismus, der beim Provider-Split am 2026-09-13 sichtbar wurde (siehe [[keycloak-dead-federation-link-deletes-on-read]]): ein Konto, dessen Provider es nicht mehr findet, wird beim nächsten Zugriff gelöscht. Zu klären, bevor die Regel als umgesetzt gilt.

Dazu am 2026-09-13 beobachtet: **manuell ausgelöste Syncs setzen `lastSync` nicht.** Nach zwei vollen Syncs über `ldap-teachers` steht dort immer noch gar kein `lastSync`, und `ldap-students` trägt unverändert seinen Wert vom 2025-10-19. Damit ist „Sync changed users" hier kein Delta: auf `ldap-teachers` beginnt das Fenster bei 1970 (also faktisch ein Full Sync), auf `ldap-students` im Oktober 2025. Solange kein periodischer Sync läuft, ist „Sync all users" die einzige Variante mit vorhersagbarem Verhalten — bei 1.978 Konten kostet sie ohnehin nur Sekunden (heute: 3,1 s für 1.721 Studenten, 1,0 s für 250 Lehrer).

# Planung

## HÜ- und Projekt-Bausteine: Name aus der Angabe, Bausteine sichtbar gekoppelt
Gerald (2026-12-20): Im Lehrstoff lässt sich der rote HÜ-Ausgabe-Baustein nicht seinem Abgabe-Baustein zuordnen, außer die Notenbuch-Spalte heißt genau wie die Angabe. Heute zeigen beide Bausteine (`taskWords` in `exam/client/held-controls.js`, `plannedIn` in `exam/client/classes.js`) den Spaltennamen (`assessment.name`); die Angabe-Seite hat ihren eigenen Titel, z. B. „(01) CDI 1 (EXE)“, und der Abgabe-Baustein sagt nicht, wann ausgegeben wurde. Den Namen ganz zu streichen geht nicht: Notenbuch-Spaltenkopf, Notenansicht der Schüler und MCP brauchen ihn, eine HÜ ohne Angabe-Datei hätte keinen, ein Projekt mit mehreren Gruppen-Angaben hat mehrere, ein Test hat keine Angabe. Als **ein** Change umsetzen:
1. **Name aus der Angabe als Vorgabe (HÜ, Projekt):** Das Namensfeld wird optional. Leer gilt der Titel der Angabe (HÜ: der Seitentitel; Projekt: der gemeinsame Teil der Gruppen-Angaben, sonst der von Gruppe 1). Wechselt die Angabe, zieht der Name nach, solange er nicht von Hand geändert wurde. Tests behalten den Pflichtnamen.
2. **Ausgabe- und Abgabe-Baustein sichtbar gekoppelt:** Zeigen oder Fokussieren hebt das Gegenstück hervor; der Abgabe-Baustein zeigt zusätzlich „ausgegeben <Datum>“; weicht der Titel der Angabe vom Spaltennamen ab, steht er klein darunter.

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
