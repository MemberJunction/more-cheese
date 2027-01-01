# More Cheese — Unified Inbox Notifications (`NotificationEngine`)

More Cheese integrates with MemberJunction's **Unified Inbox** by routing all app-specific notifications through `@memberjunction/notifications` (`NotificationEngine.Instance.SendNotification`) and shipping two domain-specific `MJ: User Notification Types` showcase records tailored to the International Cheese Federation (ICF) domain.

---

## 1. Notification Types Catalog

Metadata source: [`metadata/notification-types/.more-cheese-notification-types.json`](../metadata/notification-types/.more-cheese-notification-types.json) (registered in [`metadata/notification-types/.mj-sync.json`](../metadata/notification-types/.mj-sync.json) and ordered in [`metadata/.mj-sync.json`](../metadata/.mj-sync.json)).

| Type Name | Primary Key (`ID`) | Trigger Event | Recipients | Default Priority (Sort) | Needs Action | Default Channels | Icon & Color | Card Driver |
|---|---|---|---|---|:---:|---|---|---|
| **`More Cheese: Certification Expiring`** | `FD70050A-46E4-4907-809A-23DBB126D838` | `MoreCheese: Member Certifications` (`Status = 'Awarded'`) with `ExpiresOn` within `[0, 30]` UTC calendar days — triggered by scheduled check (`CheckExpiringCertifications`) or entity save into the 30-day window | Certification holder (resolved linked `MJ: Users` via `LinkedEntityRecordID` or email fallback) **and** active ICF membership coordinator(s) | `Normal` (`10`) | `true` | In-App (`true`), Email (`true`), SMS (`false`), `WrapInBrandKit: true` | `fa-certificate` · `#D97706` | Standard |
| **`More Cheese: Competition Entry Judged`** | `B3794F90-54BC-4E71-AEFE-452655A0AE3B` | `MoreCheese: Competition Entries` award/scoring finalized (`Result` finalized to `Gold`, `Silver`, or `Bronze`, or explicit finalization call to `NotifyCompetitionEntryJudged`) | Entrant member (resolved linked `MJ: Users` via `LinkedEntityRecordID` or email fallback) | `Low` (`20`) | `false` | In-App (`true`), Email (`false`), SMS (`false`), `WrapInBrandKit: true` | `fa-trophy` · `#2E7D32` | Standard |

---

## 2. Server-Side Wiring & `ActionCompletedAt` Auto-Completion

All notifications are dispatched through `MoreCheeseNotificationService` ([`packages/Server/src/more-cheese-notifications.ts`](../packages/Server/src/more-cheese-notifications.ts)) and wired into the MJAPI entity lifecycle via server-side entity subclasses ([`packages/Server/src/more-cheese-notification-entities.ts`](../packages/Server/src/more-cheese-notification-entities.ts)), loaded automatically by [`packages/Server/src/index.ts`](../packages/Server/src/index.ts).

### Auto-Completion (`ActionCompletedAt`) Hook

| Notification Type | Underlying Entity | Completion Trigger | Server Hook | Behavior |
|---|---|---|---|---|
| `More Cheese: Certification Expiring` | `MoreCheese: Member Certifications` | Certification renewed (`ExpiresOn` extended past the 30-day alert window), re-awarded from `Expired`/`InProgress`, or closed (`Status = 'Withdrawn'`) | `MoreCheeseMemberCertificationServerEntity.Save()` → `MoreCheeseNotificationService.StampCertificationRenewed(certId, contextUser)` → `StampNotificationsActionCompleted(...)` | Queries open `MJ: User Notifications` rows (`ResourceRecordID = <certId> AND NotificationTypeID = FD70050A-... AND ActionCompletedAt IS NULL`, SQL-escaped with `EscapeSQLString`), stamps `ActionCompletedAt = now`, and saves each row. Fails gracefully on transient errors or pre-Edge-10 schemas so domain saves never roll back. |

### Scheduled / Batch Sweep

