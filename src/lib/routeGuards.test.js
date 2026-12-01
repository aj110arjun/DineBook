// Static check of src/App.jsx: every portal page is rendered behind the guard
// for its portal, and sign-in pages behind the matching guest-only guard.
// espree is ESLint's parser (a dependency of the `eslint` devDependency).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import * as espree from "espree";

const source = await readFile(new URL("../App.jsx", import.meta.url), "utf8");
const ast = espree.parse(source, {
  ecmaVersion: "latest",
  sourceType: "module",
  ecmaFeatures: { jsx: true },
});

function elementName(node) {
  return node.openingElement.name.name;
}

function attribute(node, name) {
  return node.openingElement.attributes.find(
    (attr) => attr.type === "JSXAttribute" && attr.name.name === name,
  );
}

/** Every <Route path> with the component names wrapping it (layout routes and element wrappers). */
function collectRoutes() {
  const routes = [];
  function elementWrappers(expression) {
    const names = [];
    let current = expression;
    while (current?.type === "JSXElement") {
      names.push(elementName(current));
      current = current.children.find((child) => child.type === "JSXElement");
    }
    return names;
  }
  function visit(node, ancestors) {
    if (!node || typeof node !== "object") return;
    if (node.type === "JSXElement" && elementName(node) === "Route") {
      const path = attribute(node, "path")?.value?.value;
      const element = attribute(node, "element")?.value?.expression;
      const wrappers = elementWrappers(element);
      if (path) routes.push({ path, guards: [...ancestors, ...wrappers] });
      for (const child of node.children)
        visit(child, path ? ancestors : [...ancestors, ...wrappers]);
      return;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value))
        value.forEach((child) => visit(child, ancestors));
      else if (value && typeof value === "object" && value.type)
        visit(value, ancestors);
    }
  }
  visit(ast, []);
  return routes;
}

const routes = collectRoutes();
const redirects = new Set(
  routes
    .filter(({ guards }) => guards.at(-1) === "Navigate")
    .map(({ path }) => path),
);

// Pages reachable without a session by design.
const PUBLIC = new Set([
  "/",
  "*",
  "/customer",
  "/customer/restaurants",
  "/customer/verify-email",
  "/customer/recovery",
  "/customer/change-password",
  "/admin/recovery",
  "/manager/recovery",
  "/chef/recovery",
  "/manager/register",
  "/manager/pending",
]);
const GUEST_ONLY = {
  "/customer/login": "GuestOnlyRoute",
  "/customer/register": "GuestOnlyRoute",
  "/admin/login": "AdminGuestOnlyRoute",
  "/manager/login": "ManagerGuestOnlyRoute",
  "/chef/login": "ChefGuestOnlyRoute",
};
const PORTAL_GUARD = {
  customer: "ProtectedRoute",
  admin: "AdminProtectedRoute",
  manager: "ManagerProtectedRoute",
  chef: "ChefProtectedRoute",
};

test("App.jsx declares the expected portal routes", () => {
  assert.ok(routes.length > 50, `parsed only ${routes.length} routes`);
  for (const path of [
    "/manager/dashboard",
    "/manager/tables",
    "/manager/reservations",
    "/chef/dashboard",
    "/admin/dashboard",
    "/customer/restaurants/:restaurantId/booking",
  ]) {
    assert.ok(
      routes.some((route) => route.path === path),
      `missing route ${path}`,
    );
  }
});

test("sign-in pages use their portal's guest-only guard", () => {
  for (const [path, guard] of Object.entries(GUEST_ONLY)) {
    const route = routes.find((entry) => entry.path === path);
    assert.ok(route, `missing ${path}`);
    assert.ok(
      route.guards.includes(guard),
      `${path} is not wrapped in ${guard}`,
    );
  }
});

test("every other portal page is behind its portal's guard", () => {
  const unguarded = [];
  for (const { path, guards } of routes) {
    if (PUBLIC.has(path) || GUEST_ONLY[path] || redirects.has(path)) continue;
    const portal = path.split("/")[1];
    const guard = PORTAL_GUARD[portal];
    assert.ok(guard, `route ${path} belongs to no known portal`);
    if (!guards.includes(guard)) unguarded.push(`${path} (needs ${guard})`);
    // A page must never sit behind another portal's guard.
    for (const [other, otherGuard] of Object.entries(PORTAL_GUARD)) {
      if (other !== portal)
        assert.ok(
          !guards.includes(otherGuard),
          `${path} is behind ${otherGuard}`,
        );
    }
  }
  assert.deepEqual(unguarded, []);
});
