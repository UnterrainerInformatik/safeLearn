## MODIFIED Requirements

### Requirement: Skills can be installed locally and kept current

The instance SHALL publish a manifest of all offered skills with name, set, and a content version that changes whenever any file of the skill changes, and SHALL hand out each skill as a bundle of its files. A client following the server instructions SHALL compare its installed copies with the manifest on connect and replace those whose version differs. Installed copies SHALL carry the instance and version they came from. An installed copy that carries this instance but whose name the manifest no longer lists, because the skill was renamed or retired, SHALL be named to the teacher, and the client SHALL offer to delete it. It SHALL NOT delete it unasked.

#### Scenario: A stale local copy

- **WHEN** a client holds `generate-presentation` at an older version than the manifest names
- **THEN** it fetches the bundle and replaces its copy

#### Scenario: An unchanged skill

- **WHEN** a client's copy has the manifest's version
- **THEN** it is left as it is

#### Scenario: A renamed skill

- **WHEN** a client holds `generate-forecast` from this instance, and the manifest lists `generate-lesson-plan` but no longer `generate-forecast`
- **THEN** it offers to install `generate-lesson-plan`, names `generate-forecast` to the teacher as no longer offered and offers to delete it
