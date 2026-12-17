---
name: gerald-uses-firefox
description: Gerald looks at htl.dev in Firefox; the Puppeteer harness is Chromium only and can miss Firefox layout bugs
metadata:
  node_type: memory
  type: project
  originSessionId: 5031d3ea-46fb-4e47-bb52-a3f2aa51574b
  modified: 2026-12-17T18:34:02.019Z
---

Gerald views safeLearn/secureLectures in Firefox (Linux). The Puppeteer harness and the screenshot driver run Chromium only. On 2026-12-17 the pool table looked fine in every harness shot but shrank to its count/date columns in Firefox: `css/markdown.css` makes content tables `display: block; width: fit-content` (behind `#markdown-content`), and Firefox sized that without a `max-width: 0` cell.

**Why:** a UI change was accepted on Chromium screenshots alone and broke for him on the first look.

**How to apply:** for layout changes (table widths, fit-content, grid min-content), also measure in Firefox headless: Puppeteer 25 launches it with `{ browser: "firefox", executablePath: "/usr/bin/firefox" }`. A static HTML page with the real CSS files is enough, so no login is needed. Related: [[browser-verification]].
