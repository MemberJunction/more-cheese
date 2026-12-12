---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Enable geospatial metadata on `MoreCheese: Member Profiles` and `MoreCheese: Organization Profiles`, add 25 Views v2 saved user views covering all 10 built-in ViewTypes, and align existing map/grid user-view metadata.

- **New migration `V202612122005__v1.4.x_Enable_Geo_Metadata_On_MoreCheese_Profiles.sql`** (authored 2026-12-12 against MJ `>=6.3.0-edge.1 <7.0.0`):
  - Enables `SupportsGeoCoding = 1` (with `AutoUpdateSupportsGeoCoding = 0`) on `morecheese_members.MemberProfile` and `morecheese_members.OrganizationProfile`.
  - Tags native `Latitude`, `Longitude`, `AddressLine1`, `AddressLine2`, `City`, `State`, `Country`, and `PostalCode` fields with their canonical `Geo*` `ExtendedType` values (with `AutoUpdateExtendedType = 0`) so `MapViewType` recognizes native coordinates without requiring a `RecordGeoCode` join.
- **25 new Views v2 saved views** (`metadata/user-views/.view-types-showcase.json`) + `UI` role permissions (`metadata/resource-permissions/.view-types-showcase-permissions.json`) spanning all 10 built-in ViewTypes (`Grid`, `Cards`, `Kanban`, `Chart`, `Pivot`, `Map`, `Timeline`, `Calendar`, `Cluster`, `TagCloud`), with Cluster views targeting vector-populated entities (`MJ_BizApps_Tasks: Tasks` and `MJ_BizApps_Tasks: Meeting Notes`).
- **`config/user-views/.user-views.json` cleanup**: aligns `defaultMode` to `"map"` on both `ICF Members` map views and sets explicit `ViewTypeID` (`Grid`) on `testing view part 2`.
