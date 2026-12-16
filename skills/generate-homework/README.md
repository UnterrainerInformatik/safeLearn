# generate-homework - Definitionen

Eine Hausübung ist ein Programmierauftrag, den die Schüler:innen **zu Hause**
erledigen: **5 bis 8 Stunden** Programmieraufwand, **KI ist erlaubt**, sie deckt
**mehrere Themen** ab, die die Lehrkraft vorgibt. Sie ist nicht die dreistündige
Angabe im Klassenzimmer (dafür `generate-test`) und nicht die Live-Coding-Stunde
(dafür `generate-exercise`).

Beispiel (vollständig, Stoff Java Collections, Streams, Date and Time, JUnit):
`Hausübung 1 - 3AHIF - Ausgabe 2026-11-10 - Abgabe 2026-11-24.md` in diesem
Verzeichnis, daneben das PDF. Das ist die Vorlage für Aufbau, Tonfall und Dichte.

## Input

- **Themen**: mindestens zwei, von der Lehrkraft genannt. Ohne Themen wird nichts
  generiert. Das echte Material wird gelesen; es liegt dort, wo die Konventionen der
  Instanz es sagen (`get_conventions`), ohne Konventionen in `<working folder>/generate-presentation/`,
  `<working folder>/generate-exercise/` und `<working folder>/generate-handout/` (Standard):
  verlangt wird nur, was im Unterricht vorkam.
- **Klasse**, **laufende Nummer**, **Ausgabedatum**, **Abgabedatum** (Standard:
  zwei Wochen nach der Ausgabe).
- **Sprache**: Deutsch, außer die Lehrkraft verlangt etwas anderes.
- **Art des Ausführungsnachweises**: Unit-Tests, Bildschirmprotokoll oder beides
  (Standard: Unit-Tests für die Logik, Bildschirmprotokoll für alles mit
  Oberfläche oder Netzwerk).
- **Abgabeweg**: GitHub Classroom, Moodle, ZIP ... - im Text als Platzhalter
  `<ABGABE-LINK>`, die Lehrkraft setzt den echten Link von Hand ein.

## Rahmen (steht auf dem Blatt)

- Arbeit zu Hause, Einzelarbeit, Zeitraum von Ausgabe bis Abgabe.
- Aufwand 5 bis 8 Stunden. Geschätzt für eine:n durchschnittliche:n Schüler:in
  der Klasse, **die KI sinnvoll einsetzt** - KI ist erlaubt, also muss die
  Aufgabe auch mit KI noch 5 bis 8 Stunden Denken, Bauen, Testen und
  Dokumentieren brauchen.
- KI erlaubt (ChatGPT, Claude, Copilot, ...). **Keine KI-Deklaration**: was
  von der KI stammt, muss nicht angegeben werden. Dafür gilt:
  1. **Alles muss verstanden sein**, Code wie Dokumentation.
  2. **Nur Stoff aus den Themen** der Hausübung. Was die KI darüber hinaus
     vorschlägt, ersetzen die Schüler:innen durch Mittel aus dem Stoff. Naheliegende
     Fallen (z. B. Exceptions, Lambdas und Streams, bevor sie dran waren) nennt das Blatt
     ausdrücklich als nicht erlaubt.
  3. **Nachfragen bei Bedarf.** Was bei einer Nachfrage nicht erklärt werden
     kann, führt zu Punkteabzug, bis zu den vollen Punkten des Teils; ebenso
     Stoff außerhalb der Themen.
- Code, Kommentare und Bezeichner auf Englisch, Dokumentation in der Sprache der
  Angabe.
- Java-Projekte: **mindestens JDK 25 (LTS)**, bei einer Nicht-LTS-Version
  **mindestens JDK 27**; das Blatt nennt beides und schließt JDK 26 aus.

## Aufgaben

- **Ein durchgehendes Szenario**, ein Projekt, das über die Aufgaben wächst -
  keine losen Einzelbeispiele. Nur so hat die technische Dokumentation etwas zu
  beschreiben.
- **3 bis 6 Aufgaben**, aufeinander aufbauend, Überschrift
  `## Aufgabe N - Titel (ca. X h)`. Die Stunden aller Aufgaben ergeben zusammen
  5 bis 8 h; Dokumentation und Ausführungsnachweis sind eine eigene Aufgabe mit
  eigener Zeitangabe (realistisch 1 bis 1,5 h).
- **Jedes Thema kommt in mindestens einer Aufgabe vor**, die Themenmatrix
  (Aufgabe x Thema) steht am Anfang des Blatts.
