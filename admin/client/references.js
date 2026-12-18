/**
 * The page "References" (`corpus-references`): what points at nothing. The
 * wiki links that are ambiguous or dead as of the last scan, and - with the
 * exam module - the stored handout paths that name no page. The page changes
 * no file; a stored path is replaced only by the teacher's click on a page of
 * the same file name, through the exam module's route.
 */

import { element, fetchJson, loadI18n } from "./i18n.js";

const root = document.getElementById("slAdmin");
const { t, format } = await loadI18n();

const addressOf = (path) => `/md/${path.split("/").map(encodeURIComponent).join("/")}`;

function link(href, text, className = null) {
  const node = element("a", className, text);
  node.href = href;
  return node;
}

/** One of the page's parts: heading, count, what it means, and its entries or that there are none. */
function part(id, heading, count, hint, none, entries) {
  const block = element("section", "sl-admin-references");
  block.dataset.part = id;
  const title = element("h2", null, `${heading} `);
  title.append(element("span", "sl-admin-reference-count", `(${format.number(count, 0)})`));
  block.append(title, element("p", "sl-admin-scanned", count === 0 ? none : hint));
  if (count > 0) {
    const list = element("ul", "sl-admin-reference-list");
    list.append(...entries);
    block.append(list);
  }
  return block;
}

/** An unresolved wiki link: the page it stands on, the link as written, and what it could mean or may have meant. */
function linkEntry({ page, link: written, suggestions = [], candidates = suggestions }) {
  const entry = element("li", "sl-admin-reference");
  entry.append(link(addressOf(page), page), element("code", "sl-admin-reference-link", written));
  if (candidates.length > 0) {
    const list = element("ul", "sl-admin-paths");
    for (const candidate of candidates) {
      const item = element("li");
      item.append(link(addressOf(candidate), candidate));
      list.append(item);
    }
    entry.append(element("span", "sl-admin-scanned", t("app.admin.references.candidates")), list);
  }
  return entry;
}

const kindLabels = {
  test: () => t("app.admin.references.kindTest"),
  project: () => t("app.admin.references.kindProject"),
  homework: () => t("app.admin.references.kindHomework"),
  curriculum: () => t("app.admin.references.kindCurriculum"),
  plan: () => t("app.admin.references.kindPlan"),
  "course-info": () => t("app.admin.references.kindCourseInfo"),
};

/** Where a curriculum's, a plan's and a course's path is chosen anew. */
const groupLinks = {
  curriculum: () => t("app.admin.references.openCurriculum"),
  plan: () => t("app.admin.references.openPlan"),
  "course-info": () => t("app.admin.references.openCourse"),
};

const partLabels = {
  test: (label) => t("app.admin.references.groupLabel", { label }),
  project: (label) => t("app.admin.references.handoutLabel", { label }),
};

/** Stores `to` for the handout, then draws the lists anew; a refusal is shown at the entry. */
async function apply(handout, to, buttons, status) {
  for (const button of buttons) button.disabled = true;
  const { kind, id, part: handoutPart, path: from } = handout;
  try {
    const response = await fetch("/exam/api/references/handout", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ kind, id, part: handoutPart, from, to }),
    });
    if (!response.ok) {
      const answer = await response.json().catch(() => ({}));
      throw Object.assign(new Error(`The correction answered ${response.status}.`), { shown: answer.error });
    }
  } catch (error) {
    console.error("[admin] The stored handout could not be corrected:", error);
    status.textContent = error.shown ?? t("app.admin.failed");
    for (const button of buttons) button.disabled = false;
    return;
  }
  await refresh(t("app.admin.references.applied"));
}

/** A stored path that names no page: what it belongs to, the path, and the pages of its file name to choose from. */
function handoutEntry(handout) {
  const entry = element("li", "sl-admin-reference");
  entry.dataset.handout = [handout.kind, handout.id, handout.part].filter((value) => value !== null).join("-");
  const names = [kindLabels[handout.kind](), handout.name];
  if (handout.label !== null) names.push(partLabels[handout.kind](handout.label));
  // A curriculum belongs to no class; a curriculum and a plan name how many of their rows hold the path.
  const owner = handout.className === null ? names.join(" - ") : `${names.join(" - ")} - ${handout.className.toUpperCase()} ${handout.subject}, ${handout.year}`;
  const counted = handout.count > 1 || handout.kind === "curriculum" || handout.kind === "plan" ? ` (${t("app.admin.references.rows", { count: handout.count })})` : "";
  const head = element("div", null, `${owner}${counted}`);
  entry.append(head, element("code", "sl-admin-reference-link", handout.path));

  const actions = element("div", "sl-admin-reference-actions");
  if (!handout.editable) {
    actions.append(element("span", null, t("app.admin.references.yearClosed")));
  } else if (handout.candidates.length === 0) {
    actions.append(element("span", null, t("app.admin.references.noCandidate")));
  } else {
    const several = handout.candidates.length > 1;
    const status = element("div", "sl-admin-error");
    status.setAttribute("role", "status");
    const buttons = [];
    const list = element("ul", "sl-admin-reference-candidates");
    for (const candidate of handout.candidates) {
      const button = element("button", "sl-button sl-admin-apply", t("app.admin.references.apply"));
      button.type = "button";
      button.dataset.path = candidate;
      button.setAttribute("aria-label", `${t("app.admin.references.apply")}: ${candidate}`);
      button.addEventListener("click", () => apply(handout, candidate, buttons, status));
      buttons.push(button);
      const item = element("li");
      item.append(link(addressOf(candidate), candidate), button);
      list.append(item);
    }
    actions.append(element("span", null, several ? t("app.admin.references.movedToOne") : t("app.admin.references.movedTo")), list, status);
  }
  actions.append(link(handout.href, handout.kind in groupLinks ? groupLinks[handout.kind]() : t("app.admin.references.chooseHandout"), "sl-admin-choose"));
  entry.append(actions);
  return entry;
}

function draw({ scannedAt, ambiguous, dead, handouts }, message) {
  const blocks = [];
  if (message !== null) {
    const said = element("p", "sl-admin-applied", message);
    said.setAttribute("role", "status");
    blocks.push(said);
  }
  if (scannedAt === null) {
    blocks.push(element("p", "sl-admin-count", t("app.admin.references.noScan")));
  } else {
    if (ambiguous.length + dead.length + (handouts?.length ?? 0) === 0) blocks.push(element("p", "sl-admin-count", t("app.admin.references.noneAtAll")));
    blocks.push(element("p", "sl-admin-scanned", t("app.admin.references.scannedAt", { time: format.dateTime(scannedAt) })));
    // What can be repaired here stands first, the long list of dead links last.
    if (handouts !== null) {
      blocks.push(part("handouts", t("app.admin.references.handouts"), handouts.length, t("app.admin.references.handoutsHint"), t("app.admin.references.handoutsNone"), handouts.map(handoutEntry)));
    }
    blocks.push(
      part("ambiguous", t("app.admin.references.ambiguous"), ambiguous.length, t("app.admin.references.ambiguousHint"), t("app.admin.references.ambiguousNone"), ambiguous.map(linkEntry)),
      part("dead", t("app.admin.references.dead"), dead.length, t("app.admin.references.deadHint"), t("app.admin.references.deadNone"), dead.map(linkEntry))
    );
  }
  root.replaceChildren(...blocks);
}

async function refresh(message = null) {
  try {
    draw(await fetchJson("/admin/api/references"), message);
  } catch (error) {
    console.error("[admin] The references could not be read:", error);
    root.replaceChildren(element("p", "sl-admin-error", t("app.admin.failed")));
  }
}

await refresh();
