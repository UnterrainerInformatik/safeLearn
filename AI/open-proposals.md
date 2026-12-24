<!-- Offene Punkte, die noch nicht zu einem OpenSpec-Change geworden sind.
     Format: # <Kategorie>, darunter ## <Titel>, gefolgt von einer freien Beschreibung.
     Ein Eintrag wird gelöscht, sobald daraus ein Change unter openspec/changes/ entstanden ist
     (der Change trägt dazu die Zeile "Source: AI/open-proposals.md" in proposal.md). -->

# Reader

<!-- Zwei Changes, in dieser Reihenfolge. Beide am 2026-12-24 mit Gerald durchgesprochen; "entschieden" kommt von
     Gerald, "Vorschlag" von Claude und ist noch nicht ausdrücklich bestätigt. -->

## 1. Lehrstoff-Knopf in der oberen Leiste und Lehrstoff als Startseite
Die Lehrstoff-Seite eines Kurses (Raster der Wochen, darunter die Info-Seite des Kurses) ist für die Schüler die wichtigste Übersicht. Heute kommen sie nur über „Tests“ (`/exam/my`) und dort über den Link beim Kurs hin. Klein und unabhängig, daher zuerst. (Gerald, 2026-12-24)

**Entschieden:**
- Neben dem Knopf „Tests“ steht ein Knopf zum Lehrstoff. Bei einem Kurs führt er direkt auf die Lehrstoff-Seite, bei mehreren öffnet er eine Auswahl.
- Jeder kann einstellen, ob er auf der Lehrstoff-Seite startet.

**Vorschlag:**
- Der Knopf heißt „Lehrstoff“ wie die Seite, auf dem Handy nur das Symbol. Die Auswahl nennt Fach und Klasse. Ohne Kurs mit Lehrstoff erscheint kein Knopf.
- Der gewählte Kurs ist derselbe wie der gemerkte Kurs der Seitenleiste (Einstellung `gc`).
- Nur für Schüler; Lehrkräfte erreichen den Lehrstoff ihrer Kurse über die Startseite des Exam-Moduls.
- Die Einstellung steht im Einstellungsmenü des Readers („Starten mit: Startseite / Lehrstoff“). Sie gilt nur beim Einstieg über die Startadresse, nicht bei Links auf eine Seite; das Haus-Symbol führt weiter zur Startseite. Bei mehreren Kursen öffnet sich der zuletzt gewählte, ohne Kurs mit Lehrstoff bleibt es bei der Startseite.

**Offen für Gerald:** Voreinstellung Startseite (Vorschlag, ändert für niemanden etwas) oder für Schüler gleich Lehrstoff?

**Stellen im Code:** Knopf „Tests“ in `obsidian.js` (`slExamsButton`), Startadresse in `app.js` (`app.get("/")`, `getStartPage`), Einstellungen in `reader-preferences.js`, Kurse des Lesers in `exam/guide.js` (`lessonGuideCourses`).

## 2. Stoff-Navigation: Reiter aus dem Lehrplan über dem Dateibaum
Die Navigation soll durch den Stoff des gewählten Kurses führen: „Schön, dass es 21 JPA-Seiten gibt, gemacht haben wir diese 2, und nächste Woche kommen die beiden anderen.“ Ersetzt die frühere Idee, die Nummern im Dateibaum aus dem Lehrplan zu nehmen. Baut die Seitenleiste aus `reader-lesson-guide` um. (Gerald, 2026-12-23, neu gefasst am 2026-12-24)

**Drei Stufen:** Lehrplan (curriculum) = geplant für das Fach, mit Alternativen; Stoffplanung (lesson plan, im Code `forecast`) = geplant für die Klasse (im System gehört sie zum Lehrplan, der Kurs wählt eine); Lehrstoff (lesson log, im Code `plan`) = nächste Zukunft und erledigte Vergangenheit.

**Jede Ansicht hat eine Aufgabe:** Lehrstoff-Seite = was ist wann, was ist abzugeben, wann ist Test; Stoff-Ansicht = welche Seiten gehören zum Thema, in welcher Reihenfolge; Dateibaum = was gibt es sonst noch.