- Jede Aufgabe hat **Anforderungen** (was zu bauen ist) und **Akzeptanzkriterien**
  (prüfbar, als Checkliste `- [ ] ...`). Ein Akzeptanzkriterium ist etwas, das
  ein Unit-Test oder ein Screenshot belegen kann, nicht "sauber programmiert".
- **Bedienung**: wie das fertige Programm gestartet und gesteuert wird
  (Kommandozeilenparameter, Menü, URL ...), steht in einem eigenen Abschnitt
  vor den Aufgaben, bei Kommandozeilenparametern als Tabelle Aufruf - Wirkung,
  inklusive Verhalten ohne und mit unbekanntem Parameter.
- Vorgaben (Klassennamen, Schnittstellen, Datenformate) nur dort, wo die
  Lehrkraft beim Korrigieren vergleichen muss. Sonst Freiheit lassen.
- Keine Musterlösung im Blatt. Die Lehrkraft prüft vor der Ausgabe selbst, ob
  die Aufgabe machbar ist; das Skill prüft die Machbarkeit beim Schreiben.

## Musterlösung (auf Wunsch)

Eine Musterlösung ist ein vollständiges Projekt, wie es eine sehr gute Abgabe
wäre, an dem Ort, den die Konventionen der Instanz für Code nennen. Standard ist ein
eigener Unterordner neben dem Blatt:
`<working folder>/generate-homework/Hausübung <N> - <KLASSE> - Musterlösung/`.

- Erfüllt **jede** Anforderung und jedes Akzeptanzkriterium des Blatts, mit dem
  vorgeschriebenen Build (z. B. IntelliJ-Projekt samt Artifact) und
  Ausführungsnachweis.
- Verwendet **nur Stoff aus den Themen** - dieselbe Regel wie für die
  Schüler:innen. Wo das Blatt selbst etwas außerhalb verlangt, steht es im
  Bericht an die Lehrkraft.
- Enthält die technische Dokumentation (`README.md`) und den
  Ausführungsnachweis (`docs/`) so, wie sie abgegeben werden sollen; nur
  Screenshots aus der IDE stehen als Platzhalter.
- Wird vor dem Ablegen gebaut und ausgeführt, alle Prüfungen grün.
- Bleibt bei der Lehrkraft, kommt nie in das Abgabe-Repository der Klasse.

## Startcode (auf Wunsch)

Der Startcode ist das, was im Abgabe-Repository der Klasse am Anfang liegt. Er entsteht
dort, wo die Konventionen Code ablegen, standardmäßig in
`<working folder>/generate-homework/Hausübung <N> - <KLASSE> - Startcode/`. Er wird aus
der Musterlösung abgeleitet, damit beide zusammenpassen:

- **Gerüst**: Projekt- und Build-Konfiguration (z. B. IntelliJ-Projekt mit
  Artifact und Manifest), `.gitignore`.
- **mit Signaturen** (wenn die Lehrkraft das will): alle Klassen der
  Musterlösung mit ihren öffentlichen Signaturen und Javadoc, Rümpfe leer mit
  `// TODO` und einem Platzhalter-Rückgabewert; keine Felder, keine Logik.
  Hilfsklassen, die nur die Musterlösung braucht (Testdaten), fehlen.
- Vorlagen für `README.md` und den Ausführungsnachweis mit den verlangten
  Überschriften, ohne Inhalt.
- Kompiliert und startet, bevor er abgelegt wird.
- Das Blatt sagt, dass es Startcode gibt und dass die Signaturen nicht
  geändert werden; Aufwand und Aufgabentext werden um das gekürzt, was der
  Startcode schon erledigt.

## Abgabe (immer drei Teile)

1. **Code**: das vollständige Projekt, baut und startet mit einem dokumentierten
   Befehl (`mvn test`, `./gradlew run`, `npm start` ...). Keine Build-Artefakte,
   keine IDE-Ordner.
2. **Technische Dokumentation** (`README.md` im Projekt oder `docs/`):
   - Überblick: was das Programm kann
   - Aufbau: Pakete/Klassen/Komponenten, mindestens ein Diagramm (Klassen- oder
     Komponentendiagramm, PlantUML oder Mermaid erlaubt)
   - Designentscheidungen: warum so und nicht anders (mind. drei)
   - Build und Start: Voraussetzungen, Befehle
   - Bekannte Einschränkungen
3. **Ausführungsnachweis**:
   - **Unit-Tests**: automatisierte Tests, die die Akzeptanzkriterien abdecken,
     plus ein Testbericht (Konsolenausgabe oder Screenshot des grünen Laufs), oder
   - **Bildschirmprotokoll**: je Akzeptanzkriterium ein Screenshot oder
     Terminal-Mitschnitt mit einem Satz, was man sieht, in einem Dokument
     `docs/protokoll.md` (oder PDF).

