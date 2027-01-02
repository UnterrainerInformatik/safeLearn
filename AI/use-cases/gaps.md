# Gaps and open questions

## Decided (Gerald, 2027-01-01)

- The AV is an admin. For now every teacher may do the FV's work. Both stay named as actors for later roles.
- The school's standard stays the admin's.
- The FV's plan is a template for the teachers.
- The FV adds blocks of their own for everybody; teachers then use them.
- Old and new regulation hold side by side, by the year a class started in.
- A block the FV added and nobody placed is **offered**: it stands at the side for a template or a class to take.
- A line that leaves a block (`Podman` instead of `Docker`) **must cover the KKs** of the block it left by other blocks. Nothing is struck silently: what is not covered is told as missing.
- **Material in a shared block:** a teacher also has slides of their own in a shared block (another style or kind, a Lernstrecke). They add them to the block as an offer for everybody; colleagues need not pull them into their planning. So a block holds offers, and a line's or a course's planning chooses among them. Built with `block-page-offers` (2027-01-02): **the line chooses** (Gerald), a class does it in its own copy. A single course takes no offer for itself; it leaves a page out for itself with the mark "not done, on purpose" (`course-not-done`, 2027-01-02).
- **The link from a block to a KK lives in the teacher's line**: "in my line `Docker` covers my KKs 4.1.4 and 4.2.5". The block is shared; it can at most propose a link.
- **The school's standard holds no KKs**: it holds GKs and blocks. The FV's template is the proposal of KKs everybody starts from. This takes the school's KKs of `class-curriculum` back.
- **The floor: at least one KK per GK** in a line. Told since `legal-competence-floor` (2027-01-02, Gerald's decisions of that day): a page "Abdeckung" per programme over all lines and the classes planned for themselves, for every teacher to read; two findings named apart (a GK without a KK, and a GK none of whose KKs a used block covers); a counter in the band of the first page and in the subject's sheet on the board; the MCP tool `check_competence_floor`; nothing is refused and nobody is sent a message.
- **At a takeover, what a class has covered is told per GK**: two lines have different KKs and meet only in the GKs.
- **A block usually covers several KKs.** "One" is only the floor of KKs under a GK. What a block can at most propose is a set of links to KKs, not a single KK.
- **The FV proposes blocks and KKs** (and with them which block covers which KK): that is the FV's template.
- **Today's KKs of `WMC` are the FV's first proposal for `WMC`.**
- **The AV is told** when a GK has no KK in a line (done with `legal-competence-floor`, as a page the AV opens), and when a class will not have covered a GK by the end (done with `coverage-forecast`, 2027-01-02, UC-M5, on the same page; no message is sent): as a warning during the year, while something can still be done, not at the end of grade 5.
- **A class follows its line until it is planned anew for itself; from then on it holds a copy.** A class in which nothing had to be replanned out of turn follows the teacher's line and every change of it. The first change made for that class alone cuts it loose: it then holds its own copy, and later changes of the line do not reach it; such a class is rebuilt by hand, or by an LLM over MCP. This is how Gerald works today. It is not the class layer of `class-curriculum`, which stores single departures and keeps following in everything else.
- **No Lehrstoffverteilung is handed in** at this school; the candidate is dropped.
- **Team teaching:** the teachers agree on one line, possibly a new one made for that year. A line can have several owners (Gerald and Franz made theirs that way; Gerald teaches on with the result).
- **The UI of the curriculum's pages is liked as it is** and is the look to keep in the rebuild.
- **Two regulations:** at any grade a subject has one curriculum, over the whole run two. How they are held follows from how amendments arrive, see below.

Collected from the use cases, most structural first. None of this is decided;
each becomes an entry in `AI/open-proposals.md` when Gerald takes it up.

## Gaps

1. ~~A block exists only in the school's standard~~ (UC-F3, UC-T3, UC-O3). Closed by `subject-blocks` (2027-01-01): offered blocks stand in no standard and are every teacher's to add; a line or a class takes them and leaves blocks of the standard out; a KK that no used block covers is told as missing.
2. ~~Block and KK are linked only through ticks on pages~~ (UC-T3). Closed by `curriculum-lines` (2027-01-01): a block covers KKs in a line, a KK is entered at a block, and a tick is accepted only for what the item's block covers.
3. **The FV's work has half its place** (UC-F3). The FV's plan is a line, and one line per subject is the default (`curriculum-lines`). Blocks for everybody that stand in no standard came with `subject-blocks`. Still missing: FV as a role.
4. ~~One line per subject~~ (UC-F3, UC-T1). Closed by `curriculum-lines`: lines per subject with owners, copied freely; a class follows one and is cut loose by its first change of its own.
5. ~~A class's layer has no time~~ (UC-O2). Closed by `line-takeover` (2027-01-01): a class's line holds from a day, an ended stretch stays as it stood and takes no change, and the board shows each semester by the line that held in it.
6. ~~No comparison of what a class had with what a line expects~~ (UC-O3). Closed by `line-takeover`: per GK what the class had against what the line expects, and the blocks open, held already and not taught by the line; on the board and over MCP.
7. ~~One regulation per curriculum~~ (UC-F1). Closed by `two-regulations` (2027-01-02): a subject holds several regulations and a programme several tables of lessons, each from a starting year on; the blocks stay one set, and a template belongs to one regulation.
8. **No guided redistribution of KKs after a new regulation** (UC-F1). Copying a template into the new regulation puts each KK under the counterpart of its GK and names those without one (`two-regulations`). Still missing: a guided step that lists those KKs beside the new GKs.
9. **The board shows GKs only through blocks** (UC-F2).
10. **A lesson plan does not follow the class's layer** (UC-T2, UC-O4).
11. **"What is missing" is told in four places** (UC-T5). `coverage-forecast` (2027-01-02) adds the view per GK, told the same on Coverage, on the board and in the lesson log; the one list of everything a teacher still has to do in a class is still missing.
12. **Five pages for one path** (README, "Pages").
13. **Students have no view over all their subjects** (UC-S3): matter, tests and due dates stand course by course, and there is no list of what comes next.
14. **Students are told no progress** (UC-S1, UC-S3): neither the class's (by decision: the students' plan never tells what is held) nor their own (read, handed in, assessed per KK).
15. **"Where I stopped" is not per student and subject** (UC-S1, UC-S2).

