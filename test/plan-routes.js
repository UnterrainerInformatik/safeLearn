/**
 * The planning routes (`exam/routes-plan.js`), with those of the board
 * (`exam/routes-board.js`), without a browser and a server:
 * `planRoutes` registers them on a router that only remembers them, and
 * `call` runs one as the holder of `who`, with the request a verified token
 * builds. Shared by the unit checks that ask a route and not its function.
 */

import express from "express";

import { registerBoardRoutes } from "../exam/routes-board.js";
import { registerPlanRoutes } from "../exam/routes-plan.js";
import { createUndoStore, registerUndoRoute } from "../exam/undo.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";

/** Claims of a person whose directory entry lies in `ou`, as introspection answers them. */
const claims = (username, name, ou) => ({ preferred_username: username, name, ldap: `CN=${name},${ou},DC=example` });
export const people = {
  teacher: claims("tdent", "Teacher Dent", "OU=Teachers"),
  otherTeacher: claims("tother", "Teacher Other", "OU=Teachers"),
  admin: claims("tadmin", "Teacher Admin", "OU=Teachers,OU=Admin"),
  student: claims("anna", "Anna Student", "OU=Students"),
};

/** `{ call, routes }` over the planning routes of `db`; `routes` lists `{ method, path }` as registered. */
export function planRoutes(db, periods) {
  const router = express.Router();
  const handle = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res, next)).catch(next);
  const undo = createUndoStore();
  registerPlanRoutes(router, { db, handle, startPage: () => null, periods, undo, directory: () => ({ people: null }) });
  // The board of a class (`class-curriculum`), where a block is placed for a class: it shares the module's one Undo store.
  registerBoardRoutes(router, { db, handle, startPage: () => null, undo, periods });
  registerUndoRoute(router, { db, handle, undo });
  const routes = router.stack.flatMap((layer) => (layer.route ? Object.keys(layer.route.methods).map((method) => ({ method, path: layer.route.path })) : []));

  /** Answers `{ status, json, undo }`; a refusal that is thrown comes back as its `error` with its status. */
  // `view` is how the asking page shows a curriculum (header `Exam-View`): `subject` or `grade 4`.
  // `line` is the line the asking page shows (header `Exam-Line`, `curriculum-lines`): its competences, covers and ticks are what a write changes.
  const call = (method, path, body = undefined, { who = people.teacher, view = null, line = null } = {}) =>
    new Promise((resolve) => {
      const url = new URL(`/api${path}`, "http://localhost");
      const headers = {};
      let status = 200;
      const res = {
        set: (name, value) => ((headers[name] = value), res),
        status: (code) => ((status = code), res),
        json: (json) => resolve({ status, json, undo: headers["Exam-Undo"] ?? null }),
      };
      const req = Object.assign(mcpRequestFor(who), { method: method.toUpperCase(), url: `${url.pathname}${url.search}`, originalUrl: `${url.pathname}${url.search}`, query: Object.fromEntries(url.searchParams), body });
      if (view) req.headers = { ...(req.headers ?? {}), "exam-view": view };
      if (line !== null) req.headers = { ...(req.headers ?? {}), "exam-line": String(line) };
      router(req, res, (error) => resolve({ status: error?.status ?? (error ? 500 : 404), error: error ?? null, json: null, undo: null }));
    });
  return { call, routes };
}
