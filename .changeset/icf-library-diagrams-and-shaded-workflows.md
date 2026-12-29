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
  - **ICF World Cheese Cup 2026 — End-to-End Operations & Judging Flow** (`workflow` preset, vertical `TB`, 4 shaded phases, Cold-Chain & Judge Spread decision diamonds, sticky governance notes, and live KPI/artifact callout cards; linked into `ICF Executive Presentations`).
  - **ICF Enterprise Architecture & Creamery Data Model** (`dataflow` preset with semantic `er` model, 4 shaded SQL domain zones, 13 typed entity cards with cardinality markers, orthogonal routing, and live `Member Engagement Score Summary` query callout; linked into `ICF Analytics & Data Models`).
  - **ICF Member & Apprentice Creamery Certification Journey** (`lifecycle` preset with semantic `state` model, 4 horizontal governance swimlanes, CEU/quorum decision gates, governance callouts, and `Course Enrollment Summary` KPI card; linked into `ICF Research Reports`).
- **Zero-Dependency Validation & Gate Coverage (`scripts/validate-workflows.mjs` & `scripts/validate-workflows.spec.mjs`):**
  - Added strict SchemaVersion 2 validation for all Library Diagram artifacts (pages, layers, group containment, port/endpoint integrity, semantic model keys, crisp 2–5 word edge labels, SHA-256 `ContentHash`/`ContentSizeBytes` parity, ICF Library collection linkage, semantic MJ tokens only, and zero personal data or third-party branding).
- **Showcase Documentation & Space Linking:** Updated `docs/WORKFLOWS_SHOWCASE_GUIDE.md`, `docs/SHOWCASE_GUIDE.md`, `README.md`, and `scripts/link-showcase-artifacts.mjs` to document and link all six vertical shaded workflows and three Library Diagrams.
