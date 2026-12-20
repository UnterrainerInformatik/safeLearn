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

## Hausübungen aus der Stoffplanung: geplante HÜ wird von selbst zur HÜ mit Bausteinen
Gerald (2026-12-20): Eine fertig geplante HÜ steht heute zweimal im Lehrstoff. In der Stoffplanung steht die Angabe-Seite (`... (HW).md`, Notiz „HÜ ausgeben“), dazu legt man im Notenbuch die HÜ-Spalte an, und deren Ausgabe- und Abgabe-Baustein erscheinen ebenfalls. Danach muss man den roten HW-Seiten-Eintrag von Hand entfernen. Das soll automatisch gehen.

Beobachtet in der 4BHIF WMC (Stoffplanung „WMC 4“, Lektion 39 = SSE Chat bis Step 5 + First Backend 3 - Queries (HW)): Den HW-Vorschlag einer offenen Stunde wird man nicht los. Schreibt man die Stunde per `set_lesson_log` ohne die HW-Seite fest, gelten die Lektionen 38 bis 40 als erreicht (`deviation.reached` 36 -> 39), und die Planung der folgenden Stunden springt weiter (18.01.2027, 1. Stunde zeigte danach Lektion 41 statt 38). Eine fest eingetragene Stunde verliert den Bezug zum Planungseintrag, weil `set_lesson_log` keine `lessonPlanEntryId` annimmt. Bleibt nur, die ganze Stoffplanung neu zu schreiben, mit neuen Eintrags-IDs. Am selben Tag gab es dieselbe Doppelung im echten Lehrstoff der 5CHIF: Seiten-Einträge „Deployment Diagram 1/2 (HW)“ neben den Bausteinen der Spalten 17/19. Sie wurden von Hand entfernt.

Gewünscht:
1. **HÜ-Seite in der Stoffplanung = geplante Hausübung.** Eine Seite der Materialart HW in einer Lektion der Stoffplanung erscheint im Lehrstoff eines Kurses, der diese Stoffplanung nutzt, nicht als Seiten-Eintrag, sondern als Ausgabe-Baustein einer Hausübung. Die Angabe ist die Seite, der Ausgabetag das Datum der Stunde und `visibleFrom` derselbe Tag. Der Name folgt der Angabe (handout-named-bricks). Ist der Kurs an Classroom 50 gebunden, entsteht das Assignment mit.
2. **Abgabe ist immer eine Woche später:** der Abgabe-Baustein in der letzten Stunde des Kurses am oder vor Ausgabetag + 7 Tage. Das gilt, außer der Abgabe-Baustein wurde verschoben, siehe 3.
3. **Verschieben:**
   - Im Lehrstoff verschiebt man den Ausgabe-Baustein wie heute. Dann wandern Ausgabetag und `visibleFrom` mit, und die Abgabe bleibt eine Woche danach.
   - Wurde der Abgabe-Baustein selbst verschoben, bleibt seine Abgabe fest.
   - In der Stoffplanung kann man das Abgabe-Element optional als eigenen Eintrag in eine spätere Lektion setzen. Dann gilt das Datum dieser Lektion statt + 7 Tage.
   - Verschiebt sich die ganze Planung (Ausfall, Vorsprung), ziehen beide Bausteine mit, solange keiner von Hand gesetzt ist.
4. **Keine Doppelung im Bestand:** Gibt es im Kurs schon eine HÜ-Spalte mit derselben Angabe-Seite, wird die HW-Seite der Stoffplanung nicht noch einmal angeboten und nicht noch einmal angelegt. Das deckt Spalten, die vorher von Hand angelegt wurden (wie die 4BHIF-Spalte 22, First Backend 3 - Queries, Ausgabe 18.01.2027, Abgabe 25.01.2027).
5. Andere Notizen an HW-Seiten (z. B. „Korrektur“ in Lektion 16 von „WMC 4“) bleiben normale Seiten-Einträge. Nur „HÜ ausgeben“ bzw. der erste Auftritt einer HW-Seite ist die Ausgabe. Wie man das unterscheidet, ist zu klären: Notiz, ein eigenes Eintragsfeld „HÜ“ in der Stoffplanung, oder das Abgabe-Element.

Zu klären:
- **Wann wird die Spalte wirklich angelegt?** Variante a: sofort, sobald der Kurs die Stoffplanung wählt. Variante b: erst am Ausgabetag bzw. ein paar Tage vorher, bis dahin nur als geplanter Baustein ohne Spalte. Vorschlag: b, weil sich die Planung bis dahin noch verschiebt und ein Classroom-Assignment pro Verschiebung unnötig ist. Spätestens wenn die Lehrkraft am Baustein etwas einstellt (Punkte, Variablen, Template), wird angelegt.
- Punkte-Vorgabe (heute meist 10) und Gewichtung: aus der Stoffplanung, oder Kurs-Vorgabe?
- Unabhängig davon ein Fehler: `set_lesson_log` auf eine offene Stunde mit Planungsvorschlag sollte die Planung nicht weiterschieben, oder `lessonPlanEntryId` annehmen, damit eine übernommene, gekürzte Stunde weiter als Lektion N zählt.

