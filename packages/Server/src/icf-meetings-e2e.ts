/**
 * @fileoverview Deterministic, DB-free contract-aligned simulation of the 5-stage MemberJunction
 * Canonical Meeting Spine over the fictional International Cheese Federation (ICF / More Cheese)
 * domain, paired with cross-repo live compiled sibling parity tests in
 * `tests/meetings-full-stack-e2e.test.mjs`.
 *
 * Aligns with sibling Wave 1 & Wave 2 contracts:
 *  - Stage 1: `MJ: Scheduling Bookings` -> `MJ: Calendar Event Links` + `MJ: Meetings`
 *  - Stage 2: `MJ_BizApps_Tasks: Meetings` correlation, privacy/audience/reschedule reconciliation,
 *             v7.x 1:1 FK correlation (`Committees: Meeting Governances`, `MJ_BizApps_Planning:
 *             Huddle Sessions` with `ExtensionEntity: null`), and a simulated registered Shared-PK
 *             IS-A subtype (`Advisory Session`) validated against MJ Core normalization rules
 *  - Stage 3: `BizAppsTasksMeetingFollowUpWriter` contract — `ComputeMeetingFollowUpFingerprint`
 *             (`source:<key>` / `title:<lower>`), `TaskLink.Description` `[mj:followup-key=...]`,
 *             explicit non-Private refusal and omitted-visibility Private clamping
 *  - Stage 4: `ICalUIDKey` / `NormalizeMeetingICalUID` byte-for-byte ASCII normalization and
 *             surrogate-safe `<head>~sha256:<hex>` keying, exact provider-event precedence, and
 *             `±60s` recurring occurrence separation
 *  - Stage 5: `tasks.party.meetings` 7-entity Record Digest evaluation with canonical entity-field
 *             FLS projection across all 7 entities, Draft-meeting / Private / Scope zero-leakage,
 *             `Builder ∩ ReaderRoleID` audience isolation, temporal cutoff consistency, and
 *             canonical target-label redaction (`Organizations.Name` / `People.DisplayName`)
 *
 * @module @mj-biz-apps/more-cheese-server
 */

import { createHash } from 'node:crypto';
import { ParseStrictIsoTimestampMs } from './icf-record-digests.js';

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Constants & Canonical ICF Domain Catalog (Fictional International Cheese Federation Only)
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** Maximum UTF-16 code unit width for indexed `ICalUID` columns (`NVARCHAR(255)` / `VARCHAR(255)`). */
export const MAX_ICAL_UID_STORAGE_LENGTH = 255;

/** Marker used by `ICalUIDKey` and `NormalizeMeetingICalUID` when folding `>255`-char UIDs. */
export const HASHED_ICAL_UID_MARKER = '~sha256:';

/** Occurrence tolerance matching `bizapps-common` `ICAL_OCCURRENCE_TOLERANCE_MS` (60 seconds). */
export const ICAL_OCCURRENCE_TOLERANCE_MS = 60_000;

/** Strict RFC 4122 UUID validation pattern. */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Embedded FIPS 180-4 SHA-256 follow-up marker regex matching `BizAppsTasksMeetingFollowUpWriter`. */
const FOLLOW_UP_KEY_MARKER_REGEX = /\[mj:followup-key=([a-f0-9]{16,64})\]/i;

/** ASCII control characters disallowed inside an RFC 5545 `ICalUID` after outer whitespace trim. */
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

/** Canonical MemberJunction & BizApps entity names aligned with generated metadata. */
export const MEETING_SPINE_ENTITIES = Object.freeze({
    SchedulingBookings: 'MJ: Scheduling Bookings',
    CalendarEventLinks: 'MJ: Calendar Event Links',
    CoreMeetings: 'MJ: Meetings',
    TasksMeetings: 'MJ_BizApps_Tasks: Meetings',
    MeetingAgendaItems: 'MJ_BizApps_Tasks: Meeting Agenda Items',
    MeetingNotes: 'MJ_BizApps_Tasks: Meeting Notes',
    MeetingDecisions: 'MJ_BizApps_Tasks: Meeting Decisions',
    MeetingLinks: 'MJ_BizApps_Tasks: Meeting Links',
    MeetingAttendees: 'MJ_BizApps_Tasks: Meeting Attendees',
    Tasks: 'MJ_BizApps_Tasks: Tasks',
    TaskLinks: 'MJ_BizApps_Tasks: Task Links',
    CommitteeMeetingGovernance: 'Committees: Meeting Governances',
    PlanningHuddleSession: 'MJ_BizApps_Planning: Huddle Sessions',
    /** Simulated local Shared-PK IS-A child used to test MJ Core's non-null `ExtensionEntity` path. */
    CustomAdvisorySession: 'MJ_BizApps_Tasks: Custom Advisory Sessions',
    CommonActivities: 'MJ_BizApps_Common: Activities',
    CommonOrganizations: 'MJ_BizApps_Common: Organizations',
    CommonPeople: 'MJ_BizApps_Common: People',
});

/**
 * Canonical ICF actors, organizations, committees, and huddles grounded in `more-cheese`
 * `generated/` and `config/users/.staff-users.json` (strictly fictional ICF entities).
 */
export const ICF_MEETINGS_DEMO_ACTORS = Object.freeze({
    FederationCompanyID: 'E8A1D92C-38A2-51E7-8FB2-12C9B7A65D30',
    FederationName: 'International Cheese Federation',
    AlpineVatOrgID: 'B2608766-48B5-5EBB-9832-DDEF8D204B45',
    AlpineVatOrgName: 'Alpine Vat & Curd Systems',
    // Real MJ_BizApps_Common: People UUIDs from generated/
    LukasBrennerPersonID: '18E19D9B-159C-5906-BCF8-EE2E568787E3',
    LukasBrennerName: 'Lukas Brenner',
    LukasBrennerEmail: 'l.brenner@alpinevat.example',
    ElenaRodriguezPersonID: 'CCFA1913-AF56-545A-B63A-3916FFA4318B',
    ElenaRodriguezName: 'Elena Rodriguez',
    ElenaRodriguezEmail: 'elena.rodriguez.000101@lakemail.example',
    MarcusChenPersonID: '1B9C43A3-7290-522E-B8B2-0DF886F32ED1',
    MarcusChenName: 'Marcus Chen',
    MarcusChenEmail: 'marcus.chen.000102@quillpost.example',
    DanielleOkaforPersonID: '9DE343E8-A72A-558A-9FC3-F7110F73B75D',
    DanielleOkaforName: 'Danielle Okafor',
    DanielleOkaforEmail: 'danielle.okafor.000103@mailhaven.example',
    PriyaNatarajanPersonID: '77DA4FA9-8A69-5051-82D2-D4B49335EC6B',
    PriyaNatarajanName: 'Priya Natarajan',
    PriyaNatarajanEmail: 'priya.natarajan.000104@postfield.example',
    // Real MJ: Users UUIDs from config/users/.staff-users.json
    DesmondOyelaranUserID: 'AEC60CE2-171F-56A4-85B4-D85E88724414',
    DesmondOyelaranName: 'Desmond Oyelaran',
    DesmondOyelaranEmail: 'd.oyelaran@morecheese.example',
    RubenCastellanosUserID: 'E2DD1B07-031D-5CE3-932D-52A81912D3C1',
    RubenCastellanosName: 'Ruben Castellanos',
    RubenCastellanosEmail: 'r.castellanos@morecheese.example',
    IngridHallowayUserID: 'D4FB2DCA-6394-5205-A44F-D3C8C2D68C45',
    IngridHallowayName: 'Ingrid Halloway',
    IngridHallowayEmail: 'i.halloway@morecheese.example',
    MargueriteAshdownUserID: 'C5045DB1-5FA7-5B3F-820E-2F9A9355643B',
    MargueriteAshdownName: 'Marguerite Ashdown',
    MargueriteAshdownEmail: 'm.ashdown@morecheese.example',
    // Real Committee & Huddle UUIDs from generated/
    StandardsCommitteeID: 'B050BC0F-C1A4-5DD7-9562-3659CAADC4B6',
    StandardsHuddleID: '6009733F-6424-5987-8E44-96B83DB2208E',
});

