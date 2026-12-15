# Mapping: old path → new path

Draft for Gerald's review (task 1.4). 207 rows, one per file. Nothing moves before this table is approved.
The migration script reads the tables below and nothing else: edit a row and the move follows it.

## How the numbers were chosen

- `NN` follows the order of the lesson plans and the two forecasts, then `archive/25-26 - 4AHIF` and `4CHIF`.
- Files "in no plan" were put on the unit they belong to by content. Where the year is a guess, the remark says so.
- A topic taught in two years keeps counting: `Diagrams (01)` lies in `WMC 4`, the homework in `WMC 5` starts at `(02)`.
- Old and new decks on the same subject share a number, so they stand side by side.

## Decisions

"Drop" means: the file goes to `archive/topics/` and its links go to the target named in the row.

| ID | Files | Recommendation | Reason |
| --- | --- | --- | --- |
| A | `MQTT - Message Queuing Telemetry Transport`, twice | drop the `2026_27` copy | identical except for one line, corrected only in the other file |
| B | `JPA - … (1)-(4)`, `Quarkus - Panache` vs the four `2026_27` JPA decks | keep both | the 4BHIF and 4IHIF plans teach the old ones this year, the homework of 4AHIF builds on the new ones |
| C | `Docker`, `Docker Compose`, `k8s - Kubernetes` vs `2026_27` | keep both | the old ones are in this year's plans and the forecast |
| D | `Android - ViewModel (old)`, `Jetpack Compose - LiveData (old)` | drop both | marked old, in no plan; `EX - Android - States` still links ViewModel |
| E | `Java Maven and Gradle`, `Maven and Gradle`, `Maven` | drop `Maven and Gradle` | the POSE 3 deck covers the same at five times the size; plans would then link to that deck |
| F | `JUnit & REST-assured` vs `Quarkus - Testing with JUnit and REST Assured` | keep both | the old one is in this year's plans |
| G | `Keycloak` vs `Keycloak - Fundamentals` | keep both | the old one is in this year's plans |
| H | `Application Security And SSL` vs `Application Security - Web and Transport` | keep both | the old one is in this year's plans |
| I | `Scrum & Kanban in Everyday Learning` | keep | the learning route of the same name opens with it |
| J | `LLMs`, `LLMs - Diskussion` | keep | two different files: deck and class discussion |
| K | `Java Advanced Threads` vs `Java Advanced Concurrency` | drop `Java Advanced Threads` | same chapters, without the JavaFX worker chapter, and its title line is broken |

## topics/POSE 3

