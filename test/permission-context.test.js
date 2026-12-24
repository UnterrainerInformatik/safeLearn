/**
 * The permission context: one lookup, one role set, one clock per request.
 *
 * `hasSomeRoles` used to rebuild everything it needed on every call, including
 * an uncached fetch against the identity provider's account endpoint. One page
 * view of the production corpus asked it about a hundred and forty times. What
 * this file guards is that the question is now resolved once and that every
 * check of a request is answered from that one resolution - the property the
 * change buys, and one nothing else in the suite would notice losing.
 *
 * Unit-level, not a live-Keycloak check, in the shape of
 * `test/directory-service.test.js`: `fetch` is stubbed here rather than calling
 * the shared demo realm, because what is being counted is how often the
 * application asks, which a real realm cannot be made to report.
 * `test/checks/permissions.js` covers the same property against the real thing.
 *
 * `getClientRoles` reads the `keycloak.json` the middleware parses in
 * `initKeycloak`, which never runs here, so the sessions below carry their roles
 * the other two ways a session can: the LDAP groups in `rolesCalculated` and the
 * display name.
 */

import assert from "node:assert/strict";
import { afterEach, describe, mock, test } from "node:test";

import { getPermissionContext } from "../permission-context.js";
import { setUserAttribute } from "../middlewares/keycloak-middleware.js";
import { hasSomeRoles, identityOf } from "../utils.js";
import { filterForbiddenSegments, parseFirstLineForPermissions, resolveFileVisibility } from "../obsidian.js";
import { handoutViews } from "../permission-context.js";

const originalFetch = global.fetch;
const originalConsoleError = console.error;

/** How often the stub was asked for the account since it was installed. */
let lookups = 0;

afterEach(() => {
  global.fetch = originalFetch;
  console.error = originalConsoleError;
  mock.timers.reset();
});

/** A session as passport leaves it on `req`, carrying `groups` as LDAP roles. */
function session(groups = {}, name = "Stu Dent") {
  return {
    user: {
      name,
      preferred_username: "sdent",
      accessToken: "access-token",
      accessTokenDecoded: {},
      keycloakConfig: {
        "auth-server-url": "https://identity.example/",
        realm: "demo",
        resource: "safelearn",
      },
      rolesCalculated: JSON.stringify(groups),
    },
  };
}

const teacherSession = () => session({ teacher: true }, "Tea Cher");

/** What the account endpoint answers with: every attribute inside an array. */
function accountBody(preferences) {
  return {
    id: "0000-1111",
    username: "sdent",
    emailVerified: true,
    userProfileMetadata: { attributes: [] },
    attributes: {
      config: [JSON.stringify(preferences)],
      lastVisitedUrl: ["/md/test-md-file.md"],
    },
  };
}

/**
 * Answers the account endpoint with `preferences`, counting the calls. `gate`,
 * when given, is awaited before answering, so a check can start while the
 * lookup is still in flight.
 */
function stubAccount(preferences, gate = null) {
  lookups = 0;
  global.fetch = async () => {
    lookups += 1;
    if (gate) await gate;
    return { ok: true, json: async () => accountBody(preferences) };
  };
}

/** Answers every account request with a failure. */
function stubFailingAccount(status = 503) {
  lookups = 0;
  global.fetch = async () => {
    lookups += 1;
    return { ok: false, status, text: async () => "Service Unavailable" };
  };
}

/** Collects what the application logged while `load` ran. */
async function whileLogging(load) {
  const logged = [];
  console.error = (...args) => logged.push(args.map(String).join(" "));
  try {
    await load();
  } finally {
    console.error = originalConsoleError;
  }
  return logged;
}

