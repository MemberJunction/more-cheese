---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Fix v6.3 declarative seed and space loader drift against MemberJunction `next`:

- **`generated/planning-priority-tasks/.planning-priority-tasks.json`**: fix typo `"Status": "Complete"` → `"Completed"` on `A5FC19A3-69B2-5667-B4FB-1ADA1922E1F7` (`MJ_BizApps_Planning: Priority Tasks` CHECK constraint expects `"Completed"`).
- **`config/conversations/.*.json` (25 files)**: remove the deprecated `Type: "Skip"` field dropped from `MJ: Conversations` in MJ v6.3 (`V202611101900__v6.3.x__ConversationTypes_Comments_FieldSuggestions.sql`) so `mj sync push` and future consolidated seeds match `spCreateConversation` / `spUpdateConversation`.
- **`scripts/load-spaces.mjs` & `scripts/load-community.mjs`**: query `SpaceExtensionEntity` on `MJ_BizApps_Collaboration: Space Types` and instantiate the IS-A subtype (e.g. `MJ_BizApps_Community: Community Spaces` with `Slug`) instead of `MJ_BizApps_Collaboration: Spaces` directly, satisfying `SpaceEntityServer.refuseSubtypePairing`; update `load-community.mjs` to hydrate planned community metadata on spaces pre-created by `load-spaces.mjs`.