**Entschieden:**
- Die Reiter am linken Rand sind die Blöcke des Lehrplans (Block = Abschnitt mit Überschrift), in dessen Reihenfolge.
- Einen Reiter bekommt nur ein Block, aus dem Seiten in Lehrstoff oder Stoffplanung vorkommen. Die Reiter sind lückenlos durchgezählt: Kommen Seiten aus dem 1. und dem 3. Block vor, sind es die Reiter 1 und 2.
- Ein Klick auf einen Reiter öffnet die Seiten dieses Blocks, durchnummeriert nach dem Vorkommen im Lehrstoff und, was dort nicht steht, nach dem Vorkommen in der Stoffplanung.
- Ein offener Reiter ist die Stoff-Ansicht. Sie stülpt sich über den Dateibaum und ist leicht in der Farbe des Reiters eingefärbt, damit man sofort sieht, dass sie offen ist. Ein zweiter Klick auf den Reiter schließt sie.
- Die Wochen erscheinen in der Stoff-Ansicht, nicht im Dateibaum; einen eigenen Reiter für die Woche gibt es nicht.
- Der Dateibaum bleibt und zeigt alle sichtbaren Seiten. Die aus Lehrstoff und Stoffplanung sind farblich hervorgehoben, beide gleich: Schüler sollen vorlernen dürfen.
- Eventuell: Ist im Dateibaum eine Seite offen, die im Stoff vorkommt, führt ein Sprung in die Stoff-Ansicht.

**Vorschlag:**
- Den Sprung fix einbauen, als Zeile über dem Baum: „Im Stoff: 2 JPA · 22.12.“; er öffnet den Reiter und hebt die Seite hervor.
- Die Wochen sind Zwischenüberschriften in der Liste (Letzte Woche, Diese Woche, Nächste Woche, KW …), „Heute“ ist markiert, neben jeder Seite steht das Datum. Der Umschalter „Lehrstoff / Alle Seiten“ entfällt.
- Der Reiter mit der heutigen oder nächsten Stunde trägt eine Markierung und ist beim ersten Besuch offen.
- Die Stoff-Ansicht zeigt nur Seiten und Wochen; Texte, Abgaben, Tests und freie Tage stehen auf der Lehrstoff-Seite (Change 1).
- Im Reiter einfache Nummern (1, 2, 3), im Dateibaum und auf der Seite weiter die Nummer aus dem Dateinamen (4.05). Die Nummern im Reiter sind je Klasse verschieden und verschieben sich mit der Planung.
- Seiten aus Lehrstoff oder Stoffplanung ohne Block kommen in einen letzten Reiter ohne Nummer.
- „Gemacht“ heißt für Schüler „Datum vorbei“; das Abhaken bleibt ihnen wie bisher verborgen.
- Vorher/Nachher am Seitenende folgt weiter dem Lehrstoff des gewählten Kurses.
- Ohne Kurs, ohne Lehrplan oder ohne Exam-Modul bleiben Baum und Reiter wie heute.
- Schrift und Kürzel (PRES, EXE) müssen auf der getönten Fläche hell und dunkel lesbar bleiben.

**Zu beachten:** Lehrpläne sind für Schüler gesperrt. Neu sehen sie die Blocktitel und die Zuordnung der Seiten; der übrige Lehrplan bleibt verborgen.

**Befund (htl.dev, 2026-12-23):**
- 94 von 189 Seiten unter `TOPICS/` stehen in einem Lehrplan, 95 in keinem.
- Blöcke sind keine Ordner: `(01) Web` kommt in WMC 4 im ersten und im sechsten Block vor, und der erste Block enthält Seiten aus `POSE 3`.
- `plan_entry.item_id` verbindet einen Eintrag im Lehrstoff mit seinem Lehrplan-Punkt; von Hand eingetragene Seiten gehen über den Pfad.

# Directory-Search

