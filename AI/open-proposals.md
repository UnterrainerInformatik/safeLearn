<!-- Offene Punkte, die noch nicht zu einem OpenSpec-Change geworden sind.
     Format: # <Kategorie>, darunter ## <Titel>, gefolgt von einer freien Beschreibung.
     Ein Eintrag wird gelöscht, sobald daraus ein Change unter openspec/changes/ entstanden ist
     (der Change trägt dazu die Zeile "Source: AI/open-proposals.md" in proposal.md). -->

# Reader

# Directory-Search

## Offen: Aufbewahrungsregel läuft nirgends
Die 2026-09-10 beschlossene Regel — ein föderiertes Konto verschwindet, sobald ein voller LDAP-Sync es in der Quelle nicht mehr findet (Capability `realm-directory-integrity`) — ist nicht scharf geschaltet: beide Provider stehen auf `fullSyncPeriod=-1`/`changedSyncPeriod=-1`, es läuft also kein periodischer Sync. Und Keycloaks voller Sync *entfernt* von sich aus nichts; er importiert und aktualisiert nur. Was tatsächlich aufräumt, ist der Mechanismus, der beim Provider-Split am 2026-09-13 sichtbar wurde (siehe [[keycloak-dead-federation-link-deletes-on-read]]): ein Konto, dessen Provider es nicht mehr findet, wird beim nächsten Zugriff gelöscht. Zu klären, bevor die Regel als umgesetzt gilt.

Dazu am 2026-09-13 beobachtet: **manuell ausgelöste Syncs setzen `lastSync` nicht.** Nach zwei vollen Syncs über `ldap-teachers` steht dort immer noch gar kein `lastSync`, und `ldap-students` trägt unverändert seinen Wert vom 2025-10-19. Damit ist „Sync changed users" hier kein Delta: auf `ldap-teachers` beginnt das Fenster bei 1970 (also faktisch ein Full Sync), auf `ldap-students` im Oktober 2025. Solange kein periodischer Sync läuft, ist „Sync all users" die einzige Variante mit vorhersagbarem Verhalten — bei 1.978 Konten kostet sie ohnehin nur Sekunden (heute: 3,1 s für 1.721 Studenten, 1,0 s für 250 Lehrer).

# Planung

## Lehrplan über alle Schulstufen: was noch offen ist
Der Change `subject-curriculum` (2026-12-30) hat umgesetzt: ein Lehrplan pro Fach über alle Schulstufen, Schulstufe an Block, Gesetzes-Kompetenz, Kompetenz und Stoffplanung, die Übersichtsseite, die Seite je Schulstufe, die Schulstufe des Kurses aus dem Klassennamen und das Übernehmen eines Blocks einer anderen Schulstufe. Von der ursprünglichen Idee (Gerald, 2026-12-30) ist ein Teil offen (die Fächerkoordination hat `class-curriculum` umgesetzt):

**Kompetenzen über die Jahre.** Was in einer früheren Schulstufe tatsächlich beurteilt wurde, soll in der späteren zählen (dieselben Schüler:innen). Heute sagt das Notenbuch der 5. nur, dass eine in die 4. vorgezogene Kompetenz nicht mehr geschuldet ist; ob sie in der 4. wirklich beurteilt wurde, sagt es nicht. Vor einem Change zu klären: Woran wird ein:e Schüler:in über die Jahre erkannt (Benutzername), und was gilt für Wiederholer:innen und Quereinsteiger:innen?

Betrifft voraussichtlich die Specs `curriculum-grades`, `competences`, `gradebook`.

## class-curriculum: Reste nach dem Eintragen der Verordnungen
Rest aus dem Change `class-curriculum` (archiviert 2027-01-01 als `2027-01-01-class-curriculum`, Tasks 11.4 und 11.5). Kein neuer Code erwartet, Arbeit über MCP an htl.dev.

Erledigt am 2027-01-01: Deploy geprüft (`Kubernetes` steht in der `5chif` als Abweichung). Alle vier Studiengänge haben ihre Stundentafel und die gesetzlichen Kompetenzen aus der konsolidierten Fassung des RIS vom 2027-01-01, maschinell gegen die erzeugten Listen verglichen (keine Abweichung): `Informatik` (`hif`, Anlage 1.10, 392 Sätze), `Medientechnik` (`hitm`, Anlage 1.11 mit Schwerpunkt B.2, 395 neue Sätze, mit der schulautonomen Vertiefung 2.6.1 Web- und App-Entwicklung als `WAE`), `Elektronik` (`hel`, Anlage 1.5, 264), `Medizintechnik` (`hbg`, Anlage 1.3 ohne B.1 Medizininformatik, von Gerald bestätigt, 240). Geteilt sind `REL`, `D`, `E`, `GGP`, `NW`, `BESP`, `WIR`; `SOPK` (I. und II. Jahrgang) gilt für `hif` und `hitm`, `SOPK_I` (alles im I. Jahrgang) für `hel` und `hbg`; Angewandte Mathematik ist je Anlage ein eigener Lehrplan (`AM`, `AM_IT`, `AM_EL`, `AM_BG`). `REL` und `BESP` stehen nur in der Tafel. Fachkürzel sind vorläufig. Seit 2027-01-01 tragen `WMC` („Webprogrammierung und Mobile Computing“) und `POSE` („Programmieren und Software Engineering“) ihren vollen Namen. Die Stichprobe durch Gerald (11.4) hat er gestrichen.