Einwände aus der MCP-Arbeit (Claude, 2026-12-20, beim Aufräumen der Doppelungen in 5CHIF/4BHIF):
- **Ein Planungsvorschlag ist für einen einzelnen Kurs nicht abwählbar.** Um einen Eintrag aus einer offenen Stunde loszuwerden, gibt es nur zwei Wege. Der erste ist `set_lesson_log`, und der verschiebt die Planung (siehe oben). Der zweite ist `set_lesson_plan`, das die ganze Stoffplanung überschreibt, für alle Kurse, die sie nutzen, mit neuen Eintrags-IDs. Ob die `lessonPlanEntryId` schon übernommener Lehrstoff-Einträge und `deviation` das überstehen, sagt die Tool-Beschreibung nicht. Ich habe es deshalb nicht gewagt. Vorschlag MCP:
  - `set_lesson_log` nimmt pro Eintrag `lessonPlanEntryId` an. Wer eine Stunde aus der Planung übernimmt und dabei einen Eintrag weglässt, bleibt bei Lektion N.
  - Alternativ ein eigener Aufruf „Stunde aus der Planung übernehmen, ohne Eintrag X“.
  - Oder ein kursbezogenes „Planungseintrag hier auslassen“.
- **`set_lesson_plan` nur als Ganzes ist für kleine Korrekturen zu grob.** Gemeint ist etwa: eine Seite aus Lektion 39 streichen, eine Notiz ändern. Gebraucht wird ein Patch-Aufruf auf Lektion oder Eintrag (`lessonPlanEntryId` hinzufügen, entfernen, verschieben), der die übrigen IDs stabil lässt. Außerdem sollte die Beschreibung sagen, was mit übernommenen Einträgen und `deviation` passiert.
- **Der Task-Baustein in `get_lesson_log` nennt seine Angabe nur als `handoutTitle`, nicht als Pfad.** Um zu prüfen, ob eine HW-Seite im Lehrstoff zur HÜ-Spalte gehört, musste ich zusätzlich `get_gradebook` lesen (über 50 KB für einen Kurs, mit allen Schülerergebnissen) und über den Titel abgleichen. Vorschlag:
  - Der Baustein trägt `handoutPath`.
  - `get_lesson_log` markiert eine Seite, deren Pfad schon Angabe einer HÜ- oder Projekt-Spalte des Kurses ist (z. B. `coveredByTask: <taskId>`). Solange Punkt 4 oben nicht automatisch greift, wäre das der Hinweis für Lehrkraft und Claude.
  - `get_gradebook` bekommt eine Variante nur mit Spalten, ohne Schüler. Schon das Jahres-`get_lesson_log` eines Kurses ist 100 bis 155 KB groß.
- **HÜ-Spalten ohne Angabe-Datei sind nicht zuordenbar.** Ältere Spalten wie CDI 1 und Quarkus First Backend 1 (4BHIF) oder Software Architecture Diagram (5AHIF/5CHIF) haben keine Angabe. Ihre HW-Seiten im Lehrstoff blieben deshalb stehen, und ihre Bausteine bestehen nur aus dem Abgabe-Baustein. Eine Migration oder ein MCP-Hinweis „Spalte ohne Angabe, passende HW-Seite im Lehrstoff gefunden: `update_column handout=...`?“ würde das auflösen.
- **Die Bedeutung von `date` bei einer HÜ-Spalte steht nicht in `create_column`.** Es ist der Abgabetag, Ausgabe ist `visibleFrom`. Herausfinden ließ sich das nur über bestehende Spalten. Kommt Punkt 2 (Abgabe = Ausgabe + 7 Tage), sollte `create_column` für eine HÜ `visibleFrom` allein annehmen und `date` daraus ableiten.
- **Die Angabe-Datei prüft niemand auf fehlende Variablen.** First Backend 3 - Queries (HW) hatte keine `%%var REPO_LINK%%`-Zeile. Die Spalte meldete trotzdem `missing: []`, weil REPO_LINK automatisch gefüllt wird, nur stand er nirgends im Text. Ein Hinweis in der `create_column`-Antwort hätte geholfen, etwa: „Kurs hat ein Assignment, die Angabe nutzt REPO_LINK nicht“.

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
