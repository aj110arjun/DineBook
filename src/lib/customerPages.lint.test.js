/** Static check that customer pages reference no undefined identifiers. */

import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { ESLint } from "eslint";

// Undefined identifiers in customer pages throw ReferenceError only when their
// code path runs (realtime events, cancel failures, duration edits), so guard
// against them statically.
test("customer pages reference no undefined identifiers", async () => {
  const cwd = fileURLToPath(new URL("../..", import.meta.url));
  const eslint = new ESLint({ cwd });
  const results = await eslint.lintFiles(["src/features/customer/**/*.jsx"]);
  const undefinedRefs = results.flatMap((result) =>
    result.messages
      .filter((message) => message.ruleId === "no-undef")
      .map(
        (message) =>
          `${result.filePath.slice(cwd.length)}:${message.line} ${message.message}`,
      ),
  );

  assert.ok(results.length > 0, "expected customer pages to be linted");
  assert.deepEqual(undefinedRefs, []);
});
