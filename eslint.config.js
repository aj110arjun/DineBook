import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";

const sourceFiles = ["src/**/*.{js,jsx}"];
const testFiles = ["src/**/*.{test,spec}.{js,jsx}", "tests/**/*.{js,jsx}"];

export default defineConfig([
  globalIgnores(["dist", "node_modules"]),
  {
    files: sourceFiles,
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
    rules: {
      // JavaScript files do not have a runtime prop-type system. Component
      // contracts are progressively documented through focused tests instead.
      "react/prop-types": "off",
    },
  },
  {
    files: testFiles,
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    files: sourceFiles,
    plugins: { "react-refresh": reactRefresh },
    rules: { "react-refresh/only-export-components": "warn" },
  },
  {
    files: ["vite.config.js"],
    languageOptions: { globals: globals.node },
  },
]);