describe("how often a request asks the identity provider", () => {
  test("answers many checks of one request from one lookup", async () => {
    stubAccount({ vt: 1, ve: 0, va: 0 });
    const req = teacherSession();

    for (let i = 0; i < 25; i++) {
      await hasSomeRoles(req, ["teacher"], true);
    }

    assert.equal(
      lookups,
      1,
      "every check of one request must be answered from the context the first one built"
    );
  });

  test("asks nothing for a request that evaluates no directive", async () => {
    stubAccount({ vt: 1 });
    const req = teacherSession();

    assert.equal(await hasSomeRoles(req, []), true, "a directive naming no role grants everyone");
    assert.equal(await hasSomeRoles(req, ["   "]), true);

    assert.equal(lookups, 0, "a request that asks no permission question must cost no lookup");
    assert.ok(!req.permissionContext, "and must not have built a context either");
  });

  test("answers checks started before the first one resolves from the same lookup", async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    stubAccount({ vt: 1 }, gate);
    const req = teacherSession();

    // The fan-out in `removeForbiddenContent`: every block of a document starts
    // its check before any of them has finished.
    const checks = Promise.all(
      Array.from({ length: 12 }, () => hasSomeRoles(req, ["teacher"], true))
    );
    release();
    const answers = await checks;

    assert.deepEqual(answers, Array.from({ length: 12 }, () => true));
    assert.equal(
      lookups,
      1,
      "a context that is only stored once it resolves would leave every concurrent check building one of its own"
    );
  });
});

describe("the role set a request is judged by", () => {
  test("a downgraded check leaves the following check unchanged, in either order", async () => {
    // The student view: a teacher looking at the corpus the way a student sees
    // it. The downgrade applies to the check that asks for it and to no other.
    stubAccount({ vt: 0 });

    const downgradedFirst = teacherSession();
    assert.equal(
      await hasSomeRoles(downgradedFirst, ["teacher"], true),
      false,
      "with the teacher view off, a check that allows the override is decided as a student"
    );
    assert.equal(
      await hasSomeRoles(downgradedFirst, ["teacher"]),
      true,
      "a check that does not allow the override must still see the session's real roles"
    );

    const downgradedSecond = teacherSession();
    assert.equal(await hasSomeRoles(downgradedSecond, ["teacher"]), true);
    assert.equal(
      await hasSomeRoles(downgradedSecond, ["teacher"], true),
      false,
      "and the order the two are asked in must not change either answer"
    );

    const context = await getPermissionContext(downgradedFirst);
    assert.ok(
      context.full.roles.has("teacher") && context.full.roles.has("teachers"),
      "the downgrade selects the student-view set; it must never delete from the shared one"
    );
    assert.ok(!context.studentView.roles.has("teacher"));
    assert.ok(!context.studentView.roles.has("teachers"));
    assert.ok(!context.studentView.roles.has("admin"));
  });

  test("grants no session a role inherited from Object.prototype", async () => {
    stubAccount({ vt: 1 });
    const req = teacherSession();

    for (const inherited of ["constructor", "__proto__", "toString", "valueOf"]) {
      assert.equal(
        await hasSomeRoles(req, [inherited], true),
        false,
        `@@@ ${inherited} must address nobody - on a plain object it addressed everybody`
      );
      assert.equal(await hasSomeRoles(req, [inherited]), false);
    }
  });
});

describe("a lookup that fails", () => {
  test("settles the whole request on the default preferences, with its roles intact", async () => {
    stubFailingAccount();
    const req = teacherSession();

    const logged = await whileLogging(async () => {
      const context = await getPermissionContext(req);

      assert.equal(context.lookupFailed, true);
      assert.deepEqual(
        context.preferences,
        { ve: 0, vt: 0, va: 0, lang: "en", loc: "de-AT", dm: 0, th: "tabellenbuch" },
        "the defaults are the narrowest values the preferences can take, so a failure only takes content away"
      );

      // The roles never came from the lookup: they are in the session and in the
      // access token, so a failed lookup cannot change who the session is.
      assert.equal(await hasSomeRoles(req, ["teacher"]), true);
      assert.equal(
        await hasSomeRoles(req, ["teacher"], true),
        false,
        "the teacher view reads as off, so a check allowing the override is decided as a student"
      );
      assert.equal(await hasSomeRoles(req, ["#optional"]), false, "answers stay hidden");
      assert.equal(await hasSomeRoles(req, ["#variant-public"]), true, "and the practice variant is shown");

      // Every check of this request sees what the first one settled on.
      for (let i = 0; i < 10; i++) {
        assert.equal(await hasSomeRoles(req, ["teacher"], true), false);
      }
    });

    assert.equal(lookups, 1, "a failed lookup must not be retried once per check");
    const failures = logged.filter((line) => line.includes("Error fetching current attributes"));
    assert.equal(
      failures.length,
      1,
      `the failure belongs in the log once for the request, not once per directive; logged: ${logged.length}`
    );
  });

  test("carries nothing into the next request", async () => {
    stubFailingAccount();
    const failing = teacherSession();
    await whileLogging(() => hasSomeRoles(failing, ["teacher"], true));

    stubAccount({ vt: 1 });
    const succeeding = teacherSession();
    assert.equal(
      await hasSomeRoles(succeeding, ["teacher"], true),
      true,
      "a request that can read the preferences is decided against the stored ones"
    );
  });
});

