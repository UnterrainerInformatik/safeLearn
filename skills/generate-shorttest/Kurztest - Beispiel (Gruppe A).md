@@@ teacher

#### Kurztest 1 aus POSE3-OO - %%var CLASS%% - %%var DATE%% (Gruppe A)

## Name:
---
- **Gruppe A** - Stoff: [[Java Foundations]], [[Java Essentials 1]], [[Java Essentials 2]]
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

- ☐ Der Compiler `javac` ist Teil des JDK.
- ☐ `javac` übersetzt Java-Quellcode direkt in Maschinencode für die CPU des Rechners.
- ☐ Eine `.class`-Datei kann unverändert auf Windows, Linux und macOS laufen, sofern dort eine JVM installiert ist.
- ☐ Die JVM enthält die Klassenbibliothek (`String`, `ArrayList` ...) und den Compiler.

@@@ #variant-private
**Lösung:** richtig sind die Aussagen 1 und 3.
- 1: richtig, das JDK enthält `javac` und die weiteren Werkzeuge.
- 2: falsch, `javac` erzeugt Bytecode, keinen Maschinencode.
- 3: richtig, Bytecode ist plattformunabhängig, nur die JVM ist plattformspezifisch.
- 4: falsch, die Klassenbibliothek gehört zum JRE, der Compiler zum JDK.
@@@

---
#### (4 Punkte) Aufgabe 2 - Strings und Wrapper (Multiple Choice, 2 richtige Antworten)
Gegeben ist dieser Code:

```java
String a = "java";
String b = "java";
String c = new String("java");

Integer u = 128, v = 128;
```

Welche Aussagen stimmen?

- ☐ `a == b` ergibt `true`.
- ☐ `a == c` ergibt `true`.
- ☐ `u == v` ergibt `true`.
- ☐ `u.equals(v)` ergibt `true`.

@@@ #variant-private
**Lösung:** richtig sind die Aussagen 1 und 4.
- 1: richtig, gleiche Literale teilen sich ein Objekt im String-Pool.
- 2: falsch, `new String(...)` erzeugt ein anderes Objekt, `==` vergleicht Referenzen.
- 3: falsch, 128 liegt außerhalb des Integer-Caches (-128 bis 127), es sind zwei Objekte.
- 4: richtig, `equals` vergleicht den Wert.
@@@

---
#### (4 Punkte) Aufgabe 3 - switch (freie Frage)
Welche Ausgabe erzeugt dieser Code auf der Konsole? Schreiben Sie alle Zeilen in der richtigen Reihenfolge auf.

```java
enum Day { MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY, SATURDAY, SUNDAY }

static int code(Day day) {
    return switch (day) {
        case SATURDAY, SUNDAY -> 0;
        case FRIDAY -> {
            System.out.println("almost");
            yield 1;
        }
        default -> 2;
    };
}

// somewhere in main
System.out.println(code(Day.SUNDAY));
System.out.println(code(Day.FRIDAY));
System.out.println(code(Day.MONDAY));
```

@@@ #variant-private
**Lösung:** (je 1 Punkt pro richtiger Zeile in richtiger Reihenfolge)
```text
0
almost
1
2
```
`almost` steht vor der `1`, weil der Block die Ausgabe macht, bevor `yield` den Wert liefert und `println` ihn ausgibt.
@@@

---
#### (4 Punkte) Aufgabe 4 - Sichtbarkeit und Object (Multiple Choice, 2 richtige Antworten)
Welche Aussagen stimmen?

- ☐ Wenn man `equals` überschreibt, muss man auch `hashCode` überschreiben.
- ☐ Der Operator `==` vergleicht bei zwei Objekten deren Feldwerte.
- ☐ Ein Member ohne Zugriffsmodifikator ist in Java `private`.
- ☐ Ein `protected` Member ist auch für andere Klassen im selben Package sichtbar.

@@@ #variant-private
**Lösung:** richtig sind die Aussagen 1 und 4.
- 1: richtig, sonst funktionieren `HashMap` und `HashSet` nicht korrekt.
- 2: falsch, `==` vergleicht die Identität (Referenz), `equals` die Gleichheit.
- 3: falsch, ohne Modifikator ist ein Member package-private.
- 4: richtig, `protected` umfasst Subklassen **und** das ganze Package.
@@@

---
#### (4 Punkte) Aufgabe 5 - Interfaces und Vererbung (freie Frage)
Gegeben sind diese Typen:

```java
interface Pet {
    String getName();
}

abstract class Animal {
    int getSize() { return 1; }
}
```

Schreiben Sie die Klasse `Dog`. Ein `Dog` ist ein `Animal` und ein `Pet`, sein Name ist `"Rex"`.


@@@ #variant-private
**Lösung** (je 2 Punkte)
```java
class Dog extends Animal implements Pet {   // extends first, one class, any number of interfaces
    @Override
    public String getName() {               // must be public, interface methods are public
        return "Rex";
    }
}
```
Je 2 Punkte für `extends Animal implements Pet` und für `public String getName()` mit Rückgabe `"Rex"`. `@Override` ist erwünscht, aber kein Punktabzug, wenn es fehlt. Fehlt `public`, gibt es 1 Punkt Abzug.
@@@

---
#### Abschließend
Kontrollieren Sie, ob Ihr **Name** oben steht, und geben Sie das Blatt ab. Wer früher fertig ist, bleibt ruhig sitzen.
