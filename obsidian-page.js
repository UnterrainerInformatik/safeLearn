/**
 * This fixes the auto-scrolling issue when clicking on a link with a hash.
 * The problem is that the browser does not take into account the fixed header when scrolling to the element.
 */
window.addEventListener("hashchange", function () {
  window.scrollBy(0, -50); // 50 is the height of your fixed header.
});

window.addEventListener("scroll", function () {
  markTopAnchor();
});

/**
 * Opens print-document-as-pdf or print-presentation-as-pdf page in new tab.
 */
window.addEventListener(
  "keydown",
  (event) => {
    if (event.defaultPrevented) {
      return; // Do nothing if the event was already processed
    }
    if (event.ctrlKey && event.altKey) {
      if (event.key === "p" || event.key === "P") {
        console.log("Opening print-presentation page");
        openAsPresentation(true, true);
        event.preventDefault();
      }
      if (event.key === "d" || event.key === "D") {
        console.log("Opening print-document page");
        openAsDocument(true);
        event.preventDefault();
      }
      return;
    }
  },
  true
);

function markTopAnchor() {
  const mainAnchors = document.querySelectorAll(".docanchor");
  const sidebarAnchors = document.querySelectorAll(".sidebar-anchors a");
  sidebarAnchors.forEach((anchor) => anchor.classList.remove("highlight"));

  let closest = null;
  let closestDistance = Infinity;
  mainAnchors.forEach((anchor) => {
    const rect = anchor.getBoundingClientRect();
    const distance = Math.abs(rect.top - 50);
    if (distance < closestDistance) {
      closest = anchor;
      closestDistance = distance;
    }
  });
  if (closest) {
    const sidebarAnchor = document.querySelector(
      `.sidebar-anchors a[href="#${closest.id}"]`
    );
    if (sidebarAnchor) {
      sidebarAnchor.classList.add("highlight");
      // A list longer than its column follows; the page itself is not scrolled.
      const list = sidebarAnchor.parentElement;
      const row = sidebarAnchor.getBoundingClientRect();
      const box = list.getBoundingClientRect();
      if (row.top < box.top) list.scrollTop -= box.top - row.top;
      else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom;
    }
  }
}
markTopAnchor();

document.addEventListener("DOMContentLoaded", (event) => {
  const collapsibles = document.querySelectorAll(".obsidian-collapsable");
  collapsibles.forEach((collapsible) => {
    const trigger = collapsible.querySelector(".obsidian-collapsable-trigger");
    trigger.addEventListener("click", () => {
      const content = collapsible.querySelector(".obsidian-callout-content");
      const chevron = collapsible.querySelector(".obsidian-callout-chevron");
      if (content) {
        // If the content is open, close it
        if (content.classList.contains("open")) {
          content.style.maxHeight = "0px";
          content.classList.remove("open");
          chevron.classList.remove("rotated");
        } else {
          // If the content is closed, open it
          // Temporarily make the content visible to calculate the actual height
          content.style.display = "block";
          content.style.visibility = "hidden";
          content.style.maxHeight = "none";
          // Force a reflow to ensure that scrollHeight is calculated correctly
          void content.offsetHeight;
          const height = content.scrollHeight;
          // Set max-height back to 0 and then to the height so it transitions
          content.style.maxHeight = "0px";
          window.getComputedStyle(content).height; // Force repaint
          content.style.maxHeight = height + "px";
          // Make the content invisible again and let the transition make it visible
          content.style.display = "";
          content.style.visibility = "";
          content.classList.add("open");
          chevron.classList.add("rotated");
        }
      }
    });
  });
});

/**
 * Remembers what the reader has before them and answers a function that puts it
 * back at its height. A new sidebar width wraps the page's lines anew, which
 * makes a long page taller or shorter above the window too: without this the
 * lesson log would stand at another week. The browser's own scroll anchoring
 * does not act on a change of padding. At the top of the page nothing is held.
 */
function holdReadingPlace() {
  const content = document.querySelector("#markdown-content");
  if (!content || window.scrollY === 0) return () => {};
  const stays = (element) => {
    for (let part = element; part && part !== content; part = part.parentElement) {
      if (["sticky", "fixed"].includes(getComputedStyle(part).position)) return true;
    }
    return false;
  };
  const style = getComputedStyle(content);
  const box = content.getBoundingClientRect();
  const left = box.left + parseFloat(style.paddingLeft);
  const x = left + (Math.min(box.right, window.innerWidth) - left) * 0.6;
  let place = null;
  for (let y = 120; y < window.innerHeight && !place; y += 24) {
    const hit = document.elementFromPoint(x, y);
    if (!hit || hit === content || !content.contains(hit) || stays(hit)) continue;
    const block = hit.closest("tr, li, p, pre, h1, h2, h3, h4, h5, h6") ?? hit;
    if (content.contains(block) && block.getBoundingClientRect().height < window.innerHeight) place = block;
  }
  if (!place) return () => {};
  const top = place.getBoundingClientRect().top;
  const restore = () => {
    if (place.isConnected) window.scrollBy({ top: place.getBoundingClientRect().top - top, behavior: "instant" });
  };
  return () => {
    restore();
    // Tables that fit themselves to the new width do so once it is laid out.
    requestAnimationFrame(() => requestAnimationFrame(restore));
  };
}

/** Whether the sidebar is a drawer over the page at this width, not a column beside it (css/media.css). */
const isDrawer = () => window.matchMedia("(max-width: 1024px)").matches;

const drawerOpen = () => document.querySelector("#sidebar")?.classList.contains("width-reveal") === true;

/**
 * Opens or closes the sidebar as a drawer. While it is open the page behind it
 * is dimmed, does not scroll and takes no focus; the burger stays in reach.
 */
function setDrawer(open) {
  const sidebar = document.querySelector("#sidebar");
  if (!sidebar || open === drawerOpen()) return;
  sidebar.classList.toggle("width-reveal", open);
  document.documentElement.classList.toggle("sl-drawer-open", open);
  for (const behind of document.querySelectorAll("#topbar, #markdown-content, .sl-content-pane, #topdown-menu")) behind.inert = open;
  syncBurger();
  if (open) {
    document.getElementById("searchField")?.focus({ preventScroll: true });
    revealOpenPage();
    loadGuide();
    guide?.then((running) => running?.reveal());
  } else {
    document.querySelector(".topbar-burger")?.focus({ preventScroll: true });
  }
}

/**
 * The burger: a drawer the button opens and closes at 1024px and below, a
 * column it folds away above. Decided at click time and kept as two separate
 * states, so a column folded on a wide window does not turn into an open
 * drawer when the window is narrowed. Neither is remembered across page loads.
 */
function toggleSidebar() {
  if (isDrawer()) {
    setDrawer(!drawerOpen());
    return;
  }
  const wrapper = document.querySelector("#wrapper");
  if (!wrapper) return;
  const keepPlace = holdReadingPlace();
  wrapper.classList.toggle("sl-sidebar-folded");
  keepPlace();
  syncBurger();
  loadGuide();
}

/** Whether the sidebar is there to be seen: the open drawer, or the column not folded away. */
const sidebarShown = () => (isDrawer() ? drawerOpen() : !document.querySelector("#wrapper")?.classList.contains("sl-sidebar-folded"));

/** What the burger says of the sidebar: shown or not. */
function syncBurger() {
  document.querySelector(".topbar-burger")?.setAttribute("aria-expanded", String(sidebarShown()));
}

function syncSidebarState() {
  // The drawer's state must not leak into the desktop layout.
  if (!isDrawer()) setDrawer(false);
  syncBurger();
}
syncSidebarState();
window.addEventListener("resize", syncSidebarState);

document.addEventListener("click", (event) => {
  if (!drawerOpen()) return;
  if (event.target.closest(".sl-scrim") || event.target.closest("#sidebar a[href]")) setDrawer(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.defaultPrevented || !drawerOpen()) return;
  event.preventDefault();
  setDrawer(false);
});

// The length of the max-height transition of a folder, with some slack.
const dirListTransitionMs = 350;

/**
 * Opens or closes a folder of the navigation tree, or the tree as a whole. An
 * open one carries no height bound once it has slid open: a folder grows when a
 * folder inside it is opened, and whatever exceeds a bound is cut off where no
 * scrollbar reaches it. The pixel heights are only there for the transition,
 * which cannot run to or from "none".
 */
