---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Enable geospatial metadata on `MoreCheese: Member Profiles` and `MoreCheese: Organization Profiles`, add 16 curated zero-overlap Views v2 saved user views covering every built-in ViewType and subtype, and clean up existing user-view metadata.

- **New migration `V202612122005__v1.4.x_Enable_Geo_Metadata_On_MoreCheese_Profiles.sql`** (authored 2026-12-12 against MJ `>=6.3.0-edge.1 <7.0.0`, marked edge-only in `release-lines.json`):
  - Enables `SupportsGeoCoding = 1` (with `AutoUpdateSupportsGeoCoding = 0`) on `morecheese_members.MemberProfile` and `morecheese_members.OrganizationProfile`.
  - Tags native `Latitude`, `Longitude`, `AddressLine1`, `AddressLine2`, `City`, `State`, `Country`, and `PostalCode` fields with their canonical `Geo*` `ExtendedType` values (with `AutoUpdateExtendedType = 0`) so `MapViewType` recognizes native coordinates without requiring a `RecordGeoCode` join.
- **16 curated zero-overlap Views v2 saved views** (`metadata/user-views/.view-types-showcase.json`) + `UI` role permissions (`metadata/resource-permissions/.view-types-showcase-permissions.json`) complementing the 6 role-dashboard views and 13 active `config/user-views/` records to cover all 10 built-in ViewTypes (`Grid`, `Cards`, `Kanban`, `Chart` [Pie, Stacked Bar, Combo, Area, Scatter], `Pivot` [Standard, Heatmap, Data Bars], `Map` [Points, Cluster, Choropleth, Heatmap], `Timeline` [Gantt, Activity Feed], `Calendar` [Month, Agenda], `Cluster` [K-Means on `MJ: Queries`], `TagCloud`).
- **`config/user-views/.user-views.json` & `config/resource-permissions/.resource-permissions.json` cleanup**: aligns `defaultMode` to `"map"` on both `ICF Members` map views and retires the stray `testing view part 2` view (`D78F3FFA-B2F2-4CB0-9CE7-AFE1E1FF22D0`) and its permission (`B3035CFE-243C-4157-8CE1-D0B9444BB31A`) via `deleteRecord`.
