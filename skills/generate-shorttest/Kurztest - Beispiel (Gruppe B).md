@@@ teacher
#### Kurztest 1 aus POSE3-OO - %%var CLASS%% - %%var DATE%% (Gruppe B)

## Name:
---
- **Gruppe B** - Stoff: [[Java Foundations]], [[Java Essentials 1]], [[Java Essentials 2]]
- Dieser Test wird **handschriftlich auf Papier** geschrieben. Laptop und Handy bleiben in der Tasche.
- **Keine Hilfsmittel**, **KI ist verboten**, nichts passiert mündlich.
- Test-Dauer: **20 Minuten**, insgesamt **20 Punkte** (5 Aufgaben zu je 4 Punkte).
- Code und Kommentare, die Sie schreiben, sind ausschließlich in **Englisch**. Die Erklärungen schreiben Sie auf Deutsch.

---
#### Hinweise & Spielregeln
- **Multiple Choice**: Die Anzahl der richtigen Antworten steht bei jeder Frage. Jede der vier Antwortmöglichkeiten wird einzeln bewertet: **1 Punkt**, wenn Sie sie richtig angekreuzt (☒) bzw. richtig nicht angekreuzt (☐) haben. Es gibt **keine Minuspunkte**.
- **Freie Fragen**: Die Punkte stehen bei jedem Teil. Schreiben Sie leserlich, kurze Sätze und kurzer Code genügen.
- Nicht verlangt: Imports, `package`-Zeilen, `main`-Methoden und Konstruktoren, solange die Aufgabe sie nicht nennt.

---
#### (4 Punkte) Aufgabe 1 - JDK, JRE und JVM (Multiple Choice, 2 richtige Antworten)
Welche Aussagen stimmen? Kreuzen Sie **genau die richtigen** an.

- ☐ Der Befehl `java` startet die JVM und führt ein Programm aus.
- ☐ Bytecode ist Maschinencode für eine bestimmte reale CPU, deshalb gibt es für jedes Betriebssystem eine eigene `.class`-Datei.
- ☐ Der Garbage Collector übersetzt Java-Quellcode in Bytecode.
- ☐ Das JDK enthält ein vollständiges JRE und zusätzlich Werkzeuge wie `javac` und `javap`.

@@@ #variant-private
**Lösung:** richtig sind die Aussagen 1 und 4.
- 1: richtig, `java` startet die JVM, lädt die `.class`-Datei und ruft `main` auf.
- 2: falsch, Bytecode ist Maschinencode für eine imaginäre CPU (die JVM), die `.class`-Datei ist überall identisch.
- 3: falsch, das macht `javac`. Der Garbage Collector gibt nicht mehr benötigten Speicher frei.
- 4: richtig, JDK = JRE + Compiler und Werkzeuge.
@@@

---
#### (4 Punkte) Aufgabe 2 - Strings und Wrapper (Multiple Choice, 2 richtige Antworten)
Gegeben ist dieser Code:

```java
String p = "text";
String q = "text";
String r = new String("text");

Integer m = 100, n = 100;
Integer s = 1000, t = 1000;
```

Welche Aussagen stimmen?

- ☐ `m == n` ergibt `true`.
- ☐ `p == r` ergibt `true`.
- ☐ `s == t` ergibt `true`.
- ☐ `r.equals(p)` ergibt `true`.

@@@ #variant-private
**Lösung:** richtig sind die Aussagen 1 und 4.
- 1: richtig, 100 liegt im Integer-Cache (-128 bis 127), beide Variablen zeigen auf dasselbe Objekt.
- 2: falsch, `new String(...)` erzeugt ein anderes Objekt, `==` vergleicht Referenzen.
- 3: falsch, 1000 liegt außerhalb des Caches, es sind zwei Objekte.
- 4: richtig, `equals` vergleicht die Zeichen.
@@@

---
#### (4 Punkte) Aufgabe 3 - switch (freie Frage)

Welchen Wert hat `sum` nach diesem Code? Begründen Sie in einem Satz, warum.

```java
int level = 3;
int sum = 0;
switch (level) {
    case 1:
        sum += 1;
    case 2:
        sum += 10;
        break;
    case 3:
        sum += 100;
    case 4:
        sum += 1000;
        break;
    default:
        sum += 5;
}
```

@@@ #variant-private
**Lösung** `sum` ist **1100** (4 Punkte).
Begründung (1 Punkt): Die klassische `switch`-Anweisung hat Fall-through. Ab `case 3` wird auch `case 4` ausgeführt (`100` und `1000`), erst dort kommt `break`.
@@@

---
#### (4 Punkte) Aufgabe 4 - Sichtbarkeit und Object (Multiple Choice, 2 richtige Antworten)
Welche Aussagen stimmen?

- ☐ Ein Member ohne Zugriffsmodifikator ist package-private, also für alle Klassen im selben Package sichtbar.
- ☐ Ein `protected` Member ist nur für Subklassen sichtbar, nicht für andere Klassen im selben Package.
- ☐ Wenn `a.equals(b)` den Wert `true` ergibt, müssen `a.hashCode()` und `b.hashCode()` gleich sein.
- ☐ Die Standardimplementierung von `equals` in `Object` vergleicht die Felder beider Objekte.

@@@ #variant-private
**Lösung:** richtig sind die Aussagen 1 und 3.
- 1: richtig, in C# wäre das Weglassen `private`, in Java ist es package-private.
- 2: falsch, `protected` umfasst Subklassen **und** das ganze Package.
- 3: richtig, das ist der Vertrag von `equals` und `hashCode`. Umgekehrt gilt es nicht.
- 4: falsch, die Standardimplementierung ist Identität, dasselbe wie `==`.
@@@

---
#### (4 Punkte) Aufgabe 5 - Interfaces und Vererbung (freie Frage)
Gegeben sind diese Typen:

```java
interface Playable {
    String getTitle();
}

abstract class Media {
    int getDuration() { return 0; }
}
```

Schreiben Sie die Klasse `Song`. Ein `Song` ist ein `Media` und ein `Playable`, sein Titel ist `"Intro"`.


@@@ #variant-private
**Lösung** (je 2 Punkte)
```java
class Song extends Media implements Playable {   // extends first, one class, any number of interfaces
    @Override
    public String getTitle() {                   // must be public, interface methods are public
        return "Intro";
    }
}
```
Je 2 Punkte für `extends Media implements Playable` und für `public String getTitle()` mit Rückgabe `"Intro"`. `@Override` ist erwünscht, aber kein Punktabzug, wenn es fehlt. Fehlt `public`, gibt es 1 Punkt Abzug.
@@@

---
#### Abschließend
Kontrollieren Sie, ob Ihr **Name** oben steht, und geben Sie das Blatt ab. Wer früher fertig ist, bleibt ruhig sitzen.
