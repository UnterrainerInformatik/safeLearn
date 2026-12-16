# generate-test - Definitionen

Gilt für **beide** Test-Skills, `generate-test` und `grade-tests`:

- `ANWEISUNGEN.md` - Ausgaberegeln, Einstiegspunkt der Wikilink-Kette
- `AUSGANGSLAGE.md` - die Prüfungssituation vollständig: 3h, 100 Punkte, Deutsch,
  eigener Laptop, Internet ja, KI nein, Franklyn-Aufzeichnung
- `Tools.md` - die auf den Schüler-Laptops vorinstallierten Tools
- `Stoffübersicht.md` - was der 4. und 5. Jahrgang überhaupt abdeckt
- `test-template.md` - **die** Vorlage: ein vollständiges, echtes Angabe-Beispiel
  (Android/Compose, sieben Aufgaben, ASCII-Layoutskizzen)
- `Test - xAHIF - yyyy-mm-dd - content.md` - ein älteres Quarkus-Beispiel derselben
  Struktur
- `Ablauf.md` - alter Draft, **teilweise veraltet** (sagt noch "KI erlaubt", stimmt
  nicht mehr). Neuere Anweisungen überschreiben ihn.

Angaben entstehen dort, wo die Konventionen der Instanz es sagen (`get_conventions`), ohne
Konventionen in `<working folder>/generate-test/` (Standard) als
`Test - <KLASSE> - <yyyy-mm-dd> - <Inhalt> (MTST).md` - nie hier. Die Besonderheiten
für einen konkreten Test stehen standardmäßig in `<working folder>/generate-test/Baue-einen-Test-start.md`.

Der Check liegt bei der Skill:
`python3 <this skill's folder>/scripts/check_test.py "<Angabe.md>"`
