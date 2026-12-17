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

## 5 · Tests, Testseite und Live-Ansicht
Betrifft `exam/client/tests.js`, `exam/client/live.js`, `exam/client/projects.js`; Specs `online-test`, `offline-test`.
Umfang:
- Testseite: Kopf mit Zustandsmarke (Entwurf / geplant / läuft / geschrieben) in den Zeilenfarben der Testliste und einer Aktionszeile (Vorschau, Lösung, Auswertung, ⋯ mit Umbenennen, Kopieren, Verwerfen). Umbenennen nicht mehr als immer offenes Feld. Sitzungen als Tabelle (Termin, Dauer, Teilnehmer, Stand, Aktionen) samt Nachtermin. Die Klammersätze werden Tooltips. Beim Papier-Test stehen zwei Überschriften „Questions“ hintereinander.
- Live-Ansicht: einzeilige Zeilen (Verdacht als kurze Marke, Details und „Unbind browser“ im Zeilenmenü), Sortierung auffällig → schreibt → nicht begonnen → abgegeben, die Zähler als Filter, klebender Kopf. „Discard test“ raus aus der Live-Ansicht, „End now“ abgesetzt rechts (Stufe c aus 2), Verlängern als „+5 min“ mit Einheit. Unter 700 px Karten statt Tabelle.
- Testliste: Kurse ohne Test einzeilig; Projekte als eigener Reiter oder Titel „Tests und Projekte“; im Projektformular heißt das Feld nicht „Name of the test“ (`exam.tests.nameLabel` in `projects.js`).
- Erst nachstellen, dann entscheiden: `/exam/tests/:id/solution` warf im Testlauf wiederholt „Maximum call stack size exceeded“ in der Konsole (die Harness sperrt fremde Hosts, das kann mitspielen).
Abnahme: Live-Ansicht zeigt bei 1440×900 mindestens fünfzehn Schüler, Auffällige zuoberst; Skizzen 2 und 7.

## 6 · Fragenpool und Frageneditor
Betrifft `exam/client/pool.js`, `exam/client/pool-tree.js`, `exam/client/question-editor.js`; Specs `question-pool`, `question-editor`.
Umfang:
- Fehler: der Editor zeigt das Wort „null“ unter „Antwort hinzufügen“, wenn die Frage nur in geschriebenen Tests steckt. `drawReach()` ruft `replaceChildren(null, <p>)`, und das macht aus `null` Text. Leere Einträge herausfiltern, andere `replaceChildren`/`append` mit bedingten Kindern mitprüfen.
- Pool-Liste: Eintrag auf zwei Zeilen (Titel + Typ-Marke, Textanfang einzeilig), Pfad nur ohne gewählte Kategorie. Heute sind bei 1440 px vier Fragen sichtbar.
- Baum: Menü-Symbol erst beim Zeigen/Fokus; Tastenkürzel hinter das Hilfe-Muster aus 1.
- Vorschau schiebt sich unter ~1.200 px über die Liste statt als dritte Spalte.
- Beim Zusammenstellen eines Tests: „show retired“ und „only the chosen ones“ sehen gleich aus; das zweite als Umschalter „Alle | Gewählte“ an der Liste.
- Editor: Werkzeugleiste nur am Feld mit dem Cursor (heute zehn Leisten bei vier Antworten); Kategorie-Select zeigt den ganzen Pfad.
Abnahme: Pool zeigt bei 1440×900 mindestens zehn Fragen; kein „null“ im Editor.