function toggleDirList(name) {
  const list = document.querySelector(`.${name}`);
  if (list) {
    if (list.classList.contains("normal-reveal")) {
      list.style.maxHeight = list.scrollHeight + "px";
      void list.offsetHeight; // Force a reflow so the transition starts there
      list.style.maxHeight = "0px";
      list.classList.remove("normal-reveal");
    } else {
      list.style.maxHeight = list.scrollHeight + "px";
      // A timer rather than transitionend, which a hidden sidebar never fires
      setTimeout(() => {
        if (list.classList.contains("normal-reveal")) {
          list.style.maxHeight = "none";
        }
      }, dirListTransitionMs);
      // Make the content invisible again and let the transition make it visible
      list.style.display = "";
      list.style.visibility = "";
      list.classList.add("normal-reveal");
    }
  }
  const control = list?.classList.contains("sidebar-dirlist")
    ? document.querySelector(".sidebar-title-dirlist")
    : document.querySelector(`.folder-name[aria-controls="${name}-contents"]`);
  if (list) {
    list.inert = !list.classList.contains("normal-reveal");
  }
  if (control) {
    control.setAttribute("aria-expanded", String(Boolean(list?.classList.contains("normal-reveal"))));
  }
  const chevron = document.querySelector(`.${name}-chevron`);
  if (chevron) {
    if (chevron.classList.contains("force-rotate-right")) {
      chevron.classList.remove("force-rotate-right");
    } else {
      chevron.classList.add("force-rotate-right");
    }
  }
}

/**
 * Opens the folders leading to the page on load, at once and without their
 * slide: where the page's row lies is known only when all of them are open.
 * `names` are the ones `toggleDirList` takes, the outermost first. Runs while
 * the page is still hidden, or after `init` has shown it.
 */
function openNavTree(names) {
  for (const name of names) {
    toggleDirList(name);
    const list = document.querySelector(`.${name}`);
    if (list) list.style.maxHeight = "none";
  }
  revealOpenPage();
}

/**
 * Scrolls the tree to the row of the page that is open, unless the row is in
 * view already.
 */
function revealOpenPage() {
  const scroller = document.querySelector(".sl-tree-scroll");
  const row = scroller?.querySelector('[aria-current="page"]')?.closest(".sl-nav-row");
  if (!row) return;
  const pane = scroller.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  if (box.height > 0 && (box.top < pane.top || box.bottom > pane.bottom)) {
    scroller.scrollTop += box.top - pane.top - (pane.height - box.height) / 2;
  }
}

/**
 * The folder the reader is in: the one holding the tree's topmost visible
 * entry, when its own row is scrolled out, else null. An open folder's row
 * counts for that folder, a closed one is an entry of the folder around it.
 */
function folderBeingRead(scroller) {
  const top = scroller.getBoundingClientRect().top;
  // Half a row decides: a row cut at its upper edge by less is still readable.
  const passed = (element) => {
    const box = element.getBoundingClientRect();
    return box.height === 0 || box.bottom - Math.min(box.height / 2, 8) <= top;
  };
  let folder = null;
  let entries = scroller.querySelector(".sidebar-dirlist");
  for (;;) {
    const entry = [...entries.children].find((child) => !passed(child));
    if (!entry) return null;
    if (!entry.classList.contains("folder")) break;
    const row = entry.querySelector(":scope > .folder-name");
    const contents = entry.querySelector(":scope > .folder-files");
    if (!passed(row)) {
      if (contents.classList.contains("normal-reveal")) return null;
      break;
    }
    folder = entry;
    entries = contents;
  }
  return folder !== null && passed(folder.querySelector(":scope > .folder-name")) ? folder : null;
}

/** The line over the tree that names the folder being read; a click leads to its row. */
function initFolderLine() {
  const scroller = document.querySelector(".sl-tree-scroll");
  const line = document.querySelector(".sl-folder-line");
  if (!scroller || !line) return;
  let folder = null;
  let pending = false;
  const nameOf = (element) => element.querySelector(":scope > .folder-name > .sl-nav-name").textContent;
  const update = () => {
    pending = false;
    folder = folderBeingRead(scroller);
    line.hidden = folder === null;
    if (folder === null) return;
    const parent = folder.parentElement.closest(".folder");
    line.textContent = (parent ? [parent, folder] : [folder]).map(nameOf).join(" › ");
    line.dataset.path = folder.dataset.path;
  };
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(update);
  };
  scroller.addEventListener("scroll", schedule, { passive: true });
  // Opening and closing folders changes the rows without a scroll.
  const size = new ResizeObserver(schedule);
  size.observe(scroller);
  size.observe(scroller.querySelector(".sidebar-dirlist"));
  line.addEventListener("click", () => {
    if (folder === null) return;
    const row = folder.querySelector(":scope > .folder-name");
    scroller.scrollTop += row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  });
}
initFolderLine();

/**
 * Opens or closes the Content list where it is a panel below the top bar
 * (`page-navigation`). A click on an entry or elsewhere and Escape close it.
 */
function toggleContentPane(open = !document.querySelector(".sl-content-pane").classList.contains("is-open")) {
  document.querySelector(".sl-content-pane").classList.toggle("is-open", open);
  document.querySelector(".sl-content-button").setAttribute("aria-expanded", String(open));
  if (open) markTopAnchor();
}

/** How long the page takes to a heading: longer for a longer way, within bounds that never keep a reader waiting. */
const headingScrollMs = (distance) => Math.min(900, 300 + Math.abs(distance) * 0.25);

/** Gives up the scroll under way, if there is one. */
let stopHeadingScroll = () => {};

/**
 * Scrolls the page to `target`, below the top bar, starting and ending slowly
 * (`page-navigation`). The wheel, a finger, a press and a key give the page
 * back to the reader at once; one who asked for less motion is there at once.
 * The way is measured anew at every step, so an image that loads meanwhile does
 * not move the goal.
 */
function scrollToHeading(target) {
  stopHeadingScroll();
  const goal = () => {
    const top = target.id === "ROOT" ? 0 : target.getBoundingClientRect().top + window.scrollY - 50;
    return Math.max(0, Math.min(top, document.documentElement.scrollHeight - window.innerHeight));
  };
  const from = window.scrollY;
  const jump = () => window.scrollTo({ top: goal(), behavior: "instant" });
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return jump();
  const duration = headingScrollMs(goal() - from);
  const begun = performance.now();
  const interrupts = ["wheel", "touchstart", "pointerdown", "keydown"];
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const name of interrupts) window.removeEventListener(name, stop, true);
    stopHeadingScroll = () => {};
  };
  const step = (now) => {
    const done = Math.min(1, Math.max(0, (now - begun) / duration));
    if (done === 1) {
      stop();
      return jump();
    }
    const eased = done < 0.5 ? 4 * done ** 3 : 1 - (2 - 2 * done) ** 3 / 2;
    window.scrollTo({ top: from + (goal() - from) * eased, behavior: "instant" });
    frame = requestAnimationFrame(step);
    return undefined;
  };
  for (const name of interrupts) window.addEventListener(name, stop, { capture: true, passive: true });
  stopHeadingScroll = stop;
  frame = requestAnimationFrame(step);
  return undefined;
}