describe("the reference time a request compares windows against", () => {
  /** A whole-file directive open to teachers until `end`. */
  const openUntil = (end) => [{ role: "teacher", window: { start: null, end } }];

  test("is fixed for the request, even across the moment a window closes", async () => {
    const startedAt = Date.UTC(2030, 0, 1, 12, 0, 0);
    mock.timers.enable({ apis: ["Date"], now: startedAt });
    stubAccount({ vt: 1 });

    const closesAt = startedAt + 5 * 60 * 1000;
    const req = teacherSession();

    const first = await resolveFileVisibility(req, openUntil(closesAt));
    assert.equal(first.visible, true, "the window is open when the request starts");

    // The page is still being assembled when the window closes.
    mock.timers.setTime(startedAt + 10 * 60 * 1000);

    const last = await resolveFileVisibility(req, openUntil(closesAt));
    assert.equal(
      last.visible,
      true,
      "the last directive of a page must be decided against the time its first one was"
    );

    // A control, so the check cannot pass because the window never closed: the
    // next request reads the clock again and finds it shut.
    const next = await resolveFileVisibility(teacherSession(), openUntil(closesAt));
    assert.equal(next.visible, false);
    assert.equal(next.reason, "outside-window");
  });
});

describe("the identity a request is recorded under", () => {
  test("is the username, trimmed and lowercased, never the Keycloak id", () => {
    const req = { user: { sub: "0000-1111", accessTokenDecoded: { preferred_username: " SDent " } } };
    assert.equal(identityOf(req), "sdent");
  });

  test("falls back to the session user's own username", () => {
    assert.equal(identityOf({ user: { preferred_username: "TCher" } }), "tcher");
  });

  test("is null without a session or without a username", () => {
    assert.equal(identityOf({}), null);
    assert.equal(identityOf(undefined), null);
    assert.equal(identityOf({ user: { accessTokenDecoded: {} } }), null);
    assert.equal(identityOf({ user: { accessTokenDecoded: { preferred_username: "   " } } }), null);
    assert.equal(identityOf({ user: { accessTokenDecoded: { preferred_username: 42 } } }), null);
  });
});

