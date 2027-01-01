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

## class-curriculum: Deploy und die Verordnungen eintragen
Rest aus dem Change `class-curriculum` (archiviert 2027-01-01 als `2027-01-01-class-curriculum`, Tasks 11.1 bis 11.5). Der Code ist fertig; offen ist, was an der Instanz htl.dev zu tun ist. Kein neuer Code erwartet, also eher Arbeit über MCP als ein Change.

- Deploy auf htl.dev nach einem Backup; prüfen, dass die Klassen, die `Kubernetes` übernommen hatten, es als Abweichung zeigen, im Unterrichtsprotokoll und am Board.
- Mit Gerald: welche Schulformen die Schule führt, ihre Klassenkürzel und die Anlage je Schulform; die vier Studiengänge anlegen.
- `Informatik`: die Verordnung im RIS lesen, die Stundentafel eintragen, und für jedes Pflichtfach seinen Lehrplan und die gesetzlichen Kompetenzen mit Satz, Lehrstoff, Schulstufe, Semester und Quelle; was `WMC` und `POSE` schon halten, bleibt, außer wo die Verordnung es korrigiert.
- Gerald prüft drei Fächer von `Informatik` gegen die Verordnung; korrigieren, was er findet.
- `Medientechnik`, `Elektronik`, `Medizintechnik` genauso; ein Lehrplan wird nur geteilt, wo der Text derselbe ist; Gerald prüft je eine Stichprobe.

## Vorlagen: eine Ebene zwischen Schule und Klasse
Idee von Gerald (2027-01-01). Baut auf `class-curriculum` auf und kommt als eigener Change, nachdem `class-curriculum` abgeschlossen und archiviert ist.

**Anlass.** Jede Lehrkraft hat beim Lehrstoff eine eigene Präferenz: Reihenfolge und Kernkompetenzen. Alle WMC-Klassen von Gerald und Franz folgen dem, was heute unter „Schule" steht. Beginnt eine neue Lehrkraft, will Gerald ihr seine Linie kopieren und sie mit ihr durchgehen. Heute geht das nicht: Die neue Lehrkraft müsste ihre Linie in jeder ihrer Klassen einzeln als Abweichung eintragen, oder ein Admin legt ein zweites Curriculum an, eine Vollkopie mit Blöcken, Seiten und Ticks, die auseinanderläuft und am Board keinen Platz hat (ein Fach steht in einem Programm genau einmal und ist genau ein Curriculum).

**Die Ebene.** Eine benannte Vorlage pro Fach (Curriculum) zwischen Schule und Klasse: Gesetz, Schule, Vorlage, Klasse.
- Sie hält dasselbe wie die Ebene einer Klasse: Plätze von Blöcken (Schulstufe, Semester) und Kernkompetenzen (geändert, gestrichen, eigene). Blöcke, Seiten, Ticks und Voraussetzungen bleiben gemeinsam.
- Sie gehört einer oder mehreren Lehrkräften (Gerald und Franz), und die ändern sie selbst, ohne Admin.
- Eine Vorlage lässt sich kopieren: der Einstieg mit einer neuen Lehrkraft.
- Eine Klasse folgt pro Fach einer Vorlage oder keiner (dann der Schule) und weicht wie bisher nur im Einzelfall ab (Kubernetes in der `5CHIF`).
- Unterrichtspläne gibt es schon mehrere pro Curriculum; zu einer anderen Reihenfolge legt die Lehrkraft einen eigenen an.

Von Gerald entschieden (2027-01-01):
- **Die Schule bleibt die Basis.** Eine Vorlage speichert wie eine Klasse nur ihre Abweichung von der Schule und folgt der Schule in allem anderen. Was heute unter „Schule" steht (Geralds Linie), bleibt dort.
- **Pfeile weg von der Schule sind richtig**, auch für das, was eine Vorlage verschiebt: Es ist eine Abweichung vom Lehrplan der Schule, und das ist Information.
- **Die Vorlage steht im Board als Selektor**: neben dem Standard der Schule und einer Klasse wählt man dort eine Vorlage, sieht und ändert sie.
- **Eine Klasse wählt ihre Vorlage ausdrücklich, pro Fach.** Die Vorlage der Lehrkraft aus dem Stundenplan wird nur vorgeschlagen. Sie hängt nicht automatisch an der Lehrkraft: Ein Lehrerwechsel in der 5. würde sonst rückwirkend umstellen, was die Klasse in der 4. gemacht hat.

