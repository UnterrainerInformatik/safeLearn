/**
 * The routes of the offline tests' handouts (`exam-handout`, exam-offline-
 * sittings design D5, D6): the participant's handout during the window, the
 * teacher's preview and solution page, their printed documents from the
 * test's page and from a sitting's page (print-offline-handout), and the
 * corpus list the teacher's picker is built from. A project's handouts
 * (`project-handout`) go through the same rendering and print: the student's
 * handout while the project runs, and the teacher's preview, solution page
 * and prints of each handout. So does a homework's handout
 * (`homework-handout`): the student's page while it is served, and the
 * teacher's preview, solution page and prints.
 *
 * The participant's page is authorized from the database at every request -
 * open, participant, present, group, resolving path - before the file is
 * read, and every refusal lands where a path with nothing behind it lands, so
 * it names neither the file nor the reason. The teacher's pages are behind
 * `teacherPage`, which a teacher in student view does not pass, and a test of a
 * class the teacher is not entered in is answered as one without a handout
 * (`class-teachers`).
 */

import { moduleCrumbs, myCrumbs } from "./bar.js";
import { ConflictError, getCourse, NotFoundError, visibleRecord } from "./classes.js";
import { classScope, identityOf, requireTeacher, teacherPage } from "./gate.js";
import { corpusFiles, handoutResolves, hasSolution, servableHandout } from "./handout.js";
import { printBlockers, variablesFor } from "./tests.js";
import { getProject, projectPrintBlockers, projectVariablesFor, servableProjectHandout } from "./projects.js";
import { getHomeworkHandout, homeworkPrintBlockers, homeworkVariablesFor, servableHomeworkHandout } from "./homework.js";
import { embedPlaceholder, wrapAsDocument, wrapInPage } from "../obsidian.js";
import { i18nOf } from "../i18n/server.js";

