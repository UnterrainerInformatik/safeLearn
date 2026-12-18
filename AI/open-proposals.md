<!-- Offene Punkte, die noch nicht zu einem OpenSpec-Change geworden sind.
     Format: # <Kategorie>, darunter ## <Titel>, gefolgt von einer freien Beschreibung.
     Ein Eintrag wird gelöscht, sobald daraus ein Change unter openspec/changes/ entstanden ist
     (der Change trägt dazu die Zeile "Source: AI/open-proposals.md" in proposal.md). -->

# Directory-Search

## Offen: Aufbewahrungsregel läuft nirgends
Die 2026-09-10 beschlossene Regel — ein föderiertes Konto verschwindet, sobald ein voller LDAP-Sync es in der Quelle nicht mehr findet (Capability `realm-directory-integrity`) — ist nicht scharf geschaltet: beide Provider stehen auf `fullSyncPeriod=-1`/`changedSyncPeriod=-1`, es läuft also kein periodischer Sync. Und Keycloaks voller Sync *entfernt* von sich aus nichts; er importiert und aktualisiert nur. Was tatsächlich aufräumt, ist der Mechanismus, der beim Provider-Split am 2026-09-13 sichtbar wurde (siehe [[keycloak-dead-federation-link-deletes-on-read]]): ein Konto, dessen Provider es nicht mehr findet, wird beim nächsten Zugriff gelöscht. Zu klären, bevor die Regel als umgesetzt gilt.

Dazu am 2026-09-13 beobachtet: **manuell ausgelöste Syncs setzen `lastSync` nicht.** Nach zwei vollen Syncs über `ldap-teachers` steht dort immer noch gar kein `lastSync`, und `ldap-students` trägt unverändert seinen Wert vom 2025-10-19. Damit ist „Sync changed users" hier kein Delta: auf `ldap-teachers` beginnt das Fenster bei 1970 (also faktisch ein Full Sync), auf `ldap-students` im Oktober 2025. Solange kein periodischer Sync läuft, ist „Sync all users" die einzige Variante mit vorhersagbarem Verhalten — bei 1.978 Konten kostet sie ohnehin nur Sekunden (heute: 3,1 s für 1.721 Studenten, 1,0 s für 250 Lehrer).

# Planung

<!-- Drei Einträge, in dieser Reihenfolge; jeder baut auf dem davor auf, und alle auf dem Change
     course-timetable (Stunden eines Kurses: Wochentag + Einheit je Lehrkraft), der freie Tage ausklammert.
     Stand der Vorlagen im Korpus von secureLectures (2026-12-18, Nextcloud-Freigabe):
     - Lehrplan:       lesson-plans/WMC Curriculum 4th Year.md (auch 5th Year, POSE 3rd Year)
     - Forecast:       4-WMC-forcast/forcast.md, 5-WMC-forcast/forcast.md (nur Lehrer)
     - Stundentabelle: <Klasse>/26-27 - <Klasse> - WS.md und …SS.md (Klasse und ihre Lehrer)
     Entschieden (Gerald, 2026-12-18): Lehrplan, Forecast und Stundentabelle erzeugt und verwaltet künftig der
     Server, nicht der Markdown-Korpus; der Bestand wird übertragen, sobald das Feature steht. -->

## Freie Tage: Kalender für Schule, Klasse und Fach
Die Instanz soll wissen, wann kein Unterricht ist. Einen Kalender gibt es heute nicht - nur den Date-Picker der Testtermine und den Semester-Übersichts-Generator im Obsidian-Plugin. Dieser Change bringt die Kalenderansicht mit.

**Was frei ist, auf drei Ebenen; jede erbt von der darüber:**
- **Schule:** gesetzliche Feiertage (vorberechnet: 1.1., 6.1., 1.5., 15.8., 26.10., 1.11., 8.12., 25.12., 26.12. und über die Osterformel Ostermontag, Christi Himmelfahrt, Pfingstmontag, Fronleichnam), Ferien (rechnen und/oder importieren, hängen am Bundesland), schulautonome Tage (von Hand), Konferenzen (einzelne Einheiten).
- **Klasse:** Schullandwoche, Schikurs, Exkursion.
- **Fach (Kurs):** eine einzelne Einheit entfällt.

