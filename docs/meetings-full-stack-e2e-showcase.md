# ICF Canonical Meeting Spine — 5-Stage Contract Simulation & Live Parity Suite

More Cheese ships a deterministic, DB-free contract-aligned simulation of the **MemberJunction Canonical Meeting Spine** over the fictional **International Cheese Federation (ICF)** domain (`Alpine Vat & Curd Systems`, `Lukas Brenner`, `Elena Rodriguez`, `Marcus Chen`, `Danielle Okafor`, `Priya Natarajan`, and ICF staff from `config/users/.staff-users.json`), paired with a cross-repo live sibling parity test against compiled `@mj-biz-apps/common-activity-sync`, `@mj-biz-apps/tasks-*`, `bizapps-committees`, and `bizapps-planning` artifacts when sibling checkouts are present.

## End-to-End 5-Stage Architecture

```mermaid
flowchart TD
    S1["Stage 1: MJ: Scheduling Bookings<br/>MJ: Calendar Event Links + MJ: Meetings<br/>Mixed-case RFC 5545 ICalUID"]
    S2["Stage 2: MJ_BizApps_Tasks: Meetings<br/>Replay, Privacy & Reschedule Reconciliation<br/>v7.x FK Correlation & Shared-PK IS-A Subtypes"]
    S3["Stage 3: BizAppsTasksMeetingFollowUpWriter<br/>Approved MJ Meet AI Memory -> Tasks + Task Links<br/>SHA-256 TaskLink [mj:followup-key=...] & Private Guard"]
    S4["Stage 4: ICalUID-Deduped MJ_BizApps_Common: Activities<br/>3 Internal ICF Staff Mailboxes -> 1 Activity<br/>Surrogate-Safe ~sha256: Keying & +/-60s Occurrences"]
    S5["Stage 5: tasks.party.meetings 7-Entity Record Digest<br/>common.organization.profile & common.person.professional<br/>Builder ∩ ReaderRoleID · Canonical FLS · 0 Leakage"]

    S1 --> S2
    S2 --> S3
    S2 --> S4
    S2 --> S5
    S3 --> S5
```

## Verified Contracts & Invariants

| Stage | Contract Verified | Key Assertions |
|---|---|---|
| **Stage 1** | `MJ: Scheduling Bookings` → `MJ: Calendar Event Links` / `MJ: Meetings` | Correlates `BookingID`, `CoreMeetingID`, `CalendarEventLinkID`, and ASCII-normalized RFC 5545 `ICalUID`; enforces immutable booking-to-link/UID identity, non-empty required fields, and strict calendar date validation. |
| **Stage 2** | `MJ_BizApps_Tasks: Meetings` + Correlation & IS-A Dispatch | Correlates by `SchedulingBookingID`, `CoreMeetingID`, `CalendarEventLinkID`, and `ICalUID` (with `±60s` recurring occurrence separation, ambiguous-window rejection, and full identity-set / organizer verification); reconciles privacy and retained-relationship audience changes first while preserving user-curated titles, notes, decisions, agenda, and links; verifies v7.x 1:1 FK correlation (`Committee Meeting` → `Committees: Meeting Governances`, `Team Huddle` → `MJ_BizApps_Planning: Huddle Sessions`, both with `ExtensionEntity: null` under `validateSubtypeTypeRowFields()`, rejecting conflicting reassignment) alongside a simulated locally registered Shared-PK IS-A child (`Advisory Session`, `ID === MeetingID`). |
| **Stage 3** | `BizAppsTasksMeetingFollowUpWriter` Contract | Materializes only `Approved` MJ Meet AI Memory items into `MJ_BizApps_Tasks: Tasks` + `Task Links`; matches `ComputeMeetingFollowUpFingerprint` (`source:<key>` / `title:<lower>`) byte-for-byte; stores `[mj:followup-key=<64-hex>]` on `TaskLink.Description` and deduplicates from persisted links; validates batches atomically; refuses explicit non-Private widening on Private meetings and clamps omitted visibility to `'Private'`. |
| **Stage 4** | `ICalUID`-Deduped `MJ_BizApps_Common: Activities` CRM Timeline | Enforces exact `(ProviderKind, ProviderEventID)` precedence followed by `ICalUIDKey` / `NormalizeMeetingICalUID` (`<surrogate-safe-head>~sha256:<64-hex>`, `<=255` UTF-16 code units); proves 3 internal ICF staff mailboxes (`d.oyelaran@morecheese.example`, `r.castellanos@morecheese.example`, `i.halloway@morecheese.example`) deduplicate to **exactly 1** `Activity` with union-preserved participants/organizations, while separating recurring series occurrences (`±60s`). |
| **Stage 5** | `tasks.party.meetings` 7-Entity Record Digest & Security Isolation | Evaluates `common.organization.profile` and `common.person.professional` with independent 7-entity entity & field-level projection (`Meetings`, `Meeting Links`, `Meeting Attendees`, `Meeting Notes`, `Meeting Decisions`, `Task Links`, `Tasks`), meeting-level `newline-v1` SHA-256 fingerprints, Draft-meeting / Private-meeting / Private-note (`Scope='Shared'` filter matching the live provider) / non-Shared-or-unconfirmed-decision zero-leakage verified across the full serialized digest object, consistent `AsOfAtISO` observation cutoffs, and canonical `TargetRecordID` / `TargetLabel` redaction (`Organizations.Name` / `People.DisplayName`). |

## Running Locally

```sh
npm run build:packages
npm run test:meetings
```

Standalone DB-free consumers import the deep module (`@mj-biz-apps/more-cheese-server/dist/icf-meetings-e2e.js`), matching `@mj-biz-apps/more-cheese-server/dist/icf-record-digests.js`; MJAPI hosts consume the re-exports from `@mj-biz-apps/more-cheese-server` (`dist/index.js`).

## Source & Tests

- Server module: [`packages/Server/src/icf-meetings-e2e.ts`](../packages/Server/src/icf-meetings-e2e.ts)
- Contract simulation & live sibling parity suite: [`tests/meetings-full-stack-e2e.test.mjs`](../tests/meetings-full-stack-e2e.test.mjs) (wired into `.github/workflows/build.yml`)
