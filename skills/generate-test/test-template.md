@@@ teacher
#### Test - %%var CLASS%% - %%var DATE%% - Android Jetpack Compose & Navigation 3
Es gelten die [[General Instructions]] für Tests.

@@@ teacher
Lösung ist hier: https://github.com/HTL-LEO-WMC/test-4wmc-android-compose-nav3
@@@
## Name:
---
- Wir benutzen **Android Studio** (aktuelle Version), **Kotlin**, **Jetpack Compose** und **Jetpack Navigation 3**.
- Wir starten von einem **leeren Projekt** (`Empty Activity`) - KEINE Code-Vorlage, kein Klonen, kein Forken.
- Wir schalten Franklyn ein (https://franklyn3a.htl-leonding.ac.at/), PIN: **%%var FRANKLYN_PIN%%**
- Abgabe auf Github Classroom: %%var SUBMISSION_LINK%%
- **KI ist für diesen Test NICHT erlaubt** (wir überprüfen das live und mit Screen-Recording).
- **Internet ist erlaubt**, auch Suchseiten - aber **kein Weiterprompten in KI-Tools**.
- Code und Kommentare ausschließlich in **Englisch**.
- Vergessen Sie NICHT, regelmäßig zu **pushen**!
- Test-Dauer: **3 Stunden**.

---
### Aufgabe - "HabitTracker" Mini-App
Sie sollen eine kleine Android-App namens **HabitTracker** bauen. Die App besteht aus **vier Screens**, die mit **Jetpack Navigation 3** verbunden sind.
#### Übersicht der Screens

| NavKey    | Screen          | Zweck                                                                |
| --------- | --------------- | -------------------------------------------------------------------- |
| `Home`    | `HomeScreen`    | Begrüßung mit Logo und Navigation zum Tracker                        |
| `Tracker` | `TrackerScreen` | Counter für die heutigen Push-Ups (überlebt Geräte-Drehung)          |
| `Result`  | `ResultScreen`  | Zeigt den übergebenen Counter-Wert an und bietet Rücksprung zum Home |
| `About`   | `AboutScreen`   | Infos zur App und Ihr Name                                           |

Zusätzliche Anforderung: Von **jedem** Screen aus muss man über einen Button auf den `AboutScreen` kommen.

Jede Aufgabe baut auf der vorigen auf. Lesen Sie zuerst die **ganze** Angabe durch, bevor Sie loslegen.

---
#### (10 Punkte) Aufgabe 1 - Projekt-Setup
- Neues Projekt `HabitTracker` mit `Empty Activity`, Package `com.htlleonding.habittracker`, alle anderen Defaults belassen.
- Alle Dependencies und das Plugin, die für **Jetpack Navigation 3** und **kotlinx-serialization** nötig sind, sauber einbauen. Projekt synchronisieren und einmal im Emulator starten, sodass die Default-`Greeting` erscheint.

---
#### (15 Punkte) Aufgabe 2 - Navigations-Grundgerüst
- Datei `NavKeys.kt` neben `MainActivity.kt`. Definieren Sie die **vier** NavKeys:
    - `Home`, `Tracker`, `Result` und `About`.
- Datei `Screens.kt` mit **vier** Composables: `HomeScreen`, `TrackerScreen`, `ResultScreen` und `AboutScreen`. Vorerst reicht in jeder Funktion ein `Text` mit dem Namen des Screens - die Inhalte bauen wir in den folgenden Aufgaben.
- In `MainActivity.kt` die Default-`Greeting` entfernen.

Wichtig für alle weiteren Aufgaben: **Kein Screen darf den `backStack` als Parameter bekommen.** Navigation passiert ausschließlich über Callbacks, die Sie in `MainActivity.kt` verdrahten.

---
#### (20 Punkte) Aufgabe 3 - HomeScreen
Bauen Sie den `HomeScreen` so, dass er im Wesentlichen folgendem Layout entspricht:

```
+----------------------------------+
|                                  |
|        [ Icon: Logo, 96dp ]      |
|                                  |
|          HabitTracker            |
|                                  |
|  Stay healthy, one rep at a time!|
|                                  |
|     +----------------------+     |
|     |    Open Tracker      |     |
|     +----------------------+     |
|                                  |
|     +----------------------+     |
|     |        About         |     |
|     +----------------------+     |
|                                  |
+----------------------------------+
```

- Inhalt vertikal und horizontal zentriert, mit einem passenden Rand zum Bildschirm.
- Ein beliebiges Material-Icon der Größe `96.dp` als Logo.
- Titel `"HabitTracker"` (`headlineLarge`) und Untertitel `"Stay healthy, one rep at a time!"` (`bodyMedium`). Die Abstände zwischen Logo, Texten und Buttons sind sauber gesetzt (so, dass es nicht zusammenklebt).
- Zwei Buttons: **`Open Tracker`** (navigiert zum `TrackerScreen`) und **`About`** (navigiert zum `AboutScreen`).

---
#### (25 Punkte) Aufgabe 4 - TrackerScreen
Bauen Sie den `TrackerScreen` so, dass er im Wesentlichen folgendem Layout entspricht:

```
+----------------------------------+
|                                  |
|         Push-Ups today           |
|                                  |
|              42                  |
|                                  |
|   +----------+    +----------+   |
|   |    +1    |    |  Reset   |   |
|   +----------+    +----------+   |
|                                  |
|     +----------------------+     |
|     |      Show Result     |     |
|     +----------------------+     |
|                                  |
|     +----------------------+     |
|     |        About         |     |
|     +----------------------+     |
|                                  |
+----------------------------------+
```

- Inhalt sauber zentriert, Titel `"Push-Ups today"` (`headlineMedium`).
- Ein Counter-`Text` (`displayLarge`), der bei `0` startet und den aktuellen Wert anzeigt. Der Counter muss eine **Drehung des Geräts** überleben.
- Zwei nebeneinander liegende Buttons **`+1`** (erhöht um 1) und **`Reset`** (setzt auf 0).
- Button **`Show Result`**: navigiert zum `ResultScreen` und übergibt dabei den **aktuellen Counter-Wert** als Argument. Die Übergabe erfolgt über einen Callback, den der `TrackerScreen` als Parameter erhält.
- Button **`About`**: navigiert zum `AboutScreen`.

---
#### (15 Punkte) Aufgabe 5 - ResultScreen
Bauen Sie den `ResultScreen` so, dass er im Wesentlichen folgendem Layout entspricht:

```
+----------------------------------+
|                                  |
|             Result               |
|                                  |
|       You did 42 push-ups        |
|                today!            |
|                                  |
|     +----------------------+     |
|     |    Return to Home    |     |
|     +----------------------+     |
|                                  |
|     +----------------------+     |
|     |        About         |     |
|     +----------------------+     |
|                                  |
+----------------------------------+
```

- `ResultScreen` bekommt den Counter-Wert als Parameter.
- Der Inhalt ist zentriert, der Titel `"Result"` (`headlineLarge`) wird oben angezeigt, darunter ein Text der Form `"You did 42 push-ups today!"` mit dem übergebenen Wert an der passenden Stelle.
- Button **`Return to Home`**: Springt **direkt** zurück zum `HomeScreen`.
 
  Tipp: Leeren Sie den Back-Stack passend. Ist der Back-Stack leer, wird die App beendet, wenn nochmal der Back-Button gedrückt wird und das wollen wir hier, anstatt wieder zum `ResultScreen` zurückzukehren.

---
#### (10 Punkte) Aufgabe 6 - AboutScreen
Bauen Sie den `AboutScreen`:

```
+----------------------------------+
|                                  |
|             About                |
|                                  |
|   HabitTracker is a small demo   |
|     app for the 4AHIF Android    |
|              test.               |
|                                  |
|        Author: <Ihr Name>        |
|                                  |
+----------------------------------+
```

- Zentrierter Inhalt, Titel `"About"` (`headlineLarge`), Beschreibung `"HabitTracker is a small demo app for the 4AHIF Android test."` (`bodyLarge`) und darunter `"Author: <Ihr Name>"` (`bodyMedium`) .
- Prüfung der globalen About-Navigation: Von `HomeScreen`, `TrackerScreen` und `ResultScreen` muss ein Tipp auf den `About`-Button jeweils zum `AboutScreen` führen. System-Back bringt Sie wieder auf den Ausgangs-Screen zurück. (Der `AboutScreen` selbst braucht **keinen** About-Button.)

---
#### (5 Punkte) Aufgabe 7 - Lauffähigkeit, Navigation & Abgabe
- Die App startet im Emulator und zeigt zuerst den `HomeScreen`.
- Alle Buttons navigieren zum richtigen Ziel, und der übergebene Counter-Wert wird am `ResultScreen` korrekt angezeigt.
- Der **System-Back-Button** funktioniert auf `Tracker`, `Result` und `About` wie erwartet.
- Der Tracker-Counter überlebt eine Geräte-Drehung.
- Sie haben Ihren Letztstand auf Github Classroom **gepusht**.

---
#### Hinweise & Spielregeln
- Alles ist in einem **leeren Projekt** zu erstellen - kein Forken, kein Klonen einer fertigen Vorlage.
- Sie dürfen auch die Übungen [[EX - Android - First Project]], [[EX - Android - Layouts]], [[EX - Android - States]] und [[EX - Android - Navigation 3]] zum Nachschlagen verwenden
- Code und Kommentare ausschließlich in **Englisch**.
- **State-Hoisting**, **Flows** und **REST-Aufrufe** sind in diesem Test bewusst NICHT verlangt - Sie müssen sie auch nicht verwenden.
- Überlegen Sie sich die Signaturen Ihrer Screen-Funktionen zuerst - welche Callbacks braucht jeder Screen, damit er den `backStack` **nicht** selbst sehen muss?
- Geraten Sie nicht in Panik - fangen Sie mit dem an, was Sie können und fragen Sie ruhig nach, wenn etwas unklar ist.
#### Abschließend
- Vergessen Sie NICHT ihren **Letztstand zu pushen**!
- Wenn Sie fertig sind, sagen Sie bitte mit Handzeichen Bescheid. Ich komme dann und hole die Angabe von Ihnen zurück.

**Viel Erfolg!** 💪