| old path | new path | year | topic | NN | kind | remark |
| --- | --- | --- | --- | --- | --- | --- |
| presentations/Java Basics/Java Foundations.md | topics/POSE 3/Java (01) Foundations (PRES).md | POSE 3 | Java | 01 | PRES |  |
| technologies/Java/Java Virtual Machine.md | topics/POSE 3/Java (01) Java Virtual Machine (TECH).md | POSE 3 | Java | 01 | TECH | listed in the WMC 4 plan, but belongs to the Foundations unit of POSE 3 |
| exercises/POSE3OO/Ex - Java Foundations.md | topics/POSE 3/Java (01) Foundations (EXE).md | POSE 3 | Java | 01 | EXE |  |
| presentations/Java Basics/Java Essentials 1.md | topics/POSE 3/Java (02) Essentials 1 (PRES).md | POSE 3 | Java | 02 | PRES |  |
| exercises/POSE3OO/Ex - Java Essentials 1.md | topics/POSE 3/Java (02) Essentials 1 (EXE).md | POSE 3 | Java | 02 | EXE |  |
| presentations/Java Basics/Java Essentials 2.md | topics/POSE 3/Java (03) Essentials 2 (PRES).md | POSE 3 | Java | 03 | PRES |  |
| technologies/Immutability.md | topics/POSE 3/Java (03) Immutability (TECH).md | POSE 3 | Java | 03 | TECH | in no plan |
| technologies/Object References.md | topics/POSE 3/Java (03) Object References (TECH).md | POSE 3 | Java | 03 | TECH | in no plan; linked from CDI |
| exercises/POSE3OO/Ex - Java Essentials 2.md | topics/POSE 3/Java (03) Essentials 2 (EXE).md | POSE 3 | Java | 03 | EXE |  |
| presentations/Java Basics/Java Handling Errors.md | topics/POSE 3/Java (04) Handling Errors (PRES).md | POSE 3 | Java | 04 | PRES |  |
| exercises/POSE3OO/Ex - Java Handling Errors.md | topics/POSE 3/Java (04) Handling Errors (EXE).md | POSE 3 | Java | 04 | EXE |  |
| presentations/Java Basics/Java Generics.md | topics/POSE 3/Java (05) Generics (PRES).md | POSE 3 | Java | 05 | PRES |  |
| exercises/POSE3OO/Ex - Java Generics.md | topics/POSE 3/Java (05) Generics (EXE).md | POSE 3 | Java | 05 | EXE |  |
| presentations/Java Basics/Java Collections.md | topics/POSE 3/Java (06) Collections (PRES).md | POSE 3 | Java | 06 | PRES |  |
| exercises/POSE3OO/Ex - Java Collections.md | topics/POSE 3/Java (06) Collections (EXE).md | POSE 3 | Java | 06 | EXE |  |
| handouts/tests/POSE3-OO/3. Klasse/Test - Java Grundlagen bis Collections (Variante A).md | topics/POSE 3/Java (06) Grundlagen bis Collections - Variante A (MTST).md | POSE 3 | Java | 06 | MTST | last unit covered: Collections |
| handouts/tests/POSE3-OO/3. Klasse/Test - Java Grundlagen bis Collections (Variante B).md | topics/POSE 3/Java (06) Grundlagen bis Collections - Variante B (MTST).md | POSE 3 | Java | 06 | MTST | last unit covered: Collections |
| presentations/Java Basics/Java Lambdas and Functional Interfaces.md | topics/POSE 3/Java (07) Lambdas and Functional Interfaces (PRES).md | POSE 3 | Java | 07 | PRES |  |
| technologies/Pure Function.md | topics/POSE 3/Java (07) Pure Functions (TECH).md | POSE 3 | Java | 07 | TECH | in no plan |
| exercises/POSE3OO/Ex - Java Lambdas and Functional Interfaces.md | topics/POSE 3/Java (07) Lambdas and Functional Interfaces (EXE).md | POSE 3 | Java | 07 | EXE |  |
| presentations/Java Basics/Java Stream API.md | topics/POSE 3/Java (08) Stream API (PRES).md | POSE 3 | Java | 08 | PRES |  |
| exercises/POSE3OO/Ex - Java Stream API.md | topics/POSE 3/Java (08) Stream API (EXE).md | POSE 3 | Java | 08 | EXE |  |
| presentations/Java Basics/Java Date and Time.md | topics/POSE 3/Java (09) Date and Time (PRES).md | POSE 3 | Java | 09 | PRES |  |
| exercises/POSE3OO/Ex - Java Date and Time.md | topics/POSE 3/Java (09) Date and Time (EXE).md | POSE 3 | Java | 09 | EXE |  |
| presentations/Java Basics/Java Regular Expressions.md | topics/POSE 3/Java (10) Regular Expressions (PRES).md | POSE 3 | Java | 10 | PRES |  |
| presentations/Java Basics/Java Reflection and Annotations.md | topics/POSE 3/Java (11) Reflection and Annotations (PRES).md | POSE 3 | Java | 11 | PRES |  |
| exercises/POSE3OO/Ex - Java Reflection and Annotations.md | topics/POSE 3/Java (11) Reflection and Annotations (EXE).md | POSE 3 | Java | 11 | EXE |  |
| presentations/Java Basics/Java Concurrency.md | topics/POSE 3/Java (12) Concurrency (PRES).md | POSE 3 | Java | 12 | PRES |  |
| exercises/POSE3OO/Ex - Java Concurrency.md | topics/POSE 3/Java (12) Concurrency (EXE).md | POSE 3 | Java | 12 | EXE |  |
| presentations/Java Basics/Java IO and Serialization.md | topics/POSE 3/Java (13) IO and Serialization (PRES).md | POSE 3 | Java | 13 | PRES |  |
| exercises/POSE3OO/Ex - Java IO and Serialization.md | topics/POSE 3/Java (13) IO and Serialization (EXE).md | POSE 3 | Java | 13 | EXE |  |
| presentations/Java Basics/Java NIO.md | topics/POSE 3/Java (14) NIO (PRES).md | POSE 3 | Java | 14 | PRES |  |
| exercises/POSE3OO/Ex - Java NIO.md | topics/POSE 3/Java (14) NIO (EXE).md | POSE 3 | Java | 14 | EXE |  |
| presentations/Java Basics/Java Design Patterns.md | topics/POSE 3/Java (15) Design Patterns (PRES).md | POSE 3 | Java | 15 | PRES |  |
| exercises/POSE3OO/Ex - Java Design Patterns.md | topics/POSE 3/Java (15) Design Patterns (EXE).md | POSE 3 | Java | 15 | EXE |  |
| presentations/Java Basics/Java Maven and Gradle.md | topics/POSE 3/Java (16) Maven and Gradle (PRES).md | POSE 3 | Java | 16 | PRES | decide E: recommend keep |
| technologies/Java/Code Life-Cycle.md | topics/POSE 3/Java (16) Code Life-Cycle (TECH).md | POSE 3 | Java | 16 | TECH | in no plan; linked from Maven and Gradle |
| technologies/Java/Maven.md | topics/POSE 3/Java (16) Maven (TECH).md | POSE 3 | Java | 16 | TECH | decide E: recommend keep |
| handouts/quickies/WMC/4. Klasse/Quickie - Maven.md | topics/POSE 3/Java (16) Maven (STST).md | POSE 3 | Java | 16 | STST | follows its topic; used in WMC 4 so far |
| presentations/Java Basics/Java Unit Testing with JUnit.md | topics/POSE 3/Java (17) Unit Testing with JUnit (PRES).md | POSE 3 | Java | 17 | PRES |  |
| presentations/Java Basics/JavaFX.md | topics/POSE 3/Java (18) JavaFX (PRES).md | POSE 3 | Java | 18 | PRES |  |
| exercises/POSE3OO/Ex - JavaFX.md | topics/POSE 3/Java (18) JavaFX (EXE).md | POSE 3 | Java | 18 | EXE |  |
| presentations/Java Basics/Java JDBC.md | topics/POSE 3/Java (19) JDBC (PRES).md | POSE 3 | Java | 19 | PRES |  |
| presentations/Java Basics/Java Networking.md | topics/POSE 3/Java (20) Networking (PRES).md | POSE 3 | Java | 20 | PRES | not in the plan yet, put after JDBC |
| presentations/Java Basics/Java Advanced Concurrency.md | topics/POSE 3/Java (21) Advanced Concurrency (PRES).md | POSE 3 | Java | 21 | PRES | decide K: recommend keep. Not in the plan yet, put last |
| presentations/Java Basics/Logging.md | topics/POSE 3/Java (22) Logging (PRES).md | POSE 3 | Java | 22 | PRES | in no plan |
| presentations/Scrum & Kanban in Everyday Learning.md | topics/POSE 3/Scrum (01) Scrum and Kanban in Everyday Learning (PRES).md | POSE 3 | Scrum | 01 | PRES | decide I: recommend keep. In no plan; year is a guess |
| technologies/WMC Development Environment Setup.md | topics/POSE 3/Setup (01) WMC Development Environment (TECH).md | POSE 3 | Setup | 01 | TECH | first entry of the POSE 3 plan; also linked by WMC 4 |
| technologies/WSL2 And Windows-Terminal.md | topics/POSE 3/Setup (02) WSL2 and Windows Terminal (TECH).md | POSE 3 | Setup | 02 | TECH | in no plan; linked only from Docker |
| technologies/Password Safes.md | topics/POSE 3/Setup (03) Password Safes (TECH).md | POSE 3 | Setup | 03 | TECH | in no plan; year is a guess |
| technologies/Vaultwarden - Passwortsafe.md | topics/POSE 3/Setup (03) Vaultwarden (TECH).md | POSE 3 | Setup | 03 | TECH | in no plan; year is a guess |
| technologies/Git & GitHub & Docker/GitHub Classroom.md | topics/POSE 3/Setup (04) GitHub Classroom (TECH).md | POSE 3 | Setup | 04 | TECH | teacher only, in no plan; year is a guess |