/** Canonical ICF role UUIDs for `Builder ∩ ReaderRoleID` audience isolation checks. */
export const ICF_ROLE_IDS = Object.freeze({
    StaffMember: '11111111-1111-4111-8111-000000000101',
    ExecutiveOfficer: '11111111-1111-4111-8111-000000000102',
    GovernanceBoard: '11111111-1111-4111-8111-000000000103',
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Domain Types Aligned With Generated MJ Core & BizApps Entities (Zero `any`)
// ─────────────────────────────────────────────────────────────────────────────────────────────

export type CalendarProviderKind = 'MicrosoftGraph' | 'GoogleCalendar' | 'CalDAV';
/** Mirrors `@memberjunction/core-entities` `MJ: Meetings.Status`. */
export type CoreMeetingStatus = 'Cancelled' | 'Ended' | 'Live' | 'Scheduled';
/** Mirrors `MJ_BizApps_Tasks: Meetings.Visibility`. */
export type MeetingVisibility = 'Private' | 'Standard';
/** Mirrors `MJ_BizApps_Tasks: Meetings.Status`. */
export type MeetingStatus =
    | 'Cancelled'
    | 'Completed'
    | 'Draft'
    | 'InProgress'
    | 'Postponed'
    | 'Scheduled';
/** Mirrors `MJ_BizApps_Tasks: Meetings.LocationType`. */
export type MeetingLocationType = 'Hybrid' | 'InPerson' | 'Phone' | 'Virtual';
/** Mirrors `MJ_BizApps_Tasks: Meeting Notes.Kind`. */
export type MeetingNoteKind = 'Decision' | 'Notes' | 'Summary';
/** Mirrors `MJ_BizApps_Tasks: Meeting Notes.Scope`. */
export type MeetingNoteScope = 'Private' | 'Shared';
/** Mirrors `MJ_BizApps_Tasks: Meeting Notes.Status`. */
export type MeetingNoteStatus = 'Draft' | 'Final';
/** Mirrors `MJ_BizApps_Tasks: Meeting Decisions.Scope`. */
export type MeetingDecisionScope = 'Private' | 'Shared';
/** Mirrors `MJ_BizApps_Tasks: Meeting Decisions.Status`. */
export type MeetingDecisionStatus = 'Confirmed' | 'Proposed' | 'Revoked' | 'Superseded';
/** Mirrors `MJ_BizApps_Tasks: Meeting Attendees.ResponseStatus`. */
export type AttendeeResponseStatus = 'Accepted' | 'Declined' | 'None' | 'Tentative';
/** Mirrors `MJ_BizApps_Tasks: Meeting Attendees.AttendanceStatus`. */
export type AttendeeAttendanceStatus =
    | 'Absent'
    | 'Excused'
    | 'Late'
    | 'LeftEarly'
    | 'Present'
    | 'Unknown';
export type FollowUpApprovalStatus = 'Approved' | 'Pending' | 'Rejected';
/** Mirrors `MJ_BizApps_Tasks: Tasks.Visibility`. */
export type TaskVisibility = 'Organization' | 'Private' | 'Team';
/** Mirrors `MJ_BizApps_Tasks: Tasks.Priority`. */
export type TaskPriority = 'Critical' | 'High' | 'Low' | 'Medium';
/** Mirrors `MJ_BizApps_Tasks: Tasks.Status`. */
export type TaskStatus = 'Blocked' | 'Cancelled' | 'Completed' | 'InProgress' | 'Open';
export type MeetingTypeName =
    | 'Discovery Call'
    | 'Committee Meeting'
    | 'Team Huddle'
    | 'Advisory Session';
export type MeetingCorrelationMode = 'None' | 'FKCorrelation' | 'SharedPkISA';
export type MeetingDigestTargetKind = 'common.organization.profile' | 'common.person.professional';

export interface NormalizedICalUid {
    readonly Raw: string;
    readonly Normalized: string;
    readonly CanonicalKey: string;
    readonly WasHashed: boolean;
}

export interface MeetingExtensionEntityMetadata {
    readonly EntityName: string;
    readonly ParentEntity: string | null;
    readonly CorrelationMode: MeetingCorrelationMode;
}

/** Local simulation catalog enforcing MJ Core `validateSubtypeTypeRowFields()` parity. */
export const MEETING_EXTENSION_ENTITY_CATALOG: Readonly<
    Record<string, MeetingExtensionEntityMetadata>
> = Object.freeze({
    [MEETING_SPINE_ENTITIES.CommitteeMeetingGovernance]: {
        EntityName: MEETING_SPINE_ENTITIES.CommitteeMeetingGovernance,
        ParentEntity: null,
        CorrelationMode: 'FKCorrelation',
    },
    [MEETING_SPINE_ENTITIES.PlanningHuddleSession]: {
        EntityName: MEETING_SPINE_ENTITIES.PlanningHuddleSession,
        ParentEntity: null,
        CorrelationMode: 'FKCorrelation',
    },
    [MEETING_SPINE_ENTITIES.CustomAdvisorySession]: {
        EntityName: MEETING_SPINE_ENTITIES.CustomAdvisorySession,
        ParentEntity: MEETING_SPINE_ENTITIES.TasksMeetings,
        CorrelationMode: 'SharedPkISA',
    },
});

export interface MeetingTypeDefinition {
    readonly ID: string;
    readonly Code: string;
    readonly Name: MeetingTypeName;
    /** Must be `null` unless target entity has `ParentEntity === 'MJ_BizApps_Tasks: Meetings'` (Shared-PK IS-A). */
    readonly ExtensionEntity: string | null;
    /** v7.x FK-correlated entity (independent PK + `MeetingID` FK) when `ExtensionEntity` is `null`. */
    readonly CorrelatedEntity: string | null;
    readonly CorrelationMode: MeetingCorrelationMode;
}

/**
 * Canonical Meeting Types aligned with published v7.x sibling metadata:
 * - `Committee Meeting` (`4E9C34B3-B69F-490B-B5B5-EB24E3BF9541`): `ExtensionEntity: null`, 1:1 FK correlation to `Committees: Meeting Governances`
 * - `Team Huddle` (`1E8ADB0A-9F8A-4AA9-BF8C-9F4A2A74EAF6`): `ExtensionEntity: null`, 1:1 FK correlation to `MJ_BizApps_Planning: Huddle Sessions`
 * - `Advisory Session`: simulated local Shared-PK IS-A child (`ExtensionEntity: 'MJ_BizApps_Tasks: Custom Advisory Sessions'`)
 */
export const DEFAULT_MEETING_TYPE_REGISTRY: Readonly<Record<MeetingTypeName, MeetingTypeDefinition>> =
    Object.freeze({
        'Discovery Call': {
            ID: '44444444-1111-4111-8111-000000000001',
            Code: 'DISCOVERY',
            Name: 'Discovery Call',
            ExtensionEntity: null,
            CorrelatedEntity: null,
            CorrelationMode: 'None',
        },
        'Committee Meeting': {
            ID: '4E9C34B3-B69F-490B-B5B5-EB24E3BF9541',
            Code: 'COMMITTEE',
            Name: 'Committee Meeting',
            ExtensionEntity: null,
            CorrelatedEntity: MEETING_SPINE_ENTITIES.CommitteeMeetingGovernance,
            CorrelationMode: 'FKCorrelation',
        },
        'Team Huddle': {
            ID: '1E8ADB0A-9F8A-4AA9-BF8C-9F4A2A74EAF6',
            Code: 'HUDDLE',
            Name: 'Team Huddle',
            ExtensionEntity: null,
            CorrelatedEntity: MEETING_SPINE_ENTITIES.PlanningHuddleSession,
            CorrelationMode: 'FKCorrelation',
        },
        'Advisory Session': {
            ID: '44444444-1111-4111-8111-000000000004',
            Code: 'ADVISORY_ISA',
            Name: 'Advisory Session',
            ExtensionEntity: MEETING_SPINE_ENTITIES.CustomAdvisorySession,
            CorrelatedEntity: null,
            CorrelationMode: 'SharedPkISA',
        },
    });

export interface SchedulingBookingInput {
    readonly BookingID: string;
    readonly CoreMeetingID: string;
    readonly CalendarEventLinkID: string;
    readonly BookingSlug: string;
    readonly Title: string;
    readonly Description?: string;
    readonly StartsAtISO: string;
    readonly EndsAtISO: string;
    readonly TimeZone: string;
    readonly LocationType?: MeetingLocationType;
    readonly Location: string;
    readonly JoinURL: string;
    readonly OrganizerPersonID: string;
    readonly OrganizerPersonName: string;
    readonly OrganizerEmail: string;
    readonly InviteePersonID: string;
    readonly InviteeName: string;
    readonly InviteeEmail: string;
    readonly OrganizationID: string;
    readonly OrganizationName: string;
    readonly ProviderKind: CalendarProviderKind;
    readonly ProviderEventID: string;
    readonly ICalUID: string;
    readonly Visibility: MeetingVisibility;
    readonly MeetingType: MeetingTypeName;
    readonly AudienceRoleIDs?: readonly string[];
    readonly PersonalGrantUserIDs?: readonly string[];
}

export interface SchedulingBookingRecord {
    readonly ID: string;
    readonly EntityName: string;
    readonly BookingSlug: string;
    readonly CoreMeetingID: string;
    readonly CalendarEventLinkID: string;
    readonly Title: string;
    readonly Description: string;
    readonly StartsAtISO: string;
    readonly EndsAtISO: string;
    readonly TimeZone: string;
    readonly LocationType: MeetingLocationType;
    readonly Location: string;
    readonly Visibility: MeetingVisibility;
    readonly MeetingType: MeetingTypeName;
    readonly OrganizerPersonID: string;
    readonly OrganizerPersonName: string;
    readonly InviteePersonID: string;
    readonly OrganizationID: string;
    readonly AudienceRoleIDs: readonly string[];
    readonly PersonalGrantUserIDs: readonly string[];
    readonly Status: 'Confirmed' | 'Rescheduled' | 'Cancelled';
    readonly DeliveryCount: number;
}

export interface CalendarEventLinkRecord {
    readonly ID: string;
    readonly EntityName: string;
    readonly SchedulingBookingID: string;
    readonly CoreMeetingID: string;
    readonly ProviderKind: CalendarProviderKind;
    readonly ProviderEventID: string;
    readonly RawICalUID: string;
    readonly NormalizedICalUID: string;
    readonly CanonicalICalUIDKey: string;
    readonly MailboxEmail: string;
}

export interface CoreMJMeetSession {
    readonly ID: string;
    readonly EntityName: string;
    readonly SchedulingBookingID: string;
    readonly CalendarEventLinkID: string;
    readonly Title: string;
    readonly Status: CoreMeetingStatus;
    readonly StartsAtISO: string;
    readonly EndsAtISO: string;
    readonly JoinURL: string;
    readonly AIMemoryEnabled: boolean;
}

export interface Stage1BookingResult {
    readonly Action: 'Created' | 'Replayed' | 'Rescheduled';
    readonly Booking: SchedulingBookingRecord;
    readonly CoreMeeting: CoreMJMeetSession;
    readonly CalendarEventLink: CalendarEventLinkRecord;
    readonly NormalizedICalUid: NormalizedICalUid;
}

export interface MeetingAgendaItemRecord {
    readonly ID: string;
    readonly MeetingID: string;
    readonly Sequence: number;
    readonly Title: string;
    readonly DurationMinutes: number;
    readonly OwnerPersonID: string;
}

export interface MeetingNoteRecord {
    readonly ID: string;
    readonly MeetingID: string;
    readonly AuthorPersonID: string;
    readonly Kind: MeetingNoteKind;
    readonly Title: string;
    readonly Body: string;
    readonly Status: MeetingNoteStatus;
    readonly Scope: MeetingNoteScope;
    readonly PublishedAtISO: string;
    readonly UpdatedAtISO: string;
    readonly AudienceRoleIDs: readonly string[];
}

export interface MeetingDecisionRecord {
    readonly ID: string;
    readonly MeetingID: string;
    readonly Title: string;
    readonly DecisionText: string;
    readonly Status: MeetingDecisionStatus;
    readonly Scope: MeetingDecisionScope;
    readonly OwnerPersonID: string;
    readonly OwnerPersonName: string;
    readonly DecidedAtISO: string;
    readonly UpdatedAtISO: string;
    readonly AudienceRoleIDs: readonly string[];
}

export interface MeetingLinkRecord {
    readonly ID: string;
    readonly MeetingID: string;
    readonly TargetEntityName: string;
    readonly TargetRecordID: string;
    readonly RelationshipLabel: string;
    readonly UpdatedAtISO: string;
    readonly AudienceRoleIDs: readonly string[];
}

export interface MeetingAttendeeRecord {
    readonly ID: string;
    readonly MeetingID: string;
    readonly PersonID: string;
    readonly Role: 'Organizer' | 'Required' | 'Optional';
    readonly ResponseStatus: AttendeeResponseStatus;
    readonly AttendanceStatus: AttendeeAttendanceStatus;
    readonly UpdatedAtISO: string;
    readonly AudienceRoleIDs: readonly string[];
}

export interface MeetingGovernanceRecord {
    readonly Kind: 'MeetingGovernance';
    readonly CorrelationMode: 'FKCorrelation';
    readonly EntityName: string;
    /** Independent PK on `Committees: Meeting Governances` (distinct from `MeetingID`). */
    readonly ID: string;
    readonly MeetingID: string;
    readonly CommitteeID: string;
    readonly QuorumRequired: number;
    readonly QuorumMet: boolean;
    readonly HasExecutiveSession: boolean;
}

export interface HuddleSessionRecord {
    readonly Kind: 'HuddleSession';
    readonly CorrelationMode: 'FKCorrelation';
    readonly EntityName: string;
    /** Independent PK on `MJ_BizApps_Planning: Huddle Sessions` (distinct from `MeetingID`). */
    readonly ID: string;
    readonly HuddleID: string;
    readonly MeetingID: string;
    readonly Cadence: 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly';
    readonly PulseAverageScore: number;
    readonly BlockersCount: number;
}

export interface SharedPkAdvisorySessionRecord {
    readonly Kind: 'SharedPkISA';
    readonly CorrelationMode: 'SharedPkISA';
    readonly EntityName: string;
    /** Shared PK (`ID === MeetingID`) for simulated Shared-PK IS-A child of `MJ_BizApps_Tasks: Meetings`. */
    readonly ID: string;
    readonly MeetingID: string;
    readonly AdvisoryTopicCode: string;
    readonly StandardsReference: string;
}

export type MeetingExtensionRecord =
    | MeetingGovernanceRecord
    | HuddleSessionRecord
    | SharedPkAdvisorySessionRecord;

export type MeetingExtensionPayload =
    | {
          readonly Kind: 'MeetingGovernance';
          readonly CommitteeID: string;
          readonly QuorumRequired: number;
          readonly QuorumMet: boolean;
          readonly HasExecutiveSession: boolean;
      }
    | {
          readonly Kind: 'HuddleSession';
          readonly HuddleID: string;
          readonly Cadence: 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly';
          readonly PulseAverageScore: number;
          readonly BlockersCount: number;
      }
    | {
          readonly Kind: 'SharedPkISA';
          readonly AdvisoryTopicCode: string;
          readonly StandardsReference: string;
      };

export interface CanonicalMeetingRecord {
    readonly ID: string;
    readonly EntityName: string;
    readonly MeetingTypeID: string;
    readonly Type: MeetingTypeName;
    readonly ExtensionEntity: string | null;
    readonly SchedulingBookingID: string | null;
    readonly CoreMeetingID: string | null;
    readonly CalendarEventLinkID: string | null;
    readonly RawICalUID: string;
    readonly NormalizedICalUID: string;
    readonly ICalUID: string;
    readonly Name: string;
    readonly Description: string;
    readonly Status: MeetingStatus;
    readonly Visibility: MeetingVisibility;
    readonly StartsAt: string;
    readonly EndsAt: string;
    readonly TimeZone: string;
    readonly LocationType: MeetingLocationType;
    readonly Location: string;
    readonly OrganizerPersonID: string;
    readonly OrganizerPerson: string;
    readonly UpdatedAtISO: string;
    readonly IsRecurringOccurrence: boolean;
    readonly AudienceRoleIDs: readonly string[];
    readonly PersonalGrantUserIDs: readonly string[];
    readonly AgendaItems: readonly MeetingAgendaItemRecord[];
    readonly Notes: readonly MeetingNoteRecord[];
    readonly Decisions: readonly MeetingDecisionRecord[];
    readonly Links: readonly MeetingLinkRecord[];
    readonly Attendees: readonly MeetingAttendeeRecord[];
    readonly ExtensionRecord: MeetingExtensionRecord | null;
}

export interface MaterializeMeetingInput {
    readonly MeetingID?: string;
    readonly SchedulingBookingID?: string | null;
    readonly CoreMeetingID?: string | null;
    readonly CalendarEventLinkID?: string | null;
    readonly ICalUID: string;
    readonly MeetingType: MeetingTypeName;
    readonly Name: string;
    readonly Description?: string;
    readonly Status?: MeetingStatus;
    readonly Visibility: MeetingVisibility;
    readonly StartsAtISO: string;
    readonly EndsAtISO: string;
    readonly TimeZone: string;
    readonly LocationType?: MeetingLocationType;
    readonly Location: string;
    readonly OrganizerPersonID: string;
    readonly OrganizerPersonName: string;
    readonly UpdatedAtISO?: string;
    readonly IsRecurringOccurrence?: boolean;
    readonly ParticipantPersonIDs?: readonly string[];
    readonly OrganizationIDs?: readonly string[];
    readonly AudienceRoleIDs: readonly string[];
    readonly PersonalGrantUserIDs?: readonly string[];
    readonly PreserveExistingTitleOnReschedule?: boolean;
}

export interface MaterializeMeetingResult {
    readonly Action: 'Created' | 'Replayed' | 'Rescheduled';
    readonly Meeting: CanonicalMeetingRecord;
    readonly CorrelatedBy:
        | 'None'
        | 'SchedulingBookingID'
        | 'CoreMeetingID'
        | 'CalendarEventLinkID'
        | 'ICalUID';
}

export interface MeetingFollowUpActionItemInput {
    readonly SourceItemKey?: string | null;
    readonly Title: string;
    readonly Description?: string | null;
    readonly AssigneePersonID: string;
    readonly DueAtISO: string;
    readonly UpdatedAtISO?: string;
    readonly Priority?: TaskPriority;
    /** Omit to default (`'Private'` for Private meetings, `'Organization'` for Standard meetings). Explicit non-Private on Private meetings is refused. */
    readonly Visibility?: TaskVisibility | null;
    readonly ApprovalStatus: FollowUpApprovalStatus;
    readonly AudienceRoleIDs?: readonly string[];
}

export interface FollowUpTaskRecord {
    readonly ID: string;
    readonly EntityName: string;
    readonly SourceMeetingID: string;
    readonly CoreMeetingID: string | null;
    readonly SourceItemKey: string | null;
    readonly Fingerprint: string;
    readonly Name: string;
    readonly Description: string | null;
    readonly Status: TaskStatus;
    readonly Priority: TaskPriority;
    readonly DueAt: string;
    readonly UpdatedAtISO: string;
    readonly AssigneePersonID: string;
    readonly Visibility: TaskVisibility;
    readonly VisibilityClamped: boolean;
    readonly AudienceRoleIDs: readonly string[];
}

export interface TaskLinkRecord {
    readonly ID: string;
    readonly EntityName: string;
    readonly TaskID: string;
    readonly TargetEntityName: string;
    readonly RecordID: string;
    readonly RecordUUID: string;
    readonly Description: string | null;
    readonly LinkRole: 'SourceMeeting' | 'RelatedOrganization' | 'RelatedPerson';
    readonly UpdatedAtISO: string;
    readonly AudienceRoleIDs: readonly string[];
}

export interface FollowUpItemOutcome {
    readonly Title: string;
    readonly Fingerprint: string | null;
    readonly TaskID: string | null;
    readonly Action: 'Created' | 'AlreadyLinked' | 'SkippedUnapproved' | 'Failed';
    readonly VisibilityClamped: boolean;
    readonly ErrorMessage?: string;
}

export interface FollowUpWriteResult {
    readonly MeetingID: string;
    readonly CreatedTasks: readonly FollowUpTaskRecord[];
    readonly AlreadyLinkedFingerprints: readonly string[];
    readonly SkippedUnapprovedTitles: readonly string[];
    readonly FailedOutcomes: readonly FollowUpItemOutcome[];
    readonly CreatedLinks: readonly TaskLinkRecord[];
    readonly ClampedPrivateCount: number;
    readonly Outcomes: readonly FollowUpItemOutcome[];
}

export interface CalendarMailboxSyncInput {
    readonly MailboxOwnerUserID: string;
    readonly MailboxEmail: string;
    readonly ProviderKind: CalendarProviderKind;
    readonly ProviderEventID: string;
    readonly RawICalUID: string;
    readonly ExternalThreadID?: string | null;
    readonly CanonicalMeetingID: string;
    readonly Subject: string;
    readonly OccurredAtISO: string;
    readonly ParticipantPersonIDs: readonly string[];
    readonly OrganizationIDs: readonly string[];
}

export interface ActivityMailboxProvenance {
    readonly MailboxOwnerUserID: string;
    readonly MailboxEmail: string;
    readonly ProviderKind: CalendarProviderKind;
    readonly ProviderEventID: string;
    readonly RawICalUID: string;
}

export interface CommonActivityRecord {
    readonly ID: string;
    readonly EntityName: string;
    readonly ActivityType: 'Meeting';
    readonly CanonicalMeetingID: string;
    readonly ExternalThreadID: string | null;
    readonly NormalizedICalUID: string;
    readonly ICalUID: string;
    readonly Subject: string;
    readonly StartedAtISO: string;
    readonly ParticipantPersonIDs: readonly string[];
    readonly OrganizationIDs: readonly string[];
    readonly MailboxProvenance: readonly ActivityMailboxProvenance[];
}

export interface ActivityProjectionResult {
    readonly Action: 'Created' | 'Deduplicated';
    readonly Activity: CommonActivityRecord;
    readonly TotalActivitiesForKey: number;
}

export interface DigestBuildUserContext {
    readonly UserID: string;
    readonly DisplayName: string;
    readonly RoleIDs: readonly string[];
}

export interface PartyMeetingsDigestOptions {
    readonly DigestTypeKey: MeetingDigestTargetKind;
    readonly TargetRecordID: string;
    readonly TargetLabel: string;
    readonly BuildUser: DigestBuildUserContext;
    readonly ReaderRoleID: string;
    readonly AsOfAtISO?: string;
    readonly DeniedEntityNames?: readonly string[];
    readonly DeniedFieldsByEntity?: Readonly<Record<string, readonly string[]>>;
    readonly ExcludedRecordIDs?: readonly string[];
}

export interface PartyMeetingsDigestEvidenceItem {
    readonly ClaimNumber: number;
    readonly EvidenceID: string;
    readonly SourceKey: 'tasks.party.meetings';
    readonly SourceEntityName: string;
    readonly SourceRecordID: string;
    readonly EvidenceLocator: string;
    readonly Title: string;
    readonly ExcerptText: string;
    readonly SourceDateISO: string | null;
    readonly ContentFingerprint: string;
    readonly Metadata: Readonly<{
        readonly Status: string | null;
        readonly Type: string | null;
        readonly SharedNoteCount: number;
        readonly DecisionCount: number;
        readonly FollowUpTaskCount: number;
    }>;
}

/** Reader-facing digest result (strictly zero privileged excluded-record IDs or leakage counts). */
export interface PartyMeetingsDigestResult {
    readonly Authorized: boolean;
    readonly SourceKey: 'tasks.party.meetings';
    readonly DigestTypeKey: MeetingDigestTargetKind;
    readonly TargetEntityName: string;
    readonly TargetRecordID: string;
    readonly TargetLabel: string;
    readonly EffectiveRoleIDs: readonly string[];
    readonly RedactedFieldCount: number;
    readonly Citations: readonly PartyMeetingsDigestEvidenceItem[];
    readonly Markdown: string;
}

export interface IcfDiscoveryCallE2EResult {
    readonly Stage1: {
        readonly InitialBooking: Stage1BookingResult;
        readonly ReplayBooking: Stage1BookingResult;
        readonly RescheduledBooking: Stage1BookingResult;
    };
    readonly Stage2: {
        readonly InitialMaterialize: MaterializeMeetingResult;
        readonly ReplayMaterialize: MaterializeMeetingResult;
        readonly RescheduleMaterialize: MaterializeMeetingResult;
        readonly CommitteeGovernanceMeeting: CanonicalMeetingRecord;
        readonly TeamHuddleMeeting: CanonicalMeetingRecord;
        readonly AdvisoryIsaMeeting: CanonicalMeetingRecord;
    };
    readonly Stage3: {
        readonly DiscoveryFollowUps: FollowUpWriteResult;
        readonly ReplayFollowUps: FollowUpWriteResult;
        readonly PrivateClampedFollowUps: FollowUpWriteResult;
        readonly PrivateWideningRefusedFollowUps: FollowUpWriteResult;
    };
    readonly Stage4: {
        readonly Mailbox1Projection: ActivityProjectionResult;
        readonly Mailbox2Projection: ActivityProjectionResult;
        readonly Mailbox3Projection: ActivityProjectionResult;
        readonly LongUidMailbox1Projection: ActivityProjectionResult;
        readonly LongUidMailbox2Projection: ActivityProjectionResult;
        readonly DistinctLongUidProjection: ActivityProjectionResult;
        readonly RecurringWeek1Projection: ActivityProjectionResult;
        readonly RecurringWeek2Projection: ActivityProjectionResult;
    };
    readonly Stage5: {
        readonly OrganizationDigest: PartyMeetingsDigestResult;
        readonly PersonDigest: PartyMeetingsDigestResult;
        readonly FlsRestrictedDigest: PartyMeetingsDigestResult;
        readonly AudienceIsolatedDigest: PartyMeetingsDigestResult;
    };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Pure Canonical Helpers (Byte-for-Byte Aligned With Sibling Common & Tasks Implementations)
// ─────────────────────────────────────────────────────────────────────────────────────────────

function normalizeUuid(raw: string): string {
    return raw.trim().toLowerCase();
}

function assertValidUuid(raw: string, fieldName: string): string {
    if (typeof raw !== 'string') {
        throw new Error(`Invalid UUID for ${fieldName}: non-string value`);
    }
    const trimmed = raw.trim();
    if (!UUID_REGEX.test(trimmed)) {
        throw new Error(`Invalid UUID for ${fieldName}: '${raw}'`);
    }
    return trimmed.toUpperCase();
}

function assertNonEmptyString(raw: string, fieldName: string): string {
    if (typeof raw !== 'string' || raw.trim().length === 0) {
        throw new Error(`${fieldName} must be a non-empty string.`);
    }
    return raw.trim();
}

const VALID_PROVIDER_KINDS: ReadonlySet<string> = new Set([
    'MicrosoftGraph',
    'GoogleCalendar',
    'CalDAV',
]);
const VALID_MEETING_VISIBILITIES: ReadonlySet<string> = new Set(['Private', 'Standard']);
const VALID_MEETING_STATUSES: ReadonlySet<string> = new Set([
    'Cancelled',
    'Completed',
    'Draft',
    'InProgress',
    'Postponed',
    'Scheduled',
]);
const VALID_LOCATION_TYPES: ReadonlySet<string> = new Set([
    'Hybrid',
    'InPerson',
    'Phone',
    'Virtual',
]);
const VALID_MEETING_TYPES: ReadonlySet<string> = new Set(
    Object.keys(DEFAULT_MEETING_TYPE_REGISTRY),
);
const VALID_TASK_PRIORITIES: ReadonlySet<string> = new Set([
    'Critical',
    'High',
    'Low',
    'Medium',
]);
const VALID_TASK_VISIBILITIES: ReadonlySet<string> = new Set([
    'Organization',
    'Private',
    'Team',
]);
const VALID_NOTE_KINDS: ReadonlySet<string> = new Set(['Decision', 'Notes', 'Summary']);
const VALID_NOTE_STATUSES: ReadonlySet<string> = new Set(['Draft', 'Final']);
const VALID_SCOPES: ReadonlySet<string> = new Set(['Private', 'Shared']);
const VALID_DECISION_STATUSES: ReadonlySet<string> = new Set([
    'Confirmed',
    'Proposed',
    'Revoked',
    'Superseded',
]);
const VALID_HUDDLE_CADENCES: ReadonlySet<string> = new Set([
    'Daily',
    'Weekly',
    'Monthly',
    'Quarterly',
]);
const VALID_APPROVAL_STATUSES: ReadonlySet<string> = new Set([
    'Approved',
    'Pending',
    'Rejected',
]);

function assertAllowedEnum<T extends string>(
    raw: string | number | boolean | null | undefined,
    allowed: ReadonlySet<string>,
    fieldName: string,
): T {
    if (typeof raw !== 'string' || !allowed.has(raw)) {
        throw new Error(`Invalid ${fieldName}: '${String(raw)}'`);
    }
    return raw as T;
}

function assertOptionalString(raw: string | null | undefined, fieldName: string): string | null {
    if (raw == null) {
        return null;
    }
    if (typeof raw !== 'string') {
        throw new Error(`${fieldName} must be a string when provided.`);
    }
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
}

function uuidsEqual(a: string | null | undefined, b: string | null | undefined): boolean {
    if (a == null || b == null) {
        return false;
    }
    return normalizeUuid(a) === normalizeUuid(b);
}

function deterministicUuid(namespace: string, key: string): string {
    const hash = createHash('sha256').update(`${namespace}\n${key}`, 'utf8').digest('hex');
    const part1 = hash.slice(0, 8);
    const part2 = hash.slice(8, 12);
    const part3 = `5${hash.slice(13, 16)}`;
    const variantByte = (parseInt(hash.slice(16, 18), 16) & 0x3f) | 0x80;
    const part4 = `${variantByte.toString(16).padStart(2, '0')}${hash.slice(18, 20)}`;
    const part5 = hash.slice(20, 32);
    return `${part1}-${part2}-${part3}-${part4}-${part5}`.toUpperCase();
}

function dedupeUuids(values: readonly string[], fieldName: string): string[] {
    if (!Array.isArray(values)) {
        throw new Error(`${fieldName} must be an array of UUIDs.`);
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of values) {
        const canonical = assertValidUuid(raw, fieldName);
        const key = canonical.toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            out.push(canonical);
        }
    }
    return out;
}

function fitSurrogateSafe(text: string, maxLen: number): string {
    if (text.length <= maxLen) {
        return text;
    }
    const cut = text.slice(0, maxLen);
    const lastCodeUnit = cut.charCodeAt(cut.length - 1);
    return lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff ? cut.slice(0, -1) : cut;
}

function formatIsoDateOnly(iso: string): string {
    return new Date(ParseStrictIsoTimestampMs(iso)).toISOString().slice(0, 10);
}

function maxIsoTimestamp(existingISO: string, incomingISO: string): string {
    return ParseStrictIsoTimestampMs(incomingISO) >= ParseStrictIsoTimestampMs(existingISO)
        ? incomingISO
        : existingISO;
}

/**
 * Byte-for-byte parity with `@mj-biz-apps/common-activity-sync`'s `ICalUIDKey` and
 * `@mj-biz-apps/tasks-entities-server`'s `NormalizeMeetingICalUID`:
 *  - Trims ASCII whitespace (`[ \t\r\n]`) and folds ASCII `A-Z` -> `a-z`
 *  - Rejects empty inputs and interior ASCII control characters
 *  - Values `<= 255` UTF-16 code units are stored verbatim
 *  - Longer values become `<surrogate-safe-head>~sha256:<64-char-hex>` fitted to 255 code units
 */
export function NormalizeICalUid(raw: string): NormalizedICalUid {
    if (typeof raw !== 'string') {
        throw new Error('ICalUID must be a string.');
    }
    const outerTrimmed = raw.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
    if (outerTrimmed.length === 0) {
        throw new Error('ICalUID must not be empty.');
    }
    if (CONTROL_CHAR_REGEX.test(outerTrimmed)) {
        throw new Error('ICalUID must not contain ASCII control characters.');
    }
    const normalized = outerTrimmed.replace(/[A-Z]/g, (c) => c.toLowerCase());
    if (normalized.length <= MAX_ICAL_UID_STORAGE_LENGTH) {
        return {
            Raw: outerTrimmed,
            Normalized: normalized,
            CanonicalKey: normalized,
            WasHashed: false,
        };
    }
    const digest = createHash('sha256').update(normalized, 'utf8').digest('hex');
    const room = MAX_ICAL_UID_STORAGE_LENGTH - HASHED_ICAL_UID_MARKER.length - digest.length;
    const head = fitSurrogateSafe(normalized, room);
    return {
        Raw: outerTrimmed,
        Normalized: normalized,
        CanonicalKey: `${head}${HASHED_ICAL_UID_MARKER}${digest}`,
        WasHashed: true,
    };
}

/**
 * Byte-for-byte parity with `@mj-biz-apps/tasks-core`'s `ComputeMeetingFollowUpFingerprint`:
 *  - When `sourceItemKey` is non-empty after trim: `sha256("source:" + sourceItemKey.trim())`
 *  - Otherwise: `sha256("title:" + trimmedTitle.toLowerCase())`
 */
export function ComputeMeetingFollowUpFingerprint(
    sourceItemKey: string | null | undefined,
    title: string,
): string {
    const trimmedTitle = assertNonEmptyString(title, 'title');
    const trimmedKey = assertOptionalString(sourceItemKey, 'sourceItemKey');
    const basis = trimmedKey != null ? `source:${trimmedKey}` : `title:${trimmedTitle.toLowerCase()}`;
    return createHash('sha256').update(basis, 'utf8').digest('hex');
}

/** Formats the exact `TaskLink.Description` provenance tag matching `BizAppsTasksMeetingFollowUpWriter`. */
export function FormatFollowUpTaskLinkDescription(fingerprintHex: string): string {
    const normalized = fingerprintHex.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(normalized)) {
        throw new Error(`Invalid SHA-256 follow-up fingerprint: '${fingerprintHex}'`);
    }
    return `Meeting follow-up action item [mj:followup-key=${normalized}]`;
}

/** Extracts `[mj:followup-key=<hex>]` from a `TaskLink.Description` string. */
export function ExtractFollowUpKeyMarker(text: string | null | undefined): string | null {
    if (text == null) {
        return null;
    }
    const match = FOLLOW_UP_KEY_MARKER_REGEX.exec(text);
    return match ? match[1].toLowerCase() : null;
}

/**
 * Mirrors MJ Core 6.3 `BaseEntity.validateSubtypeTypeRowFields()` normalization:
 *  - Trims candidate strings and treats null/blank values as unset (`Valid: true`)
 *  - Matches registered child entity names case-insensitively
 *  - Rejects any non-Shared-PK IS-A child (`ParentEntity !== 'MJ_BizApps_Tasks: Meetings'`)
 */
export function ValidateMeetingTypeExtensionEntity(extensionEntity: string | null | undefined): {
    readonly Valid: boolean;
    readonly Reason: string | null;
} {
    if (extensionEntity == null) {
        return { Valid: true, Reason: null };
    }
    const trimmed = extensionEntity.trim();
    if (trimmed.length === 0) {
        return { Valid: true, Reason: null };
    }
    const lower = trimmed.toLowerCase();
    const meta = Object.values(MEETING_EXTENSION_ENTITY_CATALOG).find(
        (entry) => entry.EntityName.toLowerCase() === lower,
    );
    if (meta == null) {
        return {
            Valid: false,
            Reason: `Unknown ExtensionEntity '${trimmed}'.`,
        };
    }
    if (meta.ParentEntity !== MEETING_SPINE_ENTITIES.TasksMeetings || meta.CorrelationMode !== 'SharedPkISA') {
        return {
            Valid: false,
            Reason: `Entity '${meta.EntityName}' is not a Shared-PK IS-A child of '${MEETING_SPINE_ENTITIES.TasksMeetings}' (ParentEntity=${String(meta.ParentEntity)}); ExtensionEntity must remain null in v7.x.`,
        };
    }
    return { Valid: true, Reason: null };
}

function computeDigestContentFingerprint(
    locator: string,
    excerpt: string,
    sourceDateISO: string | null,
): string {
    return createHash('sha256')
        .update(`${locator}\n${excerpt}\n${sourceDateISO ?? ''}`, 'utf8')
        .digest('hex');
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Deep Clone Helpers (L1: Prevent Caller Mutation of Internal Orchestrator State)
// ─────────────────────────────────────────────────────────────────────────────────────────────

function cloneBooking(booking: SchedulingBookingRecord): SchedulingBookingRecord {
    return {
        ...booking,
        AudienceRoleIDs: [...booking.AudienceRoleIDs],
        PersonalGrantUserIDs: [...booking.PersonalGrantUserIDs],
    };
}

function cloneMeeting(state: InternalMeetingState): CanonicalMeetingRecord {
    return {
        ID: state.id,
        EntityName: MEETING_SPINE_ENTITIES.TasksMeetings,
        MeetingTypeID: state.meetingTypeId,
        Type: state.type,
        ExtensionEntity: state.extensionEntity,
        SchedulingBookingID: state.schedulingBookingId,
        CoreMeetingID: state.coreMeetingId,
        CalendarEventLinkID: state.calendarEventLinkId,
        RawICalUID: state.rawICalUid,
        NormalizedICalUID: state.normalizedICalUid,
        ICalUID: state.canonicalICalUidKey,
        Name: state.name,
        Description: state.description,
        Status: state.status,
        Visibility: state.visibility,
        StartsAt: state.startsAtISO,
        EndsAt: state.endsAtISO,
        TimeZone: state.timeZone,
        LocationType: state.locationType,
        Location: state.location,
        OrganizerPersonID: state.organizerPersonId,
        OrganizerPerson: state.organizerPersonName,
        UpdatedAtISO: state.updatedAtISO,
        IsRecurringOccurrence: state.isRecurringOccurrence,
        AudienceRoleIDs: [...state.audienceRoleIds],
        PersonalGrantUserIDs: [...state.personalGrantUserIds],
        AgendaItems: state.agendaItems.map((a) => ({ ...a })),
        Notes: state.notes.map((n) => ({ ...n, AudienceRoleIDs: [...n.AudienceRoleIDs] })),
        Decisions: state.decisions.map((d) => ({ ...d, AudienceRoleIDs: [...d.AudienceRoleIDs] })),
        Links: state.links.map((l) => ({ ...l, AudienceRoleIDs: [...l.AudienceRoleIDs] })),
        Attendees: state.attendees.map((att) => ({ ...att, AudienceRoleIDs: [...att.AudienceRoleIDs] })),
        ExtensionRecord: state.extensionRecord != null ? { ...state.extensionRecord } : null,
    };
}

function cloneTask(task: FollowUpTaskRecord): FollowUpTaskRecord {
    return { ...task, AudienceRoleIDs: [...task.AudienceRoleIDs] };
}

function cloneTaskLink(link: TaskLinkRecord): TaskLinkRecord {
    return { ...link, AudienceRoleIDs: [...link.AudienceRoleIDs] };
}

function cloneActivity(state: InternalActivityState): CommonActivityRecord {
    return {
        ID: state.id,
        EntityName: MEETING_SPINE_ENTITIES.CommonActivities,
        ActivityType: 'Meeting',
        CanonicalMeetingID: state.canonicalMeetingId,
        ExternalThreadID: state.externalThreadId,
        NormalizedICalUID: state.normalizedICalUid,
        ICalUID: state.canonicalICalUidKey,
        Subject: state.subject,
        StartedAtISO: state.startedAtISO,
        ParticipantPersonIDs: [...state.participantPersonIds],
        OrganizationIDs: [...state.organizationIds],
        MailboxProvenance: state.mailboxProvenance.map((p) => ({ ...p })),
    };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Internal State Shapes
// ─────────────────────────────────────────────────────────────────────────────────────────────

interface InternalMeetingState {
    id: string;
    meetingTypeId: string;
    type: MeetingTypeName;
    extensionEntity: string | null;
    schedulingBookingId: string | null;
    coreMeetingId: string | null;
    calendarEventLinkId: string | null;
    rawICalUid: string;
    normalizedICalUid: string;
    canonicalICalUidKey: string;
    name: string;
    description: string;
    status: MeetingStatus;
    visibility: MeetingVisibility;
    startsAtISO: string;
    endsAtISO: string;
    timeZone: string;
    locationType: MeetingLocationType;
    location: string;
    organizerPersonId: string;
    organizerPersonName: string;
    updatedAtISO: string;
    /** Tracks whether `updatedAtISO` came from an explicit observation timestamp (never backdated once true, R5-M02). */
    hasExplicitObservationTimestamp: boolean;
    /** Tracks the latest explicitly supplied delivery timestamp for strict stale-replay ordering (R4-H02). */
    latestExplicitDeliveryMs: number | null;
    isRecurringOccurrence: boolean;
    audienceRoleIds: string[];
    personalGrantUserIds: string[];
    agendaItems: MeetingAgendaItemRecord[];
    notes: MeetingNoteRecord[];
    decisions: MeetingDecisionRecord[];
    links: MeetingLinkRecord[];
    attendees: MeetingAttendeeRecord[];
    extensionRecord: MeetingExtensionRecord | null;
}

interface InternalActivityState {
    id: string;
    canonicalMeetingId: string;
    externalThreadId: string | null;
    isRecurringOccurrence: boolean;
    normalizedICalUid: string;
    canonicalICalUidKey: string;
    subject: string;
    startedAtISO: string;
    participantPersonIds: string[];
    organizationIds: string[];
    mailboxProvenance: ActivityMailboxProvenance[];
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Full-Stack 5-Stage Canonical Meeting Spine Orchestrator
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Deterministic, DB-free contract-aligned simulator for all 5 stages of the MemberJunction
 * Canonical Meeting Spine. Validates all inputs atomically before mutation and returns
 * deep-cloned snapshots so callers cannot corrupt internal state.
 */
export class IcfMeetingsE2EOrchestrator {
    private readonly bookingsById = new Map<string, SchedulingBookingRecord>();
    private readonly coreMeetingsById = new Map<string, CoreMJMeetSession>();
    private readonly calendarLinksById = new Map<string, CalendarEventLinkRecord>();
    private readonly meetingsById = new Map<string, InternalMeetingState>();
    private readonly tasksById = new Map<string, FollowUpTaskRecord>();
    private readonly taskLinks: TaskLinkRecord[] = [];
    private readonly activities: InternalActivityState[] = [];
    private childSequence = 0;
    private recurringMeetingSequence = 0;

    // ── Stage 1: /book SchedulingBooking -> CalendarEventLink / MJMeet ───────────────────────

    /**
     * Confirms, replays, or reschedules a `/book` discovery call. Validates every declared field,
     * UUID array, strict calendar timestamp (comparing parsed epoch ms), RFC 5545 `ICalUID`, and
     * immutable provider/organizer/link identity atomically before mutating state.
     */
    public ConfirmSchedulingBooking(input: SchedulingBookingInput): Stage1BookingResult {
        const bookingId = assertValidUuid(input.BookingID, 'BookingID');
        const coreMeetingId = assertValidUuid(input.CoreMeetingID, 'CoreMeetingID');
        const calendarLinkId = assertValidUuid(input.CalendarEventLinkID, 'CalendarEventLinkID');
        const organizerPersonId = assertValidUuid(input.OrganizerPersonID, 'OrganizerPersonID');
        const inviteePersonId = assertValidUuid(input.InviteePersonID, 'InviteePersonID');
        const organizationId = assertValidUuid(input.OrganizationID, 'OrganizationID');

        const bookingSlug = assertNonEmptyString(input.BookingSlug, 'BookingSlug');
        const title = assertNonEmptyString(input.Title, 'Title');
        const description = assertOptionalString(input.Description, 'Description') ?? '';
        const timeZone = assertNonEmptyString(input.TimeZone, 'TimeZone');
        const location = assertNonEmptyString(input.Location, 'Location');
        const joinUrl = assertNonEmptyString(input.JoinURL, 'JoinURL');
        const organizerName = assertNonEmptyString(input.OrganizerPersonName, 'OrganizerPersonName');
        const organizerEmail = assertNonEmptyString(input.OrganizerEmail, 'OrganizerEmail').toLowerCase();
        assertNonEmptyString(input.InviteeName, 'InviteeName');
        assertNonEmptyString(input.InviteeEmail, 'InviteeEmail');
        assertNonEmptyString(input.OrganizationName, 'OrganizationName');
        const providerEventId = assertNonEmptyString(input.ProviderEventID, 'ProviderEventID');
        const providerKind = assertAllowedEnum<CalendarProviderKind>(
            input.ProviderKind,
            VALID_PROVIDER_KINDS,
            'ProviderKind',
        );
        const visibility = assertAllowedEnum<MeetingVisibility>(
            input.Visibility,
            VALID_MEETING_VISIBILITIES,
            'Visibility',
        );
        const meetingType = assertAllowedEnum<MeetingTypeName>(
            input.MeetingType,
            VALID_MEETING_TYPES,
            'MeetingType',
        );
        const locationType: MeetingLocationType =
            input.LocationType !== undefined
                ? assertAllowedEnum<MeetingLocationType>(
                      input.LocationType,
                      VALID_LOCATION_TYPES,
                      'LocationType',
                  )
                : 'Virtual';
        const hasExplicitAudience = input.AudienceRoleIDs !== undefined;
        const audienceRoleIds = hasExplicitAudience
            ? dedupeUuids(input.AudienceRoleIDs, 'AudienceRoleIDs')
            : [];
        const personalGrantUserIds = dedupeUuids(
            input.PersonalGrantUserIDs ?? [],
            'PersonalGrantUserIDs',
        );

        const startMs = ParseStrictIsoTimestampMs(input.StartsAtISO);
        const endMs = ParseStrictIsoTimestampMs(input.EndsAtISO);
        if (endMs <= startMs) {
            throw new Error(`SchedulingBooking '${bookingId}' EndsAtISO must be strictly after StartsAtISO.`);
        }
        const normUid = NormalizeICalUid(input.ICalUID);
        const bookingKey = bookingId.toLowerCase();
        const existing = this.bookingsById.get(bookingKey);

        if (existing != null) {
            if (!uuidsEqual(existing.CoreMeetingID, coreMeetingId)) {
                throw new Error(
                    `Booking '${bookingId}' already correlated to CoreMeetingID '${existing.CoreMeetingID}', cannot rebind to '${coreMeetingId}'.`,
                );
            }
            if (!uuidsEqual(existing.CalendarEventLinkID, calendarLinkId)) {
                throw new Error(
                    `Booking '${bookingId}' already correlated to CalendarEventLinkID '${existing.CalendarEventLinkID}', cannot rebind to '${calendarLinkId}'.`,
                );
            }
            if (!uuidsEqual(existing.OrganizerPersonID, organizerPersonId)) {
                throw new Error(
                    `Booking '${bookingId}' already owned by OrganizerPersonID '${existing.OrganizerPersonID}', cannot rebind to '${organizerPersonId}'.`,
                );
            }
            if (existing.MeetingType !== meetingType) {
                throw new Error(
                    `Booking '${bookingId}' already has MeetingType '${existing.MeetingType}', cannot change to '${meetingType}'.`,
                );
            }
            const existingLink = this.calendarLinksById.get(existing.CalendarEventLinkID.toLowerCase());
            const existingMeet = this.coreMeetingsById.get(coreMeetingId.toLowerCase());
            if (existingLink == null || existingMeet == null) {
                throw new Error(`Missing correlated records for booking '${bookingId}'.`);
            }
            if (existingLink.CanonicalICalUIDKey !== normUid.CanonicalKey) {
                throw new Error(
                    `Booking '${bookingId}' already correlated to ICalUID '${existingLink.NormalizedICalUID}', cannot rebind to '${normUid.Normalized}'.`,
                );
            }
            if (
                existingLink.ProviderKind !== providerKind ||
                existingLink.ProviderEventID !== providerEventId
            ) {
                throw new Error(
                    `Booking '${bookingId}' already correlated to provider event '${existingLink.ProviderKind}:${existingLink.ProviderEventID}', cannot rebind to '${providerKind}:${providerEventId}'.`,
                );
            }

            // M-08: Compare parsed instants (epoch ms) so equivalent ISO formats classify as Replayed!
            const prevStartMs = ParseStrictIsoTimestampMs(existing.StartsAtISO);
            const prevEndMs = ParseStrictIsoTimestampMs(existing.EndsAtISO);
            const scheduleChanged = prevStartMs !== startMs || prevEndMs !== endMs;

            const updatedBooking: SchedulingBookingRecord = {
                ...existing,
                Description: description || existing.Description,
                StartsAtISO: scheduleChanged ? input.StartsAtISO : existing.StartsAtISO,
                EndsAtISO: scheduleChanged ? input.EndsAtISO : existing.EndsAtISO,
                TimeZone: timeZone,
                LocationType: input.LocationType !== undefined ? locationType : existing.LocationType,
                Location: location,
                Visibility: visibility,
                // R3-H02: Distinguish omitted AudienceRoleIDs (preserve) from explicit [] (revoke)!
                AudienceRoleIDs: hasExplicitAudience ? audienceRoleIds : existing.AudienceRoleIDs,
                PersonalGrantUserIDs:
                    input.PersonalGrantUserIDs !== undefined
                        ? personalGrantUserIds
                        : existing.PersonalGrantUserIDs,
                Status: scheduleChanged ? 'Rescheduled' : existing.Status,
                DeliveryCount: existing.DeliveryCount + 1,
            };
            const updatedMeet: CoreMJMeetSession = {
                ...existingMeet,
                StartsAtISO: updatedBooking.StartsAtISO,
                EndsAtISO: updatedBooking.EndsAtISO,
            };

            this.bookingsById.set(bookingKey, updatedBooking);
            this.coreMeetingsById.set(coreMeetingId.toLowerCase(), updatedMeet);

            return {
                Action: scheduleChanged ? 'Rescheduled' : 'Replayed',
                Booking: cloneBooking(updatedBooking),
                CoreMeeting: { ...updatedMeet },
                CalendarEventLink: { ...existingLink },
                NormalizedICalUid: { ...normUid },
            };
        }

        const existingCoreOwner = this.coreMeetingsById.get(coreMeetingId.toLowerCase());
        if (existingCoreOwner != null) {
            throw new Error(
                `CoreMeetingID '${coreMeetingId}' is already owned by Booking '${existingCoreOwner.SchedulingBookingID}'.`,
            );
        }
        const existingLinkOwner = this.calendarLinksById.get(calendarLinkId.toLowerCase());
        if (existingLinkOwner != null) {
            throw new Error(
                `CalendarEventLinkID '${calendarLinkId}' is already owned by Booking '${existingLinkOwner.SchedulingBookingID}'.`,
            );
        }

        const booking: SchedulingBookingRecord = {
            ID: bookingId,
            EntityName: MEETING_SPINE_ENTITIES.SchedulingBookings,
            BookingSlug: bookingSlug,
            CoreMeetingID: coreMeetingId,
            CalendarEventLinkID: calendarLinkId,
            Title: title,
            Description: description,
            StartsAtISO: input.StartsAtISO,
            EndsAtISO: input.EndsAtISO,
            TimeZone: timeZone,
            LocationType: locationType,
            Location: location,
            Visibility: visibility,
            MeetingType: meetingType,
            OrganizerPersonID: organizerPersonId,
            OrganizerPersonName: organizerName,
            InviteePersonID: inviteePersonId,
            OrganizationID: organizationId,
            AudienceRoleIDs: audienceRoleIds,
            PersonalGrantUserIDs: personalGrantUserIds,
            Status: 'Confirmed',
            DeliveryCount: 1,
        };
        const coreMeeting: CoreMJMeetSession = {
            ID: coreMeetingId,
            EntityName: MEETING_SPINE_ENTITIES.CoreMeetings,
            SchedulingBookingID: bookingId,
            CalendarEventLinkID: calendarLinkId,
            Title: title,
            Status: 'Scheduled',
            StartsAtISO: input.StartsAtISO,
            EndsAtISO: input.EndsAtISO,
            JoinURL: joinUrl,
            AIMemoryEnabled: true,
        };
        const calendarLink: CalendarEventLinkRecord = {
            ID: calendarLinkId,
            EntityName: MEETING_SPINE_ENTITIES.CalendarEventLinks,
            SchedulingBookingID: bookingId,
            CoreMeetingID: coreMeetingId,
            ProviderKind: providerKind,
            ProviderEventID: providerEventId,
            RawICalUID: normUid.Raw,
            NormalizedICalUID: normUid.Normalized,
            CanonicalICalUIDKey: normUid.CanonicalKey,
            MailboxEmail: organizerEmail,
        };

        this.bookingsById.set(bookingKey, booking);
        this.coreMeetingsById.set(coreMeetingId.toLowerCase(), coreMeeting);
        this.calendarLinksById.set(calendarLinkId.toLowerCase(), calendarLink);

        return {
            Action: 'Created',
            Booking: cloneBooking(booking),
            CoreMeeting: { ...coreMeeting },
            CalendarEventLink: { ...calendarLink },
            NormalizedICalUid: { ...normUid },
        };
    }

    // ── Stage 2: bizapps-tasks.Meeting Canonical Spine + Correlation / IS-A Dispatch ─────────

    /**
     * Materializes or updates a canonical `MJ_BizApps_Tasks: Meetings` record with strict
     * identity-set consistency (H-04), ambiguous recurring-occurrence rejection (H-05),
     * full privacy & retained-relationship audience reconciliation (M-03), observation timestamp
     * advancement on every material change (M-02), and atomic upfront validation (M-07).
     */
    public MaterializeCanonicalMeeting(input: MaterializeMeetingInput): MaterializeMeetingResult {
        const name = assertNonEmptyString(input.Name, 'Name');
        const timeZone = assertNonEmptyString(input.TimeZone, 'TimeZone');
        const location = assertNonEmptyString(input.Location, 'Location');
        const organizerPersonId = assertValidUuid(input.OrganizerPersonID, 'OrganizerPersonID');
        const organizerPersonName = assertNonEmptyString(input.OrganizerPersonName, 'OrganizerPersonName');
        const startMs = ParseStrictIsoTimestampMs(input.StartsAtISO);
        const endMs = ParseStrictIsoTimestampMs(input.EndsAtISO);
        if (endMs <= startMs) {
            throw new Error(`Meeting '${name}' EndsAtISO must be strictly after StartsAtISO.`);
        }
        const meetingType = assertAllowedEnum<MeetingTypeName>(
            input.MeetingType,
            VALID_MEETING_TYPES,
            'MeetingType',
        );
        const visibility = assertAllowedEnum<MeetingVisibility>(
            input.Visibility,
            VALID_MEETING_VISIBILITIES,
            'Visibility',
        );
        const incomingStatus: MeetingStatus | null =
            input.Status !== undefined
                ? assertAllowedEnum<MeetingStatus>(input.Status, VALID_MEETING_STATUSES, 'Status')
                : null;
        const locationType: MeetingLocationType =
            input.LocationType !== undefined
                ? assertAllowedEnum<MeetingLocationType>(
                      input.LocationType,
                      VALID_LOCATION_TYPES,
                      'LocationType',
                  )
                : 'Virtual';
        // R5-H02: Treat both `undefined` and `null` consistently as omitted (never seed watermark from future StartsAtISO!)
        const hasExplicitUpdatedAt = input.UpdatedAtISO != null;
        const incomingUpdatedAtISO = input.UpdatedAtISO ?? input.StartsAtISO;
        const incomingUpdatedMs = ParseStrictIsoTimestampMs(incomingUpdatedAtISO);

        const normUid = NormalizeICalUid(input.ICalUID);
        const typeDef = DEFAULT_MEETING_TYPE_REGISTRY[meetingType];
        const extCheck = ValidateMeetingTypeExtensionEntity(typeDef.ExtensionEntity);
        if (!extCheck.Valid) {
            throw new Error(extCheck.Reason ?? 'Invalid MeetingType.ExtensionEntity.');
        }

        const bookingId =
            input.SchedulingBookingID != null
                ? assertValidUuid(input.SchedulingBookingID, 'SchedulingBookingID')
                : null;
        const coreMeetingId =
            input.CoreMeetingID != null ? assertValidUuid(input.CoreMeetingID, 'CoreMeetingID') : null;
        const calendarLinkId =
            input.CalendarEventLinkID != null
                ? assertValidUuid(input.CalendarEventLinkID, 'CalendarEventLinkID')
                : null;
        const explicitMeetingId =
            input.MeetingID != null ? assertValidUuid(input.MeetingID, 'MeetingID') : null;

        // R3-H01 + R5-H01 + R5-M01: Validate supplied references against recorded Stage 1 records BEFORE creation or enrichment!
        this.validateAgainstRecordedStage1({
            bookingId,
            coreMeetingId,
            calendarLinkId,
            canonicalICalKey: normUid.CanonicalKey,
            startsAtMs: startMs,
            organizerPersonId,
            meetingType,
        });

        const participantIds = dedupeUuids(input.ParticipantPersonIDs ?? [], 'ParticipantPersonIDs');
        const organizationIds = dedupeUuids(input.OrganizationIDs ?? [], 'OrganizationIDs');
        const audienceRoleIds = dedupeUuids(input.AudienceRoleIDs, 'AudienceRoleIDs');
        const personalGrantUserIds = dedupeUuids(
            input.PersonalGrantUserIDs ?? [],
            'PersonalGrantUserIDs',
        );
        const isRecurring = input.IsRecurringOccurrence === true;

        const correlation = this.correlateExistingMeeting({
            bookingId,
            coreMeetingId,
            calendarLinkId,
            canonicalICalKey: normUid.CanonicalKey,
            startsAtMs: startMs,
            isRecurring,
        });

        if (correlation.existing != null) {
            const state = correlation.existing;
            // H-04: Validate COMPLETE identity set (MeetingID, BookingID, CoreMeetingID, CalendarEventLinkID, ICalUID, Organizer, MeetingType)!
            if (explicitMeetingId != null && !uuidsEqual(explicitMeetingId, state.id)) {
                throw new Error(
                    `Correlation conflict: explicit MeetingID '${explicitMeetingId}' disagrees with correlated Meeting '${state.id}'.`,
                );
            }
            if (bookingId != null && state.schedulingBookingId != null && !uuidsEqual(state.schedulingBookingId, bookingId)) {
                throw new Error(
                    `Refusing to mutate Meeting '${state.id}': already owned by SchedulingBookingID '${state.schedulingBookingId}'.`,
                );
            }
            if (coreMeetingId != null && state.coreMeetingId != null && !uuidsEqual(state.coreMeetingId, coreMeetingId)) {
                throw new Error(
                    `Refusing to mutate Meeting '${state.id}': already bound to CoreMeetingID '${state.coreMeetingId}'.`,
                );
            }
            if (calendarLinkId != null && state.calendarEventLinkId != null && !uuidsEqual(state.calendarEventLinkId, calendarLinkId)) {
                throw new Error(
                    `Refusing to mutate Meeting '${state.id}': already bound to CalendarEventLinkID '${state.calendarEventLinkId}'.`,
                );
            }
            if (state.canonicalICalUidKey !== normUid.CanonicalKey) {
                throw new Error(
                    `Refusing to mutate Meeting '${state.id}': already bound to ICalUID '${state.normalizedICalUid}', cannot rebind to '${normUid.Normalized}'.`,
                );
            }
            if (!uuidsEqual(state.organizerPersonId, organizerPersonId)) {
                throw new Error(
                    `Refusing to mutate Meeting '${state.id}': loaded OrganizerPersonID '${state.organizerPersonId}' does not match incoming host '${organizerPersonId}'.`,
                );
            }
            if (state.type !== meetingType) {
                throw new Error(
                    `Refusing to mutate Meeting '${state.id}': existing MeetingType '${state.type}' cannot be changed to '${meetingType}'.`,
                );
            }

            // R4-H01 + R5-H01: Validate the MERGED identity set (existing + incoming) against Stage 1 BEFORE any mutation!
            this.validateAgainstRecordedStage1({
                bookingId: bookingId ?? state.schedulingBookingId,
                coreMeetingId: coreMeetingId ?? state.coreMeetingId,
                calendarLinkId: calendarLinkId ?? state.calendarEventLinkId,
                canonicalICalKey: normUid.CanonicalKey,
                startsAtMs: startMs,
                organizerPersonId,
                meetingType,
            });

            // R4-H02 + R5-H02 + R6-H02: Enforce strict delivery ordering & fail-closed privacy monotonicity:
            //  - If an explicit delivery watermark exists and the incoming call has an older explicit timestamp
            //    (or omits/nulls UpdatedAtISO), ignore stale replay without mutating state.
            //  - Even before any explicit watermark exists, an un-timestamped (null/undefined UpdatedAtISO)
            //    replay MUST NEVER relax Visibility ('Private' -> 'Standard') or widen AudienceRoleIDs!
            //  - An explicit timestamp >= watermark ALWAYS advances `latestExplicitDeliveryMs` even on unchanged payloads.
            if (state.latestExplicitDeliveryMs != null) {
                if (!hasExplicitUpdatedAt || incomingUpdatedMs < state.latestExplicitDeliveryMs) {
                    return {
                        Action: 'Replayed',
                        Meeting: cloneMeeting(state),
                        CorrelatedBy: correlation.matchedBy,
                    };
                }
            } else if (!hasExplicitUpdatedAt) {
                const relaxesVisibility = state.visibility === 'Private' && visibility !== 'Private';
                const existingRoleSet = new Set(state.audienceRoleIds.map((r) => r.toLowerCase()));
                const widensAudience = audienceRoleIds.some((r) => !existingRoleSet.has(r.toLowerCase()));
                if (relaxesVisibility || widensAudience) {
                    return {
                        Action: 'Replayed',
                        Meeting: cloneMeeting(state),
                        CorrelatedBy: correlation.matchedBy,
                    };
                }
            }
            const hadExplicitObservation = state.hasExplicitObservationTimestamp;
            if (hasExplicitUpdatedAt) {
                state.latestExplicitDeliveryMs = incomingUpdatedMs;
                state.hasExplicitObservationTimestamp = true;
            }

            const prevStartMs = ParseStrictIsoTimestampMs(state.startsAtISO);
            const prevEndMs = ParseStrictIsoTimestampMs(state.endsAtISO);
            const scheduleChanged = prevStartMs !== startMs || prevEndMs !== endMs;
            const statusChanged = incomingStatus != null && state.status !== incomingStatus;
            const visibilityChanged = state.visibility !== visibility;
            const audienceChanged =
                state.audienceRoleIds.length !== audienceRoleIds.length ||
                state.audienceRoleIds.some((r, idx) => !uuidsEqual(r, audienceRoleIds[idx]));
            const identityEnriched =
                (bookingId != null && state.schedulingBookingId == null) ||
                (coreMeetingId != null && state.coreMeetingId == null) ||
                (calendarLinkId != null && state.calendarEventLinkId == null);
            const addsNewOrgLink = organizationIds.some(
                (orgId) =>
                    !state.links.some(
                        (l) =>
                            l.TargetEntityName === MEETING_SPINE_ENTITIES.CommonOrganizations &&
                            uuidsEqual(l.TargetRecordID, orgId),
                    ),
            );
            const addsNewParticipant = participantIds.some(
                (personId) => !state.attendees.some((a) => uuidsEqual(a.PersonID, personId)),
            );

            // R3-M03 + R5-M02: Advance observation timestamp on material changes; NEVER backdate an explicit
            // observation timestamp (e.g. a later rename) while still adopting the first explicit pre-start timestamp!
            const hasMaterialChange =
                scheduleChanged ||
                statusChanged ||
                visibilityChanged ||
                audienceChanged ||
                identityEnriched ||
                addsNewOrgLink ||
                addsNewParticipant;
            const nextUpdatedAtISO = hasMaterialChange
                ? hasExplicitUpdatedAt && !hadExplicitObservation
                    ? incomingUpdatedAtISO
                    : maxIsoTimestamp(state.updatedAtISO, incomingUpdatedAtISO)
                : state.updatedAtISO;

            state.visibility = visibility;
            state.audienceRoleIds = [...audienceRoleIds];
            state.personalGrantUserIds = [...personalGrantUserIds];
            state.updatedAtISO = nextUpdatedAtISO;
            if (incomingStatus != null) {
                state.status = incomingStatus;
            }
            if (bookingId != null && state.schedulingBookingId == null) {
                state.schedulingBookingId = bookingId;
            }
            if (coreMeetingId != null && state.coreMeetingId == null) {
                state.coreMeetingId = coreMeetingId;
            }
            if (calendarLinkId != null && state.calendarEventLinkId == null) {
                state.calendarEventLinkId = calendarLinkId;
            }
            if (scheduleChanged) {
                state.startsAtISO = input.StartsAtISO;
                state.endsAtISO = input.EndsAtISO;
                state.timeZone = timeZone;
                if (input.PreserveExistingTitleOnReschedule === false) {
                    state.name = name;
                }
            }

            this.reconcileLinksAndAttendees(
                state,
                organizationIds,
                participantIds,
                audienceRoleIds,
                nextUpdatedAtISO,
            );

            return {
                Action: scheduleChanged ? 'Rescheduled' : 'Replayed',
                Meeting: cloneMeeting(state),
                CorrelatedBy: correlation.matchedBy,
            };
        }

        // H-04 + R4-M02: Recurring occurrences include a monotonic sequence so rescheduling out of a slot
        // and creating a new legitimate occurrence in that slot NEVER collides on Duplicate MeetingID!
        let seedKey = normUid.CanonicalKey;
        if (isRecurring) {
            this.recurringMeetingSequence += 1;
            seedKey = `${normUid.CanonicalKey}@${input.StartsAtISO}#${this.recurringMeetingSequence}`;
        }
        const meetingId = explicitMeetingId ?? deterministicUuid('mj-bizapps-tasks-meeting', seedKey);
        if (this.meetingsById.has(meetingId.toLowerCase())) {
            throw new Error(
                `Duplicate MeetingID '${meetingId}': refusing to overwrite existing canonical meeting.`,
            );
        }

        const state: InternalMeetingState = {
            id: meetingId,
            meetingTypeId: typeDef.ID,
            type: typeDef.Name,
            extensionEntity: typeDef.ExtensionEntity,
            schedulingBookingId: bookingId,
            coreMeetingId,
            calendarEventLinkId: calendarLinkId,
            rawICalUid: normUid.Raw,
            normalizedICalUid: normUid.Normalized,
            canonicalICalUidKey: normUid.CanonicalKey,
            name,
            description: (input.Description ?? '').trim(),
            status: incomingStatus ?? 'Scheduled',
            visibility,
            startsAtISO: input.StartsAtISO,
            endsAtISO: input.EndsAtISO,
            timeZone,
            locationType,
            location,
            organizerPersonId,
            organizerPersonName,
            updatedAtISO: incomingUpdatedAtISO,
            hasExplicitObservationTimestamp: hasExplicitUpdatedAt,
            latestExplicitDeliveryMs: hasExplicitUpdatedAt ? incomingUpdatedMs : null,
            isRecurringOccurrence: isRecurring,
            audienceRoleIds: [...audienceRoleIds],
            personalGrantUserIds: [...personalGrantUserIds],
            agendaItems: [],
            notes: [],
            decisions: [],
            links: [],
            attendees: [],
            extensionRecord: null,
        };
        this.reconcileLinksAndAttendees(
            state,
            organizationIds,
            participantIds,
            audienceRoleIds,
            incomingUpdatedAtISO,
        );

        this.meetingsById.set(meetingId.toLowerCase(), state);
        return {
            Action: 'Created',
            Meeting: cloneMeeting(state),
            CorrelatedBy: 'None',
        };
    }

    /** Updates a canonical meeting's user-curated title (`Meeting.Name`) and advances observation timestamp (M-02). */
    public RenameCanonicalMeeting(
        meetingId: string,
        newName: string,
        updatedAtISO?: string,
    ): CanonicalMeetingRecord {
        const state = this.requireMeeting(meetingId);
        const trimmed = assertNonEmptyString(newName, 'newName');
        if (updatedAtISO != null) {
            ParseStrictIsoTimestampMs(updatedAtISO);
            state.updatedAtISO = state.hasExplicitObservationTimestamp
                ? maxIsoTimestamp(state.updatedAtISO, updatedAtISO)
                : updatedAtISO;
            state.hasExplicitObservationTimestamp = true;
        }
        state.name = trimmed;
        return cloneMeeting(state);
    }

    /** Attaches an agenda item to a canonical meeting. */
    public AddAgendaItem(
        meetingId: string,
        item: {
            readonly Sequence: number;
            readonly Title: string;
            readonly DurationMinutes: number;
            readonly OwnerPersonID: string;
        },
    ): MeetingAgendaItemRecord {
        const state = this.requireMeeting(meetingId);
        const ownerPersonId = assertValidUuid(item.OwnerPersonID, 'OwnerPersonID');
        const title = assertNonEmptyString(item.Title, 'Title');
        this.childSequence += 1;
        const record: MeetingAgendaItemRecord = {
            ID: deterministicUuid('mj-meeting-agenda', `${state.id}:${this.childSequence}:${item.Sequence}:${title}`),
            MeetingID: state.id,
            Sequence: item.Sequence,
            Title: title,
            DurationMinutes: item.DurationMinutes,
            OwnerPersonID: ownerPersonId,
        };
        state.agendaItems.push(record);
        state.agendaItems.sort((a, b) => a.Sequence - b.Sequence);
        return { ...record };
    }

    /** Attaches a `Shared` or `Private` note to a canonical meeting with unique deterministic identity (L2). */
    public AddMeetingNote(
        meetingId: string,
        note: {
            readonly AuthorPersonID: string;
            readonly Kind?: MeetingNoteKind;
            readonly Title: string;
            readonly Body: string;
            readonly Status?: MeetingNoteStatus;
            readonly Scope: MeetingNoteScope;
            readonly PublishedAtISO: string;
            readonly UpdatedAtISO?: string;
            readonly AudienceRoleIDs?: readonly string[];
        },
    ): MeetingNoteRecord {
        const state = this.requireMeeting(meetingId);
        const authorPersonId = assertValidUuid(note.AuthorPersonID, 'AuthorPersonID');
        const title = assertNonEmptyString(note.Title, 'Title');
        const body = assertNonEmptyString(note.Body, 'Body');
        const kind: MeetingNoteKind =
            note.Kind !== undefined
                ? assertAllowedEnum<MeetingNoteKind>(note.Kind, VALID_NOTE_KINDS, 'note.Kind')
                : 'Notes';
        const status: MeetingNoteStatus =
            note.Status !== undefined
                ? assertAllowedEnum<MeetingNoteStatus>(note.Status, VALID_NOTE_STATUSES, 'note.Status')
                : 'Final';
        const scope = assertAllowedEnum<MeetingNoteScope>(note.Scope, VALID_SCOPES, 'note.Scope');
        ParseStrictIsoTimestampMs(note.PublishedAtISO);
        const updatedAtISO = note.UpdatedAtISO ?? note.PublishedAtISO;
        ParseStrictIsoTimestampMs(updatedAtISO);
        const audienceRoleIds = dedupeUuids(
            note.AudienceRoleIDs ?? state.audienceRoleIds,
            'AudienceRoleIDs',
        );
        this.childSequence += 1;
        const record: MeetingNoteRecord = {
            ID: deterministicUuid(
                'mj-meeting-note',
                `${state.id}:${this.childSequence}:${authorPersonId}:${note.PublishedAtISO}:${scope}:${title}`,
            ),
            MeetingID: state.id,
            AuthorPersonID: authorPersonId,
            Kind: kind,
            Title: title,
            Body: body,
            Status: status,
            Scope: scope,
            PublishedAtISO: note.PublishedAtISO,
            UpdatedAtISO: updatedAtISO,
            AudienceRoleIDs: audienceRoleIds,
        };
        state.notes.push(record);
        return { ...record, AudienceRoleIDs: [...record.AudienceRoleIDs] };
    }

    /** Attaches a decision with explicit `Scope` (`Shared` | `Private`) and `Status`. */
    public AddMeetingDecision(
        meetingId: string,
        decision: {
            readonly Title: string;
            readonly DecisionText: string;
            readonly Status: MeetingDecisionStatus;
            readonly Scope: MeetingDecisionScope;
            readonly OwnerPersonID: string;
            readonly OwnerPersonName: string;
            readonly DecidedAtISO: string;
            readonly UpdatedAtISO?: string;
            readonly AudienceRoleIDs?: readonly string[];
        },
    ): MeetingDecisionRecord {
        const state = this.requireMeeting(meetingId);
        const ownerPersonId = assertValidUuid(decision.OwnerPersonID, 'OwnerPersonID');
        const ownerPersonName = assertNonEmptyString(decision.OwnerPersonName, 'OwnerPersonName');
        const title = assertNonEmptyString(decision.Title, 'Title');
        const text = assertNonEmptyString(decision.DecisionText, 'DecisionText');
        const status = assertAllowedEnum<MeetingDecisionStatus>(
            decision.Status,
            VALID_DECISION_STATUSES,
            'decision.Status',
        );
        const scope = assertAllowedEnum<MeetingDecisionScope>(
            decision.Scope,
            VALID_SCOPES,
            'decision.Scope',
        );
        ParseStrictIsoTimestampMs(decision.DecidedAtISO);
        const updatedAtISO = decision.UpdatedAtISO ?? decision.DecidedAtISO;
        ParseStrictIsoTimestampMs(updatedAtISO);
        const audienceRoleIds = dedupeUuids(
            decision.AudienceRoleIDs ?? state.audienceRoleIds,
            'AudienceRoleIDs',
        );
        this.childSequence += 1;
        const record: MeetingDecisionRecord = {
            ID: deterministicUuid(
                'mj-meeting-decision',
                `${state.id}:${this.childSequence}:${ownerPersonId}:${decision.DecidedAtISO}:${scope}:${status}:${title}`,
            ),
            MeetingID: state.id,
            Title: title,
            DecisionText: text,
            Status: status,
            Scope: scope,
            OwnerPersonID: ownerPersonId,
            OwnerPersonName: ownerPersonName,
            DecidedAtISO: decision.DecidedAtISO,
            UpdatedAtISO: updatedAtISO,
            AudienceRoleIDs: audienceRoleIds,
        };
        state.decisions.push(record);
        return { ...record, AudienceRoleIDs: [...record.AudienceRoleIDs] };
    }

    /**
     * Establishes (or idempotently replays) the 1:1 domain extension matching `MeetingType` (H3 + M-04):
     *  - Rejects conflicting committee/huddle reassignment on an already-correlated meeting!
     */
    public CorrelateMeetingExtension(
        meetingId: string,
        payload: MeetingExtensionPayload,
    ): MeetingExtensionRecord {
        const state = this.requireMeeting(meetingId);
        const typeDef = DEFAULT_MEETING_TYPE_REGISTRY[state.type];
        if (typeDef.CorrelationMode === 'None') {
            throw new Error(
                `Meeting '${state.id}' has MeetingType '${state.type}' which declares no domain extension.`,
            );
        }

        if (payload.Kind === 'MeetingGovernance') {
            if (typeDef.CorrelatedEntity !== MEETING_SPINE_ENTITIES.CommitteeMeetingGovernance) {
                throw new Error(
                    `Extension mismatch for Meeting '${state.id}': MeetingType '${state.type}' cannot correlate to '${MEETING_SPINE_ENTITIES.CommitteeMeetingGovernance}'.`,
                );
            }
            const committeeId = assertValidUuid(payload.CommitteeID, 'CommitteeID');
            if (state.extensionRecord != null) {
                if (
                    state.extensionRecord.Kind === 'MeetingGovernance' &&
                    uuidsEqual(state.extensionRecord.CommitteeID, committeeId)
                ) {
                    return { ...state.extensionRecord };
                }
                throw new Error(
                    `Refusing to reassign Meeting '${state.id}' governance correlation: already bound to '${state.extensionRecord.Kind === 'MeetingGovernance' ? state.extensionRecord.CommitteeID : state.extensionRecord.EntityName}'.`,
                );
            }
            const record: MeetingGovernanceRecord = {
                Kind: 'MeetingGovernance',
                CorrelationMode: 'FKCorrelation',
                EntityName: MEETING_SPINE_ENTITIES.CommitteeMeetingGovernance,
                ID: deterministicUuid('mj-committee-meeting-governance', `${state.id}:${committeeId}`),
                MeetingID: state.id,
                CommitteeID: committeeId,
                QuorumRequired: payload.QuorumRequired,
                QuorumMet: payload.QuorumMet,
                HasExecutiveSession: payload.HasExecutiveSession,
            };
            state.extensionRecord = record;
            return { ...record };
        }

        if (payload.Kind === 'HuddleSession') {
            if (typeDef.CorrelatedEntity !== MEETING_SPINE_ENTITIES.PlanningHuddleSession) {
                throw new Error(
                    `Extension mismatch for Meeting '${state.id}': MeetingType '${state.type}' cannot correlate to '${MEETING_SPINE_ENTITIES.PlanningHuddleSession}'.`,
                );
            }
            const huddleId = assertValidUuid(payload.HuddleID, 'HuddleID');
            const cadence = assertAllowedEnum<HuddleSessionRecord['Cadence']>(
                payload.Cadence,
                VALID_HUDDLE_CADENCES,
                'Cadence',
            );
            if (state.extensionRecord != null) {
                if (
                    state.extensionRecord.Kind === 'HuddleSession' &&
                    uuidsEqual(state.extensionRecord.HuddleID, huddleId)
                ) {
                    return { ...state.extensionRecord };
                }
                throw new Error(
                    `Refusing to reassign Meeting '${state.id}' huddle correlation: already bound to '${state.extensionRecord.Kind === 'HuddleSession' ? state.extensionRecord.HuddleID : state.extensionRecord.EntityName}'.`,
                );
            }
            const record: HuddleSessionRecord = {
                Kind: 'HuddleSession',
                CorrelationMode: 'FKCorrelation',
                EntityName: MEETING_SPINE_ENTITIES.PlanningHuddleSession,
                ID: deterministicUuid('mj-planning-huddle-session', `${state.id}:${huddleId}`),
                HuddleID: huddleId,
                MeetingID: state.id,
                Cadence: cadence,
                PulseAverageScore: payload.PulseAverageScore,
                BlockersCount: payload.BlockersCount,
            };
            state.extensionRecord = record;
            return { ...record };
        }

        if (payload.Kind !== 'SharedPkISA') {
            throw new Error(`Invalid extension Kind: '${String((payload as { Kind?: string }).Kind)}'`);
        }

        // Simulated registered Shared-PK IS-A dispatch where MeetingType.ExtensionEntity is non-null
        if (typeDef.CorrelationMode !== 'SharedPkISA' || typeDef.ExtensionEntity == null) {
            throw new Error(
                `Extension mismatch for Meeting '${state.id}': MeetingType '${state.type}' does not declare a Shared-PK IS-A ExtensionEntity.`,
            );
        }
        const topicCode = assertNonEmptyString(payload.AdvisoryTopicCode, 'AdvisoryTopicCode');
        const standardsRef = assertNonEmptyString(payload.StandardsReference, 'StandardsReference');
        if (state.extensionRecord != null) {
            if (
                state.extensionRecord.Kind === 'SharedPkISA' &&
                state.extensionRecord.AdvisoryTopicCode === topicCode
            ) {
                return { ...state.extensionRecord };
            }
            throw new Error(
                `Refusing to reassign Meeting '${state.id}' Shared-PK IS-A extension.`,
            );
        }
        const record: SharedPkAdvisorySessionRecord = {
            Kind: 'SharedPkISA',
            CorrelationMode: 'SharedPkISA',
            EntityName: typeDef.ExtensionEntity,
            ID: state.id,
            MeetingID: state.id,
            AdvisoryTopicCode: topicCode,
            StandardsReference: standardsRef,
        };
        state.extensionRecord = record;
        return { ...record };
    }

    // ── Stage 3: BizAppsTasksMeetingFollowUpWriter Contract ──────────────────────────────────

    /**
     * Materializes approved MJ Meet AI Memory action items into `MJ_BizApps_Tasks: Tasks` +
     * `MJ_BizApps_Tasks: Task Links` matching `BizAppsTasksMeetingFollowUpWriter`.
     * Validates and normalizes EVERY consumed field (including `Description` and `SourceItemKey`)
     * upfront before persisting any task or link (M-05).
     */
    public WriteFollowUpActionItems(
        meetingId: string,
        items: readonly MeetingFollowUpActionItemInput[],
    ): FollowUpWriteResult {
        const state = this.requireMeeting(meetingId);
        const meetingIsPrivate = state.visibility !== 'Standard';

        // Phase 1: Validate dense array & normalize ALL fields/enums upfront before any mutation (R3-M04)
        if (!Array.isArray(items)) {
            throw new Error('items must be an array of follow-up action items.');
        }
        const validated: Array<{
            readonly approvalStatus: FollowUpApprovalStatus;
            readonly requestedVisibility: TaskVisibility | null;
            readonly priority: TaskPriority;
            readonly dueAtISO: string;
            readonly trimmedTitle: string;
            readonly description: string | null;
            readonly sourceItemKey: string | null;
            readonly assigneePersonId: string;
            readonly updatedAtISO: string;
            readonly audienceRoleIds: string[];
            readonly fingerprint: string;
        }> = [];
        for (let i = 0; i < items.length; i += 1) {
            if (!(i in items) || items[i] == null || typeof items[i] !== 'object') {
                throw new Error(`Follow-up item at index ${i} must be a non-null object.`);
            }
            const item = items[i];
            const trimmedTitle = assertNonEmptyString(item.Title, `items[${i}].Title`);
            const description = assertOptionalString(item.Description, `items[${i}].Description`);
            const sourceItemKey = assertOptionalString(item.SourceItemKey, `items[${i}].SourceItemKey`);
            const assigneePersonId = assertValidUuid(item.AssigneePersonID, `items[${i}].AssigneePersonID`);
            ParseStrictIsoTimestampMs(item.DueAtISO);
            const updatedAtISO = item.UpdatedAtISO ?? state.updatedAtISO;
            ParseStrictIsoTimestampMs(updatedAtISO);
            const approvalStatus = assertAllowedEnum<FollowUpApprovalStatus>(
                item.ApprovalStatus,
                VALID_APPROVAL_STATUSES,
                `items[${i}].ApprovalStatus`,
            );
            const priority: TaskPriority =
                item.Priority !== undefined
                    ? assertAllowedEnum<TaskPriority>(
                          item.Priority,
                          VALID_TASK_PRIORITIES,
                          `items[${i}].Priority`,
                      )
                    : 'Medium';
            const requestedVisibility: TaskVisibility | null =
                item.Visibility != null
                    ? assertAllowedEnum<TaskVisibility>(
                          item.Visibility,
                          VALID_TASK_VISIBILITIES,
                          `items[${i}].Visibility`,
                      )
                    : null;
            const audienceRoleIds = dedupeUuids(
                item.AudienceRoleIDs ?? state.audienceRoleIds,
                `items[${i}].AudienceRoleIDs`,
            );
            const fingerprint = ComputeMeetingFollowUpFingerprint(sourceItemKey, trimmedTitle);
            validated.push({
                approvalStatus,
                requestedVisibility,
                priority,
                dueAtISO: item.DueAtISO,
                trimmedTitle,
                description,
                sourceItemKey,
                assigneePersonId,
                updatedAtISO,
                audienceRoleIds,
                fingerprint,
            });
        }

        // Build persisted meeting-link provenance index directly from `this.taskLinks` (H6)
        const existingByFingerprint = new Map<string, FollowUpTaskRecord>();
        for (const link of this.taskLinks) {
            if (
                link.TargetEntityName === MEETING_SPINE_ENTITIES.TasksMeetings &&
                uuidsEqual(link.RecordID, state.id)
            ) {
                const fp = ExtractFollowUpKeyMarker(link.Description);
                if (fp != null) {
                    const task = this.tasksById.get(link.TaskID.toLowerCase());
                    if (task != null) {
                        existingByFingerprint.set(fp, task);
                    }
                }
            }
        }

        const createdTasks: FollowUpTaskRecord[] = [];
        const alreadyLinkedFingerprints: string[] = [];
        const skippedUnapprovedTitles: string[] = [];
        const failedOutcomes: FollowUpItemOutcome[] = [];
        const createdLinks: TaskLinkRecord[] = [];
        const outcomes: FollowUpItemOutcome[] = [];
        let clampedPrivateCount = 0;

        for (const entry of validated) {
            const {
                approvalStatus,
                requestedVisibility,
                priority,
                dueAtISO,
                trimmedTitle,
                description,
                sourceItemKey,
                assigneePersonId,
                updatedAtISO,
                audienceRoleIds,
                fingerprint,
            } = entry;
            if (approvalStatus !== 'Approved') {
                skippedUnapprovedTitles.push(trimmedTitle);
                outcomes.push({
                    Title: trimmedTitle,
                    Fingerprint: null,
                    TaskID: null,
                    Action: 'SkippedUnapproved',
                    VisibilityClamped: false,
                });
                continue;
            }

            if (meetingIsPrivate && requestedVisibility != null && requestedVisibility !== 'Private') {
                const failOutcome: FollowUpItemOutcome = {
                    Title: trimmedTitle,
                    Fingerprint: fingerprint,
                    TaskID: null,
                    Action: 'Failed',
                    VisibilityClamped: false,
                    ErrorMessage: `Refusing to create non-Private (${requestedVisibility}) follow-up task from a Private meeting.`,
                };
                failedOutcomes.push(failOutcome);
                outcomes.push(failOutcome);
                continue;
            }

            const existingTask = existingByFingerprint.get(fingerprint);
            if (existingTask != null) {
                if (meetingIsPrivate && existingTask.Visibility !== 'Private') {
                    const failOutcome: FollowUpItemOutcome = {
                        Title: trimmedTitle,
                        Fingerprint: fingerprint,
                        TaskID: existingTask.ID,
                        Action: 'Failed',
                        VisibilityClamped: false,
                        ErrorMessage: `Refusing to mutate non-Private existing follow-up Task ${existingTask.ID} for a Private meeting.`,
                    };
                    failedOutcomes.push(failOutcome);
                    outcomes.push(failOutcome);
                    continue;
                }
                alreadyLinkedFingerprints.push(fingerprint);
                outcomes.push({
                    Title: trimmedTitle,
                    Fingerprint: fingerprint,
                    TaskID: existingTask.ID,
                    Action: 'AlreadyLinked',
                    VisibilityClamped: false,
                });
                continue;
            }

            const effectiveVisibility: TaskVisibility = meetingIsPrivate
                ? 'Private'
                : (requestedVisibility ?? 'Organization');
            const visibilityClamped = meetingIsPrivate && requestedVisibility == null;
            if (visibilityClamped) {
                clampedPrivateCount += 1;
            }

            const taskId = deterministicUuid('mj-followup-task', `${state.id}:${fingerprint}`);
            const task: FollowUpTaskRecord = {
                ID: taskId,
                EntityName: MEETING_SPINE_ENTITIES.Tasks,
                SourceMeetingID: state.id,
                CoreMeetingID: state.coreMeetingId,
                SourceItemKey: sourceItemKey,
                Fingerprint: fingerprint,
                Name: trimmedTitle,
                Description: description,
                Status: 'Open',
                Priority: priority,
                DueAt: dueAtISO,
                UpdatedAtISO: updatedAtISO,
                AssigneePersonID: assigneePersonId,
                Visibility: effectiveVisibility,
                VisibilityClamped: visibilityClamped,
                AudienceRoleIDs: audienceRoleIds,
            };

            this.tasksById.set(taskId.toLowerCase(), task);
            existingByFingerprint.set(fingerprint, task);
            createdTasks.push(cloneTask(task));

            const meetingLink: TaskLinkRecord = {
                ID: deterministicUuid('mj-task-link', `${taskId}:meeting:${state.id}`),
                EntityName: MEETING_SPINE_ENTITIES.TaskLinks,
                TaskID: taskId,
                TargetEntityName: MEETING_SPINE_ENTITIES.TasksMeetings,
                RecordID: state.id,
                RecordUUID: state.id,
                Description: FormatFollowUpTaskLinkDescription(fingerprint),
                LinkRole: 'SourceMeeting',
                UpdatedAtISO: updatedAtISO,
                AudienceRoleIDs: audienceRoleIds,
            };
            this.taskLinks.push(meetingLink);
            createdLinks.push(cloneTaskLink(meetingLink));

            const relatedOrgLinks = state.links
                .filter((l) => l.TargetEntityName === MEETING_SPINE_ENTITIES.CommonOrganizations)
                .map((l) => ({
                    ID: deterministicUuid('mj-task-link', `${taskId}:org:${l.TargetRecordID}`),
                    EntityName: MEETING_SPINE_ENTITIES.TaskLinks,
                    TaskID: taskId,
                    TargetEntityName: MEETING_SPINE_ENTITIES.CommonOrganizations,
                    RecordID: l.TargetRecordID,
                    RecordUUID: l.TargetRecordID,
                    Description: null,
                    LinkRole: 'RelatedOrganization' as const,
                    UpdatedAtISO: updatedAtISO,
                    AudienceRoleIDs: audienceRoleIds,
                }));
            const relatedPersonLinks = state.attendees.map((att) => ({
                ID: deterministicUuid('mj-task-link', `${taskId}:person:${att.PersonID}`),
                EntityName: MEETING_SPINE_ENTITIES.TaskLinks,
                TaskID: taskId,
                TargetEntityName: MEETING_SPINE_ENTITIES.CommonPeople,
                RecordID: att.PersonID,
                RecordUUID: att.PersonID,
                Description: null,
                LinkRole: 'RelatedPerson' as const,
                UpdatedAtISO: updatedAtISO,
                AudienceRoleIDs: audienceRoleIds,
            }));
            for (const link of [...relatedOrgLinks, ...relatedPersonLinks]) {
                this.taskLinks.push(link);
                createdLinks.push(cloneTaskLink(link));
            }

            outcomes.push({
                Title: trimmedTitle,
                Fingerprint: fingerprint,
                TaskID: taskId,
                Action: 'Created',
                VisibilityClamped: visibilityClamped,
            });
        }

        return {
            MeetingID: state.id,
            CreatedTasks: createdTasks,
            AlreadyLinkedFingerprints: alreadyLinkedFingerprints,
            SkippedUnapprovedTitles: skippedUnapprovedTitles,
            FailedOutcomes: failedOutcomes,
            CreatedLinks: createdLinks,
            ClampedPrivateCount: clampedPrivateCount,
            Outcomes: outcomes,
        };
    }

    // ── Stage 4: ICalUID-Deduped bizapps-common.Activity CRM Timeline ────────────────────────

    /**
     * Projects a synced mailbox calendar event onto `MJ_BizApps_Common: Activities`, matching
     * `bizapps-common`'s exact deduplication precedence:
     *  1. Exact `(ProviderKind, ProviderEventID)` match (so rescheduled recurring events keeping
     *     their provider event ID update the existing Activity rather than duplicating — M-07)
     *  2. Cross-mailbox `ICalUID` match (`ICalUIDKey`) respecting `±60s` recurring occurrence
     *     tolerance (`ICAL_OCCURRENCE_TOLERANCE_MS`) and rejecting ambiguous multi-occurrence matches
     * Validates canonical meeting existence and all inputs atomically before mutation.
     */
    public ProjectMailboxCalendarToActivity(input: CalendarMailboxSyncInput): ActivityProjectionResult {
        const mailboxOwnerUserId = assertValidUuid(input.MailboxOwnerUserID, 'MailboxOwnerUserID');
        const canonicalMeeting = this.requireMeeting(input.CanonicalMeetingID);
        const providerKind = assertAllowedEnum<CalendarProviderKind>(
            input.ProviderKind,
            VALID_PROVIDER_KINDS,
            'ProviderKind',
        );
        const mailboxEmail = assertNonEmptyString(input.MailboxEmail, 'MailboxEmail').toLowerCase();
        const providerEventId = assertNonEmptyString(input.ProviderEventID, 'ProviderEventID');
        const subject = assertNonEmptyString(input.Subject, 'Subject');
        const occurredAtMs = ParseStrictIsoTimestampMs(input.OccurredAtISO);
        const normUid = NormalizeICalUid(input.RawICalUID);
        const externalThreadId = assertOptionalString(input.ExternalThreadID, 'ExternalThreadID');
        const participantIds = dedupeUuids(input.ParticipantPersonIDs, 'ParticipantPersonIDs');
        const organizationIds = dedupeUuids(input.OrganizationIDs, 'OrganizationIDs');

        // R3-M06: Validate incoming ICalUID agrees with the referenced CanonicalMeeting's ICalUID!
        if (canonicalMeeting.canonicalICalUidKey !== normUid.CanonicalKey) {
            throw new Error(
                `Calendar identity mismatch: incoming ICalUID '${normUid.Normalized}' disagrees with canonical Meeting '${canonicalMeeting.id}' ICalUID '${canonicalMeeting.normalizedICalUid}'.`,
            );
        }

        // R4-M03 + R4-M04 + R6-M01: Check recurrence on EITHER existing or incoming side and compare
        // legacy bare-ICalUID provider event IDs exclusively against CanonicalKey (matching Common writer.ts)!
        const isRecurring = externalThreadId != null || canonicalMeeting.isRecurringOccurrence;
        const providerIdNorm = providerEventId.trim().toLowerCase();

        // Step 1: Exact (ProviderKind, ProviderEventID) precedence, respecting legacy bare-ICalUID occurrence window
        const byProviderEvent = this.activities.find((candidate) => {
            const matchesEvent = candidate.mailboxProvenance.some(
                (p) => p.ProviderKind === providerKind && p.ProviderEventID === providerEventId,
            );
            if (!matchesEvent) {
                return false;
            }
            const recurringEitherSide = candidate.isRecurringOccurrence || isRecurring;
            // R6-M01: Compare providerEventId exclusively against CanonicalKey (`ICalUIDKey`), matching Common writer.ts:135-145!
            const isLegacyBareICal = recurringEitherSide && providerIdNorm === normUid.CanonicalKey;
            if (isLegacyBareICal) {
                const candidateMs = ParseStrictIsoTimestampMs(candidate.startedAtISO);
                return Math.abs(candidateMs - occurredAtMs) <= ICAL_OCCURRENCE_TOLERANCE_MS;
            }
            return true;
        });

        let existing: InternalActivityState | null = byProviderEvent ?? null;
        if (existing != null && existing.canonicalICalUidKey !== normUid.CanonicalKey) {
            throw new Error(
                `Provider event '${providerKind}:${providerEventId}' already bound to ICalUID '${existing.normalizedICalUid}', refusing mismatched ICalUID '${normUid.Normalized}'.`,
            );
        }
        if (existing == null) {
            // Step 2: Cross-mailbox ICalUID match respecting ±60s occurrence tolerance (reject ambiguity!)
            const iCalMatches = this.activities.filter((candidate) => {
                if (candidate.canonicalICalUidKey !== normUid.CanonicalKey) {
                    return false;
                }
                const isRecurringMatch = candidate.isRecurringOccurrence || isRecurring;
                if (isRecurringMatch) {
                    const candidateMs = ParseStrictIsoTimestampMs(candidate.startedAtISO);
                    return Math.abs(candidateMs - occurredAtMs) <= ICAL_OCCURRENCE_TOLERANCE_MS;
                }
                return true;
            });
            if (iCalMatches.length > 1) {
                throw new Error(
                    `Ambiguous Activity ICalUID deduplication for '${normUid.CanonicalKey}': ${iCalMatches.length} recurring occurrences matched within ±${ICAL_OCCURRENCE_TOLERANCE_MS}ms.`,
                );
            }
            existing = iCalMatches[0] ?? null;
        }

        const provenanceEntry: ActivityMailboxProvenance = {
            MailboxOwnerUserID: mailboxOwnerUserId,
            MailboxEmail: mailboxEmail,
            ProviderKind: providerKind,
            ProviderEventID: providerEventId,
            RawICalUID: normUid.Raw,
        };

        if (existing != null) {
            if (!uuidsEqual(existing.canonicalMeetingId, canonicalMeeting.id)) {
                throw new Error(
                    `Activity deduplication conflict for ICalUID '${normUid.CanonicalKey}': existing Activity '${existing.id}' is bound to Meeting '${existing.canonicalMeetingId}', refusing to merge distinct Meeting '${canonicalMeeting.id}'.`,
                );
            }
            if (byProviderEvent != null) {
                existing.startedAtISO = input.OccurredAtISO;
                existing.subject = subject;
            }
            this.mergeUniqueInto(existing.participantPersonIds, participantIds);
            this.mergeUniqueInto(existing.organizationIds, organizationIds);
            const alreadyRecorded = existing.mailboxProvenance.some(
                (p) =>
                    p.MailboxEmail === mailboxEmail &&
                    p.ProviderEventID === providerEventId &&
                    p.ProviderKind === providerKind,
            );
            if (!alreadyRecorded) {
                existing.mailboxProvenance.push(provenanceEntry);
            }
            return {
                Action: 'Deduplicated',
                Activity: cloneActivity(existing),
                TotalActivitiesForKey: this.countActivitiesForKey(normUid.CanonicalKey),
            };
        }

        // R3-M05 + R4-M03: Include stable canonicalMeeting.id for ANY recurring occurrence Activity ID!
        const activitySeed = isRecurring
            ? `${normUid.CanonicalKey}:${canonicalMeeting.id}`
            : normUid.CanonicalKey;
        const createdId = deterministicUuid('mj-common-activity-ical', activitySeed);
        if (this.activities.some((a) => uuidsEqual(a.id, createdId))) {
            throw new Error(`Duplicate Activity ID '${createdId}' generated for ICalUID '${normUid.CanonicalKey}'.`);
        }
        const created: InternalActivityState = {
            id: createdId,
            canonicalMeetingId: canonicalMeeting.id,
            externalThreadId,
            isRecurringOccurrence: isRecurring,
            normalizedICalUid: normUid.Normalized,
            canonicalICalUidKey: normUid.CanonicalKey,
            subject,
            startedAtISO: input.OccurredAtISO,
            participantPersonIds: [...participantIds],
            organizationIds: [...organizationIds],
            mailboxProvenance: [provenanceEntry],
        };
        this.activities.push(created);

        return {
            Action: 'Created',
            Activity: cloneActivity(created),
            TotalActivitiesForKey: this.countActivitiesForKey(normUid.CanonicalKey),
        };
    }

    // ── Stage 5: tasks.party.meetings Record Digest Contribution & 7-Entity Security ─────────

    /**
     * Evaluates `tasks.party.meetings` into `common.organization.profile` or
     * `common.person.professional`, enforcing full 7-entity field-level projection (H-02) and
     * canonical target-label redaction (`Organizations.Name` / `People.DisplayName`, H-03):
     *  - Projects canonical fields BEFORE extracting join keys or rendering text across ALL 7
     *    entities (`Meetings`, `Meeting Links`, `Meeting Attendees`, `Meeting Notes`,
     *    `Meeting Decisions`, `Task Links`, `Tasks`)
     *  - `Builder ∩ ReaderRoleID` audience isolation (personal grants never broaden role digests)
     *  - Excludes `Draft` meetings, `Private` meetings, `Scope='Private'` notes (matching
     *    `bizapps-tasks`'s provider scope filter), non-`Shared` or non-`Confirmed` decisions, and
     *    `Private` follow-up tasks
     *  - Redacts `TargetRecordID` and `TargetLabel` on EVERY unauthorized branch and never emits
     *    excluded record IDs or counts on the reader-facing digest result
     */
    public EvaluatePartyMeetingsDigest(options: PartyMeetingsDigestOptions): PartyMeetingsDigestResult {
        const targetRecordId = assertValidUuid(options.TargetRecordID, 'TargetRecordID');
        const readerRoleId = assertValidUuid(options.ReaderRoleID, 'ReaderRoleID');
        const builderRoleIds = dedupeUuids(options.BuildUser.RoleIDs, 'BuildUser.RoleIDs');
        const targetEntityName =
            options.DigestTypeKey === 'common.organization.profile'
                ? MEETING_SPINE_ENTITIES.CommonOrganizations
                : MEETING_SPINE_ENTITIES.CommonPeople;

        const deniedEntities = new Set(
            (options.DeniedEntityNames ?? []).map((e) => e.trim().toLowerCase()),
        );
        const excludedRecords = new Set(
            (options.ExcludedRecordIDs ?? []).map((id) => assertValidUuid(id, 'ExcludedRecordIDs').toLowerCase()),
        );
        const asOfMs =
            options.AsOfAtISO != null ? ParseStrictIsoTimestampMs(options.AsOfAtISO) : Number.POSITIVE_INFINITY;
        const deniedFieldsMap = this.buildDeniedFieldsMap(options.DeniedFieldsByEntity);

        const effectiveRoleIds = builderRoleIds.filter((r) => uuidsEqual(r, readerRoleId));
        const targetEntityDenied = deniedEntities.has(targetEntityName.toLowerCase());
        const targetRecordExcluded = excludedRecords.has(targetRecordId.toLowerCase());
        const meetingsEntityDenied = deniedEntities.has(MEETING_SPINE_ENTITIES.TasksMeetings.toLowerCase());

        if (targetEntityDenied || targetRecordExcluded || meetingsEntityDenied || effectiveRoleIds.length === 0) {
            return {
                Authorized: false,
                SourceKey: 'tasks.party.meetings',
                DigestTypeKey: options.DigestTypeKey,
                TargetEntityName: targetEntityName,
                TargetRecordID: '[Redacted]',
                TargetLabel: '[Redacted]',
                EffectiveRoleIDs: effectiveRoleIds,
                RedactedFieldCount: 0,
                Citations: [],
                Markdown: '# Access Denied\n\n> *Insufficient authorization or role intersection for tasks.party.meetings.*\n',
            };
        }

        // H-03: Canonical entity-name field by target entity (`Organizations.Name`, `People.DisplayName`)
        const targetDeniedFields = deniedFieldsMap.get(targetEntityName.toLowerCase());
        const targetNameFieldDenied =
            targetEntityName === MEETING_SPINE_ENTITIES.CommonOrganizations
                ? Boolean(targetDeniedFields?.has('name'))
                : Boolean(targetDeniedFields?.has('displayname'));
        const safeTargetLabel = targetNameFieldDenied ? '[Redacted]' : options.TargetLabel;

        const hasRoleAccess = (audienceRoles: readonly string[]): boolean =>
            audienceRoles.some((roleId) => effectiveRoleIds.some((eff) => uuidsEqual(roleId, eff)));

        let redactedFieldCount = 0;
        const projectFieldsWithCounter = (
            entityName: string,
            rawFields: Readonly<Record<string, string | null>>,
            counter: { redacted: number },
        ): Record<string, string> => {
            const denied = deniedFieldsMap.get(entityName.toLowerCase());
            const out: Record<string, string> = {};
            for (const [k, v] of Object.entries(rawFields)) {
                if (v == null || v.trim().length === 0) {
                    continue;
                }
                if (denied?.has(k.trim().toLowerCase())) {
                    counter.redacted += 1;
                    continue;
                }
                out[k] = v.trim();
            }
            return out;
        };

        const linksEntityAllowed = !deniedEntities.has(MEETING_SPINE_ENTITIES.MeetingLinks.toLowerCase());
        const attendeesEntityAllowed = !deniedEntities.has(
            MEETING_SPINE_ENTITIES.MeetingAttendees.toLowerCase(),
        );
        const notesEntityAllowed = !deniedEntities.has(MEETING_SPINE_ENTITIES.MeetingNotes.toLowerCase());
        const decisionsEntityAllowed = !deniedEntities.has(
            MEETING_SPINE_ENTITIES.MeetingDecisions.toLowerCase(),
        );
        const taskLinksEntityAllowed = !deniedEntities.has(MEETING_SPINE_ENTITIES.TaskLinks.toLowerCase());
        const tasksEntityAllowed = !deniedEntities.has(MEETING_SPINE_ENTITIES.Tasks.toLowerCase());

        // Step 1: Pre-filter inaccessible/excluded/Draft/Private/post-cutoff parents BEFORE accumulating
        // any reader-facing RedactedFieldCount (R3-M02 + R3-M03 + R3-M08)!
        const discoveredMeetings: InternalMeetingState[] = [];
        for (const meeting of this.meetingsById.values()) {
            if (excludedRecords.has(meeting.id.toLowerCase())) continue;
            if (meeting.visibility !== 'Standard' || meeting.status === 'Draft') continue;
            if (!hasRoleAccess(meeting.audienceRoleIds)) continue;
            // R3-M03: Enforce BOTH observation timestamp AND meeting start timestamp against AsOfAtISO!
            if (
                ParseStrictIsoTimestampMs(meeting.updatedAtISO) > asOfMs ||
                ParseStrictIsoTimestampMs(meeting.startsAtISO) > asOfMs
            ) {
                continue;
            }

            const discoveryCounter = { redacted: 0 };
            let matchedLink = false;
            if (linksEntityAllowed) {
                for (const l of meeting.links) {
                    if (excludedRecords.has(l.ID.toLowerCase())) continue;
                    if (ParseStrictIsoTimestampMs(l.UpdatedAtISO) > asOfMs) continue;
                    if (!hasRoleAccess(l.AudienceRoleIDs)) continue;
                    const projLink = projectFieldsWithCounter(
                        MEETING_SPINE_ENTITIES.MeetingLinks,
                        {
                            MeetingID: l.MeetingID,
                            EntityID: l.TargetEntityName,
                            RecordID: l.TargetRecordID,
                            __mj_UpdatedAt: l.UpdatedAtISO,
                        },
                        discoveryCounter,
                    );
                    if (
                        projLink['MeetingID'] != null &&
                        projLink['EntityID'] != null &&
                        projLink['RecordID'] != null &&
                        projLink['EntityID'].toLowerCase() === targetEntityName.toLowerCase() &&
                        uuidsEqual(projLink['RecordID'], targetRecordId)
                    ) {
                        matchedLink = true;
                        break;
                    }
                }
            }

            let matchedAttendee = false;
            if (!matchedLink && attendeesEntityAllowed && targetEntityName === MEETING_SPINE_ENTITIES.CommonPeople) {
                for (const att of meeting.attendees) {
                    if (excludedRecords.has(att.ID.toLowerCase())) continue;
                    if (ParseStrictIsoTimestampMs(att.UpdatedAtISO) > asOfMs) continue;
                    if (!hasRoleAccess(att.AudienceRoleIDs)) continue;
                    const projAtt = projectFieldsWithCounter(
                        MEETING_SPINE_ENTITIES.MeetingAttendees,
                        {
                            MeetingID: att.MeetingID,
                            PersonID: att.PersonID,
                            Role: att.Role,
                            ResponseStatus: att.ResponseStatus,
                            AttendanceStatus: att.AttendanceStatus,
                            __mj_UpdatedAt: att.UpdatedAtISO,
                        },
                        discoveryCounter,
                    );
                    if (
                        projAtt['MeetingID'] != null &&
                        projAtt['PersonID'] != null &&
                        uuidsEqual(projAtt['PersonID'], targetRecordId)
                    ) {
                        matchedAttendee = true;
                        break;
                    }
                }
            }

            // R3-M08: Person target also matches authorized direct organizer involvement (matching record-digest-providers.ts:2038)!
            let matchedOrganizer = false;
            if (!matchedLink && !matchedAttendee && targetEntityName === MEETING_SPINE_ENTITIES.CommonPeople) {
                const projOrgField = projectFieldsWithCounter(
                    MEETING_SPINE_ENTITIES.TasksMeetings,
                    { OrganizerPersonID: meeting.organizerPersonId },
                    discoveryCounter,
                );
                if (
                    projOrgField['OrganizerPersonID'] != null &&
                    uuidsEqual(projOrgField['OrganizerPersonID'], targetRecordId)
                ) {
                    matchedOrganizer = true;
                }
            }

            if (matchedLink || matchedAttendee || matchedOrganizer) {
                redactedFieldCount += discoveryCounter.redacted;
                discoveredMeetings.push(meeting);
            }
        }
        discoveredMeetings.sort((a, b) => a.startsAtISO.localeCompare(b.startsAtISO));

        const citations: PartyMeetingsDigestEvidenceItem[] = [];

        for (const meeting of discoveredMeetings) {
            const meetingCounter = { redacted: 0 };
            const projectedMeeting = projectFieldsWithCounter(
                MEETING_SPINE_ENTITIES.TasksMeetings,
                {
                    Name: meeting.name,
                    Description: meeting.description,
                    Type: meeting.type,
                    Status: meeting.status,
                    StartsAt: meeting.startsAtISO,
                    EndsAt: meeting.endsAtISO,
                    TimeZone: meeting.timeZone,
                    LocationType: meeting.locationType,
                    Location: meeting.location,
                    OrganizerPerson: meeting.organizerPersonName,
                    Visibility: meeting.visibility,
                    ICalUID: meeting.canonicalICalUidKey,
                    __mj_UpdatedAt: meeting.updatedAtISO,
                },
                meetingCounter,
            );
            if (Object.keys(projectedMeeting).length === 0) {
                continue;
            }
            redactedFieldCount += meetingCounter.redacted;

            // Child enrichment 1: Shared Meeting Notes (Scope === 'Shared', projected MeetingID required — H-02)
            const sharedNotes: Array<{ title: string | null; body: string | null }> = [];
            if (notesEntityAllowed) {
                for (const note of meeting.notes) {
                    if (excludedRecords.has(note.ID.toLowerCase())) continue;
                    if (note.Scope !== 'Shared') continue;
                    if (!hasRoleAccess(note.AudienceRoleIDs)) continue;
                    if (ParseStrictIsoTimestampMs(note.UpdatedAtISO) > asOfMs) continue;
                    const noteCounter = { redacted: 0 };
                    const projNote = projectFieldsWithCounter(
                        MEETING_SPINE_ENTITIES.MeetingNotes,
                        {
                            MeetingID: note.MeetingID,
                            Title: note.Title,
                            Body: note.Body,
                            Kind: note.Kind,
                            Status: note.Status,
                            Scope: note.Scope,
                            PublishedAt: note.PublishedAtISO,
                            __mj_UpdatedAt: note.UpdatedAtISO,
                        },
                        noteCounter,
                    );
                    redactedFieldCount += noteCounter.redacted;
                    if (projNote['MeetingID'] == null) continue;
                    const nTitle = projNote['Title'] ?? null;
                    const nBody = projNote['Body'] ?? null;
                    if (nTitle != null || nBody != null) {
                        sharedNotes.push({ title: nTitle, body: nBody });
                    }
                }
            }

            // Child enrichment 2: Shared + Confirmed Meeting Decisions (projected MeetingID required — H-02)
            const confirmedDecisions: Array<{ title: string; status: string | null; owner: string | null }> = [];
            if (decisionsEntityAllowed) {
                for (const dec of meeting.decisions) {
                    if (excludedRecords.has(dec.ID.toLowerCase())) continue;
                    if (dec.Scope !== 'Shared' || dec.Status !== 'Confirmed') continue;
                    if (!hasRoleAccess(dec.AudienceRoleIDs)) continue;
                    if (ParseStrictIsoTimestampMs(dec.UpdatedAtISO) > asOfMs) continue;
                    const decCounter = { redacted: 0 };
                    const projDec = projectFieldsWithCounter(
                        MEETING_SPINE_ENTITIES.MeetingDecisions,
                        {
                            MeetingID: dec.MeetingID,
                            Title: dec.Title,
                            DecisionText: dec.DecisionText,
                            Status: dec.Status,
                            Scope: dec.Scope,
                            OwnerPerson: dec.OwnerPersonName,
                            DecidedAt: dec.DecidedAtISO,
                            __mj_UpdatedAt: dec.UpdatedAtISO,
                        },
                        decCounter,
                    );
                    redactedFieldCount += decCounter.redacted;
                    if (projDec['MeetingID'] == null) continue;
                    const text = projDec['DecisionText'] ?? projDec['Title'] ?? null;
                    if (text != null) {
                        confirmedDecisions.push({
                            title: text,
                            status: projDec['Status'] ?? null,
                            owner: projDec['OwnerPerson'] ?? null,
                        });
                    }
                }
            }

            // Child enrichment 3: Non-Private Follow-Up Tasks via field-projected Task Links + Tasks.
            // R4-M01: Defer accumulating TaskLink redactions until AFTER confirming the linked task is eligible!
            const followUps: Array<{ name: string; status: string | null; dueDate: string | null }> = [];
            if (taskLinksEntityAllowed && tasksEntityAllowed) {
                const pendingLinkRedactionsByTaskId = new Map<string, number>();
                for (const link of this.taskLinks) {
                    if (excludedRecords.has(link.ID.toLowerCase())) continue;
                    if (!hasRoleAccess(link.AudienceRoleIDs)) continue;
                    if (ParseStrictIsoTimestampMs(link.UpdatedAtISO) > asOfMs) continue;
                    const linkCounter = { redacted: 0 };
                    const projTaskLink = projectFieldsWithCounter(
                        MEETING_SPINE_ENTITIES.TaskLinks,
                        {
                            EntityID: link.TargetEntityName,
                            TaskID: link.TaskID,
                            RecordID: link.RecordID,
                            RecordUUID: link.RecordUUID,
                            __mj_UpdatedAt: link.UpdatedAtISO,
                        },
                        linkCounter,
                    );
                    const entityDisc = projTaskLink['EntityID'];
                    const tid = projTaskLink['TaskID'];
                    const linkedMeetingId = projTaskLink['RecordUUID'] ?? projTaskLink['RecordID'];
                    if (
                        entityDisc == null ||
                        entityDisc.toLowerCase() !== MEETING_SPINE_ENTITIES.TasksMeetings.toLowerCase() ||
                        tid == null ||
                        linkedMeetingId == null ||
                        !uuidsEqual(linkedMeetingId, meeting.id)
                    ) {
                        continue;
                    }
                    const tidLower = tid.toLowerCase();
                    pendingLinkRedactionsByTaskId.set(
                        tidLower,
                        (pendingLinkRedactionsByTaskId.get(tidLower) ?? 0) + linkCounter.redacted,
                    );
                }
                for (const [taskIdLower, linkRedacted] of pendingLinkRedactionsByTaskId.entries()) {
                    const task = this.tasksById.get(taskIdLower);
                    if (task == null) continue;
                    if (excludedRecords.has(task.ID.toLowerCase())) continue;
                    if (task.Visibility === 'Private') continue;
                    if (!hasRoleAccess(task.AudienceRoleIDs)) continue;
                    if (ParseStrictIsoTimestampMs(task.UpdatedAtISO) > asOfMs) continue;
                    const taskCounter = { redacted: 0 };
                    const projTask = projectFieldsWithCounter(
                        MEETING_SPINE_ENTITIES.Tasks,
                        {
                            Name: task.Name,
                            Status: task.Status,
                            Priority: task.Priority,
                            DueAt: task.DueAt,
                            Visibility: task.Visibility,
                            __mj_UpdatedAt: task.UpdatedAtISO,
                        },
                        taskCounter,
                    );
                    redactedFieldCount += linkRedacted + taskCounter.redacted;
                    if (projTask['Name'] == null) continue;
                    followUps.push({
                        name: projTask['Name'],
                        status: projTask['Status'] ?? null,
                        dueDate: projTask['DueAt'] != null ? formatIsoDateOnly(projTask['DueAt']) : null,
                    });
                }
            }

            // Build meeting-level excerpt matching `tasks.party.meetings` structure strictly from projected fields
            const parts: string[] = [];
            if (projectedMeeting['Type']) parts.push(`type: ${projectedMeeting['Type']}`);
            if (projectedMeeting['StartsAt']) {
                parts.push(`date: ${formatIsoDateOnly(projectedMeeting['StartsAt'])}`);
            }
            if (projectedMeeting['Status']) parts.push(`status: ${projectedMeeting['Status']}`);
            if (projectedMeeting['LocationType']) parts.push(`format: ${projectedMeeting['LocationType']}`);
            if (projectedMeeting['Location']) parts.push(`location: ${projectedMeeting['Location']}`);
            if (projectedMeeting['OrganizerPerson']) {
                parts.push(`organizer: ${projectedMeeting['OrganizerPerson']}`);
            }
            if (projectedMeeting['Description']) {
                parts.push(`purpose: ${projectedMeeting['Description']}`);
            }
            if (sharedNotes.length > 0) {
                const noteHighlights = sharedNotes
                    .map((n) => (n.title && n.body ? `${n.title}: ${n.body}` : (n.body ?? n.title ?? '')))
                    .filter((s) => s.length > 0)
                    .join(' | ');
                if (noteHighlights.length > 0) {
                    parts.push(`shared notes: ${noteHighlights}`);
                }
            }
            if (confirmedDecisions.length > 0) {
                const decSummary = confirmedDecisions
                    .map(
                        (d) =>
                            `${d.title}${d.status ? ` [${d.status}]` : ''}${d.owner ? ` (owner: ${d.owner})` : ''}`,
                    )
                    .join('; ');
                parts.push(`decisions: ${decSummary}`);
            }
            if (followUps.length > 0) {
                const taskSummary = followUps
                    .map(
                        (t) =>
                            `${t.name}${t.status ? ` [${t.status}]` : ''}${t.dueDate ? ` due ${t.dueDate}` : ''}`,
                    )
                    .join('; ');
                parts.push(`action items: ${taskSummary}`);
            }

            const excerptText = parts.join('; ');
            if (excerptText.length === 0) {
                continue;
            }

            const safeTitle = projectedMeeting['Name'] ?? 'Untitled Meeting';
            const sourceDateISO =
                projectedMeeting['StartsAt'] ?? projectedMeeting['__mj_UpdatedAt'] ?? null;
            const evidenceLocator = `${MEETING_SPINE_ENTITIES.TasksMeetings}:${meeting.id}`;
            const contentFingerprint = computeDigestContentFingerprint(
                evidenceLocator,
                excerptText,
                sourceDateISO,
            );

            citations.push({
                ClaimNumber: citations.length + 1,
                EvidenceID: `tasks.party.meetings:${meeting.id}`,
                SourceKey: 'tasks.party.meetings',
                SourceEntityName: MEETING_SPINE_ENTITIES.TasksMeetings,
                SourceRecordID: meeting.id,
                EvidenceLocator: evidenceLocator,
                Title: safeTitle,
                ExcerptText: excerptText,
                SourceDateISO: sourceDateISO,
                ContentFingerprint: contentFingerprint,
                Metadata: {
                    Status: projectedMeeting['Status'] ?? null,
                    Type: projectedMeeting['Type'] ?? null,
                    SharedNoteCount: sharedNotes.length,
                    DecisionCount: confirmedDecisions.length,
                    FollowUpTaskCount: followUps.length,
                },
            });
        }

        const lines: string[] = [
            `# ${options.DigestTypeKey} — ${safeTargetLabel} (tasks.party.meetings)`,
            '',
            `*${citations.length} authorized meeting citation(s)*`,
            '',
        ];
        if (citations.length === 0) {
            lines.push('> *No authorized meeting evidence matched this role intersection and security profile.*', '');
        } else {
            for (const cit of citations) {
                lines.push(`- **${cit.Title}**: ${cit.ExcerptText} [${cit.ClaimNumber}]`);
            }
            lines.push('', '### Citations', '');
            for (const cit of citations) {
                lines.push(
                    `[${cit.ClaimNumber}] \`${cit.EvidenceLocator}\` (${cit.SourceKey} · sha256:\`${cit.ContentFingerprint.slice(0, 12)}\`)`,
                );
            }
            lines.push('');
        }

        return {
            Authorized: true,
            SourceKey: 'tasks.party.meetings',
            DigestTypeKey: options.DigestTypeKey,
            TargetEntityName: targetEntityName,
            TargetRecordID: targetRecordId,
            TargetLabel: safeTargetLabel,
            EffectiveRoleIDs: effectiveRoleIds,
            RedactedFieldCount: redactedFieldCount,
            Citations: citations,
            Markdown: lines.join('\n').trim() + '\n',
        };
    }

    // ── Read-Only Deep-Cloned Inspection Accessors (L1) ──────────────────────────────────────

    public GetCanonicalMeetings(): readonly CanonicalMeetingRecord[] {
        return Array.from(this.meetingsById.values()).map((s) => cloneMeeting(s));
    }

    public GetFollowUpTasks(): readonly FollowUpTaskRecord[] {
        return Array.from(this.tasksById.values()).map((t) => cloneTask(t));
    }

    public GetTaskLinks(): readonly TaskLinkRecord[] {
        return this.taskLinks.map((l) => cloneTaskLink(l));
    }

    public GetCommonActivities(): readonly CommonActivityRecord[] {
        return this.activities.map((a) => cloneActivity(a));
    }

    // ── Private Helpers ──────────────────────────────────────────────────────────────────────

    private validateAgainstRecordedStage1(params: {
        readonly bookingId: string | null;
        readonly coreMeetingId: string | null;
        readonly calendarLinkId: string | null;
        readonly canonicalICalKey: string;
        readonly startsAtMs: number;
        readonly organizerPersonId: string;
        readonly meetingType: MeetingTypeName;
    }): void {
        const recordedBooking =
            params.bookingId != null ? this.bookingsById.get(params.bookingId.toLowerCase()) : undefined;
        const recordedCore =
            params.coreMeetingId != null
                ? this.coreMeetingsById.get(params.coreMeetingId.toLowerCase())
                : undefined;
        const recordedLinkById =
            params.calendarLinkId != null
                ? this.calendarLinksById.get(params.calendarLinkId.toLowerCase())
                : undefined;

        // R5-H01 + R5-M01: When NO direct ID matched a Stage 1 record, fall back to CalendarEventLinks by
        // canonicalICalKey (selecting unique single booking or ±60s occurrence match for recurring series)
        // so an unknown bogus CalendarEventLinkID cannot bypass Stage 1 validation!
        let recordedLink = recordedLinkById;
        if (recordedBooking == null && recordedCore == null && recordedLink == null) {
            const uidLinks = Array.from(this.calendarLinksById.values()).filter(
                (l) => l.CanonicalICalUIDKey === params.canonicalICalKey,
            );
            if (uidLinks.length === 1) {
                recordedLink = uidLinks[0];
            } else if (uidLinks.length > 1) {
                const timeMatched = uidLinks.filter((l) => {
                    const bk = this.bookingsById.get(l.SchedulingBookingID.toLowerCase());
                    if (bk == null) return false;
                    return (
                        Math.abs(ParseStrictIsoTimestampMs(bk.StartsAtISO) - params.startsAtMs) <=
                        ICAL_OCCURRENCE_TOLERANCE_MS
                    );
                });
                if (timeMatched.length > 1) {
                    throw new Error(
                        `Stage 1 identity conflict: ambiguous recurring bookings (${timeMatched.map((l) => l.SchedulingBookingID).join(', ')}) matched ICalUID '${params.canonicalICalKey}' within ±${ICAL_OCCURRENCE_TOLERANCE_MS}ms.`,
                    );
                }
                if (timeMatched.length === 1) {
                    recordedLink = timeMatched[0];
                }
            }
        }

        const linkedBookingIds = new Set<string>();
        if (recordedBooking != null) linkedBookingIds.add(recordedBooking.ID);
        if (recordedCore != null) linkedBookingIds.add(recordedCore.SchedulingBookingID);
        if (recordedLink != null) linkedBookingIds.add(recordedLink.SchedulingBookingID);
        if (linkedBookingIds.size > 1) {
            throw new Error(
                `Stage 1 identity conflict: supplied references point to distinct Bookings (${Array.from(linkedBookingIds).join(', ')}).`,
            );
        }

        const authoritativeBooking =
            recordedBooking ??
            (recordedCore != null
                ? this.bookingsById.get(recordedCore.SchedulingBookingID.toLowerCase())
                : recordedLink != null
                  ? this.bookingsById.get(recordedLink.SchedulingBookingID.toLowerCase())
                  : undefined);
        if (authoritativeBooking == null) {
            return;
        }
        const authoritativeLink = this.calendarLinksById.get(
            authoritativeBooking.CalendarEventLinkID.toLowerCase(),
        );

        if (params.bookingId != null && !uuidsEqual(params.bookingId, authoritativeBooking.ID)) {
            throw new Error(
                `Stage 1 identity conflict: SchedulingBookingID '${params.bookingId}' disagrees with recorded Booking '${authoritativeBooking.ID}'.`,
            );
        }
        if (params.coreMeetingId != null && !uuidsEqual(params.coreMeetingId, authoritativeBooking.CoreMeetingID)) {
            throw new Error(
                `Stage 1 identity conflict: CoreMeetingID '${params.coreMeetingId}' disagrees with Booking '${authoritativeBooking.ID}' CoreMeetingID '${authoritativeBooking.CoreMeetingID}'.`,
            );
        }
        if (
            params.calendarLinkId != null &&
            !uuidsEqual(params.calendarLinkId, authoritativeBooking.CalendarEventLinkID)
        ) {
            throw new Error(
                `Stage 1 identity conflict: CalendarEventLinkID '${params.calendarLinkId}' disagrees with Booking '${authoritativeBooking.ID}' CalendarEventLinkID '${authoritativeBooking.CalendarEventLinkID}'.`,
            );
        }
        if (
            authoritativeLink != null &&
            authoritativeLink.CanonicalICalUIDKey !== params.canonicalICalKey
        ) {
            throw new Error(
                `Stage 1 identity conflict: ICalUID disagrees with Booking '${authoritativeBooking.ID}' CalendarEventLink ICalUID '${authoritativeLink.NormalizedICalUID}'.`,
            );
        }
        if (!uuidsEqual(params.organizerPersonId, authoritativeBooking.OrganizerPersonID)) {
            throw new Error(
                `Stage 1 identity conflict: OrganizerPersonID '${params.organizerPersonId}' disagrees with Booking '${authoritativeBooking.ID}' host '${authoritativeBooking.OrganizerPersonID}'.`,
            );
        }
        if (params.meetingType !== authoritativeBooking.MeetingType) {
            throw new Error(
                `Stage 1 identity conflict: MeetingType '${params.meetingType}' disagrees with Booking '${authoritativeBooking.ID}' MeetingType '${authoritativeBooking.MeetingType}'.`,
            );
        }
    }

    private correlateExistingMeeting(params: {
        readonly bookingId: string | null;
        readonly coreMeetingId: string | null;
        readonly calendarLinkId: string | null;
        readonly canonicalICalKey: string;
        readonly startsAtMs: number;
        readonly isRecurring: boolean;
    }): {
        existing: InternalMeetingState | null;
        matchedBy: 'None' | 'SchedulingBookingID' | 'CoreMeetingID' | 'CalendarEventLinkID' | 'ICalUID';
    } {
        let byBooking: InternalMeetingState | null = null;
        let byCore: InternalMeetingState | null = null;
        let byCalendarLink: InternalMeetingState | null = null;
        const byICalMatches: InternalMeetingState[] = [];

        for (const candidate of this.meetingsById.values()) {
            if (params.bookingId != null && uuidsEqual(candidate.schedulingBookingId, params.bookingId)) {
                byBooking = candidate;
            }
            if (params.coreMeetingId != null && uuidsEqual(candidate.coreMeetingId, params.coreMeetingId)) {
                byCore = candidate;
            }
            if (
                params.calendarLinkId != null &&
                uuidsEqual(candidate.calendarEventLinkId, params.calendarLinkId)
            ) {
                byCalendarLink = candidate;
            }
            if (candidate.canonicalICalUidKey === params.canonicalICalKey) {
                const candidateMs = ParseStrictIsoTimestampMs(candidate.startsAtISO);
                const recurringDisambiguation = params.isRecurring || candidate.isRecurringOccurrence;
                const sameOccurrence =
                    !recurringDisambiguation ||
                    Math.abs(candidateMs - params.startsAtMs) <= ICAL_OCCURRENCE_TOLERANCE_MS;
                if (sameOccurrence) {
                    byICalMatches.push(candidate);
                }
            }
        }

        // H-05: Reject ambiguous recurring occurrence correlation before any mutation!
        if (byICalMatches.length > 1) {
            throw new Error(
                `Ambiguous ICalUID correlation for '${params.canonicalICalKey}': ${byICalMatches.length} recurring occurrences matched within ±${ICAL_OCCURRENCE_TOLERANCE_MS}ms (${byICalMatches.map((m) => m.id).join(', ')}).`,
            );
        }
        const byICal = byICalMatches[0] ?? null;

        const matchedIds = new Set<string>();
        if (byBooking != null) matchedIds.add(byBooking.id);
        if (byCore != null) matchedIds.add(byCore.id);
        if (byCalendarLink != null) matchedIds.add(byCalendarLink.id);
        if (byICal != null) matchedIds.add(byICal.id);

        if (matchedIds.size > 1) {
            throw new Error(
                `Correlation conflict: SchedulingBookingID/CoreMeetingID/CalendarEventLinkID/ICalUID matched distinct meetings (${Array.from(matchedIds).join(', ')}).`,
            );
        }

        if (byBooking != null) return { existing: byBooking, matchedBy: 'SchedulingBookingID' };
        if (byCore != null) return { existing: byCore, matchedBy: 'CoreMeetingID' };
        if (byCalendarLink != null) return { existing: byCalendarLink, matchedBy: 'CalendarEventLinkID' };
        if (byICal != null) return { existing: byICal, matchedBy: 'ICalUID' };
        return { existing: null, matchedBy: 'None' };
    }

    private reconcileLinksAndAttendees(
        state: InternalMeetingState,
        organizationIds: readonly string[],
        participantIds: readonly string[],
        audienceRoleIds: readonly string[],
        updatedAtISO: string,
    ): void {
        // M-03: Propagate reconciled audience to ALL retained links & attendees even when arrays are omitted!
        state.links = state.links.map((l) => ({
            ...l,
            AudienceRoleIDs: [...audienceRoleIds],
            UpdatedAtISO: maxIsoTimestamp(l.UpdatedAtISO, updatedAtISO),
        }));
        state.attendees = state.attendees.map((a) => ({
            ...a,
            AudienceRoleIDs: [...audienceRoleIds],
            UpdatedAtISO: maxIsoTimestamp(a.UpdatedAtISO, updatedAtISO),
        }));

        for (const orgId of organizationIds) {
            const exists = state.links.some(
                (l) =>
                    l.TargetEntityName === MEETING_SPINE_ENTITIES.CommonOrganizations &&
                    uuidsEqual(l.TargetRecordID, orgId),
            );
            if (!exists) {
                state.links.push({
                    ID: deterministicUuid('mj-meeting-link', `${state.id}:org:${orgId}`),
                    MeetingID: state.id,
                    TargetEntityName: MEETING_SPINE_ENTITIES.CommonOrganizations,
                    TargetRecordID: orgId,
                    RelationshipLabel: 'AccountOrganization',
                    UpdatedAtISO: updatedAtISO,
                    AudienceRoleIDs: [...audienceRoleIds],
                });
            }
        }

        for (const personId of participantIds) {
            const linkExists = state.links.some(
                (l) =>
                    l.TargetEntityName === MEETING_SPINE_ENTITIES.CommonPeople &&
                    uuidsEqual(l.TargetRecordID, personId),
            );
            if (!linkExists) {
                state.links.push({
                    ID: deterministicUuid('mj-meeting-link', `${state.id}:person:${personId}`),
                    MeetingID: state.id,
                    TargetEntityName: MEETING_SPINE_ENTITIES.CommonPeople,
                    TargetRecordID: personId,
                    RelationshipLabel: 'Participant',
                    UpdatedAtISO: updatedAtISO,
                    AudienceRoleIDs: [...audienceRoleIds],
                });
            }

            const attendeeExists = state.attendees.some((a) => uuidsEqual(a.PersonID, personId));
            if (!attendeeExists) {
                state.attendees.push({
                    ID: deterministicUuid('mj-meeting-attendee', `${state.id}:${personId}`),
                    MeetingID: state.id,
                    PersonID: personId,
                    Role: uuidsEqual(personId, state.organizerPersonId) ? 'Organizer' : 'Required',
                    ResponseStatus: 'Accepted',
                    AttendanceStatus: 'Present',
                    UpdatedAtISO: updatedAtISO,
                    AudienceRoleIDs: [...audienceRoleIds],
                });
            }
        }
    }

    private requireMeeting(meetingId: string): InternalMeetingState {
        const canonical = assertValidUuid(meetingId, 'meetingId');
        const found = this.meetingsById.get(canonical.toLowerCase());
        if (found == null) {
            throw new Error(`Canonical meeting '${canonical}' not found.`);
        }
        return found;
    }

    private mergeUniqueInto(target: string[], additions: readonly string[]): void {
        const seen = new Set(target.map((v) => v.toLowerCase()));
        for (const canonical of additions) {
            if (!seen.has(canonical.toLowerCase())) {
                seen.add(canonical.toLowerCase());
                target.push(canonical);
            }
        }
    }

    private countActivitiesForKey(canonicalKey: string): number {
        let count = 0;
        for (const act of this.activities) {
            if (act.canonicalICalUidKey === canonicalKey) {
                count += 1;
            }
        }
        return count;
    }

    private buildDeniedFieldsMap(
        deniedFieldsByEntity?: Readonly<Record<string, readonly string[]>>,
    ): Map<string, Set<string>> {
        const out = new Map<string, Set<string>>();
        if (deniedFieldsByEntity == null) {
            return out;
        }
        // R3-H04: Union denied fields across equivalent normalized entity keys (never overwrite earlier denials!)
        for (const [entityName, fields] of Object.entries(deniedFieldsByEntity)) {
            const key = entityName.trim().toLowerCase();
            let set = out.get(key);
            if (set == null) {
                set = new Set<string>();
                out.set(key, set);
            }
            for (const f of fields) {
                set.add(f.trim().toLowerCase());
            }
        }
        return out;
    }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Flagship 5-Stage ICF Discovery-Call E2E Scenario Runner (Branching Spine: S1 -> S2 -> S3/S4/S5)
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Executes the 5-stage International Cheese Federation (ICF) discovery-call lifecycle simulation:
 * Stage 1 -> Stage 2 -> Stage 3 (Follow-Ups), Stage 4 (Activities), and Stage 5 (Digest over
 * Stage 2 + Stage 3 state).
 */
export function RunIcfDiscoveryCallFullStackScenario(): {
    readonly Orchestrator: IcfMeetingsE2EOrchestrator;
    readonly Result: IcfDiscoveryCallE2EResult;
} {
    const orchestrator = new IcfMeetingsE2EOrchestrator();
    const actors = ICF_MEETINGS_DEMO_ACTORS;

    // ── Stage 1: /book SchedulingBooking -> CalendarEventLink / MJMeet ───────────────────────
    const bookingInput: SchedulingBookingInput = {
        BookingID: '77777777-1001-4000-8000-000000000001',
        CoreMeetingID: '77777777-1002-4000-8000-000000000001',
        CalendarEventLinkID: '77777777-1003-4000-8000-000000000001',
        BookingSlug: '/book/icf-alpine-standards-discovery',
        Title: 'ICF Q4 Alpine Dairy Standards Discovery Call',
        Description:
            'Discovery call with Alpine Vat & Curd Systems on Q4 raw-milk thermal equivalence and 2027 World Cheese Congress technical standards.',
        StartsAtISO: '2026-10-18T15:00:00.000Z',
        EndsAtISO: '2026-10-18T15:45:00.000Z',
        TimeZone: 'America/Chicago',
        LocationType: 'Virtual',
        Location: 'MJ Meet Virtual Room — ICF Standards Desk',
        JoinURL: 'https://meet.morecheese.example/icf-q4-alpine-standards',
        OrganizerPersonID: actors.MarcusChenPersonID,
        OrganizerPersonName: actors.MarcusChenName,
        OrganizerEmail: actors.DesmondOyelaranEmail,
        InviteePersonID: actors.LukasBrennerPersonID,
        InviteeName: actors.LukasBrennerName,
        InviteeEmail: actors.LukasBrennerEmail,
        OrganizationID: actors.AlpineVatOrgID,
        OrganizationName: actors.AlpineVatOrgName,
        ProviderKind: 'MicrosoftGraph',
        ProviderEventID: 'AAMkAD-DESMOND-EVT-001',
        ICalUID: 'ICF-Q4-Alpine-Standards-Discovery-2026@MoreCheese.Example',
        Visibility: 'Standard',
        MeetingType: 'Discovery Call',
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    };

    const initialBooking = orchestrator.ConfirmSchedulingBooking(bookingInput);
    const replayBooking = orchestrator.ConfirmSchedulingBooking(bookingInput);

    // ── Stage 2: Chained directly from Stage 1 outputs ───────────────────────────────────────
    const initialMaterialize = orchestrator.MaterializeCanonicalMeeting({
        SchedulingBookingID: initialBooking.Booking.ID,
        CoreMeetingID: initialBooking.CoreMeeting.ID,
        CalendarEventLinkID: initialBooking.CalendarEventLink.ID,
        ICalUID: initialBooking.CalendarEventLink.RawICalUID,
        MeetingType: initialBooking.Booking.MeetingType,
        Name: initialBooking.Booking.Title,
        Description: initialBooking.Booking.Description,
        Status: 'Scheduled',
        Visibility: initialBooking.Booking.Visibility,
        StartsAtISO: initialBooking.Booking.StartsAtISO,
        EndsAtISO: initialBooking.Booking.EndsAtISO,
        TimeZone: initialBooking.Booking.TimeZone,
        LocationType: initialBooking.Booking.LocationType,
        Location: initialBooking.Booking.Location,
        OrganizerPersonID: initialBooking.Booking.OrganizerPersonID,
        OrganizerPersonName: initialBooking.Booking.OrganizerPersonName,
        UpdatedAtISO: '2026-10-18T15:00:00.000Z',
        ParticipantPersonIDs: [initialBooking.Booking.InviteePersonID],
        OrganizationIDs: [initialBooking.Booking.OrganizationID],
        AudienceRoleIDs: initialBooking.Booking.AudienceRoleIDs,
    });

    const discoveryMeetingId = initialMaterialize.Meeting.ID;
    orchestrator.RenameCanonicalMeeting(
        discoveryMeetingId,
        'ICF Q4 Alpine Dairy Standards Discovery Call — Technical Scope',
        '2026-10-18T15:05:00.000Z',
    );
    orchestrator.AddAgendaItem(discoveryMeetingId, {
        Sequence: 1,
        Title: 'Review ICF-STD-101 Alpine Vat thermal telemetry requirements',
        DurationMinutes: 20,
        OwnerPersonID: actors.MarcusChenPersonID,
    });
    orchestrator.AddAgendaItem(discoveryMeetingId, {
        Sequence: 2,
        Title: 'Confirm Madison 2027 World Cheese Congress laboratory demonstration schedule',
        DurationMinutes: 25,
        OwnerPersonID: actors.DanielleOkaforPersonID,
    });
    orchestrator.AddMeetingNote(discoveryMeetingId, {
        AuthorPersonID: actors.MarcusChenPersonID,
        Kind: 'Summary',
        Title: 'Thermal Equivalence Findings',
        Body: 'Alpine Vat & Curd Systems agreed to share anonymized alpine vat pasteurization logs for the Q4 ICF Standards review.',
        Status: 'Final',
        Scope: 'Shared',
        PublishedAtISO: '2026-10-18T15:30:00.000Z',
    });
    orchestrator.AddMeetingNote(discoveryMeetingId, {
        AuthorPersonID: actors.MarcusChenPersonID,
        Kind: 'Notes',
        Title: 'Private Commercial Margin Scratchpad',
        Body: 'CONFIDENTIAL-PRIVATE-NOTE: Internal pricing floor negotiation buffer is 14% below list; never surface in shared digests.',
        Status: 'Final',
        Scope: 'Private',
        PublishedAtISO: '2026-10-18T15:35:00.000Z',
    });
    orchestrator.AddMeetingDecision(discoveryMeetingId, {
        Title: 'ICF-STD-101 Pilot Rubric',
        DecisionText: 'Adopt dual-sensor copper vat verification rubric for ICF-STD-101 v2.1 pilot.',
        Status: 'Confirmed',
        Scope: 'Shared',
        OwnerPersonID: actors.MarcusChenPersonID,
        OwnerPersonName: actors.MarcusChenName,
        DecidedAtISO: '2026-10-18T15:40:00.000Z',
    });
    orchestrator.AddMeetingDecision(discoveryMeetingId, {
        Title: 'Unconfirmed Fee Waiver Proposal',
        DecisionText: 'PROPOSED-UNCONFIRMED-DECISION: Tentative proposal to extend lab certification fee waiver into FY2028.',
        Status: 'Proposed',
        Scope: 'Shared',
        OwnerPersonID: actors.MarcusChenPersonID,
        OwnerPersonName: actors.MarcusChenName,
        DecidedAtISO: '2026-10-18T15:42:00.000Z',
    });
    orchestrator.AddMeetingDecision(discoveryMeetingId, {
        Title: 'Private Confirmed Counsel Guidance',
        DecisionText: 'PRIVATE-CONFIRMED-DECISION: Hold reserve concession authority strictly within executive committee.',
        Status: 'Confirmed',
        Scope: 'Private',
        OwnerPersonID: actors.MarcusChenPersonID,
        OwnerPersonName: actors.MarcusChenName,
        DecidedAtISO: '2026-10-18T15:43:00.000Z',
    });

    const replayMaterialize = orchestrator.MaterializeCanonicalMeeting({
        SchedulingBookingID: replayBooking.Booking.ID,
        CoreMeetingID: replayBooking.CoreMeeting.ID,
        CalendarEventLinkID: replayBooking.CalendarEventLink.ID,
        ICalUID: replayBooking.CalendarEventLink.NormalizedICalUID,
        MeetingType: replayBooking.Booking.MeetingType,
        Name: replayBooking.Booking.Title,
        Visibility: replayBooking.Booking.Visibility,
        StartsAtISO: replayBooking.Booking.StartsAtISO,
        EndsAtISO: replayBooking.Booking.EndsAtISO,
        TimeZone: replayBooking.Booking.TimeZone,
        Location: replayBooking.Booking.Location,
        OrganizerPersonID: replayBooking.Booking.OrganizerPersonID,
        OrganizerPersonName: replayBooking.Booking.OrganizerPersonName,
        AudienceRoleIDs: replayBooking.Booking.AudienceRoleIDs,
    });

    const rescheduledBooking = orchestrator.ConfirmSchedulingBooking({
        ...bookingInput,
        StartsAtISO: '2026-10-19T16:00:00.000Z',
        EndsAtISO: '2026-10-19T16:45:00.000Z',
    });
    const rescheduleMaterialize = orchestrator.MaterializeCanonicalMeeting({
        SchedulingBookingID: rescheduledBooking.Booking.ID,
        CoreMeetingID: rescheduledBooking.CoreMeeting.ID,
        CalendarEventLinkID: rescheduledBooking.CalendarEventLink.ID,
        ICalUID: rescheduledBooking.CalendarEventLink.RawICalUID.toUpperCase(),
        MeetingType: rescheduledBooking.Booking.MeetingType,
        Name: 'Booking Webhook Default Title Should Not Overwrite User Edit',
        Visibility: rescheduledBooking.Booking.Visibility,
        StartsAtISO: rescheduledBooking.Booking.StartsAtISO,
        EndsAtISO: rescheduledBooking.Booking.EndsAtISO,
        TimeZone: rescheduledBooking.Booking.TimeZone,
        Location: rescheduledBooking.Booking.Location,
        OrganizerPersonID: rescheduledBooking.Booking.OrganizerPersonID,
        OrganizerPersonName: rescheduledBooking.Booking.OrganizerPersonName,
        UpdatedAtISO: '2026-10-19T16:00:00.000Z',
        AudienceRoleIDs: rescheduledBooking.Booking.AudienceRoleIDs,
        PreserveExistingTitleOnReschedule: true,
    });

    // v7.x 1:1 FK correlation 1: Committee Meeting -> Committees: Meeting Governances (ExtensionEntity=null)
    const committeeMat = orchestrator.MaterializeCanonicalMeeting({
        ICalUID: 'icf-standards-committee-q4-2026@morecheese.example',
        MeetingType: 'Committee Meeting',
        Name: 'ICF Standards Committee Q4 Governance Session',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-20T14:00:00.000Z',
        EndsAtISO: '2026-10-20T15:30:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'ICF Virtual Governance Room',
        OrganizerPersonID: actors.ElenaRodriguezPersonID,
        OrganizerPersonName: actors.ElenaRodriguezName,
        ParticipantPersonIDs: [actors.ElenaRodriguezPersonID],
        OrganizationIDs: [actors.FederationCompanyID],
        AudienceRoleIDs: [ICF_ROLE_IDS.GovernanceBoard],
    });
    orchestrator.CorrelateMeetingExtension(committeeMat.Meeting.ID, {
        Kind: 'MeetingGovernance',
        CommitteeID: actors.StandardsCommitteeID,
        QuorumRequired: 12,
        QuorumMet: true,
        HasExecutiveSession: false,
    });
    const committeeGovernanceMeeting = orchestrator
        .GetCanonicalMeetings()
        .find((m) => m.ID === committeeMat.Meeting.ID)!;

    // v7.x 1:1 FK correlation 2: Team Huddle -> MJ_BizApps_Planning: Huddle Sessions (ExtensionEntity=null)
    const huddleMat = orchestrator.MaterializeCanonicalMeeting({
        ICalUID: 'icf-events-team-huddle-2026-w42@morecheese.example',
        MeetingType: 'Team Huddle',
        Name: 'ICF Congress Operations Weekly Huddle',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-20T16:00:00.000Z',
        EndsAtISO: '2026-10-20T16:20:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'MJ Meet — Events Desk',
        OrganizerPersonID: actors.DanielleOkaforPersonID,
        OrganizerPersonName: actors.DanielleOkaforName,
        OrganizationIDs: [actors.FederationCompanyID],
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    });
    orchestrator.CorrelateMeetingExtension(huddleMat.Meeting.ID, {
        Kind: 'HuddleSession',
        HuddleID: actors.StandardsHuddleID,
        Cadence: 'Weekly',
        PulseAverageScore: 4.5,
        BlockersCount: 1,
    });
    const teamHuddleMeeting = orchestrator
        .GetCanonicalMeetings()
        .find((m) => m.ID === huddleMat.Meeting.ID)!;

    // Simulated local Shared-PK IS-A subtype dispatch: Advisory Session -> ExtensionEntity non-null, ID === MeetingID
    const advisoryMat = orchestrator.MaterializeCanonicalMeeting({
        ICalUID: 'icf-alpine-advisory-isa-2026@morecheese.example',
        MeetingType: 'Advisory Session',
        Name: 'ICF Alpine Raw-Milk Technical Advisory Session',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-20T17:00:00.000Z',
        EndsAtISO: '2026-10-20T17:45:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'MJ Meet — Technical Advisory Lab',
        OrganizerPersonID: actors.PriyaNatarajanPersonID,
        OrganizerPersonName: actors.PriyaNatarajanName,
        OrganizationIDs: [actors.FederationCompanyID],
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    });
    orchestrator.CorrelateMeetingExtension(advisoryMat.Meeting.ID, {
        Kind: 'SharedPkISA',
        AdvisoryTopicCode: 'RAW-MILK-THERMAL-EQ',
        StandardsReference: 'ICF-STD-101-v2.1',
    });
    const advisoryIsaMeeting = orchestrator
        .GetCanonicalMeetings()
        .find((m) => m.ID === advisoryMat.Meeting.ID)!;

    // Security isolation test meetings linked to Alpine Vat & Lukas Brenner:
    const privateMat = orchestrator.MaterializeCanonicalMeeting({
        CoreMeetingID: '77777777-2002-4000-8000-000000000002',
        ICalUID: 'icf-private-executive-calibration-alpine@morecheese.example',
        MeetingType: 'Discovery Call',
        Name: 'PRIVATE-MEETING-EXECUTIVE-ESCALATION: Alpine Vat Confidential Settlement',
        Visibility: 'Private',
        StartsAtISO: '2026-10-19T18:00:00.000Z',
        EndsAtISO: '2026-10-19T18:30:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'Executive Closed Session',
        OrganizerPersonID: actors.MarcusChenPersonID,
        OrganizerPersonName: actors.MarcusChenName,
        ParticipantPersonIDs: [actors.LukasBrennerPersonID],
        OrganizationIDs: [actors.AlpineVatOrgID],
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    });
    orchestrator.AddMeetingNote(privateMat.Meeting.ID, {
        AuthorPersonID: actors.MarcusChenPersonID,
        Title: 'Private Meeting Note',
        Body: 'PRIVATE-MEETING-BODY-SECRET: Even a Shared note on a Private meeting must never leak.',
        Scope: 'Shared',
        PublishedAtISO: '2026-10-19T18:15:00.000Z',
    });

    orchestrator.MaterializeCanonicalMeeting({
        ICalUID: 'icf-draft-meeting-alpine-unreleased@morecheese.example',
        MeetingType: 'Discovery Call',
        Name: 'DRAFT-MEETING-UNRELEASED: Alpine Vat Preliminary Pricing Brainstorm',
        Status: 'Draft',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-19T18:45:00.000Z',
        EndsAtISO: '2026-10-19T19:00:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'Draft Staging Room',
        OrganizerPersonID: actors.MarcusChenPersonID,
        OrganizerPersonName: actors.MarcusChenName,
        ParticipantPersonIDs: [actors.LukasBrennerPersonID],
        OrganizationIDs: [actors.AlpineVatOrgID],
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    });

    orchestrator.MaterializeCanonicalMeeting({
        ICalUID: 'icf-exec-role-only-alpine-review@morecheese.example',
        MeetingType: 'Discovery Call',
        Name: 'EXEC-ROLE-ONLY-MEETING: Board Sponsorship Concession Review',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-19T19:00:00.000Z',
        EndsAtISO: '2026-10-19T19:30:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'Executive Conference Line',
        OrganizerPersonID: actors.MarcusChenPersonID,
        OrganizerPersonName: actors.MarcusChenName,
        ParticipantPersonIDs: [actors.LukasBrennerPersonID],
        OrganizationIDs: [actors.AlpineVatOrgID],
        AudienceRoleIDs: [ICF_ROLE_IDS.ExecutiveOfficer],
    });

    orchestrator.MaterializeCanonicalMeeting({
        ICalUID: 'icf-personal-grant-only-alpine-checkin@morecheese.example',
        MeetingType: 'Discovery Call',
        Name: 'PERSONAL-GRANT-ONLY-MEETING: CEO 1:1 Mentor Check-In',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-19T20:00:00.000Z',
        EndsAtISO: '2026-10-19T20:20:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'Private Direct Room',
        OrganizerPersonID: actors.MarcusChenPersonID,
        OrganizerPersonName: actors.MarcusChenName,
        ParticipantPersonIDs: [actors.LukasBrennerPersonID],
        OrganizationIDs: [actors.AlpineVatOrgID],
        AudienceRoleIDs: [],
        PersonalGrantUserIDs: [actors.MargueriteAshdownUserID],
    });

    // ── Stage 3: BizAppsTasksMeetingFollowUpWriter Follow-Up Action Items ────────────────────
    const discoveryActionItems: readonly MeetingFollowUpActionItemInput[] = [
        {
            SourceItemKey: 'mj-meet-ai-item-001',
            Title: 'Deliver ICF-STD-101 dual-sensor thermal specification packet to Lukas Brenner',
            Description: 'Send the Q4 alpine vat thermal equivalence rubric and sample telemetry JSON schema.',
            AssigneePersonID: actors.MarcusChenPersonID,
            DueAtISO: '2026-10-24T17:00:00.000Z',
            UpdatedAtISO: '2026-10-19T16:50:00.000Z',
            Priority: 'High',
            Visibility: 'Organization',
            ApprovalStatus: 'Approved',
        },
        {
            SourceItemKey: 'mj-meet-ai-item-002',
            Title: 'Reserve Madison 2027 Congress 3-phase power demonstration bay for Alpine Vat',
            Description: 'Confirm electrical load certification with venue operations.',
            AssigneePersonID: actors.DanielleOkaforPersonID,
            DueAtISO: '2026-10-27T17:00:00.000Z',
            UpdatedAtISO: '2026-10-19T16:52:00.000Z',
            Priority: 'Medium',
            Visibility: 'Team',
            ApprovalStatus: 'Approved',
        },
        {
            SourceItemKey: 'mj-meet-ai-item-unapproved',
            Title: 'Unapproved AI suggestion — must not materialize',
            Description: 'Pending review by meeting host.',
            AssigneePersonID: actors.PriyaNatarajanPersonID,
            DueAtISO: '2026-10-29T17:00:00.000Z',
            UpdatedAtISO: '2026-10-19T16:53:00.000Z',
            Priority: 'Low',
            Visibility: 'Organization',
            ApprovalStatus: 'Pending',
        },
    ];
    const discoveryFollowUps = orchestrator.WriteFollowUpActionItems(
        rescheduleMaterialize.Meeting.ID,
        discoveryActionItems,
    );
    const replayFollowUps = orchestrator.WriteFollowUpActionItems(
        rescheduleMaterialize.Meeting.ID,
        discoveryActionItems,
    );

    const privateClampedFollowUps = orchestrator.WriteFollowUpActionItems(privateMat.Meeting.ID, [
        {
            SourceItemKey: 'mj-meet-private-item-001',
            Title: 'PRIVATE-TASK-SECRET: Draft confidential settlement addendum',
            Description: 'Omitted visibility on Private parent meeting unconditionally clamps to Private.',
            AssigneePersonID: actors.MarcusChenPersonID,
            DueAtISO: '2026-10-25T17:00:00.000Z',
            UpdatedAtISO: '2026-10-19T18:35:00.000Z',
            Priority: 'Critical',
            ApprovalStatus: 'Approved',
        },
    ]);
    const privateWideningRefusedFollowUps = orchestrator.WriteFollowUpActionItems(privateMat.Meeting.ID, [
        {
            SourceItemKey: 'mj-meet-private-item-widening',
            Title: 'PRIVATE-TASK-WIDENING-REFUSED: Attempted Organization visibility on Private meeting',
            Description: 'Must be refused by BizAppsTasksMeetingFollowUpWriter.',
            AssigneePersonID: actors.MarcusChenPersonID,
            DueAtISO: '2026-10-26T17:00:00.000Z',
            UpdatedAtISO: '2026-10-19T18:36:00.000Z',
            Priority: 'High',
            Visibility: 'Organization',
            ApprovalStatus: 'Approved',
        },
    ]);

    // ── Stage 4: ICalUID-Deduped bizapps-common.Activity Across 3 Internal Staff Mailboxes ───
    const mailbox1Projection = orchestrator.ProjectMailboxCalendarToActivity({
        MailboxOwnerUserID: actors.DesmondOyelaranUserID,
        MailboxEmail: actors.DesmondOyelaranEmail,
        ProviderKind: 'MicrosoftGraph',
        ProviderEventID: initialBooking.CalendarEventLink.ProviderEventID,
        RawICalUID: initialBooking.CalendarEventLink.RawICalUID,
        CanonicalMeetingID: rescheduleMaterialize.Meeting.ID,
        Subject: rescheduleMaterialize.Meeting.Name,
        OccurredAtISO: rescheduleMaterialize.Meeting.StartsAt,
        ParticipantPersonIDs: [actors.LukasBrennerPersonID],
        OrganizationIDs: [actors.AlpineVatOrgID],
    });
    const mailbox2Projection = orchestrator.ProjectMailboxCalendarToActivity({
        MailboxOwnerUserID: actors.RubenCastellanosUserID,
        MailboxEmail: actors.RubenCastellanosEmail,
        ProviderKind: 'MicrosoftGraph',
        ProviderEventID: 'AAMkAD-RUBEN-EVT-992',
        RawICalUID: initialBooking.CalendarEventLink.NormalizedICalUID,
        CanonicalMeetingID: rescheduleMaterialize.Meeting.ID,
        Subject: rescheduleMaterialize.Meeting.Name,
        OccurredAtISO: rescheduleMaterialize.Meeting.StartsAt,
        ParticipantPersonIDs: [actors.LukasBrennerPersonID, actors.ElenaRodriguezPersonID],
        OrganizationIDs: [actors.AlpineVatOrgID],
    });
    const mailbox3Projection = orchestrator.ProjectMailboxCalendarToActivity({
        MailboxOwnerUserID: actors.IngridHallowayUserID,
        MailboxEmail: actors.IngridHallowayEmail,
        ProviderKind: 'GoogleCalendar',
        ProviderEventID: 'gcal_ingrid_event_7741',
        RawICalUID: `  ${initialBooking.CalendarEventLink.RawICalUID.toUpperCase()}  `,
        CanonicalMeetingID: rescheduleMaterialize.Meeting.ID,
        Subject: rescheduleMaterialize.Meeting.Name,
        OccurredAtISO: rescheduleMaterialize.Meeting.StartsAt,
        ParticipantPersonIDs: [actors.LukasBrennerPersonID],
        OrganizationIDs: [actors.AlpineVatOrgID, actors.FederationCompanyID],
    });

    const longPrefix = `icf-congress-2027-federated-caldav-series-${'alpine-dairy-standards-'.repeat(11)}`;
    const longUidVariantA = `${longPrefix}SESSION-ALPHA@MoreCheese.Example`;
    const longUidVariantB = `${longPrefix.toUpperCase()}session-alpha@morecheese.example`;
    const longUidDistinct = `${longPrefix}SESSION-BETA@MoreCheese.Example`;

    const longAlphaMeeting = orchestrator.MaterializeCanonicalMeeting({
        ICalUID: longUidVariantA,
        MeetingType: 'Discovery Call',
        Name: 'ICF Long-UID Federated Series — Session Alpha',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-21T14:00:00.000Z',
        EndsAtISO: '2026-10-21T14:45:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'MJ Meet — Federated Lab',
        OrganizerPersonID: actors.MarcusChenPersonID,
        OrganizerPersonName: actors.MarcusChenName,
        OrganizationIDs: [actors.FederationCompanyID],
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    }).Meeting;
    const longBetaMeeting = orchestrator.MaterializeCanonicalMeeting({
        ICalUID: longUidDistinct,
        MeetingType: 'Discovery Call',
        Name: 'ICF Long-UID Federated Series — Session Beta',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-22T14:00:00.000Z',
        EndsAtISO: '2026-10-22T14:45:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'MJ Meet — Federated Lab',
        OrganizerPersonID: actors.MarcusChenPersonID,
        OrganizerPersonName: actors.MarcusChenName,
        OrganizationIDs: [actors.FederationCompanyID],
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    }).Meeting;

    const longUidMailbox1Projection = orchestrator.ProjectMailboxCalendarToActivity({
        MailboxOwnerUserID: actors.DesmondOyelaranUserID,
        MailboxEmail: actors.DesmondOyelaranEmail,
        ProviderKind: 'CalDAV',
        ProviderEventID: 'caldav-desmond-long-1',
        RawICalUID: longUidVariantA,
        CanonicalMeetingID: longAlphaMeeting.ID,
        Subject: longAlphaMeeting.Name,
        OccurredAtISO: longAlphaMeeting.StartsAt,
        ParticipantPersonIDs: [actors.LukasBrennerPersonID],
        OrganizationIDs: [actors.FederationCompanyID],
    });
    const longUidMailbox2Projection = orchestrator.ProjectMailboxCalendarToActivity({
        MailboxOwnerUserID: actors.RubenCastellanosUserID,
        MailboxEmail: actors.RubenCastellanosEmail,
        ProviderKind: 'CalDAV',
        ProviderEventID: 'caldav-ruben-long-2',
        RawICalUID: longUidVariantB,
        CanonicalMeetingID: longAlphaMeeting.ID,
        Subject: longAlphaMeeting.Name,
        OccurredAtISO: longAlphaMeeting.StartsAt,
        ParticipantPersonIDs: [actors.LukasBrennerPersonID],
        OrganizationIDs: [actors.FederationCompanyID],
    });
    const distinctLongUidProjection = orchestrator.ProjectMailboxCalendarToActivity({
        MailboxOwnerUserID: actors.IngridHallowayUserID,
        MailboxEmail: actors.IngridHallowayEmail,
        ProviderKind: 'CalDAV',
        ProviderEventID: 'caldav-ingrid-long-3',
        RawICalUID: longUidDistinct,
        CanonicalMeetingID: longBetaMeeting.ID,
        Subject: longBetaMeeting.Name,
        OccurredAtISO: longBetaMeeting.StartsAt,
        ParticipantPersonIDs: [actors.LukasBrennerPersonID],
        OrganizationIDs: [actors.FederationCompanyID],
    });

    const recurringICalUid = 'icf-weekly-standards-standup-series@morecheese.example';
    const recurringThreadId = 'series-thread-icf-standards-weekly';
    const week1Meeting = orchestrator.MaterializeCanonicalMeeting({
        ICalUID: recurringICalUid,
        MeetingType: 'Team Huddle',
        Name: 'ICF Standards Weekly Standup — Week 1',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-12T15:00:00.000Z',
        EndsAtISO: '2026-10-12T15:15:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'MJ Meet — Standards Desk',
        OrganizerPersonID: actors.DanielleOkaforPersonID,
        OrganizerPersonName: actors.DanielleOkaforName,
        IsRecurringOccurrence: true,
        OrganizationIDs: [actors.FederationCompanyID],
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    }).Meeting;
    const week2Meeting = orchestrator.MaterializeCanonicalMeeting({
        ICalUID: recurringICalUid,
        MeetingType: 'Team Huddle',
        Name: 'ICF Standards Weekly Standup — Week 2',
        Visibility: 'Standard',
        StartsAtISO: '2026-10-19T15:00:00.000Z',
        EndsAtISO: '2026-10-19T15:15:00.000Z',
        TimeZone: 'America/Chicago',
        Location: 'MJ Meet — Standards Desk',
        OrganizerPersonID: actors.DanielleOkaforPersonID,
        OrganizerPersonName: actors.DanielleOkaforName,
        IsRecurringOccurrence: true,
        OrganizationIDs: [actors.FederationCompanyID],
        AudienceRoleIDs: [ICF_ROLE_IDS.StaffMember],
    }).Meeting;

    const recurringWeek1Projection = orchestrator.ProjectMailboxCalendarToActivity({
        MailboxOwnerUserID: actors.DesmondOyelaranUserID,
        MailboxEmail: actors.DesmondOyelaranEmail,
        ProviderKind: 'MicrosoftGraph',
        ProviderEventID: 'AAMkAD-SERIES-W1',
        RawICalUID: recurringICalUid,
        ExternalThreadID: recurringThreadId,
        CanonicalMeetingID: week1Meeting.ID,
        Subject: week1Meeting.Name,
        OccurredAtISO: week1Meeting.StartsAt,
        ParticipantPersonIDs: [actors.DanielleOkaforPersonID],
        OrganizationIDs: [actors.FederationCompanyID],
    });
    const recurringWeek2Projection = orchestrator.ProjectMailboxCalendarToActivity({
        MailboxOwnerUserID: actors.DesmondOyelaranUserID,
        MailboxEmail: actors.DesmondOyelaranEmail,
        ProviderKind: 'MicrosoftGraph',
        ProviderEventID: 'AAMkAD-SERIES-W2',
        RawICalUID: recurringICalUid,
        ExternalThreadID: recurringThreadId,
        CanonicalMeetingID: week2Meeting.ID,
        Subject: week2Meeting.Name,
        OccurredAtISO: week2Meeting.StartsAt,
        ParticipantPersonIDs: [actors.DanielleOkaforPersonID],
        OrganizationIDs: [actors.FederationCompanyID],
    });

    // ── Stage 5: tasks.party.meetings Record Digest Evaluation & Security Isolation ──────────
    const executiveBuilder: DigestBuildUserContext = {
        UserID: actors.MargueriteAshdownUserID,
        DisplayName: actors.MargueriteAshdownName,
        RoleIDs: [ICF_ROLE_IDS.StaffMember, ICF_ROLE_IDS.ExecutiveOfficer],
    };

    const organizationDigest = orchestrator.EvaluatePartyMeetingsDigest({
        DigestTypeKey: 'common.organization.profile',
        TargetRecordID: actors.AlpineVatOrgID,
        TargetLabel: actors.AlpineVatOrgName,
        BuildUser: executiveBuilder,
        ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    });

    const personDigest = orchestrator.EvaluatePartyMeetingsDigest({
        DigestTypeKey: 'common.person.professional',
        TargetRecordID: actors.LukasBrennerPersonID,
        TargetLabel: actors.LukasBrennerName,
        BuildUser: executiveBuilder,
        ReaderRoleID: ICF_ROLE_IDS.StaffMember,
    });

    const flsRestrictedDigest = orchestrator.EvaluatePartyMeetingsDigest({
        DigestTypeKey: 'common.organization.profile',
        TargetRecordID: actors.AlpineVatOrgID,
        TargetLabel: actors.AlpineVatOrgName,
        BuildUser: executiveBuilder,
        ReaderRoleID: ICF_ROLE_IDS.StaffMember,
        DeniedFieldsByEntity: {
            [MEETING_SPINE_ENTITIES.TasksMeetings]: ['Name', 'Location', 'StartsAt', '__mj_UpdatedAt'],
            [MEETING_SPINE_ENTITIES.MeetingNotes]: ['Body', 'Title'],
            [MEETING_SPINE_ENTITIES.MeetingDecisions]: ['DecisionText', 'Title'],
        },
    });

    const staffOnlyBuilder: DigestBuildUserContext = {
        UserID: actors.DesmondOyelaranUserID,
        DisplayName: actors.DesmondOyelaranName,
        RoleIDs: [ICF_ROLE_IDS.StaffMember],
    };
    const audienceIsolatedDigest = orchestrator.EvaluatePartyMeetingsDigest({
        DigestTypeKey: 'common.organization.profile',
        TargetRecordID: actors.AlpineVatOrgID,
        TargetLabel: actors.AlpineVatOrgName,
        BuildUser: staffOnlyBuilder,
        ReaderRoleID: ICF_ROLE_IDS.GovernanceBoard,
    });

    return {
        Orchestrator: orchestrator,
        Result: {
            Stage1: {
                InitialBooking: initialBooking,
                ReplayBooking: replayBooking,
                RescheduledBooking: rescheduledBooking,
            },
            Stage2: {
                InitialMaterialize: initialMaterialize,
                ReplayMaterialize: replayMaterialize,
                RescheduleMaterialize: rescheduleMaterialize,
                CommitteeGovernanceMeeting: committeeGovernanceMeeting,
                TeamHuddleMeeting: teamHuddleMeeting,
                AdvisoryIsaMeeting: advisoryIsaMeeting,
            },
            Stage3: {
                DiscoveryFollowUps: discoveryFollowUps,
                ReplayFollowUps: replayFollowUps,
                PrivateClampedFollowUps: privateClampedFollowUps,
                PrivateWideningRefusedFollowUps: privateWideningRefusedFollowUps,
            },
            Stage4: {
                Mailbox1Projection: mailbox1Projection,
                Mailbox2Projection: mailbox2Projection,
                Mailbox3Projection: mailbox3Projection,
                LongUidMailbox1Projection: longUidMailbox1Projection,
                LongUidMailbox2Projection: longUidMailbox2Projection,
                DistinctLongUidProjection: distinctLongUidProjection,
                RecurringWeek1Projection: recurringWeek1Projection,
                RecurringWeek2Projection: recurringWeek2Projection,
            },
            Stage5: {
                OrganizationDigest: organizationDigest,
                PersonDigest: personDigest,
                FlsRestrictedDigest: flsRestrictedDigest,
                AudienceIsolatedDigest: audienceIsolatedDigest,
            },
        },
    };
}
