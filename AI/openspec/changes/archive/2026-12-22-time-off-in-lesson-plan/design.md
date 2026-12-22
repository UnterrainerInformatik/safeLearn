## Decisions

**D1 - The server tells the place.** `lessonDatesOf` already walks every dated lesson with what cancels it. Each time off is noted with `after`, the number of lessons of the semester that take place before it, so the client needs no calendar arithmetic. Time off that hits no lesson of the course is not told, as in the lesson log.

**D2 - One break, one row.** A break cut by a public holiday is stored in pieces. Pieces of one name between the same two lessons are joined, and time off lying inside a longer one is left out.

**D3 - Part of a day.** Time off by periods names its date and the periods it cancels.

**D4 - A parted row.** The row becomes two rows with the same `data-week`, each with its own span of dates; empty cells keep the columns. The arrow keys treat the parts as one row. Only the part that holds the next lesson opens as a card.
