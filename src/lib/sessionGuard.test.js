/** Unit tests for the session guard. */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isSuspendedError,
  resolveGuestSessionFailure,
  resolveSessionCheckFailure,
  sessionEndNotice,
} from "./sessionGuard.js";

const error = (status, message = "") =>
  Object.assign(new Error(message), status ? { status } : {});

test("a rejected cookie signs the user out", () => {
  assert.deepEqual(
    resolveSessionCheckFailure(error(401), { hasSession: true }),
    { outcome: "signed-out", suspended: false },
  );
  assert.deepEqual(
    resolveSessionCheckFailure(error(403), { hasSession: false }),
    { outcome: "signed-out", suspended: false },
  );
});

test("a suspended restaurant is reported as suspended (backend 403 detail)", () => {
  const suspended = error(
    403,
    "Your restaurant has been suspended. Please contact DineBook support.",
  );
  assert.equal(isSuspendedError(suspended), true);
  assert.deepEqual(
    resolveSessionCheckFailure(suspended, { hasSession: true }),
    { outcome: "signed-out", suspended: true },
  );
  // The word alone on a non-403 response is not a suspension.
  assert.equal(isSuspendedError(error(500, "suspended queue")), false);
});

test("transient failures keep an established staff session", () => {
  // Regression: a single timeout or 5xx during the 50 s re-check used to
  // redirect signed-in managers and chefs to the login page.
  for (const reason of [
    error(undefined, "Can’t reach DineBook right now."),
    error(500),
    error(502),
    error(504),
  ]) {
    assert.deepEqual(resolveSessionCheckFailure(reason, { hasSession: true }), {
      outcome: "keep",
    });
  }
});

test("a transient failure on the first check shows a retryable error", () => {
  assert.deepEqual(
    resolveSessionCheckFailure(error(503, "Service unavailable"), {
      hasSession: false,
    }),
    {
      outcome: "error",
      message: "Service unavailable",
    },
  );
  assert.equal(
    resolveSessionCheckFailure(error(500), { hasSession: false }).message,
    "Unable to check your account. Please try again.",
  );
});

test("sign-in notices explain why the user was signed out", () => {
  assert.equal(
    sessionEndNotice({ suspended: true, hadSession: false }),
    "Your restaurant has been suspended. You have been signed out.",
  );
  assert.equal(
    sessionEndNotice({ suspended: false, hadSession: true }),
    "Your session has ended. Please sign in again.",
  );
  assert.equal(
    sessionEndNotice({ suspended: false, hadSession: false }),
    undefined,
  );
});

test("guest-only pages treat only 401 as 'nobody signed in'", () => {
  assert.equal(resolveGuestSessionFailure(error(401)), "unauthenticated");
  assert.equal(resolveGuestSessionFailure(error(403)), "error");
  assert.equal(resolveGuestSessionFailure(error(undefined)), "error");
});
