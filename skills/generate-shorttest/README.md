# generate-shorttest - Definitionen

Ein Kurztest ist ein 20-Minuten-Test auf Papier: **zwei Gruppen** (A und B, damit
niemand vom Nachbarn abschreibt), je **5 Aufgaben zu 4 Punkten = 20 Punkte**. Er ist
nicht die dreistündige WMC-Angabe (dafür `generate-test`) und nicht der Online-Test
im safeLearn-Fragenpool (dafür `generate-online-test-questions`).

Beispiele (ein vollständiges Paar, Stoff Java Foundations und Essentials):
`Kurztest - Beispiel (Gruppe A).md` und `Kurztest - Beispiel (Gruppe B).md` in
diesem Verzeichnis. Das ist die Vorlage für Aufbau, Tonfall und Dichte.

## Rahmen (steht auf dem Blatt, nicht ändern)

- handschriftlich auf Papier, Laptop und Handy bleiben in der Tasche
- keine Hilfsmittel, KI verboten, nichts passiert mündlich
- 20 Minuten, 20 Punkte
- Code und Kommentare der Schüler auf Englisch, Erklärungen auf Deutsch
- Nicht verlangt: Imports, `package`-Zeilen, `main`-Methoden und Konstruktoren,
  solange die Aufgabe sie nicht nennt (Besonderheiten des Stoffs ergänzen)

## Aufgaben

- Immer **5 Aufgaben zu je 4 Punkten**, Überschrift
  `#### (4 Punkte) Aufgabe N - Titel (<Art>)`.
- Zwei Arten, in jeder Gruppe gemischt, Standard **3 Multiple-Choice + 2 freie
  Fragen** (die Lehrkraft darf anderes verlangen, aber beide Arten kommen vor):
  - **Multiple Choice**: genau **4 Aussagen** (`- ☐ ...`), die Anzahl der richtigen
    steht in der Überschrift (`Multiple Choice, 2 richtige Antworten`). Jede Aussage
    zählt einzeln 1 Punkt (richtig angekreuzt bzw. richtig nicht angekreuzt), keine
    Minuspunkte. Meist 2 richtige, gelegentlich 1 oder 3. Die Position der richtigen
    Aussagen wechselt.
  - **Freie Frage** (`(freie Frage)`): die Antwort muss in einen Kasten von 5 cm
    Höhe passen (Ausgabe notieren, kleine Klasse oder Methode schreiben, einen
    Satz begründen). Die Punkteverteilung steht in der Lösung.
- Nur Stoff, der wirklich im Unterricht vorkam. Falsche Aussagen sind typische
  Fehlvorstellungen, keine Spitzfindigkeiten.
- **Gruppe A und B**: gleiche Themen, gleiche Reihenfolge, gleiche Art pro
  Aufgabennummer, aber andere Aussagen, Werte, Namen und Codebeispiele. Beide
  Gruppen sind gleich schwer. Keine Aussage steht in beiden Gruppen wörtlich.
- Jede Aufgabe hat direkt dahinter einen `@@@ #variant-private`-Block mit der
  Lösung und der Punktevergabe, **geschlossen mit `@@@`**. Nie `#optional` für
  Lösungen: das darf jeder Schüler selbst einschalten. Die alten Marker `#exam`,
  `#practice`, `#answer` gibt es seit 2026-11-22 nicht mehr; safeLearn versteckt
  einen Block damit vor allen. Bei Multiple Choice je Aussage ein
  Satz Begründung, bei freien Fragen Musterlösung und Abzüge.

## Aufbau der Datei

```
@@@ teacher                      <- erste Zeile, gilt für die ganze Datei, kein Schluss-@@@

#### Kurztest <N> aus <Fach> - %%var CLASS%% - %%var DATE%% (Gruppe A)

## Name:
---
- Rahmen (siehe oben, mit "Gruppe A - Stoff: [[...]]")
---
#### Hinweise & Spielregeln
---
#### (4 Punkte) Aufgabe 1 - ...
...
@@@ #variant-private
**Lösung:** ...
@@@
---
... Aufgabe 2 bis 5 ...
#### Abschließend
```

