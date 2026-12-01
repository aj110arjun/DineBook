import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";

const sourceFiles = ["src/**/*.{js,jsx}"];
const previewFiles = ["tests/**/*.{js,jsx}"];
const testFiles = ["src/**/*.{test,spec}.{js,jsx}", ...previewFiles];

const sharedRules = {
  // JavaScript files do not have a runtime prop-type system. Component
  // contracts are progressively documented through focused tests instead.
  "react/prop-types": "off",
  // `_name` marks a deliberately unused binding; rest siblings are how this
  // codebase omits keys from objects (`const { id, ...rest } = item`).
  "no-unused-vars": [
    "error",
    {
      argsIgnorePattern: "^_",
      varsIgnorePattern: "^_",
      caughtErrorsIgnorePattern: "^_",
      destructuredArrayIgnorePattern: "^_",
      ignoreRestSiblings: true,
    },
  ],
};

export default defineConfig([
  globalIgnores(["dist", "node_modules", "coverage"]),
  {
    // Application code and the browser-only visual previews in tests/.
    files: [...sourceFiles, ...previewFiles],
    extends: [
      js.configs.recommended,
      react.configs.flat.recommended,
      react.configs.flat["jsx-runtime"],
      reactHooks.configs["recommended-latest"],
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: "detect" } },
    rules: sharedRules,
  },
  {
    files: sourceFiles,
    plugins: { "react-refresh": reactRefresh },
    rules: { "react-refresh/only-export-components": "warn" },
  },
  {
    files: testFiles,
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    files: ["*.config.js"],
    languageOptions: { globals: globals.node },
  },
]);