## Bewertung

100 Punkte, als Tabelle im Blatt, die Lehrkraft darf die Gewichte ändern.
Will sie eine andere Gesamtpunktezahl (z. B. 40), steht sie als `punkte: 40`
im Frontmatter und alle Zeilen werden sinngemäß skaliert, auch der Abzug für
verspätete Abgabe. Standard:

| Teil                                         | Punkte |
| -------------------------------------------- | -----: |
| Funktionalität (Akzeptanzkriterien erfüllt)  |     50 |
| Codequalität (Struktur, Namen, Fehlerbehandlung) | 15 |
| Technische Dokumentation                     |     15 |
| Ausführungsnachweis (Tests bzw. Protokoll)   |     20 |

Die Funktionalität darf auf die Aufgaben aufgeteilt werden (eine Zeile pro
Aufgabe). Die Summe ist immer `punkte` (Standard 100). Verspätete Abgabe, Punkteabzug bei
Nachfragen und Stoff außerhalb der Themen stehen als Regeln unter der Tabelle.

## Titel und Dateiname

Ort und Dateiname bestimmen die Konventionen der Instanz (`get_conventions`). Standard ohne
Konventionen: Der Dateiname ist der `#`-Titel mit ` (HW)` dahinter. Der Titel hat immer diese Form:

```
Hausübung <N> - <KLASSE> - Ausgabe <yyyy-mm-dd> - Abgabe <yyyy-mm-dd>
```

z. B. `Hausübung 2 - 4AHIF - Ausgabe 2026-11-10 - Abgabe 2026-11-24 (HW).md`. Eine
englische Hausübung heißt `Homework <N> - <CLASS> - Issued <yyyy-mm-dd> - Due
<yyyy-mm-dd>`. Die Nummer läuft pro Klasse und Schuljahr; sie ergibt sich aus
den älteren Hausübungen der Klasse.

Statt Klasse und Daten darf der Titel die Handout-Variablen `%%var CLASS%%`, `%%var DATE%%`
und `%%var DUE_DATE%%` tragen; safeLearn und das PDF-Skript füllen sie (aus dem Frontmatter).

## Aufbau der Datei

```
---
lang: de-AT                       # en für Englisch
klasse: 4AHIF
nummer: 2
ausgabe: 2026-11-10
abgabe: 2026-11-24
fach: "WMC - Web and Mobile Computing"
footer: "4AHIF - WMC - Hausübung 2"
punkte: 100                       # optional, Standard 100
themen:
  - Quarkus REST
  - JPA mit Panache
---

# Hausübung 2 - 4AHIF - Ausgabe 2026-11-10 - Abgabe 2026-11-24

## Rahmen                     Aufwand, Zeitraum, Einzelarbeit, KI-Regeln
## Themen                      Themenmatrix Aufgabe x Thema, Stoff als [[Wikilinks]]
## Ausgangslage               das Szenario
## Aufgabe 1 - ... (ca. 2 h)  Anforderungen + Akzeptanzkriterien
...
## Aufgabe N - Dokumentation und Ausführungsnachweis (ca. 1 h)
## Abgabe                     die drei Teile, Abgabeweg <ABGABE-LINK>, Termin
## Bewertung                  Tabelle, Summe 100, Regeln darunter
```

## Das PDF

Wird vom Skript `<this skill's folder>/scripts/build_homework.py` aus
dem Markdown gebaut, nicht von Hand. Das Aussehen ist festgelegt
(`homework-header.tex`, `homework-defaults.yaml`):

- erste Seite: HTL-Leonding-Logo rechts oben, Titel, Infokasten mit Klasse,
  Fach, Ausgabe, Abgabe (Datum `dd.mm.yyyy`), Aufwand und "KI erlaubt, alles muss erklärbar sein"
- Fußzeile mit `footer` links und Seitenzahl rechts
- keine Aufgabe (kein `##`-Abschnitt) beginnt im unteren Sechstel einer Seite,
  sie rutscht dann auf die nächste Seite
- Wikilinks werden zu Klartext in Kursiv, Diagramme (PlantUML, Mermaid) werden
  gerendert
- A4, Noto Sans, Code in grauen Kästen
- die Seitenzahl ist frei: nicht kürzen, um Seiten zu sparen; vollständige
  Sätze gehen vor einer knappen Seite

Soll sich das Aussehen ändern, dann in diesen zwei Dateien, nicht in einzelnen PDFs.

## Prüfungsmaterial

Eine Hausübung fließt in die Beurteilung ein: die deutsche Fassung bleibt, eine
englische kommt nur zusätzlich dazu (siehe CLAUDE.md).
