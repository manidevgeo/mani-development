import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Other build folders (NEXT_DIST_DIR: production builds, QA, the end-to-end test website) and test output.
    ".next-*/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