/** A record id from the path; anything but a positive integer names nothing. */
function idParam(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

/** The handout path of group `group` of the offline test `id`, resolving; otherwise not found. */
function teacherHandout(db, id, group) {
  return handoutOfTest(db, idParam(id), group);
}

/** The test row with the id `testId` and the resolving path of its handout `group`; otherwise not found. */
function handoutOfTest(db, testId, group) {
  const test = db.prepare("SELECT * FROM test WHERE id = ?").get(testId);
  const corpusPath = !test || test.kind !== "offline" ? null : group === "A" ? test.handout_a : group === "B" ? test.handout_b : null;
  if (!handoutResolves(corpusPath)) throw new NotFoundError("exam.errors.handouts.none");
  return { test, path: corpusPath };
}

/** The title of a handout's preview or solution: with its group, or for a homework's, which has none, without. */
function viewTitle(t, { name, group, homework = false, solution }) {
  if (homework) return solution ? t("exam.homework.handout.solutionTitle", { name }) : t("exam.homework.handout.previewTitle", { name });
  return solution ? t("exam.handouts.solutionTitle", { name, group }) : t("exam.handouts.previewTitle", { name, group });
}

export function registerHandoutRoutes(router, { db, handle, startPage, renderHandout }) {
  // The id of a record of `kind` from the path, refused as missing outside the request's scope.
  const seen = async (req, kind, value) => visibleRecord(db, await classScope(db, req), kind, idParam(value));

  /**
   * Renders a handout, a file that could not be read answered as not found:
   * it was removed between the check and the read.
   */
  const rendered = async (corpusPath, req, options) => {
    try {
      return await renderHandout(corpusPath, req, options);
    } catch (error) {
      if (error?.code === "ENOENT") throw new NotFoundError("exam.errors.handouts.none");
      throw error;
    }
  };

  // The participant's handout, while their sitting is open and they are
  // marked present: the file of their group, rendered for them as a student
  // with the public variant shown and the private variant and the optional blocks hidden. Its element replaces the content with a
  // notice when the sitting leaves their open tests (design D6).
  router.get(
    "/my/sittings/:id/handout",
    (req, res, next) => (identityOf(req) ? next() : next("router")),
    handle(async (req, res) => {
      const sittingId = idParam(req.params.id);
      const handout = servableHandout(db, identityOf(req), sittingId);
      if (!handout) throw new NotFoundError("exam.errors.handouts.none");
      const html = await rendered(handout.path, req, { variantPrivate: false, optional: false, vars: variablesFor(db, handout.testId, sittingId) });
      const { t } = await i18nOf(req);
      const body = `
        ${embedPlaceholder("handout-watch", { sitting: String(sittingId) }, "")}
        <div class="sl-exam-handout" data-sitting="${sittingId}">${html}</div>`;
      res.send(await wrapInPage(body, startPage(), req, { title: t("exam.handouts.pageTitle", { name: handout.name }), crumbs: myCrumbs(t) }));
    })
  );

  // The teacher's preview: exactly what a participant of that group is shown.
  router.get(
    "/tests/:id/handouts/:group/preview",
    teacherPage,
    handle(async (req, res) => {
      const { test, path: corpusPath } = teacherHandout(db, String(await seen(req, "test", req.params.id)), req.params.group);
      const html = await rendered(corpusPath, req, { variantPrivate: false, optional: false, vars: variablesFor(db, test.id) });
      const { t } = await i18nOf(req);
      const body = `<div class="sl-exam-handout">${html}</div>`;
      res.send(await wrapInPage(body, startPage(), req, { title: t("exam.handouts.previewTitle", { name: test.name, group: req.params.group }), crumbs: moduleCrumbs(t) }));
    })
  );

  // The solution page: the handout as a page of running text with its private
  // variant and optional blocks shown and its public variant hidden, no student's
  // name and no result in it. A handout is prose, not slides, so it is no deck.
  router.get(
    "/tests/:id/handouts/:group/solution",
    teacherPage,
    handle(async (req, res) => {
      const { test, path: corpusPath } = teacherHandout(db, String(await seen(req, "test", req.params.id)), req.params.group);
      const html = await rendered(corpusPath, req, { variantPrivate: true, optional: true, vars: variablesFor(db, test.id) });
      const { t } = await i18nOf(req);
      const body = `<div class="sl-exam-handout sl-exam-handout-solution-page">${html}</div>`;
      res.send(await wrapInPage(body, startPage(), req, { title: t("exam.handouts.solutionTitle", { name: test.name, group: req.params.group }), crumbs: moduleCrumbs(t) }));
    })
  );

  /**
   * A printed handout or solution (print-offline-handout design D1, D2): what
   * the preview or the solution page shows, its variables filled, wrapped as
   * the print view with no top bar and no navigation. `sitting` is the sitting
   * whose date `DATE` is, or undefined for the test's page, which takes the
   * preview's. Refused, naming them, while one of the handout's variables has
   * no value; the solution's print of a handout without a solution is not found.
   */
  const printed = async (req, res, { test, corpusPath, group, sitting, solution }) =>
    printedSource(req, res, {
      corpusPath,
      name: test.name,
      group,
      blockers: () => printBlockers(db, test, group, sitting),
      vars: () => variablesFor(db, test.id, sitting?.id ?? null),
      missingKey: "exam.errors.handouts.printVariablesMissing",
      solution,
    });

  /**
   * A printed handout of any handout source (`exam-handout`,
   * `project-handout`, project-handouts design D3): an offline test's group
   * or a project's handout, each naming its file, its title's name and
   * group, what keeps it from being printed and the values it is filled with.
   */
  const printedSource = async (req, res, { corpusPath, name, group, blockers, vars, missingKey, solution, homework = false }) => {
    if (solution && !hasSolution(corpusPath)) throw new NotFoundError("exam.errors.handouts.none");
    const names = blockers();
    if (names.length > 0) throw new ConflictError(missingKey, { names: names.join(", ") });
    const html = await rendered(corpusPath, req, { variantPrivate: solution, optional: solution, vars: vars() });
    const { t } = await i18nOf(req);
    const title = viewTitle(t, { name, group, homework, solution });
    const body = `<div class="sl-exam-handout${solution ? " sl-exam-handout-solution-page" : ""}">${html}</div>`;
    res.send(await wrapAsDocument(body, req, { title }));
  };

  /**
   * A teacher's view of a project's handout - preview, solution page and
   * their prints - with the project's variables, rendered as an offline
   * test's handout is (`project-handout`).
   */
  const projectView = async (req, res, { project, handout, solution, print }) => {
    // REPO_LINK of this handout's group (submission-groups D8).
    const vars = () => projectVariablesFor(db, project.id, handout.position);
    if (print) {
      await printedSource(req, res, {
        corpusPath: handout.path,
        name: project.name,
        group: handout.group,
        blockers: () => projectPrintBlockers(db, project.id, handout.position),
        vars,
        missingKey: "exam.errors.projects.printVariablesMissing",
        solution,
      });
      return;
    }
    if (solution && !hasSolution(handout.path)) throw new NotFoundError("exam.errors.handouts.none");
    const html = await rendered(handout.path, req, { variantPrivate: solution, optional: solution, vars: vars() });
    const { t } = await i18nOf(req);
    const params = { name: project.name, group: handout.group };
    const title = solution ? t("exam.handouts.solutionTitle", params) : t("exam.handouts.previewTitle", params);
    const body = `<div class="sl-exam-handout${solution ? " sl-exam-handout-solution-page" : ""}">${html}</div>`;
    res.send(await wrapInPage(body, startPage(), req, { title, crumbs: moduleCrumbs(t) }));
  };

  /** The sitting `id` of an offline test, its test and the resolving path of the handout `group`; otherwise not found. */
  const sittingHandout = (id, group) => {
    const sitting = db.prepare("SELECT * FROM sitting WHERE id = ?").get(idParam(id));
    if (!sitting) throw new NotFoundError("exam.errors.tests.noSitting");
    return { sitting, ...handoutOfTest(db, sitting.test_id, group) };
  };

  for (const solution of [false, true]) {
    const suffix = solution ? "solution/print" : "print";
    // From the test's page: DATE as in the preview.
    router.get(
      `/tests/:id/handouts/:group/${suffix}`,
      teacherPage,
      handle(async (req, res) => {
        const { test, path: corpusPath } = teacherHandout(db, String(await seen(req, "test", req.params.id)), req.params.group);
        await printed(req, res, { test, corpusPath, group: req.params.group, sitting: undefined, solution });
      })
    );
    // From a sitting's page: DATE of that sitting, so a make-up prints its own day.
    router.get(
      `/sittings/:id/handouts/:group/${suffix}`,
      teacherPage,
      handle(async (req, res) => {
        const { sitting, test, path: corpusPath } = sittingHandout(String(await seen(req, "sitting", req.params.id)), req.params.group);
        await printed(req, res, { test, corpusPath, group: req.params.group, sitting, solution });
      })
    );
  }

  /** The project `id` and its resolving handout at `position`; otherwise not found. */
  const projectHandout = (id, position) => {
    const project = getProject(db, id);
    const number = typeof position === "string" && /^([1-9]|10)$/.test(position) ? Number(position) : null;
    const handout = project.handouts.find((candidate) => candidate.position === number);
    if (!handout || !handout.resolves) throw new NotFoundError("exam.errors.handouts.none");
    return { project, handout };
  };

  // A project's handouts for its teachers (`project-handout`): the preview,
  // the solution page and both prints, at any state of the project. A column
  // of another kind is answered like one without a handout.
  for (const [suffix, view] of [
    ["preview", { solution: false, print: false }],
    ["solution", { solution: true, print: false }],
    ["print", { solution: false, print: true }],
    ["solution/print", { solution: true, print: true }],
  ]) {
    router.get(
      `/projects/:id/handouts/:position/${suffix}`,
      teacherPage,
      handle(async (req, res) => {
        const id = await seen(req, "assessment", req.params.id);
        const column = db.prepare("SELECT kind FROM assessment WHERE id = ?").get(id);
        if (column?.kind !== "project") throw new NotFoundError("exam.errors.handouts.none");
        await projectView(req, res, { ...projectHandout(id, req.params.position), ...view });
      })
    );
  }

  // A student's handout of a running project (`project-handout`, design
  // D4): the file of their group, rendered for them as a student with the
  // public variant shown and the private variant and the optional blocks
  // hidden, authorized by `servableProjectHandout` alone. Its element blanks
  // the page soon after the project ends (design D5).
  router.get(
    "/my/projects/:id/handout",
    (req, res, next) => (identityOf(req) ? next() : next("router")),
    handle(async (req, res) => {
      const projectId = idParam(req.params.id);
      const handout = servableProjectHandout(db, identityOf(req), projectId);
      if (!handout) throw new NotFoundError("exam.errors.handouts.none");
      // Their group's own accept link, never another group's (submission-groups D8).
      const html = await rendered(handout.path, req, { variantPrivate: false, optional: false, vars: projectVariablesFor(db, projectId, handout.group) });
      const { t } = await i18nOf(req);
      const body = `
        ${embedPlaceholder("handout-watch", { project: String(projectId) }, "")}
        <div class="sl-exam-handout" data-project="${projectId}">${html}</div>`;
      res.send(await wrapInPage(body, startPage(), req, { title: t("exam.handouts.pageTitle", { name: handout.name }), crumbs: myCrumbs(t) }));
    })
  );

  // A homework's handout for its teachers (`homework-handout`, design D4):
  // the preview, the solution page and both prints, before the visible-from
  // date too. A column of another kind, or a homework whose handout does not
  // resolve, is answered like one without a handout.
  for (const [suffix, view] of [
    ["preview", { solution: false, print: false }],
    ["solution", { solution: true, print: false }],
    ["print", { solution: false, print: true }],
    ["solution/print", { solution: true, print: true }],
  ]) {
    router.get(
      `/homework/:id/handout/${suffix}`,
      teacherPage,
      handle(async (req, res) => {
        const id = await seen(req, "assessment", req.params.id);
        const column = db.prepare("SELECT name, kind FROM assessment WHERE id = ?").get(id);
        if (column?.kind !== "homework") throw new NotFoundError("exam.errors.handouts.none");
        const handout = getHomeworkHandout(db, id);
        if (!handout.resolves) throw new NotFoundError("exam.errors.handouts.none");
        const vars = () => homeworkVariablesFor(db, id);
        if (view.print) {
          await printedSource(req, res, {
            corpusPath: handout.path,
            name: column.name,
            group: "",
            blockers: () => homeworkPrintBlockers(db, id),
            vars,
            missingKey: "exam.errors.homework.printVariablesMissing",
            solution: view.solution,
            homework: true,
          });
          return;
        }
        if (view.solution && !handout.hasSolution) throw new NotFoundError("exam.errors.handouts.none");
        const html = await rendered(handout.path, req, { variantPrivate: view.solution, optional: view.solution, vars: vars() });
        const { t } = await i18nOf(req);
        const title = viewTitle(t, { name: column.name, homework: true, solution: view.solution });
        const body = `<div class="sl-exam-handout${view.solution ? " sl-exam-handout-solution-page" : ""}">${html}</div>`;
        res.send(await wrapInPage(body, startPage(), req, { title, crumbs: moduleCrumbs(t) }));
      })
    );
  }

  // A student's handout of a homework (`homework-handout`, design D4): the
  // file rendered for them as a student with the public variant shown and the
  // private variant and the optional blocks hidden, authorized by
  // `servableHomeworkHandout` alone. No watch element: only closing the year
  // ends it.
  router.get(
    "/my/homework/:id/handout",
    (req, res, next) => (identityOf(req) ? next() : next("router")),
    handle(async (req, res) => {
      const homeworkId = idParam(req.params.id);
      const handout = servableHomeworkHandout(db, identityOf(req), homeworkId);
      if (!handout) throw new NotFoundError("exam.errors.handouts.none");
      const html = await rendered(handout.path, req, { variantPrivate: false, optional: false, vars: homeworkVariablesFor(db, homeworkId) });
      const { t } = await i18nOf(req);
      const body = `<div class="sl-exam-handout" data-homework="${homeworkId}">${html}</div>`;
      res.send(await wrapInPage(body, startPage(), req, { title: t("exam.handouts.pageTitle", { name: handout.name }), crumbs: myCrumbs(t) }));
    })
  );

  // Every Markdown file of the corpus for the picker, each flagged when the
  // course's class can read it already (design D5).
  router.get(
    "/api/courses/:id/handout-files",
    requireTeacher,
    handle(async (req, res) => {
      const course = getCourse(db, await seen(req, "course", req.params.id));
      res.json({ files: corpusFiles(course.className) });
    })
  );
}
