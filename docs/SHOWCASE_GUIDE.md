# 🧀 More Cheese — The Complete End-to-End Showcase & Architecture Guide

> **A living, multi-year, 18-app MemberJunction OpenApp reference world modeling the fictional International Cheese Federation (ICF) — with `230,540` verified foreign keys, `125` Loom data directories, `224` cryptographic elections, `19` native `MJ Docs` / `MJ Slides` / `MJ Sheets` / `MJ Diagrams` flagship artifacts, `6` shaded vertical ICF Flow workflows, and full live `Sage` AI Chief of Staff coverage.**

[![MemberJunction OpenApp](https://img.shields.io/badge/MemberJunction-OpenApp_6.3-2563eb.svg)](https://github.com/MemberJunction/MJ)
[![Composed BizApps](https://img.shields.io/badge/Composed_BizApps-18_Apps-0f766e.svg)](#2-18-app-composed-architecture--data-flow-map)
[![Loom Corpus](https://img.shields.io/badge/Verified_FKs-230%2C540-d97706.svg)](#1-what-more-cheese-is--why-it-exists)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../LICENSE)

---

## 📑 Table of Contents

1. [What More Cheese Is & Why It Exists](#1-what-more-cheese-is--why-it-exists)
2. [18-App Composed Architecture & Data-Flow Map](#2-18-app-composed-architecture--data-flow-map)
3. [Complete End-to-End Setup Guide (3 Paths)](#3-complete-end-to-end-setup-guide-3-paths)
   - [Path A — One-Command OpenApp Install (`mj app install`)](#path-a--one-command-openapp-install-mj-app-install)
   - [Path B — Full Linked Multi-Repo Developer Setup (`next` against `MJ@next` & 18 Sibling BizApps)](#path-b--full-linked-multi-repo-developer-setup-next-against-mjnext--18-sibling-bizapps)
   - [Path C — Re-Running & Extending the Loom Causal Simulation + 21 Validation Gates](#path-c--re-running--extending-the-loom-causal-simulation--21-validation-gates)
4. [Deep Visual Walkthrough of Every Functional Area (36 HiDPI Screenshots)](#4-deep-visual-walkthrough-of-every-functional-area-29-hidpi-screenshots)
   - [Chapter 1 — Federation Overview & Core Member CRM (`Home`, `MoreCheese`, `Common`)](#chapter-1--federation-overview--core-member-crm-home-morecheese-common)
   - [Chapter 2 — Commerce, General Ledger & Member Engagement Intelligence (`Orders`, `Accounting`, `Sonar`)](#chapter-2--commerce-general-ledger--member-engagement-intelligence-orders-accounting-sonar)
   - [Chapter 3 — Governance, Spaces, Committees v6.3 C4 & Democratic Voting (`Collaboration`, `Committees`, `Voting`)](#chapter-3--governance-spaces-committees-v63-c4--democratic-voting-collaboration-committees-voting)
   - [Chapter 4 — Meetings, WBS Execution & Strategic Planning (`Meetings`, `Tasks`, `Planning`)](#chapter-4--meetings-wbs-execution--strategic-planning-meetings-tasks-planning)
   - [Chapter 5 — Commercial Sponsorships, SOW Contracts, Marketplace & Specialist Referrals (`Sales`, `Contracts`, `Marketplace`, `Referrals`)](#chapter-5--commercial-sponsorships-sow-contracts-marketplace--specialist-referrals-sales-contracts-marketplace-referrals)
   - [Chapter 6 — Member Community, Surveys, Escalations & Encrypted Governance Threads (`Community`, `Forms`, `Issues`, `Secure Messaging`)](#chapter-6--member-community-surveys-escalations--encrypted-governance-threads-community-forms-issues-secure-messaging)
   - [Chapter 7 — AI-Native Federation: Live `Sage` Chief of Staff & Curated SQL Analytics (`MJ AI`, `Data Explorer`)](#chapter-7--ai-native-federation-live-sage-chief-of-staff--curated-sql-analytics-mj-ai-data-explorer)
   - [Chapter 8 — Native Knowledge Artifacts: Research Reports (`MJ Docs`), Board Decks (`MJ Slides`) & Live Financial Workbooks (`MJ Sheets`)](#chapter-8--native-knowledge-artifacts-research-reports-mj-docs-board-decks-mj-slides--live-financial-workbooks-mj-sheets)
5. [AI Chief of Staff & Analytics Prompt Cookbook (12 Ready-to-Run Prompts)](#5-ai-chief-of-staff--analytics-prompt-cookbook-12-ready-to-run-prompts)
6. [Complete Reference Inventory: Schema, Artifacts, Queries & Repository Anatomy](#6-complete-reference-inventory-schema-artifacts-queries--repository-anatomy)
7. [Troubleshooting, Performance & Extending More Cheese for Your Industry](#7-troubleshooting-performance--extending-more-cheese-for-your-industry)

---

## 1. What More Cheese Is & Why It Exists

Most enterprise software demos fail the moment an executive, analyst, or AI agent asks a cross-domain question. Traditional synthetic fixtures generate isolated tables with `faker.js`: member join dates don't align with invoice dates, committee rosters contradict voting rolls, churned members still appear in active conference registrations, and BI charts flatten into uniform random noise.

**More Cheese** exists to prove what an enterprise-grade, AI-native platform looks like when **18 independent MemberJunction BizApps** compose over a **single causally consistent, multi-year simulated universe**.

More Cheese models the fictional **International Cheese Federation (ICF)** — a global trade and professional association headquartered in Madison, Wisconsin with regional chapters across North America and Europe (`California`, `Wisconsin`, `New England`, `Pacific Northwest`, `France`, `Benelux & Nordic`, `Alpine Cantons`, and `Italy DOP`). Every entity, transaction, vote, discussion thread, research report, and financial cell in the ICF world obeys shared causal history generated by **[Loom](https://github.com/MemberJunction/loom)** (`@memberjunction/loom`):

### Why Causal Synthetic History Matters

| Failure Mode of Random Fixtures | How More Cheese + Loom Solves It |
|---|---|
| **Broken cross-app joins** — orders reference non-existent members or mismatched dates | **100% Referential Closure**: `230,540` verified foreign keys across 4 tiers with `0` orphans, enforced on every PR by `scripts/check-metadata-closure.mjs`. |
| **Flat, non-predictive signals** — ML models and AI agents find zero real correlations | **Joint Latent Variables**: member tenure, event attendance, committee service, certification progress, spend, and churn latency co-evolve over 11+ years (`2015–2026`). |
| **Frozen demo clock** — demo data goes stale months after release | **Accumulative Monthly Cadence (`base ⊆ head`)**: each monthly run appends the next calendar month of records, blog posts, votes, and internal memos on top of committed primary keys without ever re-minting or dropping history. |
| **Shallow single-table stories** — no narrative backing behind metrics | **Full Narrative & Document Corpus**: `1,213` public blog posts (`content/blog/`), `2,272` internal staff memos (`vault/internal/`), `1,356` community forum posts, `594` Space chat messages, and `16` publication-grade `MJ Docs` / `MJ Slides` / `MJ Sheets` artifacts grounded in the exact same numbers. |

### The ICF World at a Glance (Live Verified Scale)

| Domain Pillar | Live ICF Dataset Scale |
|---|---|
| **Members & Organizations** | `3,279` People (`2,330` Member Profiles) · `641` Creameries & Partner Organizations · `2,972` Relationships · `3,412` Geocoded Addresses · `7,973` Contact Methods |
| **Commerce & Finance** | `16,757` Orders (`$3.19M+` confirmed value across `14,224` open/confirmed orders) · `13,852` Payments · `16` GL Accounts · `16` Catalog Products |
| **Learning, Competition & Advocacy** | `63` Courses · `4,276` Course Enrollments · `7` Certifications (`123` earned) · `423` World Cheese Cup Entries · `1,007` Legislative Advocacy Actions |
| **Governance & Democratic Voting** | `9` Active Committees (6 Standing + 3 Subcommittees) · `38` Multi-Year Terms · `309` Synced Roster Seats · `306` Meetings · `1,239` Agenda Items · `101` Committee Motions · `75` MJ Docs Minutes · `224` Elections (`5,373` encrypted ballots!) |
| **Collaboration & Community** | `87` Collaboration Spaces (`39` core + chapter/term sub-spaces) · `594` Space Chat Messages · `29` Community Forums · `1,356` Forum Posts (`90` Q&As, `3,440` Reactions, `4` Quadratic Idea Campaigns with `332` allocations) |
| **Strategy, Revenue & Ecosystem** | `2` Active Strategic Plans · `10` Critical Numbers · `239` WBS Tasks · `18` Corporate Sponsorship Deals (`$512K` open pipeline) · `7` Active SOW Contracts (`$376K`) · `24` Artisan Dairy Marketplace Listings · `18` Verified Referral Specialists |
| **Support, Surveys & Security** | `869` Form Responses (`2,760` answers across 2 published forms) · `103` Member Support Issues (`209` comments) · `50` End-to-End Encrypted Secure Threads (`238` messages) |
| **Native Artifacts & Analytics** | `21` Flagship Artifacts (`6` Research Reports = `10,763` words · `5` Slide Decks · `5` Multi-Tab Workbooks with `390` live formulas & `14` Range Charts · `5` Interactive SchemaVersion 2 `MJ Diagrams`) · `6` Flagship `TB` Shaded MJ Flow Workflows · `34` ICF Curated SQL Queries (`127` approved system-wide) |
| **MJ Media Studio Productions** | `3` Flagship Pre-Rendered Playable Media Artifacts in **`ICF Media Productions`** & **Media Studio** (`/app/media-studio`): `ICF 2026 Madison Summit Hero Poster` [`Image Production`, 3 PNG variants] · `ICF Q4 Artisan Export Outlook` [`Video Production`, 31s 720p H.264/AAC MP4 + poster + WebVTT] · `ICF Weekly Market & Cooperative Briefing` [`Audio Production`, 39s `-16 LUFS` MP3 + 160-bar waveform peaks + WebVTT], seeded via `scripts/seed-media-studio-assets.mjs` — see [ICF Media Studio Showcase](media-studio-icf-showcase.md) |
| **MJ Diagrams (Editable ERDs, Live Org Charts & ICF Showcase Diagrams)** | `5` Flagship Library Diagrams (`ICF Core Domain Editable ERD` [`Preset: erd`, shaded schema zones, crow's-foot FKs, live drift banner] · `ICF Leadership & Standards Committee (Live Org Chart)` [`People.SupervisorPersonID` + cross-entity Sponsor card, viewer RLS+FLS `FLS Guard Active`] · `ICF World Cheese Cup 2026 — End-to-End Operations & Judging Flow` · `ICF Enterprise Architecture & Creamery Data Model` · `ICF Member & Apprentice Creamery Certification Journey`) — see [ICF Diagrams, Editable ERDs & Live Data Showcase](diagrams-editable-erd-live-data-showcase.md) |
---

## 2. 18-App Composed Architecture & Data-Flow Map

More Cheese follows the **MemberJunction OpenApp Composable Architecture**: it **never forks** MemberJunction Core or any upstream BizApp. Instead, it declares **18 upstream BizApps** in [`mj-app.json`](../mj-app.json) and adds one thin, strictly additive domain schema (`morecheese_members`) plus three lightweight npm packages (`@mj-biz-apps/more-cheese-entities`, `@mj-biz-apps/more-cheese-server`, `@mj-biz-apps/more-cheese-ng`).

```mermaid
flowchart TB
    subgraph Core["MemberJunction Core Framework (v6.3)"]
        MJCore["__mj Schema · Metadata · Entities · Auth · GraphQL · Queries"]
        MJAI["MJ AI · Sage Chief of Staff · Agent Skills · Predictive Studio"]
        MJDocs["Unified Library · MJ Docs · MJ Slides · MJ Sheets · Knowledge Hub"]
    end

    subgraph Foundation["Tier 1 — Shared Party & Operational Foundations"]
        Common["bizapps-common<br/>(__mj_BizAppsCommon)<br/>People · Orgs · Addresses · Relationships"]
        Tasks["bizapps-tasks<br/>(__mj_BizAppsTasks)<br/>Tasks · WBS · Meetings · Agendas"]
        Collab["bizapps-collaboration<br/>(__mj_BizAppsCollaboration)<br/>Spaces · Dual-Band Docs · Chat"]
        Accounting["bizapps-accounting<br/>(__mj_BizAppsAccounting)<br/>GL Accounts · Subledger · Batches"]
    end

    subgraph Operations["Tier 2 — Commerce, Governance & Engagement Engines"]
        Orders["bizapps-orders<br/>(__mj_BizAppsOrders)<br/>Orders · Payments · Subscriptions"]
        Voting["bizapps-voting<br/>(__mj_BizAppsVoting)<br/>Secret Ballots · Tallies · Audit Hashes"]
        Committees["bizapps-committees (v6.3 C4)<br/>(__mj_BizAppsCommittees)<br/>Committees · Terms · Motions · Minutes"]
        Sonar["bizapps-sonar<br/>(__mj_BizAppsSonar)<br/>Engagement Models · Signals · Risk Bands"]
        Planning["bizapps-planning<br/>(__mj_BizAppsPlanning)<br/>Strategic Plans · OKRs · Critical Numbers"]
        Contracts["bizapps-contracts<br/>(__mj_BizAppsContracts)<br/>SOW Agreements · Terms · Schedules"]
    end

    subgraph Ecosystem["Tier 3 — Commercial, Community & Service Apps"]
        Sales["bizapps-sales<br/>(__mj_BizAppsSales)<br/>Sponsorship Deals · Stages · Forecast"]
        FPNA["bizapps-fpna<br/>(__mj_BizAppsFPNA)<br/>Treasury · Forecasts · Board Packs"]
        Marketplace["bizapps-marketplace<br/>(__mj_BizAppsMarketplace)<br/>Equipment Listings · Trusted Sellers"]
        Referrals["bizapps-referrals<br/>(__mj_BizAppsReferrals)<br/>Verified Specialists · SLA Matching"]
        Community["bizapps-community<br/>(__mj_BizAppsCommunity)<br/>Forums · Q&A Canon · Idea Wallets"]
        Forms["bizapps-forms<br/>(__mj_BizAppsForms)<br/>Surveys · Applications · Analytics"]
        Issues["bizapps-issues<br/>(__mj_BizAppsIssues)<br/>Member Triage · Kanban · SLAs"]
        Secure["bizapps-secure-messaging<br/>(__mj_BizAppsSecureMessaging)<br/>End-to-End Encrypted Threads"]
    end

    subgraph Domain["Tier 4 — Additive Downstream Association Extension"]
        MC["More Cheese Demo<br/>(morecheese_members)<br/>Member Profiles · Org Profiles · Courses ·<br/>Certifications · Competitions · Advocacy"]
    end

    MJCore --> Foundation
    Common --> Orders & Voting & Committees & Sonar & Planning & Contracts & Sales & Marketplace & Referrals & Community & Forms & Issues & Secure & MC
    Tasks --> Committees & Planning & Sales & Collab
    Collab --> Committees & Community
    Voting --> Committees
    Common --> FPNA
    Accounting --> Orders & Sales & FPNA
    Orders --> Contracts & Sales & Marketplace & Sonar & MC
    Contracts --> Sales
    MJDocs -.-> Collab & Committees & Planning & FPNA
    MJAI -.-> Foundation & Operations & Ecosystem & Domain
```

### How the 18 BizApps Compose Without Duplicating Tables

1. **Single Party Directory (`bizapps-common`)**: Every member, sponsor contact, committee chair, forum author, marketplace seller, and specialist shares one canonical `Person` and `Organization` table. `morecheese_members` attaches association-specific columns (`MemberNumber`, `Segment`, `JoinDate`, `CheeseFocus`) via clean foreign keys.
2. **Committees v6.3 C4 Composition (`bizapps-committees`)**: Rather than reinventing documents, chat, meetings, and ballots inside Committees, C4 committees **compose** four peer apps:
   - Each Committee and multi-year `Term` is an IS-A `Collaboration Space` (`__mj_BizAppsCollaboration.Space`) with synced seats (`309` memberships).
   - Every committee meeting is a canonical `Tasks: Meeting` (`306` meetings, `1,239` agenda items).
   - Every committee minute is a versioned **MJ Doc** (`75` minutes linked as `Space Items`).
   - Every committee motion vote runs through `bizapps-voting`'s cryptographic ballot engine (`101` motions linked via `Motion.VotingElectionID`).
3. **Quote-to-Cash Sponsorship Flow (`Sales` → `Contracts` → `Orders` → `Accounting`)**: Corporate sponsors (`LactoLab Rapid Pathogen`, `Vermont Copper Kettle`, `Alpine Vat & Curd Systems`, etc.) move through `Sales` pipeline stages (`$512K` open pipeline), execute `Contracts` SOW agreements (`7` active SOWs totaling `$376K`), bill via `Orders` payment schedules, and post to `Accounting` GL accounts.
4. **Cross-App Intelligence (`Sonar` + `Predictive Studio` + `Sage` AI)**: Engagement scoring (`Sonar`), churn prediction (`Predictive Studio`), and conversational briefings (`Sage`) read directly from canonical Orders, Events, Certifications, Committees, Sales, and Voting entities — zero brittle ETL shadow tables.

---

## 3. Complete End-to-End Setup Guide (3 Paths)

Choose the setup path that matches your goal:

| Path | Best For | Time | Prerequisites |
|---|---|---|---|
| **Path A — `mj app install`** | Installing More Cheese into an existing MJ 6.3+ host | ~5–10 min | Running MJ 6.3+ SQL Server host, `@memberjunction/cli` |
| **Path B — Linked Multi-Repo Workspace** | Full 18-app dev/demo rig with Spaces, Elections, Community, Artifacts and FP&A | ~20–30 min | Node 20.12+, pnpm 10+, SQL Server, `sqlcmd`, sibling `MJ` + 18 `bizapps-*` clones, Predictive Studio v2 sidecar for ML |
| **Path C — Loom Simulation & Gates** | Extending the dataset by a month, modifying causal rules, or running all 21 CI gates | ~5–15 min | Node 20+, `MemberJunction/loom` checkout, optional `GEMINI_API_KEY` |

---

### Path A — One-Command OpenApp Install (`mj app install`)

If you already operate a MemberJunction `>=6.3.0` host with SQL Server, install More Cheese and its dependency graph via the MJ CLI:

```bash
# Optional: pre-configure your personal presenter login (cloned from demo.user@morecheese.org)
export MJ_INSTALL_USER_EMAIL="you@your-org.example"
export MJ_INSTALL_USER_FIRST_NAME="Alex"
export MJ_INSTALL_USER_LAST_NAME="Mercer"
export MJ_INSTALL_TEMPLATE_FOR_NEW_USERS=1

# Install More Cheese OpenApp from GitHub (resolves manifest dependencies automatically)
npx mj app install https://github.com/MemberJunction/more-cheese
```

> [!IMPORTANT]
> **Never sign in as `demo.user@morecheese.org` directly.** `demo.user@morecheese.org` is a **template user** (`IsTemplate = 1`) whose dashboards, settings, and pinned views are copied to new users. Explorer renders a red warning banner if you sign in as the template user. Always sign in as your own user — or clone any new user later with:
> ```bash
> npx mj user clone --from demo.user@morecheese.org --email member@your-org.example --first Jordan --last Patel
> ```

Each new presenter's Home opens with **Conversations** and the six role dashboards pinned, each with a thumbnail, in persona order: **CEO — Executive Association Pulse**, **CFO — Revenue & Orders Workbench**, **VP Membership & Events — Growth Hub**, **IT & AI Platform Admin — Operations Cockpit**, **Data & AI Analyst — Multi-Pane Workbench** and **Power User — Daily Member Services Home**. **Home → gear → Switch Dashboard** lists the same six.

#### Optional Dropbox access (`MORECHEESE_SHARED_KEY`)

The install includes Skip Client. A presenter can configure a private Skip API key later for live authoring. The pinned dashboards use local `MJ: Components` records and run without a Skip API key or the More Cheese Shared Key. To enable Knowledge Hub's `vault/internal` Dropbox source, add the shared key for the read-only `Dropbox OAuth` credential to `packages/MJAPI/.env` and restart MJAPI.

```bash
MORECHEESE_SHARED_KEY=<shared-demo-key>
```

Without the shared key, only the demo Dropbox drive stays locked.

---

### Path B — Full Linked Multi-Repo Developer Setup (`next` against `MJ@next` & 18 Sibling BizApps)

To run the **complete 18-app + More Cheese Loom environment** — including **87 Collaboration Spaces**, **224 cryptographic Voting Elections (5,373 ballots)**, **29 Community Forums (1,356 posts)**, and **16 flagship `MJ Docs` / `MJ Slides` / `MJ Sheets` artifacts** — assemble an isolated pnpm mega-workspace.

#### Step 1 — Directory Layout

Place `MJ`, the 18 sibling `bizapps-*` repos, and `more-cheese` inside a single workspace parent folder (e.g. `~/mj-morecheese-ws/`):

```text
~/mj-morecheese-ws/
├── package.json                 # Root pnpm overrides (workspace:* pins + type-graphql patch)
├── pnpm-workspace.yaml          # Globs MJ/packages/*, bizapps-*/packages/*, more-cheese/packages/*
├── MJ/                          # MemberJunction/MJ (branch: next)
├── more-cheese/                 # MemberJunction/more-cheese (branch: next)
├── bizapps-common/              # 1.  __mj_BizAppsCommon
├── bizapps-tasks/               # 2.  __mj_BizAppsTasks
├── bizapps-accounting/          # 3.  __mj_BizAppsAccounting
├── bizapps-orders/              # 4.  __mj_BizAppsOrders
├── bizapps-collaboration/       # 5.  __mj_BizAppsCollaboration
├── bizapps-voting/              # 6.  __mj_BizAppsVoting
├── bizapps-committees/          # 7.  __mj_BizAppsCommittees (v6.3 C4)
├── bizapps-forms/               # 8.  __mj_BizAppsForms
├── bizapps-community/           # 9.  __mj_BizAppsCommunity
├── bizapps-issues/              # 10. __mj_BizAppsIssues
├── bizapps-sonar/               # 11. __mj_BizAppsSonar
├── bizapps-secure-messaging/    # 12. __mj_BizAppsSecureMessaging
├── bizapps-contracts/           # 13. __mj_BizAppsContracts
├── bizapps-planning/            # 14. __mj_BizAppsPlanning
├── bizapps-sales/               # 15. __mj_BizAppsSales
├── bizapps-fpna/                # 16. __mj_BizAppsFPNA
├── bizapps-marketplace/         # 17. __mj_BizAppsMarketplace
└── bizapps-referrals/           # 18. __mj_BizAppsReferrals
```

> [!WARNING]
> **Single-Copy Invariant**: Run `pnpm install` **ONLY** at the mega-workspace root (`~/mj-morecheese-ws/`). Never run `npm install` or `pnpm link` inside a member repository — duplicate `type-graphql` or `@memberjunction/global` copies break GraphQL schema compilation and silently split `ClassFactory` registries.

#### Step 2 — Wire Local Host Bootstraps (Local-Only, Never Committed to `MJ`)

1. In `MJ/mj.config.cjs`, register **19 server bootstraps** under `dynamicPackages.server` (18 BizApps including `@mj-biz-apps/fpna-server`, plus `@mj-biz-apps/more-cheese-server`). Register **19 client bootstraps** under `dynamicPackages.client` (including `@mj-biz-apps/fpna-ng` and `@mj-biz-apps/more-cheese-ng`).
2. Add the corresponding `@mj-biz-apps/*` `workspace:*` dependencies to `MJ/packages/MJAPI/package.json` (server + entities), `MJ/packages/MJExplorer/package.json` (client + entities), and `MJ/package.json` (server packages so `MJCLI` and loader scripts resolve them when running from `MJ/`).
3. Ensure `MJ/packages/MJExplorer/angular.json` excludes `"@mj-biz-apps/*"` from Vite prebundling:
   ```json
   "exclude": ["@memberjunction/*", "@mj-biz-apps/*"]
   ```
4. Configure `MJ/.env` and `MJ/packages/MJAPI/.env` with your SQL Server credentials, target `DB_DATABASE=MJ_MoreCheese_Demo`, `GRAPHQL_PORT=4138`, `MJ_DEV_AUTH_ENABLED=true`, `MJ_DEV_AUTH_DEFAULT_EMAIL=m.ashdown@morecheese.example`, `INBOX_HMAC_SECRET=<64-hex-char-secret>` (generate once with `openssl rand -hex 32`; required by both `scripts/build-demo-db.sh`'s `inbox` stage and `MJAPI`), `MJ_MOCK_COMM_DIR=~/mj-morecheese-ws/more-cheese/data/inbox` (for MJAPI's multi-source Unified Inbox fixtures), and your AI vendor API keys (`OPENAI_API_KEY`, `AI_VENDOR_API_KEY__GeminiLLM`, etc.).
5. Install and build all workspace packages:
   ```bash
   cd ~/mj-morecheese-ws
   pnpm install
   pnpm --filter '@mj-biz-apps/*' build
   ```

#### Step 3 — Build the Complete Database via `scripts/build-demo-db.sh`

From the `more-cheese/` repository root, run the end-to-end builder (using an authentic ICF staff login such as CEO **Marguerite Ashdown**, `m.ashdown@morecheese.example`):

```bash
cd ~/mj-morecheese-ws/more-cheese

# Runs all 11 stages: create -> mj -> 18 apps -> more-cheese -> codegen -> data -> presenter -> spaces (+ artifacts) -> inbox -> elections -> fpna
# Preflights INBOX_HMAC_SECRET from env / MJ/packages/MJAPI/.env / MJ/.env before `create` drops the database.
scripts/build-demo-db.sh \
  --ws ~/mj-morecheese-ws \
  --db MJ_MoreCheese_Demo \
  --presenter m.ashdown@morecheese.example \
  --logs ~/mj-morecheese-ws/demo-db-logs

# Load all 29 Community Forums, 1,356 Posts, 90 Q&As, 4 Quadratic Idea Campaigns & 3,440 Reactions
node scripts/load-community.mjs \
  --mj ~/mj-morecheese-ws/MJ \
  --presenter m.ashdown@morecheese.example
```

##### Anatomy of `scripts/build-demo-db.sh` (Why Every Stage Matters)

1. **`create`**: Drops and creates the target SQL Server database with `READ_COMMITTED_SNAPSHOT ON` and grants `db_owner` to `MJ_CodeGen` (only after preflighting `INBOX_HMAC_SECRET` whenever `inbox` is due).
2. **`mj`**: Applies `MJ` core migrations (`209+` scripts) and pushes `MJ/metadata/` with `MJ_DYNAMIC_PACKAGES=none`.
3. **`apps`** installs all **18 BizApps** in dependency order (`common` → `tasks` → `accounting` → `orders` → `collaboration` → `voting` → `committees` → `forms` → `community` → `issues` → `sonar` → `secure-messaging` → `contracts` → `planning` → `sales` → `fpna` → `marketplace` → `referrals`). It creates each schema, runs migrations and pushes each app's `metadata/`.
4. **`more-cheese`**: Applies `morecheese_members` baseline and schema migrations.
5. **`codegen`**: Runs `spDeleteUnneededEntityFields` + per-app `mj codegen --skipfiles` (using the workspace-compiled `MJ/packages/MJCLI/bin/run.js`, never a stale global `mj` binary!) and asserts zero view-vs-`EntityField` drift.
6. **`data`**: Runs `mj sync push` from **`MJ/` cwd** with **`NODE_OPTIONS=--max-old-space-size=16384`** and **all app server packages loaded** (never `--no-app-packages`!) on temporary copies of `generated/` and `config/` (so sync stamps never dirty your git working tree), plus pushes `metadata/artifacts/` (`16` flagship Docs, Slides & Sheets).
7. **`presenter`**: Ensures your sign-in user exists (cloning `demo.user@morecheese.org` if new) and grants `Election Inspector` and operational roles.
8. **`spaces`**: Runs [`scripts/load-spaces.mjs`](../scripts/load-spaces.mjs) to replay `data/spaces/spaces.plan.json` through Collaboration's owner-authenticated entity rules (`87` Spaces, `830+` seats, `594` chats, `577` linked people & avatars, historically backdated), then runs [`scripts/link-showcase-artifacts.mjs`](../scripts/link-showcase-artifacts.mjs) to file all **16** Research Reports, Board Decks, and Workbooks into Collaboration Space Libraries and grant `MJ: Artifact Permissions`.
9. **`inbox`**: Runs [`scripts/load-inbox.mjs`](../scripts/load-inbox.mjs) with `--sync` (exporting `MJ_MOCK_COMM_DIR=data/inbox` and using `INBOX_HMAC_SECRET` matching MJAPI) to activate `LocalJsonMultiSource` and `MJCollaboration`, configure `DeterministicT0` entity resolvers, seed ICF categories, rules, and connected accounts (`Personal`, `Org Shared` `members@morecheese.org` with presenter `AuthorizedUserIDs`, and `Native Virtual` Collaboration Spaces), grant conversation permissions on the 5 canonical Collaboration Spaces, ensure headline demo records (`ORDER-44821`, `R-904`, `World Cheese Cup 2026`), and perform the initial sync across all 5 sources.
10. **`elections`**: Runs [`scripts/load-elections.mjs`](../scripts/load-elections.mjs) to execute **204 historical & open elections** (`5,373` encrypted ballots) through Voting's real `CastEngine`, `TallyEngine`, and `CertificationEngine`, preserving cryptographic roll/ballot hashes while backdating timestamps.
11. **`fpna`**: Runs the [FP&A showcase](fpna-predictive-studio-showcase.md) after elections. If MJAPI is offline, the database build succeeds and prints a resume command. Use `--with-fpna` to require this step during the build or `--skip-ml` to load just treasury and snapshots.

#### Step 4 — Boot `MJAPI` and `MJExplorer`

```bash
# Terminal 1 — MJAPI GraphQL Server (e.g. :4138)
# Ensure packages/MJAPI/.env has the same INBOX_HMAC_SECRET used during build-demo-db.sh
# and MJ_MOCK_COMM_DIR pointing to ~/mj-morecheese-ws/more-cheese/data/inbox.
# For a full FP&A Predictive Studio v2 run, also set PREDICTIVE_STUDIO_SIDECAR_URL
# (e.g. http://localhost:8000) and matching STORAGE_LOCAL_ROOT (default ~/.memberjunction/storage)
# so MJAPI uses the live quant sidecar (Sobol+HiGHS) and can reload trained local model artifacts.
cd ~/mj-morecheese-ws/MJ/packages/MJAPI
MJ_MOCK_COMM_DIR=~/mj-morecheese-ws/more-cheese/data/inbox PREDICTIVE_STUDIO_SIDECAR_URL=http://localhost:8000 STORAGE_LOCAL_ROOT="$HOME/.memberjunction/storage" NODE_OPTIONS=--max-old-space-size=16384 pnpm start

# Terminal 2 — MJExplorer Angular 21 App (e.g. :4208)
# Run prestart so --open-app-client-bootstrap wires all 19 client packages.
cd ~/mj-morecheese-ws/MJ/packages/MJExplorer
pnpm run prestart
NODE_OPTIONS=--max-old-space-size=16384 pnpm exec ng serve --port 4208
```

If the builder deferred FP&A, start the Predictive Studio v2 sidecar and run the printed `--from fpna` command from `more-cheese/`. Use `--sidecar-url <url>` to select a different endpoint. Restart MJAPI after loading.

Open **`http://localhost:4208/`** — Explorer authenticates via local dev auth as **Marguerite Ashdown** (`ICF CEO`) with all 18 BizApps, `MoreCheese`, `Library`, `Chat`, and `Data Explorer` live.

---

### Path C — Re-Running & Extending the Loom Causal Simulation + 21 Validation Gates

All synthetic data generation in More Cheese is declarative and lives under `data/`:

| Path | Responsibility |
|---|---|
| `data/domain.json` | Causal world graph: latent distributions, entity schemas, avatar/logo palettes, lifecycle transitions, and cross-app FK wiring across all 125 `generated/` directories |
| `data/ruleset/` | Declarative business validation & causal consistency rules checked by Loom |
| `data/plans/` | Monthly increment plans (`YYYY-MM.plan.json` + `.decisions.json`) recording every monthly expansion cycle |
| `data/spaces/` | Collaboration Spaces plan (`spaces.plan.json`) & multi-year Space chat transcripts (`chats/*.json`) |
| `data/elections/` | Elections plan (`elections.plan.json`), committee motion ballots (`committee-motion-ballots.json`), polls, e-votes, candidate statements & standards comments |
| `data/community/` | 94-month Community plan (`community.plan.json`): 9 Community Spaces, 29 Forums, 1,356 Posts, 90 Q&As, 4 Idea Campaigns |
| `generated/checkpoint.json` | Load-bearing simulation continuity state (`cycleIndex`, `asOfDate`, `activeEntityIds`, `latentStates`) — **never hand-edit** |
| `content/` & `vault/internal/` | `1,213` public blog posts, press releases, annual reports, and `2,272` internal staff documents synchronized to the exact Loom timeline |

#### Extending the World by One Month

The repository ships a complete end-to-end Claude/Agent skill ([`.claude/skills/morecheese-monthly-run/SKILL.md`](../.claude/skills/morecheese-monthly-run/SKILL.md)) and zero-dependency CLI scripts to advance the ICF world by one calendar month while upholding the **`base ⊆ head` retention invariant**:

```bash
# 1. Check which blog weeks, Loom cycles, and internal staff weeks are due
node scripts/monthly-run.mjs status

# 2. Verify pinned Loom commit & run deterministic compilation / validation
node scripts/monthly-run.mjs loom-ref
npm run validate:loom
npm run test:loom-mutations

# 3. Rebuild Spaces, Elections, and Community plans cleanly (append-only; refuses history rewrites)
node scripts/build-spaces-plan.mjs --check
node scripts/build-elections-plan.mjs --check
node scripts/build-community-plan.mjs --check
```

#### The 21 Zero-Database Validation & Release Gates

Every pull request into `MemberJunction/more-cheese` executes a comprehensive, database-free gate suite in `.github/workflows/changes.yml`:

```bash
npm run test:gates                    # 440+ unit/integration specs validating every gate script itself
node scripts/check-metadata-closure.mjs # 230,540 FKs + base ⊆ head retention invariant across all 125 dirs
node scripts/build-spaces-plan.mjs --check
node scripts/build-elections-plan.mjs --check
node .github/scripts/determine-next-version.mjs --self-test
node .github/scripts/check-dependency-model.mjs --self-test && node .github/scripts/check-dependency-model.mjs
npm run check:claude-md               # CLAUDE.md line/byte budget, link resolution, skill & rule routing
npm run lint:peer-ranges              # Peer ranges match mj-app.json floor, zero exact pins
npm run lint:migrations               # Monotonic Skyway migration ordering
npm run lint:distribution             # Shipped SQL installs cleanly on a stranger's database
npm run test:teardown                 # Teardown scripts cleanly invert migrations
npm run check:ownership               # Every config/ (45) and generated/ (125) dir classified in ownership.json
npm run check:shared-credentials      # All shipped credentials sealed with MORECHEESE_SHARED_KEY
npm run screenshots:refresh -- --verify-only # All 29 HiDPI guide PNGs present, valid IHDR, <= 400 KB
npm run build:packages                # Compiles Entities, Server, and Angular packages
npm run build:site                    # Builds the 1,553-file ICF public static site (1,213 blog posts)
```

---

## 4. Deep Visual Walkthrough of Every Functional Area (36 HiDPI Screenshots)

Every screenshot below was captured live at **`1440×900 @2x`** Retina resolution in the linked More Cheese workspace, authenticated as **Marguerite Ashdown** (CEO, International Cheese Federation).

---

### Chapter 1 — Federation Overview & Core Member CRM (`Home`, `MoreCheese`, `Common`)

#### 1.1 Unified Federation Home & Composed Apps

The MemberJunction Explorer Home screen welcomes ICF CEO **Marguerite Ashdown** with immediate single-click access to the installed BizApps alongside `MoreCheese`, `Library`, `Chat`, `Data Explorer`, `Dashboards`, `Knowledge Hub`, and `Predictive Studio` — unified under one identity, one global `⌘K` search bar, and one shared metadata layer.

![Federation Overview & Composed App Switcher](./images/guide/01-federation-home-app-switcher.png)

#### 1.2 Additive `MoreCheese` Domain Schema Hub (`morecheese_members`)

Rather than bloating `Common` or `Orders` with cheese-industry columns, the **MoreCheese** application cleanly encapsulates all **10 association-specific entities** (`Advocacy Actions`, `Certifications`, `Competition Entries`, `Course Enrollments`, `Courses`, `Data Quality Labels`, `Member Certifications`, `Member Profiles`, `Member Renewal Signals`, and `Organization Profiles`).

![MoreCheese Domain Schema Hub](./images/guide/24-morecheese-association-hub.png)

#### 1.3 Federation Party Directory (`Common` — 3,292 People & 601 Active Organizations)

**BizApps Common** powers the single source of truth across every application: **`3,292` People**, **`601` active Organizations** (`653` total creameries, distributors, labs, and guilds), **`2,972` employment & reporting relationships**, automated data-quality gap tracking (`1,317` gaps surfaced for staff stewardship), and organization-type analytics.

![Member Directory & Artisan Creameries](./images/guide/02-member-directory-creameries.png)

#### 1.4 Artisan Cheesemaker Profile (`morecheese_members: Member Profiles`)

Each `Member Profile` extends a canonical `Common: Person` with association-native attributes — Member Number (`ICF-100873`), Producer/Retailer/Supplier Segment, Join Date, geocoded Region/Country/City (`EU · Germany · Münster`), linked Creamery (`Nornbrook Cheese & Provisions`), certifications, and predictive renewal risk signals.

![Member 360 Profile](./images/guide/03-member-360-profile.png)

---

### Chapter 2 — Commerce, General Ledger & Member Engagement Intelligence (`Orders`, `Accounting`, `Sonar`)

#### 2.1 Membership Dues, World Cheese Congress Orders & Receivables (`Orders`)

In MemberJunction **BizApps Orders**, the confirmed order **is** the receivable — eliminating duplicate invoice sync tables. The ICF executive dashboard tracks **`14,224` confirmed orders (`$3,190,302` total value)**, **`$393,438` open receivables** across `1,697` overdue invoices, **`$100,436.00` customer credits**, fulfillment queues, and top lifetime members (such as *Henri Dubois* — `75` orders totaling `$12,293`).

![Membership, Congress Orders & Invoicing](./images/guide/04-orders-membership-invoicing.png)

#### 2.2 Core Accounting, Subledger & GL Batch Dispatch (`Accounting`)

**BizApps Accounting** connects directly to Orders and Sales via `16` ICF Chart of Accounts mappings and `4` journal entry sequences, plotting monthly subledger posting volume (`707` entries across 2025–2026) and orchestrating `Pending` → `Approved` → `Sent` → `Posted` ERP journal batches.

![Core Accounting & GL Batches](./images/guide/05-accounting-gl-batches.png)

#### 2.3 Explainable Member Engagement Scoring (`Sonar`)

**BizApps Sonar** replaces opaque black-box scores with an auditable, versioned **Member Engagement Score (`v2`, Published)** anchored to all `3,292` ICF People. Ten weighted behavioral signals spanning multiple apps drive the composite score:

| Signal | Weight | Source Domain |
|---|---|---|
| **Event Participation** & **Event Recency** | `18%` + `12%` | `Orders` / `morecheese_members` |
| **Member Spend** (`Sum(TotalGross)`) | `18%` | `Orders` |
| **Learning Activity** & **Certifications** | `12%` + `6%` | `morecheese_members` |
| **Membership Tenure** | `12%` | `morecheese_members` |
| **Committee Service** | `6%` | `Committees` |
| **Advocacy Participation** | `6%` | `morecheese_members` |
| **Competition Entries** | `6%` | `morecheese_members` |
| **Survey Participation** | `6%` | `Forms` |

![Member Engagement Scoring Model](./images/guide/06-sonar-engagement-scoring.png)

---

### Chapter 3 — Governance, Spaces, Committees v6.3 C4 & Democratic Voting (`Collaboration`, `Committees`, `Voting`)

#### 3.1 Collaboration Spaces Hub (`Collaboration` — 87 Nested Spaces & 594 Chat Messages)

**BizApps Collaboration** organizes the ICF into hierarchical **Spaces**: regional chapters (`Benelux & Nordic Chapter`, `California Chapter`, `Wisconsin Chapter`), staff workspaces (`ICF Staff` → `Events & Communications`, `Membership Team`), special projects (`Traceability Pilot`, `Annual Competition 2026`), and committee term spaces (`Awards & Competition Committee` → `2015–16` through `2025–26 Term` → `World Cheese Judging Panel`). Every Space pairs dual-band document collections with live ToonHead-avatar member chat.

![Collaboration Spaces Hub](./images/guide/07-collaboration-spaces-hub.png)

#### 3.2 Committees v6.3 C4 Governance Command Center (`Committee Management`)

Rebuilt cleanly on **Committees v6.3 C4**, the staff Command Center monitors all **`9` active ICF Committees** (6 standing committees + 3 nested subcommittees) and **`124` serving members across `129` active seats** (`309` historical seats across `38` multi-year terms). Live governance health signals compute quorum status, Dec 31 term-renewal countdowns (`33D`), pending minutes awaiting approval (`Needs your attention: 9`), open action items, and upcoming Q1 2027 meetings.

![Committees v6.3 C4 Command Center](./images/guide/08-committees-c4-command-center.png)

#### 3.3 Committee Workspace, IS-A Space Inheritance & Roster (`Committees` + `MJ Docs`)

Drilling into **`FSMA Recall Readiness Subcommittee`** reveals the power of MJ's IS-A architecture (`↑ MJ_BizApps_Collaboration: Spaces > Committees: Committees`): scheduled Hybrid/Virtual sessions, Committee Charter (`Quorum Status: Active`), officer & member roster cards with ToonHead avatars (`Priya Natarajan · Chair`, `Sofia Marchetti · Vice Chair`, `Dana Draper`, `Henrik Hale`, `Jing Fonseca`, `Thibault Beauchamp`), instant hover identity cards, `Motions`, and `75` versioned **MJ Docs** minutes.

![Committee Workspace & Roster](./images/guide/09-committee-workspace-mj-docs-minutes.png)

#### 3.4 Democratic Voting — 224 Federation Elections, Referenda & Motion Ballots (`BizApps Voting`)

**BizApps Voting** delivers server-authoritative, secret-by-construction democratic governance across **`224` ICF elections** (`204` replayed with `5,373` encrypted ballots + `20` Loom-scheduled, `7` of them cancelled as duplicates of replayed votes):
- **Association-Wide Governance**: `ICF Board of Directors Election 2026` (STV, 3 seats), `2026 ICF Protected Appellation & Raw-Milk Heritage Bylaw Referendum`, `ICF Cold-Chain Sustainability Charter Ratification`.
- **Championship & Member Polls**: `2026 World Cheese Championship — Best-in-Show Member Choice Ballot`, `2027 World Cheese Championship — Host City Member Ballot`.
- **Committee Officer Elections & Formal Motions**: `2027–28 Officer Elections` and `101` committee motion votes linked directly back to `Committees: Motions`.

![Democratic Voting — 224 Elections Hub](./images/guide/10-voting-elections-hub.png)

#### 3.5 Certified Standards Ballot & Cryptographic Roll Audit (`BizApps Voting`)

Opening **`ICF-STD-401 Swiss-Type Eye Formation v1.0 — Ballot`** (`Certified`) demonstrates Voting's cryptographic auditability: frozen voter roll timestamp, immutable SHA-256 **`ROLL HASH`** (`260e83bd138469c404981adcc80e93b9ef2d8f892446698f48fdd98efd5a5e2f`), item-by-item `StandardsItem` contests (`§1 Eye size`, `§2 Eyes per cut face` requiring `TwoThirds` supermajority), Turnout analytics, and formal Certification sign-off.

![Certified Standards Ballot & Roll Hash](./images/guide/11-voting-ballot-results-tally.png)

---

### Chapter 4 — Meetings, WBS Execution & Strategic Planning (`Meetings`, `Tasks`, `Planning`)

#### 4.1 Federation Meetings & Agendas (`Meetings` — 306 Meetings & 1,239 Agenda Items)

Every committee and board session runs through **BizApps Meetings** (part of `bizapps-tasks`), tracking **`306` meetings**, **`1,239` structured agenda items**, and **`1,991` attendance records** — seamlessly supporting Virtual, Hybrid, and in-person Madison (`Guild Hall` / `Board Room`) sessions with full timezone awareness.

![Federation Meetings & Agendas](./images/guide/12-tasks-meetings-agendas.png)

#### 4.2 Work Breakdown Structure & Committee Action Items (`Tasks` — 239 Tasks at 78% Completion)

**BizApps Tasks** links strategic priorities (`PRIORITY · Achieve 85% Creamery Participation in FSMA Mock Trace-Back Drills · 78%`) and committee follow-ups (`COMMITTEE ACTION ITEM · Circulate the meeting summary to members`) into one WBS / List / Board / Gantt Timeline cockpit (`239` total tasks, `172` completed = `78%`, `35` in progress, `0` blocked).

![Work Breakdown Structure & Action Items](./images/guide/25-tasks-wbs-execution.png)

#### 4.3 Multi-Year Strategic Planning, Critical Numbers & SWOT (`Planning`)

**BizApps Planning** anchors ICF's **`ICF 2025–2028 Artisanal Cheese Excellence Strategic Plan`** (`Active · 2026 Q4`, owned by *Elena Rodriguez*), connecting its Core Purpose, 2028 Long-Term Goal (**`3,500 Active Creamery & Artisan Members Across 18 Global Chapters`**, sustaining `88%+` annual dues retention), `10` Critical Numbers, `8` Priority Tasks, `12` SWOT Items, `3` recurring Team Huddles, and linked **MJ Docs** Strategic Plan Narrative.

![ICF 2025-2028 Strategic Plan](./images/guide/13-planning-strategy-okrs.png)

---

### Chapter 5 — Commercial Sponsorships, SOW Contracts, Marketplace & Specialist Referrals (`Sales`, `Contracts`, `Marketplace`, `Referrals`)

#### 5.1 Corporate Sponsorship & Pavilion Deal Pipeline (`Sales`)

**BizApps Sales** manages ICF's corporate sponsorship and Congress pavilion revenue engine: **`$232,000` Commit** (`3` deals closing within days), **`$409,000` Open Pipeline** (`$512,000` across all `9` open deals including Q1 2027), **`$282,950` Weighted Pipeline**, Forecast breakdown (`$232K` Commit + `$177K` Best Case), stage conversion (`Sponsor Prospectus Sent` → `Contract & Pavilion Review`), and deal-hygiene alerts.

![Corporate Sponsorship Pipeline](./images/guide/14-sales-sponsorship-pipeline.png)

#### 5.2 Executed SOW Contracts & Payment Schedules (`Contracts`)

When sponsorship deals close, **BizApps Contracts** becomes the legal system of record: **`7` active Statements of Work totaling `$376,000`** with flagship industry partners (*LactoLab Rapid Pathogen*, *Vermont Copper Kettle*, *Valtellina Wax & Breathable*, *CheddarVault Cave Telemetry*, *GlacierChain Cold-Freight*, *Normandie Starter Cultures*, and *Alpine Vat & Curd Systems*), wired directly to `26` payment schedules and `Orders` billing.

![Executed SOW Contracts](./images/guide/15-contracts-sow-schedules.png)

#### 5.3 Artisan Dairy Equipment & Cultures Marketplace (`Marketplace`)

**BizApps Marketplace** gives ICF creameries a trusted member-to-member exchange: **`24` listings (`19` active verified)** spanning `Copper & Stainless Cheese Vats`, `Pneumatic Presses & Hoops`, `Batch & HTST Pasteurizers`, and `Mesophilic & Thermophilic Cultures` — complete with `Verified` seller trust badges (`10` Trusted Sellers), regional tags (`California`, `Oregon`, `Wisconsin`, `Vermont`), buyer inquiries (`12` threads / `24` messages), and a historical Price Guide.

![Artisan Dairy Marketplace](./images/guide/16-marketplace-artisan-dairy.png)

#### 5.4 Verified Specialist Referral Network (`Referrals`)

**BizApps Referrals** connects creameries needing specialized compliance, microbiology, or affinage help with **`18` verified ICF professionals** across `6` practice areas (`FSMA & Raw-Milk Regulatory Compliance`, `Dairy Sensory & Pathogen Lab Testing`, `Cold-Chain & Reefer Freight Logistics`, `Master Affineur & Cave Consulting`, `Creamery-to-Distributor Placement`), `8` jurisdictions (`Italy DOP`, `Switzerland Alpine Cantons`, `France AOC/AOP`, `Vermont Dairy Belt`), verified credentials (`FSMA-PCQI`, `ISO-17025`, `ICF-CCP`, `MASTER-AFF`), SLA response metrics (`9.3h–17.7h`), and `4.7–4.9★` ratings.

![Verified Specialist Referral Network](./images/guide/17-referrals-specialist-network.png)

---

### Chapter 6 — Member Community, Surveys, Escalations & Encrypted Governance Threads (`Community`, `Forms`, `Issues`, `Secure Messaging`)

#### 6.1 Cheesemakers Online Community, Q&A Canon & Quadratic Ideation (`Community`)

**BizApps Community** powers **`ICF Member Commons`** (`389` active threads · `1,356` total posts · `29` forums · `400` active members · `3,440` reactions) spanning 9 chapters and working groups (`Wisconsin Chapter 71`, `ICF Member Commons 73`, `California Chapter 56`, `Pacific Northwest 45`, `Food Safety Committee 42`, `Education Committee 33`, `France Chapter 27`), technical topic tags (`#Cave Humidity & Airflow`, `#HACCP & Preventive Controls`, `#Starter Cultures & Phage`, `#Bloomy Rind & Slip-Skin`), **AI Summary**, **Instant Answers** over `80` verified Q&A canon solutions, personalized Weekly Digests, and **Open Quadratic Voting (`100/100 pts` wallet)** for the *Farmstead Cold-Chain & D2C Grant Pool*.

![Cheesemakers Online Community & Ideation](./images/guide/18-community-knowledge-stream.png)

#### 6.2 Member Surveys & Applications Analytics (`Forms`)

**BizApps Forms** runs ICF's published intake forms and post-event surveys — **`Post-Conference Attendee Survey`** (`599` completed responses · `93%` completion rate · `48` partial starts) and **`Membership Application`** (`209` responses) — with `2,760` structured answers stored as first-class MemberJunction records and 1-click CSV/Excel export.

![Intake Forms & Survey Analytics](./images/guide/19-forms-surveys-analytics.png)

#### 6.3 Member Escalations & Kanban Case Triage (`Issues`)

**BizApps Issues** tracks **`103` member support escalations** (`18` active, `82` resolved, `24` closed, `209` comments) across a live Kanban workflow (`New`, `Triaged`, `In Progress`, `Waiting on Reporter`, `Resolved`) — handling real cross-app member tickets linked to actual order numbers (`ORD-D-ICF-102143-P1`, `ORD-D-ICF-100421-P1`), workshops (`Workshop: Stone Food Safety`), and creamery directory updates (*Ostergaard Farmstead Creamery*, *Nettlewick Cheese Co.*, *Juniperfen Fine Cheese*).

![Member Escalations & Case Triage](./images/guide/20-issues-member-escalations.png)

#### 6.4 End-to-End Encrypted Governance & Member Threads (`Secure Messaging`)

**BizApps Secure Messaging** protects sensitive financial inquiries, billing disputes, and blind-judging governance communications inside **`50` end-to-end encrypted threads (`238` messages)** — showing Marguerite Ashdown (`MA · m.ashdown@morecheese.example`) reviewing an encrypted AP statement request from *Bob Kowalski* with green end-to-end encryption verification and full contact workspace filtering.

![Confidential Encrypted Governance Threads](./images/guide/21-secure-messaging-confidential.png)

---

### Chapter 7 — AI-Native Federation: Live `Sage` Chief of Staff & Curated SQL Analytics (`MJ AI`, `Data Explorer`)

#### 7.1 Live `Sage` Chief of Staff Cross-App Executive Briefing (`MJ AI`)

Because every one of the 18 BizApps shares MemberJunction's unified metadata, security model, and SQL layer, **`Sage`** answers complex multi-app executive questions **live in 35 seconds** — querying `Committees`, `Sales`, `Contracts`, and `Voting` simultaneously, reporting exact live figures (`9` active committees & subcommittees, **`$512K`** sponsorship pipeline across `9` deals, **`7`** active SOWs totaling **`$376K`** through `2027-12-31`, and **`5`** December 2026 federation-wide elections), AND publishing a formatted **`774`-word `MJ Doc` artifact (`ICF Executive Briefing — November 2026`)** side-by-side with an interactive document outline!

![Live Sage AI Chief of Staff Cross-App Briefing](./images/guide/22-ai-chief-of-staff-briefing.png)

#### 7.2 Curated Federation SQL Analytics (`Data Explorer` — 127 Approved Queries)

More Cheese ships **`34` curated ICF analytical queries** (`config/queries/`, alongside `93` BizApps & MJ operational queries = **`127` approved queries**) covering member LTV by cohort, revenue by product category, committee roster distribution, course completion trends, and aging receivables. Executing **`Total Revenue by Product Category`** completes in **`333ms`** with exact reconciled totals (`Memberships: $1,559,030.00` across `6,937` transactions; `Events: $1,476,410.00` across `7,157` transactions; `Publications & Goods: $78,537.00`; `Certifications & Training: $47,101.00`; `General: $29,224.00`).

![Federation SQL Analytics & Saved Queries](./images/guide/23-saved-sql-queries-analytics.png)

---

### Chapter 8 — Native Knowledge Artifacts: Research Reports (`MJ Docs`), Board Decks (`MJ Slides`), Live Financial Workbooks (`MJ Sheets`) & Interactive Diagrams (`MJ Diagrams`)

More Cheese ships **`19` publication-grade native artifacts** under `metadata/artifacts/` — filed directly into the unified **Library** collections (`ICF Research Reports`, `ICF Executive Presentations`, `ICF Analytics & Data Models` in `metadata/collections/.icf-library-collections.json`), with the Docs, Slides, and Sheets also linked into Collaboration Space Libraries via `scripts/link-showcase-artifacts.mjs`.

#### 8.1 Unified Federation Library (`Library` — Docs, Slides, Sheets & Connected Dropbox)

The **Library** app gives ICF executives one collaborative workspace housing all `16+` seeded artifacts (plus live AI-generated briefings from `Sage`!), quick creation tiles (`Blank Document`, `Spreadsheet`, `Presentation`, `Data Query`, `Upload / Convert`, `Synthesize with AI`), type filters, and connected cloud drives (`More Cheese Dropbox`).

![Unified Library Hub](./images/guide/26-library-docs-slides-sheets-hub.png)

#### 8.2 Publication-Grade Research Reports (`MJ Docs` — 6 Studies, 10,763 Words)

Six full-length ICF research publications (`1,512–2,470` words each) ship in `metadata/artifacts/docs/` with structured headings, data tables, Mermaid methodology diagrams, and cross-artifact citations:
1. **`ICF-RES-2026-01`** — *2026 Global Raw-Milk Ripening & Pathogen Equivalence Study (38-Creamery Cohort)* (`2,470` words — shown below)
2. **`ICF-RES-2026-02`** — *State of the Global Artisan & Specialty Cheese Economy (2019–2026 Longitudinal Report)*
3. **`ICF-RES-2026-03`** — *Transatlantic Cold-Chain & Tariff Impact Analysis: EU AOP Exports vs. North American Specialty Retail*
4. **`ICF-RES-2026-04`** — *Whey Valorization, Biogas & Chiller Heat-Recovery Economics for Mid-Scale Farmstead Creameries*
5. **`ICF-RES-2026-05`** — *ICF Sensory Defect Lexicon & Gas-Chromatography Proteolysis Benchmark*
6. **`ICF-RES-2026-06`** — *Next-Generation Creamery Succession, Cooperative Buyouts & Apprentice Retention Study*

In **MJ Docs Studio**, `ICF-RES-2026-01` renders with the custom **ICF Brand Kit masthead**, an interactive **Document Outline** surfacing `2` live governed MJ Blocks (`ICF Advocacy & Policy`, `Committee Term Roster`), real-time Yjs presence (`CD`), **`● Suggesting View`**, and **`Review 2`** inline margin comments:

![Publication-Grade Research Report in MJ Docs](./images/guide/27-mj-docs-research-report.png)

#### 8.3 Executive Board Decks & Conference Keynotes (`MJ Slides` — 5 Structured 16:9 Decks)

Five `SlideDeckEngine`-validated presentations (`12–14` slides each, **`64 / 64` slides at `✓ Optimal · 0 Overflow`**) ship in `metadata/artifacts/slides/` bound to the **ICF Artisan Heritage Brand Kit v2** with paired surface-matched logos (`ForLightSurface` + `ForDarkSurface`), 4 distinct brand aesthetics (*Plenary Dark*, *Executive Board Light*, *Warm Ivory World Cheese Cup*, and *Scientific Navy/Teal*), full MJ Slides v2 editorial layouts (`Title` Hero Covers, 4-card `KpiStrip`, dramatic `SectionHeader` dividers, `BigNumber`, connected 4-node `Timeline`, `Comparison`, `TwoColumn`, executive Markdown tables, `FullBleedImage`, `Quote`, and live embedded `EntityView`/`SavedQuery` blocks), and rich presenter notes — including the **Q4 2026 Executive Board Financial, Endowment & Strategic Plan Review** (shown below), **ICF 2026 Annual Conference Keynote**, **World Cheese Cup 2026 Judge Calibration Masterclass**, **ICF-STD-101 v2.0 Scientific Briefing**, and **FY2027 Commercial & Marketplace Growth Strategy**.

![Executive Board Deck in MJ Slides](./images/guide/28-mj-slides-conference-keynote.png)

#### 8.4 Multi-Tab Financial & Scientific Models (`MJ Sheets` — 5 Workbooks, 390 Live Formulas, 14 Live Range Charts)

Five `SpreadsheetEngine`-validated 4-tab workbooks ship in `metadata/artifacts/sheets/` with **`390` live formulas (`0` errors)** and **`14` live Range Charts** — highlighted below by **`FY2026–2027 ICF Consolidated Operating Budget, Chapter Dues & Endowment Reserve Model`** (`Executive Summary`, `Chapter Dues`, `Program Expenses`, `Endowment Reserve`), showing cross-sheet dues rollups (`$2,880,000.00` → `$3,157,000.00`, `+9.6%`), total operating revenue (`$6,840,000.00` → `$8,067,000.00`, `+17.9%`), and a live `ICF Revenue Engines` comparison bar chart.

In **MJ Sheets Studio**, the 4-tab operating budget surfaces **39 live formulas**, an inline AI cell suggestion on **`C6`** (`$1,040,000.00 → $1,120,000.00`, `+$80k`), the collapsible right-docked **`Charts & Model Insights`** inspector, and a floating **`ICF Revenue Engines: FY26 Forecast vs FY27 Budget ($)`** comparison bar chart (`$2.88M` vs `$3.16M`):

![Multi-Tab Operating Budget & Live Range Chart in MJ Sheets](./images/guide/29-mj-sheets-consolidated-budget.png)

#### 8.5 Interactive Federation Diagrams (`MJ Diagrams` — 3 SchemaVersion 2 Artifacts)

Three interactive `DiagramDocument` (`SchemaVersion: 2`) artifacts ship in [`metadata/artifacts/.diagrams.json`](../metadata/artifacts/.diagrams.json) with externalized JSON models under `metadata/artifacts/diagrams/`, semantic MJ design tokens (`var(--mj-...)`), pinned **ICF Artisan Heritage Brand Kit** theming, crisp orthogonal edge labels, and direct links inside `metadata/collections/.icf-library-collections.json`:

> [!IMPORTANT]
> **Host Prerequisite (`MJ: Artifact Types.Name = 'Diagram'`):** Pushing `metadata/artifacts/.diagrams.json` requires a **MemberJunction Diagrams** host release (`MemberJunction/MJ` PR `feat/mj-diagrams-pillar-and-workflows`) whose `MJ/metadata/artifact-types/.artifact-types.json` defines the `Diagram` artifact type. Hosts on older MJ `6.3.0-edge.4` builds without the `Diagram` type will fail `mj sync push --dir ./metadata` with `Lookup failed: No record found`; hold release/install of these diagrams until the companion MJ Diagrams release ships.

1. **`ICF World Cheese Cup 2026 — End-to-End Operations & Judging Flow`** (*Executive Presentations* · vertical `workflow` preset) — 4 shaded phase boxes, Cold-Chain & Judge Spread decision diamonds, 100-point rubric (`Flavor 45 · Body 25 · Rind 15 · Typicity 10 · Harmony 5`) and medal cutoffs (`Super Gold >= 94 · Gold >= 90`), sticky governance notes, and live KPI/artifact callout cards (`MoreCheese: Competition Entries` view — `423` entries across 6 styles, `94` in 2026; WCC Flight Scoring workbook; `ICF-RES-2026-05` sensory lexicon).
2. **`ICF Enterprise Architecture & Creamery Data Model`** (*Analytics & Data Models* · grouped `dataflow` / semantic `er` model) — 6 shaded SQL domain zones (`__mj_BizAppsCommon`, `morecheese_members`, `morecheese_events`, `morecheese_learning`, `Orders & Accounting`, `Committees, Voting & Sonar`), 13 schema-verified entity cards with cardinality markers, orthogonal routing, and a live `Member Engagement Score Summary` query callout card.
3. **`ICF Member & Apprentice Creamery Certification Journey`** (*Research Reports* · multi-swimlane `lifecycle` / semantic `state` model) — 4 horizontal swimlanes across Apprentice Creamery, ICF Dairy Academy, Food Safety & Standards Committee, and Annual Renewal Governance with CEU/quorum decision gates (`123` records / `53` awarded), governance callouts, and `Course Enrollment Summary` KPI card.

---

### Chapter 9 — Unified Inbox, Workflow Studio, Core Analytical Charts, Split Drawers, FP&A Reserves Policy & Slides Presenter View

The newest MemberJunction platform capabilities shine directly on the International Cheese Federation dataset — captured live as Executive Director **Claire Dubois** (`demo.user@morecheese.org`):

#### 9.1 Unified Inbox & Deterministic Front Door (`Inbox`, `Common`, `Sales`)

Claire's **Unified Inbox** brings **Email, Calendar, Slack, Microsoft Teams**, an Org Shared mailbox (`members@morecheese.org`), and native **MJ Collaboration Spaces** into one zero-flash workspace backed by **`MJ: User Views`** (`Inbox`, `Needs Reply`, `Starred`, `Snoozed`, `Archive`, `Sent`). Opening **Lukas Brenner**'s Platinum Equipment Pavilion thread (**`ICF-SPN-2026-001`** — *Alpine Vat & Curd Systems*) immediately computes deterministic `$0` Front Door context: explicit cross-system discrepancy badges, docked **`MJRecordPreviewCardController`** cards (`People`, `Deals`), pluggable **`BaseInboxMessageAction`** actions (`Log Communication`, `Link to Deal`), and a WYSIWYG rich reply composer with a 10-second undo outbox.

![Unified Inbox Front Door — Claire Dubois & Lukas Brenner ICF-SPN-2026-001](./images/guide/30-unified-inbox-front-door-claire.png)

<a id="icf-semantic-mentions"></a>

##### Span-Level Semantic Mention Hyperlinks & Dropbox/Canon Intelligence

Sign in as **Claire Dubois** (`demo.user@morecheese.org`) in an isolated ICF demo. Use an MJ host with semantic mentions enabled and explicit demo AI consent. The [fixture plan](../data/inbox/semantic-mentions.plan.json) lists the expected spans. Ordinary fixture loading makes no semantic predictions.

1. **A · Read Henri’s request.** Open *Saint-Clair — World Cheese Cup pavilion and cold-chain review*. Solid blue identifies the draft **ORDER-44821**, Fromagerie Saint-Clair and World Cheese Cup 2026. Follow the dotted violet phrases to the Dropbox deck *Cold-chain contingency review and member complaint response*, the *Transatlantic Cold-Chain & Tariff Impact Analysis* MJ Doc and the governed **Sponsor receiving policy**. The dotted amber billing phrase suggests a similar case.
2. **B · Verify the release condition.** In *Noor Rahimi — Sponsor briefing*, hover over “hold the announcement until the sponsor confirms delivery.” Read the December 23 agreement, choose **Confirm**, then reload. The underline should remain solid amber. Henri Dubois opens his People record.
3. **C · Reject a misleading match.** In *Checking the billing contact*, open **ORD-X-ICF-000107:2026:3**, Henri’s confirmed sale. The suggested case **MC-0117** concerns another member’s former billing contact. Choose **Dismiss** on “earlier invoice routing problem.” Reprocess the later reply and verify permanent suppression even after reload. The sale should still open.
4. **D · Compare the offers.** In Noor’s Teams chat, open **ICF-SPN-2026-001** for the World Cheese Congress Platinum Equipment Pavilion. Compare it with Saint-Clair’s draft keynote order **ORDER-44821** for the World Cheese Cup.

| Henri’s email · light | Henri’s email · dark |
|---|---|
| ![Draft order, supporting documents and similar issue](./images/guide/38-inbox-semantic-mentions-email-light.png) | ![The same seven mentions in dark mode](./images/guide/39-inbox-semantic-mentions-email-dark.png) |
| **Confirmed commitment · dark** | **Teams source · dark** |
| ![Solid amber underline after Claire confirms the commitment](./images/guide/40-inbox-semantic-mentions-confirmed-dark.png) | ![Noor’s earlier agreement in the commitment preview](./images/guide/41-inbox-semantic-mentions-teams-dark.png) |

#### 9.2 Flagship ICF MJ Flow Workflows (`MC-1`–`MC-6`) & Orthogonal Canvas (`Workflows`)

More Cheese ships **six first-class, Studio-inspectable MJ Flow workflows** under `metadata/agents/` organized in the **`International Cheese Federation`** category tree (see the dedicated [ICF Flagship Workflows Guide](WORKFLOWS_SHOWCASE_GUIDE.md) for full step-by-step blueprints, schedules, and Safe Preview fixtures):

- **MC-1 (`ICF Sponsorship and Revenue`):** *ICF: Platinum Sponsor Renewal & Pavilion Lifecycle* (`Sales → AI Prompt → Decision → CEO Human Approval → Orders → Collaboration`)
- **MC-2 (`ICF Treasury and Governance`):** *ICF: Monthly 2x OpEx Reserve Sweep & Board Pack* (`Accounting → FP&A Monte Carlo & Cash Variance → AI Commentary → Decision → CFO/CEO Approval or Reverse Stress Test → Board Pack`, monthly `0 0 6 1 * *` UTC)
- **MC-3 (`ICF Membership and Operations`):** *ICF: Artisan Member Accreditation & Onboarding* (`Forms → Common → AI Chapter/Committee Match → Member Profile → 72h Wait → Applicant-Scoped Paid Dues Check → Welcome Kit`)
- **MC-4 (`ICF Sponsorship and Revenue`):** *ICF: Sponsor SOW Legal Redline & e-Signature* (`Contracts → AI Redline Review → Decision → Legal Counsel Gate → MJ eSignature → Durable External Wait → Signed PDF → Sales Relink`)
- **MC-5 (`ICF Membership and Operations`):** *ICF: Executive Inbox Triage & VIP Escalation* (`Unified Inbox → 3-Lane Decision → CEO VIP Reply Draft & Inbox Save → Human Sign-Off / Member Services / Newsletter Archive`)
- **MC-6 (`ICF Membership and Operations`):** *ICF: At-Risk Member Renewal Rescue Loop* (`MoreCheese ML Renewal Risk → Common Party Signals → Bounded ForEach Execute AI Prompt Loop → ICF: Member Retention Specialist Sub-Agent → VP Membership Human Approval → 7d Wait → Orders Safe Renewal Preview`, weekly Mondays `0 0 13 * * 1` UTC)

**Workflows Catalog** groups all six workflows cleanly under **`International Cheese Federation`** with miniature topology blueprints and schedule indicators, while **Workflow Studio** renders each graph top-to-bottom (`TB`) with **18 shaded phase zone boxes** (`TypeConfiguration.diagram` using semantic MJ `AccentToken` tints), decision diamonds on branching steps, **12 non-overlapping sticky/callout governance notes**, MemberJunction's obstacle-avoiding orthogonal router (`@memberjunction/diagram-core`), crisp 2–4 word edge labels, Basic/Pro mode toggle, and docked **`Agent Manager`** co-editing:

![ICF Workflows Catalog — International Cheese Federation (MC-1 to MC-6)](./images/guide/37-workflows-icf-catalog.png)

![ICF Platinum Sponsor Renewal & Pavilion Lifecycle in Workflow Studio](./images/guide/31-workflow-studio-orthogonal-canvas.png)

![ICF Monthly 2x OpEx Reserve Sweep & Board Pack in Workflow Studio](./images/guide/38-workflow-mc2-reserves-board-pack.png)

#### 9.3 Safe Preview (`Test Run`) & Zero-Side-Effect ICF Simulation (`Workflows`)

Every flagship ICF workflow ships pinned synthetic fixtures in `data/workflows/icf-preview-fixtures.json` (also packaged in `@mj-biz-apps/more-cheese-server`). Clicking **Preview (`Test Run`)** simulates the full multi-step graph in memory (**`Simulated · 0 external sends · $0.00`**) against real canonical ICF records (*Alpine Vat & Curd Systems*, *Fromagerie Saint-Clair*, *GlacierChain*, *Speltmoor Farmstead*, *Mistlebrook Dairy*) with zero real emails, GL postings, or database mutations:

![ICF Workflow Safe Preview Test Run Panel](./images/guide/32-workflow-safe-preview-and-chat-artifact.png)

#### 9.4 Core L0/L1 Analytical Charts & Saved Views (`Data Explorer`, `Orders`)

MemberJunction's core L0/L1 charting and pivot engines power **Data Explorer**, **Dashboards**, **MJ Docs**, **MJ Sheets**, and **MJ Slides** uniformly. Here, the saved view **`Orders — Monthly Revenue & Average Ticket`** renders a live dual-axis **Combo Chart** over ICF's confirmed sales orders across all 12 months of 2026 — pairing monthly `Total Gross` bars with a white-haloed `Avg Order Value` trend line and direct peak callouts (**`$98.01K`** / **`12,251.09`**).

![Data Explorer ICF Monthly Order Revenue Combo Chart](./images/guide/33-data-explorer-combo-chart-and-pivot.png)

#### 9.5 Responsive Split Drawer & Governed Document Snapshots (`Library`, `MJ Docs`, `MJ Sheets`)

Clicking **`Split`** on any Library card opens the full collaborative editor in a responsive side-by-side **Split Drawer** without losing your browsing position — shown here displaying **`ICF-RES-2026-06`** (*Next-Generation Creamery Succession, Cooperative Buyouts & Apprentice Retention Study*) with its Brand Kit masthead, `Read / Write / Suggest` modes, and live-to-frozen **HMAC-SHA256** snapshot governance.

![Responsive Split Drawer for MJ Docs & Sheets beside Library](./images/guide/34-docs-sheets-split-drawer-and-frozen.png)

#### 9.6 Nonprofit FP&A `2× OpEx` Reserves Policy & Multi-Company Forecast (`FP&A`, `Treasury`)

**BizApps FP&A** consolidates 13-week rolling cash forecasts across all three ICF legal entities (**`ICF-HQ`** Madison, **`ICF-EU`** Basel, and **`ICF-LAB`** Burlington) — showing **`$1,217,500.00`** opening cash, **`+$157,667.74`** week-over-week bridge variance, 6 live cash-flow streams, 1-click **`Board Pack`** generation, and ICF's nonprofit **`2× OpEx` monthly Reserves Distribution Policy** enforcing a **`$703,000.00`** combined operating reserve floor (`$430K` HQ + `€180K` EU + `$93K` Lab).

![ICF Nonprofit 2x OpEx Reserves Policy & Multi-Company FP&A Cash Forecast](./images/guide/35-fpna-reserves-policy-and-board-pack.png)

#### 9.7 Live Slides Presenter View & Brand Kit Presentation Mode (`MJ Slides`, `Brand Kits`)

Launching **Presenter View** on the **`ICF 2026 Annual Conference Keynote`** activates **`❄ Presentation Snapshot`** mode (pausing live embedded queries so figures stay rock-steady on stage), renders the fixed-coordinate 16:9 *Plenary Dark* hero slide with paired reversed ICF Brand Kit logos, and pairs it with an **Elapsed Timer**, a live **Next-Slide** miniature (`A $71.8B Global Craft Renaissance` 4-card `KpiStrip`), and scrollable **Speaker Notes**.

![MJ Slides Live Presenter View with Presentation Snapshot, Next-Slide Miniature, and Speaker Notes](./images/guide/36-slides-presenter-view-and-brand-kits.png)
---

## 5. AI Chief of Staff & Analytics Prompt Cookbook (12 Ready-to-Run Prompts)

Open **`Chat`** (`Sage`) on your More Cheese instance and try these 12 cross-app prompts. Because the underlying Loom data is causally linked across all 18 BizApps, every answer cites real ICF people, dollar amounts, committees, elections, and risk drivers:

| # | Executive Scenario | Ready-to-Run Prompt | Domains & Signals Activated |
|---|---|---|---|
| **1** | **CEO Morning Executive Briefing** | *"Give me an executive briefing for the International Cheese Federation: summarize our 9 active committees and subcommittees, our open sponsorship sales pipeline and active SOW contracts, and our key federation elections."* | `Committees`, `Sales`, `Contracts`, `Voting` → live multi-app synthesis + generated `MJ Doc` briefing |
| **2** | **Committee Term & Renewal Risk** | *"Which ICF committees have terms expiring in the next 90 days, who are their current Chairs and Vice Chairs, and which committees have pending meeting minutes awaiting approval?"* | `Committees`, `Collaboration`, `MJ Docs`, `Common` → flags Dec 31 renewal cliff across all 9 committees |
| **3** | **Standards Ballot & Quorum Audit** | *"Summarize the certified results and cryptographic roll hash of ICF-STD-401 Swiss-Type Eye Formation v1.0, and list all federation-wide elections scheduled for December 2026."* | `Voting`, `Committees` → SHA-256 roll hashes, STV seats, supermajority thresholds |
| **4** | **Quote-to-Cash Sponsorship Review** | *"Break down our open ICF sponsorship pipeline by stage and forecast category, compare it against our 7 active SOW contracts, and flag deals closing in the next 14 days."* | `Sales`, `Contracts`, `Orders` → `$232K` Commit, `$177K` Best Case, `$376K` active SOWs |
| **5** | **Revenue & Product Mix Analysis** | *"Run Total Revenue by Product Category and explain how Memberships, Events, Certifications, and Publications contribute to ICF's $3.19M order volume."* | `Orders`, `Data Explorer` (`config/queries/`) → live SQL execution + margin commentary |
| **6** | **Receivables & Collections Triage** | *"Identify our top 10 members by open receivables balance, check whether any of them have open Support Issues about billing or invoices, and recommend an outreach sequence."* | `Orders`, `Issues`, `Secure Messaging`, `Common` → links overdue orders (`ORD-D-ICF-*`) to open AP tickets |
| **7** | **Churn & Engagement Rescue** | *"Which certified cheesemakers earned a credential in the last 2 years but haven't attended an ICF event in the last 12 months? Cross-reference with our Sonar Member Engagement Score factors."* | `morecheese_members`, `Sonar`, `Orders`, `Data Explorer` → re-engagement target cohort |
| **8** | **Strategic Plan Alignment Check** | *"Review the ICF 2025–2028 Artisanal Cheese Excellence Strategic Plan: summarize our 2028 member goal, list active Priority Tasks and Critical Numbers, and highlight any overdue WBS tasks."* | `Planning`, `Tasks` → links `3,500`-member goal to `239` WBS tasks (`FSMA Mock Trace-Back Drills`) |
| **9** | **Specialist Referral Matching** | *"A farmstead creamery in Vermont needs an ISO-17025 certified dairy pathogen lab specialist with fast SLA response times. Who in our verified ICF Referrals directory is the best match?"* | `Referrals`, `Common` → matches *Aleksy Beaulieu* (Garnetmoor Dairy Systems · Vermont Dairy Belt · `4.8★`) |
| **10** | **Artisan Marketplace Pricing Pulse** | *"Summarize verified copper vat and pneumatic cheese press listings currently on the ICF Artisan Dairy Marketplace, including price ranges and regional availability."* | `Marketplace`, `Common` → `$2,950` Gouda molds to `$24,900` 150-gal Swiss Alpine kettle |
| **11** | **Community Sentiment & Ideation** | *"What are the most active technical topics in ICF Member Commons, which chapters lead thread volume, and what proposals are leading in the Farmstead Cold-Chain & D2C Grant Pool?"* | `Community`, `Collaboration` → `389` threads, Wisconsin/California chapters, quadratic idea rankings |
| **12** | **Cross-Artifact Executive Synthesis** | *"Compare the FY2027 revenue growth assumptions in our Consolidated Operating Budget workbook against the market growth findings in ICF-RES-2026-02 and our Q4 Executive Board deck."* | `Library` (`MJ Sheets`, `MJ Docs`, `MJ Slides`) → cross-references `$8.07M` FY27 budget with `$71.8B` market study |

---

## 6. Complete Reference Inventory: Schema, Artifacts, Queries & Repository Anatomy

### 6.1 Downstream Domain Schema (`morecheese_members` — 10 Additive Entities)

Rather than forking upstream CRM, Order, Event, or Governance tables, More Cheese adds exactly **10 domain-specific tables** under the `morecheese_members` schema that join cleanly onto `@mj-biz-apps/common` (`People`, `Organizations`) and `@mj-biz-apps/orders` (`Orders`, `Order Lines`):

| Entity (`morecheese_members`) | Purpose in the ICF World | Key Upstream Joins |
|---|---|---|
| `Member Profiles` | Artisan cheesemaker credentials, member number (`ICF-XXXXXX`), primary cheese category (`Alpine`, `Bloomy Rind`, `Farmstead Blue`, `Washed Rind`), milk focus, guild standing | `Common: People`, `Common: Organizations` |
| `Courses` | ICF Dairy Academy curriculum catalog (`63` courses across Food Safety, Sensory Analysis, Affinage, Business Operations) | `Orders: Products` |
| `Course Enrollments` | `4,276` individual learner enrollments, completion dates, pass/fail outcomes, CEU credits | `Member Profiles`, `Courses`, `Orders` |
| `Certifications` | `7` formal ICF guild designations (e.g., *Certified Cheese Professional*, *Master Affineur*, *FSMA Lead Preventive Controls*) | `Courses` |
| `Member Certifications` | `123` active & historical credentials awarded with expiration/renewal windows | `Member Profiles`, `Certifications` |
| `Competitions` | Annual World Cheese Cup and regional dairy judging events | `Common: Events` |
| `Competition Entries` | `423` blind-judged cheese entries, sensory panel scores, defect notes, Gold/Silver/Bronze medals | `Competitions`, `Member Profiles`, `Common: Organizations` |
| `Advocacy Issues` | Policy & legislative focus areas (raw-milk aging rules, DOP/PDO tariff treaties, farmstead FSMA exemptions) | `Committees` |
| `Advocacy Actions` | `1,007` grassroots member petitions, regulator comments, and legislative testimonies | `Advocacy Issues`, `Member Profiles` |
| `Engagement Scores` | Historical composite engagement snapshots feeding alongside live `Sonar` scoring models | `Member Profiles`, `Sonar: Entity Scores` |

### 6.2 Flagship Native Artifacts (`metadata/artifacts/` — 19 Publication-Grade Deliverables)

Every artifact below ships directly in `metadata/artifacts/`, is synced into `MJ: Artifacts` + `MJ: Artifact Versions` via `mj sync push`, and is filed into the ICF Library Collections (`metadata/collections/.icf-library-collections.json`), with the Docs, Slides, and Sheets also linked into Collaboration Space Libraries via `scripts/link-showcase-artifacts.mjs`:

| Format | Artifact File (`metadata/artifacts/`) | Executive Scope & Verified Metrics |
|---|---|---|
| **MJ Doc** | `docs/raw-milk-ripening-pathogen-equivalence-2026.md` | `ICF-RES-2026-01` — 38-creamery cohort pathogen validation study (`2,470` words, tables + Mermaid methodology) |
| **MJ Doc** | `docs/global-artisan-cheese-economy-2019-2026.md` | `ICF-RES-2026-02` — 7-year longitudinal `$71.8B` global specialty & artisan cheese market report |
| **MJ Doc** | `docs/transatlantic-cold-chain-tariff-analysis-2026.md` | `ICF-RES-2026-03` — EU AOP export tariffs, cold-chain spoilage & North American retail margin impact |
| **MJ Doc** | `docs/whey-valorization-biogas-heat-recovery-2026.md` | `ICF-RES-2026-04` — Anaerobic whey digester CAPEX/payback & chiller heat recovery for mid-scale creameries |
| **MJ Doc** | `docs/sensory-defect-lexicon-gc-proteolysis-2026.md` | `ICF-RES-2026-05` — Standardized sensory defect scoring lexicon paired with GC-MS proteolysis benchmarks |
| **MJ Doc** | `docs/nextgen-creamery-succession-apprentice-study-2026.md` | `ICF-RES-2026-06` — Creamery ownership succession, cooperative buyouts & affineur apprentice retention |
| **MJ Slides** | `slides/q4-2026-executive-board-review.json` | 14-slide 16:9 Governance deck — Hero Cover, 4-card KPI Strip, live Combo & Pie embeds, Section Divider, pending AI suggestion, risk register & voting motions |
| **MJ Slides** | `slides/icf-2026-annual-conference-keynote.json` | 13-slide 16:9 Plenary Dark keynote — Midnight Cellar Hero Cover, 4-card KPI Strip, Section Divider, BigNumber, 4-node Timeline & live Map/Query embeds |
| **MJ Slides** | `slides/world-cheese-cup-2026-judge-calibration.json` | 13-slide Warm Ivory masterclass — 100-point rubric, 5-vial GC-MS table, terroir vs. defect comparison, live Medals Pivot & Bar Chart embeds |
| **MJ Slides** | `slides/icf-std-101-v2-scientific-briefing.json` | 12-slide Scientific Navy/Teal briefing — Raw-milk hurdle kinetics (`R² = 0.884` vs. `R² = 0.312`), 3-pathway matrix, live Advocacy Timeline & 4-node ratification roadmap |
| **MJ Slides** | `slides/fy2027-commercial-marketplace-strategy.json` | 12-slide commercial deck — `$16.5M` Marketplace GMV, `$1.18M` sponsorship pipeline, live Deals Kanban & Revenue Query embeds & 90-day 4-node launch plan |
| **MJ Sheets** | `sheets/fy2026-2027-icf-consolidated-budget.json` | 4-tab live operating budget (`$6.84M` → `$8.07M`), cross-sheet dues rollups, endowment model & charts |
| **MJ Sheets** | `sheets/farmstead-creamery-unit-economics.json` | 4-tab creamery P&L simulator — milk yield, affinage shrink, cold-chain freight & wholesale margin |
| **MJ Sheets** | `sheets/icf-membership-retention-sponsorship-tracker.json` | 4-tab cohort retention, chapter renewal forecasting & corporate sponsorship revenue tracker |
| **MJ Sheets** | `sheets/raw-milk-aging-validation-dataset-2026.json` | 4-tab microbiology & pH/Aw log-reduction dataset backing `ICF-RES-2026-01` |
| **MJ Sheets** | `sheets/world-cheese-cup-2026-scoring.json` | 4-tab sensory judging tabulator — weighted category scores, tie-breakers & medal distribution |
| **MJ Diagrams** | `diagrams/icf-world-cheese-cup-2026-operations-judging-flow.json` | Vertical `TB` World Cheese Cup 2026 judging & operations flow — 4 shaded phase boxes, 2 decision diamonds, sticky notes & KPI callout cards |
| **MJ Diagrams** | `diagrams/icf-enterprise-architecture-creamery-data-model.json` | Grouped ICF enterprise architecture & semantic ER model — 6 shaded SQL domain zones (`__mj_BizAppsCommon`, `morecheese_members`, `morecheese_events`, `morecheese_learning`, `Orders/Accounting`, `Committees/Voting/Sonar`), 13 schema-verified entity cards, orthogonal cardinality routing & Sonar query card |
| **MJ Diagrams** | `diagrams/icf-member-apprentice-creamery-certification-journey.json` | 4-swimlane apprentice & member creamery certification lifecycle — milestones, CEU/quorum gates, governance callouts & Academy KPI card |

### 6.3 Curated Analytical SQL Queries (`config/queries/`)

More Cheese bundles curated analytical queries directly in `config/queries/` (with reusable SQL files under `config/queries/SQL/`) so both executives in **Data Explorer** and **`Sage`** in **Chat** execute audited SQL rather than improvising ad-hoc joins:

- **`active-members-with-coordinates-and-organization.sql`** — Geocoded directory of active ICF members joined to creamery organizations for chapter heatmaps.
- **`certified-members-without-recent-event-attendance.sql`** — Identifies credentialed cheesemakers at silent renewal risk for targeted re-engagement.
- **`member-event-attendance.sql`** — Longitudinal event participation cohort matrix across annual congresses and regional workshops.
- **`membership-status.sql`** — Real-time breakdown of Active, Grace Period, Lapsed, and Institutional member standing.
- **`organizations-with-staff-and-active-member-count.sql`** — Creamery & partner account rollups linking organization tiers to active member headcounts.
- **Additional `config/queries/` metadata definitions (`34` ICF queries + `93` BizApps/MJ operational queries = `127` approved queries)** — Including `Total Revenue by Product Category`, `Open Receivables Aging`, `Committee Seat Utilization`, `Sponsorship Pipeline by Stage`, and `Sonar Score Band Distribution`.

### 6.4 Repository Blueprint (`data/`, `scripts/`, `content/`, `vault/`)

| Path | Role in the Repository |
|---|---|
| `mj-app.json` | OpenApp manifest declaring schema (`morecheese_members`), all `18` upstream BizApps dependencies, startup hooks, and `generated/` metadata root. |
| `data/domain.json`, `data/ruleset/`, `data/banks/`, `data/catalogs/` | Declarative Loom world definition: ICF chapters, creamery personas, product catalog, causal lifecycle curves, and gendered DiceBear ToonHead avatar palettes. |
| `data/spaces/`, `data/inbox/`, `data/elections/`, `data/community/`, `data/plans/` | Deterministic declarative plans and fixtures compiled into collaboration Spaces, multi-source Unified Inbox mailboxes, cryptographic Elections, Community Forums, and Strategic Plans. |
| `generated/` + `generated/checkpoint.json` | Accumulative Loom output (`125` directories, `230,540` verified FKs) plus continuity checkpoint enabling `base ⊆ head` monthly runs. |
| `config/` | Explorer-authored dashboards, curated SQL queries, Sonar scoring models, template user (`demo.user@morecheese.org`), and a sealed read-only Dropbox credential. |
| `metadata/artifacts/` | Source markdown and structured JSON definitions for all `16` native `MJ Docs`, `MJ Slides`, and `MJ Sheets` artifacts. |
| `content/blog/` & `vault/internal/` | `1,213` public federation articles (backing the Astro site under `site/`) and `2,272` internal ICF staff memos (backing Knowledge Hub / Dropbox ingestion). |
| `scripts/` | `build-demo-db.sh`, `load-spaces.mjs`, `load-inbox.mjs`, `loom-append-inbox.mjs`, `load-elections.mjs`, `load-community.mjs`, `link-showcase-artifacts.mjs`, `load-fpna-showcase.mjs`, `capture-readme-screenshots.mjs`, and all `21` CI verification gates. |

---

## 7. Troubleshooting, Performance & Extending More Cheese for Your Industry

### Common Multi-Repo Setup Issues & Instant Fixes

| Symptom | Root Cause | Fix |
|---|---|---|
| `CannotDetermineGraphQLTypeError` on `MaxRows` / `RowCount` at MJAPI startup | Duplicate `type-graphql` created by running `npm install` or `pnpm link` inside a member repo | Remove member-level `node_modules`, run `pnpm install` **only** at the mega-workspace root, rebuild changed package, restart `MJAPI`. |
| `bizapps-sales` migration fails with `UQ_TaskType_Name` duplicate `'Order Review'` | Both `bizapps-orders` (v5.36+) and older `bizapps-sales` migrations seed `'Order Review'` (`bizapps-orders#962`) | Delete the Orders-seeded `'Order Review'` row from `__mj_BizAppsTasks.TaskType` right before running `bizapps-sales` migrations; Sales recreates and reconciles it cleanly. |
| `JavaScript heap out of memory` during `mj sync push` | Pushing `125` directories (`46,000+` records) exceeds Node's default 4 GB heap | Always run `NODE_OPTIONS=--max-old-space-size=16384` and push from `MJ/` cwd with app packages loaded. |
| `Common` Directory cards show `"Could not be read"` or `Sales: Deal Roster` fails permission check | User's role lacks `QueryPermission` rows for newly synced BizApps queries | Grant `Developer` / `UI` roles `QueryPermission` on approved queries and restart `MJAPI` to refresh metadata cache. |
| `Sage` fails with `"Space Participant cannot create or mutate MJ: AI Agent Runs"` | Presenter user accidentally holds the restricted guest role `Space Participant` alongside `Owner`/`Developer` | Remove `Space Participant` (and `Magic Link Baseline` / `Widget Guest`) from internal staff users in `__mj.UserRole` and restart `MJAPI`. |
| `MJAPI` `prestart` tries to import a `-ng` or `-ng-widgets` package | Class-manifest generator walked a browser Angular package into the Node server manifest | Add `--exclude-packages @mj-biz-apps/<pkg>-ng` to `MJAPI/package.json`'s `prestart` script. |

### Performance Tips for Local Multi-App Demo Rigs

- **Enable `READ_COMMITTED_SNAPSHOT ON`** on SQL Server (`scripts/build-demo-db.sh` does this automatically) to eliminate reader/writer lock contention during parallel `RunViews` fan-out.
- **Give `MJAPI` and `MJExplorer` generous heap** (`NODE_OPTIONS=--max-old-space-size=16384`) when hosting all 18 Open Apps (`899` entities, `1,020` server classes, `807` client classes) simultaneously.
- **Keep `docs/images/guide/*.png` under `400 KB`**: whenever you refresh screenshots after UI or Loom updates, follow [`.claude/skills/refresh-readme-screenshots/SKILL.md`](../.claude/skills/refresh-readme-screenshots/SKILL.md) and [`docs/README_SCREENSHOTS_PLAYBOOK.md`](README_SCREENSHOTS_PLAYBOOK.md) (`npm run screenshots:refresh -- --verify-only`).

### Adapting More Cheese as a Blueprint for Your Own Industry

Want to clone this pattern for a medical society, legal bar association, engineering guild, or B2B trade federation?

1. **Keep all 18 upstream BizApps untouched** — reuse `Common`, `Orders`, `Accounting`, `Sonar`, `Collaboration`, `Committees`, `Voting`, `Tasks`, `Planning`, `Sales`, `FP&A`, `Contracts`, `Marketplace`, `Referrals`, `Community`, `Forms`, `Issues`, and `Secure Messaging` as versioned `mj-app.json` dependencies.
2. **Author one small domain schema** (`myorg_members`) for only the tables unique to your vertical (credentials, competitions, specialty attributes).
3. **Replace `data/domain.json` and `data/banks/`** with your vertical's vocabulary, chapters, products, and causal curves, then compile via `@memberjunction/loom`.
4. **Ship curated `config/queries/`, `metadata/artifacts/` (Docs/Slides/Sheets), and `config/sonar-*` models** so executives and AI agents get immediate day-one value.

---

> **Next Steps:** Return to the [Root README](../README.md) · Explore the [Screenshot Refresh Playbook](README_SCREENSHOTS_PLAYBOOK.md) · Read the [Release Runbook](release.md) · Inspect the [Predictive Studio Integration Guide](predictive-studio-integration.md)