**Granularität (Gerald):** Einheiten stehen auf „entfällt". Ein freier Tag ist nur die Abkürzung für „alle Einheiten des Tages", eine Woche für alle ihrer Tage. Gespeichert wird deshalb kein Eintrag pro Einheit, sondern ein Bereich: Ebene (Schule/Klasse/Kurs), von-bis Datum, optional von-bis Einheit, optional eine Bezeichnung („Schikurs"). Ob eine Einheit entfällt, ergibt sich daraus.

**Darstellung, auf wenige Klicks ausgelegt:**
- Oben ein Umschalter der Ebene: `Schule | 4BHIF | 4BHIF WMC`. Was von oben geerbt ist, steht grau und fest da; was auf der gewählten Ebene liegt, ist farbig und änderbar. Aus einem Kurs oder einer Klasse geöffnet, steht die Ebene schon richtig.
- **Jahresansicht** als Einstieg: das ganze Schuljahr (September bis Juli) als kleine Monate auf einem Schirm, weil Ferien Bereiche sind und man sie nur so auf einen Blick sieht. Geralds „Entfällt-Modus" ist hier ein Schalter in der Kopfzeile (Stift); solange er an ist, malt jeder Klick:
  - Tag anklicken = Tag frei / wieder Unterricht; über Tage ziehen = Bereich;
  - Kalenderwoche (Zahl links) anklicken = die Woche; Monatsname = der Monat.
  - Nach dem Malen steht neben dem Bereich ein kleines Feld für die Bezeichnung; Enter oder einfach weiterklicken, es ist nie Pflicht.
- **Wochenansicht** (Klick auf eine Woche bei ausgeschaltetem Stift, oder Umschalter Jahr | Woche): Matrix Wochentage × Einheiten der Schule. Die Stunden der Klasse (alle eingetragenen Kurse) bzw. des Kurses stehen als Kästchen drin. Kästchen anklicken = diese Einheit entfällt; Kopf des Wochentags = der ganze Tag; in einer Spalte nach unten ziehen = „ab der 5. Einheit". Auf Ebene Schule sind alle Einheiten anklickbar, nicht nur belegte (Konferenz).
- Kein Speichern-Knopf: jeder Klick gilt sofort und lässt sich über das vorhandene Undo (60 s) zurücknehmen.
- Zählprobe: Weihnachtsferien 0 Klicks (vorberechnet), schulautonomer Tag 1, Schikurs-Woche einer Klasse 1 (Wochenzahl) + Bezeichnung, Konferenz ab der 5. Einheit 2 (Woche öffnen, in der Spalte ziehen).

**Wer von den freien Tagen erfährt:** der Date-Picker und die Schnellauswahl der Sitzungsformulare (überspringen oder kennzeichnen - zu entscheiden), MCP (ein Assistent rechnet Termine), das Plugin, und der Lehrplan im nächsten Eintrag.

Entschieden (Gerald, 2026-12-18): freie Tage einer Klasse darf jede Lehrkraft setzen.

Offen: wer die Ebene Schule ändert (Admin?); Bundesland als Einstellung der Instanz oder des Schuljahrs; ob Semestergrenzen und Stichtage wie „Noteneintragungsende" (steht heute in den Tabellen) hier mit gepflegt werden; ob Schüler den Kalender ihrer Klasse sehen.

## Lehrplan und Stundentabelle im Server
Folgechange zu den freien Tagen. Heute drei Markdown-Dateien pro Fach und Klasse, von Hand gepflegt:

- **Lehrplan** (`WMC Curriculum 4th Year`): pro Semester Themenblöcke (`### JPA`), darin in chronologischer Reihenfolge Links auf Korpus-Unterlagen, teils mit Vorsatz (`HW -`, `EX -`), Zusatz („Crowfoot ERD") oder Alternative („A or B only"); `---` trennt Themengebiete (dass das oft etwa eine Woche ergibt, ist Zufall). Ein Vorrat möglicher Themen, keine Zuteilung.
- **Stundentabelle** der Klasse (`26-27 - 4BHIF - WS`): eine Zeile pro Woche (Datum des Montags), eine Spalte pro Wocheneinheit mit Fach und Lehrkraft (`0WMC (UNTEG)`, `1POSEVS (LANDH)`, `1WMC (UNTEG,LANDH)`), dazu eine Spalte Info (Hausübungen). In den Zellen Links aus dem Lehrplan mit freiem Zusatz („bis http-features", „Teil 2", „Korrektur HÜ: …"), freier Text, und Marken: `FERIEN`, `FREI`, `TEST`, „Noteneintragungsende", ein `x` in der ersten Spalte. Die Datei ist für die Klasse sichtbar und trägt darunter noch Classroom-Links, Testtermine und Notenschlüssel - alles Dinge, die der Server inzwischen selbst kennt.

**Im Server:**
- **Lehrplan verwalten:** pro Fach und Jahrgang die geordnete Themenliste in Blöcken; ein Eintrag ist ein Link auf eine Korpus-Datei (Art aus dem Dateinamen: PRES, TECH, EXE, HW …) oder freier Text, mit optionalem Zusatz. Umordnen, einfügen, entfernen; tote Links fallen auf.
- **Stundentabelle = Raster des Kurses** (ein Raster pro Kurs, entschieden): Zeilen sind die Wochen des Semesters, Spalten die Wocheneinheiten aus course-timetable.
- **Anzeigename einer Einheit überschreiben:** `1POSEVS` ist WMC - die Schule hat WMC um eine Einheit gekürzt und nimmt dafür eine POSE-Stunde, in der WMC unterrichtet wird. Die Einheit gehört also zum Kurs WMC, angezeigt wird aber der Name aus dem Stundenplan (POSE). Dafür braucht eine Wocheneinheit einen frei überschreibbaren Anzeigetext; gehört eigentlich an die Einheit in course-timetable. Die Daten, die Ferien- und Frei-Zeilen und entfallene Einheiten kommen aus dem Kalender, die Tests aus den Sitzungen, die Hausübungen aus den Spalten des Notenbuchs - nichts davon wird mehr getippt.
- **Befüllen durch Auswahl:** neben dem Raster steht der Lehrplan; was schon verplant ist, ist dort abgehakt. Zelle anklicken, Thema anklicken - fertig; der nächste Klick im Lehrplan füllt die nächste freie Einheit, so geht ein Semester in einer Reihe von Klicks durch. Zusatz („bis Inheritance") direkt in der Zelle tippen. Einträge lassen sich zwischen Zellen ziehen.
- **Verschieben ist der Kern** (Gerald: bisher die meiste Arbeit, und umso mehr, je weiter vorgeplant war): Inhalte einer Einheit, ganze Einheiten und ganze Tage/Wochen lassen sich mit Klicken und Ziehen verschieben; was dahinter liegt, rückt nach. Dazu „ab hier um eine Einheit schieben" (eine Spalte oder alle). Das ist die Stelle, an der die Pläne der Parallelklassen auseinanderlaufen.
- **Theorie und Praxis nach Lehrkraft:** Harry macht lieber die praktischen Aufgaben, Gerald lieber die Theorie; nach jedem Verschieben musste die Einteilung wieder dazu passen. Das Raster kennt die Lehrkraft jeder Einheit und die Art jedes Eintrags (PRES/TECH gegenüber EXE/HW) - Ziehen zwischen den Spalten muss leicht sein, und eine Vorliebe je Lehrkraft, die beim Nachrücken und Befüllen berücksichtigt wird, ist zu überlegen (Idee von Claude, nicht von Gerald).
- **Erledigt und Rest:** eine Einheit wird als gehalten markiert; was nicht fertig wurde, wandert mit einem Klick als „ab …" in die nächste. Die laufende Woche ist hervorgehoben (das heutige `x`).
- **Ansicht für die Schüler:** die ganze Tabelle samt Zukunft (entschieden), schöner als die heutige Markdown-Tabelle, alles verlinkt, damit sie vorlesen können. Zu überlegen: ob sie die **Startseite der Schüler** wird. Unter der Tabelle wird eine Markdown-Seite aus dem Korpus eingefügt, für allgemeine Infos der Klasse (Notenschlüssel und Ähnliches); Classroom-Links und Testtermine braucht es dort nicht mehr, die stehen schon bei den Hausübungen und Tests.
- **„Was mache ich nächste Stunde?"** Die Kursseite zeigt jeder Lehrkraft ihre nächste Einheit mit den Links - Harry schaut in den Plan statt zu fragen.
- **Übertragen des Bestands:** die drei Lehrpläne und die laufenden Stundentabellen der Klassen einmalig aus dem Korpus einlesen (die Tabellen sind regelmäßig genug); danach verschwinden die Dateien aus den Klassenordnern, und Links darauf werden umgezogen.
- **MCP:** Lehrplan und Stundentabelle lesen und setzen.

Offen: ob der Anzeigename der Einheit schon in course-timetable mitkommt oder hier nachgezogen wird; wo die Info-Seite der Klasse im Korpus liegt und wie sie benannt ist (CONVENTIONS.md); ob ein Schüler mit mehreren Kursen eine Tabelle pro Kurs oder alle zusammen sieht; was davon UI ist und was nur MCP.

## Forecast als Vorlage, Kachel und Warnung
Folgechange zur Stundentabelle. Gerald unterrichtet heuer denselben WMC-Stoff in allen vierten Klassen; damit die Tabelle nicht pro Klasse neu befüllt wird, gibt es den **Forecast** (`4-WMC-forcast/forcast.md`): dasselbe Raster, aber für das Fach und den Jahrgang, heute abgeleitet aus dem Lehrplan und dem Tempo des Vorjahrs, mit zwei Tests pro Semester und Pufferwochen.

- **Forecast erzeugen oder selbst bauen:** aus dem Lehrplan (Reihenfolge und Themengebiete) und wahlweise aus der Stundentabelle einer Klasse des Vorjahrs; danach bearbeitbar wie eine Stundentabelle. Er rechnet in Unterrichtswochen, nicht in Kalenderdaten.
- **Auf eine Klasse anwenden:** der Forecast legt sich auf die echten Einheiten des Kurses und überspringt, was frei ist oder entfällt. Die Klasse hält nur ihre echten Einträge; der Forecast scheint dahinter durch (keine Kopie) und die Klasse darf abweichen (Tempo, Vorbildung).
- **Der blasse Teil rückt mit** (Gerald, 2026-12-18): wird in der Klasse geschoben, rückt der noch nicht geplante Forecast dahinter mit, damit er nie Stoff zeigt, der schon dran war.
- **Forecast in Geisterschrift:** in der Tabelle der Klasse steht für die noch nicht geplanten Einheiten der Forecast blass da, trotzdem verlinkt. So wissen die Schüler ungefähr, was kommt, und können vorlesen; sobald die Lehrkraft die Einheit plant, ersetzt der echte Eintrag den blassen.
- **Abweichung sichtbar:** pro Klasse steht, wie weit sie gegenüber dem Forecast vor oder zurück ist; ein geänderter Forecast lässt sich auf die noch nicht gehaltenen Einheiten erneut anwenden.
- **Kachel** auf der Startseite der Lehrkraft: die nächsten Einheiten mit ihrem Inhalt.
- **Warnung**, wenn für die nächste Einheit oder die nächste Woche noch nichts oder zu wenig eingetragen ist.

Offen: wie ein Forecast auf Klassen passt, deren Wocheneinheiten anders liegen oder anders auf die Lehrkräfte verteilt sind (Spalten nach Rolle statt nach Wochentag?); ob „zu wenig vorbereitet" nur leere Einheiten meint oder auch Einträge ohne Unterlage.

# Permissions

# Gradebook


# Exam


# MCP

# Server


# Tests

## Testsuite: schneller und gezielter
`npm test` dauert 22 Minuten (gemessen 2026-12-18: 1.943 Checks, 1.326 s, alles nacheinander auf einem von 8 Kernen). Ziel: während der Arbeit wenige Minuten, der volle Lauf deutlich unter 22.

**Wo die Zeit bleibt:**
- `test/exam.test.js`: gut 8 min, 35 Gruppen in einer Datei mit 13.000 Zeilen. Größter Posten: Live-Ansicht 109 s, Schreiben 99 s.
- Content-Suite (`test/checks/*`): grob 5-6 min, davon Permissions 71 s.
- `test/anonymous.test.js`: knapp 3 min für 7 Checks, weil es immer neue Instanzen startet.
- Unit-Dateien (kein Browser, 1.301 Checks): nacheinander grob 4 min, **mit 4 Workern 83 s**.

**Warum `npm run test:changed` heute wenig hilft:** Die Coverage-Map wählt ganze Dateien. `exam.test.js` bewacht 96 Dateien; 13 der letzten 16 Code-Commits hätten sie komplett mitgezogen.

**Schritte, jeder für sich nützlich:**
1. **Unit-Dateien parallel** (4 Worker), danach die Browser-Dateien wie bisher. Spart rund 2-3 min. Vorher `test/corpus-watcher.test.js` („a burst that does not end …") von der echten Uhr lösen: unter Last einmal rot, allein grün.
2. **`exam.test.js` nach Gruppen auswählen:** die Coverage-Map bekommt Guards je Gruppe (`describe`), `test:changed` startet nur die passenden über `--test-name-pattern`. Die Gruppen laufen schon heute einzeln. Beispiel course-timetable: die zwei betroffenen Gruppen brauchten je unter einer Minute statt 8. Bei breit genutzten Dateien (`frame.js`, `exam.css`, `harness.js`) weiterhin alle.
3. **`anonymous.test.js` neben den anderen Browser-Dateien** laufen lassen: eigener Port 8090, kein Keycloak, keine geteilten Konten. Spart bis knapp 3 min.
4. **Content-Suite (8080) und Exam-Suite (8089) gleichzeitig:** größter Gewinn, aber erst nach einer Klärung: Beide melden sich mit denselben Demo-Konten an, und deren Einstellungen (Sprache, dunkles Design, zuletzt besuchte Seite) hängen am Konto - die Läufe würden sie sich gegenseitig umstellen. Braucht eigene Demo-Konten je Lauf oder Einstellungen außerhalb des Kontos.

**Wann der volle Lauf nötig bleibt (Vorschlag):** einmal am Ende eines Changes, der Server-Grundlagen, Harness, Anmeldung oder geteilte Client-Dateien anfasst. Sonst reichen Unit-Dateien plus `test:changed`, sobald Schritt 2 steht. Voraussetzung ist eine ehrliche Map; ein regelmäßiger voller Lauf (z. B. nachts) fängt auf, was sie übersieht.

**Offen für Gerald:** ob nach Schritt 2 der volle Lauf pro Change entfallen darf; ob die Demo-Realm ein zweites Kontenpaar bekommt (Schritt 4).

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
