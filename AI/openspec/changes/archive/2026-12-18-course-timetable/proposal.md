## Why

A teacher who schedules a test has to know when the class has the subject: "the second WMC lesson on Monday" is a date and a period, and today the teacher looks both up in Moodle's timetable before every sitting. safeLearn knows the school's periods (`SCHOOL_PERIODS`) but not which of them a course is taught in, so the sitting form proposes "today, the period running now" for every class alike and offers all 17 periods without any hint.

## What Changes

- **A course gets a timetable.** Each teacher enters the lessons they teach in a course: a weekday (Monday to Friday) and one of the school's periods. The lessons repeat every week; there is one pattern per teacher and course, changed whenever the timetable changes.
- **A lesson can carry its own display name.** Where the school's timetable calls a lesson differently from the course it belongs to — a `POSE` lesson in which `WMC` is taught — the teacher gives that lesson a short free text ("POSE"). Without one the lesson is called by the course's subject. The display name stands wherever the lesson is named: the grid, the sitting forms and MCP. The lesson stays a lesson of its course.
- **The course page shows the timetable as a grid** of weekdays and periods. A teacher ticks their own lessons; the lessons colleagues entered for the same course show in the grid with their names and cannot be changed there.
- **The sitting forms show the timetable where the teacher chooses.** In the form of an online sitting and in the form of an offline sitting (make-ups, changing and rescheduling included):
  - the **date picker** marks the days on which the course has a lesson;
  - the **period** is no longer a list of bare numbers: its picker opens the chosen day as a timetable, every period with its start and end, the lessons of this course marked, and what the class has in the other periods named as far as teachers entered it; the teacher picks a period there;
  - beside the chosen period the form says whether it is a lesson of the course;
  - with the **clock-time fields**, the same day list stands beside the start time, and picking a period writes its start into the field.
  - The signed-in teacher's own lessons are marked strongly, colleagues' lessons of the course quietly and with the colleague's name, lessons of the class's other courses as plain text.
- **A new sitting proposes the next lesson of the course.** With own lessons entered, the form no longer proposes today and the period running now but the teacher's next lesson in this course (the one running now included). **BREAKING** (spec): `school-periods` fixes today's proposal. Without own lessons the proposal stays as it is.
- **MCP:** `get_course` returns the course's lessons with weekday, period, clock times, teacher and display name, and `update_course` takes the signed-in teacher's lessons with their display names. An assistant asked for "a test in the second WMC lesson on Monday" can then compute the window without asking.
- **What goes with it:** lessons belong to the year's record of the course, so a closed year keeps them read-only; they are not copied into the next year's course; removing a teacher from a class removes that teacher's lessons in the class's courses.
- Without `SCHOOL_PERIODS` there are no lessons to enter and every form behaves as before.

Not part of this change: holidays and days off (a marked day may fall on one), alternating weeks, a lesson's room, a timetable of a whole class or teacher across courses, importing a timetable from WebUntis or Moodle, and using lessons anywhere but the sitting forms (homework, projects, the start page).

## Capabilities

### New Capabilities

- `course-timetable`: the lessons a teacher teaches in a course (weekday and period), entered on the course's page, and how the sitting forms mark and offer them.

### Modified Capabilities

- `school-periods`:
  - "A sitting is scheduled by date and periods": a new online sitting defaults to the teacher's next lesson of the course when there is one.
  - "An offline sitting is planned by date, start lesson and end lesson": a new offline sitting and a new make-up default to the teacher's next lesson of the course when there is one.
- `mcp-school-year-tools`: a course's lessons can be read and the signed-in teacher's lessons can be set over MCP.

## Impact

- `exam/migrations/043-course-lessons.sql`: a new table `course_lesson` with the closed-year triggers.
- `exam/classes.js`: reading a course with its lessons, replacing a teacher's lessons, removing them with the teacher (`removeTeacher`) and with the course.
- `exam/routes-classes.js`: `PUT /exam/api/courses/:id/lessons`; `GET /exam/api/courses/:id` carries the lessons.
- `exam/tests.js`: a test's detail carries the lessons of its course and of the other courses of its class, for the sitting forms.
- `exam/client/periods.js`: the lessons of a date, the day's timetable, and the two proposals (`defaultStart`, `defaultPeriods`) taking lessons. Still free of DOM code.
- `exam/client/classes.js`: the timetable grid on the course page.
- `exam/client/date-input.js`: `<sl-date-input>` takes marks for days.
- `exam/client/period-input.js` (new): `<sl-period-input>`, the period picker that replaces the three `<select>`s of the sitting forms.
- `exam/client/tests.js`: the marked date, the period picker and the note beside the period in `periodsEditor`, the offline lessons editor and both clock editors; the new proposals in `drawSittingForm` and the offline plan.
- `exam/mcp-tools/school-year.js`: `get_course`, `update_course`; the server instructions in `exam/mcp-tools/index.js` where they describe courses.
- `css/exam.css`: the grid, the marked days, the period picker and the marks, light and dark.
- `i18n/en.json`, `i18n/de.json`: new keys (BabelEdit format).
- `test/exam-periods.test.js` (unit), `test/exam-foundation.test.js` or the classes checks (storage, rights, closed year), `test/exam.test.js` (course page and sitting forms in the browser; every check that drives `select[name=period]`, `fromPeriod` or `toPeriod` moves to a helper), the MCP checks.
- `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`.
- No new dependency and no new deployment variable.
