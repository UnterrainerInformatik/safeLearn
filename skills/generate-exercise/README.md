# generate-exercise - Definitionen

- `exercise.md` - was eine Übung ist und was sie ausliefern muss: Starter-Code,
  Deck, Referenz-Endstand. Lädt `../generate-presentation/presentation.md` mit -
  ein Exercise-Deck ist ein SafeLearn-Deck.

Übungen entstehen dort, wo die Konventionen der Instanz es sagen (`get_conventions`), ohne
Konventionen in `<working folder>/generate-exercise/` (Standard) - nie hier. Der Name ist dann
`(<Position>) <Titel> (EXE).md`, z. B. `(04) Quarkus REST (EXE).md`
(`../generate-presentation/names-and-links.md`).

Der Check liegt bei der Skill:
`python3 <this skill's folder>/scripts/check_exercise.py "<Deck.md>"`
