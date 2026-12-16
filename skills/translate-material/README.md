# translate-material - Definitionen

Dieser Skill kommt ohne eigene Spec aus - die Übersetzungsregeln stehen vollständig
in `<this skill's folder>/SKILL.md`. Kurzfassung:

- Prosa, Code-Kommentare und deutsche Bezeichner werden übersetzt.
- Wikilinks, Bild-Embeds, SafeLearn-/Reveal.js-Direktiven, URLs und die exakte
  Formatierung des Originals bleiben unangetastet.
- Diagramm-Labels (PlantUML, Mermaid) werden übersetzt, die Syntax nicht.
- Nie `—`, immer `-`.

**Prüfungsmaterial** (Matura-Fragen, Tests, Quickies) wird nie ersetzt, sondern nur
zweisprachig ergänzt - in Österreich muss die deutsche Fassung erhalten bleiben.

Ort und Name bestimmen die Konventionen der Instanz (`get_conventions`). Standard ohne
Konventionen: Gearbeitet wird in `<working folder>/translate-material/`: `input-document.md` rein,
`output-document.md` raus. Jede andere Datei bekommt ihre Übersetzung daneben, mit gleicher
Position und Art: `(06) Sammlungen (PRES).md` -> `(06) Collections (PRES).md`.
