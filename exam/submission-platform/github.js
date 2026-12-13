/**
 * A minimal GitHub REST client for the submission platform (`submission-platform`,
 * design D2): the global `fetch` with a timeout, the repository and Contents
 * endpoints, and a read-modify-write loop over one file that checks the
 * blob's `sha` and retries on a conflict, as `gh teacher` does with its own
 * commits. No dependency, no `gh` binary.
 *
 * Every failure is a `PlatformError`. The token never appears in one: the
 * client only names the variable it came from.
 */

import { PlatformError } from "./errors.js";

const apiVersion = "2022-11-28";
/** How often a write is tried before a conflict counts as a failure (design D2). */
export const writeAttempts = 5;

/**
 * `{ token, baseUrl, fetch, tokenName, timeoutMs }` → the client. `fetch`
 * defaults to the global one at call time.
 */
export function githubClient({ token, baseUrl = "https://api.github.com", fetch = null, tokenName = "token", timeoutMs = 15000 } = {}) {
  const base = baseUrl.replace(/\/+$/, "");
  const queues = new Map();

  /** One request; answers `{ status, json, headers }` for every HTTP answer but those that fail every call. */
  async function request(method, path, body = undefined) {
    if (!token) throw new PlatformError("exam.errors.submission.tokenMissing", { name: tokenName });
    let response;
    try {
      response = await (fetch ?? globalThis.fetch)(`${base}/${path.replace(/^\/+/, "")}`, {
        method,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": apiVersion,
          "User-Agent": "safeLearn",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new PlatformError("exam.errors.submission.unreachable", { detail: error?.name === "TimeoutError" ? "timeout" : String(error?.cause?.code ?? error?.message ?? error) }, { retryable: true });
    }
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      // Not JSON: the status decides.
    }
    const header = (name) => response.headers?.get?.(name) ?? null;
    if (response.status === 401) throw new PlatformError("exam.errors.submission.tokenRefused", { name: tokenName });
    const retryAfter = header("retry-after");
    if (response.status === 429 || (response.status === 403 && (retryAfter !== null || header("x-ratelimit-remaining") === "0"))) {
      throw new PlatformError("exam.errors.submission.rateLimited", { seconds: Number(retryAfter ?? 60) || 60 }, { retryable: true });
    }
    if (response.status >= 500) {
      throw new PlatformError("exam.errors.submission.githubFailed", { status: response.status, detail: json?.message ?? "" }, { retryable: true });
    }
    return { status: response.status, json, headers: { get: header } };
  }

  /** A failure of `answer` that no caller expects, named by its status and GitHub's message. */
  function unexpected(answer) {
    return new PlatformError("exam.errors.submission.githubFailed", { status: answer.status, detail: answer.json?.message ?? "" });
  }

  /** A repository, or null when GitHub answers 404 (missing, or not visible to the token). */
  async function getRepo(owner, repo) {
    const answer = await request("GET", `repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
    if (answer.status === 404) return null;
    if (answer.status !== 200) throw unexpected(answer);
    return answer.json;
  }

  const contentsPath = (owner, repo, path) =>
    `repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;

  /** A file's text and blob `sha` at `ref`, or null when it is not there. */
  async function getFile(owner, repo, path, ref = null) {
    const answer = await request("GET", `${contentsPath(owner, repo, path)}${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`);
    if (answer.status === 404) return null;
    if (answer.status !== 200) throw unexpected(answer);
    if (Array.isArray(answer.json) || answer.json?.encoding !== "base64") {
      throw new PlatformError("exam.errors.submission.fileUnreadable", { path });
    }
    return { text: Buffer.from(answer.json.content ?? "", "base64").toString("utf8"), sha: answer.json.sha };
  }

  /** Writes `text` over the blob `sha` as one commit on `branch`; answers the status (`409`/`422`: the `sha` is stale). */
  async function putFile(owner, repo, path, { text, sha, message, branch }) {
    const answer = await request("PUT", contentsPath(owner, repo, path), {
      message,
      content: Buffer.from(text, "utf8").toString("base64"),
      sha,
      ...(branch ? { branch } : {}),
    });
    if (answer.status === 200 || answer.status === 201) return answer.status;
    if (answer.status === 409 || answer.status === 422) return answer.status;
    throw unexpected(answer);
  }

  /**
   * Reads `path`, hands its text to `mutate` and writes what it answers, with
   * the `sha` it was read at. A stale `sha` reads again and calls `mutate`
   * again, up to `writeAttempts` times, so a concurrent writer's change is
   * kept. `mutate` answers `{ text, result }`, or `{ result }` alone when
   * nothing needs writing. Answers `result`. With `create`, a missing file
   * is handed to `mutate` as null and written without a `sha`.
   */
  async function updateFile(owner, repo, path, { branch, message, mutate, create = false }) {
    for (let attempt = 1; attempt <= writeAttempts; attempt++) {
      const file = await getFile(owner, repo, path, branch);
      if (!file && !create) throw new PlatformError("exam.errors.submission.fileMissing", { path });
      const { text, result } = await mutate(file ? file.text : null);
      if (text === undefined || text === file?.text) return result;
      const status = await putFile(owner, repo, path, { text, sha: file?.sha, message: typeof message === "function" ? message(result) : message, branch });
      if (status === 200 || status === 201) return result;
    }
    throw new PlatformError("exam.errors.submission.writeConflict", { path, attempts: writeAttempts }, { retryable: true });
  }

  /**
   * Every item of a list endpoint, page by page (`per_page=100`), until a page
   * comes back short; refused after `maxPages`. A 404 answers null.
   */
  async function paginate(path, { maxPages = 50 } = {}) {
    const items = [];
    const joiner = path.includes("?") ? "&" : "?";
    for (let page = 1; page <= maxPages; page++) {
      const answer = await request("GET", `${path}${joiner}per_page=100&page=${page}`);
      if (answer.status === 404) return page === 1 ? null : items;
      if (answer.status !== 200 || !Array.isArray(answer.json)) throw unexpected(answer);
      items.push(...answer.json);
      if (answer.json.length < 100) return items;
    }
    throw new PlatformError("exam.errors.submission.githubFailed", { status: 200, detail: `more than ${maxPages} pages at ${path.split("?")[0]}` });
  }

  /**
   * Runs `fn` after every earlier call with the same `key` has finished, so
   * the writes into one classroom go out one by one (design, Risks: GitHub's
   * secondary rate limits).
   */
  function serialised(key, fn) {
    const previous = queues.get(key) ?? Promise.resolve();
    const run = previous.catch(() => {}).then(fn);
    const tail = run.catch(() => {});
    queues.set(key, tail);
    tail.then(() => {
      if (queues.get(key) === tail) queues.delete(key);
    });
    return run;
  }

  return { request, unexpected, getRepo, getFile, putFile, updateFile, paginate, serialised };
}
