# generate-lesson-plan - Definitionen

Leitet die Stoffplanung eines Lehrplans ab. Die Regeln stehen vollständig in `SKILL.md`. Kurzfassung:

- **Grundlage**: Lehrplan (`get_curriculum`), Stundenlänge und Wochenstunden des Kurses (`get_course`), Tempo
  früherer Jahre aus deren Lehrstoff (`get_lesson_log`, gehaltene Stunden), sonst Schätzung über Foliensätze.
- **Aufbau**: pro Semester Stunden in Reihenfolge, eine Seite über mehrere Stunden mit Notiz, zwei Tests mit
  Wiederholung davor, etwa jede zehnte Stunde Puffer.
- **Schreiben**: erst Tabelle zeigen, dann `set_lesson_plan` mit `curriculumId` - ersetzt beide Semester.

Die Konventionen der Instanz (`get_conventions`) gehen vor.