// An entry of the Content list. The address gets the heading's anchor without the browser's own jump to it.
document.addEventListener("click", (event) => {
  const entry = event.target.closest?.('.sidebar-anchors a[href^="#"]');
  if (!entry || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const target = document.getElementById(decodeURIComponent(entry.hash.slice(1)));
  if (!target) return;
  event.preventDefault();
  if (location.hash !== entry.hash) history.pushState(null, "", entry.hash);
  // As after the browser's jump, the keyboard goes on from the heading.
  if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  scrollToHeading(target);
});

function initContentPane() {
  const pane = document.querySelector(".sl-content-pane");
  const button = document.querySelector(".sl-content-button");
  if (!pane || !button) return;
  document.addEventListener("click", (event) => {
    if (!pane.classList.contains("is-open") || button.contains(event.target)) return;
    if (!pane.contains(event.target) || event.target.closest("a")) toggleContentPane(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || !pane.classList.contains("is-open")) return;
    event.preventDefault();
    toggleContentPane(false);
    button.focus();
  });
}
initContentPane();

/**
 * Draws the head of `folder` as the open topic's is drawn, in its colour with
 * its position, once it is chosen from the thumb index: number and colour are
 * those of its entry. The folder chosen before is a plain row again; the open
 * page's keeps its own.
 */
function markChosenTopic(folder) {
  for (const before of document.querySelectorAll(".folder.sl-topic-chosen")) {
    if (before === folder) return;
    before.classList.remove("sl-topic-chosen");
    delete before.dataset.slTopic;
    before.querySelector(":scope > .folder-name > .sl-nav-topic").remove();
  }
  const entry = document.querySelector(`.sl-thumb-entry[data-path="${CSS.escape(folder.dataset.path)}"]`);
  if (!entry || folder.dataset.slTopic) return;
  folder.classList.add("sl-topic-chosen");
  folder.dataset.slTopic = entry.dataset.slTopic;
  const number = document.createElement("span");
  number.className = "sl-nav-topic";
  number.textContent = entry.querySelector("b").textContent;
  folder.querySelector(":scope > .folder-name").prepend(number);
}

/**
 * Shows a folder in the navigation tree, for the top bar's path and the thumb
 * index: brings the sidebar in, gives up a search standing before the tree, opens the tree and the folders down to `path`, and puts the
 * folder's row at the top of the tree with the focus on it.
 */
function showFolderInTree(path) {
  const scroller = document.querySelector(".sl-tree-scroll");
  const folder = scroller?.querySelector(`.folder[data-path="${CSS.escape(path)}"]`);
  if (!folder) return;
  if (!sidebarShown()) toggleSidebar();
  clearSearch();
  // For this page only: whether the material view is kept open stays as remembered.
  setSidebarView("tree");
  markChosenTopic(folder);
  const closed = [];
  for (let list = folder.querySelector(":scope > .folder-files"); list; list = list.parentElement.closest(".folder-files, .sidebar-dirlist")) {
    if (!list.classList.contains("normal-reveal")) closed.unshift(list);
  }
  for (const list of closed) {
    toggleDirList(list.classList.contains("sidebar-dirlist") ? "sidebar-dirlist" : list.id.replace(/-contents$/, ""));
    list.style.maxHeight = "none";
  }
  const row = folder.querySelector(":scope > .folder-name");
  scroller.scrollTop += row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  row.focus({ preventScroll: true });
}

/**
 * The tabs of a course's material and the material view over the tree
 * (`reader-topic-tabs`), the line below the top bar and the lesson log's pages
 * before and after (`reader-lesson-guide`). The server has rendered the frame
 * and which of view and tree stands first for a reader with a course; what they
 * hold is asked for once the page is shown, by the exam module's script
 * (`exam/client/guide.js`). Without that answer the tree with its numbered
 * folders is what the reader has, and the page is as readable as before.
 */
const guideHead = () => document.querySelector("#sidebar .sl-guide-head");

/** The guide's own functions once its script runs, `undefined` before it is asked for. */
let guide;

/** Shows the view `view`, `material` or `tree`, without remembering it. No tab is open while the tree shows. */
function setSidebarView(view) {
  const sidebar = document.querySelector("#sidebar");
  if (!sidebar?.dataset.view || sidebar.dataset.view === view) return;
  sidebar.dataset.view = view;
  if (view !== "tree") return;
  for (const tab of sidebar.querySelectorAll(".sl-tab")) tab.setAttribute("aria-expanded", "false");
  revealOpenPage();
}

/** Remembers whether the reader keeps the material view open. */
function rememberMaterial(open) {
  const { dataset } = document.querySelector("#sidebar");
  const kept = open ? "open" : "closed";
  if (dataset.material === kept) return;
  dataset.material = kept;
  setParam("sv", open ? "l" : "t");
}

/** The course whose material is on its way, null when none is. */
let courseAsked = null;

/** The course chosen to be led by, remembered once its material is there. */
async function chooseGuideCourse(id) {
  courseAsked = String(id);
  const shown = await (await guide)?.choose(Number(id));
  if (courseAsked === String(id)) courseAsked = null;
  if (shown !== true) return;
  markLogCourse(id);
  setParam("gc", Number(id));
}

/** Marks the course remembered in the list of the "Lesson log" button, when it is one of them. */
function markLogCourse(id) {
  const courses = [...document.querySelectorAll("#slLogCourses a")];
  if (!courses.some((course) => course.dataset.course === String(id))) return;
  for (const course of courses) {
    if (course.dataset.course === String(id)) course.setAttribute("aria-current", "true");
    else course.removeAttribute("aria-current");
  }
}

/**
 * The list of courses under the "Lesson log" button of a student with several
 * (`reader-lesson-log-entry`, design D2, D3): a menu, opened by its button. A
 * course chosen is remembered as the sidebar's before its page opens, so that
 * page and the next already know it; a new tab does not wait for that.
 */
function initLogCourses() {
  const button = document.getElementById("slLogButton");
  const list = document.getElementById("slLogCourses");
  if (!button || !list) return;
  const courses = [...list.querySelectorAll("a")];
  const show = (open) => {
    list.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  const open = (course) => {
    show(true);
    course.focus({ preventScroll: true });
  };
  const current = () => courses.find((course) => course.hasAttribute("aria-current")) ?? courses[0];

  button.addEventListener("click", () => (list.hidden ? open(current()) : show(false)));
  document.addEventListener("click", (event) => {
    if (!list.hidden && !event.target.closest(".sl-log-choice")) show(false);
  });
  button.parentElement.addEventListener("keydown", (event) => {
    const at = courses.indexOf(document.activeElement);
    const to = {
      ArrowDown: courses[(at + 1) % courses.length],
      ArrowUp: courses.at(at <= 0 ? -1 : at - 1),
      Home: courses[0],
      End: courses.at(-1),
    }[event.key];
    if (to && (!list.hidden || event.key.startsWith("Arrow"))) {
      event.preventDefault();
      open(to);
    } else if (event.key === "Escape" && !list.hidden) {
      event.preventDefault();
      button.focus();
      show(false);
    } else if (event.key === "Tab" && !list.hidden) {
      // The list is no stop of its own: Tab goes on from its button.
      button.focus();
      show(false);
    }
  });
  list.addEventListener("click", async (event) => {
    const course = event.target.closest("a");
    if (!course) return;
    show(false);
    markLogCourse(course.dataset.course);
    const stored = setParam("gc", Number(course.dataset.course));
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    await stored;
    location.href = course.href;
  });
}

document.addEventListener("DOMContentLoaded", initLogCourses);

/**
 * The list of courses under the row that names the course, for a reader with
 * several (`reader-course-switch`, design D2, D5): a listbox worked like a native
 * one, the focus moving through its entries. `chooseGuideCourse` changes the course.
 */
function initGuideCourses() {
  const row = guideHead();
  const list = document.getElementById("slGuideCourses");
  if (!row || !list) return;
  const options = [...list.children];
  const show = (open) => {
    list.hidden = !open;
    row.setAttribute("aria-expanded", String(open));
  };
  const close = () => {
    // Before the list goes, so the focus is never lost with it.
    row.focus({ preventScroll: true });
    show(false);
  };
  const open = () => {
    show(true);
    const chosen = options.find((option) => option.getAttribute("aria-selected") === "true") ?? options[0];
    chosen.focus({ preventScroll: true });
    chosen.scrollIntoView({ block: "nearest" });
  };
  const choose = (option) => {
    close();
    const { course } = option.dataset;
    if (course !== (courseAsked ?? row.dataset.course)) chooseGuideCourse(course);
  };
  /** The next course after the entry at `at` whose subject begins with `letter`, round the end. */
  const beginningWith = (letter, at) =>
    [...options.slice(at + 1), ...options.slice(0, at + 1)].find((option) => option.querySelector(".sl-guide-subject").textContent.toLocaleLowerCase().startsWith(letter.toLocaleLowerCase()));

  row.addEventListener("click", () => (list.hidden ? open() : close()));
  list.addEventListener("click", (event) => {
    const option = event.target.closest("[role=option]");
    if (option) choose(option);
  });
  // Caught on its way down, so nothing that keeps a click to itself leaves the list open.
  document.addEventListener("click", (event) => {
    if (!list.hidden && !row.contains(event.target) && !list.contains(event.target)) show(false);
  }, true);
  const onKey = (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (list.hidden) {
      // Enter and Space are the button's own click.
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      open();
      return;
    }
    const at = options.indexOf(document.activeElement);
    if (event.key === "Tab") {
      // The list is no stop of its own: Tab goes on from the row.
      close();
      return;
    }
    if (event.key === "Escape") close();
    else if ((event.key === "Enter" || event.key === " ") && at >= 0) choose(options[at]);
    else {
      const to = {
        ArrowDown: options[Math.min(at + 1, options.length - 1)],
        ArrowUp: options[Math.max(at - 1, 0)],
        Home: options[0],
        End: options.at(-1),
      }[event.key] ?? (event.key.length === 1 && event.key !== " " ? beginningWith(event.key, at) : null);
      if (!to) return;
      to.focus();
    }
    event.preventDefault();
  };
  const onFocusOut = ({ relatedTarget }) => {
    if (!list.hidden && relatedTarget && relatedTarget !== row && !list.contains(relatedTarget)) show(false);
  };
  for (const part of [row, list]) {
    part.addEventListener("keydown", onKey);
    part.addEventListener("focusout", onFocusOut);
  }
}

document.addEventListener("DOMContentLoaded", initGuideCourses);

/**
 * Loads the guide, once: on a page of the corpus always, since the page itself
 * says where it stands; elsewhere when the sidebar is there to be seen, and
 * never while the page around a test hides it.
 */
function loadGuide() {
  const head = guideHead();
  if (!head || !pageRevealed || guide !== undefined) return;
  const ofCorpus = !document.body.classList.contains("sl-module-page");
  if (!ofCorpus && (document.documentElement.matches(".sl-writing, .sl-previewing") || !sidebarShown())) return;
  const page = ofCorpus ? decodeURIComponent(location.pathname).replace(/^\/md\//, "").replace(/^\/+/, "") : null;
  guide = import(head.dataset.script)
    .then(({ startGuide }) =>
      startGuide({
        sidebar: document.querySelector("#sidebar"),
        line: document.getElementById("slGuideLine"),
        pager: document.querySelector(".sl-pager"),
        page,
        choose: chooseGuideCourse,
        setView: setSidebarView,
        setColours: setCourseColours,
        remember: rememberMaterial,
      })
    )
    .catch((error) => {
      console.warn("[guide] The course's material could not be loaded, the sidebar shows the tree:", error);
      dropGuide();
      return null;
    });
}

/**
 * Gives the page the colours of the chosen course (`reader-course-colours`,
 * design D5, D6): `family` is its subject's, or null for none. With `material`
 * the page has the tone of its tab, or without one the course's colour, and the
 * folders are neutral; else the page has the colour of its folder.
 */
function setCourseColours({ family, material, tone = null }) {
  const { dataset } = document.documentElement;
  const put = (name, value) => (value === null || value === undefined ? delete dataset[name] : (dataset[name] = value));
  put("slCourse", family);
  put("slMaterial", material ? "" : null);
  put("slTone", material ? tone : null);
  put("slTopic", material ? null : dataset.slFolderTopic);
}

/** Leaves the reader with the tree and its numbered folders, as on an instance without the module. */
function dropGuide() {
  setSidebarView("tree");
  setCourseColours({ family: null, material: false });
  for (const part of document.querySelectorAll("#sidebar :is(.sl-tabs, .sl-guide-head, .sl-guide-courses, .sl-guide-place, .sl-material), #slGuideLine")) part.remove();
  document.querySelector("#sidebar .sl-thumb")?.removeAttribute("hidden");
}

/**
 * Opens or closes the settings menu (`reader-settings-menu`). The focus goes
 * into it and comes back to its button; the look is css/settings-menu.css.
 */
function toggleTopdownMenu(open = !menuOpen()) {
  const menu = document.querySelector("#topdown-menu");
  const button = document.querySelector(".topdown-menu-chevron");
  if (!menu || open === menuOpen()) return;
  menu.classList.toggle("width-reveal", open);
  button?.classList.toggle("menu-open", open);
  button?.setAttribute("aria-expanded", String(open));
  if (open) {
    menu.scrollTop = 0;
    // Shown at once, not at the end of the transition, so this can take it.
    menu.querySelector(".sl-menu-close").focus({ preventScroll: true });
  } else {
    button?.focus({ preventScroll: true });
  }
}

const menuOpen = () => document.querySelector("#topdown-menu")?.classList.contains("width-reveal") === true;

// A click outside the open menu closes it and does nothing else: it is caught
// before the link or the button it fell on. The menu's own button toggles.
document.addEventListener(
  "click",
  (event) => {
    if (!menuOpen() || event.target.closest("#topdown-menu, .topdown-menu-chevron")) return;
    event.preventDefault();
    event.stopPropagation();
    toggleTopdownMenu(false);
  },
  true
);

document.addEventListener("keydown", (event) => {
  if (!menuOpen() || event.defaultPrevented) return;
  if (event.key === "Escape") {
    event.preventDefault();
    toggleTopdownMenu(false);
    return;
  }
  if (event.key !== "Tab") return;
  // The focus stays within the menu and its button, which a phone's menu covers.
  const covered = window.matchMedia("(max-width: 640px)").matches;
  const stops = [
    ...(covered ? [] : [document.querySelector(".topdown-menu-chevron")]),
    ...document.querySelectorAll("#topdown-menu :is(button, select, input)"),
  ].filter((control) => control.checkVisibility());
  const at = stops.indexOf(document.activeElement);
  const next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
  event.preventDefault();
  stops[next].focus();
});

function openAsPresentation(print, sameWindow = false) {
  let url = new URL(window.location.href);
  if (print) {
    url.searchParams.set("print-pdf", "true");
  }
  url.searchParams.set("reveal", "true");
  if (sameWindow) {
    window.location.href = url;
  } else {
    window.open(url, "_blank");
  }
}

function openAsDocument(sameWindow = false) {
  const url = new URL(window.location.href);
  url.searchParams.set("document", "true");
  if (sameWindow) {
    window.location.href = url;
  } else {
    window.open(url, "_blank");
  }
}

/*
 * The search beside the navigation tree.
 *
 * Everything shown here comes from one answer of `/search`, which the server
 * derived from the files themselves, filtered for this session. Nothing is kept
 * between two queries and nothing is assembled locally out of two answers: a
 * result list is replaced whole, so what stands there is always the answer to
 * the query in the field.
 *
 * There is deliberately no completion, no suggestion and no correction. Any of
 * the three would have to be derived from a vocabulary, and a vocabulary
 * assembled over the corpus is exactly the thing this search may not hand to a
 * reader. If one is ever added it has to be built from filtered content only.
 */

/** The debounce in flight, so a keystroke can cancel the one before it. */
let searchTimer = null;

/**
 * Which query the list on screen belongs to. Answers can arrive out of order —
 * a broad query started first can come back after a narrower one started later
 * — and a list is only replaced by an answer that is still the current one.
 */
let searchGeneration = 0;

/**
 * The node the reader's selection stands on, or `null` while it stands nowhere.
 *
 * A direct reference rather than an index into anything kept beside the DOM: a
 * list is replaced whole by every answer, and the one line that gives the
 * selection up sits at the top of `showSearchResults`, before the nodes it
 * could point at are detached.
 */
let searchSelection = null;

/**
 * The node the selection was last handed back from, for as long as the query
 * stands. Cleared on every keystroke below, which is also what keeps it from
 * ever naming a node in a list the reader is no longer looking at: a list is
 * only ever replaced by an answer to a query that was typed.
 */
let searchResume = null;

function onSearchInput() {
  const field = document.getElementById("searchField");
  if (!field) return;

  // Typed, so the way back into the list is given up - before the debounce and
  // before the minimum length is looked at, because the rule the reader knows is
  // *as long as nothing is typed* rather than *until a new answer arrives*.
  searchResume = null;

  clearTimeout(searchTimer);
  const query = field.value.trim();
  const minimum = Number(field.dataset.minimumLength || 3);

  // The results take the tree's place for as long as a query stands there.
  document.querySelector("#sidebar").classList.toggle("sl-searching", query.length >= minimum);

  if (query.length < minimum) {
    // Below the minimum nothing is asked and nothing is shown. The field says
    // what it wants in its placeholder; the empty list says nothing about the
    // corpus, which is the point.
    searchGeneration++;
    showSearchResults([]);
    return;
  }

  const wait = Number(field.dataset.debounceMs || 250);
  searchTimer = setTimeout(() => runSearch(query), wait);
}

/** Empties the field, and with it the list, so the tree shows again. */
function clearSearch() {
  const field = document.getElementById("searchField");
  if (!field || field.value === "") return;
  field.value = "";
  onSearchInput();
}

/**
 * Asks the application, as this session, what it may be told about `query`.
 *
 * `no-store` rather than a default fetch: an answer served out of the browser's
 * cache would be an answer that was authorized once and shown again, and every
 * query has to be authorized as it is answered.
 */
async function runSearch(query) {
  const generation = ++searchGeneration;
  try {
    const response = await fetch(`/search?q=${encodeURIComponent(query)}`, {
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      if (generation === searchGeneration) showSearchResults([]);
      return;
    }
    const answer = await response.json();
    if (generation !== searchGeneration) return;
    showSearchResults(Array.isArray(answer.results) ? answer.results : [], query);
  } catch (error) {
    console.warn("[search] The query could not be answered:", error);
    if (generation === searchGeneration) showSearchResults([]);
  }
}

/**
 * `text` as nodes, every occurrence of `query` in a mark, without regard to
 * case. By a regular expression, as the server matches: a lowercased copy may
 * have another length.
 */
function withMarks(text, query) {
  if (query === "") return [document.createTextNode(text)];
  const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return parts.map((part, index) => {
    if (index % 2 === 0) return document.createTextNode(part);
    const mark = document.createElement("mark");
    mark.className = "sl-search-mark";
    mark.textContent = part;
    return mark;
  });
}

/**
 * Puts a result list on screen.
 *
 * Built with `createElement` and `textContent` throughout. A snippet is corpus
 * text quoted back, and corpus text is written by people who may write angle
 * brackets; assembling this list as markup would make every document that
 * contains a `<script>` in a code fence a hazard on the way to the reader.
 */
function showSearchResults(results, query = "") {
  const list = document.getElementById("searchResults");
  if (!list) return;
  // A position in the previous list names nothing in this one, so the selection
  // is given up here rather than cleaned up afterwards - and before the node it
  // points at is detached.
  selectSearchNode(null);
  list.replaceChildren();

  // Names a node for this render and for no other. The list is rebuilt whole, so
  // an id from the render before means nothing, exactly as a heading's id in a
  // rendered page does.
  let nodeIndex = 0;

  for (const result of results) {
    const entry = document.createElement("div");
    entry.className = "sl-search-result";

    const row = document.createElement("div");
    row.className = "sl-search-result-row";

    const headings = Array.isArray(result.headings) ? result.headings : [];
    const expanded = document.createElement("div");
    expanded.className = "sl-search-headings collapsed";

    if (headings.length > 0) {
      const toggle = document.createElement("span");
      toggle.className = "sl-search-expand";
      toggle.textContent = "❯";
      // The texts come with the list, rendered in the reader's language by the
      // server, so this script loads no catalog (design.md, D3).
      toggle.title = list.dataset.textShowHeadings;
      toggle.addEventListener("click", () =>
        setSearchEntryExpanded(entry, !searchEntryHeadings(entry).expanded)
      );
      row.appendChild(toggle);
      row.setAttribute("aria-expanded", "false");
    }

    // The page view, whatever view the reader is in right now: the print and
    // presentation renderings display the same Markdown source and are selected
    // by query parameter, so a hit belongs to the document rather than to one of
    // its renderings.
    const link = document.createElement("a");
    link.className = "sl-search-name";
    link.id = `sl-search-node-${++nodeIndex}`;
    link.setAttribute("role", "option");
    link.href = result.path;
    // A unit by its number, its name and its kind, as the tree shows it.
    if (result.number) {
      const number = document.createElement("span");
      number.className = "sl-search-number";
      number.textContent = result.number;
      row.appendChild(number);
    }
    link.append(...withMarks(result.title, query));
    row.appendChild(link);
    if (result.kind) {
      const kind = document.createElement("span");
      kind.className = "sl-kind sl-search-row-kind";
      kind.dataset.kind = result.kind;
      kind.textContent = result.kind;
      row.appendChild(kind);
    }
    entry.appendChild(row);

    if (result.snippet) {
      const snippet = document.createElement("span");
      snippet.className = "sl-search-snippet";
      snippet.append(...withMarks(result.snippet, query));
      entry.appendChild(snippet);
    }

    for (const heading of headings) {
      const anchor = document.createElement("a");
      anchor.className = "sl-search-heading";
      anchor.id = `sl-search-node-${++nodeIndex}`;
      anchor.setAttribute("role", "option");
      // Which heading, not which anchor: a heading's id is generated fresh on
      // every render, so it means nothing outside the render that produced it.
      // The text and its occurrence are counted over the content this session
      // is served, and the page counts them again the same way.
      anchor.href =
        `${result.path}?heading=${encodeURIComponent(heading.text)}` +
        `&occurrence=${encodeURIComponent(heading.occurrence)}`;
      anchor.append(...withMarks(heading.text || list.dataset.textUntitled, heading.text ? query : ""));
      expanded.appendChild(anchor);
    }
    if (headings.length > 0) entry.appendChild(expanded);

    list.appendChild(entry);
  }

  // What the field says it controls: a list with something in it, or none.
  document
    .getElementById("searchField")
    ?.setAttribute("aria-expanded", String(results.length > 0));
}

/*
 * Driving the result list from the keyboard.
 *
 * The list has two levels - results, and the headings of an expanded result -
 * and everything below walks exactly the nodes the reader is looking at. None
 * of it asks anything: a node is on screen because `corpus-search` already
 * decided this session may see it, so a walk cannot reach further than reading
 * the list already does, and holding a key measures nothing.
 *
 * The search field keeps the focus the whole time and the selection is a mark
 * rather than a focus ring, so the query can still be refined while a result is
 * selected. That is why arrow-left and arrow-up lead back out of the list: while
 * something is selected, left and right mean the tree rather than the caret, and
 * the reader needs a way back to a caret they can move.
 */

/**
 * Sets whether a result's headings are shown.
 *
 * `expanded` on the chevron, `collapsed` on the container and `aria-expanded`
 * on the row are one state written three ways, and they are written only here.
 * The chevron's listener and the arrow keys are two callers of one function
 * rather than two notions of what an expanded result is.
 */
function setSearchEntryExpanded(entry, shown) {
  const toggle = entry?.querySelector(".sl-search-expand");
  const container = entry?.querySelector(".sl-search-headings");
  if (!toggle || !container) return;

  toggle.classList.toggle("expanded", shown);
  container.classList.toggle("collapsed", !shown);
  entry.querySelector(".sl-search-result-row")?.setAttribute("aria-expanded", String(shown));

  // A node that is not displayed cannot be the selected one. Closing a heading
  // list the selection stands in therefore leaves it on the result that list
  // belongs to - whichever of the two callers closed it.
  if (!shown && searchSelection && container.contains(searchSelection)) {
    selectSearchNode(entry.querySelector("a.sl-search-name"));
  }
}

/**
 * Whether a result has headings at all, and whether they are currently shown.
 * The one place either question is asked; nothing else reads the two classes.
 */
function searchEntryHeadings(entry) {
  const container = entry ? entry.querySelector(".sl-search-headings") : null;
  return {
    expandable: container !== null,
    expanded: container !== null && !container.classList.contains("collapsed"),
  };
}

/**
 * The nodes the selection can stand on, top to bottom: every result, with the
 * headings of an expanded result spliced in beneath it.
 *
 * Derived on every key press out of the DOM the reader is looking at rather
 * than kept, so an expand and a collapse have nothing to invalidate and a node
 * that is not displayed cannot be walked onto.
 */
function searchWalkOrder() {
  const list = document.getElementById("searchResults");
  if (!list) return [];
  return [...list.querySelectorAll("a.sl-search-name, a.sl-search-heading")].filter(
    (anchor) => !anchor.closest(".sl-search-headings.collapsed")
  );
}

/**
 * Moves the mark to `anchor`, or gives it up when there is none.
 *
 * The mark is `.highlight`, the same one the content list uses to say *this is
 * where you are*. `aria-activedescendant` is written from here too, so what is
 * seen and what is announced cannot disagree.
 */
function selectSearchNode(anchor) {
  const field = document.getElementById("searchField");
  if (searchSelection) searchSelection.classList.remove("highlight");
  searchSelection = anchor || null;

  if (!searchSelection) {
    field?.removeAttribute("aria-activedescendant");
    return;
  }
  searchSelection.classList.add("highlight");
  field?.setAttribute("aria-activedescendant", searchSelection.id);
  // `nearest` is the smallest movement that brings the node into view, which for
  // a node inside the list's own scroller is that scroller and not the page
  // behind the sidebar.
  searchSelection.scrollIntoView({ block: "nearest" });
}

/**
 * Gives the selection up and puts the caret at the end of the query, keeping
 * the node it stood on.
 *
 * The caret's position is not cosmetic: the end of the query is the one place
 * from which arrow-right means the list, so leaving it there is what makes the
 * way out the way back in.
 */
function handBackSearchSelection() {
  const field = document.getElementById("searchField");
  searchResume = searchSelection;
  selectSearchNode(null);
  if (!field) return;
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
}

/**
 * The keys the result list answers to.
 *
 * A decision table over the key and where the selection stands. `return` means
 * the press was not ours and is left entirely alone - which is what keeps
 * arrow-left and arrow-right moving the caret while the caret is what the reader
 * is using; `break` means the search acted on it, and every one of those presses
 * is consumed at the end, so a walk never moves the caret and never scrolls the
 * page.
 *
 * Modified presses are none of ours before anything else is looked at. The only
 * other key listener on the page is the Ctrl+Alt print shortcut, registered on
 * `window` in the capture phase; the two cannot meet over a key.
 */
function onSearchKeyDown(event) {
  if (event.ctrlKey || event.altKey || event.metaKey) return;

  const field = document.getElementById("searchField");
  if (!field) return;

  const order = searchWalkOrder();
  // Read back out of the walk order rather than trusted: a chevron may have
  // closed the list the selection stood in since the last press.
  const at = searchSelection ? order.indexOf(searchSelection) : -1;
  const selected = at === -1 ? null : searchSelection;
  const entry = selected ? selected.closest(".sl-search-result") : null;

  switch (event.key) {
    case "ArrowDown":
      // The node below where the reader is, and from the field that is the first
      // result whatever happened earlier - which is also the only way back to the
      // top of a list without walking up it.
      if (!selected) {
        if (order.length === 0) return;
        selectSearchNode(order[0]);
        break;
      }
      selectSearchNode(order[Math.min(at + 1, order.length - 1)]);
      break;

    case "ArrowUp":
      if (!selected) return;
      if (at === 0) handBackSearchSelection();
      else selectSearchNode(order[at - 1]);
      break;

    case "ArrowRight": {
      if (!selected) {
        // One step right, and when there is nothing left to the right, one level
        // in. Anywhere but the end of the query there is still text to the right,
        // so the press belongs to the field: a selected query collapses, a caret
        // inside it moves one character.
        const end = field.value.length;
        if (field.selectionStart !== end || field.selectionEnd !== end) return;
        if (order.length === 0) return;
        selectSearchNode(order.includes(searchResume) ? searchResume : order[0]);
        break;
      }
      if (selected.classList.contains("sl-search-heading")) return;
      const { expandable, expanded } = searchEntryHeadings(entry);
      if (!expandable) break;
      if (expanded) selectSearchNode(order[at + 1]);
      else setSearchEntryExpanded(entry, true);
      break;
    }

    case "ArrowLeft":
      if (!selected) return;
      // One level up, and from a result that has no level above it inside the
      // list, out of the list and back to the field.
      if (selected.classList.contains("sl-search-heading")) setSearchEntryExpanded(entry, false);
      else if (searchEntryHeadings(entry).expanded) setSearchEntryExpanded(entry, false);
      else handBackSearchSelection();
      break;

    case "Enter":
      if (!selected) return;
      // Followed by the very code the pointer follows it with, `href` and all,
      // rather than by a second way of opening the same two kinds of node.
      selected.click();
      break;

    default:
      return;
  }

  event.preventDefault();
}

/**
 * The press the field is taking focus from, and how far it has travelled.
 * Recorded on `pointerdown`, read by the `focus` that follows it, and let go of
 * as soon as either that focus or the press itself is over.
 */
let searchPress = null;

/**
 * The press whose focus selected the query, kept until its `mouseup` - the one
 * event whose default would collapse that selection again.
 */
let searchFocusPress = null;

/** How far a press may travel and still be a click rather than a drag. */
const searchPressSlack = 3;

/**
 * Offers the previous query for replacement, unless a finger put the caret
 * where it is.
 *
 * The decision is made from the press this focus followed rather than from what
 * the machine is capable of, so a laptop with a touchscreen gets the convenience
 * from its trackpad and the old behaviour from its screen without being asked
 * which kind of machine it is. A focus that arrives with no press at all - Tab,
 * or a script - selects, because a keyboard focus is by definition not a finger.
 *
 * The touch path is this early return and nothing else.
 */
function onSearchFocus(event) {
  const press = searchPress;
  searchPress = null;
  if (press?.pointerType === "touch") return;

  event.target.select();
  // The press that caused this focus still has its `mouseup` to come, and the
  // browser places the caret there. Remembered so that one mouseup - and no
  // other - can be kept from undoing what was just selected.
  searchFocusPress = press ? { x: press.x, y: press.y } : null;
}

function onSearchMouseUp(event) {
  const press = searchFocusPress;
  searchFocusPress = null;
  if (!press) return;

  // A press that travelled is a drag, and a drag selects what was dragged
  // across. Only a press that stayed where it went down is the click this guard
  // is for.
  const moved =
    Math.abs(event.clientX - press.x) > searchPressSlack ||
    Math.abs(event.clientY - press.y) > searchPressSlack;
  if (!moved) event.preventDefault();
}

/**
 * Binds the field to everything above. Absent in the document view, which has no
 * sidebar and therefore no field.
 */
function initSearchField() {
  const field = document.getElementById("searchField");
  if (!field) return;

  field.addEventListener("keydown", onSearchKeyDown);
  field.addEventListener("pointerdown", (event) => {
    searchPress = { pointerType: event.pointerType, x: event.clientX, y: event.clientY };
  });
  field.addEventListener("pointerup", () => {
    searchPress = null;
  });
  field.addEventListener("focus", onSearchFocus);
  field.addEventListener("mouseup", onSearchMouseUp);
  field.addEventListener("blur", () => {
    searchPress = null;
    searchFocusPress = null;
  });
}

document.addEventListener("DOMContentLoaded", initSearchField);

/**
 * Keeps a student's Exams button violet exactly while a test is open for them:
 * the page is drawn with the colour of its moment, and a test opened or closed
 * while the page stays open is picked up by asking again every 30 s - only
 * while the page is visible, and once more as it becomes visible - or at once
 * on a page whose list of open tests streams them.
 */
function initExamsButton() {
  const button = document.getElementById("slExamsButton");
  if (!button) return;
  const refresh = async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const response = await fetch("/exam/api/my/tests", { credentials: "same-origin" });
      if (!response.ok) return;
      const { tests } = await response.json();
      button.classList.toggle("sl-exam-open", tests.length > 0);
    } catch (error) {
      // Offline or the session ended: the colour stays as it was.
    }
  };
  setInterval(refresh, 30000);
  document.addEventListener("visibilitychange", refresh);
  // A page showing the open tests streams them, and says so at once.
  window.addEventListener("sl-exam-open-tests", (event) => button.classList.toggle("sl-exam-open", event.detail.count > 0));
}

document.addEventListener("DOMContentLoaded", initExamsButton);

let mainFontsArray = [];

let navFontsArray = [];

/**
 * What each shipped typeface is, as `obsidian.js`'s `typefaces` records it, by
 * typeface name. Read here for one column of it — the generic family a chain
 * naming that typeface ends in, a serif behind a serif and a monospace behind a
 * monospace — because the two declarations below are inline styles and no
 * stylesheet can reach them. The rest of a row is for the checks.
 */
let typefaceTable = {};

/**
 * The order the deployment enumerated its two font directories in before this
 * page stored a reader's choice by name, captured from the `initFonts(...)` call
 * of the running safeLearn and secureLectures instances on 2026-09-15. Both
 * enumerated identically, so one constant serves both.
 *
 * It exists for one purpose: turning a stored number into the typeface it
 * denoted. A preference used to be a position in an array filled in
 * `fs.readdirSync()` order, and that array is now sorted — so the number a
 * reader has stored means something different than it did, and there is nothing
 * left on disk to recover it from. `NotoSans` and `NotoSans Condensed` trade
 * places under the sort, which is the whole of the damage and enough of it.
 *
 * Dead weight once every stored value has turned over: a reader who changes any
 * preference is written back carrying `tf`/`ntf`, and from then on this is never
 * read for them. Removable in a later change, together with the two numeric keys.
 */
const LEGACY_FONT_ORDER = {
  main: [
    "EB Garamond",
    "FiraCode",
    "Inter",
    "Lato",
    "Montserrat",
    "NotoSans Condensed",
    "NotoSans",
    "Open Sans",
    "OpenDyslexic3-Regular",
    "Oswald",
    "Ubuntu Mono",
  ],
  nav: [
    "FiraCode",
    "Inter",
    "Lato",
    "NotoSans Condensed",
    "NotoSans",
    "OpenDyslexic3-Regular",
    "Oswald",
    "PT Sans Narrow",
  ],
};

/**
 * The typefaces this deployment nominates for a reader who has chosen none, as
 * `obsidian.js`'s `defaultTypefaces` records them. Two names, one for prose and
 * one for the page's chrome; the reasoning for both is there rather than here,
 * beside the table that says what each shipped face is.
 */
let defaultTypefaces = {};

function initFonts(mainFonts, navFonts, table, defaults) {
  mainFontsArray = JSON.parse(mainFonts);
  navFontsArray = JSON.parse(navFonts);
  typefaceTable = table ? JSON.parse(table) : {};
  defaultTypefaces = defaults ? JSON.parse(defaults) : {};
}

/**
 * The typeface a stored preference denotes, as a name.
 *
 * `name` is what the reader chose, and it is preferred whenever the deployment
 * still offers it. `index` is the same choice as this page used to store it —
 * read only when there is no name, and only through `legacyOrder`, never as a
 * position in the sorted array it would now mean something else in.
 *
 * Anything that lands nowhere falls to what the deployment nominated, which is
 * what a reader who has chosen nothing is reading and so the right thing for a
 * choice that no longer means anything to fall back to. `offered[0]` sits
 * behind that for the one case the nomination itself is not shipped — a fork
 * that removes a font without touching the nomination — because a page in the
 * deployment's first font is a page, and a page in no font is the browser's
 * default, typically a serif where a sans was meant.
 *
 * `index` is read as a number and only as a number. Some stored preferences
 * hold their position as a string, from a writer that did not coerce it; those
 * are not migrated, because a string here is as likely to be a name this
 * deployment no longer offers as a position, and guessing between them would
 * write the wrong typeface back as the reader's settled choice.
 */
function chosenTypeface(name, index, offered, legacyOrder, nominated) {
  if (typeof name === "string" && offered.includes(name)) return name;
  if (typeof name !== "string" && Number.isInteger(index)) {
    const migrated = legacyOrder[index];
    if (offered.includes(migrated)) return migrated;
  }
  if (offered.includes(nominated)) return nominated;
  return offered[0];
}

/** The reader's main typeface, by name. */
function chosenMainTypeface() {
  return chosenTypeface(
    attributes.tf,
    attributes.t,
    mainFontsArray,
    LEGACY_FONT_ORDER.main,
    defaultTypefaces.main
  );
}

/** The reader's navigation typeface, by name. */
function chosenNavTypeface() {
  return chosenTypeface(
    attributes.ntf,
    attributes.nt,
    navFontsArray,
    LEGACY_FONT_ORDER.nav,
    defaultTypefaces.nav
  );
}

/**
 * The value written into an inline `font-family`: the family `getFontImports()`
 * declared for that typeface, with the generic it belongs to behind it.
 *
 * An inline style beats every stylesheet rule, so nothing in `css/` can supply a
 * fallback for these two declarations. Without the generic, a font file that
 * does not arrive drops the text onto whatever the browser defaults to — which
 * differs from reader to reader and is typically a serif where a sans was meant.
 */
function fontFamilyChain(prefix, typeface) {
  const generic = typefaceTable[typeface]?.generic || "sans-serif";
  return `"${prefix} ${typeface}", ${generic}`;
}

async function getUserAttributes() {
  try {
    const r = await fetch("/userattributes", {
      method: "GET",
      headers: {
        "Content-type": "application/json; charset=UTF-8",
      },
    });
    // The session has ended. A reload is a navigation, and the server sends a
    // navigation into the login.
    if (r.status === 401) {
      location.reload();
      return;
    }
    const result = r.json();
    return result;
  } catch (error) {
    console.error("An error occurred:", error);
    location.reload();
  }
}
async function setUserAttributes(attributesObject) {
  try {
    const r = await fetch("/userattributes", {
      method: "POST",
      body: JSON.stringify(attributesObject),
      headers: {
        "Content-type": "application/json; charset=UTF-8",
      },
    });
    if (r.status === 401) {
      location.reload();
    }
  } catch (error) {
    console.error("An error occurred:", error);
    location.reload();
  }
}
/**
 * Persists one preference, and carries the reader's two font choices over to
 * their names while it is there.
 *
 * Whatever the save was for: a reader who came in with only the numeric `t`/`nt`
 * leaves with `tf`/`ntf` beside them, so `LEGACY_FONT_ORDER` is read once per
 * reader and then never again. The numbers are left where they are rather than
 * removed — they are what a rollback of this change would read, and they cost a
 * few bytes of an attribute nobody is short of.
 */
async function setParam(key, value) {
  attributes[key] = value;
  attributes.tf = chosenMainTypeface();
  attributes.ntf = chosenNavTypeface();
  await setUserAttributes(attributes);
  applyAttributes();
}

let attributes = {};

/**
 * How long a page view stays hidden waiting for its preferences before showing
 * itself without them. Seconds rather than milliseconds on purpose: this exists
 * to survive a request that never answers, not to race a slow one.
 */
const revealBoundMs = 5000;
let pageRevealed = false;
let revealBound = null;

/**
 * The one place a page view is shown. `wrapInPage` and `wrapAsDocument` serve
 * the body hidden so the preferences below — font size, theme, dark mode —
 * cannot flash in their defaults before the session's own arrive; this is where
 * that period ends. Nothing else in a page view writes the property, in either
 * direction: the hot-reload script restores a scroll position and leaves
 * visibility alone.
 *
 * The value is `""` rather than a display mode. It hands the element back to the
 * stylesheets, which is what a page should do; asserting `block` would overwrite
 * whatever `css/` says about `body`. That is nothing today, and it is luck
 * rather than a guarantee.
 *
 * The second reason the period exists — a scroll offset saved before a hot
 * reload — is put back here too, and deliberately after the property is
 * cleared: a hidden body has no scroll height, so scrolling it would land at the
 * top. Both statements are one task and the browser paints once, so the first
 * frame the session sees is already at the restored offset.
 *
 * A page opened from a search result scrolls to the heading the result named,
 * in the same task and for the same reason. It runs only when the restore put
 * nothing back: the two want the same page at different offsets in exactly one
 * case — a hot reload of a page that was opened from a search — and there the
 * reader has scrolled since, so what they scrolled to wins.
 *
 * Called twice or more, it does nothing the second time: the preference request
 * and the bound `init()` arms are two callers, and whichever arrives first is
 * the one that counts. Clearing that bound is part of revealing, so the two
 * cannot both show the page and the bound cannot log after a normal load.
 */
function revealPage() {
  if (pageRevealed) return;
  pageRevealed = true;
  clearTimeout(revealBound);
  revealBound = null;

  document.body.style.display = "";
  revealOpenPage(); // Nothing had a height before
  const restored = window.safeLearnRestorePosition?.();
  if (!restored) window.safeLearnJumpToHeading?.();
  loadGuide();
}

function init() {
  // The bound on the hidden period, armed before the request it bounds. A page
  // shown in the default appearance is a worse page; a page that is never shown
  // is not a page — so the wait ends either way, and the console says which of
  // the two happened.
  revealBound = setTimeout(() => {
    console.warn(
      `[bootstrap] Showing this page without the session's preferences: ` +
        `/userattributes did not answer within ${revealBoundMs} ms.`
    );
    revealPage();
  }, revealBoundMs);

  getUserAttributes().then((user) => {
    const a = user.accessTokenDecoded.config
      ? JSON.parse(user.accessTokenDecoded.config)
      : {};
    attributes = {
      fs: a.fs || 18,
      // The reader's font choice, by name, and the position it used to be
      // stored as. The name wins where there is one; the number is read through
      // LEGACY_FONT_ORDER for a reader who has not saved anything since.
      tf: a.tf,
      ntf: a.ntf,
      // Carried across exactly as stored, with no default behind them. A
      // default here used to stand in for the deployment's own font — 2 and 1
      // were Inter in both directories on the day the order was captured — and
      // that is now nominated by name in `defaultTypefaces`. While a default
      // stood here it could not be reached: every reader arrived carrying a
      // position, LEGACY_FONT_ORDER resolved it, and `chosenTypeface` returned
      // before it ever looked at the nomination. So these read a stored number
      // and nothing else, and a reader who stored none falls through to the
      // nominated typeface, which is the point.
      t: a.t,
      nt: a.nt,
      s: a.s || 1.6,
      // The colour scheme: 0 light, 1 dark, 2 the device's. The theme is
      // carried as stored, as the language below is.
      dm: Number(a.dm) || 0,
      th: a.th,
      // What the root opens, as stored: the server reads a missing one
      // (`reader-lesson-log-entry`). `sl` is what stood in its place before.
      sl: a.sl,
      st: a.st,
      vt: a.vt || 0,
      va: a.va || 0,
      ve: a.ve || 0,
      // The interface language and the format (`ui-language`), carried as
      // stored: the server validates and defaults them, and a key left out
      // here would be dropped by the next save of any other preference.
      lang: a.lang,
      loc: a.loc,
      // Whether the material view is closed (`t`), and the course that leads (`reader-topic-tabs`),
      // as stored too: the server reads a missing or outdated one.
      sv: a.sv,
      gc: a.gc,
    };
    applyAttributes();
    revealPage();
  });
}

const darkModeAffectedElements = [
  "body",
  "#markdown-content",
  "#sidebar",
  "#topbar",
  "#topdown-menu",
  "#searchField",
  ".sidebar-dirlist a",
  ".sl-content-pane",
];

/** What a device's setting says, for a reader who follows it. */
const deviceIsDark = window.matchMedia("(prefers-color-scheme: dark)");

/**
 * Shows the colour scheme in effect. The reader's stylesheets hang on the
 * attribute of `<html>`, which the server wrote for the first paint; the exam
 * module's and the administration's still ask for `.dark-mode`.
 */
function applyScheme() {
  const scheme = ["light", "dark", "system"][attributes.dm] ?? "light";
  document.documentElement.dataset.slScheme = scheme;
  const dark = scheme === "dark" || (scheme === "system" && deviceIsDark.matches);
  for (const element of document.querySelectorAll(darkModeAffectedElements.join(", "))) {
    element.classList.toggle("dark-mode", dark);
  }
  for (const button of document.querySelectorAll("#schemeChoice button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.value) === attributes.dm));
  }
}
deviceIsDark.addEventListener("change", applyScheme);

function applyAttributes() {
  applyScheme();
  const mainTypeface = chosenMainTypeface();
  const navTypeface = chosenNavTypeface();

  const mainContent = document.getElementById("markdown-content");
  if (mainContent) {
    mainContent.style.fontSize = attributes.fs + "px";
    mainContent.style.fontFamily = fontFamilyChain("main", mainTypeface);
    mainContent.style.lineHeight = attributes.s;
  }

  // In the top bar, and in the settings menu where that has no room for it.
  for (const id of ["studentTeacherFs", "studentTeacherMenuFs"]) {
    const teacherSwitch = document.getElementById(id);
    if (teacherSwitch) teacherSwitch.checked = attributes.vt === 0;
  }
  // `va` drives the `#optional` blocks, `ve` the `#variant-private` /
  // `#variant-public` switch.
  let tscb = document.getElementById("optionalFs");
  if (tscb) {
    tscb.checked = attributes.va === 1;
  }
  tscb = document.getElementById("variantFs");
  if (tscb) {
    tscb.checked = attributes.ve === 1;
  }

  const navChain = fontFamilyChain("nav", navTypeface);
  const navFont = document.querySelectorAll(".nav-font");
  navFont.forEach((item) => {
    item.style.fontFamily = navChain;
  });

  const selectControl = document.getElementById("mainFontSelect");
  if (selectControl) {
    selectControl.value = mainTypeface;
  }
  const navSelectControl = document.getElementById("navFontSelect");
  if (navSelectControl) {
    navSelectControl.value = navTypeface;
  }
}
function fontBigger() {
  let v = attributes.fs + 1;
  if (v > 50) v = 50;
  setParam("fs", v);
}
function fontStandard() {
  setParam("fs", 18);
}
function fontSmaller() {
  let v = attributes.fs - 1;
  if (v < 1) v = 1;
  setParam("fs", v);
}
function spacingBigger() {
  let v = attributes.s + 0.1;
  if (v > 5) v = 5;
  setParam("s", v);
}
function spacingStandard() {
  setParam("s", 1.6);
}
function spacingSmaller() {
  let v = attributes.s - 0.1;
  if (v < 1) v = 1;
  setParam("s", v);
}

function mainFontChange(typeface) {
  setParam("tf", typeface);
}
function navFontChange(typeface) {
  setParam("ntf", typeface);
}

/** The colour scheme and the theme show at once, and are stored behind that. */
function setScheme(value) {
  attributes.dm = Number(value);
  applyScheme();
  setParam("dm", attributes.dm);
}
function setTheme(name) {
  document.documentElement.dataset.slTheme = name;
  setParam("th", name);
}

/** What the root opens: `h`, `l` or `v`. `sl` goes along for an older page still open, and for a rollback. */
function setStart(value) {
  for (const button of document.querySelectorAll("#startChoice button")) {
    button.setAttribute("aria-pressed", String(button.dataset.value === value));
  }
  attributes.sl = value === "v" ? 1 : 0;
  setParam("st", value);
}

function toggleViewTeacher() {
  let v = attributes.vt === 0 ? 1 : 0;
  setParam("vt", v).then(() => {
    setTimeout(() => {
      location.reload();
    }, 1000);
  });
}
function toggleViewOptional() {
  let v = attributes.va === 0 ? 1 : 0;
  setParam("va", v).then(() => {
    setTimeout(() => {
      location.reload();
    }, 1000);
  });
}
function toggleViewVariant() {
  let v = attributes.ve === 0 ? 1 : 0;
  setParam("ve", v).then(() => {
    setTimeout(() => {
      location.reload();
    }, 1000);
  });
}

/**
 * The language and the format of the interface. Both are rendered by the
 * server, so the page reloads to show them.
 */
function setLanguage(lang) {
  setParam("lang", lang).then(() => {
    setTimeout(() => {
      location.reload();
    }, 1000);
  });
}
function setLocale(loc) {
  setParam("loc", loc).then(() => {
    setTimeout(() => {
      location.reload();
    }, 1000);
  });
}

/*
 * This script is used to resize the right panel by dragging the border.
 */
const panel = document.getElementById("sidebar");

// The width and the pointer where the drag began: the width follows from
// them, so the handle meets the pointer again after it went past a bound.
let dragFrom;
function resize(e) {
  setSidebarWidth(dragFrom.width + e.x - dragFrom.x);
}

function setSidebarWidth(width) {
  const bounded = Math.max(250, Math.min(360, width));
  const keepPlace = window.matchMedia("(max-width: 1024px)").matches ? () => {} : holdReadingPlace();
  document.documentElement.style.setProperty("--sl-sidebar-width", `${bounded}px`);
  keepPlace();
  document.querySelector(".sl-sidebar-resize")?.setAttribute("aria-valuenow", String(bounded));
}

panel.addEventListener(
  "mousedown",
  function (e) {
    if (!e.target.closest(".sl-sidebar-resize")) return;
    e.preventDefault();
    dragFrom = { x: e.x, width: parseInt(getComputedStyle(panel).width, 10) };
    document.documentElement.classList.add("sl-sidebar-resizing");
    document.addEventListener("mousemove", resize, false);
  },
  false
);

const sidebarResizeHandle = document.querySelector(".sl-sidebar-resize");
if (sidebarResizeHandle) {
  const initialWidth = parseInt(getComputedStyle(panel).width, 10);
  sidebarResizeHandle.setAttribute("aria-valuenow", String(initialWidth));
  sidebarResizeHandle.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.shiftKey ? 20 : 10;
    const width = parseInt(getComputedStyle(panel).width, 10);
    setSidebarWidth(width + (event.key === "ArrowRight" ? step : -step));
  });
}

document.addEventListener(
  "mouseup",
  function () {
    document.removeEventListener("mousemove", resize, false);
    document.documentElement.classList.remove("sl-sidebar-resizing");
  },
  false
);

window.addEventListener("blur", () => {
  document.removeEventListener("mousemove", resize, false);
  document.documentElement.classList.remove("sl-sidebar-resizing");
});
