# generate-handout - Definitionen

Dieser Skill generiert aus einer Präsentation und der dazugehörigen Übung ein PDF-Handout,
das die Inhalte beider in PDF ausgibt und die einzelnen Abschnitte in eigene Kapitel gliedert.

Als Vorlage dient unit02_essentials.pdf in diesem Verzeichnis. Das Layout ist in
`handout-header.tex` und `handout-defaults.yaml` (pandoc + lualatex) nachgebaut; das Logo
liegt als `htl-leonding-logo.png` daneben. Soll sich das Aussehen ändern, dann dort.

## Input

Wo Präsentation und Übung liegen und wie sie heißen, sagen die Konventionen der Instanz
(`get_conventions`): Sind Einheiten nummeriert, ist der Input die Einheit - alle ihre
Präsentationen und Übungen. Ohne Konventionen gilt der Standard:

- **Theorieteil**: die Präsentation `<working folder>/generate-presentation/(<Position>) <Thema> (PRES).md`
- **Praxisteil**: die Übung `<working folder>/generate-exercise/(<Position>) <Thema> (EXE).md` samt ihrem `final-code/`
- Das Thema der Präsentation und das Thema der Übung müssen übereinstimmen. Passen sie nicht
  zusammen, wird kein Handout erzeugt, sondern eine Fehlermeldung ausgegeben.
- Nur Präsentationen und die dazugehörigen Übungen können in Handouts umgewandelt werden.
  Alles andere soll eine Fehlermeldung erzeugen.

## Inhalt und Form

- Die Formatvorlage soll erhalten bleiben, Überschriften etc. sollen die Formatierungen des PDF haben.
- Alle kurzgefassten Sätze sollen ausformuliert werden.
- Nach jedem Abschnitt sind Literaturlinks (References) anzugeben
- Alle Grafiken und UML- Diagramme aus der Präsentation sollen wiederverwendet und detailliert erklärt werden.
- Die Gliederung soll identisch der in der Präsentation sein.
- Der Praxisteil folgt nach dem Theorieteil, ein Kapitel pro Schritt der Übung, in
  derselben Reihenfolge wie in der Übung.
- Die Sprache des Handouts ist die Sprache der Präsentation.

## Ablage

Ort und Name des Handouts kommen aus den Konventionen der Instanz. Standard ohne
Konventionen: Gearbeitet wird in `<working folder>/generate-handout/`: Inputs sind `<working folder>/generate-presentation/`
und `<working folder>/generate-exercise/`, jeweils mit demselben Thema. Als Resultat entsteht
`<working folder>/generate-handout/(<Position>) <Thema> (HAND).pdf`. Daneben bleibt
`(<Position>) <Thema> (HAND).md` als bearbeitbare Quelle liegen, aus der das PDF neu gebaut wird.