## topics/WMC 4

| old path | new path | year | topic | NN | kind | remark |
| --- | --- | --- | --- | --- | --- | --- |
| presentations/Android & Kotlin & Jetpack Compose/Android - Basics.md | topics/WMC 4/Android (01) Basics (PRES).md | WMC 4 | Android | 01 | PRES |  |
| presentations/Android & Kotlin & Jetpack Compose/Kotlin - Basics.md | topics/WMC 4/Android (02) Kotlin Basics (PRES).md | WMC 4 | Android | 02 | PRES |  |
| presentations/Android & Kotlin & Jetpack Compose/Gradle.md | topics/WMC 4/Android (03) Gradle (PRES).md | WMC 4 | Android | 03 | PRES | order from archive/25-26 - 4CHIF - SS |
| presentations/Android & Kotlin & Jetpack Compose/Gradle in Android Studio.md | topics/WMC 4/Android (03) Gradle in Android Studio (PRES).md | WMC 4 | Android | 03 | PRES | order from archive/25-26 - 4CHIF - SS |
| exercises/WMC/EX - Android - REST Client.md | topics/WMC 4/Android (04) REST Client (EXE).md | WMC 4 | Android | 04 | EXE |  |
| exercises/WMC/Ex - Android - Room.md | topics/WMC 4/Android (05) Room (EXE).md | WMC 4 | Android | 05 | EXE |  |
| presentations/Android & Kotlin & Jetpack Compose/Android - Dependency Injection.md | topics/WMC 4/Android (06) Dependency Injection (PRES).md | WMC 4 | Android | 06 | PRES |  |
| presentations/Android & Kotlin & Jetpack Compose/Jetpack Compose - Basics.md | topics/WMC 4/Compose (01) Basics (PRES).md | WMC 4 | Compose | 01 | PRES |  |
| exercises/WMC/EX - Android - First Project.md | topics/WMC 4/Compose (01) First Project (EXE).md | WMC 4 | Compose | 01 | EXE |  |
| exercises/WMC/EX - Android - Layouts.md | topics/WMC 4/Compose (02) Layouts (EXE).md | WMC 4 | Compose | 02 | EXE |  |
| technologies/Android/UI-Event-Logic-Redraw.md | topics/WMC 4/Compose (03) UI-Event-Logic-Redraw (TECH).md | WMC 4 | Compose | 03 | TECH | in no plan |
| technologies/Android/remember-rememberSaveable.md | topics/WMC 4/Compose (03) remember and rememberSaveable (TECH).md | WMC 4 | Compose | 03 | TECH | in no plan |
| exercises/WMC/EX - Android - States.md | topics/WMC 4/Compose (03) States (EXE).md | WMC 4 | Compose | 03 | EXE |  |
| presentations/Android & Kotlin & Jetpack Compose/Android - State Hoisting.md | topics/WMC 4/Compose (04) State Hoisting (PRES).md | WMC 4 | Compose | 04 | PRES |  |
| exercises/WMC/EX - Android - State Hoisting.md | topics/WMC 4/Compose (04) State Hoisting (EXE).md | WMC 4 | Compose | 04 | EXE |  |
| presentations/Android & Kotlin & Jetpack Compose/Android - Jetpack Navigation 3.md | topics/WMC 4/Compose (05) Navigation 3 (PRES).md | WMC 4 | Compose | 05 | PRES |  |
| exercises/WMC/EX - Android - Navigation 3.md | topics/WMC 4/Compose (05) Navigation 3 (EXE).md | WMC 4 | Compose | 05 | EXE |  |
| handouts/tests/WMC/4. Klasse/Test - Android Compose Nav3.md | topics/WMC 4/Compose (05) Android Compose Nav3 (MTST).md | WMC 4 | Compose | 05 | MTST | last unit covered: Navigation 3 |
| exercises/WMC/EX - Android - MVVM.md | topics/WMC 4/Compose (06) MVVM (EXE).md | WMC 4 | Compose | 06 | EXE |  |
| presentations/Android & Kotlin & Jetpack Compose/Jetpack Compose - Flow & StateFlow & SharedFlow.md | topics/WMC 4/Compose (07) Flow, StateFlow and SharedFlow (PRES).md | WMC 4 | Compose | 07 | PRES |  |
| technologies/Diagrams.md | topics/WMC 4/Diagrams (01) Diagrams (TECH).md | WMC 4 | Diagrams | 01 | TECH | also taught in WMC 5 |
| presentations/Containers & k8s/Docker.md | topics/WMC 4/Docker (01) Basics (PRES).md | WMC 4 | Docker | 01 | PRES | decide C: recommend keep |
| presentations/Containers & k8s/2026_27/Docker - Containers and Images.md | topics/WMC 4/Docker (01) Containers and Images (PRES).md | WMC 4 | Docker | 01 | PRES | decide C: recommend keep |
| presentations/Containers & k8s/2026_27/Docker Compose - Multi-Container Applications.md | topics/WMC 4/Docker (02) Compose - Multi-Container Applications (PRES).md | WMC 4 | Docker | 02 | PRES | decide C: recommend keep |
| technologies/Git & GitHub & Docker/Docker Compose.md | topics/WMC 4/Docker (02) Docker Compose (TECH).md | WMC 4 | Docker | 02 | TECH | decide C: recommend keep |
| presentations/Quarkus/Quarkus - Database Containers.md | topics/WMC 4/Docker (03) Database Containers for Quarkus (PRES).md | WMC 4 | Docker | 03 | PRES |  |
| presentations/Containers & k8s/2026_27/Podman - Containers, Compose and Podman Desktop.md | topics/WMC 4/Docker (04) Podman - Containers, Compose and Podman Desktop (PRES).md | WMC 4 | Docker | 04 | PRES | in no plan |
| presentations/Quarkus/JPA - Basics (1).md | topics/WMC 4/JPA (01) Basics (PRES).md | WMC 4 | JPA | 01 | PRES | decide B: recommend keep |
| presentations/Quarkus/2026_27/Quarkus - JPA - Connecting to a Database.md | topics/WMC 4/JPA (01) Connecting to a Database (PRES).md | WMC 4 | JPA | 01 | PRES | decide B: recommend keep |
| exercises/WMC/Ex - Quarkus - JPA - Connecting to a Database.md | topics/WMC 4/JPA (01) Connecting to a Database (EXE).md | WMC 4 | JPA | 01 | EXE |  |
| exercises/WMC/EX - First - JPA.md | topics/WMC 4/JPA (01) First JPA (EXE).md | WMC 4 | JPA | 01 | EXE |  |
| presentations/Quarkus/JPA - In Depth (2).md | topics/WMC 4/JPA (02) In Depth (PRES).md | WMC 4 | JPA | 02 | PRES | decide B: recommend keep |
| presentations/Quarkus/2026_27/Quarkus - JPA - Object-Relational Mapping.md | topics/WMC 4/JPA (02) Object-Relational Mapping (PRES).md | WMC 4 | JPA | 02 | PRES | decide B: recommend keep |
| exercises/WMC/EX - Quarkus-REST-JPA garden.md | topics/WMC 4/JPA (02) Garden with REST and JPA (EXE).md | WMC 4 | JPA | 02 | EXE |  |
| exercises/WMC/Ex - Quarkus - JPA - Object-Relational Mapping.md | topics/WMC 4/JPA (02) Object-Relational Mapping (EXE).md | WMC 4 | JPA | 02 | EXE |  |
| handouts/projects/4WMC - Kursverwaltung.md | topics/WMC 4/JPA (02) Kursverwaltung (PROJ).md | WMC 4 | JPA | 02 | PROJ | after In Depth in archive/25-26 - 4CHIF - WS |
| presentations/Quarkus/2026_27/Quarkus - JPA - EntityManager and Transactions.md | topics/WMC 4/JPA (03) EntityManager and Transactions (PRES).md | WMC 4 | JPA | 03 | PRES | decide B: recommend keep |
| presentations/Quarkus/JPA - Transactions (3).md | topics/WMC 4/JPA (03) Transactions (PRES).md | WMC 4 | JPA | 03 | PRES | decide B: recommend keep |
| exercises/WMC/Ex - Quarkus - JPA - EntityManager and Transactions.md | topics/WMC 4/JPA (03) EntityManager and Transactions (EXE).md | WMC 4 | JPA | 03 | EXE |  |
| presentations/Quarkus/JPA - Queries (4).md | topics/WMC 4/JPA (04) Queries (PRES).md | WMC 4 | JPA | 04 | PRES | decide B: recommend keep |
| handouts/homework/WMC/4. Klasse/HW - REST with DB.md | topics/WMC 4/JPA (04) REST with DB (HW).md | WMC 4 | JPA | 04 | HW | forecast: after Queries |
| handouts/tests/WMC/4. Klasse/Test - Quarkus REST Basics.md | topics/WMC 4/JPA (04) Quarkus REST Basics (MTST).md | WMC 4 | JPA | 04 | MTST | JPA without Panache; last unit covered |
| handouts/projects/4WMC - AlpinNetz.md | topics/WMC 4/JPA (04) AlpinNetz (PROJ).md | WMC 4 | JPA | 04 | PROJ | in the 4IHIF plan after plain JPA |
| handouts/projects/4WMC - Persisting Data with Plain JPA (Hibernate ORM).md | topics/WMC 4/JPA (04) Persisting Data with Plain JPA (PROJ).md | WMC 4 | JPA | 04 | PROJ | uses EntityManager and JPQL |
| presentations/Quarkus/2026_27/Quarkus - JPA - Panache.md | topics/WMC 4/JPA (05) Panache (PRES).md | WMC 4 | JPA | 05 | PRES | decide B: recommend keep |
| presentations/Quarkus/Quarkus - Panache.md | topics/WMC 4/JPA (05) Quarkus and Panache (PRES).md | WMC 4 | JPA | 05 | PRES | decide B: recommend keep |
| technologies/Java/Active Record Pattern VS Repository Pattern.md | topics/WMC 4/JPA (05) Active Record vs Repository Pattern (TECH).md | WMC 4 | JPA | 05 | TECH |  |
| exercises/WMC/EX - Quarkus-REST-Panache garden.md | topics/WMC 4/JPA (05) Garden with REST and Panache (EXE).md | WMC 4 | JPA | 05 | EXE |  |
| exercises/WMC/Ex - Quarkus - JPA - Panache.md | topics/WMC 4/JPA (05) Panache (EXE).md | WMC 4 | JPA | 05 | EXE |  |
| technologies/Java/Quarkus REST API Design with Panache.md | topics/WMC 4/JPA (06) REST API Design with Panache (TECH).md | WMC 4 | JPA | 06 | TECH |  |
| handouts/homework/WMC/4. Klasse/HW - Quarkus First Backend 2 (REST).md | topics/WMC 4/JPA (06) First Backend 2 - REST (HW).md | WMC 4 | JPA | 06 | HW | path stored in the exam DB |
| handouts/homework/WMC/4. Klasse/HW - Quarkus First Backend 3 (Queries).md | topics/WMC 4/JPA (06) First Backend 3 - Queries (HW).md | WMC 4 | JPA | 06 | HW |  |
| handouts/tests/WMC/4. Klasse/Test - Quarkus REST Advanced.md | topics/WMC 4/JPA (06) Quarkus REST Advanced (MTST).md | WMC 4 | JPA | 06 | MTST | JPA with Panache |
| presentations/Containers & k8s/2026_27/Kubernetes - Architecture and Vocabulary.md | topics/WMC 4/k8s (01) Architecture and Vocabulary (PRES).md | WMC 4 | k8s | 01 | PRES | decide C: recommend keep |
| presentations/Containers & k8s/k8s-CrosswordPuzzle (DE).md | topics/WMC 4/k8s (01) Crossword Puzzle DE (PRES).md | WMC 4 | k8s | 01 | PRES | worksheet |
| presentations/Containers & k8s/k8s-CrosswordPuzzle (EN).md | topics/WMC 4/k8s (01) Crossword Puzzle EN (PRES).md | WMC 4 | k8s | 01 | PRES | worksheet |
| presentations/Containers & k8s/k8s - Kubernetes.md | topics/WMC 4/k8s (01) Kubernetes (PRES).md | WMC 4 | k8s | 01 | PRES | decide C: recommend keep |
| presentations/Containers & k8s/k8s - Mini-Quiz.md | topics/WMC 4/k8s (01) Mini-Quiz (PRES).md | WMC 4 | k8s | 01 | PRES | worksheet |
| presentations/Containers & k8s/2026_27/Kubernetes - Developer Workflow.md | topics/WMC 4/k8s (02) Developer Workflow (PRES).md | WMC 4 | k8s | 02 | PRES | decide C: recommend keep |
| presentations/Containers & k8s/k8s - Installation Docker-Desktop-Cluster.md | topics/WMC 4/k8s (02) Installation Docker-Desktop-Cluster (PRES).md | WMC 4 | k8s | 02 | PRES |  |
| presentations/Containers & k8s/k8s - Installation LeoCloud.md | topics/WMC 4/k8s (02) Installation LeoCloud (PRES).md | WMC 4 | k8s | 02 | PRES |  |
| presentations/Containers & k8s/k8s - Installation kubectl.md | topics/WMC 4/k8s (02) Installation kubectl (PRES).md | WMC 4 | k8s | 02 | PRES |  |
| presentations/Containers & k8s/k8s - Installation minikube.md | topics/WMC 4/k8s (02) Installation minikube (PRES).md | WMC 4 | k8s | 02 | PRES |  |
| presentations/Containers & k8s/k8s - Setup & Contexts.md | topics/WMC 4/k8s (02) Setup and Contexts (PRES).md | WMC 4 | k8s | 02 | PRES |  |
| technologies/Java/Google-Jib.md | topics/WMC 4/k8s (03) Google Jib (TECH).md | WMC 4 | k8s | 03 | TECH | linked from the first deployment |
| exercises/WMC/EX - Deploy Quarkus first-k8s.md | topics/WMC 4/k8s (03) Deploy Quarkus - First Deployment (EXE).md | WMC 4 | k8s | 03 | EXE |  |
| exercises/WMC/EX - Deploy Quarkus complex k8s.md | topics/WMC 4/k8s (04) Deploy Quarkus - Complex Deployment (EXE).md | WMC 4 | k8s | 04 | EXE |  |
| presentations/Containers & k8s/2026_27/Kubernetes - The HTL Lab.md | topics/WMC 4/k8s (05) The HTL Lab (PRES).md | WMC 4 | k8s | 05 | PRES | in no plan |
| presentations/Quarkus/Quarkus - Fundamentals.md | topics/WMC 4/Quarkus (01) Fundamentals (PRES).md | WMC 4 | Quarkus | 01 | PRES |  |
| presentations/Quarkus/Jakarta EE-Spring-Microprofile-Quarkus.md | topics/WMC 4/Quarkus (01) Jakarta EE, Spring, MicroProfile and Quarkus (PRES).md | WMC 4 | Quarkus | 01 | PRES | the plan lists it after CDI and REST; as the overview it opens the topic |
| presentations/Quarkus/CDI - Contexts And Dependency Injection.md | topics/WMC 4/Quarkus (02) CDI - Contexts and Dependency Injection (PRES).md | WMC 4 | Quarkus | 02 | PRES |  |
| technologies/Java/Interceptors VS Decorators.md | topics/WMC 4/Quarkus (02) Interceptors vs Decorators (TECH).md | WMC 4 | Quarkus | 02 | TECH | in no plan |
| handouts/homework/WMC/4. Klasse/HW - CDI 1.md | topics/WMC 4/Quarkus (02) CDI 1 (HW).md | WMC 4 | Quarkus | 02 | HW |  |
| presentations/Quarkus/REST.md | topics/WMC 4/Quarkus (03) REST (PRES).md | WMC 4 | Quarkus | 03 | PRES |  |
| presentations/Quarkus/Quarkus - REST and CDI.md | topics/WMC 4/Quarkus (03) REST and CDI (PRES).md | WMC 4 | Quarkus | 03 | PRES |  |
| exercises/WMC/EX - Quarkus - First REST Service 1.md | topics/WMC 4/Quarkus (03) First REST Service 1 (EXE).md | WMC 4 | Quarkus | 03 | EXE |  |
| technologies/Java/Project Lombok.md | topics/WMC 4/Quarkus (04) Project Lombok (TECH).md | WMC 4 | Quarkus | 04 | TECH |  |
| presentations/Quarkus/JUnit & REST-assured.md | topics/WMC 4/Quarkus (05) JUnit and REST Assured (PRES).md | WMC 4 | Quarkus | 05 | PRES | decide F: recommend keep |
| presentations/Quarkus/Quarkus - Testing with JUnit and REST Assured.md | topics/WMC 4/Quarkus (05) Testing with JUnit and REST Assured (PRES).md | WMC 4 | Quarkus | 05 | PRES | decide F: recommend keep |
| exercises/WMC/EX - Quarkus - First REST Service 2.md | topics/WMC 4/Quarkus (05) First REST Service 2 (EXE).md | WMC 4 | Quarkus | 05 | EXE | refactors the tests, adds mocking |
| handouts/quickies/WMC/4. Klasse/Quickie - REST (Gruppe A).md | topics/WMC 4/Quarkus (05) REST (Gruppe A) (STST).md | WMC 4 | Quarkus | 05 | STST | asks about REST Assured and JUnit |
| handouts/quickies/WMC/4. Klasse/Quickie - REST (Gruppe B).md | topics/WMC 4/Quarkus (05) REST (Gruppe B) (STST).md | WMC 4 | Quarkus | 05 | STST | asks about REST Assured and JUnit |
| handouts/quickies/WMC/4. Klasse/Quickie - Quarkus REST.md | topics/WMC 4/Quarkus (05) REST Fragensammlung (STST).md | WMC 4 | Quarkus | 05 | STST | asks about REST Assured and JUnit |
| handouts/tests/WMC/4. Klasse/Test - Quarkus REST CDI und DAO-Architektur (Variante A).md | topics/WMC 4/Quarkus (05) REST, CDI und DAO-Architektur - Variante A (MTST).md | WMC 4 | Quarkus | 05 | MTST | last unit covered: testing |
| handouts/tests/WMC/4. Klasse/Test - Quarkus REST CDI und DAO-Architektur (Variante B).md | topics/WMC 4/Quarkus (05) REST, CDI und DAO-Architektur - Variante B (MTST).md | WMC 4 | Quarkus | 05 | MTST | last unit covered: testing |
| exercises/WMC/EX - Quarkus - First Backend Server.md | topics/WMC 4/Quarkus (06) First Backend Server (EXE).md | WMC 4 | Quarkus | 06 | EXE |  |
| handouts/homework/WMC/4. Klasse/HW - Quarkus First Backend 1 (ERD).md | topics/WMC 4/Quarkus (06) First Backend 1 - ERD (HW).md | WMC 4 | Quarkus | 06 | HW |  |
| technologies/Reactive Principles.md | topics/WMC 4/Quarkus (07) Reactive Principles (TECH).md | WMC 4 | Quarkus | 07 | TECH |  |
| presentations/Quarkus/Quarkus - Java RestClient.md | topics/WMC 4/Quarkus (08) Java RestClient (PRES).md | WMC 4 | Quarkus | 08 | PRES | in no plan |
| presentations/Quarkus/HTTP Basics.md | topics/WMC 4/Web (01) HTTP Basics (PRES).md | WMC 4 | Web | 01 | PRES |  |
| technologies/Java/Request-Response Model (HTTP).md | topics/WMC 4/Web (02) Request-Response Model (TECH).md | WMC 4 | Web | 02 | TECH |  |
| presentations/IoT & Messaging/Pushing Webservers.md | topics/WMC 4/Web (03) Pushing Webservers (PRES).md | WMC 4 | Web | 03 | PRES | also in the WMC 5 forecast, taught first in WMC 4 |
| technologies/Java/Comparison - CS vs SSE vs WS.md | topics/WMC 4/Web (03) Comparison - Client-Server vs SSE vs WebSockets (TECH).md | WMC 4 | Web | 03 | TECH | in no plan |
| technologies/JavaScript/Server Sent Events (SSE).md | topics/WMC 4/Web (04) Server Sent Events (TECH).md | WMC 4 | Web | 04 | TECH |  |
| exercises/WMC/EX - Quarkus-REST-Panache-SSE Chat 1.md | topics/WMC 4/Web (04) SSE Chat with Quarkus and Panache (EXE).md | WMC 4 | Web | 04 | EXE |  |
| technologies/JavaScript/WebSockets.md | topics/WMC 4/Web (05) WebSockets (TECH).md | WMC 4 | Web | 05 | TECH |  |
| exercises/WMC/EX - Quarkus-REST-Panache-WS Chat 1.md | topics/WMC 4/Web (05) WebSockets Chat with Quarkus and Panache (EXE).md | WMC 4 | Web | 05 | EXE |  |
| presentations/Architecture & Messaging & Databases/GraphQL.md | topics/WMC 4/Web (06) GraphQL (PRES).md | WMC 4 | Web | 06 | PRES |  |
| technologies/JavaScript/Redux.md | topics/WMC 4/Web (07) Redux (TECH).md | WMC 4 | Web | 07 | TECH | in no plan; year is a guess |

