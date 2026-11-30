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

## Default-Anteil des Wintersemesters an der Jahresnote: 40 % statt 50 %
Ein neuer Kurs soll das WS standardmäßig mit 40 % in die Jahresnote einrechnen statt mit 50 %; das SS zählt dann 60 %. Der Wert bleibt pro Kurs änderbar (Feld `winterShare` auf der Kursseite, `exam/client/classes.js`).

Stellen, an denen 50 steht: der Parameter-Default von `createCourse` (`winterShare = 50`, `exam/classes.js`) und der Spalten-Default `winter_share INTEGER NOT NULL DEFAULT 50` aus `exam/migrations/004-assessment-columns.sql`. Für die Spalte braucht es eine neue Migration oder die Entscheidung, dass nur der Default im Code zählt. Tests, die sich auf 50 verlassen, nachziehen.

Zu klären:
- Bestehende Kurse bleiben, wie sie sind. Sie umzustellen würde laufende Jahresnoten verändern.
- `copyCourse` (Jahreswechsel) übernimmt den Anteil des Quellkurses. Bleibt das so, oder bekommen kopierte Kurse den neuen Default?

# Exam

## Redesign: Dialog „Neue Klasse“
Der Dialog `class-new` (`exam/client/classes.js`, geöffnet aus der Leiste) wächst mit seinen Listen: bei einer langen Schülerliste aus dem Directory und einer langen Lehrerliste schiebt er die Knöpfe zum Abschließen bzw. Abbrechen unter den unteren Bildschirmrand. Der Dialog ist dann nicht mehr bedienbar. Die Klasse `sl-exam-checklist-long` lässt zwar die einzelne Liste scrollen, das reicht aber nicht, sobald mehrere lange Listen untereinander stehen. Gesucht ist ein Layout, bei dem die Aktionsknöpfe immer sichtbar bleiben, etwa durch eine feste Fußzeile und einen scrollenden Inhaltsbereich mit einer Höhe von höchstens dem Viewport. Ebenfalls prüfen: die anderen Dialoge der Leiste (`year-new`, `course-new`).

## Live-View: momentane Note während des Schreibens
In der Live-View eines Online-Tests soll für die Lehrkraft neben jedem Schüler die **momentane Note** stehen, nicht erst nach der Abgabe. Regel: eine nicht beantwortete Frage zählt wie eine falsche. Alle starten also bei 5, und die Note verbessert sich (hoffentlich) mit jeder richtig beantworteten Frage.

Anknüpfungspunkte: Antworten werden schon während des Versuchs gespeichert (`saveAnswer`, `exam/attempts.js`), und `scoreAttempt` rechnet auch auf einem laufenden Versuch, weil eine fehlende Antwort dort ohnehin 0 Punkte gibt. Die Live-View zeigt heute `score`/`grade` nur für abgegebene Versuche (`gradeOf` in `exam/live.js`, Design-Entscheidung D5: nur für Lehrkräfte, aus der View für die Klasse entfernt). Das muss genauso bleiben: die momentane Note erscheint nie auf der Beamer-/Klassenansicht.

Zu klären:
- Muss das Live-Event beim Speichern einer Antwort die Neuberechnung auslösen, oder reicht der bestehende Fortschritts-Push?
- Kosten: `scoreAttempt` pro Speichern und Schüler; vermutlich unkritisch, aber bei 30 gleichzeitig Schreibenden prüfen.
- Sichtbar unterscheiden zwischen „momentan“ und „endgültig nach Abgabe“, etwa kursiv oder gedämpft, bis abgegeben ist.
- Tests mit Freitextfragen: die werden händisch bewertet, also ist die automatische Note nur eine Untergrenze. Kennzeichnen oder für solche Tests weglassen.
- Nur Online-Tests; Tests auf Papier haben während des Schreibens keine Antworten im System.

## Sitzplan: Leseansicht auf die Tische zuschneiden
Wenn ein Sitzplan nur angezeigt und nicht bearbeitet wird, soll das Raster nicht das volle Feld von 12 × 9 Zellen zeigen, sondern nur die achsenparallele Bounding Box der Bänke: alle vier Wände rücken herein, bis sie auf einen Tisch stoßen. Leere Zeilen und Spalten am Rand, in denen keine Bank steht, fallen weg. Lücken *zwischen* Bänken bleiben, da sie die Raumaufteilung zeigen.

Betroffen sind alle Leseansichten von `SeatingGrid` (`exam/client/seating.js`): das Popup aus der Leiste (D10), die Live-View, die Planansicht der Anwesenheitsseite und die Anordnung eines Termins. Der Editor zeigt weiter das ganze Raster, weil man dort Bänke auch an den Rand stellen will. Heute zeichnet `draw` die Zellen über `plan.width`/`plan.height` und die Bänke bei `grid-column: x + 1`, `grid-row: height - y`. Beim Zuschneiden werden also die Spalten und Zeilen um die Box verschoben und die CSS-Variablen `--sl-seating-columns`/`--sl-seating-rows` auf die Größe der Box gesetzt.

Zu klären:
- Die Lehrerwand (`sl-exam-seating-front`) bleibt unten. Rückt sie auch herein, wenn die vorderste Reihe leer ist? Laut Wunsch ja, alle Wände.
- Ein Plan ohne Bänke: leeres volles Raster oder ein Hinweis?
- Die Liste der Schüler ohne Platz neben dem Raster bleibt unverändert.
- Werden die Zellen dadurch größer, weil weniger Spalten die Breite teilen, oder behalten sie ihre Größe? Die Live-View hält die Sitzgröße heute bewusst fest (Commit 96462d4).
