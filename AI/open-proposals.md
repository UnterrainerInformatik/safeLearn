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

## Frageneditor zeigt das Wort „null“
Im Editor einer Frage, die schon in einem geschriebenen Test steckt, aber in keinem noch offenen, steht unter „Antwort hinzufügen“ das Wort `null` vor dem Hinweis „Tests already written keep their version“. Ursache: `drawReach()` in `exam/client/question-editor.js` ruft `this.reach.replaceChildren(null, <p>)` auf, und `replaceChildren` macht aus `null` den Text „null“ (anders als der eigene Builder `h()`, der `null` weglässt). Die leeren Einträge vor dem Aufruf herausfiltern; andere `replaceChildren`/`append`-Aufrufe mit bedingten Kindern gleich mitprüfen.


## Zu prüfen: Lösungsfolien werfen „Maximum call stack size exceeded“
Beim Laden von `/exam/tests/:id/solution` (Lösung an der Tafel) stand im Testlauf vom 2026-12-16 wiederholt ein unbehandeltes „Maximum call stack size exceeded“ in der Konsole, am Desktop und bei 390 px; die Titelfolie wurde trotzdem gezeichnet. Nicht untersucht – die Test-Harness sperrt fremde Hosts, das kann mitspielen. Erst im echten Browser nachstellen, dann entscheiden, ob es ein Fehler ist.

# MCP

# Server


# Skills

# UI/UX Lehrer-Bereich

<!-- Durchsicht vom 2026-12-16: alle Lehrer-Seiten des Exam-Moduls mit synthetischen Daten (22 Schüler, 2 Kurse, 5 Tests,
     laufende Sitzung) bei 1440 px und 390 px Breite fotografiert und gegen den Client-Code gelesen. Reihenfolge = Wirkung.
     Wo ein Vorschlag einer Regel aus `exam-ui-conventions` oder `gradebook-sheet` widerspricht, steht das dabei. -->

## Notenbuch: die Tabelle beginnt erst unter dem Falz
Bei 1440×900 liegt die erste Schülerzeile bei y≈850 – auf dem ersten Bildschirm sieht man keine einzige Note. Davor stehen: Leiste (zwei Zeilen), eine Überschrift, die die Leiste wiederholt („Gradebook – WMC – 4AHIF – 2026/27 – Winter semester“), zwei Buttons, ein dreizeiliger Erklärtext, je ein gelber Balken pro nicht freigegebener Spalte (im Testfall drei) und ein Tabellenkopf von ~250 px Höhe, der zu zwei Dritteln leer ist.
Vorschlag: (1) Erklärtext hinter ein „?“ bzw. ein aufklappbares „Bedienung“, einmal gelesen bleibt er zu. (2) Die Freigabe-Balken zu einer Zeile zusammenfassen („3 Spalten nicht freigegeben – anzeigen“), die Freigabe selbst sitzt ohnehin an der Spalte. (3) Kopfhöhe auf den Inhalt begrenzen. (4) Überschrift auf „Notenbuch“ kürzen, den Rest sagt die Leiste. Ziel: bei 900 px Höhe mindestens 12 Schülerzeilen sichtbar.

## Notenbuch: Spalten zeigen ihren Namen nicht
Ein Spaltenkopf zeigt nur Datum und Maximum („14.10. /48“), der Name („1. Test HTTP“) steht nur im Tooltip. Mit zwei Spalten am selben Tag oder am Tablet (kein Hover) ist nicht zu sehen, welche Spalte welche ist; der Kopf ist dabei hoch genug für den Namen. Das ist so spezifiziert (`gradebook-sheet`: „name and details in its tooltip“) – ich würde es ändern: Name als erste Zeile, auf zwei Zeilen begrenzt und abgeschnitten, oder um 60–90° gedreht wie in Tabellenkalkulationen; Datum und Maximum darunter klein.

