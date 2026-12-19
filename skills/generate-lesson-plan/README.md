# generate-lesson-plan - Definitionen

Leitet die Stoffplanung eines Lehrplans ab. Die Regeln stehen vollständig in `SKILL.md`. Kurzfassung:

- **Grundlage**: Lehrplan (`get_curriculum`), seine Stoffplanungen (`list_lesson_plans`), Stundenlänge und Wochenstunden des Kurses (`get_course`), Tempo
  früherer Jahre aus deren Lehrstoff (`get_lesson_log`, gehaltene Stunden), sonst Schätzung über Foliensätze.
- **Aufbau**: pro Semester Stunden in Reihenfolge, eine Seite über mehrere Stunden mit Notiz, zwei Tests mit
  Wiederholung davor, etwa jede zehnte Stunde Puffer.
- **Neu oder überschreiben**: ein Lehrplan hat beliebig viele benannte Stoffplanungen; vorher fragen, ob eine neue
  (Name?) entsteht oder welche überschrieben wird.
- **Schreiben**: erst Tabelle zeigen, dann `set_lesson_plan` mit `curriculumId` + `name` (neu) oder `lessonPlanId`
  (überschreiben) - ersetzt beide Semester. Danach anbieten, die neue für den Kurs zu wählen (`update_course` mit
  `lessonPlanId`).

Die Konventionen der Instanz (`get_conventions`) gehen vor.
