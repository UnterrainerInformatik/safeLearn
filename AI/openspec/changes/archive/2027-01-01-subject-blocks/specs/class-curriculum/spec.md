## ADDED Requirements

### Requirement: The board offers blocks at the side and marks what is left out

On the board, the row of a subject whose curriculum holds offered blocks (`subject-blocks`) SHALL end in a tray named "Angebote" that holds, as bricks, the offered blocks the layer shown does not take, each with its title and the semester it is meant for. A brick in the tray SHALL be told apart from a taught block in words and by its outline, not by colour alone. The tray SHALL also hold the way to add an offered block, which asks for a title and a semester of the subject, for every teacher. A subject without offered blocks SHALL show the tray only as that way, and a student SHALL never be shown the board. On a narrow screen the tray SHALL stand below the subject's row.

On the board of a line and of a class, a session that may change the layer (see "Who may change what") SHALL be able to:

- **take** an offered block, by dragging its brick from the tray into a semester of the subject's row, by the keyboard as a block is moved (`planning-bricks`), and by "Nehmen" in the block's sheet, which places it where it is meant for;
- **give it back**, by dragging it into the tray and by "Zurückgeben" in its sheet;
- **leave a block of the school's standard out**, by "Weglassen" in its sheet;
- **teach it again**, by "Wieder unterrichten" in the sheet of its mark.

A block the layer takes SHALL stand in its semester as any block and SHALL say in words that it is not in the school's standard. A block the layer leaves out SHALL NOT stand among the blocks of its semester: in the place where the school has it a mark SHALL name the block and say that it is left out, built as the marker of a moved block is, and no arrow SHALL lead from it. Choosing the mark SHALL open the block's sheet.

Each of the four SHALL be saved as it is made, SHALL be announced, and SHALL offer Undo. After leaving out and giving back the announcement SHALL name the competences that are missing by it (`subject-blocks`). On the board of a class that still follows a line each SHALL cut the class loose, and the announcement SHALL say so, as for a block that is moved.

On the board of the school's standard the tray SHALL show every offered block for reading. A session acting as an admin SHALL be able to make an offered block a block of the school's standard by dragging it into a semester and in its sheet, and a block of the school's standard an offered block in its sheet; the latter SHALL first name the lines and classes that would stop teaching it and ask for a confirmation.

The sheet of a block SHALL say, for the layer shown, whether the block is in the school's standard or offered, whether the layer uses it, and, for a block the layer uses, each block it needs that the layer does not use. The sheet of a subject SHALL list the competences missing in the layer shown, each with the blocks that would cover it.

#### Scenario: The tray of WMC

- **WHEN** `WMC` holds the offered blocks `Podman` and `Flutter`, and a teacher opens the board of `Maier`, which takes `Podman`
- **THEN** the tray of the row `WMC` holds `Flutter`, and `Podman` stands in `4 WS` and says that it is not in the school's standard

#### Scenario: Taking by dragging

- **WHEN** an owner of `Maier` drags `Flutter` from the tray into `4 SS`
- **THEN** `Flutter` stands in `4 SS` for `Maier`, the tray of `Maier` is empty, and Undo puts it back

#### Scenario: Leaving Docker out

- **WHEN** the owner chooses `Docker` on the board of `Maier` and then "Weglassen"
- **THEN** `4 WS` shows a mark "Docker, weggelassen" in place of the brick, the announcement names `4.1.4` and `4.2.5` as missing, and the row of competences marks the two as missing

#### Scenario: A class that follows

- **WHEN** the teacher of `WMC` in `4BHIF`, which follows `Standard`, leaves `Kubernetes` out on the board of `4BHIF`
- **THEN** the board says that `4BHIF` is planned for itself from now on, and Undo lets it follow `Standard` again with `Kubernetes`

#### Scenario: Not allowed

- **WHEN** a teacher who neither owns `Maier` nor is an admin opens the board of `Maier`
- **THEN** no brick can be dragged out of the tray, the sheets offer neither "Nehmen" nor "Weglassen", and the way to add an offered block is there

#### Scenario: Adding from the board

- **WHEN** that teacher chooses "Block anbieten" in the tray of `WMC`, types `Bun` and chooses `4 SS`
- **THEN** `Bun` is an offered block of `WMC` and stands in the tray on every board that shows `WMC`

#### Scenario: Out of the standard

- **WHEN** an admin chooses "Aus dem Standard nehmen" on `Kubernetes` on the board of the school's standard
- **THEN** the sheet names the lines and classes that would stop teaching it, and nothing changes until the admin confirms

#### Scenario: By keyboard

- **WHEN** the owner focuses `Flutter` in the tray and moves it with `Alt` and the left arrow key
- **THEN** it stands in the last semester of the row, and the move is announced
