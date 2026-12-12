# Mobile UI verification

## Scope

Shared admin/customer header, mobile sidebar drawer, Antares/default modal geometry, common panel actions/buttons/inputs/tables, login and public purchase spacing. Existing dark palette preserved. Fixed invalid/circular typography tokens to use existing local Inter/JetBrains Mono/Orbitron files. Failed icon downloads no longer reveal raw ligature names; a neutral marker is shown instead.

No auth/payment/backend/routing behavior changed. No commit or push.

## Executed

- Baseline after dependency installation: 65/65 Node tests passed (the earlier missing-uuid failures disappeared once installed).
- Final Node suite: 68/68 passed, including 3 icon-loader regression tests. Icon failure tests were observed red before the loader fix.
- `node tests/mobile-responsive.browser.mjs`: passed. Header overflow reproduced red at 320px (333px document width), then green at 320/360/390/768/1280. Rendered panel action overflow reproduced red, then green. Local font readiness and single-glyph menu width verified in Chromium.
- Rendered fixtures at 320/360/390: actual LoginForm, LoginKey, BuyKey components with stub API responses; actual Header, Sidebar, AntaresModal; representative panel/table/package markup using production CSS. Checked root/header overflow, 44px header/drawer/modal controls, 16px input, local table scroll, long package number fit, short-viewport modal bounds. Screenshots under `$TMPDIR/routermod-mobile-fixtures/` (this run: `/root/.hermes/cache/scratch/routermod-mobile-fixtures/`).

These are component fixtures, NOT authenticated end-to-end screens. Next navigation primitives and API responses are test stubs; no real credentials or payment operations used.

## Reproduction

Normal project dependencies plus test-only `esbuild` are needed for the standalone browser fixture runner. Without changing manifests/lockfiles:

```sh
npm install --ignore-scripts --package-lock=false
npm install --no-save --ignore-scripts --package-lock=false esbuild lightningcss-linux-x64-gnu @tailwindcss/oxide-linux-x64-gnu
node node_modules/esbuild/install.js
npx playwright-core install chromium
node tests/mobile-responsive.browser.mjs
node --test --experimental-loader ./tests/alias-resolver.mjs tests/*.test.mjs
```

Native CSS optional binaries were initially omitted, so they were installed explicitly. Next 16.5.1 resolved successfully without manifest changes. Chromium system libraries were installed for actual rendering.

## Limits

Local Next dev `/login` returned HTTP 200 after dependencies were available, but stayed on the global `Loading…` preloader in Chromium even after 30 seconds. No page exceptions were reported; HMR websocket warnings and a pre-existing puppeteer ESM warning remained. Did not alter unrelated startup/preloader logic. Authenticated admin/customer pages were therefore not claimed as end-to-end verified. Actual component fixtures were used instead. Screenshot visual-analysis service returned HTTP 403, so verification uses browser DOM geometry/font readiness rather than a claimed visual review.
