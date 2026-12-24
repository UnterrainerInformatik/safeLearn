/**
 * The time of a dated lesson by the school's clock (planning-bricks D5), for
 * the lesson log and the dated lesson plan alike: a lesson is past once its
 * end has passed, running between its start and its end, and the next one is
 * the first that takes place after now while none runs. A cancelled lesson
 * has no time state.
 *
 * Times are the school's wall clock (`{ date: "YYYY-MM-DD", time: "HH:MM" }`),
 * as the server answers it; `schoolClock` carries that answer forward by the
 * time elapsed since, so a wrong clock in the browser changes nothing. No DOM.
 */

/** "past", "now" or null for `lesson` (`{ date, start, end, cancelled }`) at `now`. */
export function lessonState(lesson, now) {
  if (!lesson || lesson.cancelled || !lesson.start || !lesson.end) return null;
  if (lesson.date < now.date || (lesson.date === now.date && lesson.end <= now.time)) return "past";
  if (lesson.date === now.date && lesson.start <= now.time) return "now";
  return null;
}

/** Whether `lesson` (`{ date, end }`) is over at `now`, cancelled or not: for the look of a past day, holidays included. */
export function hasEnded(lesson, now) {
  return lesson.date < now.date || (lesson.date === now.date && Boolean(lesson.end) && lesson.end <= now.time);
}

/**
 * The next lesson of `lessons` (in order of date and start) that takes place,
 * or null: none while a lesson is running, so "running" and "next" never
 * stand side by side.
 */
export function nextLesson(lessons, now) {
  if (lessons.some((lesson) => lessonState(lesson, now) === "now")) return null;
  return lessons.find((lesson) => !lesson.cancelled && lesson.start && (lesson.date > now.date || (lesson.date === now.date && lesson.start > now.time))) ?? null;
}

/** Minutes since midnight of "HH:MM". */
const minutesOf = (time) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};

/**
 * Milliseconds from `now` (with `seconds` into its minute) to the next moment
 * a mark can change: the next start or end of one of `lessons` today, else
 * the next midnight.
 */
export function nextBoundary(lessons, now, seconds = 0) {
  const at = minutesOf(now.time);
  const today = lessons.filter((lesson) => lesson.date === now.date && !lesson.cancelled).flatMap((lesson) => [lesson.start, lesson.end]).filter(Boolean).map(minutesOf);
  const later = today.filter((minute) => minute > at);
  const target = later.length > 0 ? Math.min(...later) : 24 * 60;
  return Math.max(0, (target - at) * 60_000 - seconds * 1000);
}

/** The Monday of the week of `date`. */
export function mondayOf(date) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

/** The ISO week number of `date`: that of the year its Thursday lies in. */
export function isoWeek(date) {
  const thursday = new Date(`${mondayOf(date)}T00:00:00Z`);
  thursday.setUTCDate(thursday.getUTCDate() + 3);
  return Math.floor((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / (7 * 86400000)) + 1;
}

/**
 * The school's clock from the server's answer `now`, received at `received`
 * (milliseconds of the browser's clock): `current()` is that wall time moved
 * on by what elapsed since, `{ date, time, seconds }`.
 */
export function schoolClock(now, received = Date.now()) {
  const [hour, minute] = now.time.split(":").map(Number);
  const base = Date.parse(`${now.date}T00:00:00Z`) + (hour * 60 + minute) * 60_000;
  return {
    current(at = Date.now()) {
      const wall = new Date(base + Math.max(0, at - received));
      const iso = wall.toISOString();
      return { date: iso.slice(0, 10), time: iso.slice(11, 16), seconds: wall.getUTCSeconds() };
    },
  };
}

/**
 * Calls `update(now)` at every moment a mark can change, from `clock` and the
 * `lessons()` it is asked for each time; answers a function that stops it.
 * A tab that slept wakes the marks up on its next tick.
 */
export function followClock(clock, lessons, update) {
  let timer = 0;
  let stopped = false;
  const tick = () => {
    if (stopped) return;
    const now = clock.current();
    update(now);
    // A little past the boundary, so the minute has turned when it fires; at most a minute, so a sleeping tab catches up.
    timer = setTimeout(tick, Math.min(nextBoundary(lessons(), now, now.seconds) + 500, 60_000));
  };
  timer = setTimeout(tick, Math.min(nextBoundary(lessons(), clock.current(), clock.current().seconds) + 500, 60_000));
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
