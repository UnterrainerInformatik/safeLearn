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

# Abgabe-Plattformen (Classroom 50 und Alternativen)

Ergebnis des Explore vom 2026-12-13. Ziel: Man muss Classroom 50 (cr50) im Alltag nicht mehr selbst öffnen. Was cr50 heute von Hand verlangt, macht der safeLearn-Server allein, „ohne KI“: Der Server löst es selbst aus, nicht Gerald gemeinsam mit einem LLM. Die Minimalversion ohne Plattform ist ein händisch eingetragener Abgabe-Link pro Projekt, so wie bei den manuellen Tests; eine andere Instanz baut sie gerade parallel („Projects so bauen wie manual Tests“). Ist eine Plattform konfiguriert, schaltet sie die Automatik für Projekte, manuelle Tests, Hausübungen usw. frei. Schnittstellen sind UI und MCP. Faustregel: Was eine Lehrkraft ohnehin mit einem LLM macht (Download, Grading), gibt es nur über MCP.

Fakten aus der Recherche:
- cr50 hat keinen eigenen Server und keine eigene API. Der ganze Zustand liegt als Dateien in `<org>/classroom50/<classroom>/`: `classroom.json`, `assignments.json`, `roster.csv` (`username,first_name,last_name,email,section,github_id,role`), `teams.json`, `scores.json`. Weboberfläche und `gh teacher` schreiben über die GitHub-REST-API, jede Änderung ist ein Commit mit optimistischer Retry-Schleife (Rebase bei Konflikt). Das Schüler-Repo `<classroom>-<slug>-<github-user>` legt der Schüler beim Annehmen mit seinem eigenen Token an.
- Der Link zum Annehmen ist berechenbar (`web/src/util/acceptLink.ts` in foundation50/classroom50): `https://classroom50.org/<org>/<classroom>/assignments/<slug>/accept`, bei einer geschützten Klasse mit `?k=<secret>`. Woher das Secret kommt, ist noch nachzusehen (vermutlich `classroom.json`).
- `gh teacher login` fordert die Scopes `admin:org`, `read:org`, `repo` und `workflow` an; die Lehrkraft ist Org-Owner. Gruppen-Teams und Einladungen brauchen `admin:org`.
- Heutige Abläufe in cr50: Schüler einladen, Abgaben anlegen, Einladungs-Link kopieren, Roster nachkorrigieren, Abgaben sperren, Gruppen anlegen, eine Abgabe pro Gruppe anlegen, Repos herunterladen (das erledigt schon der Instanz-Skill `download-classroom`).

## Roster aus safeLearn nach Classroom 50 abgleichen
Der safeLearn-Roster (Keycloak) wird führend. Der Server gleicht `roster.csv` über die E-Mail ab, lädt fehlende Schüler per Mail ein (cr50 kann das ohne GitHub-Konto) und trägt Vor- und Nachname nach. Das ersetzt „Einladungen“ und „Roster nachkorrigieren“, und `download-classroom` findet danach keine `NO NAME IN ROSTER` mehr. Zu klären: ob die E-Mail in `roster.csv` die Schul-Mail ist, wie Abgänger behandelt werden (aus dem Roster nehmen oder stehen lassen), wann abgeglichen wird (beim Speichern des Rosters, beim Anlegen einer Abgabe, per Knopf) und dass Einladungen ein Zustand mit Rückmeldung sind (offen/angenommen).

## Abgaben automatisch sperren
Mit dem Ende des Projekts bzw. der Fälligkeit sperrt der Server die Abgabe (`assignment lock`), beim Neustart entsperrt er sie wieder; dazu ein manueller Schalter in der UI. Das ersetzt „Abgaben sperren“. Entschieden am 2026-12-13: Was `lock` in cr50 genau bewirkt, ist unbekannt. Vermutlich kann nach der Deadline noch committet werden, und verspätete Abgaben erscheinen in cr50 mit Warnung. Das reicht, Schülerrechte auf den Repos werden nicht herabgesetzt. Beim Umsetzen nur nachsehen, ob `lock` das Annehmen blockiert, und den Befund im Design festhalten.

## Projektgruppen als Classroom-50-Gruppenabgabe
Das Feature, wegen dem das alles gemacht wird. Die Gruppen aus project-handouts (Handout 1..10 = Gruppe) werden in cr50 abgebildet. Entschieden am 2026-12-13: Beide Varianten werden angeboten, Gerald hat beide schon gebraucht. Gewählt wird beim Anlegen, weil man es dann in der Regel schon weiß. (a) Eine Team-Abgabe (`--mode team`, `--team-formation teacher`): Die Teams werden aus den safeLearn-Gruppen erzeugt (`teams.json` + GitHub-Teams `classroom50-group-<hash>-<n>`), alle starten vom selben Template, und es gibt einen Link. (b) Eine Abgabe pro Gruppe/Handout: Jede hat ein eigenes Template und einen eigenen Link, und jede Gruppe sieht im Handout ihren eigenen Link. Achtung: Seit project-handouts gilt eine Variable für das ganze Projekt (`project_variable`), nicht pro Handout. Für (b) muss das Modul den Link pro Gruppe selbst füllen, wie `CLASS`/`DATE`, oder es braucht Werte pro Handout. Noch zu klären: Gruppenwechsel nach dem Annehmen (in (a) die Team-Mitgliedschaft ändern, das Repo bleibt; in (b) bekommt der Schüler den Link der neuen Gruppe, das alte Repo bleibt); GitHub-Name ↔ safeLearn-Schüler über den Roster-Abgleich; `admin:org`-Rechte des Tokens.

## Abgaben herunterladen über MCP
Nur MCP, keine UI (Faustregel). Ein MCP-Tool liefert pro Abgabe die Repos mit der Zuordnung zum Schüler (Name aus safeLearn statt aus `roster.csv`), damit `download-classroom` nicht mehr umbenennen und raten muss. Geklont wird weiterhin lokal mit dem eigenen `gh`, weil die Abgaben nie auf den Server und in keine Freigabe gehören. Zu klären: ob der Skill dann zum Kern-Skill wird (provider-neutral) und ob `scores.json` gleich mitkommt.

# MCP
