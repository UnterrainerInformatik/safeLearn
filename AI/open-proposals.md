<!-- Offene Punkte, die noch nicht zu einem OpenSpec-Change geworden sind.
     Format: # <Kategorie>, darunter ## <Titel>, gefolgt von einer freien Beschreibung.
     Ein Eintrag wird gelöscht, sobald daraus ein Change unter openspec/changes/ entstanden ist
     (der Change trägt dazu die Zeile "Source: AI/open-proposals.md" in proposal.md). -->

# Reader

## Kursfarben: jedes Fach eine Farbfamilie
Auf den ersten Blick sehen, in welchem Kurs man ist. Baut auf `reader-topic-tabs` auf und ändert dessen Specs, also erst nach dessen Archivierung anlegen. (Gerald, 2026-12-24, nach Probebildern mit WMC in Orange und POS in Blau)

**Fix entschieden:**
- Die Farbe hängt am **Fach**, nicht am einzelnen Kurs: WMC ist in jeder Klasse und jedem Jahr orange.
- Die Kursleiste und das Kursschild in der Zeile unter der Topbar tragen die kräftige Kursfarbe. Die Reiter und die Stoffansicht tragen Töne aus der Familie des Fachs.
- Eine Seite aus dem Stoff übernimmt die Farbe ihres Reiters statt der ihres Ordners.
- **Acht** Töne pro Familie (vier waren Gerald zu wenig), abwechselnd dunkel mit weißer und hell mit dunkler Schrift. Ab dem neunten Block von vorne.
- Die Farben werden automatisch vergeben und sind **nicht änderbar**; es gibt dafür keine Einstellung.

**Vorgeschlagen, von Gerald noch nicht ausdrücklich bestätigt:**
- Sechs Familien (Orange, Blau, Grün, Violett, Pink, Türkis). Bei mehr Fächern wiederholt sich eine, der Name steht immer dabei.
- Ordner im Baum neutral grau, sobald ein Kurs mit Stoff gewählt ist; heute fällt ein violetter Ordner neben Orange heraus. Ohne Kurs oder ohne Lehrplan bleiben die Ordnerfarben.

**Probetöne (Reiter 1 bis 8):**
- WMC, Leiste `#c2410c`: `#a8330f #ffb224 #7a3b12 #ff8a3d #b45309 #e3bb8c #861f1f #f5a68a`
- POS, Leiste `#1d4ed8`: `#0a5f96 #7cc4f5 #3f35b8 #5fd0e0 #1e3f8f #a9b4ff #155e75 #b3c4de`
- Schrift auf den hellen (geraden) Tönen `#14181f`, sonst weiß; Kontrast überall mindestens 5,0.

**An den Probebildern zu richten:**
- Farbiger Text auf Weiß (Seitennummer, offene Seite in der Topbar) ist bei hellen Tönen zu blass und braucht einen dunkleren Ton.
- Im dunklen Schema wird der Grund der Stoffansicht bei hellen Tönen zu hell, graue Schrift verliert Kontrast.
- Ähnliche Paare auseinanderziehen: WMC 6 und 8, POS 1 und 7. Alle Familien mit HW/MTST (rot) und EXE (gelb) prüfen.
- Zu klären: wie ein Fach zu seiner Familie kommt, sodass sie in jeder Klasse und jedem Jahr gleich bleibt, WMC orange ist und möglichst wenige Fächer sich eine teilen.

## Kursleiste als Schalter: eigene Liste statt select
Die Kursleiste über dem Baum wird selbst zum Kurswechsel. Ändert Specs von `reader-topic-tabs`, also erst nach dessen Archivierung anlegen. Der farbige Grund kommt aus dem Eintrag „Kursfarben“; am besten danach oder zusammen damit. (Gerald, 2026-12-24)

**Fix entschieden:**
- Kein natives `select` mehr in der Kursleiste, das Feld „Kurs“ rechts fällt weg.
- Ein Klick auf die **ganze Leiste** klappt nach unten eine selbst gebaute Liste auf.
- Jeder Kurs steht dort mit seiner Bezeichnung auf dem Grund seiner Kursfarbe; die Auswahl wechselt den Kurs.

**Vorgeschlagen, von Gerald noch nicht ausdrücklich bestätigt:**
- Klasse neben dem Fach, denn zwei Klassen im selben Fach haben dieselbe Farbe.
- Der aktuelle Kurs trägt ein Häkchen, nicht nur Farbe.
- Pfeiltasten und Enter wie beim normalen Auswahlfeld, Escape oder ein Klick daneben schließt.
- Bei nur einem Kurs ist die Leiste nur Beschriftung und nicht anklickbar.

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
