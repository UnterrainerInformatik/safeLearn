// Measurements on the gradebook sheet that a picture does not settle: what the
// sticky header and the sticky columns cover once the page is scrolled or a
// cell far to the right takes the cursor.
import fs from "node:fs";
import path from "node:path";
export default async function probe(ctx) {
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
  fs.writeFileSync(path.join(ctx.here, "probe.json"), JSON.stringify(out, null, 2));
  ctx.log("probe", out);
}
