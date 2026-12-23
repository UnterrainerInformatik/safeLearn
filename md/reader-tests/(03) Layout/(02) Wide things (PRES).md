# Wide things

A page for the reader's layout checks: prose long enough to fill the reading column, and everything in the material that is wider than a phone. This paragraph has to run over several lines on every screen, so that its longest line says how many characters the column holds at the standard text size.

✅ The first line of four
✅ The second line of four
✅ The third line of four
✅ The fourth line of four

## A table of four columns

| Annotation         | Where it stands      | What it says                                      | Default value |
| ------------------ | -------------------- | ------------------------------------------------- | ------------: |
| `@Entity`          | on the class         | this class is stored in a table of the database   |          none |
| `@GeneratedValue`  | on the key           | the database gives the key when a row is inserted |          AUTO |
| `@ManyToOne`       | on a field           | many rows of this table point to one of the other |         EAGER |
| `@Column(name=…)`  | on a field           | the column has another name than the field        |    field name |

## Two blocks side by side

##side-by-side-start

```java
@Entity
public class LaboratoryRoom {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
  String nameOfTheRoomAsItStandsOnTheDoor;
}
```

##separator

```sql
create table laboratory_room (
  id bigint generated always as identity primary key,
  name_of_the_room_as_it_stands_on_the_door varchar(255) not null
);
```

##side-by-side-end

## Setup

> [!NOTE] Take care
> A callout with a [link](https://example.org/docs) and `inline code`.

A quote, a list and a formula that is wider than a phone:

> What is written down can be looked up.

- one entry with ==a highlight==
- another entry
  1. and a numbered one below it

$$
f(x) = a_0 + a_1 x + a_2 x^2 + a_3 x^3 + a_4 x^4 + a_5 x^5 + a_6 x^6 + a_7 x^7 + a_8 x^8 + a_9 x^9 + a_{10} x^{10}
$$

#### A small heading

The text goes on below it, so the page is long enough to be scrolled on every screen. The reading place has to stay where it is when the colours change, and that can only be seen on a page that is scrolled.

### A last section

Nothing here but room at the end of the page.
