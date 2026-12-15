# Online-Testfragen erzeugen

Erzeugt Multiple-Choice-Fragen für den safeLearn-Fragenpool, aus dem die kurzen
Online-Tests (etwa 4 Fragen in 10 Minuten) gezogen werden. Jede Frage steht auf
Deutsch und Englisch in derselben Datei, die Lehrkraft importiert sie in
safeLearn.

## Ablauf

1. **Stoff nennen** - Nummeriert die Instanz ihre Einheiten (`get_conventions`), genügt die
   Einheit: "Fragen zu JPA (04)". Claude liest alle Unterlagen der Einheit, schreibt bis zu 4
   Fragen (nur die, die noch fehlen) und legt sie in die Kategorie der Einheit. Mehrere
   Einheiten oder ein ganzes Thema gehen in einem Durchgang. Sonst Stoff ablegen: Markdown, Deck, PDF oder Code in
   `<working folder>/generate-online-test-questions/` (Standard) legen, oder den Stoff direkt in
   den Prompt kopieren.
2. **safeLearn-Server verbinden** - Claude holt die Formatbeschreibung samt den
   aktuellen Kategorien selbst vom Server (`get_question_format`) und ordnet die
   Fragen in die bestehenden Kategorien ein, statt neue anzulegen.
3. **Claude sagen**: "Mach mir Testfragen zu X" - oder
   `/generate-online-test-questions`. Schwerpunkte, Anzahl und Fragetypen
   kann man gleich mitgeben.
4. Claude schreibt `Fragen - <yyyy-mm-dd> - <Thema>.md` (Standardname) in den Ordner und prüft
   es mit dem Checker. Diese Datei wird importiert.

## Dateien hier

- Die **Quelle der Wahrheit** für das Importformat, die Fragetypen, die Regeln
  für gute Fragen und was der Import zurückweist liegt am safeLearn-Server
  (`get_question_format`); dieser Skill kommt mit derselben Server-Version, eine
  eigene Kopie gibt es nicht mehr.
- `scripts/check_questions.py` - der lokale Checker.

## Die wichtigsten Regeln

- Bevorzugt `multichoiceset` (mehrere richtige Antworten, 4 bis 6 Antworten).
- **Hausregel: nie `multichoice`.** Die Server-Definition erlaubt den Typ für
  Fragen mit von Natur aus genau einer Antwort; hier wird auch eine solche
  Frage `multichoiceset` mit `(1 richtige Antwort)` / `(1 correct answer)`.
  Die Regel steht hier und nicht in der Formatbeschreibung, weil diese vom
  Server kommt.
- Jede `multichoiceset`-Frage endet mit der Anzahl der richtigen Antworten:
  `(2 richtige Antworten)` / `(2 correct answers)`, bei einer
  `(1 richtige Antwort)` / `(1 correct answer)`.
- Deutsch ist das Original, Englisch kommt dazu - gleiche Antworten, gleiche
  Reihenfolge, gleiche `[x]`.
