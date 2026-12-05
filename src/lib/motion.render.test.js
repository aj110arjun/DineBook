/** Render tests for motion components. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "vite";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

let motion, temporary;

before(async () => {
  temporary = await mkdtemp(
    join(process.cwd(), "node_modules/.motion-render-"),
  );
  const output = await build({
    logLevel: "silent",
    build: { ssr: "src/components/motion/index.js", write: false },
  });
  for (const chunk of output.output)
    if (chunk.type === "chunk")
      await writeFile(join(temporary, chunk.fileName), chunk.code);
  motion = await import(pathToFileURL(join(temporary, "index.js")));
});

after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

test("AnimatedNumber renders the real value first (no count-up from zero)", () => {
  const html = renderToStaticMarkup(
    createElement(motion.AnimatedNumber, {
      value: 12345,
      format: (n) => `₹${n.toLocaleString("en-IN")}`,
    }),
  );
  assert.equal(html, "<span>₹12,345</span>");
});

test("AnimatedNumber passes non-numeric values through", () => {
  const html = renderToStaticMarkup(
    createElement(motion.AnimatedNumber, { value: null, format: () => "—" }),
  );
  assert.equal(html, "<span>—</span>");
});

test("AnimatedStatusBadge always states the status in text", () => {
  const html = renderToStaticMarkup(
    createElement(
      motion.AnimatedStatusBadge,
      {
        status: "CANCELLED",
        className: "reservation-status cancelled",
        announce: true,
      },
      "Cancelled",
    ),
  );
  assert.match(
    html,
    /class="db-change-highlight reservation-status cancelled"/,
  );
  assert.match(html, /role="status"/);
  assert.match(html, />Cancelled</);
});

test("AnimatedAccordion is a real disclosure and hides closed content", () => {
  const closed = renderToStaticMarkup(
    createElement(
      motion.AnimatedAccordion,
      { title: "Audit log" },
      "secret rows",
    ),
  );
  assert.match(closed, /aria-expanded="false"/);
  assert.doesNotMatch(closed, /secret rows/);
  const open = renderToStaticMarkup(
    createElement(
      motion.AnimatedAccordion,
      { title: "Audit log", defaultOpen: true },
      "visible rows",
    ),
  );
  assert.match(open, /aria-expanded="true"/);
  assert.match(open, /visible rows/);
});
