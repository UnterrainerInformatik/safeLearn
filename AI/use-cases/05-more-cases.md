# More cases

Proposed by Claude and answered by Gerald (2027-01-01). `Today` is as in the other files.

## UC-M1: A line changes while classes follow it

**Wants:** improve the line, over the summer or in March, without the instance rebuilding what classes already planned and held.

**Decided:** a class that was never replanned for itself follows its line and gets the change. A class that was replanned holds a copy and does not; it is rebuilt by hand, or by an LLM over MCP.

**Today**
- As decided (`curriculum-lines`): a class follows its line until its first change of its own, which makes its planning a copy and says so.
- For the LLM: `get_curriculum` and `get_class_curriculum` read a line and a class side by side (`lineId`, `classId`); `set_competences`, `set_block_competences`, `set_class_block` and `set_competence_ticks` change the class's planning.

**Missing**
- Nothing tells a class that was cut loose what its line changed since.

## UC-M2: Two teachers, one course

**Wants:** teach a class together along one line.

**Decided:** the teachers agree on one line, possibly a new one for that year. A line has several owners.

**Today**
- A line has several owners, and each of them changes it (`curriculum-lines`). A course's timetable names several teachers, and each of them may change the class's planning of the subject and choose its line.

**Missing**
- Nothing.

## UC-M3: Parallel classes at different paces

**Wants:** teach two classes along one line; in the slower one leave deepenings out, or move blocks into the next year when everything comes together.

**Today**
- One lesson plan is shared by the courses that choose it; each course's lesson log runs at its own pace, and the plan tells how far a class is from it.
- A class moves a block into another grade on its board; the departure holds in its later years.
- **Leaving out, for one course** (`course-not-done`, 2027-01-02): in the lesson log's panel the teacher marks a page or an online test as "Absichtlich nicht gemacht", beside "Früher erledigt", with Undo. The class goes on following its line. In planning the page acts as one done earlier (not open, passed over by the lesson plan so the lessons behind it move up, no graded work, no test asked), but nothing says the class had it: on the board and in a takeover's comparison it counts on neither side of "held" and is named, and no KK counts as covered through it. Only pages and online tests, not a block. Over MCP: `set_not_done`.
- An offer the line takes is named "Angebot" in the panel, so the optional part of a block is visible when planning.

**Missing**
- ~~Leaving out, for one course~~ Done with `course-not-done` (2027-01-02): see above.
- The two classes side by side: where each stands in the same line.
- A block moved into the next year lands on whoever teaches the class then (UC-O1): it should be told as carried over.

## UC-M4: A substitute takes over

**Wants:** another teacher takes the class over during the year and plans anew in their own system.

This is the takeover (UC-O1 to UC-O4) at any day of the year, not only between grades 4 and 5.

**Today**
- The change of line has a day within a school year (`line-takeover`): the semester of the change shows the blocks of the new line and, marked as of the earlier one, those the class had begun before the day. The course of that year reads the new line as a whole.

**Missing**
- Within the year of a change, a tick of a gradebook column for a KK only the earlier line held stays stored and counts no more: the course has one line.

## UC-M5: A class will not cover a GK

**Wants:** a warning during the year, while something can still be done. At the end of grade 5 it is too late. Possibly another subject steps in. The AV is told.

**Today**
- The coverage of a GK is derived per course; the board of a class tells by a key date what was held and assessed. Nothing looks ahead.
- The AV's list exists for the plan (`legal-competence-floor`, 2027-01-02): the page Coverage per programme lists, over all subjects, every line and every class planned for itself with the GKs without a KK and the GKs none of whose KKs a used block covers; lines no class follows stand apart. Every teacher reads it, and over MCP `check_competence_floor` answers the same. It says what the plan holds, not what a class has held or assessed.

**Missing**
- **A forecast of coverage**: from the class's plan and pace, which GKs will be open at the end of the year, and at the end of grade 5.
- The second half of the AV's list: a GK a class will not cover. (The first half, a GK without a KK in a line, is done with `legal-competence-floor`.)
- No message reaches the AV: the list is a page to open, nothing is sent.
- Whether and how another subject covers a GK (`gaps.md`).

## UC-M6: Another line moves what my block needs

**Wants:** as the teacher who suffers it, see that a block my matter needs now comes later in this class, and react by moving my own matter in that class.

**Today**
- Prerequisites are between blocks, also across subjects, entered by the admin. The board of a class tells every block that stands before, or beside, what it needs, and the teacher moves their own blocks there.

**Missing**
- **Being told.** The teacher sees it only when they open the board of that class. Nothing says "since yesterday `JPA Basics` in `5CHIF` stands before `SQL: Joins`".