## Notenbuch: zu wenig Platz für die Ergebnisse
Student, Proposal, Override und Grade bleiben stehen und belegen zusammen ~560 px; mit offener Seitenleiste (370 px) bleiben bei 1440 px noch ~440 px für alle Ergebnisspalten, also fünf von zwanzig. Am Handy (390 px) füllt die Namensspalte allein die Breite, die klebende Leiste dazu ein Viertel der Höhe – das Blatt ist dort nicht benutzbar.
Vorschlag: (1) Auf Modulseiten die Korpus-Seitenleiste von selbst einklappen (sie zeigt dort nur den Dateibaum, der mit der Aufgabe nichts zu tun hat). (2) Proposal, Override und Grade zu einer Spalte „Note“ zusammenziehen: die geltende Note groß, der Vorschlag klein daneben, Override/Notiz in einem Popover an der Zelle – spart ~250 px. (3) Unter ~700 px nur die Namensspalte kleben lassen und Namen kürzen („Aigner L.“).

## Notenbuch: Kopf verschwindet beim Scrollen, Fokus landet unter den stehenden Spalten
Gemessen bei 1440 px: (1) Der Tabellenkopf bleibt beim Scrollen nach unten nicht stehen; ab der zehnten Zeile weiß man nicht mehr, in welcher Spalte man ist. (2) Die stehenden linken Kopfzellen werden dabei über die Titelzeile der Seite gezeichnet und verdecken den Seitentitel als grauer Block. (3) Wandert der Cursor mit der Tastatur nach links, liegt die Zelle halb unter den stehenden Spalten; in der letzten Spalte ist sie rechts abgeschnitten. (4) Öffnet eine Spalte ihre Notizfelder, wächst die Tabelle von 2.059 auf 2.587 px und alles rechts davon springt weg.
Vorschlag: Kopf klebend unter der Leiste (mit sauberer Stapelreihenfolge unter der Titelzeile), `scroll-padding` in Breite der stehenden Spalten, damit eine fokussierte Zelle immer ganz sichtbar ist, und die Notiz als Popover an der Zelle statt als zusätzliche Spaltenbreite. Letzteres ändert `gradebook-note-field-active-row`.

## Formularfelder, Dialoge und Tabellen haben keinen eigenen Stil
Buttons sind gestaltet, alles andere ist Browser-Standard: Eingabefelder und Selects in 13 px Systemschrift neben 18 px Text und Buttons (Klassenseite „Add students“, Config sheet, Live-Ansicht „Extend“, alle Dialoge), Dialoge mit dickem schwarzem Rahmen und ohne Abstandsraster, Tabellen mit grauem Standard-Kopf und 2-px-Rahmen. In `css/exam.css` stehen 133 verschiedene Farbwerte, neun Radien und über ein Dutzend Schriftgrößen ohne gemeinsame Variablen. Das ist der größte einzelne Hebel für den Gesamteindruck.
Vorschlag: eine kleine Grundlage aus Variablen (Abstände, Radien, Rahmen-, Flächen- und Textfarben für hell/dunkel, zwei Schriftgrößen für Nebentext) und darauf je ein Stil für Eingabefeld, Select, Checkbox, Dialog (weicher Rahmen, Schatten, Titel/Inhalt/Aktionen) und Tabelle (leichte Zeilenlinien statt Gitter, Kopf nur fett). Felder mindestens so hoch wie Buttons. Im Dunkelmodus bleiben Notizfelder, Ergebnisfelder und Selects heute reinweiß auf dunkel getönten Zeilen – die Variablen müssen auch die Felder erfassen. Eine Regel dazu in `exam-ui-conventions` aufnehmen.

## Link-Buttons sehen anders aus als Buttons
`linkButton()` soll „genau wie ein Button“ aussehen (`exam-ui-conventions`), erbt aber im Inhalt Farbe und Unterstreichung der Links: „Question pool“, „Tests“, „New test“, „Live view“ sind blau unterstrichen im Button-Rahmen, „New offline test“ daneben schwarz ohne Strich. Auf der Tests-Seite stehen beide Arten nebeneinander und wirken wie zwei verschiedene Dinge. Unterstreichung und Linkfarbe für `.sl-exam-action` aufheben; wer wissen will, ob es ein Link ist, sieht es am Zeiger und am Kontextmenü.

