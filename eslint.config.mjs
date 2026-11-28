import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// eslint-config-next 16 ships native flat configs, so they are spread in
// directly. Wrapping them in @eslint/eslintrc's FlatCompat (the pre-16
// pattern) fails with "Converting circular structure to JSON".
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Fonts are served from src/app/fonts (npm run sync:fonts). next/font/google
    // fetches Google's CSS at build time, and Google sometimes answers with
    // links Turbopack can't resolve, which failed Vercel builds at random.
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "next/font/google",
              message: "Serve fonts from src/app/fonts: add the family to scripts/sync-fonts.mjs and run npm run sync:fonts.",
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    // Separate project with its own eslint.config.mjs and package.json.
    "remotion/**",
  ]),
]);

export default eslintConfig;
