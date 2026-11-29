---
name: refresh-readme-screenshots
description: Capture, optimize, visually audit, and refresh all HiDPI (1440x900 @2x) multi-domain screenshots in docs/images/guide/ used by README.md and docs/SHOWCASE_GUIDE.md against an isolated International Cheese Federation (ICF) More Cheese Explorer instance. USE THIS SKILL WHENEVER asked to refresh README or guide screenshots, recapture More Cheese UI visuals after a BizApps or Loom dataset upgrade, or audit screenshot hygiene and file-size budgets.
---

# Refresh More Cheese README & Showcase Guide Screenshots

This skill recaptures the flagship `docs/images/guide/*.png` screenshot suite against an isolated International Cheese Federation (ICF) MemberJunction instance and enforces public-repository hygiene, visual quality, and PNG byte budgets.

Full reference playbook: [`docs/README_SCREENSHOTS_PLAYBOOK.md`](../../../docs/README_SCREENSHOTS_PLAYBOOK.md).

## 1. Safety & Public-Cleanliness Preconditions

Before launching a browser or writing any image:

1. **Isolated workspace, DB, and ports only.** Never point captures at a shared or active developer database/port. Use a dedicated SQL Server database (e.g. `MJ_MoreCheese_FullLoom_4208`), dedicated `MJAPI` / `MJExplorer` ports (e.g. `:4138` / `:4208`), and a named Playwright session (`playwright-cli -s=morecheese-guide-pw`).
2. **Authentic ICF persona — ZERO proprietary strings.** Sign in as a seeded ICF staff user from `config/users/.staff-users.json` (recommended: **Marguerite Ashdown**, CEO, `m.ashdown@morecheese.example`, avatar initials `MA`, granted `Owner` + `Developer` + `UI` + `Finance` + `Election Inspector` roles and seated via `load-spaces.mjs` + `load-elections.mjs` + `load-community.mjs`). Never sign in with a corporate presenter email, and never sign in as `demo.user@morecheese.org` (which renders a red template-user warning banner).
3. **Secret hygiene.** Never print or commit `.env` values. Extract required keys file-to-file with value redaction.

## 2. Boot & Verify the Live ICF Stack

Ensure the full 17-BizApp + `more-cheese` database is built and running:

```sh
# 1. Build the isolated demo database (from the more-cheese repo root)
scripts/build-demo-db.sh --ws <isolated-ws> --db MJ_MoreCheese_FullLoom_4208 --presenter m.ashdown@morecheese.example
node scripts/load-community.mjs --mj <isolated-ws>/MJ --presenter m.ashdown@morecheese.example

# 2. Boot MJAPI (:4138) and MJExplorer (:4208) against that DB
# 3. Verify GraphQL health and Explorer reachability before capturing
curl -fsS http://localhost:4138/ -o /dev/null || true
curl -fsS http://localhost:4208/ -o /dev/null
```

## 3. Capture & Optimize the Shot Catalog

Run the repo's capture runner (wired to `npm run screenshots:refresh`):

```sh
# Inspect the full shot catalog without launching a browser
npm run screenshots:refresh -- --list

# Capture all shots at 1440x900 @2x (Retina) and optimize PNGs under 400 KB
npm run screenshots:refresh -- --base-url http://localhost:4208 --session morecheese-guide-pw

# Capture a single shot or subset by id/prefix
npm run screenshots:refresh -- --base-url http://localhost:4208 --only committees,voting
```

Key capture rules enforced by `scripts/capture-readme-screenshots.mjs`:

- Viewport: **`1440×900`** with **`deviceScaleFactor: 2`** (`2880×1800` physical pixels, crisp Retina rendering, optimized via lossless/palette PNG compression to `< 400 KB` per file where practical, hard cap enforced by `--verify-only`).
- Wait for every MJ loading spinner (`mj-loading`, `.loading-spinner`, skeleton loaders) to clear and network quiescence before shooting.
- Assert zero uncaught browser console errors, zero `"undefined"`/`"NaN"` labels in visible DOM text, and zero proprietary/internal strings.

## 4. Mandatory Visual Inspection

Open **every single captured PNG** under `docs/images/guide/` with an image viewer (`read_file` in agent sessions) and confirm:

- Real ICF data is visible (no empty states, no "No records found", no stuck spinners, no error toasts).
- Top-right user badge shows an authentic ICF staff persona (`MA` / Marguerite Ashdown), never an internal corporate login or the red template-user banner.
- Typography, charts, badges, tables, and drawers are legible with no clipped modals or broken icons.
- Every shot matches its caption in both `README.md` and `docs/SHOWCASE_GUIDE.md`.

## 5. Run Verification & Repo Gates

```sh
npm run screenshots:refresh -- --verify-only
npm run test:gates
npm run check:claude-md
npm run build:site
```

Close the Playwright session (`playwright-cli -s=morecheese-guide-pw close`) and stop the isolated servers before finishing.