## Leiste: vier Selects, bis zu vier Zeilen, dreifach wiederholt
Die Modulleiste braucht am Desktop zwei Zeilen, am Handy vier (die halbe erste Bildschirmhöhe, und sie klebt). Was sie zeigt, steht zusätzlich in der Titelzeile und in der Überschrift. Die „+“-Buttons sagen nicht, was sie anlegen; ausgegraute Selects mit „–“ nehmen Platz, ohne etwas zu bieten.
Vorschlag: Leiste als Brotkrumenzeile („2026/27 › 4AHIF › WMC › Wintersemester“), jedes Glied öffnet beim Klick seine Auswahl samt „Neu …“ als letztem Eintrag; nicht wählbare Glieder entfallen. Pool/Tests/Notenschlüssel/Sitzplan als Reiter rechts. Am Handy eine Zeile, die sich aufklappt, und nicht klebend. Widerspricht `exam-navigation` („New records are created from the bar“ über eigene „+“-Buttons) nur in der Form, nicht im Weg.

## Startseite zeigt nicht, was heute zu tun ist
`/exam/` zeigt Schuljahr, Umbenennen/Löschen, eine Klassentabelle und die Aufbewahrungsregel. Der häufigste Weg – ins Notenbuch eines Kurses oder in die laufende Sitzung – braucht drei Schritte (Klasse → Kurs → Notenbuch). Löschen des Schuljahrs ist dagegen das Erste, was man sieht.
Vorschlag: oben „Jetzt“: laufende Sitzungen mit Live-Ansicht, Sitzungen der nächsten Tage, nicht freigegebene Spalten mit Ergebnissen. Darunter die eigenen Kurse als Karten mit direkten Wegen „Notenbuch“ und „Tests“. Schuljahr-Verwaltung und Aufbewahrung nach unten bzw. für Admins.

## Live-Ansicht: zu hohe Zeilen, falsche Reihenfolge, Gefährliches neben Harmlosem
Eine Zeile ist drei bis vier Textzeilen hoch (Namen, „no heartbeat for 8 min 51 s“, Browser brechen um); 22 Schüler brauchen ~2.600 px, am Beamer oder Laptop sieht man sechs. Oben stehen die, die noch nicht begonnen haben, die Auffälligen erst nach Scrollen. In der Kopfzeile stehen „End now“ und „Discard test“ direkt neben „Extend writing time“; die Zahlenfelder davor haben keine Einheit.
Vorschlag: (1) einzeilige Zeilen: Name ohne Umbruch, Verdacht als kurze Marke („kein Signal 8:51“) mit Details im Aufklappen, „Unbind browser“ ins Zeilenmenü. (2) Sortierung nach Handlungsbedarf: auffällig → schreibt → nicht begonnen → abgegeben, wählbar. (3) Die Zähler („10 writing · 5 submitted · 7 not started“) als Filter-Chips. (4) Tabellenkopf klebend. (5) „Discard test“ aus der Live-Ansicht nehmen (gehört auf die Testseite), „End now“ mit Abstand rechts; Felder als „+ 5 min“. (6) Unter 700 px Karten statt Tabelle – das ist die Seite, die man im Klassenraum am Handy offen hat.

## Zerstörendes: zweiter Klick reicht nicht, wo Daten verloren gehen
Die Regel „zweiter Klick auf denselben Button“ (`exam-ui-conventions`) hat zwei Schwächen. Erstens macht ein Doppelklick beides auf einmal: `confirmButton` kennt keine Sperrzeit, der zweite Klick landet an derselben Stelle. Zweitens ist sie für alles gleich – „Schüler von der Liste nehmen“ und „Test verwerfen, 20 Ergebnisse löschen“ kosten beide zwei Klicks.
Vorschlag nach heutigem Stand, in drei Stufen: (a) Rücknehmbares (Schüler entfernen, Frage aus Test nehmen, Bank löschen) sofort ausführen und unten „Rückgängig“ für einige Sekunden anbieten – schneller und sicherer als jede Rückfrage. (b) Endgültiges ohne Schülerdaten: der armierte Button wie bisher, aber erst nach ~400 ms scharf. (c) Endgültiges mit Schülerdaten (Test verwerfen, Sitzung beenden, Spalte mit Ergebnissen, Klasse, Jahr): ein Dialog, der nennt, was verloren geht („20 Ergebnisse von 4AHIF“), mit rot beschriftetem Button. Das ändert die Regel „never a browser dialog / one way“ zu „drei Stufen nach Schaden“; ein eigener `<dialog>` ist kein Browser-Dialog.

