---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Adds out-of-the-box saved display configurations and bidirectional View ↔ Query interoperability across More Cheese queries and user views:
- **15 flagship queries (`config/queries/`)**: Saved non-table `ViewTypeID` and canonical `DisplayState` configs showcasing Map (Cluster), Pivot (Heatmap & Data Bars), Chart (Combo, Stacked Bar, Horizontal Bar, Donut), Kanban, Timeline (Gantt), Cards (Magazine), and Tag Cloud modalities, plus bidirectional Master-Detail on `Canonical Member Directory` (`MoreCheese Membership` Form Contribution via `entityAnchor`, nested `Order History` via `filterBindings`, `Order Revenue (Saved Chart)`, and `Membership Status (Query)`, with saved Donut Chart config on view switch).
- **3 expandable Master-Detail showcase grids (`config/user-views/.master-detail-showcase.json`)**:
  - `MoreCheese — Orders & Line Items (Expandable Master-Detail)` (Order Summary card + inline `Order Lines` grid)
  - `MoreCheese — People 360 (Expandable Master-Detail)` (7-tab layout: Member Profile + live `MoreCheese Membership` Form Contribution + `Membership Status (Query)` `related-query` bound `PersonID ← ID` + Multi-FK `Order Revenue (Saved Chart)` Combo Chart + nested Order History → Order Line Items + Course Enrollments + Member Certifications)
  - `MoreCheese — Query Categories Hierarchy (Recursive Expandable)` (3-level recursive `ParentID` sub-category grids)
- **Pivot Conditional Formatting (`metadata/user-views/.view-types-showcase.json`)**: Updates `MoreCheese — Competition Medals by Style & Outcome (Pivot Data Bars)` with distinct per-column color scaling (`colorScale: "distinct-columns"`, `colorByColumn: true`) and medal icon indicators (`iconSet: "medals"`).