## Offen: Aufbewahrungsregel läuft nirgends
Die 2026-09-10 beschlossene Regel — ein föderiertes Konto verschwindet, sobald ein voller LDAP-Sync es in der Quelle nicht mehr findet (Capability `realm-directory-integrity`) — ist nicht scharf geschaltet: beide Provider stehen auf `fullSyncPeriod=-1`/`changedSyncPeriod=-1`, es läuft also kein periodischer Sync. Und Keycloaks voller Sync *entfernt* von sich aus nichts; er importiert und aktualisiert nur. Was tatsächlich aufräumt, ist der Mechanismus, der beim Provider-Split am 2026-09-13 sichtbar wurde (siehe [[keycloak-dead-federation-link-deletes-on-read]]): ein Konto, dessen Provider es nicht mehr findet, wird beim nächsten Zugriff gelöscht. Zu klären, bevor die Regel als umgesetzt gilt.

Dazu am 2026-09-13 beobachtet: **manuell ausgelöste Syncs setzen `lastSync` nicht.** Nach zwei vollen Syncs über `ldap-teachers` steht dort immer noch gar kein `lastSync`, und `ldap-students` trägt unverändert seinen Wert vom 2025-10-19. Damit ist „Sync changed users" hier kein Delta: auf `ldap-teachers` beginnt das Fenster bei 1970 (also faktisch ein Full Sync), auf `ldap-students` im Oktober 2025. Solange kein periodischer Sync läuft, ist „Sync all users" die einzige Variante mit vorhersagbarem Verhalten — bei 1.978 Konten kostet sie ohnehin nur Sekunden (heute: 3,1 s für 1.721 Studenten, 1,0 s für 250 Lehrer).

# Planung

# Permissions

# Gradebook


# Exam

## Testseite der Schüler: immer nur eine Frage, nur vorwärts
Die Seite, auf der Schüler einen Online-Test schreiben (`exam/client/attempt.js`). Vorgehen: zuerst ein Explore mit `impeccable`, dann der Change. (Gerald, 2026-12-23)

**Fix entschieden:**
- Es ist immer nur **eine** Frage sichtbar. Die Reihenfolge ist wie bisher pro Schüler gemischt.
- Mit „Weiter“ geht es zur nächsten Frage, **zurück geht es nicht mehr**.
- Das letzte „Weiter“ gibt den Test ab.
- Der Fortschritt wird im Verhältnis zur Anzahl der Fragen des aktuellen Tests angezeigt (z. B. „Frage 4 von 12“).

**Warum:** Schüler sollen eine Frage nicht stumm stehen lassen können, damit der Nachbar sie abschreibt.

**Im Explore zu klären:**
- Durchsetzung am Server: Er darf nur die aktuelle Frage ausliefern und für verlassene Fragen keine Antwort mehr annehmen. Sonst reichen Neuladen oder die Entwicklerwerkzeuge, um zurückzukommen.
- Neuladen, Absturz oder zweites Gerät: Der Schüler landet wieder bei der aktuellen Frage.
- „Weiter“ ohne Antwort: erlaubt, mit Rückfrage oder gesperrt? Und braucht das letzte „Weiter“ eine Bestätigung wie heute die Abgabe?
- Eine lange offen gelassene Frage bleibt weiter abschreibbar: reicht die Gesamtzeit, oder braucht es eine Zeit pro Frage?
- Gilt es für jeden Test oder ist es pro Test einstellbar? Was gilt für laufende Tests beim Ausrollen, für die Vorschau der Lehrkraft und für Freitextfragen?
- Live-Ansicht der Lehrkraft: zeigen, bei welcher Frage jeder steht?


# MCP

# Server


# Tests

<!-- Geprüft und verworfen (2026-12-18): exam.test.js nach Gruppen auswählen. Mit V8-Coverage je Gruppe gemessen:
     auf Dateiebene nutzen fast alle Gruppen dieselben Dateien (frame.js, classes.js, tests.js); auf Funktionsebene
     sparen kleine Korrekturen viel (0-100 s statt 633 s), größere UI-Änderungen fast nichts (450-633 s), und die Karte
     müsste immer wieder 20 min lang neu vermessen werden und sieht CSS und Übersetzungen nicht. -->

# Skills

# UI/UX Lehrer-Bereich