describe("two writes of one account do not undo each other", () => {
  /**
   * An account endpoint that keeps one account the way Keycloak does: a POST
   * replaces the whole attribute set. A POST whose `lastVisitedUrl` is
   * `held` waits for `release` before it is stored, as a slow write would.
   */
  function accountStore(attributes, { held = null, release = null } = {}) {
    const store = { attributes: { ...attributes }, posts: 0 };
    global.fetch = async (url, options = {}) => {
      if (options.method === "POST") {
        const body = JSON.parse(options.body);
        if (held !== null && body.attributes.lastVisitedUrl === held) await release;
        store.posts += 1;
        store.attributes = { ...body.attributes };
        return { ok: true };
      }
      return { ok: true, json: async () => ({ id: "0000-1111", username: "x", attributes: Object.fromEntries(Object.entries(store.attributes).map(([k, v]) => [k, [v]])) }) };
    };
    return store;
  }

  /** A session of its own per check, so the writes of one check never queue behind another's. */
  const sessionOf = (name) => {
    const req = teacherSession();
    req.user.preferred_username = name;
    return req;
  };

  test("a page read with the old preferences, writing lastVisitedUrl after a newer config was stored, keeps the newer config", async () => {
    const store = accountStore({ config: JSON.stringify({ vt: 0 }), lastVisitedUrl: "/before" });
    const page = sessionOf("writer-late");
    // The page reads the account while the teacher is still in student view.
    assert.equal((await getPermissionContext(page)).preferences.vt, 0);
    // The teacher switches back; that write is stored first.
    assert.equal(await setUserAttribute(sessionOf("writer-late"), "config", JSON.stringify({ vt: 1 })), true);
    assert.equal(JSON.parse(store.attributes.config).vt, 1);
    // Only now does the page store where it was.
    assert.equal(await setUserAttribute(page, "lastVisitedUrl", "/page"), true);
    assert.deepEqual(
      { config: JSON.parse(store.attributes.config), lastVisitedUrl: store.attributes.lastVisitedUrl },
      { config: { vt: 1 }, lastVisitedUrl: "/page" },
      "the page's write carries the newer config, not the one it read"
    );
  });

  test("a slow lastVisitedUrl write and a config write started after it end with the new config, in the order asked", async () => {
    let open;
    const release = new Promise((resolve) => (open = resolve));
    const store = accountStore({ config: JSON.stringify({ vt: 0 }), lastVisitedUrl: "/before" }, { held: "/page", release });
    const page = sessionOf("writer-slow");
    await getPermissionContext(page);
    const visited = setUserAttribute(page, "lastVisitedUrl", "/page");
    const reset = setUserAttribute(sessionOf("writer-slow"), "config", JSON.stringify({ vt: 1 }));
    // Give the reset every chance to overtake the held write.
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(store.posts, 0, "the config write waits for the one asked for before it");
    open();
    assert.deepEqual([await visited, await reset], [true, true]);
    assert.equal(store.posts, 2);
    assert.deepEqual(
      { config: JSON.parse(store.attributes.config), lastVisitedUrl: store.attributes.lastVisitedUrl },
      { config: { vt: 1 }, lastVisitedUrl: "/page" },
      "the new config stands, and the page's lastVisitedUrl is kept"
    );
  });

  test("a failed write does not hold up the next one, and is not laid over it", async () => {
    const store = accountStore({ config: JSON.stringify({ vt: 0 }) });
    const req = sessionOf("writer-failing");
    const working = global.fetch;
    global.fetch = async (url, options = {}) => (options.method === "POST" ? { ok: false, status: 500 } : working(url, options));
    const logged = await whileLogging(async () => {
      assert.equal(await setUserAttribute(req, "config", JSON.stringify({ vt: 1 })), false);
    });
    assert.ok(logged.length > 0, "the failure is logged");
    global.fetch = working;
    assert.equal(await setUserAttribute(sessionOf("writer-failing"), "lastVisitedUrl", "/page"), true);
    assert.equal(JSON.parse(store.attributes.config).vt, 0, "the refused config is not written along");
  });
});

