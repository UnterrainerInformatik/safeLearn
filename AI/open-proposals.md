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


# Exam


# MCP

# Server

## Absturz, wenn eine Datei während des Scans verschwindet
Verschwindet eine Corpus-Datei, während `scanFiles` läuft, wirft das `open` ein unbehandeltes `ENOENT` und der Node-Prozess beendet sich; Docker startet ihn in Sekunden neu. Auf htl.dev am 2026-12-14 (einmal) und am 2026-12-15 (viermal, beim Aufräumen und beim Umzug nach `topics/`) passiert, auch jede größere Verschiebung in Obsidian kann es auslösen. Während eines Online-Tests wäre das ein Ausfall. Der Scan soll eine verschwundene Datei überspringen. Nebenbefund: der Watcher reagiert auch auf Nextclouds Temp-Dateien (`*.ocTransferId*.part`) und startet je Datei einen Scan.

# Skills

## generate-*-Skills: Dateinamen nach einem Muster der Instanz
Die generate-*-Skills benennen ihre Ausgaben fest (`Ex - …`, `HW - …`, `Test - …`). secureLectures verwendet seit 2026-12-15 `topics/<Jahrgang>/<Thema> (NN) <Titel> (<ART>).md`. Das Muster ist Sache der Instanz, die Skills sind Core: Sie sollen Ablageort und Namensmuster aus einer Einstellung der Instanz nehmen statt aus dem Skill-Text.