Gaps 1, 2, 4, 5 and 6 are one question seen from five sides: a teacher's line
(order, blocks, KKs, material) as a thing of its own that a class follows for a
time. The template of the backlog covers order and KKs; after the decisions it
also chooses among the subject's blocks, and the use cases still ask for a
start date on a class.

## Open questions for Gerald

- ~~Cut loose, and back~~ Answered with `curriculum-lines`: the class says "eigene Planung seit ..., kopiert von ...", marks what it words differently and what only it holds, and can be put back onto a line after being told what it loses.
- **Other subjects step in:** when a class will not cover a GK of one subject, can a block of another subject cover it? That is a link across subjects that nothing holds today. The forecast (`coverage-forecast`) tells the GK as not taught any more and says nothing of other subjects.
- ~~Vertiefungen: part of a block or a block of its own~~ Answered (Gerald, 2027-01-01): **a deepening is part of a block**, pages of it, not a block of its own. In `WMC` grade 4 every deepening (`JPA` "In Depth", `GraphQL`, `Kubernetes` "Complex Deployment") ticks only what another page of its block ticks too, so leaving it out loses no KK; and a block left out for one class would cut that class loose from its line, which UC-M3 does not want. The rule of thumb: if leaving it out changes which KKs are covered, it is a block (`subject-blocks`); if not, it is pages. Both ends are answered with `course-not-done` (2027-01-02): a course marks a page or an online test as "not done, on purpose" beside "done earlier" - decided during the year, for that course alone, the class keeps its line, nothing counts as held or covered -, and a deepening known as optional beforehand is an offer in its block (`block-page-offers`), which the lesson log's panel names "Angebot" where it is planned.
- ~~What becomes of the ticks on pages~~ Answered with `curriculum-lines`: they stay as a detail below the link, per line, and only for what the block covers.
- ~~Offers and what is owed~~ Answered with `block-page-offers` (Gerald, 2027-01-02): what a course owes in KKs is what the blocks of its line cover (`curriculum-lines`), whatever pages it plans. For "what is missing" as matter, only the pages and online tests the line uses count - the standard without what it leaves out, and the offers it takes: as not planned yet, in "held" on the board, in a takeover's comparison, for graded work and test slides. The course's mark "not done, on purpose" (UC-M3) is `course-not-done` (2027-01-02): it changes nothing of what is owed.
- ~~Versions of the regulation~~ Answered with `two-regulations` (Gerald, 2027-01-02): a regulation has the starting year it holds from, a class reads that of its own, an amendment for all years is entered in place. Blocks stay one set per subject; **a template belongs to one regulation**. The table of lessons has starting years of its own, and both are started in one package.
- ~~Takeover: a date on the class's layer~~ Answered with `line-takeover`: the date is needed and is there. Held lessons and assessments are never moved; what a later line says of them is what the date keeps apart.
- ~~A student over the years~~ Decided with `line-takeover`: a student's assessments of earlier school years count in a later course of the same curriculum, by the username, whatever class they were made in ("früher beurteilt", with year and class, never a value). It rests on a username never being given to another person.
- **Students' progress:** the students' plan hides what was held, on purpose. Does "Fortschritt" mean the class's progress (then that decision is reversed), the student's own, or both?
- **Students' calendar:** a page in the app over all subjects, or also a feed for their own calendar?
- ~~KK at a block~~ Answered with `curriculum-lines`: a direct link from block to KK, in the line.

