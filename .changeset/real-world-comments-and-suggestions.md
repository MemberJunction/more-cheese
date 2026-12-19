---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Seed realistic collaborative comments, `@User` / `@Agent` mentions, inline artifact WYSIWYG suggestions, and pending `MJ: Field Suggestions` across More Cheese flagship records and research artifacts.

- **`metadata/comments/.research-doc-comments.json`** (added `"comments"` after `"artifacts"` in `metadata/.mj-sync.json`): 8 anchored `DocBlock` comment threads (7 open, 1 resolved; 19 messages) quoting verbatim passages across `ICF-RES-2026-01`, `ICF-RES-2026-02`, and `ICF-RES-2026-03` with canonical `@{"type":"user"|"agent",...}` mention tokens and replies from `Sage`, `Research Agent`, `Database Research Agent`, and `Marketing Agent`.
- **`metadata/artifacts/`** (`.research-reports.json`, `.workbooks.json`, `.presentations.json`): 7 pending inline `Configuration.suggestions` entries using the canonical `ArtifactSuggestionRecord` schema (5 across the 3 research docs, 1 on `Executive Summary!C6` in the FY2026–2027 Consolidated Operating Budget workbook, and 1 on Slide 3 of the Q4 2026 Executive Board review deck).
- **`config/comments/.flagship-record-comments.json`** & **`config/field-suggestions/.flagship-field-suggestions.json`** (added to `config/.mj-sync.json` `directoryOrder`): 11 anchored `MJ: Comments` threads (9 open, 2 resolved; 22 messages) across 11 flagship Organizations, People, Committees, Deals, Elections, Products, and Orders, plus 8 pending `MJ: Field Suggestions` (3 backed by `EvidenceEntityID` / `EvidenceRecordID` / `EvidencePassageRef` pointers to existing `generated/activities` and `generated/meeting-notes` records).
- **`migrations-teardown/V001__Retire_MoreCheese_Core_Rows.sql`**: Regenerated via `npm run generate:teardown` to include the 33 `config/comments` and 16 `config/field-suggestions` rows (3,820 distinct config records total).
- Requires a MemberJunction release with unified `MJ: Comments`, `MJ: Field Suggestions`, and `Configuration.suggestions` viewer support (`>=6.3.x`); all foreign keys use `@lookup:` references and all primary keys are fresh `uuidgen` UUIDs.
