---
lang: de-AT
klasse: 3AHIF
nummer: 1
ausgabe: 2026-11-10
abgabe: 2026-11-24
fach: "POSE - Programmieren und Software Engineering"
footer: "3AHIF - POSE - Hausübung 1"
themen:
  - Java Collections
  - Java Stream API
  - Java Date and Time
  - Java Unit Testing with JUnit
---

# Hausübung 1 - 3AHIF - Ausgabe 2026-11-10 - Abgabe 2026-11-24

## Rahmen

- **Zeitraum**: von Dienstag, 10.11.2026 bis Dienstag, 24.11.2026, 23:59 Uhr.
- **Aufwand**: ca. 7 Stunden. Teile Dir die Arbeit auf mehrere Abende auf, die
  Aufgaben bauen aufeinander auf.
- **Einzelarbeit.** Austausch über Ideen ist in Ordnung, abgegebener Code und
  Dokumentation sind Deine eigenen.
- **KI ist erlaubt** (ChatGPT, Claude, Copilot, ...). Du musst nicht angeben,
  was von der KI stammt, aber:
  1. Du musst **alles verstehen**, was Du abgibst, Code wie Dokumentation.
  2. Die Abgabe enthält **nur Stoff aus den Themen** dieser Hausübung (siehe
     Themen). Schlägt die KI etwas anderes vor, ersetzt Du es durch Mittel
     aus dem Stoff.
  3. Bei Bedarf gibt es **Nachfragen** zu Deiner Abgabe. Was Du nicht erklären
     kannst, führt zu **Punkteabzug**.
- Code, Kommentare und Bezeichner auf Englisch, Dokumentation auf Deutsch.
- Werkzeuge: IntelliJ IDEA, JDK 25 (LTS) oder ab JDK 27, Maven, JUnit 5. Keine weiteren
  Bibliotheken außer JUnit.

## Themen

Stoff: [[Java Collections]], [[Java Stream API]], [[Java Date and Time]],
[[Java Unit Testing with JUnit]].

| Aufgabe                                   | Collections | Streams | Date and Time | JUnit |
| ----------------------------------------- | :---------: | :-----: | :-----------: | :---: |
| 1 - Fahrräder und Kund:innen              |      x      |         |               |   x   |
| 2 - Ausleihe und Rückgabe                 |      x      |         |       x       |   x   |
| 3 - Auswertungen                          |             |    x    |       x       |   x   |
| 4 - Dokumentation und Ausführungsnachweis |             |         |               |   x   |

## Ausgangslage

Die Gemeinde betreibt einen kleinen Fahrradverleih am Bahnhof: Citybikes,
E-Bikes und Lastenräder. Bisher wird mit einer Papierliste gearbeitet. Du
entwickelst die Kernlogik einer Verwaltung, die später eine Oberfläche bekommt.
Diese Hausübung umfasst **nur die Logik**, eine Konsolen-Demo in `main` genügt.

Starte mit einem leeren Maven-Projekt, `groupId` `at.htl.bikerental`.

## Aufgabe 1 - Fahrräder und Kund:innen (ca. 1,5 h)

**Anforderungen**

- Ein Fahrrad hat eine eindeutige Inventarnummer (z. B. `CB-007`), einen Typ
  (`CITY`, `E_BIKE`, `CARGO`) und einen Stundentarif in Cent.
- Eine Kund:in hat eine Kundennummer, einen Namen und eine E-Mail-Adresse.
- Eine Klasse `RentalService` verwaltet alle Fahrräder und Kund:innen. Wähle
  für jede Ablage die passende Collection und begründe die Wahl in der
  Dokumentation (Zugriff über Inventarnummer, keine Duplikate, Reihenfolge?).
- Fahrräder können hinzugefügt, gesucht und nach Typ aufgelistet werden.

**Akzeptanzkriterien**

- [ ] Ein zweites Fahrrad mit derselben Inventarnummer wird abgelehnt
      (`IllegalArgumentException`).
- [ ] Die Suche nach einer unbekannten Inventarnummer liefert ein leeres
      `Optional`, keine Exception.
- [ ] `findByType(CARGO)` liefert genau die Lastenräder, sortiert nach
      Inventarnummer.

## Aufgabe 2 - Ausleihe und Rückgabe (ca. 2,5 h)

**Anforderungen**

- Eine Ausleihe verbindet Fahrrad und Kund:in mit Beginn und Ende
  (`LocalDateTime`). Ein Fahrrad kann nur einmal gleichzeitig verliehen sein.
