// Every teacher-facing page of the exam module, at 1440 and 390 px, and the
// interaction states worth a look. `filter` limits the run to matching names.
import fs from "node:fs";
import path from "node:path";

export default async function shots(ctx, { filter = process.env.SHOTS_FILTER ? new RegExp(process.env.SHOTS_FILTER) : null, fresh = false } = {}) {
  const lib = await import(fresh ? `./lib.mjs?v=${Date.now()}` : "./lib.mjs");
  const { both, state, open, snap, clickNth, sleep, desktop, mobile, api } = lib;
  const { ids, teacher, admin } = ctx;
  const wants = (name) => filter === null || filter.test(name);
  const page2 = async (session, name, route, note) => {
    if (wants(name)) await both(ctx, session, name, route, note).catch((error) => ctx.log("FAILED", name, String(error.message).slice(0, 200)));
  };
  const st = async (session, name, route, note, act, options) => {
    if (wants(name)) await state(ctx, session, name, route, note, act, options).catch((error) => ctx.log("FAILED", name, String(error.message).slice(0, 200)));
  };
  // The focused cell brought back into the middle, once its popover is open.
  const recenter = async (page, selector = null) => {
    await sleep(500);
    await page.evaluate((selector) => {
      const cell = selector ? document.querySelector(selector) : document.activeElement;
      if (!cell) return;
      cell.scrollIntoView({ block: "center", inline: "nearest" });
      // Out from under the sticky columns, as a teacher would scroll the sheet by hand.
      const scroller = cell.closest(".sl-exam-sheet-frame, .sl-exam-scroll");
      const sticky = [...cell.closest("table").querySelectorAll("thead tr:first-child th")].filter((th) => getComputedStyle(th).position === "sticky");
      const edge = Math.max(0, ...sticky.map((th) => th.getBoundingClientRect().right));
      if (scroller) scroller.scrollLeft += cell.getBoundingClientRect().left - (edge + 60);
    }, selector);
    await sleep(300);
  };
  const c = ids.courses;
  const t = ids.tests;
  const s = ids.sittings;
  const gradebook = `/exam/courses/${c.wmc}/gradebook`;
  const reviewAttempt = ids.reviewAttempt ?? 8;

  // ------------------------------------------------------------ whole pages
  await page2(teacher, "home-teacher", "/exam/", "home: classes and courses of the current year, teacher (entered in 2 of 3 classes)");
  await page2(admin, "home-admin", "/exam/", "home as admin: all classes with their teachers");
  await page2(teacher, "class-4ahif", `/exam/classes/${ids.classes.k4a}`, "class page: roster of 22, courses");
  await page2(admin, "class-4ahif-admin", `/exam/classes/${ids.classes.k4a}`, "class page as admin: teachers, rename/delete");
  await page2(teacher, "class-3bhif", `/exam/classes/${ids.classes.k3b}`, "class page: small class, one course");
  await page2(teacher, "course-wmc-config", `/exam/courses/${c.wmc}`, "course page: language, config sheet (weights), year grade, timetable");
  await page2(teacher, "scale-wmc", `/exam/scale?course=${c.wmc}`, "grading scale of the course");
  await page2(teacher, "gradebook-wmc-winter", gradebook, "gradebook sheet, winter semester, 22 students x 15 columns");
  await page2(teacher, "gradebook-wmc-year", `${gradebook}?semester=year`, "gradebook sheet, whole year");
  await page2(teacher, "gradebook-pos-winter", `/exam/courses/${c.pos}/gradebook`, "gradebook of a second course with fewer columns");
  await page2(teacher, "gradebook-3bhif-empty", `/exam/courses/${c.wmc3}/gradebook`, "gradebook of a course at its start: one column, no results");
  await page2(teacher, "student-record-weak", `/exam/courses/${c.wmc}/students/tobias.hofer`, "one student's record: failing, notes, feedback");
  await page2(teacher, "student-record-good", `/exam/courses/${c.wmc}/students/anna.berger`, "one student's record: good");
  await page2(teacher, "attempt-review", `/exam/courses/${c.wmc}/students/tobias.hofer/attempts/${reviewAttempt}`, "teacher's review of a submitted online attempt");
  await page2(teacher, "tests-all", "/exam/tests", "tests list of the school year (no class chosen)");
  await page2(teacher, "tests-course-wmc", `/exam/tests?course=${c.wmc}`, "tests list with the course chosen in the bar");
  await page2(teacher, "test-draft", `/exam/tests/${t.draft}`, "online test, draft: questions, no sitting, schedule form");
  await page2(teacher, "test-planned", `/exam/tests/${t.planned}`, "online test with a sitting scheduled for next Monday");
  await page2(teacher, "test-open", `/exam/tests/${t.open}`, "online test whose sitting is open right now");
  await page2(teacher, "test-finished", `/exam/tests/${t.finished}`, "online test, finished: 20 of 22 submitted");
  await page2(teacher, "test-paper-running", `/exam/tests/${t.paper}`, "offline test on paper from the pool, sitting running: correction table");
  if (t.posOffline) await page2(teacher, "test-offline-handouts", `/exam/tests/${t.posOffline}`, "offline test with handouts A/B and a variable, sitting planned");
  await page2(teacher, "test-preview", `/exam/tests/${t.draft}/preview`, "preview: the test as a student sees it (start screen)");
  await page2(teacher, "test-solution", `/exam/tests/${t.finished}/solution`, "solution on the board, with the share of correct answers");
  await page2(teacher, "live-open", `/exam/sittings/${s.open}/live`, "live view of the open sitting: 5 submitted, 10 writing, 7 not started");
  await page2(teacher, "live-finished", `/exam/sittings/${s.finished}/live`, "live view of a sitting that is over");
  await page2(teacher, "live-planned", `/exam/sittings/${s.planned}/live`, "live view of a sitting not yet open");
  await page2(teacher, "live-offline-attendance", `/exam/sittings/${s.paper}/live`, "attendance page of a running offline sitting");
  await page2(teacher, "screen-open", `/exam/sittings/${s.open}/screen`, "class screen (projector) of the open sitting");
  await page2(teacher, "screen-offline", `/exam/sittings/${s.paper}/screen`, "class screen of the running offline sitting");
  await page2(teacher, "pool", "/exam/pool", "question pool: category tree, 22 questions");
  await page2(teacher, "pool-select-for-test", `/exam/pool?course=${c.wmc}`, "pool as reached by 'New test': choosing questions for a test of the course");
  await page2(teacher, "question-edit-image", `/exam/pool/questions/${ids.questions.withImage}`, "question editor: a question with an image");
  await page2(teacher, "question-edit-multi", `/exam/pool/questions/${ids.questions.multi}`, "question editor: several correct answers");
  await page2(teacher, "question-new", "/exam/pool/questions/new", "question editor: new question");
  await page2(teacher, "pool-categories", "/exam/pool/categories", "/exam/pool/categories (lands on the pool page)");
  await page2(teacher, "pool-import", "/exam/pool/import", "import questions from a file");
  await page2(teacher, "photos-teacher", "/exam/photos", "photos as the demo teacher (does not hold student-images)");
  await page2(admin, "photos-admin", "/exam/photos", "student photos as admin");
  await page2(teacher, "seating-4ahif", `/exam/classes/${ids.classes.k4a}/seating`, "seating plan: 20 benches, 19 seated, 3 without a seat");
  await page2(teacher, "seating-3bhif-none", `/exam/classes/${ids.classes.k3b}/seating`, "seating page of a class without a plan");
  await page2(teacher, "project-running", `/exam/projects/${ids.columns.project}`, "project: 3 handouts, groups, running");
  if (ids.columns.project2) await page2(teacher, "project-not-started", `/exam/projects/${ids.columns.project2}`, "project before its start");
  await page2(admin, "gradebook-admin-photos", gradebook, "gradebook as admin, who holds student-images: photos beside the names");
  await page2(admin, "live-open-admin-photos", `/exam/sittings/${s.open}/live`, "live view as admin: photos beside the names");
  await page2(admin, "seating-admin-photos", `/exam/classes/${ids.classes.k4a}/seating`, "seating plan as admin: photos on the seats");
  await page2(admin, "admin-attachments", "/admin/attachments", "admin: unreferenced attachments");
  await page2(admin, "admin-directory", "/admin/directory", "admin: directory status");
  await page2(admin, "admin-references", "/admin/references", "admin: references that resolve to nothing");

  // ---------------------------------------- the fold, and the sheet's width
  await st(teacher, "d-gradebook-fold", gradebook, "gradebook above the fold at 1440x900, as it opens", async () => {});
  await st(teacher, "d-gradebook-scrolled-right", gradebook, "gradebook, sheet scrolled to its right end", async (page) => {
    await page.evaluate(() => {
      const table = document.querySelector("#markdown-content table");
      let scroller = table?.parentElement;
      while (scroller && scroller.scrollWidth <= scroller.clientWidth) scroller = scroller.parentElement;
      table?.scrollIntoView({ block: "start" });
      if (scroller) scroller.scrollLeft = scroller.scrollWidth;
      window.scrollBy(0, 200);
    });
  });
  await st(teacher, "d-gradebook-nav-closed", gradebook, "gradebook with the site navigation closed (burger)", async (page) => {
    await clickNth(page, "button.topbar-burger");
    await page.evaluate(() => document.querySelector("#markdown-content table")?.scrollIntoView({ block: "start" }));
  });
  if (wants("d-gradebook-nav-closed")) await clickNth(teacher.page, "button.topbar-burger").catch(() => {});
  await st(teacher, "m-gradebook-fold", gradebook, "gradebook at 390x844, as it opens", async () => {}, { viewport: mobile });
  await st(teacher, "m-gradebook-sheet", gradebook, "gradebook at 390x844, scrolled to the sheet", async (page) => {
    await page.evaluate(() => document.querySelector("#markdown-content table")?.scrollIntoView({ block: "start" }));
  }, { viewport: mobile });
  await st(teacher, "m-live-fold", `/exam/sittings/${s.open}/live`, "live view at 390x844, as it opens", async () => {}, { viewport: mobile });
  await st(teacher, "m-nav-open", "/exam/tests", "390 px with the site navigation opened (burger)", async (page) => {
    await clickNth(page, "button.topbar-burger");
  }, { viewport: mobile });
  if (wants("m-nav-open")) await clickNth(teacher.page, "button.topbar-burger").catch(() => {});
  await st(teacher, "d-live-fold", `/exam/sittings/${s.open}/live`, "live view above the fold at 1440x900", async () => {});

  // ------------------------------------------------------ interaction states
  await st(admin, "d-dialog-new-class", "/exam/", "bar: '+' beside Class (admin) - new class dialog", (page) => clickNth(page, 'button[data-create="class"]'));
  await st(teacher, "d-dialog-new-year", "/exam/", "bar: '+' beside Year - new school year dialog", (page) => clickNth(page, 'button[data-create="year"]'));
  await st(teacher, "d-dialog-new-course", `/exam/classes/${ids.classes.k4a}`, "bar: '+' beside Course - new course dialog", (page) => clickNth(page, 'button[data-create="course"]'));
  await st(teacher, "d-class-add-course-inline", `/exam/classes/${ids.classes.k4a}`, "class page: '+ Course' at the end of the page", (page) => clickNth(page, ".sl-exam-course-add"));
  await st(teacher, "d-class-directory-search", `/exam/classes/${ids.classes.k4a}`, "class page: searching the directory for 'stu'", async (page) => {
    const field = await page.$('input[aria-label="Search the whole directory"]');
    await field.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await field.type("stu");
    await page.keyboard.press("Enter");
    await sleep(1500);
  });
  await st(teacher, "d-gradebook-add-column", gradebook, "gradebook: '+' in the Homework category header - new column", async (page) => {
    await clickNth(page, 'button.sl-exam-add[title*="Homework"]', 0);
  });
  await st(teacher, "d-gradebook-column-edit", gradebook, "gradebook: click on a column header (1. Test HTTP) - column editor", (page) => clickNth(page, "button.sl-exam-column-edit", 0));
  await st(teacher, "d-gradebook-column-edit-homework", gradebook, "gradebook: click on a homework column header (HÜ 3, with handout)", (page) => clickNth(page, "button.sl-exam-column-edit", 0, { text: "25.11." }));
  await st(teacher, "d-gradebook-cell-open", gradebook, "gradebook: cursor in a noted result cell - its note's popover beside it", async (page) => {
    await clickNth(page, 'input.sl-exam-cell[aria-label="Hofer Tobias – 1. Test HTTP"]');
    await recenter(page);
  });
  await st(teacher, "d-gradebook-cell-note-typing", gradebook, "gradebook: right arrow at a result's end - the note's popover, typing in it", async (page) => {
    await clickNth(page, 'input.sl-exam-cell[aria-label="Huber Emma – 1. Test HTTP"]');
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.type("Aufgabe 2 nur teilweise");
    await recenter(page, 'input.sl-exam-cell[aria-label="Huber Emma – 1. Test HTTP"]');
  });
  await st(teacher, "d-gradebook-cell-invalid", gradebook, "gradebook: an out-of-range value typed into a cell (99 of 48)", async (page) => {
    await clickNth(page, 'input.sl-exam-cell[aria-label="Haas Marie – 1. Test HTTP"]');
    await page.keyboard.type("99");
    await page.keyboard.press("Tab");
    await sleep(1200);
    await recenter(page, 'input.sl-exam-cell[aria-label="Haas Marie – 1. Test HTTP"]');
  });
  await st(teacher, "d-gradebook-semester-notes", gradebook, "gradebook: a student's grade cell chosen - proposal, override, private note and feedback", (page) => clickNth(page, "button.sl-exam-grade-button", 7));
  await st(teacher, "d-gradebook-note-mark", gradebook, "gradebook: click on a cell's note corner", (page) => clickNth(page, "button.sl-exam-note-mark", 0));
  await st(teacher, "d-gradebook-evaluation", gradebook, "gradebook: evaluation icon of the finished online test's column", (page) => clickNth(page, "button.sl-exam-column-evaluation", 0));
  await st(teacher, "d-gradebook-project-edit", gradebook, "gradebook: click on the project's header", (page) => clickNth(page, "button.sl-exam-project-edit", 0));
  await st(teacher, "d-gradebook-override-select", gradebook, "gradebook: the overridden grade cell (Wagner Nina) opened - its override chosen", (page) =>
    clickNth(page, 'tr[data-student="nina.wagner"] button.sl-exam-grade-button', 0)
  );
  await st(teacher, "d-gradebook-release-list", gradebook, "gradebook: the release notice above the sheet opened - one line per hidden column", (page) =>
    clickNth(page, "button.sl-exam-release-summary-toggle", 0)
  );
  await st(teacher, "d-bar-gradebook-menu", gradebook, "bar: the selects (year, class, course, gradebook) - course select focused", async (page) => {
    await page.focus('select[data-position="course"]');
  });
  await st(teacher, "d-tests-new-offline", "/exam/tests", "tests: 'New offline test' form opened (4AHIF WMC)", (page) => clickNth(page, ".sl-exam-tests-new-offline", 2));
  await st(teacher, "d-tests-new-project", "/exam/tests", "tests: 'New project' form opened", (page) => clickNth(page, ".sl-exam-tests-new-project", 0));
  await st(teacher, "d-pool-new-test-selected", `/exam/pool?course=${c.wmc}`, "new online test: four questions ticked in the pool", async (page) => {
    for (const index of [0, 3, 5, 8]) await clickNth(page, ".sl-exam-pool-name", index);
    await page.evaluate(() => window.scrollTo(0, 0));
  });
  await st(teacher, "d-test-draft-schedule-datepicker", `/exam/tests/${t.draft}`, "draft test: schedule form with the calendar opened", async (page) => {
    await clickNth(page, ".sl-date-input-toggle", 0);
  });
  for (const [prefix, viewport] of [["d", desktop], ["m", mobile]]) {
    await st(teacher, `${prefix}-test-draft-schedule-periods`, `/exam/tests/${t.draft}`, "draft test: schedule form with the day's timetable opened at the lesson", (page) => clickNth(page, ".sl-exam-period-toggle", 0), { viewport });
  }
  await st(teacher, "d-test-draft-schedule-clock-periods", `/exam/tests/${t.draft}`, "draft test: exact times with the periods opened beside the start time", async (page) => {
    await clickNth(page, ".sl-exam-sitting-mode", 0);
    await clickNth(page, ".sl-exam-period-picker > button", 0);
  });
  await st(teacher, "m-test-draft-schedule-datepicker", `/exam/tests/${t.draft}`, "draft test at 390 px: the calendar opened", (page) => clickNth(page, ".sl-date-input-toggle", 0), { viewport: mobile });
  await st(teacher, "d-test-planned-sitting-edit", `/exam/tests/${t.planned}`, "planned test: 'Change' on the sitting", (page) => clickNth(page, ".sl-exam-sitting-edit", 0));
  await st(teacher, "d-test-menu", `/exam/tests/${t.finished}`, "finished test: its '⋯' menu opened", (page) => clickNth(page, ".sl-exam-test-menu", 0));
  await st(teacher, "d-test-copy", `/exam/tests/${t.planned}`, "test: 'Copy to a course' opened", async (page) => {
    await clickNth(page, ".sl-exam-test-menu", 0);
    await clickNth(page, ".sl-exam-menu .sl-exam-test-copy", 0);
  });
  await st(teacher, "d-test-makeup", `/exam/tests/${t.finished}`, "finished test: 'Plan make-up' opened", (page) => clickNth(page, ".sl-exam-sitting-plan-makeup, .sl-exam-sitting-makeup", 0));
  await st(teacher, "d-test-evaluation", `/exam/tests/${t.finished}`, "finished test: 'Evaluation' dialog", (page) => clickNth(page, ".sl-exam-test-evaluation", 0));
  await st(teacher, "d-test-discard-confirm", `/exam/tests/${t.finished}`, "finished test: 'Discard test' pressed (confirmation, not confirmed)", async (page) => {
    page.once("dialog", (dialog) => dialog.dismiss().catch(() => {}));
    await clickNth(page, ".sl-exam-test-menu", 0);
    await clickNth(page, ".sl-exam-menu .sl-exam-test-discard", 0);
  });
  await st(teacher, "d-live-plan-mode", `/exam/sittings/${s.open}/live`, "live view: 'Plan' mode (seating plan with states)", (page) => clickNth(page, '.sl-exam-live-mode[data-mode="plan"]'));
  if (wants("d-live-plan-mode")) await clickNth(teacher.page, '.sl-exam-live-mode[data-mode="list"]').catch(() => {});
  await st(admin, "d-live-plan-mode-admin-photos", `/exam/sittings/${s.open}/live`, "live view as admin in 'Plan' mode, with photos", (page) => clickNth(page, '.sl-exam-live-mode[data-mode="plan"]'));
  if (wants("d-live-plan-mode-admin-photos")) await clickNth(admin.page, '.sl-exam-live-mode[data-mode="list"]').catch(() => {});
  await st(teacher, "d-live-seating-dialog", `/exam/sittings/${s.open}/live`, "live view: 'Seating plan' button", (page) => clickNth(page, ".sl-exam-seating-button", 0));
  await st(teacher, "d-live-details", `/exam/sittings/${s.open}/live`, "live view: a row's 'Details' - every figure, the full browser string", async (page) => {
    await clickNth(page, ".sl-exam-live-menu", 0);
    await clickNth(page, ".sl-exam-menu .sl-exam-live-details-item", 0);
  });
  await st(teacher, "d-live-menu", `/exam/sittings/${s.open}/live`, "live view: a row's '⋯' menu", (page) => clickNth(page, ".sl-exam-live-menu", 0));
  await st(teacher, "d-live-note", `/exam/sittings/${s.open}/live`, "live view: a row's note mark - the note in its popover", (page) => clickNth(page, ".sl-exam-live-note-mark", 0));
  await st(teacher, "d-live-filter-flagged", `/exam/sittings/${s.open}/live`, "live view: the 'Flagged' chip chosen", (page) => clickNth(page, '.sl-exam-live-filter[data-filter="flagged"]', 0));
  await st(teacher, "d-live-extend-other", `/exam/sittings/${s.open}/live`, "live view: 'Other…' beside the extensions", (page) => clickNth(page, ".sl-exam-live-extend-other", 0));
  await st(teacher, "d-pool-tree-menu", "/exam/pool", "pool: '...' menu of a category", (page) => clickNth(page, ".sl-exam-tree-menu-button", 1));
  await st(teacher, "d-pool-question-expanded", "/exam/pool", "pool: a question's name clicked (preview in the list)", (page) => clickNth(page, ".sl-exam-pool-name", 0));
  await st(teacher, "d-pool-add-category", "/exam/pool", "pool: '+ Category'", (page) => clickNth(page, ".sl-exam-tree-add-top", 0));
  await st(teacher, "d-pool-search", "/exam/pool", "pool: search for 'promise' in category JavaScript", async (page) => {
    await clickNth(page, '.sl-exam-pool-category[data-category="5"]');
    await page.type(".sl-exam-pool-search", "promise");
    await sleep(900);
  });
  // question-pool-and-editor: the switch, the preview over the list at 1100 px, and the editor's one toolbar.
  await st(teacher, "d-pool-chosen-view", `/exam/pool?course=${c.wmc}`, "pool: four questions chosen, the switch on 'Chosen (4)'", async (page) => {
    for (const index of [0, 3, 5, 8]) await clickNth(page, ".sl-exam-pool-box", index);
    await clickNth(page, '.sl-exam-pool-view button[data-view="chosen"]', 0);
    await sleep(600);
  });
  await st(teacher, "d-pool-1100-preview", "/exam/pool", "pool at 1100 px: a question's preview over the list", (page) => clickNth(page, ".sl-exam-pool-name", 0), { viewport: { width: 1100, height: 900, deviceScaleFactor: 1 } });
  await st(teacher, "d-pool-1100-course", `/exam/pool?course=${c.wmc}`, "pool at 1100 px with a course: two rows clicked - chosen, no preview", async (page) => {
    for (const index of [0, 2]) await clickNth(page, ".sl-exam-pool-line2", index);
  }, { viewport: { width: 1100, height: 900, deviceScaleFactor: 1 } });
  await st(teacher, "m-pool-preview", "/exam/pool", "pool at 390 px: a question's preview over the whole width", (page) => clickNth(page, ".sl-exam-pool-name", 0), { viewport: mobile });
  await st(teacher, "d-question-edit-toolbar", `/exam/pool/questions/${ids.questions.withImage}`, "question editor: the cursor in answer 2 (English) - one toolbar, above that field", async (page) => {
    await page.focus('.sl-exam-editor-answer[data-answer="2"] .sl-exam-editor-en .sl-rich-text-area');
    await page.evaluate(() => document.activeElement.scrollIntoView({ block: "center" }));
  });
  await st(teacher, "d-question-editor-validation", "/exam/pool/questions/new", "new question: 'Create question' pressed on the empty form", (page) => clickNth(page, "button.sl-exam-primary", 0));
  await st(teacher, "d-project-add-handout", `/exam/projects/${ids.columns.project2 ?? ids.columns.project}`, "project: 'Add handout' - the handout picker", (page) => clickNth(page, ".sl-exam-handout-add", 0));
  await st(teacher, "d-seating-add-bench", `/exam/classes/${ids.classes.k4a}/seating`, "seating plan: 'Add bench' pressed", (page) => clickNth(page, ".sl-exam-seating-add-bench", 0));
  await st(teacher, "d-settings-menu", "/exam/tests", "top bar: settings (gear) opened - theme, fonts, language, admin pages", (page) => clickNth(page, "#topbar button", 99).catch(async () => {
    const buttons = await page.$$("#topbar button");
    await buttons[buttons.length - 1].click();
  }));

  await st(teacher, "m-dialog-new-course", `/exam/classes/${ids.classes.k4a}`, "390 px: new course dialog", (page) => clickNth(page, 'button[data-create="course"]'), { viewport: mobile });
  await st(teacher, "m-gradebook-column-edit", gradebook, "390 px: column editor of a homework column", (page) => clickNth(page, "button.sl-exam-column-edit", 0, { text: "25.11." }), { viewport: mobile });
  await st(teacher, "m-gradebook-cell-open", gradebook, "390 px: cursor in a result cell", async (page) => {
    await clickNth(page, 'input.sl-exam-cell[aria-label="Hofer Tobias – 1. Test HTTP"]');
    await recenter(page);
  }, { viewport: mobile });
  await st(teacher, "m-live-plan-mode", `/exam/sittings/${s.open}/live`, "390 px: live view in 'Plan' mode", (page) => clickNth(page, '.sl-exam-live-mode[data-mode="plan"]'), { viewport: mobile });
  if (wants("m-live-plan-mode")) await clickNth(teacher.page, '.sl-exam-live-mode[data-mode="list"]').catch(() => {});
  await st(teacher, "m-test-draft-schedule", `/exam/tests/${t.draft}`, "390 px: draft test scrolled to the schedule form", async (page) => {
    await page.evaluate(() => document.querySelector(".sl-date-input-text")?.scrollIntoView({ block: "center" }));
  }, { viewport: mobile });
  await teacher.page.setViewport(desktop);

  // -------------------------------------------------------------- dark theme
  if (wants("dark") || wants("d-dark-gradebook-cell-open")) {
    try {
      await ctx.harness.setPreferences(teacher, { dm: 1 });
      for (const [name, route] of [
        ["dark-gradebook", gradebook],
        ["dark-tests", "/exam/tests"],
        ["dark-live-open", `/exam/sittings/${s.open}/live`],
        ["dark-test-open", `/exam/tests/${t.open}`],
        ["dark-pool", "/exam/pool"],
        ["dark-seating", `/exam/classes/${ids.classes.k4a}/seating`],
      ]) {
        if (wants(name) || wants("dark")) await both(ctx, teacher, name, route, "dark theme");
      }
      await state(ctx, teacher, "d-dark-gradebook-cell-open", gradebook, "dark theme: cursor in a result cell", async (page) => {
        await clickNth(page, 'input.sl-exam-cell[aria-label="Hofer Tobias – 1. Test HTTP"]');
        await recenter(page);
      });
      if (wants("dark")) await state(ctx, teacher, "d-dark-gradebook-column-edit", gradebook, "dark theme: column editor", (page) => clickNth(page, "button.sl-exam-column-edit", 0));
    } catch (error) {
      ctx.log("FAILED dark", String(error.message).slice(0, 300));
    } finally {
      await ctx.harness.setPreferences(teacher, {}).catch((error) => ctx.log("could not reset the preferences", String(error.message)));
    }
  }
  // ------------------------------------------------------- German interface
  if (wants("german")) {
    try {
      await ctx.harness.setPreferences(teacher, { lang: "de" });
      for (const [name, route] of [
        ["german-gradebook", gradebook],
        ["german-tests", "/exam/tests"],
        ["german-live-open", `/exam/sittings/${s.open}/live`],
        ["german-home", "/exam/"],
      ]) {
        await both(ctx, teacher, name, route, "German interface");
      }
    } catch (error) {
      ctx.log("FAILED german", String(error.message).slice(0, 300));
    } finally {
      await ctx.harness.setPreferences(teacher, {}).catch((error) => ctx.log("could not reset the preferences", String(error.message)));
    }
  }

  fs.writeFileSync(path.join(ctx.here, filter ? "shots-partial.json" : "shots.json"), JSON.stringify(ctx.shots ?? [], null, 2));
}
