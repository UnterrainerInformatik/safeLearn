## ADDED Requirements

### Requirement: An item of the panel is dragged as a copy

An item of the curriculum beside a grid SHALL be picked up by a press anywhere on it, also where it is a button, and dragged with the lifted look, slot, scrolling at the edges and Escape of every brick (`A brick is picked up anywhere and lands in a slot`). It SHALL stay at its place in the panel while dragged and after the drop. A click without a drag SHALL unfold it. A touch SHALL start the drag only after a press, so that a swipe still scrolls the panel.

#### Scenario: Dragged and dropped back

- **WHEN** a teacher picks up an item and releases it over the panel
- **THEN** nothing changes and the item does not unfold

#### Scenario: Swiping on a tablet

- **WHEN** a teacher swipes over the panel's items without holding still first
- **THEN** the panel scrolls and no drag starts

### Requirement: Graded work shows whether it is ready

Every brick and panel item of planned or created graded work SHALL, on the teacher's pages, show an icon that tells "ready" or "still to configure" (`planned-assessments`). The two SHALL differ in shape, not by colour alone, and SHALL reach a contrast of 3:1 against the brick in light and dark mode. The icon SHALL be a control with a name that holds the item's title and its state, SHALL be shown at rest, and SHALL be reached by keyboard as the brick's other controls are. The students' page SHALL NOT show it.

#### Scenario: Two states

- **WHEN** a lesson log shows the ready homework `CDI 1` and the project `Web Shop` without groups
- **THEN** their icons have different shapes, and assistive technology reads `CDI 1` as ready and `Web Shop` as still to configure