## Abgelehnte Eingaben nur im Tooltip
Ein Feld, dessen Wert der Server ablehnt, wird rot und trägt den Grund als `title` (`saveOnChange` in `exam/client/frame.js`). Am Tablet und mit Tastatur ist der Grund nicht erreichbar, und ein rotes Feld weiter unten im Blatt fällt nicht auf. Dazu gibt es keine Stelle, die sagt, dass alles gespeichert ist.
Vorschlag: Grund sichtbar am Feld (kleine Zeile darunter bzw. in der Notenbuch-Zelle ein Popover, das beim Fokus offen ist) und per `aria-describedby` angebunden; eine Statusanzeige pro Seite („Alles gespeichert“ / „Speichert …“ / „1 Feld nicht gespeichert – anzeigen“) ersetzt den Satz „Every field is saved as it changes“.

## Testseite: Zustand und Aktionen ordnen
Die Seite eines Tests zeigt unter dem Titel eine graue Metazeile, drei Buttons, einen Klammersatz, der zwei davon erklärt, ein immer offenes Umbenennen-Feld, die Sitzung als Aufzählungspunkt und darunter untereinander „Discard test“, „Copy to a course“, „Schedule a make-up sitting“. Der Zustand (Entwurf / geplant / läuft / vorbei) steht nur als Wort in der Sitzungszeile.
Vorschlag: Kopf mit Zustandsmarke in der Zeilenfarbe der Testliste und einer Aktionszeile (Vorschau, Lösung, Auswertung | Kopieren, Nachtermin | ⋯ mit Umbenennen und Verwerfen). Umbenennen durch Klick auf den Titel. Sitzungen als kleine Tabelle (Termin, Dauer, Teilnehmer, Zustand, Aktionen). Die Erklärungen als Tooltip am jeweiligen Button.

## Klassenseite: Kurse stehen unter der Schülerliste
Die Kurse – der Weg ins Notenbuch – stehen als Aufzählung ganz unten, nach 22 Schülerzeilen und „Add students“. Jede Schülerzeile trägt einen roten „Remove“-Button und „since 16.12.2026“; das sind 22 rote Buttons für eine Aktion, die man ein paarmal im Jahr braucht.
Vorschlag: Kurse nach oben, als Karten mit „Notenbuch“ und „Tests“. Schülerliste darunter; „Remove“ unauffällig (Symbol, rot erst beim Zeigen/Fokus) oder in einem Bearbeiten-Modus; „since“ nur zeigen, wenn es vom Schuljahresbeginn abweicht.

## Erklärtexte dauerhaft im Blick
Viele Seiten tragen ständig Absätze, die man einmal liest: Notenbuch (Bedienung), Pool (zehn Zeilen Tastenkürzel in der schmalen Baumspalte), Projekt (vier Absätze zu Handouts, Variablen, Gruppen), Nachtermin, Spaltendialog. Sie schieben den Inhalt nach unten und machen die Seiten textlastig.
Vorschlag: ein einheitliches Muster „Hilfe“ – aufklappbarer Abschnitt oder „?“-Popover am Abschnittstitel, Zustand pro Benutzer gemerkt; Tastenkürzel im Pool als Popover hinter einem Tastatur-Symbol. Kurze Hinweise, die eine Entscheidung betreffen („Feedback – sieht der Schüler“), bleiben am Feld.

