// Measurements a picture does not settle. By default the live view and the
// test page (test-page-and-live-view): how many participants a teacher sees
// without scrolling, how high the head and a row are, and how high the test
// page's head and its sittings are. `PROBE=gradebook` measures the gradebook
// sheet instead: what the sticky header and the sticky columns cover once the
// page is scrolled or a cell far to the right takes the cursor.
import fs from "node:fs";
import path from "node:path";
async function gradebookProbe(ctx) {
  const { open, snap, sleep, desktop, mobile } = await import("./lib.mjs");
  const { ids, teacher } = ctx;
  const route = `/exam/courses/${ids.courses.wmc}/gradebook`;
  const measure = () =>
    teacher.page.evaluate(() => {
      const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { left: Math.round(b.left), right: Math.round(b.right), top: Math.round(b.top), bottom: Math.round(b.bottom) }; };
      const table = document.querySelector("#markdown-content table");
      let scroller = table.parentElement;
      while (scroller && !(scroller.scrollWidth > scroller.clientWidth + 1 && ["auto", "scroll"].includes(getComputedStyle(scroller).overflowX))) scroller = scroller.parentElement;
      const heads = [...table.querySelectorAll("thead tr:first-child th")];
      const active = document.activeElement;
      const sticky = heads.filter((th) => getComputedStyle(th).position === "sticky");
      return {
        viewport: [innerWidth, innerHeight],
        windowScroll: [Math.round(scrollX), Math.round(scrollY)],
        scroller: scroller ? { tag: `${scroller.tagName.toLowerCase()}.${scroller.className}`, clientWidth: scroller.clientWidth, scrollWidth: scroller.scrollWidth, scrollLeft: Math.round(scroller.scrollLeft), rect: r(scroller) } : null,
        tableWidth: Math.round(table.getBoundingClientRect().width),
        thead: r(table.tHead),
        theadPosition: getComputedStyle(table.tHead).position + "/" + getComputedStyle(heads[0]).position + " top=" + getComputedStyle(heads[0]).top,
        topbar: r(document.querySelector("#topbar")),
        bar: r(document.querySelector(".sl-exam-bar")),
        barPosition: getComputedStyle(document.querySelector(".sl-exam-bar")).position,
        stickyColumnsRight: Math.max(0, ...sticky.map((th) => th.getBoundingClientRect().right)),
        stickyColumnCount: sticky.length,
        active: active && active !== document.body ? { label: active.getAttribute("aria-label"), rect: r(active) } : null,
        title: r(document.querySelector("#markdown-content h1")),
        ...(() => {
          // What a teacher sees without scrolling: whole student rows below the header and above the screen's bottom, and whole result cells right of the sticky columns.
          const headBottom = Math.max(0, table.tHead.getBoundingClientRect().bottom);
          const view = scroller ? scroller.getBoundingClientRect() : { left: 0, right: innerWidth };
          const stickyCells = [...table.querySelectorAll("tbody tr:first-child > [data-sticky]")].filter((cell) => getComputedStyle(cell).position === "sticky");
          const stickyRight = Math.max(view.left, ...stickyCells.map((cell) => cell.getBoundingClientRect().right));
          const rows = [...table.querySelectorAll("tbody > tr[data-student]")].filter((tr) => { const b = tr.getBoundingClientRect(); return b.top >= headBottom - 1 && b.bottom <= innerHeight + 1; });
          const first = rows[0] ?? table.querySelector("tbody > tr[data-student]");
          const cols = first ? [...first.querySelectorAll(":scope > td[data-column]")].filter((td) => { const b = td.getBoundingClientRect(); return b.left >= stickyRight - 1 && b.right <= Math.min(view.right, innerWidth) + 1; }).length : 0;
          return { rowsVisible: rows.length, resultColumnsVisible: cols, theadHeight: Math.round(table.tHead.getBoundingClientRect().height), stickyCellsRight: Math.round(stickyRight) };
        })(),
      };
    });
  const out = {};
  for (const [name, viewport] of [["desktop", desktop], ["mobile", mobile]]) {
    await open(ctx, teacher, route, viewport);
    out[`${name}-at-load`] = await measure();
    // 1. The page scrolled down by 700 px: where the sheet's header is, against the two bars.
    await teacher.page.evaluate(() => window.scrollTo(0, 700));
    await sleep(400);
    out[`${name}-scrolled-700`] = await measure();
    await teacher.page.screenshot({ path: path.join(ctx.out, `${name === "desktop" ? "d" : "m"}-gradebook-scrolled-down.png`) });
    // 2. The cursor put into a cell of the last result column by the browser's own focus (no script scrolling).
    await teacher.page.evaluate(() => window.scrollTo(0, 0));
    await teacher.page.evaluate(() => {
      const cells = [...document.querySelectorAll('input.sl-exam-cell[aria-label^="Hofer Tobias"]')];
      cells[cells.length - 1].focus();
    });
    await sleep(900);
    out[`${name}-focus-last-column`] = await measure();
    await teacher.page.screenshot({ path: path.join(ctx.out, `${name === "desktop" ? "d" : "m"}-gradebook-focus-last-column.png`) });
    // 3. From there, Shift+Tab five times: the cursor walking left with the keyboard.
    for (let i = 0; i < 5; i++) {
      await teacher.page.keyboard.down("Shift");
      await teacher.page.keyboard.press("Tab");
      await teacher.page.keyboard.up("Shift");
      await sleep(250);
    }
    await sleep(600);
    out[`${name}-after-5-shift-tab`] = await measure();
    await teacher.page.screenshot({ path: path.join(ctx.out, `${name === "desktop" ? "d" : "m"}-gradebook-keyboard-walk-left.png`) });
  }
  await teacher.page.setViewport(desktop);
  return out;
}

