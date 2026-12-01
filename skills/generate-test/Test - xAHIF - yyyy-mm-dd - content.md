@@@ teacher
#### Test - %%var CLASS%% - %%var DATE%% - Quarkus REST
Es gelten die [[Ablauf]] für Tests.
## Name:
---
- Wir benutzen IntelliJ, Quarkus, JPA OHNE Panache und eine Datenbank Ihrer Wahl.
- Wir schalten Franklyn ein (https://franklyn3a.htl-leonding.ac.at/), PIN: **%%var FRANKLYN_PIN%%**
- Abgabe auf Github Classroom: %%var SUBMISSION_LINK%%
#### (20 Punkte) Bauen Sie ein ERD
Sie werden von einem Gym (Kraftkammer) angeworben, um ein Programm zu schreiben, mit denen der eine Trainer seine unterschiedlichen Trainingspläne erstellen und verwalten kann. Es soll eine Trainingsplan-Verwaltung sein, und NICHT per API oder App an Benutzer ausgegeben werden.
**Entities:**
- Übung (Exercise)
	- Ein Name und eine Beschreibung der Übung
- Trainingspläne (TrainingPlan)
	- Besteht aus einem Namen und einem Zeitraum in dem dieser Plan gilt, zusammen mit der vorgeschriebenen Anzahl von Trainings-Sitzungen innerhalb dieser Zeit.
- Trainings-Übung (TrainingExercise)
	- Eine Übung, die dann im Trainingsplan vorkommt
	- Sie hat eine Anzahl der Sets enthält, die Wiederholungen pro Set und eine detailliertere Beschreibung. (Beispiel: Liegestütze werden in der Trainings-Übung drei Sets gemacht, mit je 15 Liegestützen. Das geht auf Kraft-Ausdauer).
Eine TrainingExercise hat genau eine Exercise und kann in mehreren TrainingPlan-Objekten vorkommen.

Geben Sie Datentypen für die Felder und Keys an. Geben Sie auch die Foreign-Keys an.
Sie können das ERD sowohl in PlantUML und als `erd.puml` in das Root ihres Repositories speichern, oder auch auf der Rückseite der Angabe händisch machen.
@@@ #variant-private
```plantuml
@startuml

object trainingPlan {
	Long id
	---
	String name;
	DateTime dateFrom;
	DateTime dateTo;
	Integer trainingsPerWeek;    
}

object trainingExercise {
	Long id
	---
	Integer numberOfSets;
	Integer setSize;
	String description;
    ---
    Long exerciseId;
}

object exercise {
	Long id
	---
	String name;
	String description;
}

exercise |o..o{ trainingExercise
trainingPlan }o..o{ trainingExercise

@enduml
```
@@@
#### (30 Punkte) Bauen Sie mit JPA dieses ERD
Starten Sie auf https://code.quarkus.io/ und stellen Sie sich eine Applikation zusammen, die Sie dann lokal weiterentwickeln sollten.
Bitte verwenden Sie folgende Daten:
![[Pasted image 20251122160605.png|200]]
- Fügen Sie vor dem Testen mittels der Datei `import.sql` mindestens je einen Datensatz pro Tabelle ein.

Testen Sie am Ende mit `mvn quarkus:dev` und unter http://localhost:8080/q/dev-ui/quarkus-agroal/database-view ob alles passt.
##### (30 Punkte) Bauen Sie eine REST-Schnittstelle
Folgende REST-Methoden sollen pro Endpunkt vorhanden sein:
- GET, PUT, POST, DELETE
#### (20 Punkte) Tests mit RESTassured
Bauen Sie für jeden der Endpunkte mindestens einen Test mit RESTassured, bei denen Sie die Erreichbarkeit der Endpunkte zusammen mit der Korrektheit der zurückgegebenen JSON-Objekte testen sollen.
Diese Tests greifen auf die zuvor mit `import.sql` eingetragenen Objekte zu.
#### Abschließend
- Vergessen Sie NICHT ihren Letztstand zu pushen!
- Wenn Sie fertig sind, sagen Sie bitte mit Handzeichen Bescheid. Ich komme dann und hole die Angabe von Ihnen zurück.