## Fragenpool: drei Spalten sind zu eng
Baum, Liste und Vorschau teilen sich die Breite; mit Seitenleiste bleibt der Liste ~470 px, eine Frage braucht fünf Zeilen (Titel, zwei Zeilen Text, Pfad, Typ), sichtbar sind vier Fragen. Im Baum steht vor jedem Eintrag „⋯“, was wie ein Platzhalter aussieht.
Vorschlag: Listenzeile auf zwei Zeilen (Titel + Typ-Marke; Textanfang einzeilig abgeschnitten), der Pfad entfällt, wenn im Baum eine Kategorie gewählt ist. Menü-Symbol im Baum erst beim Zeigen/Fokus. Vorschau als Bereich, der sich über die Liste schiebt, wenn die Breite unter ~1.200 px liegt.

## Frageneditor: Werkzeugleiste zwanzigmal
Jedes Textfeld (Frage und jede Antwort, je Deutsch und Englisch) trägt eine eigene Werkzeugleiste; bei vier Antworten sind das zehn Leisten und die Felder wirken doppelt so hoch. Die Leiste nur am Feld mit dem Fokus zeigen (oder eine gemeinsame, klebende Leiste oben). Das Kategorie-Select zeigt nur das Blatt („Grundlagen / Basics“) ohne Pfad – bei gleichnamigen Unterkategorien nicht unterscheidbar; den Pfad zeigen.

## Kleine Ziele und Symbole im Notenbuch
In der Spalte „Override“ sitzen ein ~20 px breites Select und zwei ~12 px große Symbole (Schloss, Sprechblase) ohne sichtbare Beschriftung; im Spaltenkopf ein ~12 px großes „▤“ für die Auswertung. WCAG 2.2 verlangt 24×24 px als Mindestziel, am Tablet sind sie kaum zu treffen, und was sie bedeuten, verrät nur der Tooltip. Ziele auf 24 px bringen, Symbole aus dem vorhandenen Lucide-Satz statt Schriftzeichen, gefüllt = „vorhanden“.

## Wortwahl und Kleinigkeiten
- „New project“ fragt nach „Name of the test“ (`exam.tests.nameLabel` wiederverwendet in `exam/client/projects.js`).
- „Config sheet“ sagt nicht, was es ist – „Gewichtung“ / „Weights“.
- Die Seite „Tests“ enthält auch die Projekte, als Aufzählung unter der Testtabelle; der Seitentitel sagt das nicht. Reiter „Tests | Projekte“ oder Titel „Tests und Projekte“.
- Kurse ohne Test nehmen auf der Tests-Seite so viel Platz wie Kurse mit Tests; leere Kurse einzeilig.
- Schülerseite im Kurs: „Whole year“ zeigt im Wintersemester neun Zeilen mit „–“ und leere Felder; erst zeigen, wenn es etwas gibt.
- Platzhalter als Beispielwerte („5AHIF“, „WMC“, „2027/28“) sehen in den kleinen Feldern wie ausgefüllt aus; Beispiel als Hinweis unter das Feld.
- Die Testseite eines Papier-Tests hat zwei Überschriften „Questions“ hintereinander.
- Das Formular „New project“ zeigt beim Öffnen sofort rot „Enter a date“, bevor man etwas getippt hat; erst nach dem Verlassen des Felds prüfen.
- Im Pool sehen „show retired“ und „only the chosen ones“ gleich aus und stehen untereinander; das zweite leert die Liste, wenn noch nichts gewählt ist. Als Umschalter „Alle | Gewählte“ an der Liste.
- „Config sheet“ und „Grading scale“ stehen im Notenbuch doppelt: in der Leiste und über dem Blatt.
- Der Browser-Titel heißt nur „Class“, „Course“, „Student“, „Gradebook“ – bei mehreren Tabs nicht zu unterscheiden; den Namen voranstellen („4AHIF WMC – Notenbuch“).
- Schülerseite im Kurs ist bei 390 px breiter als der Bildschirm (563 px); die Klassenanzeige `/screen` ebenso (421 px).
- Auf der Klassenseite zeigte die Verzeichnissuche nach Eingabe und Enter keine Rückmeldung (weder Treffer noch „nichts gefunden“); nachstellen, ob Enter überhaupt sucht.
- Überschriften am Handy brechen auf drei Zeilen in 2,5-facher Größe; Modulseiten brauchen dort eine kleinere `h1`.
