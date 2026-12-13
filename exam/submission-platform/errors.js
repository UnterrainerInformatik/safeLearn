/**
 * A failure of the submission platform (`submission-platform`), named by a key
 * of the catalogs' `exam.errors.submission` group, so the teacher reads the
 * reason in their language. `retryable` marks a failure that may pass by
 * itself (unreachable, rate limited, a write conflict that outlasted the
 * retries).
 */
export class PlatformError extends Error {
  constructor(key, params = {}, { retryable = false } = {}) {
    super(`${key} ${JSON.stringify(params)}`);
    this.key = key;
    this.params = params;
    this.retryable = retryable;
  }
}
