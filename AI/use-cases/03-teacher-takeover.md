# A teacher takes a class over

Change of teacher from grade 4 to grade 5. The new teacher has another order
and other blocks than the class has followed so far.

## UC-O1: Take the class over and see where it stands

**Today**
- A class is one class over its school years (`4CHIF` and `5CHIF`): the line it follows, or its own planning with everything the former teacher changed, stays.
- The board of the class shows by a key date what was held and assessed in the earlier years. The right to change the subject in the class follows the timetable of the current school year, so it passes to the new teacher without anything being done.
- A course can mark pages, online tests and whole blocks as done earlier.

**Missing**
- Done (`curriculum-lines`): the sheet of the subject names the line the class follows with its owners, or "eigene Planung seit ..., kopiert von ...". Who moved a single block is told at the brick.
- Done (`line-takeover`): the sheet lists the class's lines over time ("seit 13.09.2027: Maier", "bis 12.09.2027: Standard, Stand vom 13.09.2027"), and the board shows each semester by the line that held in it.
- Done (`line-takeover`): what the class was assessed in under the former teacher counts in the new teacher's gradebook as "früher beurteilt", with the school year and the class and without a value.

## UC-O2: Plan anew for oneself

**Wants:** from grade 5 on the class follows the new teacher's line, without changing what grade 4 was.

**Today**
- A class's line holds from a day (`line-takeover`): the teacher chooses the line "ab" a day, the line followed so far stays for the time before as it stood, and nothing is lost or confirmed. Also for a class planned for itself, whose copy stays as its earlier stretch.
- A stretch that ended is closed: its semesters on the board keep that line's blocks and KKs, and no move, take, leave or link changes them. A course of an ended school year reads the line of that year.
- The last change can be corrected: its day moved, or the change taken back.

**Missing**
- A closed stretch keeps its own departures, not the school's standard as it stood: a block the admin moves in the standard later moves in the picture of an ended stretch too.
- Only the last change is corrected; an earlier one is not.

## UC-O3: Replace blocks and KKs, and see what is missing

**Wants:** `Podman` instead of `Docker`, other KKs, and then the difference: what the class has not had that the new line needs, and what it had that the new line does not teach.

**Today**
- Striking and adding KKs for the class. For blocks: the class takes an offered block and leaves one of the standard out (`subject-blocks`, UC-T3), which cuts it loose like any change of its own.

- The comparison of a takeover (`line-takeover`), on the sheet of the subject before the change and after it, and over MCP (`compare_class_line`): per GK what the class had and was assessed in against what the line expects (assessed, still to come, open), and the blocks that are open (taught before the day, not held), held already (with the way to mark them as done earlier in the course) and not taught by the line. Pages the class left out on purpose (`course-not-done`) are listed per block with their school year, "Absichtlich nicht gemacht": they make no block open and are never told as held, so the new teacher sees what the class did not have.
- A block the new line teaches in a semester that is over stands nowhere on the board and is counted at the row head as open from the takeover; placing it for the class is a change of the class's own.

**Missing**
- Prerequisites are checked against places in the grid, not against what the class actually held.
- Two lines that are no copies of each other meet only in the GKs: a KK worded anew in the new line is open there although the class had the matter.

## UC-O4: An unfamiliar order

**Wants:** the year's grid in an order that is neither the teacher's usual one nor the former teacher's: what is left, arranged anew.

**Today**
- A new lesson plan made by hand for this class (UC-T2), or the lesson log filled directly.

**Missing**
- A lesson plan for one class's remaining matter. Lesson plans are meant to be shared by parallel classes; this one is used once.

From here on as the happy path: UC-T4 to UC-T6.
