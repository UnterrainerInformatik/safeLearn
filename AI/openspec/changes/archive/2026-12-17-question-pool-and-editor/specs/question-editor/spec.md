## MODIFIED Requirements

### Requirement: Teachers edit both languages of a question side by side

A teacher SHALL be able to create a question and edit any existing one, with the German and the English version side by side: short title, question text, every answer's text, which answers are correct, the type and the category. Answers SHALL be edited as pairs: one German and one English text per answer, with one correct flag that holds for both. A teacher SHALL be able to add and remove answers. The editor SHALL NOT offer to reorder them, because every attempt shuffles them. For a `freetext` question the editor SHALL show, in place of the answers, the model solution in German and English side by side. Changing the type to `freetext` SHALL hide the answers, and saving SHALL drop them; until the save, changing the type back SHALL show them unchanged. Question texts, answer texts and model solutions SHALL be edited as formatted text offering at least bold, italic, inline code, a code block, bulleted and numbered lists, and images. The editor SHALL NOT require the teacher to write markup.

The formatting tools SHALL be shown only at the formatted field that holds the focus, and showing or hiding them SHALL NOT move the fields around it. Each category SHALL be offered by its full path, in the order of the category tree.

#### Scenario: Correcting a wrong flag

- **WHEN** a teacher marks a different answer as correct in a `multichoice` question and saves
- **THEN** the pool's question has the new answer as its only correct one in both languages

#### Scenario: Adding an answer

- **WHEN** a teacher adds a fifth answer with German and English text to a `multichoiceset` question and saves
- **THEN** the question has five answers in both languages, in the order the editor showed

#### Scenario: Writing a model solution

- **WHEN** a teacher creates a `freetext` question and writes a model solution with a code block in German and in English
- **THEN** the editor shows both model solutions side by side and no answers, and the saved question holds both with the code block

#### Scenario: A choice question becomes a free-text question

- **WHEN** a teacher changes a `multichoiceset` question with four answers to `freetext`, writes a model solution in both languages and saves
- **THEN** the question is a `freetext` question without answers

#### Scenario: One set of formatting tools

- **WHEN** a teacher opens a question with four answers and places the cursor in the English text of the second answer
- **THEN** exactly one set of formatting tools is shown, at that field, and no field has moved

#### Scenario: Formatting by keyboard

- **WHEN** a teacher tabs into a formatted field and then moves back with Shift+Tab
- **THEN** the field's formatting tools are shown and reachable, and they disappear once the focus leaves the field

#### Scenario: A category deep in the tree

- **WHEN** a teacher opens a question in the category `Caching` below `HTTP und REST` below `Web`
- **THEN** the category is shown as `Web / HTTP und REST / Caching`

### Requirement: An edit reaches every test not yet begun and no begun test

Saving a question SHALL change the pool. The change SHALL apply at once to every test that holds the question and has not begun, without a teacher asking for it. A test begins when its first sitting opens or its first attempt starts. Every begun test SHALL keep its snapshot: its texts, answers, correct flags and images as they were when it began. An image that a begun test shows SHALL NOT be changed or deleted by an edit, even if the edited text no longer references it. An image that is no longer referenced by the question and is shown by no begun test SHALL be removed. Before saving, the editor SHALL name the tests not yet begun that the save will change, and SHALL say that begun tests keep their version. When only begun tests hold the question, the editor SHALL say only that, with no other text in its place.

#### Scenario: Fixing a question used last semester

- **WHEN** a teacher changes the text of a question that appeared in a written test and saves
- **THEN** the written test, its board solution and its students' results show the old text, and new tests get the new text

#### Scenario: A typo fixed after assembling

- **WHEN** a teacher fixes a typo in a question that is part of a test with a sitting next week, and saves
- **THEN** the test shows the corrected text and still has the same questions in the same order, with no further step

#### Scenario: Replacing an image

- **WHEN** a teacher replaces the only image of a question that a written test shows, and saves
- **THEN** the written test still shows the old image, and the pool question and every test not yet begun show the new one

#### Scenario: The editor names the tests it reaches

- **WHEN** a teacher opens a question that is part of one test with a sitting next week and one written test
- **THEN** the editor names the test with the sitting next week as one the save will change, and says that written tests keep their version

#### Scenario: Only written tests hold the question

- **WHEN** a teacher opens a question that only written tests hold
- **THEN** the editor says that written tests keep their version, and the words "null" and "undefined" appear nowhere in the editor