- Der Preis wird pro **angefangener** Stunde berechnet. Zwischen 22:00 und
  06:00 Uhr wird nichts verrechnet (Nachttarif), eine Ausleihe kann über
  Mitternacht gehen.
- Eine Ausleihe dauert höchstens 3 Tage; wird ein Fahrrad später
  zurückgegeben, kommt eine Pauschale von 20 Euro pro angefangenem Tag dazu.
- Die Uhrzeit kommt über eine `java.time.Clock`, damit Tests eine feste Zeit
  setzen können.

**Akzeptanzkriterien**

- [ ] 10:00 bis 11:01 kostet 2 Stunden Tarif.
- [ ] 21:30 bis 07:15 am Folgetag kostet 0,5 h vor 22:00 und 1,25 h nach 06:00,
      also 2 angefangene Stunden.
- [ ] Ein verliehenes Fahrrad kann nicht ein zweites Mal verliehen werden.
- [ ] Rückgabe nach 4 Tagen und 2 Stunden ergibt Tarif plus 2 x 20 Euro.

## Aufgabe 3 - Auswertungen (ca. 1,5 h)

Alle Auswertungen mit der Stream API, ohne Schleifen.

**Anforderungen**

- Umsatz pro Fahrradtyp für einen Monat (`YearMonth`) als `Map<BikeType, Long>`.
- Die drei Kund:innen mit den meisten Ausleihstunden in einem Zeitraum.
- Durchschnittliche Ausleihdauer (`Duration`) pro Wochentag.
- Alle Fahrräder, die in den letzten 30 Tagen nie verliehen waren.

**Akzeptanzkriterien**

- [ ] Ein Monat ohne Ausleihen liefert eine Map mit allen Typen und 0, nicht
      eine leere Map.
- [ ] Bei Gleichstand der Ausleihstunden entscheidet der Name alphabetisch.
- [ ] Die Auswertung pro Wochentag enthält nur Wochentage mit Ausleihen.

## Aufgabe 4 - Dokumentation und Ausführungsnachweis (ca. 1,5 h)

- Schreib die technische Dokumentation als `README.md` im Projekt (Inhalt siehe
  Abgabe).
- Weise jedes Akzeptanzkriterium aus Aufgabe 1 bis 3 mit mindestens einem
  JUnit-5-Test nach. Der Testname sagt, welches Kriterium er prüft, z. B.
  `rentalOverMidnight_chargesOnlyDayHours()`.
- Feste Zeiten nur über `Clock.fixed(...)`, kein `LocalDateTime.now()` in den
  Tests.

## Abgabe

Abgabe über `<ABGABE-LINK>` bis **24.11.2026, 23:59 Uhr**. Abgegeben wird ein
Repository mit drei Teilen:

1. **Code**: das Maven-Projekt, `mvn test` läuft ohne weitere Schritte durch.
   Kein `target/`, kein `.idea/`.
2. **Technische Dokumentation** im `README.md`:
   - Überblick: was das Programm kann
   - Aufbau: Klassendiagramm (PlantUML oder Mermaid) mit kurzer Erklärung
   - Designentscheidungen: mindestens drei, darunter die Wahl der Collections
     und die Berechnung des Nachttarifs
   - Build und Start: Voraussetzungen und Befehle
   - Bekannte Einschränkungen
3. **Ausführungsnachweis** über **Unit-Tests**: die JUnit-Tests aus Aufgabe 4
   und die Konsolenausgabe von `mvn test` als `docs/testlauf.txt`.

## Bewertung

| Teil                                               | Punkte |
| -------------------------------------------------- | -----: |
| Aufgabe 1 - Fahrräder und Kund:innen               |     12 |
| Aufgabe 2 - Ausleihe und Rückgabe                  |     23 |
| Aufgabe 3 - Auswertungen                           |     15 |
| Codequalität (Struktur, Namen, Fehlerbehandlung)   |     15 |
| Technische Dokumentation                           |     15 |
| Ausführungsnachweis (Unit-Tests, Testlauf)         |     20 |
| **Summe**                                          | **100** |

- Verspätete Abgabe: 10 Punkte Abzug pro angefangenem Tag, nach 3 Tagen wird
  die Abgabe nicht mehr angenommen.
- Kannst Du bei einer Nachfrage einen Teil Deiner Abgabe nicht erklären, gibt
  es Punkteabzug, bis zu den vollen Punkten dieses Teils.
- Stoff außerhalb der Themen führt ebenfalls zu Punkteabzug.