## How amendments of the regulation arrive in Austria

Looked up on 2027-01-01 (web search and the explanatory notes of one draft in the RIS; § 3 of the consolidated text could not be read by the tool, so the wording of the dates is not quoted here).

- **One regulation of the ministry for all schools of the type.** The HTL curricula are one Verordnung with annexes: Anlage 1 for what all share, and one annex per Fachrichtung (1.10 Informatik, 1.6 Elektrotechnik, ...). An annex holds all subjects of its Fachrichtung. No school gets a regulation of its own.
- **Whole packages are rare and come for all subjects at once, ascending by year.** 2011 (BGBl. II Nr. 300/2011) and 2015 (BGBl. II Nr. 262/2015): the first year starts under the new curriculum, and it rises one grade each 1 September, so for four years two curricula are taught in one school, by the year a class started in. The old one is run "auslaufend".
- **Between packages there are amendments of single annexes or single subjects.** Named on the regulation of 2015: 55/2017, 235/2019, 273/2019, 250/2021, 383/2021, 2/2023. The notes of one draft list changes to Angewandte Mathematik in four annexes, to Informatik (1.10), to Elektrotechnik (1.6), new Fachrichtungen (1.33, 1.34) and a renamed one.
- **An amendment holds either at once or ascending.** The notes of the draft state the rule: changes to existing curricula hold from the day after publication, for all years; new curricula enter ascending by year as a rule. 2/2023 added a paragraph to § 3 that lets its changes enter ascending.
- **The school itself may depart**: schulautonome Lehrplanbestimmungen (Anlage 1). This is the layer "School" of these use cases.

So all three happen: everything at once for all schools (a package, ascending), one subject or one Fachrichtung (an amendment, at once or ascending), and the single school (by its own autonomy, not by law). The unit that changes is a subject within a Fachrichtung, and the date is either "now, for all" or "from the classes starting in year X".

Sources: the regulation [BGBl. II Nr. 262/2015](https://www.ris.bka.gv.at/Dokumente/BgblAuth/BGBLA_2015_II_262/BGBLA_2015_II_262.pdfsig), [BGBl. II Nr. 2/2023](https://ris.bka.gv.at/Dokumente/BgblAuth/BGBLA_2023_II_2/BGBLA_2023_II_2.pdf), the [explanatory notes of a draft amendment](https://www.ris.bka.gv.at/Dokumente/Begut/BEGUT_COO_2026_100_2_1879674/COO_2026_100_2_1882237.html), the [consolidated text as of 2019](https://www.htlkrems.ac.at/wp-content/uploads/2019/11/Lehrpl%C3%A4neHTL_2015_IT_Stand13.11.2019.pdf).

## Candidate use cases, not confirmed

Proposed by Claude (2027-01-01); Gerald has not commented on these two. The others he answered are now UC-M1 to UC-M6 in `05-more-cases.md`.

- **The same teacher, the next year.** `4CHIF` becomes `5CHIF` with the same teacher: the year's grid of last year's grade 5 is taken again and fitted to the new calendar.
- **Assessing is part of the path.** Between "held" and the grade: a test or a column is made for a block, it assesses the KKs the block covers in the line, and the semester's grade is read against the KKs.

Dropped: a student who repeats is an ordinary student of the same grade in the next year (Gerald, 2027-01-01).
