---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Upgrade all six flagship International Cheese Federation (ICF) MJ Flow workflows (`MC-1`–`MC-6`) with vertical top-to-bottom (`TB`) shaded phase overlays and seed three interactive SchemaVersion 2 **MJ Diagrams** artifacts directly into the More Cheese Library (`metadata/artifacts/.diagrams.json` and `metadata/collections/.icf-library-collections.json`). Zero database migrations required.

### Highlights
- **6 Upgraded Vertical Shaded ICF Workflows (`metadata/agents/.mc1-…` to `.mc6-…`):**
  - Added `TypeConfiguration.diagram` (`SchemaVersion: 1`, `Direction: 'TB'`) overlays pinned to the **ICF Artisan Heritage Brand Kit** (`D862EB80-5635-5870-A342-C85C173EF39B`) across all six workflows (`18` shaded semantic `AccentToken` phase zones, decision diamonds on every branching step, mirrored step geometry, crisp 2–4 word connector labels, and `12` non-overlapping sticky/callout governance notes).
- **3 Native ICF Library Diagram Artifacts (`metadata/artifacts/.diagrams.json` + `metadata/artifacts/diagrams/*.json`):**
  - **ICF World Cheese Cup 2026 — End-to-End Operations & Judging Flow** (`workflow` preset, vertical `TB`, 4 shaded phases, Cold-Chain & Judge Spread decision diamonds, 100-point rubric `Flavor 45 · Body 25 · Rind 15 · Typicity 10 · Harmony 5`, medal thresholds `Super Gold >= 94 · Gold >= 90`, sticky governance notes, and live KPI/artifact callout cards citing `423` all-years / `94` 2026 entries across 6 styles; linked into `ICF Executive Presentations`).
  - **ICF Enterprise Architecture & Creamery Data Model** (`dataflow` preset with semantic `er` model, 6 shaded SQL domain zones separating `__mj_BizAppsCommon`, `morecheese_members`, `morecheese_events`, `morecheese_learning`, `Orders/Accounting`, and `Committees/Voting/Sonar`, 13 entity cards verified against generated entity classes and BizApps schemas, orthogonal cardinality routing, and live `Member Engagement Score Summary` query callout; linked into `ICF Analytics & Data Models`).
  - **ICF Member & Apprentice Creamery Certification Journey** (`lifecycle` preset with semantic `state` model, 4 horizontal governance swimlanes, CEU/quorum decision gates, `123` records / `53` awarded badge, governance callouts, and `Course Enrollment Summary` KPI card; linked into `ICF Research Reports`).
- **Zero-Dependency Validation & Gate Coverage (`scripts/validate-workflows.mjs` & `scripts/validate-workflows.spec.mjs`):**
  - Added strict SchemaVersion 2 validation for all Library Diagram artifacts (pages, layers, group containment, port/endpoint integrity, semantic model keys, ER column/FK/schema-zone cross-checks against `packages/Entities/src/generated/entities/*.ts` and `data/domain.json`, crisp 2–5 word edge labels, SHA-256 `ContentHash`/`ContentSizeBytes` parity, ICF Library collection linkage, semantic MJ tokens only, and zero personal data or third-party branding).
- **Showcase Documentation:** Updated `docs/WORKFLOWS_SHOWCASE_GUIDE.md`, `docs/SHOWCASE_GUIDE.md`, and `README.md` to document all six vertical shaded ICF workflows, all three Library Diagram artifacts, and the MJ Diagrams host prerequisite.

### Host Prerequisite & Release Hold
- **Depends on the MemberJunction Diagrams release (`MemberJunction/MJ` PR `feat/mj-diagrams-pillar-and-workflows`):** `metadata/artifacts/.diagrams.json` references `"TypeID": "@lookup:MJ: Artifact Types.Name=Diagram"`. Pushing `metadata/` (including `scripts/build-demo-db.sh`'s `data` stage) against an older MJ `6.3.0-edge.4` host without that `Diagram` artifact type fails with `Lookup failed: No record found`. Hold merge/release of this PR until the companion MJ Diagrams release ships and `mj-app.json`'s `mjVersionRange` floor is bumped to that release.