## topics/WMC 5

| old path | new path | year | topic | NN | kind | remark |
| --- | --- | --- | --- | --- | --- | --- |
| presentations/Architecture & Messaging & Databases/ACID-BASE und Event Sourcing.md | topics/WMC 5/Architecture (01) ACID, BASE and Event Sourcing (PRES).md | WMC 5 | Architecture | 01 | PRES |  |
| technologies/DBs/Event Sourcing.md | topics/WMC 5/Architecture (01) Event Sourcing (TECH).md | WMC 5 | Architecture | 01 | TECH | in no plan |
| presentations/Architecture & Messaging & Databases/Architectural Styles.md | topics/WMC 5/Architecture (02) Architectural Styles (PRES).md | WMC 5 | Architecture | 02 | PRES |  |
| presentations/Architecture & Messaging & Databases/Serverless.md | topics/WMC 5/Architecture (03) Serverless (PRES).md | WMC 5 | Architecture | 03 | PRES |  |
| presentations/Quarkus/CI-CD.md | topics/WMC 5/DevOps (01) CI-CD (PRES).md | WMC 5 | DevOps | 01 | PRES |  |
| handouts/homework/WMC/5. Klasse/HW - Software Architecture Diagram.md | topics/WMC 5/Diagrams (02) Software Architecture Diagram (HW).md | WMC 5 | Diagrams | 02 | HW | the number continues Diagrams (01) in WMC 4 |
| handouts/homework/WMC/5. Klasse/HW - Deployment Diagram 1.md | topics/WMC 5/Diagrams (03) Deployment Diagram 1 (HW).md | WMC 5 | Diagrams | 03 | HW | path stored in the exam DB |
| handouts/homework/WMC/5. Klasse/HW - Deployment Diagram 2.md | topics/WMC 5/Diagrams (04) Deployment Diagram 2 (HW).md | WMC 5 | Diagrams | 04 | HW |  |
| handouts/homework/WMC/5. Klasse/HW - Component Diagram 2.md | topics/WMC 5/Diagrams (05) Component Diagram 2 (HW).md | WMC 5 | Diagrams | 05 | HW |  |
| handouts/homework/WMC/5. Klasse/HW - REST Interface 1.md | topics/WMC 5/Diagrams (06) REST Interface 1 (HW).md | WMC 5 | Diagrams | 06 | HW | in no plan |
| handouts/homework/WMC/5. Klasse/HW - REST Interface 2.md | topics/WMC 5/Diagrams (07) REST Interface 2 (HW).md | WMC 5 | Diagrams | 07 | HW |  |
| presentations/IoT & Messaging/IoT - Internet of Things.md | topics/WMC 5/IoT (01) Internet of Things (PRES).md | WMC 5 | IoT | 01 | PRES |  |
| presentations/IoT & Messaging/2026_27/IoT - Connecting with Sensors.md | topics/WMC 5/IoT (02) Connecting with Sensors (PRES).md | WMC 5 | IoT | 02 | PRES |  |
| presentations/IoT & Messaging/2026_27/IoT - MQTT Application Architecture.md | topics/WMC 5/IoT (03) MQTT Application Architecture (PRES).md | WMC 5 | IoT | 03 | PRES |  |
| presentations/IoT & Messaging/2026_27/IoT - Connecting Applications to MQTT.md | topics/WMC 5/IoT (04) Connecting Applications to MQTT (PRES).md | WMC 5 | IoT | 04 | PRES |  |
| presentations/IoT & Messaging/Node RED - Flow-based Programming.md | topics/WMC 5/IoT (05) Node-RED - Flow-based Programming (PRES).md | WMC 5 | IoT | 05 | PRES |  |
| presentations/IoT & Messaging/2026_27/IoT - Node-RED and Home Assistant.md | topics/WMC 5/IoT (05) Node-RED and Home Assistant (PRES).md | WMC 5 | IoT | 05 | PRES |  |
| presentations/Security & Keycloak/Keycloak-CrosswordPuzzle (DE).md | topics/WMC 5/Keycloak (01) Crossword Puzzle DE (PRES).md | WMC 5 | Keycloak | 01 | PRES | worksheet |
| presentations/Security & Keycloak/Keycloak-CrosswordPuzzle (EN).md | topics/WMC 5/Keycloak (01) Crossword Puzzle EN (PRES).md | WMC 5 | Keycloak | 01 | PRES | worksheet |
| presentations/Security & Keycloak/Keycloak - Fundamentals.md | topics/WMC 5/Keycloak (01) Fundamentals (PRES).md | WMC 5 | Keycloak | 01 | PRES | decide G: recommend keep |
| presentations/Security & Keycloak/Keycloak.md | topics/WMC 5/Keycloak (01) Keycloak (PRES).md | WMC 5 | Keycloak | 01 | PRES | decide G: recommend keep |
| exercises/WMC/EX - Keycloak with Quarkus Backend.md | topics/WMC 5/Keycloak (02) Quarkus Backend (EXE).md | WMC 5 | Keycloak | 02 | EXE |  |
| presentations/Security & Keycloak/EX - Keycloak - Quarkus Security.md | topics/WMC 5/Keycloak (02) Quarkus Security (EXE).md | WMC 5 | Keycloak | 02 | EXE | lies in presentations/ today, but is named EX |
| presentations/Security & Keycloak/Keycloak - Connecting Desktop and Web Clients.md | topics/WMC 5/Keycloak (03) Connecting Desktop and Web Clients (PRES).md | WMC 5 | Keycloak | 03 | PRES |  |
| presentations/LLMs - Diskussion.md | topics/WMC 5/LLMs (01) Discussion (PRES).md | WMC 5 | LLMs | 01 | PRES | decide J: recommend keep. In no plan; year is a guess |
| presentations/LLMs.md | topics/WMC 5/LLMs (01) Large Language Models (PRES).md | WMC 5 | LLMs | 01 | PRES | decide J: recommend keep. In no plan; year is a guess |
| presentations/IoT & Messaging/Message Queues.md | topics/WMC 5/MQTT (01) Message Queues (PRES).md | WMC 5 | MQTT | 01 | PRES |  |
| presentations/IoT & Messaging/MQTT - Message Queuing Telemetry Transport.md | topics/WMC 5/MQTT (02) Message Queuing Telemetry Transport (PRES).md | WMC 5 | MQTT | 02 | PRES | decide A: recommend keep (newer by one correction, 2026-11-28) |
| presentations/Parallelization/Algorithms for Parallelization.md | topics/WMC 5/Parallelization (01) Algorithms for Parallelization (PRES).md | WMC 5 | Parallelization | 01 | PRES |  |
| presentations/Security & Keycloak/Application Security And SSL.md | topics/WMC 5/Security (01) Application Security and SSL (PRES).md | WMC 5 | Security | 01 | PRES | decide H: recommend keep |
| presentations/Security & Keycloak/Application Security - Web and Transport.md | topics/WMC 5/Security (01) Web and Transport (PRES).md | WMC 5 | Security | 01 | PRES | decide H: recommend keep |
| presentations/Security & Keycloak/Access- And Identitymanagement.md | topics/WMC 5/Security (02) Access and Identity Management (PRES).md | WMC 5 | Security | 02 | PRES |  |
| presentations/Security & Keycloak/Quarkus Security - TLS.md | topics/WMC 5/Security (03) TLS with Quarkus (PRES).md | WMC 5 | Security | 03 | PRES |  |
| exercises/WMC/EX - SSL - Transport Security in Practice.md | topics/WMC 5/Security (03) Transport Security in Practice (EXE).md | WMC 5 | Security | 03 | EXE |  |
| presentations/Security & Keycloak/OWASP Juice Shop.md | topics/WMC 5/Security (04) OWASP Juice Shop (PRES).md | WMC 5 | Security | 04 | PRES |  |