// An entry carrying the `#` prefix is a view marker, and exactly three are known
// (rename-view-markers-by-mechanism D1, `role-resolution`). Every other one -
// a retired name, a typo - is refused to every session, an admin included, so a
// marker the rename left behind hides its block instead of showing the private
// variant to every student.
describe("an unknown view marker fails closed", () => {
  const adminSession = () => session({ admin: true }, "Ad Min");

  test("a retired name is refused to a student, a teacher with the variant view on and an admin", async () => {
    stubAccount({ vt: 1, ve: 1, va: 1 });
    for (const [who, make] of [
      ["student", () => session({ "4ahif": true })],
      ["teacher", teacherSession],
      ["admin", adminSession],
    ]) {
      for (const retired of ["#exam", "#practice", "#answer"]) {
        assert.equal(await hasSomeRoles(make(), [retired]), false, `${who} must not see a ${retired} block`);
        assert.equal(await hasSomeRoles(make(), [retired], false, true), false, `${who}, override allowed, ${retired}`);
      }
    }
    // The known names under the same preferences, so the refusal above is the name's doing.
    assert.equal(await hasSomeRoles(teacherSession(), ["#variant-private"]), true);
    assert.equal(await hasSomeRoles(adminSession(), ["#optional"]), true);
  });

  test("a misspelled marker is refused", async () => {
    stubAccount({ vt: 1, ve: 1, va: 1 });
    assert.equal(await hasSomeRoles(session({ "4ahif": true }), ["#variant-privat"]), false);
    assert.equal(await hasSomeRoles(teacherSession(), ["#variant-privat"]), false);
  });

  test("an unknown marker beside a role is refused to a member of that role", async () => {
    stubAccount({ vt: 1, va: 1 });
    const member = () => session({ "4ahif": true });
    assert.equal(await hasSomeRoles(member(), ["4ahif"]), true, "the role alone grants it");
    assert.equal(await hasSomeRoles(member(), ["4ahif", "#answer"]), false);
    assert.equal(await hasSomeRoles(member(), ["#answer", "4ahif"]), false, "in either order");
    assert.equal(await hasSomeRoles(member(), ["4ahif", "#optional", "#bogus"]), false, "beside a known marker too");
  });

  test("an unknown marker as the whole-file directive hides the file from everyone", async () => {
    stubAccount({ vt: 1, ve: 1, va: 1 });
    const permissions = parseFirstLineForPermissions("@@@ #practice");
    for (const make of [() => session({ "4ahif": true }), teacherSession, adminSession]) {
      assert.deepEqual(await resolveFileVisibility(make(), permissions), { visible: false, reason: "role" });
    }
  });

  test("a known marker is known in any case", async () => {
    stubAccount({ vt: 1, ve: 1 });
    const [entry] = parseFirstLineForPermissions("@@@ #Variant-Private");
    assert.equal(await hasSomeRoles(teacherSession(), [entry.role]), true);
    assert.equal(await hasSomeRoles(teacherSession(), ["#Variant-Private"]), true, "also when handed unparsed");
  });
});

