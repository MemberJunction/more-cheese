---
"@mj-biz-apps/more-cheese-entities": patch
"@mj-biz-apps/more-cheese-ng": patch
"@mj-biz-apps/more-cheese-server": patch
---

Add the 5-stage International Cheese Federation (ICF) Canonical Meeting Spine contract simulation (`packages/Server/src/icf-meetings-e2e.ts`, re-exported from `@mj-biz-apps/more-cheese-server`), `tests/meetings-full-stack-e2e.test.mjs` (`npm run test:meetings`), CI build gate in `.github/workflows/build.yml`, and showcase documentation (`docs/meetings-full-stack-e2e-showcase.md`). Verifies contract alignment (plus live compiled sibling parity when sibling BizApps checkouts are present) across `MJ: Scheduling Bookings` / `MJ: Calendar Event Links` / `MJ: Meetings`, `MJ_BizApps_Tasks: Meetings` correlation + v7.x FK correlation & Shared-PK IS-A dispatch, `BizAppsTasksMeetingFollowUpWriter` SHA-256 `TaskLink.Description` `[mj:followup-key=...]` idempotency & Private visibility enforcement, `ICalUIDKey`-aligned multi-mailbox `MJ_BizApps_Common: Activities` deduplication, and `tasks.party.meetings` 7-entity Record Digest canonical FLS + `Builder ∩ ReaderRoleID` isolation.