/** The live view of the open sitting of 22 and the test pages, at 1440x900 and 390 px. */
async function liveProbe(ctx) {
  const { open, sleep, desktop, mobile } = await import("./lib.mjs");
  const { ids, teacher } = ctx;
  const measureLive = () =>
    teacher.page.evaluate(() => {
      const box = (el) => (el ? el.getBoundingClientRect() : null);
      const table = document.querySelector(".sl-exam-live-table");
      const head = document.querySelector(".sl-exam-live-head");
      const rows = [...(table?.querySelectorAll("tbody > tr[data-username]") ?? [])].filter((tr) => !tr.hidden && tr.getClientRects().length > 0);
      const theadBottom = table?.tHead && getComputedStyle(table.tHead).display !== "none" ? Math.max(0, box(table.tHead).bottom) : 0;
      const visible = rows.filter((tr) => { const b = box(tr); return b.top >= theadBottom - 1 && b.bottom <= innerHeight + 1; });
      const heights = rows.map((tr) => Math.round(box(tr).height)).sort((a, b) => a - b);
      return {
        viewport: [innerWidth, innerHeight],
        rows: rows.length,
        rowsVisible: visible.length,
        firstVisible: visible.slice(0, 4).map((tr) => `${tr.dataset.username}:${tr.dataset.status}${tr.dataset.now ? "+now" : ""}${tr.dataset.flag ? "+flag" : ""}`),
        headHeight: head ? Math.round(box(head).height) : null,
        headTop: head ? Math.round(box(head).top) : null,
        tableTop: table ? Math.round(box(table).top) : null,
        firstRowTop: rows[0] ? Math.round(box(rows[0]).top) : null,
        rowHeightMedian: heights.length ? heights[Math.floor(heights.length / 2)] : null,
        rowHeightMax: heights.length ? heights[heights.length - 1] : null,
        sidebarFolded: document.querySelector("#wrapper")?.classList.contains("sl-sidebar-folded") === true,
        // What makes a row as high as it is: each cell of the first row, and its tallest child.
        cells: rows[0]
          ? [...rows[0].children].map((td) => {
              const tallest = [...td.querySelectorAll("*")].sort((a, b) => box(b).height - box(a).height)[0];
              return `${td.className || td.tagName}:${Math.round(box(td).height)}/${tallest ? `${tallest.tagName.toLowerCase()}.${String(tallest.className?.baseVal ?? tallest.className).split(" ")[0]}=${Math.round(box(tallest).height)}` : "-"}`;
            })
          : [],
        person: (() => { const p = rows[0]?.querySelector(".sl-exam-person"); return p ? [...p.querySelectorAll("*")].map((el) => `${el.tagName.toLowerCase()}.${el.className}:${Math.round(box(el).height)}:${getComputedStyle(el).lineHeight}:${getComputedStyle(el).fontSize}`) : null; })(),
        theadHeight: table?.tHead ? Math.round(box(table.tHead).height) : null,
        theadTop: table?.tHead ? Math.round(box(table.tHead).top) : null,
        chipLine: (() => { const b = box(document.querySelector(".sl-exam-live-chip-line")); return b ? [Math.round(b.top), Math.round(b.height)] : null; })(),
      };
    });
  const measureTest = () =>
    teacher.page.evaluate(() => {
      const box = (el) => (el ? el.getBoundingClientRect() : null);
      const title = document.querySelector("#markdown-content h1");
      const sittings = document.querySelector(".sl-exam-test-sittings-section");
      const questions = [...document.querySelectorAll(".sl-exam-test h2")].find((h2) => !h2.closest(".sl-exam-test-sittings-section"));
      return {
        viewport: [innerWidth, innerHeight],
        titleTop: title ? Math.round(box(title).top) : null,
        // From the title to the sittings' heading: the head with everything above the sittings.
        headHeight: title && sittings ? Math.round(box(sittings).top - box(title).top) : null,
        sittingsTop: sittings ? Math.round(box(sittings).top) : null,
        sittingsHeight: sittings ? Math.round(box(sittings).height) : null,
        questionsTop: questions ? Math.round(box(questions).top) : null,
      };
    });
  const out = {};
  for (const [name, viewport] of [["desktop", desktop], ["mobile", mobile]]) {
    await open(ctx, teacher, `/exam/sittings/${ids.sittings.open}/live`, viewport);
    await sleep(800);
    out[`${name}-live-open`] = await measureLive();
    for (const test of ["draft", "finished", "open"]) {
      await open(ctx, teacher, `/exam/tests/${ids.tests[test]}`, viewport);
      out[`${name}-test-${test}`] = await measureTest();
    }
  }
  await teacher.page.setViewport(desktop);
  return out;
}

