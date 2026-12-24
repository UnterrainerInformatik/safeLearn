-- The colour family of a subject (reader-course-colours D1): orange, blue,
-- green, violet, pink or teal.
--
-- By the subject's name in lower case and not by course, so every class and every school
-- year has the same one. A row is never changed or deleted, also when the last
-- course of its subject goes. The families are given by the module
-- (exam/subject-colours.js), for the courses there are when it starts.
--
-- Only adds; every existing row stays as it is.

CREATE TABLE subject_colour (
  subject TEXT PRIMARY KEY COLLATE NOCASE CHECK (length(subject) BETWEEN 1 AND 40),
  family TEXT NOT NULL CHECK (length(family) BETWEEN 1 AND 20)
);