// A directive never shows a block to more readers than its author wrote
// (fail-closed-fence-entries, `role-resolution`): view markers combine with
// AND, written roles that are all closed are not replaced by the markers beside
// them, and an entry whose window cannot be read is closed for good.
describe("a directive only narrows", () => {
  const adminSession = () => session({ admin: true }, "Ad Min");
  const student = (groups = { "4ahif": true }) => session(groups);

  /** Whether `directive`'s block shows its body to `req`. */
  async function shows(req, directive) {
    const md = `before\n${directive}\nSECRET\n@@@\nafter\n`;
    const text = (await filterForbiddenSegments(md, req)).map((segment) => segment.text).join("");
    assert.ok(text.includes("before") && text.includes("after"), "the text around the block always stays");
    return text.includes("SECRET");
  }

  /** The clock at `iso`, local time, for the rest of the test. */
  const at = (iso) => {
    mock.timers.reset();
    mock.timers.enable({ apis: ["Date"], now: new Date(iso).getTime() });
  };

  test("a teacher-only revealable solution needs both of its markers", async () => {
    const directive = "@@@ #variant-private, #optional";
    stubAccount({ vt: 1, ve: 1, va: 1 });
    assert.equal(await shows(teacherSession(), directive), true, "teacher, variant on, optional on");
    stubAccount({ vt: 1, ve: 1, va: 0 });
    assert.equal(await shows(teacherSession(), directive), false, "teacher, variant on, optional off");
    stubAccount({ vt: 1, ve: 1, va: 1 });
    assert.equal(await shows(student(), directive), false, "student, optional on");
  });

  test("the order of the markers does not matter", async () => {
    for (const preferences of [
      { vt: 1, ve: 1, va: 1 },
      { vt: 1, ve: 1, va: 0 },
      { vt: 1, ve: 0, va: 1 },
      { vt: 0, ve: 1, va: 1 },
    ]) {
      stubAccount(preferences);
      for (const make of [teacherSession, student, adminSession]) {
        assert.equal(
          await shows(make(), "@@@ #optional, #variant-private"),
          await shows(make(), "@@@ #variant-private, #optional"),
          JSON.stringify(preferences)
        );
      }
    }
  });

  test("both variants at once are shown to nobody", async () => {
    const directive = "@@@ #variant-private, #variant-public";
    for (const [preferences, make] of [
      [{ vt: 1, ve: 1, va: 1 }, student],
      [{ vt: 1, ve: 1, va: 1 }, teacherSession],
      [{ vt: 1, ve: 0, va: 1 }, teacherSession],
      [{ vt: 1, ve: 1, va: 1 }, adminSession],
      [{ vt: 1, ve: 0, va: 1 }, adminSession],
    ]) {
      stubAccount(preferences);
      assert.equal(await shows(make(), directive), false, JSON.stringify(preferences));
    }
    for (const flags of [
      { variantPrivate: true, optional: true },
      { variantPrivate: false, optional: true },
      { variantPrivate: false, optional: false },
    ]) {
      const req = teacherSession();
      req[handoutViews] = flags;
      assert.equal(await shows(req, directive), false, `handout ${JSON.stringify(flags)}`);
    }
  });

  test("combined markers on a handout: hidden from the participant, shown on the solution", async () => {
    stubAccount({ vt: 1, ve: 1, va: 1 });
    const participant = student();
    participant[handoutViews] = { variantPrivate: false, optional: false };
    assert.equal(await shows(participant, "@@@ #variant-private, #optional"), false);
    const solution = teacherSession();
    solution[handoutViews] = { variantPrivate: true, optional: true };
    assert.equal(await shows(solution, "@@@ #variant-private, #optional"), true);
  });

  test("a closed class window is not replaced by the marker beside it", async () => {
    at("2026-10-05T10:00:00");
    stubAccount({ vt: 1, va: 1 });
    const directive = "@@@ 4ahif[2026-09-01T08:00:00 to 2026-09-30T18:00:00], #optional";
    assert.equal(await shows(student({ "5bhif": true }), directive), false, "outside 4ahif");
    assert.equal(await shows(student(), directive), false, "inside 4ahif, the window is shut");
    // The control: before the window closes, the class reads it and the outsider does not.
    at("2026-09-10T10:00:00");
    assert.equal(await shows(student(), directive), true);
    assert.equal(await shows(student({ "5bhif": true }), directive), false);
  });

  test("one of two roles still open admits through it, the marker still applies", async () => {
    at("2026-10-05T10:00:00");
    const directive = "@@@ teacher, 4ahif[to 2026-09-30T18:00:00], #optional";
    stubAccount({ vt: 1, va: 1 });
    assert.equal(await shows(teacherSession(), directive), true);
    assert.equal(await shows(student(), directive), false, "the class window is shut");
    stubAccount({ vt: 1, va: 0 });
    assert.equal(await shows(teacherSession(), directive), false, "the marker still has to hold");
  });

  test("an admin is refused a directive whose written roles are all closed", async () => {
    at("2026-10-05T10:00:00");
    stubAccount({ vt: 1, ve: 1, va: 1 });
    assert.equal(await shows(adminSession(), "@@@ 4ahif[to 2026-09-30T18:00:00], #optional"), false);
    assert.equal(await shows(adminSession(), "@@@ 4ahif[to 2026-09-30T18:00:00]"), false);
    assert.equal(await shows(adminSession(), "@@@ 4ahif, #optional"), true, "the control: an open role");
  });

  test("a misspelled window closes its own entry, not the others", async () => {
    stubAccount({ vt: 1, va: 1 });
    const directive = "@@@ Gerald Unterrainer, , 4bhif [falsche syntax], teacher";
    assert.equal(await shows(student({ "4bhif": true }), directive), false, "the member of 4bhif");
    assert.equal(await shows(teacherSession(), directive), true, "a teacher");
    assert.equal(await shows(session({ "5chif": true }, "Gerald Unterrainer"), directive), true, "the person named");
  });

  test("half a window is no window, on any date", async () => {
    stubAccount({ vt: 1, va: 1 });
    const directive = "@@@ 4bhif[2026-11-01T08:00:00 to nächste Woche]";
    for (const when of ["2026-10-01T10:00:00", "2026-11-05T10:00:00", "2030-01-01T10:00:00"]) {
      at(when);
      assert.equal(await shows(student({ "4bhif": true }), directive), false, when);
    }
  });

  test("an entry that cannot be read at all still counts as a closed role", async () => {
    stubAccount({ vt: 1, ve: 1, va: 1 });
    for (const make of [student, teacherSession, adminSession]) {
      assert.equal(await shows(make(), "@@@ 4ahif [], #optional"), false);
      assert.equal(await shows(make(), "@@@ ]kaputt, #optional"), false);
    }
  });

  test("a file whose every window is unreadable is refused to everyone", async () => {
    stubAccount({ vt: 1, ve: 1, va: 1 });
    const permissions = parseFirstLineForPermissions("@@@ teacher[morgen]");
    for (const make of [student, teacherSession, adminSession]) {
      assert.deepEqual(await resolveFileVisibility(make(), permissions), { visible: false, reason: "outside-window" });
    }
  });

  test("a whole-file directive with all roles closed is not decided by its marker", async () => {
    at("2026-10-05T10:00:00");
    stubAccount({ vt: 1, ve: 1, va: 1 });
    const permissions = parseFirstLineForPermissions("@@@ 4ahif[to 2026-09-30T18:00:00], #optional");
    for (const make of [student, teacherSession, adminSession]) {
      assert.deepEqual(await resolveFileVisibility(make(), permissions), { visible: false, reason: "outside-window" });
    }
  });

  // A nested block requires every block enclosing it (nest-permission-blocks,
  // `role-resolution`): each level decided on its own, then AND down the nest.
  /** Whether the body of the block `inner` nested in the block `outer` is shown to `req`. */
  async function showsNested(req, outer, inner) {
    const md = `before\n${outer}\nOUTER\n${inner}\nSECRET\n@@@\n@@@\nafter\n`;
    const text = (await filterForbiddenSegments(md, req)).map((segment) => segment.text).join("");
    assert.ok(text.includes("before") && text.includes("after"), "the text around the nest always stays");
    assert.doesNotMatch(text, /@@@/, "no marker line is shown");
    if (text.includes("SECRET")) assert.ok(text.includes("OUTER"), "never the nested body without its parent");
    return text.includes("SECRET");
  }

  test("a nested view marker is shown exactly where both markers in one directive would be", async () => {
    for (const preferences of [
      { vt: 1, ve: 1, va: 1 },
      { vt: 1, ve: 1, va: 0 },
      { vt: 1, ve: 0, va: 1 },
      { vt: 0, ve: 1, va: 1 },
    ]) {
      stubAccount(preferences);
      for (const make of [teacherSession, student, adminSession]) {
        assert.equal(
          await showsNested(make(), "@@@ #variant-private", "@@@ #optional"),
          await shows(make(), "@@@ #variant-private, #optional"),
          JSON.stringify(preferences)
        );
      }
    }
  });

  test("an admin is shown no nested block of an outer block whose window has closed", async () => {
    at("2026-10-05T10:00:00");
    stubAccount({ vt: 1, ve: 1, va: 1 });
    assert.equal(await showsNested(adminSession(), "@@@ 4bhif[to 2026-09-30T18:00:00]", "@@@ teacher"), false);
    assert.equal(await shows(adminSession(), "@@@ teacher"), true, "the control: the inner directive on its own");
  });

  test("a teacher outside the outer class is not shown the nested teacher block", async () => {
    stubAccount({ vt: 1, va: 1 });
    assert.equal(await showsNested(teacherSession(), "@@@ 4bhif", "@@@ teacher"), false);
    assert.equal(await showsNested(session({ "4bhif": true, teacher: true }, "Tea Cher"), "@@@ 4bhif", "@@@ teacher"), true);
  });

  test("a closed window on a view marker hides the block", async () => {
    at("2026-10-05T10:00:00");
    stubAccount({ vt: 1, va: 1 });
    assert.equal(await shows(teacherSession(), "@@@ teacher, #optional[to 2026-09-30T18:00:00]"), false);
    assert.equal(await shows(adminSession(), "@@@ #optional[to 2026-09-30T18:00:00]"), false);
    at("2026-09-10T10:00:00");
    assert.equal(await shows(teacherSession(), "@@@ teacher, #optional[to 2026-09-30T18:00:00]"), true, "while open, the plain marker");
  });
});

describe("the choice of what to start with", () => {
  test("is read with the preferences, and a missing or unknown value as never chosen", async () => {
    for (const [stored, read] of [["h", "h"], ["l", "l"], ["v", "v"], ["x", undefined], [1, undefined], [undefined, undefined]]) {
      stubAccount({ st: stored });
      assert.equal((await getPermissionContext(session())).preferences.st, read, String(stored));
    }
  });
});
