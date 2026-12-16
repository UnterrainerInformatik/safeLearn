/**
 * The route that corrects a stored handout path (`corpus-references`,
 * nav-name-parser-and-references design D9). The list itself is read by the
 * administration page, through the module's `unresolvedHandouts`.
 */

import { classScope, requireTeacher } from "./gate.js";
import { correctHandout } from "./references.js";

export function registerReferenceRoutes(router, { db, handle }) {
  router.put(
    "/api/references/handout",
    requireTeacher,
    handle(async (req, res) => {
      res.json(correctHandout(db, await classScope(db, req), req.body ?? {}));
    })
  );
}
