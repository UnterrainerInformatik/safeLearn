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

## Der Watcher verliert Ordner, wenn viele Dateien auf einmal umziehen
Beobachtet am 2026-12-16 auf htl.dev beim Umzug von 188 Seiten in Themenordner (Change `securelectures-topic-folders`): chokidar 4.0.3 meldete für sechs neue, vorhandene Ordner von `TOPICS/WMC 4` `unlinkDir` und beobachtet sie seither nicht mehr. In zwei weiteren Ordnern (`(02) Java`, `(02) Quarkus`) fehlen die Watches für einen Teil der Dateien. Gemessen an den inotify-Einträgen des Prozesses. Der Index stimmt, weil jeder Scan die Platte liest. Eine spätere Änderung in einem solchen Ordner löst aber keinen Scan aus, bis irgendwo anders etwas passiert oder der Container neu startet. Zu überlegen: ein seltener Scan als Sicherheitsnetz, oder den Watcher nach einem `unlinkDir` auf einen vorhandenen Ordner neu aufsetzen.

Dabei auch gesehen: jedes Ereignis löst sofort einen vollen Scan aus, ohne Zusammenfassen. Der Umzug erzeugte über 400 Scans und 66.000 Logzeilen in einer Minute.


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

## 1 · Grundlage: ein Stil für Felder, Dialoge, Tabellen und Rückmeldungen
Zuerst, weil alle weiteren Proposals diese Bausteine verwenden. Betrifft `css/exam.css`, `exam/client/frame.js`, Spec `exam-ui-conventions` (erweitern).
Heute sind nur Buttons gestaltet. Eingabefelder und Selects sind Browser-Standard in 13 px neben 18 px Text, Dialoge haben einen dicken schwarzen Rahmen, Tabellen ein Gitter mit grauem Kopf. `css/exam.css` hat 133 Farbwerte, neun Radien und über ein Dutzend Schriftgrößen ohne Variablen.
Umfang:
- Variablen für Abstände, Radien, Rahmen-, Flächen- und Textfarben (hell und dunkel), zwei Größen für Nebentext; bestehende Werte darauf umstellen.
- Je ein Stil für Eingabefeld, Select, Checkbox, Textarea (mindestens so hoch wie Buttons), Dialog (weicher Rahmen, Schatten, Titel/Inhalt/Aktionen rechts unten) und Tabelle (Zeilenlinien statt Gitter, Kopf nur fett). Im Dunkelmodus dürfen Felder nicht reinweiß bleiben.
- Formularfeld-Muster: Beschriftung über dem Feld, Hinweis darunter; Beispielwerte nicht als Platzhalter („5AHIF“, „WMC“, „2027/28“ sehen wie ausgefüllt aus). Pflichtfelder erst nach dem Verlassen rot („Enter a date“ im Projektformular erscheint heute sofort).
- `linkButton()` sieht wirklich wie `button()` aus: Linkfarbe und Unterstreichung für `.sl-exam-action` aufheben.
- Abgelehnte Eingabe (`saveOnChange`): Grund sichtbar am Feld und per `aria-describedby`, nicht nur als `title`. Dazu eine Statusanzeige pro Seite („Alles gespeichert“ / „Speichert …“ / „1 Feld nicht gespeichert“), die den Satz „Every field is saved as it changes“ ersetzt.
- Ein Muster „Hilfe“: aufklappbarer Abschnitt oder „?“-Popover am Abschnittstitel, Zustand pro Benutzer gemerkt. Darauf umstellen: Bedienung im Notenbuch, Tastenkürzel im Pool, Erklärungen auf Projekt-, Nachtermin- und Spaltendialog-Seiten. Kurze Hinweise zu einer Entscheidung („Feedback – sieht der Schüler“) bleiben am Feld.
- Klickziele mindestens 24×24 px (WCAG 2.2); Symbole aus dem vorhandenen Lucide-Satz statt Schriftzeichen („▤“, „⋯“, Schloss, Sprechblase), mit `aria-label`.
Abnahme: kein Feld, Select oder Dialog im Modul trägt mehr Browser-Standardstil, in hell und dunkel; Skizze 4.

## 2 · Löschen in drei Stufen nach Schaden
Braucht den Dialog aus 1. Betrifft `confirmButton` in `exam/client/frame.js` und alle Aufrufer, Spec `exam-ui-conventions` („One way to confirm a destructive action“ wird ersetzt).
Heute gilt für alles der zweite Klick auf denselben Button. Ein Doppelklick löst beides aus (keine Sperrzeit), und „Test verwerfen, 20 Ergebnisse löschen“ kostet so viel wie „Schüler von der Liste nehmen“.
Umfang:
- Stufe a, rücknehmbar (Schüler von der Liste, Frage aus einem ungeschriebenen Test, Bank im Sitzplan): sofort ausführen, „Rückgängig“ für einige Sekunden anbieten. Wo der Server heute endgültig löscht, braucht es dafür ein Zurückholen.
- Stufe b, endgültig ohne Schülerdaten (leere Kategorie, geplante Sitzung, Entwurf, Spalte ohne Ergebnisse): armierter Button wie bisher, aber erst nach ~400 ms scharf.
- Stufe c, endgültig mit Schülerdaten (Test verwerfen, Sitzung beenden, Spalte mit Ergebnissen, Kurs, Klasse, Schuljahr): eigener `<dialog>`, der nennt, was verloren geht („20 Ergebnisse von 4AHIF“), mit rot beschriftetem Button. Kein Browser-Dialog.
- Jede bestehende Löschaktion einer Stufe zuordnen; die Liste in der Spec ersetzt die heutige Aufzählung.
Abnahme: ein Doppelklick löscht nirgends; jede Aktion der Stufe c nennt Zahl und Art der verlorenen Daten; Skizze 5.