Ort und Dateiname bestimmen die Konventionen der Instanz (`get_conventions`). Standard ohne
Konventionen: Der Dateiname nennt Klasse und Datum des ersten Einsatzes:
`Kurztest <N> aus <Fach> - <KLASSE> - <yyyy-mm-dd> (Gruppe A) (STST)`, z. B.
`Kurztest 1 aus POSE3-OO - 3BHIF - 2026-10-19 (Gruppe A) (STST).md`. Das PDF heißt wie
die Datei, mit `.pdf`.

Im `####`-Titel stehen Klasse und Datum als **Handout-Variablen**
`%%var CLASS%%` und `%%var DATE%%`. safeLearn füllt sie beim Offline-Test selbst
(Klasse des Kurses, Datum der Sitzung als `19.10.2026`, bei einer Nachholung deren
Tag), das PDF-Skript füllt sie aus `--var`, dem Frontmatter (`klasse`, `datum`), dem Titel
oder dem Dateinamen. Beim Standardnamen ist der gefüllte Titel also derselbe String wie
der Dateiname, nur mit `dd.mm.yyyy`. So bleibt die Datei für
eine andere Klasse oder ein anderes Jahr verwendbar. Weitere Variablen
(`%%var ROOM%%` ...) nur, wenn die Lehrkraft sie will; eine Variable ohne Wert
blockiert in safeLearn Start und Druck.

## Blöcke

Wie safeLearn sie liest (`docs-permissions.md` im safeLearn-Repo):

- `@@@`-Zeilen sind ganze Zeilen; in Codeblöcken sind sie Text.
- Blöcke dürfen verschachtelt werden, ein innerer Block sieht nur, wer auch den
  äußeren sieht. Ein vergessenes inneres `@@@` macht den Rest der Datei
  unsichtbar - deshalb lieber nicht verschachteln.
- Mehrere Marker mit Komma: `@@@ #variant-private, #optional`. Ohne Komma ist es
  ein unbekannter Marker und der Block ist für alle weg.

## In safeLearn einsetzen (Offline-Test "Kurztest")

Im Kurs **New offline test**, Kategorie **short test**, 20 Minuten. Handout **A** =
die Datei `(Gruppe A)`, Handout **B** = `(Gruppe B)`. In der Anwesenheitsliste
jeden zweiten Schüler auf B stellen. **Solution** zeigt die
`#variant-private`-Blöcke für die Besprechung, **Print** / **Print solution** drucken
direkt aus safeLearn. Für das Schülerblatt mit Name-Zeile und Schreibkästen bleibt
das PDF dieses Skills die bessere Vorlage. War eine Gruppe schwerer, gleicht der
Schieberegler **A:B** in der Notenspalte das aus - trotzdem beide Gruppen gleich
schwer bauen.

## Das PDF (Schülerblatt)

Wird vom Skript `<this skill's folder>/scripts/build_shorttest_pdf.py`
gebaut, nicht von Hand. Das Aussehen ist festgelegt:

- Titelzeile `Kurztest <N> aus <Fach> - <KLASSE> - dd.mm.yyyy (Gruppe A)`
- gerahmte Zeile `Name: ........` links und `Punkte: ...... / 20` rechts
- es zeigt, was ein Schüler im safeLearn-Handout sieht: nur `#variant-public`,
  keine `#variant-private`-, `#optional`- oder Rollen-Blöcke, keine `@@@`-Zeilen,
  keine Obsidian-Kommentare; Variablen gefüllt, Wikilinks sind Klartext
- bei jeder Aufgabe stehen die Punkte am Zeilenende: `Aufgabe 1 - ...   (4 Punkte)`
- unter jeder freien Frage ein umrahmter Schreibkasten, 5 cm hoch
- Schrift Noto Sans 10 pt, Code kleiner; passt alles nicht auf 2 A4-Seiten, wird die
  Schrift in 0,5-pt-Schritten verkleinert (bis 8 pt)
- immer **2 A4-Seiten** je Gruppe

Soll sich das Aussehen ändern, dann im Skript, nicht in einzelnen PDFs.

## Prüfungsmaterial

Kurztests sind Prüfungsmaterial: die deutsche Fassung bleibt, eine englische kommt
nur zusätzlich dazu (siehe CLAUDE.md).
