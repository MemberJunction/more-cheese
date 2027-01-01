---
"@mj-biz-apps/more-cheese-entities": patch
"@mj-biz-apps/more-cheese-server": patch
"@mj-biz-apps/more-cheese-ng": patch
---

Rename the staged Skip chat project in `config/projects/.projects.json` from `Skip Analytics Suite (Sep 2026)` to `Skip Analytics Suite` and set `OwnerUserID` to `demo.user@morecheese.org` (previously `NULL`, which exposed the demo project globally across every login). Updated all 25 `@lookup:MJ: Projects.Name=...` references in `config/conversations/` and added `OwnerUserID` to `config/projects/.mj-sync.json` pull lookup fields. The updated project metadata reaches installs with the next release's `Metadata_Sync` seed.