## Dropped → archive/topics/

| old path | new path | year | topic | NN | kind | remark |
| --- | --- | --- | --- | --- | --- | --- |
| presentations/Java Basics/Java Advanced Threads.md | archive/topics/Java Advanced Threads.md |  |  |  |  | decide K: recommend drop → archive/topics/; links → `Java (21) Advanced Concurrency (PRES)` |
| presentations/Java Basics/Maven and Gradle.md | archive/topics/Maven and Gradle.md |  |  |  |  | decide E: recommend drop → archive/topics/; links → `Java (16) Maven and Gradle (PRES)` |
| presentations/Android & Kotlin & Jetpack Compose/Android - ViewModel (old).md | archive/topics/Android - ViewModel (old).md |  |  |  |  | decide D: recommend drop → archive/topics/; links → the archived file |
| presentations/Android & Kotlin & Jetpack Compose/Jetpack Compose - LiveData (old).md | archive/topics/Jetpack Compose - LiveData (old).md |  |  |  |  | decide D: recommend drop → archive/topics/; links → the archived file |
| presentations/IoT & Messaging/2026_27/MQTT - Message Queuing Telemetry Transport.md | archive/topics/MQTT - Message Queuing Telemetry Transport.md |  |  |  |  | decide A: recommend drop → archive/topics/; links → `MQTT (02) Message Queuing Telemetry Transport (PRES)` |

