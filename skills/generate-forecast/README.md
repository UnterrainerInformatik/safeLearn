# generate-forecast - Definitionen

Leitet die Prognose eines Lehrplans ab. Die Regeln stehen vollständig in `SKILL.md`. Kurzfassung:

- **Grundlage**: Lehrplan (`get_curriculum`), Stundenlänge und Wochenstunden des Kurses (`get_course`), Tempo
  früherer Jahre aus deren Plänen (`get_lesson_plan`, gehaltene Stunden), sonst Schätzung über Foliensätze.
- **Aufbau**: pro Semester Stunden in Reihenfolge, eine Seite über mehrere Stunden mit Notiz, zwei Tests mit
  Wiederholung davor, etwa jede zehnte Stunde Puffer.
- **Schreiben**: erst Tabelle zeigen, dann `set_forecast` - ersetzt beide Semester.

Die Konventionen der Instanz (`get_conventions`) gehen vor.
