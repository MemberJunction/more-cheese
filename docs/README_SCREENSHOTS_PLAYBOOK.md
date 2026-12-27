# More Cheese README & Showcase Guide Screenshots Playbook

This playbook documents how to recapture, optimize, visually inspect, and verify the HiDPI multi-domain screenshots in [`docs/images/guide/`](images/guide/) used across [`README.md`](../README.md) and [`docs/SHOWCASE_GUIDE.md`](SHOWCASE_GUIDE.md).

---

## 1. Quality Bar & Hygiene Rules

Every committed screenshot in `docs/images/guide/*.png` must satisfy all six criteria:

| Criterion | Requirement |
|---|---|
| **Resolution & DPI** | Viewport `1440×900`, HiDPI `@2x` (`deviceScaleFactor: 2`, physical `2880×1800` or crisp downsampled HiDPI PNG) |
| **File-size budget** | Optimized PNG under **400 KB** (`--max-kb 400`) so GitHub README and guide pages load instantaneously |
| **Public cleanliness** | 100% International Cheese Federation (ICF) synthetic data — **zero** proprietary names, corporate emails, or internal client references |
| **Authentic persona** | Logged in as a real seeded ICF staff member (e.g., **Marguerite Ashdown**, CEO, `m.ashdown@morecheese.example`, initials `MA`) — **never** `demo.user@morecheese.org` (triggers the red template-user banner) |
| **Zero visual defects** | Zero spinners, zero skeleton loaders, zero empty states, zero `"undefined"` / `"NaN"` values, zero error toasts, zero uncaught console errors |
| **Visual sign-off** | Every regenerated PNG is visually inspected before commit |

---

## 2. Setting Up an Isolated Capture Rig

Never run screenshot captures against a shared dev database or occupied ports. Stand up an isolated database and server pair:

1. **Create a clean linked workspace** holding `MJ@next`, the 18 BizApps declared in `mj-app.json`, and `more-cheese`. Clone `bizapps-fpna` alongside `bizapps-sales`, register `@mj-biz-apps/fpna-server` in `dynamicPackages.server` as described in [Path B](SHOWCASE_GUIDE.md#path-b--full-linked-multi-repo-developer-setup-next-against-mjnext--18-sibling-bizapps), and set `INBOX_HMAC_SECRET` (generated via `openssl rand -hex 32`) and `MJ_MOCK_COMM_DIR=<more-cheese>/data/inbox` in `MJ/packages/MJAPI/.env`.
2. **Build the full Loom + Spaces + Unified Inbox + Elections + Community + FP&A database:**

   ```sh
   scripts/build-demo-db.sh \
     --ws <isolated-workspace> \
     --db MJ_MoreCheese_FullLoom_4208 \
     --presenter m.ashdown@morecheese.example

   node scripts/load-community.mjs \
     --mj <isolated-workspace>/MJ \
     --presenter m.ashdown@morecheese.example
   ```

3. **Grant the ICF executive persona full navigation permissions** (if not already granted) so every BizApps workspace renders complete data:
   - Ensure `m.ashdown@morecheese.example` has `Type = 'Owner'` and roles `Developer`, `UI`, `Finance`, `Election Inspector`, and `Marketplace Administrator`.
4. **Boot `MJAPI` (`:4138`) and `MJExplorer` (`:4208`)** with `AUTH_TYPE: 'local'` and `MJ_DEV_AUTH_DEFAULT_EMAIL=m.ashdown@morecheese.example`.
5. If the builder deferred FP&A, point MJAPI at the isolated database and follow the [FP&A setup guide](fpna-predictive-studio-showcase.md) to resume with `--from fpna`. Restart MJAPI before capture.

---

## 3. Running `scripts/capture-readme-screenshots.mjs`

The capture script is wired into `package.json` as `npm run screenshots:refresh`:

```sh
# List all configured shots and target filenames
npm run screenshots:refresh -- --list

# Dry-run URL resolution without launching a browser
npm run screenshots:refresh -- --dry-run --base-url http://localhost:4208

# Capture the full multi-domain suite (default session: morecheese-guide-pw)
npm run screenshots:refresh -- --base-url http://localhost:4208 --session morecheese-guide-pw

# Recapture specific domains only (comma-separated id or prefix)
npm run screenshots:refresh -- --base-url http://localhost:4208 --only committees,voting,ai

# Verify every committed PNG exists, has valid PNG headers, and meets the <400 KB budget
npm run screenshots:refresh -- --verify-only
```

### Optimization Pipeline

When capturing at `1440×900 @2x`, raw Chromium PNGs are often 600 KB–1.8 MB. The script automatically runs PNG optimization (preferring `pngquant` with `--quality=75-92 --strip`, falling back to `sips` / Node lossless re-encode) so screenshots stay razor-sharp on Retina displays while remaining comfortably under `400 KB`.

---

## 4. Shot Catalog & Domain Coverage

The full catalog spans **22+ screenshots** covering the linked BizApps, `morecheese_members`, MJ Docs, Saved Queries, and AI Chief of Staff (`Sage`):

| Pillar | Shots |
|---|---|
| **Overview & Core CRM** | Federation Home & App Switcher, Member Directory & Creameries, Member 360° Profile |
| **Commerce, Finance & Intelligence** | Membership & Congress Orders, Core Accounting & GL Batches, Sonar Engagement Scoring |
| **Governance & Democratic Operations** | Collaboration Spaces Hub, Committees v6.3 C4 Command Center, Committee Workspace & MJ Docs Minutes, Elections & Referenda Hub, Verified Ballot Results & Audit |
| **Execution & Strategy** | Meetings / Agendas / Tasks, Strategic Planning / OKRs / Critical Numbers |
| **Revenue, Ecosystem & Marketplaces** | Corporate Sponsorship Pipeline (`Sales`), Executed SOW Contracts (`Contracts`), Artisan Dairy Marketplace (`Marketplace`), Specialist Referral Network (`Referrals`) |
| **Member Community & Support** | Cheesemakers Online Community & Ideation (`Community`), Intake Forms & Surveys (`Forms`), Member Escalations (`Issues`), Confidential Encrypted Threads (`Secure Messaging`) |
| **AI & Analytics** | Live `Sage` Chief of Staff Cross-App Briefing (`MJ AI`), Federation Saved SQL Queries (`config/queries/`) |

---

## 5. Verification Checklist Before Opening a PR

```sh
npm run screenshots:refresh -- --verify-only
npm run test:gates
npm run check:claude-md
npm run build:site
```

1. Confirm `git status` shows only expected `docs/images/guide/*.png` and doc updates (no stray `.env`, `node_modules`, or temp files).
2. Run a quick string audit across modified docs to confirm zero proprietary strings leaked.
3. Tear down the isolated servers, close the Playwright browser session (`playwright-cli -s=morecheese-guide-pw close`), and drop the temporary database.