Hosts and scheduled jobs invoke `MoreCheeseNotificationService.Instance.CheckExpiringCertifications(contextUser)` to scan all `Awarded` `MoreCheese: Member Certifications` expiring within 30 days, resolve member + coordinator recipients with batched lookups, and dispatch deduplicated `More Cheese: Certification Expiring` notifications.

---

## 3. Deduplication & Architectural Boundaries

1. **No Duplicate Bespoke Types for Flagship Workflows (`MC-1`–`MC-6`):**
   The six flagship ICF MJ Flow workflows in [`packages/Server/src/icf-workflows.ts`](../packages/Server/src/icf-workflows.ts) (`MC-1` Platinum Sponsor Renewal, `MC-2` Monthly 2x OpEx Reserve Sweep, `MC-3` Artisan Member Accreditation, `MC-4` Sponsor SOW Redline & e-Signature, `MC-5` Executive Inbox Triage & VIP Escalation, `MC-6` At-Risk Member Renewal Rescue Loop) naturally exercise MemberJunction core **`Agent Feedback Request`** / **`Agent Completion`** notifications along with Tier 1 & Tier 2 BizApps Unified Inbox cards (Tasks, Orders, Contracts, FP&A, Forms, Collaboration). More Cheese intentionally does **not** duplicate those with workflow-specific bespoke notification types.
2. **Per-Record & Per-Recipient Deduplication:**
   - `More Cheese: Certification Expiring` checks for an existing open notification (`ActionCompletedAt IS NULL`, with pre-Edge-10 `Unread = 1` fallback) per `(UserID, ResourceRecordID, NotificationTypeID)` before sending, and deduplicates recipient IDs so a member who is also a membership coordinator receives a single alert.
   - `More Cheese: Competition Entry Judged` checks for an existing notification per `(UserID, ResourceRecordID, NotificationTypeID)` before sending so re-saving a judged entry never re-notifies the entrant.
3. **Strict `NotificationEngine` Custody (Zero Direct Writes):**
   Production code under `packages/*/src/` never calls `GetEntityObject('MJ: User Notifications')` or `NewEntity('MJ: User Notifications')`. All notification creation goes through `NotificationEngine.Instance.SendNotification(...)` (respecting user preferences, Brand Kit email wrapping, and `CommunicationEngine` delivery boundaries). `StampNotificationsActionCompleted` only loads existing open rows via `RunView` (`ResultType: 'entity_object'`) to stamp `ActionCompletedAt`.

---

## 4. Source File Index

| Area | Relative Path |
|---|---|
| Notification type metadata records | [`metadata/notification-types/.more-cheese-notification-types.json`](../metadata/notification-types/.more-cheese-notification-types.json) |
| Metadata sync config (folder) | [`metadata/notification-types/.mj-sync.json`](../metadata/notification-types/.mj-sync.json) |
| Metadata sync directory order | [`metadata/.mj-sync.json`](../metadata/.mj-sync.json) |
| Notification service & `ActionCompletedAt` stamper | [`packages/Server/src/more-cheese-notifications.ts`](../packages/Server/src/more-cheese-notifications.ts) |
| Server entity lifecycle hooks (`Member Certifications`, `Competition Entries`) | [`packages/Server/src/more-cheese-notification-entities.ts`](../packages/Server/src/more-cheese-notification-entities.ts) |
| Server bootstrap exports | [`packages/Server/src/index.ts`](../packages/Server/src/index.ts) |
| Flagship ICF workflows (`MC-1`–`MC-6`, core + BizApps card demo) | [`packages/Server/src/icf-workflows.ts`](../packages/Server/src/icf-workflows.ts) |
| Unit tests & zero-direct-write guard | [`tests/notifications-unified-inbox.test.mjs`](../tests/notifications-unified-inbox.test.mjs) |

---

## 5. Verification Commands

```sh
# Build all packages
npm run build:packages

# Run Unified Inbox notifications unit tests & zero-direct-write guard
npm run test:notifications

# Run full workspace tests & gates
npm test
npm run lint:peer-ranges
node .github/scripts/check-dependency-model.mjs
```
