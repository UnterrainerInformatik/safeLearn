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

# Korpus

## secureLectures: Handout-Ordner unter `handouts/` zusammenführen
Im secureLectures-Korpus (Nextcloud-Freigabe) die Ordner `tests`, `homework`, `quickies` (vorher `templates-quickies`) und `projects` in einen gemeinsamen Ordner `handouts/` verschieben. Dabei beachten:
- **Wiki-Links:** alle `[[...]]`-Links und Embeds, die auf Dateien in diesen Ordnern zeigen (mit Pfadanteil), müssen nachgezogen werden.
- **DB:** Korpus-Pfade stehen bereits in der Exam-DB (`exam.sqlite` auf babylon5) — z. B. Tests, Projekt-Handouts, Homework-Handouts. Die gespeicherten Pfade brauchen eine Migration auf den neuen Ort (gezielte UPDATEs, vorher Backup), sonst zeigen bestehende Referenzen ins Leere.
- Klären, ob die Umstellung als einmalige Migration (Skript/Tool) in safeLearn gebaut wird (App-Code gehört upstream, vgl. secureLectures-is-downstream) oder rein als Daten-Operation auf der Instanz läuft.
