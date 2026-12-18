/**
 * A `node --test` reporter that writes how far a run has come, for
 * `tools/test-run.mjs` to watch beside the spec output.
 *
 *   progress               a test, a suite or a whole file ended
 *   done <file> pass|fail  every test of <file> is over (repository-relative, forward slashes)
 *
 * It reads `test:complete`, which `node --test` emits as each test ends. The
 * events the spec output is made of (`test:pass`, `test:fail`, `test:summary`)
 * are held back while an earlier file is still running — measured on Node 24 —
 * which is how a hang once stopped the output of every other file. A file that
 * never finishes loading gets no `done` line, which is how the runner names it
 * once it stops a lane without progress.
 */

import path from "node:path";

const relative = (file) => path.relative(process.cwd(), file).split(path.sep).join("/");

export default async function* progress(source) {
  for await (const event of source) {
    if (event.type !== "test:complete") continue;
    const { name, nesting, file, details } = event.data ?? {};
    // The test node --test wraps each file in is named after the file.
    if (nesting === 0 && file && typeof name === "string" && path.resolve(name) === file) {
      yield `done ${relative(file)} ${details?.passed ? "pass" : "fail"}\n`;
    } else {
      yield "progress\n";
    }
  }
}