## 3 · Navigation und Einstieg: Leiste, Startseite, Klassenseite
Betrifft `exam/client/bar.js`, `exam/bar.js`, `exam/client/classes.js`, Seitenrahmen; Specs `exam-navigation` (Form der Leiste), `class-roster`.
Umfang:
- Leiste als Brotkrumenzeile („2026/27 › 4AHIF › WMC › Wintersemester“): jedes Glied öffnet seine Auswahl, „Neu …“ ist deren letzter Eintrag und sagt, was angelegt wird; nicht wählbare Glieder entfallen. Pool/Tests/Notenschlüssel/Sitzplan als Reiter rechts. Am Handy eine Zeile, die sich aufklappt, nicht klebend (heute vier klebende Zeilen).
- Auf Modulseiten klappt die Korpus-Seitenleiste von selbst ein.
- Überschriften nicht mehr die Leiste wiederholen („Gradebook – WMC – 4AHIF – 2026/27 – Winter semester“ → „Notenbuch“); kleinere `h1` unter 700 px. Browser-Titel mit Namen voran („4AHIF WMC – Notenbuch“ statt „Gradebook“).
- Startseite `/exam/`: oben „Jetzt und diese Woche“ (laufende Sitzungen mit Live-Ansicht, Sitzungen der nächsten Tage, nicht freigegebene Spalten mit Ergebnissen), darunter die eigenen Kurse als Karten mit „Notenbuch“ und „Tests“. Schuljahr-Verwaltung und Aufbewahrung nach unten.
- Klassenseite: Kurse als Karten nach oben; Schülerliste darunter, „Remove“ unauffällig (rot erst beim Zeigen/Fokus), „since“ nur bei späterem Eintritt. Die Verzeichnissuche gab im Testlauf nach Enter keine Rückmeldung – nachstellen und Treffer oder „nichts gefunden“ zeigen.
- Schülerseite im Kurs und Klassenanzeige `/screen` sind bei 390 px breiter als der Bildschirm (563 bzw. 421 px).
Abnahme: von `/exam/` ins Notenbuch und in die laufende Sitzung je ein Klick; Leiste bei 390 px einzeilig; Skizzen 3, 6, 8.

## 4 · Notenbuch
Betrifft `exam/client/gradebook.js`, `css/exam.css`; Specs `gradebook-sheet`, `gradebook-note-field-active-row`, `column-grade-release`. Messwerte in `probe.mjs`.
Heute bei 1440×900: keine Schülerzeile über dem Falz, ~440 px für alle Ergebnisspalten (fünf von zwanzig), bei 390 px kein Ergebnis erreichbar.
Umfang:
- Über dem Blatt: Erklärtext hinter „Bedienung“ (Muster aus 1), ein Hinweis statt eines Balkens pro nicht freigegebener Spalte, „Config sheet“/„Grading scale“ nur einmal. „Config sheet“ heißt „Gewichtung“.
- Spaltenkopf: Name sichtbar (höchstens zwei Zeilen, abgeschnitten), Datum und Maximum klein darunter, Höhe nach Inhalt. Ändert die Regel „Name nur im Tooltip“.
- Vorschlag, Override und Note als eine Spalte: geltende Note groß, Prozent daneben, Marke für überschrieben; Override und Semesternotiz in einem Popover an der Zelle. Spart ~250 px.
- Kopf bleibt beim Scrollen unter der Leiste stehen und liegt nicht mehr über der Titelzeile der Seite (heute verdeckt ein grauer Block den Seitentitel).
- `scroll-padding` in Breite der stehenden Spalten: eine per Tastatur erreichte Zelle ist immer ganz sichtbar (heute halb verdeckt bzw. rechts abgeschnitten).
- Notiz zur Zelle als Popover statt als zusätzliche Spaltenbreite (heute wächst die Tabelle von 2.059 auf 2.587 px).
- Unter ~700 px klebt nur die Namensspalte, Namen gekürzt („Aigner L.“).
- Schülerseite im Kurs: „Whole year“ erst zeigen, wenn es dort etwas gibt.
Abnahme: bei 1440×900 mindestens zwölf Schülerzeilen und zehn Ergebnisspalten sichtbar; bei 390 px mindestens zwei Ergebnisspalten neben dem Namen; Skizze 1.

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