Offen:
- Die Vorspanne „aller Bereiche“ ohne Jahrgang sind nirgends eingetragen: `AM` (Informatik), `CPR`, Laboratorium und Prototypenbau beider Anlagen.
- Klein: in `D` fehlen im Lehrstoff die Überschriften „Bereich …“; `CPR` II. Jahrgang nennt in der Quelle die Kompetenzmodule 3 und 4 nicht.
- Nach Ermessen zugeordneter Lehrstoff (Sätze wörtlich, Zuordnung nicht): `WIR` ganz, die Ergänzungen der Mathematik, `NW`, `E`, `SOPK`, Laboratorium.

Werkzeug: `AI/tools/ris-curriculum/` (`BRIEF.md` und `BRIEF_<studiengang>.md` beschreiben den Ablauf; `parse*.py` zerlegt die Anlage, `gen.py` baut die Liste wörtlich, `verify.mjs` vergleicht über einen eingeloggten Browser, `FILES=` wählt die Lehrpläne; die Namensdateien liegen je Studiengang in einem Ordner). Bekannte Lücken des Parsers: ein Satz ohne Aufzählungsstrich im Fließtext, ein Bereichswechsel mitten in der Aufzählung, Lehrstoff ohne Bereichsüberschrift, Bereichsnamen, die sich zwischen Aufgabe und Lehrstoff unterscheiden (auch nur im Strich); die `*_fix_*.py` und `mk_hel_hwe_mtrs.py` zeigen die Korrekturen.

## Nach den Vorlagen: eigene Blöcke und Linienwechsel
Rest der Idee „Vorlagen: eine Ebene zwischen Schule und Klasse" (Gerald, 2027-01-01). Die Linie selbst (Plätze, Kernkompetenzen, Block → Kernkompetenz, Besitzer:innen, Kopie, Klasse folgt und koppelt sich ab, Selektor am Board, MCP) ist der Change `curriculum-lines`. Zugeschnitten am 2027-01-01, in dieser Reihenfolge, jeder als eigener Change nach `curriculum-lines`:

**`subject-blocks`: Blöcke außerhalb des Standards.** Der FV (vorerst jede Lehrkraft) legt Blöcke für alle an (`Podman`), die in keinem Standard stehen und als Angebot am Rand stehen. Eine Linie oder Klasse nimmt einen Block und lässt einen anderen weg (`Podman` statt `Docker`); wer einen Block weglässt, muss dessen Kernkompetenzen anders abdecken, was nicht abgedeckt ist, wird als fehlend gemeldet. In Arbeit als Change `subject-blocks` (angelegt 2027-01-01). Die Vertiefung ist entschieden: Teil eines Blocks, kein eigener Block, und nicht in diesem Change (`AI/use-cases/gaps.md`).

**`line-takeover`: Linienwechsel mit Datum.** Eine Klasse wechselt die Linie ab einer Schulstufe oder mitten im Jahr (UC-O2, UC-M4), ohne die Vergangenheit umzustellen, und sieht pro gesetzlicher Kompetenz, was sie hatte und was die neue Linie erwartet (UC-O3). Dazu gehört der Eintrag „Kompetenzen über die Jahre" oben. Offen: Braucht es ein Datum an der Linie der Klasse, oder reicht es, dass Gehaltenes und Beurteiltes nie verschoben wird?

**Später, ohne Zuschnitt:** Angebote gegen geplante Seiten (welche Seiten eines Blocks zählen für „was fehlt") samt Vertiefungen: ein Kurs-Kennzeichen „absichtlich nicht gemacht" neben „Done earlier", und die Frage, ob eine Seite schon im Block als optional markiert wird, die Untergrenze „mindestens eine Kernkompetenz pro gesetzlicher Kompetenz" als Warnung und die Liste für den AV, die Prognose der Abdeckung (UC-M5), zwei Verordnungen nebeneinander (`gaps.md`, Vorschlag mit Versionen), FV als eigene Rolle.

Betrifft voraussichtlich `curriculum-lines`, `class-curriculum`, `competences`, `curriculum-grades`, `mcp-planning-tools`. Die UI-Arbeit mit dem Skill `impeccable`.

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
