---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Upgrades existing More Cheese queries and saved user views in-place (zero new view bloat) to showcase saved non-table display states, expandable Master-Detail rows, View ↔ Query interoperability, rich drill-down grid columns, and Pivot conditional formatting:
- **15 existing flagship queries (`config/queries/`)**: Saved non-table `ViewTypeID` + canonical `DisplayState` configs across Map (Cluster), Pivot (Heatmap & Data Bars), Chart (Combo, Stacked Bar, Horizontal Bar, Donut), Kanban, Timeline (Gantt), Cards (Magazine), and Tag Cloud, plus 4-panel bidirectional Query Master-Detail on `Canonical Member Directory`.
- **5 existing Grid views upgraded in-place with expandable Master-Detail (`config/user-views/`)**:
  - `Duplicate-Suspect People` (`97A75D49-...`, `MJ_BizApps_Common: People`): 7-tab People 360 Master-Detail (Member Profile, `MoreCheese Membership` Form Contribution, `Membership Status (Query)`, Multi-FK `Order Revenue (Saved Chart)`, nested `Order History → Order Line Items`, `Course Enrollments`, `Member Certifications`).
  - `Producers & Educators outside North America` (`A4B45F20-...`, `MoreCheese: Member Profiles`): 7-tab Member 360 Master-Detail anchored on `PersonID`.
  - `Orders — Overdue Balances` (`F89A3421-...`) & `Smart: Big Unpaid Orders` (`5DBB924D-...`, `MJ_BizApps_Orders: Order Headers`): stacked `Order Summary` card + inline `Order Line Items` grid.
  - `MoreCheese — Course Enrollments Roster (Grid)` (`75850001-...0006`, `MoreCheese: Course Enrollments`): tabbed `Enrollment Summary` + `MoreCheese Membership` Form Contribution + `Member Certifications`.
- **2 existing `MoreCheese: Member Profiles` Chart views upgraded with explicit 9-column `GridState.columnSettings`** (`MemberNumber`, `Person`, `Organization`, `Segment`, `Region`, `City`, `State`, `JoinDate`, `RenewalStatus`) for rich chart drill-down grids: `MoreCheese — Members by Segment (Pie Chart)` (`75850001-...0001`) and `MoreCheese — Member Join Growth Trend (Area Chart)` (`0791E449-...`).
- **Pivot Conditional Formatting (`metadata/user-views/.view-types-showcase.json`)**: `MoreCheese — Competition Medals by Style & Outcome (Pivot Data Bars)` (`3B32517C-...`) updated with distinct per-column color scaling (`colorScale: "distinct-columns"`, `colorByColumn: true`) and medal icons (`iconSet: "medals"`).
- **Library Collections & Out-of-Box Artifact Sharing (`metadata/collections/`, `metadata/collection-permissions/`, `metadata/.mj-sync.json`, `scripts/link-showcase-artifacts.mjs`)**: Added 3 curated ICF Library Collections (`ICF Research Reports` — 6 MJ Docs, `ICF Executive Presentations` — 5 MJ Slides, `ICF Analytics & Data Models` — 5 MJ Sheets) with declarative `MJ: Collection Permissions` for all 7 seeded template and leadership staff users (`demo.user@morecheese.org` + ICF staff), and updated `scripts/link-showcase-artifacts.mjs` to also grant `CollectionPermission` to `--presenter` users.
