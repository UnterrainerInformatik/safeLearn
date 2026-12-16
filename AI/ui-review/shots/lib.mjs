// Shared by the step files: opening a page, waiting for it to settle, shooting.
import fs from "node:fs";
import path from "node:path";

export const desktop = { width: 1440, height: 900, deviceScaleFactor: 1 };
export const mobile = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until the page is shown and its embedded elements stopped changing. */
export async function settle(page, extra = 500) {
  await page.waitForFunction(() => document.body && getComputedStyle(document.body).display !== "none", { timeout: 15000 }).catch(() => {});
  await page.waitForNetworkIdle({ idleTime: 500, timeout: 5000 }).catch(() => {});
  // The document's size holding still over half a second.
  let last = "";
  for (let i = 0; i < 12; i++) {
    const now = await page.evaluate(() => `${document.documentElement.scrollHeight}/${document.body.innerText.length}`).catch(() => "");
    if (now === last) break;
    last = now;
    await sleep(250);
  }
  await sleep(extra);
}

/** Opens `route` in `session` at `viewport` and settles. Answers how long the page took. */
export async function open(ctx, session, route, viewport = desktop) {
  const page = session.page;
  await page.setViewport(viewport);
  const started = Date.now();
  await ctx.harness.openPage(page, route, "body", { timeout: 30000 }).catch(async (error) => {
    ctx.log("open failed", route, String(error.message).slice(0, 200));
  });
  await settle(page);
  return Date.now() - started;
}

/** What the page reports for the review: overflow, console errors, status. */
export async function facts(ctx, page) {
  // The harness confines a page to known hosts and cuts the hot-reload stream; that is not the app's fault.
  const errors = ctx.harness.consoleErrors(page).filter((line) => !line.includes("/hot-reload"));
  const layout = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const wide = [];
    for (const el of document.querySelectorAll("body *")) {
      const box = el.getBoundingClientRect();
      if (box.width > 0 && box.right > width + 2 && !el.closest("[hidden]")) {
        let scroller = el.parentElement;
        let scrolls = false;
        while (scroller && scroller !== document.body) {
          const o = getComputedStyle(scroller).overflowX;
          if (o === "auto" || o === "scroll" || o === "hidden") { scrolls = true; break; }
          scroller = scroller.parentElement;
        }
        if (!scrolls) wide.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.split(/\s+/).join(".") : ""}:${Math.round(box.right)}`);
      }
    }
    return {
      url: location.pathname + location.search,
      title: document.title,
      docWidth: document.documentElement.scrollWidth,
      viewWidth: width,
      height: document.documentElement.scrollHeight,
      overflowing: [...new Set(wide)].slice(0, 8),
      errorShown: [...document.querySelectorAll(".sl-embed-error, .sl-error, [role=alert]")].map((el) => el.textContent.trim().slice(0, 120)).filter(Boolean).slice(0, 4),
    };
  }).catch((error) => ({ failed: String(error) }));
  return { ...layout, consoleErrors: errors.slice(0, 5) };
}

/**
 * A PNG of the page as it stands. `whole` grows the viewport to the document's
 * height first, so the picture holds the whole page in its real layout
 * (Puppeteer's own full-page capture distorts the fixed navigation); otherwise
 * it is the viewport as a reader sees it.
 */
export async function snap(ctx, session, name, note = "", { whole = true } = {}) {
  const file = path.join(ctx.out, `${name}.png`);
  const page = session.page;
  const viewport = page.viewport();
  const info = await facts(ctx, page);
  if (whole) {
    const height = Math.min(Math.max(info.height ?? viewport.height, viewport.height), 9000);
    if (height > viewport.height) {
      await page.setViewport({ ...viewport, height });
      await sleep(350);
      // A page that grows with its viewport is measured once more.
      const again = await page.evaluate(() => document.documentElement.scrollHeight).catch(() => height);
      if (again > height && again <= 9000) {
        await page.setViewport({ ...viewport, height: again });
        await sleep(250);
      }
    }
  }
  await page.screenshot({ path: file });
  if (whole) await page.setViewport(viewport);
  const record = { file: `${name}.png`, note, bytes: fs.statSync(file).size, ...info };
  ctx.shots = ctx.shots ?? [];
  ctx.shots.push(record);
  ctx.log("shot", record);
  return record;
}

/** Opens and shoots at both sizes: `d-<name>` and `m-<name>`. */
export async function both(ctx, session, name, route, note = "") {
  ctx.harness.forgetConsoleErrors();
  const ms = await open(ctx, session, route, desktop);
  await snap(ctx, session, `d-${name}`, `${route} ${note} [ready after ${ms} ms]`);
  ctx.harness.forgetConsoleErrors();
  await open(ctx, session, route, mobile);
  await snap(ctx, session, `m-${name}`, `${route} ${note} (390 px)`);
  await session.page.setViewport(desktop);
}

/**
 * An interaction state at 1440x900: opens `route`, runs `act(page)`, and
 * shoots the viewport. A failing `act` is logged and the page shot as it is.
 */
export async function state(ctx, session, name, route, note, act, { viewport = desktop } = {}) {
  ctx.harness.forgetConsoleErrors();
  if (route) await open(ctx, session, route, viewport);
  let failed = "";
  try {
    await act(session.page);
  } catch (error) {
    failed = ` ACT FAILED: ${String(error?.message ?? error).slice(0, 160)}`;
  }
  await sleep(600);
  return snap(ctx, session, name, `${route ?? "(same page)"} ${note}${failed}`, { whole: false });
}

/**
 * Clicks the `index`-th visible element matching `selector`, scrolled into the
 * middle first. The click is the element's own (`el.click()`), and a field is
 * focused as well, so a sticky header lying over the element does not matter.
 */
export async function clickNth(page, selector, index = 0, { text = null } = {}) {
  const found = await page.evaluate(
    (selector, index, text) => {
      const all = [...document.querySelectorAll(selector)].filter((el) => el.getClientRects().length > 0 && (text === null || el.textContent.includes(text)));
      const el = all[index];
      if (!el) return `no visible ${selector}${text ? ` with "${text}"` : ""} #${index} (${all.length} found)`;
      el.scrollIntoView({ block: "center", inline: "center" });
      if (el.matches("input, textarea, select")) el.focus();
      el.click();
      return null;
    },
    selector, index, text
  );
  if (found) throw new Error(found);
  await sleep(600);
}

