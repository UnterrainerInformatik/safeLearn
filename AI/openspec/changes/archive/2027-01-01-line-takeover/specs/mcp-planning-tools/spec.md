## ADDED Requirements

### Requirement: A change of line with a day over MCP

`set_class_line` SHALL take an optional day `from`. With it the tool SHALL let the class follow the line from that day on (`line-takeover`, "A class's line holds from a day"): it SHALL need no `confirm`, SHALL refuse a day a change does not accept with the reason, and SHALL answer the stretches the class then holds in the subject and the numbers of the comparison: the blocks open, held already and not taught by the line, and the legal competences with something open. Without `from` it SHALL do what it did, for the stretch that holds today alone. Its description SHALL say that `from` keeps the line followed so far for the time before, and that without `from` the line of the whole stretch is replaced.

A read-only tool `compare_class_line` SHALL answer the comparison (`line-takeover`, "What a class had is compared with what a line expects") for a class and a curriculum: for a line and a day sent, before any change, or without them for the class's last change. It SHALL answer per legal competence what the class had and what the line expects, each competence with its id, label, name and state, and whether the legal competence is covered so far; and the blocks open, held already and not taught by the line, each with its id, title, the grade and semester the line teaches it in, and the numbers held. For a class with one stretch and no line sent it SHALL answer that there was no change.

`move_class_line_change` SHALL move the day of the last change of a class's line in a subject, and `take_back_class_line_change` SHALL take that change back (`line-takeover`, "The last change of line can be corrected"). The second SHALL answer, without `confirm`, what goes when the class has been planned for itself since the change, and SHALL change nothing; with `confirm`, or when nothing goes, it SHALL take the change back and answer what the class follows then.

`get_class_curriculum` for a class SHALL carry, per subject, the class's stretches: each with `from`, `until`, the line's id and name or that it is the class's own planning, the line a copy was made from, and whether the stretch has ended; per block, when an earlier line drew it, that line's name; and the blocks open from the takeover with what is held of each.

The three writes SHALL have the rights and refusals of `curriculum-lines`, "Who may change a line", SHALL be recorded with their author and SHALL be listed among the tools that change data; `take_back_class_line_change` SHALL be listed among those that cannot be undone. Every answer SHALL write a day as `YYYY-MM-DD`.

#### Scenario: Compared first

- **WHEN** a teacher's client calls `compare_class_line` for `WMC` of `5CHIF` with the line `Maier` and the day `2027-09-13`
- **THEN** the answer names `Podman` as open with `0/6`, `Kubernetes` as held already, `Docker` as not taught by the line, and per legal competence what `5CHIF` had and what `Maier` expects, and nothing has changed

#### Scenario: Changed from a day on

- **WHEN** the teacher has agreed and the client calls `set_class_line` for `WMC` of `5CHIF` with `Maier` and `from` `2027-09-13`
- **THEN** `5CHIF` follows `Maier` from that day, the answer holds the two stretches and says that one block is open, and the earlier stretch keeps what `Standard` was

#### Scenario: A class planned for itself, from a day on

- **WHEN** the client calls `set_class_line` with `from` for a class planned for itself, without `confirm`
- **THEN** the change is made, and the class's copy stays as its earlier stretch

#### Scenario: A day that is refused

- **WHEN** the client calls `set_class_line` with a `from` after today
- **THEN** the call is refused, the answer says that the day must not lie in the future, and nothing is stored

#### Scenario: Reading the history

- **WHEN** the client then calls `get_class_curriculum` for `5CHIF`
- **THEN** `WMC` carries the stretch of `Standard` until `2027-09-12`, ended, and that of `Maier` from `2027-09-13`, the blocks of grade 4 name `Standard`, and `Podman` is listed as open

#### Scenario: Taken back

- **WHEN** the teacher has agreed and the client calls `take_back_class_line_change` for `WMC` of `5CHIF`, which has changed nothing of its own since
- **THEN** `5CHIF` follows `Standard` again as one stretch

#### Scenario: Not the caller's subject

- **WHEN** a teacher with lessons in `AM` alone in `5CHIF` calls `set_class_line` for `WMC` with `from`
- **THEN** the call is refused, and `compare_class_line` for the same class is answered