Nachtrag aus den Use Cases (`AI/use-cases/`, Gerald, 2027-01-01):
- Der Standard der Schule bleibt beim Admin (AV). Der Plan des Fachvorstands (FV) ist eine Vorlage für die Lehrkräfte. Vorerst darf jede Lehrkraft, was der FV darf; FV als eigene Rolle kommt später.
- **Eigene Blöcke:** Der FV legt Blöcke für alle an (`Podman`), Lehrkräfte verwenden sie dann. Ein Block muss also im Fach existieren können, ohne im Standard der Schule zu stehen, und eine Vorlage oder Klasse nimmt einen Block und lässt einen anderen weg (`Podman` statt `Docker`). Das geht über den ursprünglichen Umfang (Reihenfolge und Kernkompetenzen) hinaus; offene Punkte dazu in `AI/use-cases/gaps.md`.
- **Das Modell dahinter** (Gerald, 2027-01-01, ausführlich in `AI/use-cases/README.md` und `gaps.md`): Ein Block ist ein Thema, das die Lehrkraft verwendet, um Kernkompetenzen abzudecken, die wiederum gesetzliche Kompetenzen abdecken. Die Kernkompetenzen gehören der Lehrkraft, also der Vorlage; der Standard der Schule hält gesetzliche Kompetenzen und Blöcke, keine Kernkompetenzen mehr. Die Verbindung Block → Kernkompetenz liegt in der Vorlage, direkt und nicht über Häkchen auf Seiten. Mindestens eine Kernkompetenz pro gesetzlicher Kompetenz. Ein nicht platzierter Block steht als Angebot am Rand; wer einen Block weglässt, muss dessen Kernkompetenzen anders abdecken; Seiten in einem Block sind Angebote. Bei einer Übernahme wird pro gesetzlicher Kompetenz gesagt, was die Klasse abgedeckt hat. Eine Klasse folgt ihrer Vorlage, bis sie eigens umgeplant wird; ab dann hält sie eine Kopie und folgt nicht mehr (nicht: einzelne Abweichungen wie heute). Weitere Fälle in `AI/use-cases/05-more-cases.md`. Damit ist dieser Eintrag kein Aufsatz auf `class-curriculum` mehr, sondern baut dessen Kernkompetenz-Schicht um: vor einem Proposal in einer Explore-Session zuschneiden.
- Altes und neues Gesetz gelten nebeneinander, je nach Jahrgang der Klasse: eigener Punkt in `AI/use-cases/gaps.md`, nicht Teil dieses Eintrags.

Offen, vor oder im Proposal zu klären:
- Die Pfeile am Board einer Klasse: einer von der Schule zum Platz der Klasse, oder unterscheidbar, was die Vorlage und was die Klasse selbst verschoben hat?
- Wer legt eine Vorlage an, wer kopiert sie, und wer trägt Besitzer:innen ein (jede Lehrkraft, oder der Admin)? Wer wählt die Vorlage einer Klasse: die Lehrkraft des Fachs in der Klasse, wie bei der Ebene der Klasse?
- Wechselt eine Klasse die Vorlage oder wird eine Vorlage gelöscht: Was wird aus den Abweichungen der Klasse und aus dem, was schon gehalten und beurteilt ist? Eine eigene Kernkompetenz der Vorlage kann auf Spalten des Notenbuchs angehakt sein.
- Eine Kopie kopiert die Abweichungen; danach laufen Original und Kopie getrennt. Soll sichtbar bleiben, wovon kopiert wurde?
- Die Schule ändert etwas, das eine Vorlage auch geändert hat: dieselbe Regel wie bei der Klasse (gleicher Platz löscht die Abweichung)?
- Das Notenbuch schuldet, was die Klasse lehrt: die Lesart „Schule, dann Vorlage, dann Klasse" muss `placesOf` und `owed` gemeinsam tragen.
- MCP: Tools für Vorlagen (lesen, anlegen, kopieren, ändern, einer Klasse zuweisen).

Betrifft voraussichtlich `class-curriculum`, `competences`, `curriculum-grades`, `mcp-planning-tools`, `study-programmes`. Die UI-Arbeit mit dem Skill `impeccable`.

# Permissions

## Foto-Import nur mit `student-images`, ohne `admin`
Auftrag von Gerald (2026-12-29, übermittelt aus der htl-claude-Session): Für den Import von Schülerfotos soll nur noch `student-images` nötig sein, kein `admin`. Seite `/exam/photos`, API, MCP-Import (`begin`/`get`/`confirm`/`discard_photo_import`) und der Eintrag „Photos“ im Misc-Menü sollen für eine Lehrkraft mit `student-images` ohne `admin` funktionieren.

Ist-Zustand: `requirePhotoAdmin` und `photoAdminPage` in `exam/gate.js` verlangen `student-images` + `teacher` + `admin`; `exam/routes-photos.js` schützt damit summary, match, PUT und delete sowie die Seite; MCP-Gate `photoAdmin` in `exam/mcp-tools/photos.js`. Das Ansehen (`GET /exam/photos/:username`) ist schon `student-images` + Klassen-Scope und bleibt so.

Von Gerald entschieden (laut der anderen Session):
- Ohne `admin` nur Fotos von Schülern der eigenen Klassen importieren: serverseitig über `classScope` bei match, `PUT /exam/api/photos/:username` und MCP-confirm, nicht nur in der Oberfläche. Admins mit `student-images` weiterhin für alle Klassen. Tests für eigene und fremde Klasse.
- Löschen bleibt bei `admin`: `POST /exam/api/photos/delete` behält das bisherige Gate und antwortet ohne `admin` mit 403; die Seite zeigt die Lösch-Bedienung nur Admins; beides mit Test. Dass ein Import ein vorhandenes Foto ersetzt, ist kein Löschen in diesem Sinn.

Noch mit Gerald zu klären (Vorschlag der anderen Session): Summary ohne `admin` ebenfalls nur für eigene Klassen; `teacher` bleibt Voraussetzung wie bei allen Lehrerseiten.

Mitziehen: Namen der Gates (nicht mehr „Admin“), Specs `student-photos` und `mcp-photo-import`, `docs-exam-module.md`, `docs-permissions.md`, `docs-mcp.md`, `docs-development.md`, `AI/architecture.md`, `skills/import-student-photos/SKILL.md`, MCP-Beschreibungen, `test/exam-photos.test.js` (der Fall „A teacher who is no admin“ erwartet derzeit eine Ablehnung) und die MCP-Tests.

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
