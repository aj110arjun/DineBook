/** Unit tests for the API client. */

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import axios from "axios";
import { queryClient } from "../app/queryClient.js";
import {
  apiErrorMessage,
  isAbortError,
  isAuthError,
  NETWORK_ERROR_MESSAGE,
  requestBlob,
  requestJson,
} from "./authApi.js";

const originalAdapter = axios.defaults.adapter;
afterEach(() => {
  axios.defaults.adapter = originalAdapter;
});

function respond(status, data, capture = () => {}) {
  axios.defaults.adapter = async (config) => {
    capture(config);
    return { data, status, statusText: "", headers: {}, config };
  };
}

test("requestJson sends the session cookie and JSON headers", async () => {
  let seen;
  respond(200, { ok: true }, (config) => {
    seen = config;
  });
  const data = await requestJson("/api/customer/reservations", {
    method: "POST",
    body: { a: 1 },
  });
  assert.deepEqual(data, { ok: true });
  assert.equal(seen.withCredentials, true);
  assert.equal(seen.url, "/api/customer/reservations");
  assert.equal(seen.method, "post");
  assert.match(String(seen.headers["Content-Type"]), /application\/json/);
});

test("requestJson leaves FormData content type to the browser", async () => {
  let seen;
  respond(200, {}, (config) => {
    seen = config;
  });
  const form = new FormData();
  form.append("file", "x");
  await requestJson("/api/manager/profile", { method: "PATCH", body: form });
  assert.notEqual(
    String(seen.headers["Content-Type"] || ""),
    "application/json",
  );
});

test("FastAPI validation lists become one readable message", async () => {
  respond(422, {
    detail: [
      {
        loc: ["body", "number_of_guests"],
        msg: "Input should be less than or equal to 16",
      },
    ],
  });
  await assert.rejects(
    requestJson("/api/customer/reservations", { method: "POST", body: {} }),
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.message, "Input should be less than or equal to 16");
      assert.ok(Array.isArray(error.detail));
      return true;
    },
  );
});

test("structured details keep their code for callers to branch on", async () => {
  respond(409, {
    detail: {
      code: "email_verification_required",
      message: "Confirm your email again.",
    },
  });
  await assert.rejects(
    requestJson("/api/auth/manager/register", { method: "POST" }),
    (error) => {
      assert.equal(error.detail.code, "email_verification_required");
      assert.equal(error.message, "Confirm your email again.");
      return true;
    },
  );
});

test("missing details fall back to the caller's message, else an empty one", async () => {
  respond(500, "<html>Bad gateway</html>");
  await assert.rejects(
    requestJson("/api/x", { fallbackMessage: "Could not load." }),
    { message: "Could not load." },
  );
  // Empty, so page code such as `error.message || "Unable to load…"` still applies.
  await assert.rejects(requestJson("/api/x"), { message: "", status: 500 });
});

test("network failures and cancellations are distinguishable", async () => {
  axios.defaults.adapter = async () => {
    throw new axios.AxiosError("Network Error", "ERR_NETWORK");
  };
  await assert.rejects(requestJson("/api/x"), {
    message: NETWORK_ERROR_MESSAGE,
  });

  axios.defaults.adapter = async () => {
    throw new axios.CanceledError();
  };
  await assert.rejects(requestJson("/api/x"), (error) => isAbortError(error));
});

test("logout clears cached server state from the previous account", async () => {
  queryClient.setQueryData(["dashboard", "manager", {}], { secret: true });
  respond(200, {});
  await requestJson("/api/auth/manager/logout", { method: "POST" });
  assert.equal(
    queryClient.getQueryData(["dashboard", "manager", {}]),
    undefined,
  );
});

test("isAuthError recognises signed-out and forbidden sessions only", () => {
  assert.equal(isAuthError({ status: 401 }), true);
  assert.equal(isAuthError({ status: 403 }), true);
  assert.equal(isAuthError({ status: 500 }), false);
  assert.equal(isAuthError(new Error("offline")), false);
});

test("apiErrorMessage maps known validation fields", () => {
  assert.equal(
    apiErrorMessage([{ loc: ["body", "email"], msg: "bad" }]),
    "Enter a valid email address.",
  );
  assert.equal(
    apiErrorMessage([
      {
        loc: ["body", "password"],
        msg: "String should have at least 8 characters",
      },
    ]),
    "Use at least 8 characters for your password.",
  );
  assert.equal(
    apiErrorMessage([
      { loc: ["body", "x"], msg: "Value error, Pick a table." },
    ]),
    "Pick a table.",
  );
});

test("requestBlob decodes JSON error bodies", async () => {
  respond(
    403,
    new Blob([JSON.stringify({ detail: "Not your document." })], {
      type: "application/json",
    }),
  );
  await assert.rejects(
    requestBlob("/api/admin/doc", { fallbackMessage: "Unable to load." }),
    {
      message: "Not your document.",
      status: 403,
    },
  );
  const blob = new Blob(["%PDF"], { type: "application/pdf" });
  respond(200, blob);
  assert.equal(await requestBlob("/api/admin/doc"), blob);
});
