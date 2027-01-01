---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Add Wave 4B Unified Inbox Notifications support for More Cheese against `@memberjunction/notifications@^6.3.0-edge.8` (Edge 10 Unified Inbox compatible):

- Ship two `MJ: User Notification Types` metadata records in `metadata/notification-types/.more-cheese-notification-types.json` (and register `notification-types` in `metadata/.mj-sync.json` `directoryOrder`):
  - `More Cheese: Certification Expiring` (`Normal` priority, `DefaultNeedsAction: true`, In-App + Email, `fa-certificate`, `#D97706`, `WrapInBrandKit: true`).
  - `More Cheese: Competition Entry Judged` (`Low` priority, `DefaultNeedsAction: false`, In-App only, `fa-trophy`, `#2E7D32`, `WrapInBrandKit: true`).
- Add `MoreCheeseNotificationService` (`packages/Server/src/more-cheese-notifications.ts`) routing all delivery through `NotificationEngine.Instance.SendNotification` with 30-day certification expiry scanning, member + coordinator recipient resolution, deduplication, and `ActionCompletedAt` stamping on certification renewal (`StampCertificationRenewed` / `StampNotificationsActionCompleted`).
- Register server entity subclasses (`MoreCheeseMemberCertificationServerEntity` and `MoreCheeseCompetitionEntryServerEntity` in `packages/Server/src/more-cheese-notification-entities.ts`) to automatically stamp `ActionCompletedAt` on certification renewal and dispatch expiring-certification and competition-judged notifications on save.
- Declare `@memberjunction/notifications` as a `^6.3.0-edge.8` peer dependency on `@mj-biz-apps/more-cheese-server`, document the notification catalog and `MC-1`–`MC-6` deduplication boundary in `docs/NOTIFICATIONS.md`, and add unit tests in `tests/notifications-unified-inbox.test.mjs`.