## Class issues → class folders

| old path | new path | year | topic | NN | kind | remark |
| --- | --- | --- | --- | --- | --- | --- |
| handouts/tests/POSE3-OO/3. Klasse/Test 1a - 3BHIF - 2026-11-30 - Java Grundlagen bis Collections (Gruppe A).md | 3BHIF/Test 1a - 3BHIF - 2026-11-30 - Java Grundlagen bis Collections (Gruppe A).md |  |  |  |  | class issue → class folder, path stored in the exam DB |
| handouts/tests/POSE3-OO/3. Klasse/Test 1a - 3BHIF - 2026-11-30 - Java Grundlagen bis Collections (Gruppe B).md | 3BHIF/Test 1a - 3BHIF - 2026-11-30 - Java Grundlagen bis Collections (Gruppe B).md |  |  |  |  | class issue → class folder, path stored in the exam DB |
| handouts/tests/WMC/4. Klasse/Test 1a - 4AHIF - 2026-11-30 - Quarkus REST CDI und DAO-Architektur (Gruppe A).md | 4AHIF/Test 1a - 4AHIF - 2026-11-30 - Quarkus REST CDI und DAO-Architektur (Gruppe A).md |  |  |  |  | class issue → class folder, path stored in the exam DB |
| handouts/tests/WMC/4. Klasse/Test 1a - 4AHIF - 2026-11-30 - Quarkus REST CDI und DAO-Architektur (Gruppe B).md | 4AHIF/Test 1a - 4AHIF - 2026-11-30 - Quarkus REST CDI und DAO-Architektur (Gruppe B).md |  |  |  |  | class issue → class folder, path stored in the exam DB |
| handouts/tests/WMC/5. Klasse/Test 1 - 5BHIF - 2026-11-30 - Quarkus Security und Keycloak (Gruppe A).md | 5BHIF/Test 1 - 5BHIF - 2026-11-30 - Quarkus Security und Keycloak (Gruppe A).md |  |  |  |  | class issue → class folder, path stored in the exam DB |
| handouts/tests/WMC/5. Klasse/Test 1 - 5BHIF - 2026-11-30 - Quarkus Security und Keycloak (Gruppe B).md | 5BHIF/Test 1 - 5BHIF - 2026-11-30 - Quarkus Security und Keycloak (Gruppe B).md |  |  |  |  | class issue → class folder, path stored in the exam DB |
| handouts/homework/POSE3-OO/GRULE/Hausübung 1 - 3BHIF - Ausgabe 2026-11-10 - Abgabe 2026-12-08.md | 3BHIF/Hausübung 1 - 3BHIF - Ausgabe 2026-11-10 - Abgabe 2026-12-08.md |  |  |  |  | class issue → class folder |
| handouts/homework/POSE3-OO/GRULE/Hausübung 1 - 3BHIF - Ausgabe 2026-11-10 - Abgabe 2026-12-08.pdf | 3BHIF/Hausübung 1 - 3BHIF - Ausgabe 2026-11-10 - Abgabe 2026-12-08.pdf |  |  |  |  | class issue → class folder, PDF next to the homework |
| handouts/homework/WMC/GRULE/Hausübung 1 - 4AHIF - Ausgabe 2026-11-10 - Abgabe 2026-12-08.md | 4AHIF/Hausübung 1 - 4AHIF - Ausgabe 2026-11-10 - Abgabe 2026-12-08.md |  |  |  |  | class issue → class folder |
| handouts/homework/WMC/GRULE/Hausübung 1 - 5BHIF - Ausgabe 2026-11-16 - Abgabe 2026-12-08.md | 5BHIF/Hausübung 1 - 5BHIF - Ausgabe 2026-11-16 - Abgabe 2026-12-08.md |  |  |  |  | class issue → class folder |
| handouts/homework/WMC/GRULE/Hausübung 2 - 4AHIF - Ausgabe 2026-12-15 - Abgabe 2027-01-12.md | 4AHIF/Hausübung 2 - 4AHIF - Ausgabe 2026-12-15 - Abgabe 2027-01-12.md |  |  |  |  | class issue → class folder |
| handouts/homework/WMC/GRULE/Hausübung 2 - 5BHIF - Ausgabe 2026-12-14 - Abgabe 2027-01-12.md | 5BHIF/Hausübung 2 - 5BHIF - Ausgabe 2026-12-14 - Abgabe 2027-01-12.md |  |  |  |  | class issue → class folder |

## Meta files → topics/

| old path | new path | year | topic | NN | kind | remark |
| --- | --- | --- | --- | --- | --- | --- |
| handouts/tests/General Instructions.md | topics/General Instructions.md |  |  |  |  | meta file → topics/ |
| handouts/tests/Teacher Instructions.md | topics/Teacher Instructions.md |  |  |  |  | meta file → topics/ |
| handouts/quickies/Anleitung.md | topics/Anleitung.md |  |  |  |  | meta file → topics/ |
| handouts/quickies/_template-quickie.md | topics/_template-quickie.md |  |  |  |  | meta file → topics/ |
