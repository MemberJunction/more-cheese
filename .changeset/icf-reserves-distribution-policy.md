---
"@mj-biz-apps/more-cheese-entities": patch
"@mj-biz-apps/more-cheese-server": patch
"@mj-biz-apps/more-cheese-ng": patch
---

Add ICF's nonprofit `2× OpEx` monthly Reserves Distribution Policy (`FloorType = 'MonthsOfOpex'`, `FloorMonths = 2`, `LookaheadDays = 30`) to the FP&A showcase spec and idempotent loader (`scripts/load-fpna-showcase.mjs`), sweeping operating cash above the forecasted high-water mark of 2× monthly operating expenses into ICF reserves each month across `ICF-HQ`, `ICF-EU`, and `ICF-LAB`, with offline validation and sweep calculation unit tests.
