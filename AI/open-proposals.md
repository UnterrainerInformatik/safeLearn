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

## Frage eines geschriebenen Tests korrigieren (für den Nachtermin)
Am 2026-12-08 entschieden: Der Nachtermin bekommt dieselben Fragen wie der erste Termin. Merkt Gerald, dass eine Frage zu schwer oder falsch war, will er sie sofort korrigieren. Das wiegt schwerer als die Gleichbehandlung beider Termine, und die Korrektur muss in die Benotung einfließen. Heute geht das nicht: Sobald ein Test geöffnet ist, ist sein Snapshot fix. Pool-Änderungen erreichen ihn nicht mehr, und ein Admin kann eine Frage nur ganz herausnehmen (`removeWrittenQuestion`, mit Neubewertung). Zu klären: eine Snapshot-Frage editieren (Text, richtige Antworten) mit Wirkung auf den Nachtermin, und wie die bereits geschriebenen Versuche gewertet werden (neu bewerten nach der korrigierten Lösung, Frage für alle als richtig werten, oder Gewicht ändern).

## Classroom-50-Abgabe beim Projekt gleich mit anlegen (ohne KI)
Frage von Gerald vom 2026-12-13, während project-handouts umgesetzt wurde: Kann safeLearn beim Anlegen oder Starten eines Projekts die passende Abgabe in Classroom 50 (cr50) gleich mit anlegen? Gemeint ist ein direkter Server-Aufruf über deren Schnittstelle, kein LLM. Den Abgabe-Link könnte das Modul dann als Variable (z. B. `REPO_LINK`) selbst füllen. Heute nutzt nur der Instanz-Skill `download-classroom` Classroom 50, und zwar nur zum Herunterladen (`gh teacher download`). Zu klären:
- ob Classroom 50 oder `gh teacher` das Anlegen einer Abgabe programmatisch anbietet (Schnittstelle, Authentifizierung);
- wessen Token das wäre: pro Lehrkraft oder ein Org-Token, und wo es liegt;
- ob das in den Kern gehört oder als Instanz-Erweiterung, weil Classroom 50 schulspezifisch ist.

# MCP