/**
 * The pool and the editor (question-pool-and-editor): how many questions the
 * list shows without scrolling and how high a row is, at 1440x900 without and
 * with a course, at 1100 px (also with a preview open) and at 390 px; and how
 * many formatting toolbars the editor of a question with four answers shows.
 */
async function poolProbe(ctx) {
  const { open, sleep, desktop, mobile } = await import("./lib.mjs");
  const { ids, teacher } = ctx;
  const page = teacher.page;
  const measurePool = () =>
    page.evaluate(() => {
      const box = (el) => (el ? el.getBoundingClientRect() : null);
      const table = document.querySelector(".sl-exam-pool-questions");
      const rows = [...(table?.querySelectorAll("tbody tr[data-question]") ?? [])];
      const frame = box(document.querySelector(".sl-exam-pool-scroll"));
      const headBottom = table?.tHead ? box(table.tHead).bottom : 0;
      const top = Math.max(headBottom, frame?.top ?? 0, 0);
      const bottom = Math.min(frame?.bottom ?? innerHeight, innerHeight);
      const visible = rows.filter((tr) => { const b = box(tr); return b.top >= top - 1 && b.bottom <= bottom + 1; });
      const heights = rows.map((tr) => Math.round(box(tr).height)).sort((a, b) => a - b);
      const cell = rows[0]?.querySelector("td:not(.sl-exam-pool-pick)");
      const preview = document.querySelector(".sl-exam-pool-preview");
      const previewBox = preview && !preview.hidden && getComputedStyle(preview).display !== "none" ? box(preview) : null;
      return {
        viewport: [innerWidth, innerHeight],
        sidebarFolded: document.querySelector("#wrapper")?.classList.contains("sl-sidebar-folded") === true,
        rows: rows.length,
        rowsVisible: visible.length,
        rowHeightMedian: heights.length ? heights[Math.floor(heights.length / 2)] : null,
        rowHeightMax: heights.length ? heights[heights.length - 1] : null,
        lineHeight: cell ? parseFloat(getComputedStyle(cell).lineHeight) || null : null,
        listTop: frame ? Math.round(frame.top) : null,
        listWidth: table ? Math.round(box(document.querySelector(".sl-exam-pool-list")).width) : null,
        preview: previewBox ? { left: Math.round(previewBox.left), width: Math.round(previewBox.width), position: getComputedStyle(preview).position } : null,
      };
    });
  const out = {};
  for (const [name, route] of [["no-course", "/exam/pool"], ["course", `/exam/pool?course=${ids.courses.wmc}`]]) {
    await open(ctx, teacher, route, desktop);
    out[`desktop-${name}`] = await measurePool();
  }
  const narrow = { width: 1100, height: 900, deviceScaleFactor: 1 };
  for (const [name, route] of [["no-course", "/exam/pool"], ["course", `/exam/pool?course=${ids.courses.wmc}`]]) {
    await open(ctx, teacher, route, narrow);
    out[`1100-${name}`] = await measurePool();
  }
  await open(ctx, teacher, "/exam/pool", narrow);
  await page.evaluate(() => document.querySelector(".sl-exam-pool-name")?.click());
  await sleep(900);
  out["1100-preview-open"] = await measurePool();
  await open(ctx, teacher, "/exam/pool", mobile);
  out["mobile-no-course"] = await measurePool();

  const measureEditor = () =>
    page.evaluate(() => {
      const bars = [...document.querySelectorAll(".sl-rich-text-toolbar")];
      const shown = bars.filter((bar) => { const b = bar.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(bar).visibility === "visible"; });
      return {
        fields: document.querySelectorAll("sl-rich-text").length,
        answers: document.querySelectorAll(".sl-exam-editor-answer").length,
        toolbarsVisible: shown.length,
        fieldTops: [...document.querySelectorAll("sl-rich-text .sl-rich-text-area")].map((area) => Math.round(area.getBoundingClientRect().top + scrollY)),
        category: (() => { const select = document.querySelector("select[name=categoryId]"); return select ? select.selectedOptions[0]?.textContent ?? null : null; })(),
      };
    });
  await open(ctx, teacher, `/exam/pool/questions/${ids.questions.withImage}`, desktop);
  out["editor-four-answers"] = await measureEditor();
  await page.evaluate(() => document.querySelector('.sl-exam-editor-answer[data-answer="2"] .sl-exam-editor-en .sl-rich-text-area')?.focus());
  await sleep(300);
  out["editor-four-answers-focused"] = await measureEditor();
  await page.setViewport(desktop);
  return out;
}

export default async function probe(ctx) {
  const out = process.env.PROBE === "gradebook" ? await gradebookProbe(ctx) : process.env.PROBE === "pool" ? await poolProbe(ctx) : await liveProbe(ctx);
  const file = process.env.PROBE_OUT || "probe.json";
  fs.writeFileSync(path.join(ctx.here, file), JSON.stringify(out, null, 2));
  ctx.log("probe", out);
}