/** The clickable things of the page, to find triggers by. */
export async function controls(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("button, summary, select, a[role=button], [data-action], input:not([type=hidden])")]
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => {
        const cls = typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).join(".") : "";
        const data = Object.entries(el.dataset).map(([k, v]) => `${k}=${String(v).slice(0, 20)}`).join(",");
        const text = (el.textContent || el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 40);
        return `${el.tagName.toLowerCase()}${cls}${data ? `[${data}]` : ""}${el.getAttribute("aria-label") ? ` aria="${el.getAttribute("aria-label").slice(0, 40)}"` : ""} "${text}"`;
      })
  );
}

/** A request from inside the session's page, with its cookies; `body` is sent as JSON. */
export async function api(ctx, session, method, route, body) {
  return session.page.evaluate(
    async (address, method, body) => {
      const headers = { Accept: "application/json" };
      if (body !== undefined) headers["Content-Type"] = "application/json";
      const response = await fetch(address, { method, credentials: "include", headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await response.text();
      let json = null;
      try { json = JSON.parse(text); } catch { json = text.slice(0, 200); }
      return { status: response.status, json };
    },
    `${ctx.base}${route}`, method, body
  );
}

/** The controls grouped by tag and class, each with a count and one example. */
export async function controlKinds(page) {
  return page.evaluate(() => {
    const kinds = new Map();
    for (const el of document.querySelectorAll("#markdown-content button, #markdown-content summary, #markdown-content select, #markdown-content input, #markdown-content textarea, #markdown-content [tabindex], #markdown-content a.sl-exam-action, .sl-exam-bar button, .sl-exam-bar select, .sl-exam-bar a, dialog[open] button, dialog[open] input, dialog[open] select")) {
      if (el.getClientRects().length === 0) continue;
      const cls = typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).join(".") : "";
      const key = `${el.tagName.toLowerCase()}${cls}`;
      const text = (el.textContent || el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 36);
      const entry = kinds.get(key) ?? { n: 0, text };
      entry.n += 1;
      kinds.set(key, entry);
    }
    return [...kinds].map(([key, { n, text }]) => `${n}x ${key} "${text}"`);
  });
}
