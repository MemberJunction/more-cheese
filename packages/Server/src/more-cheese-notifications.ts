/**
 * @fileoverview Server-side Unified Inbox notification orchestration for More Cheese (ICF).
 *
 * Routes all notifications strictly through `NotificationEngine.Instance.SendNotification`
 * (never direct `MJ: User Notifications` entity creation) and stamps `ActionCompletedAt`
 * on open action-required notifications when underlying certifications are renewed.
 *
 * Shipped showcase notification types (see `metadata/notification-types/.more-cheese-notification-types.json`):
 *   1. `More Cheese: Certification Expiring`  — Normal priority, NeedsAction=true, InApp + Email
 *   2. `More Cheese: Competition Entry Judged` — Low priority, NeedsAction=false, InApp only
 *
 * Note on deduplication: Flagship ICF Flow workflows `MC-1`–`MC-6` in `icf-workflows.ts`
 * naturally exercise core `Agent Feedback Request` / `Agent Completion` and Tier 1/2 BizApps
 * notifications; no duplicate bespoke notification types are created for `MC-1`–`MC-6`.
 *
 * @module @mj-biz-apps/more-cheese-server
 */

import {
    LogError,
    LogStatus,
    RunView,
    type RunViewParams,
    type RunViewResult,
    type UserInfo,
} from '@memberjunction/core';
import { BaseSingleton, EscapeSQLString, NormalizeUUID } from '@memberjunction/global';
import {
    NotificationEngine,
    type NotificationResult,
    type SendNotificationParams,
} from '@memberjunction/notifications';
import type {
    morecheeseeventsCompetitionEntryEntityType,
    morecheeselearningMemberCertificationEntityType,
} from '@mj-biz-apps/more-cheese-entities';

/** Canonical `MJ: User Notification Types.Name` values shipped by More Cheese. */
export const MORE_CHEESE_NOTIFICATION_TYPES = Object.freeze({
    CERTIFICATION_EXPIRING: 'More Cheese: Certification Expiring',
    COMPETITION_ENTRY_JUDGED: 'More Cheese: Competition Entry Judged',
} as const);

/** Canonical `MJ: User Notification Types.ID` primary keys matching `metadata/notification-types/.more-cheese-notification-types.json`. */
export const MORE_CHEESE_NOTIFICATION_TYPE_IDS = Object.freeze({
    CERTIFICATION_EXPIRING: 'FD70050A-46E4-4907-809A-23DBB126D838',
    COMPETITION_ENTRY_JUDGED: 'B3794F90-54BC-4E71-AEFE-452655A0AE3B',
} as const);

/** Entity names referenced by More Cheese Unified Inbox notifications. */
export const MORE_CHEESE_NOTIFICATION_ENTITIES = Object.freeze({
    MEMBER_CERTIFICATIONS: 'MoreCheese: Member Certifications',
    COMPETITION_ENTRIES: 'MoreCheese: Competition Entries',
    PEOPLE: 'MJ_BizApps_Common: People',
    USERS: 'MJ: Users',
    USER_NOTIFICATIONS: 'MJ: User Notifications',
} as const);

/** Default rolling window (in days) prior to expiration during which expiring-certification alerts fire. */
export const CERTIFICATION_EXPIRY_WINDOW_DAYS = 30;

/**
 * Canonical ICF staff `MJ: Users.ID` values from `config/users/.staff-users.json` who oversee
 * membership and certification renewals (Desmond Oyelaran — VP, Membership; Wei-Lin Tsai —
 * Membership Operations Analyst).
 */
export const ICF_MEMBERSHIP_COORDINATOR_USER_IDS: ReadonlyArray<string> = Object.freeze([
    'AEC60CE2-171F-56A4-85B4-D85E88724414',
    '4DD2FE1E-65D9-52F5-9623-A4592C8BF9EC',
]);

/** Priority values recognized by MemberJunction Edge 10 Unified Inbox notifications. */
export type UnifiedInboxNotificationPriority = 'Low' | 'Normal' | 'High';

/**
 * Edge-10-compatible extension of `SendNotificationParams` allowing `priority`, `needsAction`,
 * `sourceApplicationId`, and `allowFallbackEmail` to compile cleanly against `6.3.0-edge.8`
 * and pass natively into `NotificationEngine.Instance.SendNotification` on Edge 10+.
 */
export interface UnifiedInboxNotificationParams extends SendNotificationParams {
    priority?: UnifiedInboxNotificationPriority;
    needsAction?: boolean;
    sourceApplicationId?: string;
    allowFallbackEmail?: boolean;
}

/** Derived status union from generated `MoreCheese: Member Certifications` schema. */
export type MemberCertificationStatus = morecheeselearningMemberCertificationEntityType['Status'];

/** Derived result union from generated `MoreCheese: Competition Entries` schema. */
export type CompetitionEntryResult = morecheeseeventsCompetitionEntryEntityType['Result'];

/** Minimal member certification projection required for expiry notifications. */
export interface MemberCertificationNotificationRecord {
    readonly ID: string;
    readonly MemberCertKey?: string | null;
    readonly PersonID: string;
    readonly CertificationID: string;
    readonly Status: MemberCertificationStatus;
    readonly ExpiresOn: Date | string | null;
    readonly Person?: string | null;
    readonly Certification?: string | null;
}

/** Minimal competition entry projection required for judging notifications. */
export interface CompetitionEntryNotificationRecord {
    readonly ID: string;
    readonly EntryKey?: string | null;
    readonly PersonID: string;
    readonly OrganizationID?: string | null;
    readonly EntryYear: number;
    readonly Category: string;
    readonly ProductName: string;
    readonly Result: CompetitionEntryResult;
    readonly Person?: string | null;
    readonly Organization?: string | null;
}

/** Result of evaluating whether a certification falls within the expiration alert window. */
export interface CertificationExpiryWindowEvaluation {
    readonly IsExpiring: boolean;
    readonly DaysRemaining: number | null;
    readonly ExpiresDateIso: string | null;
}

/** Transition payload used to determine whether a certification save resolves open expiry alerts. */
export interface CertificationRenewalTransitionInput {
    readonly PreviousStatus: MemberCertificationStatus | null;
    readonly PreviousExpiresOn: Date | string | null;
    readonly CurrentStatus: MemberCertificationStatus;
    readonly CurrentExpiresOn: Date | string | null;
    readonly ReferenceDate?: Date;
    readonly WindowDays?: number;
}

/** Transition payload used to determine whether a competition entry save finalized judging. */
export interface CompetitionEntryJudgedTransitionInput {
    readonly WasNew: boolean;
    readonly PreviousResult: CompetitionEntryResult | null;
    readonly CurrentResult: CompetitionEntryResult;
}

/** Options for sending a single certification-expiring notification set. */
export interface NotifyCertificationExpiringOptions {
    readonly ReferenceDate?: Date;
    readonly WindowDays?: number;
    readonly MemberUserIdOverride?: string | null;
    readonly CoordinatorUserIdsOverride?: ReadonlyArray<string>;
    readonly SkipDeduplication?: boolean;
    readonly SourceApplicationId?: string;
}

/** Options for running the scheduled/batch check of expiring member certifications. */
export interface CheckExpiringCertificationsOptions {
    readonly ReferenceDate?: Date;
    readonly WindowDays?: number;
    readonly CoordinatorUserIdsOverride?: ReadonlyArray<string>;
    readonly MaxRows?: number;
    readonly SourceApplicationId?: string;
}

/** Options for notifying an entrant that a competition entry has been judged. */
export interface NotifyCompetitionEntryJudgedOptions {
    readonly RecipientUserIdOverride?: string | null;
    readonly SkipDeduplication?: boolean;
    readonly SourceApplicationId?: string;
}

/** Options for stamping `ActionCompletedAt` on open `MJ: User Notifications` rows. */
export interface StampActionCompletedOptions {
    readonly NotificationTypeId?: string;
    readonly UserId?: string;
    readonly CompletedAt?: Date;
}

/** Summary of a single notification dispatch operation (may target 1+ recipients). */
export interface NotificationDispatchSummary {
    readonly SentCount: number;
    readonly SkippedDuplicateCount: number;
    readonly SkippedNoRecipientCount: number;
    readonly RecipientUserIds: ReadonlyArray<string>;
    readonly NotificationIds: ReadonlyArray<string>;
    readonly Errors: ReadonlyArray<string>;
}

/** Summary of a batch scan for certifications expiring within the rolling window. */
export interface ExpiringCertificationsCheckSummary extends NotificationDispatchSummary {
    readonly CheckedCount: number;
    readonly ExpiringCount: number;
}

/** Summary of stamping `ActionCompletedAt` across open notification rows. */
export interface StampActionCompletedResult {
    readonly MatchedCount: number;
    readonly StampedCount: number;
    readonly FailedCount: number;
    readonly SkippedPreEdge10: boolean;
    readonly Errors: ReadonlyArray<string>;
}

/** Minimal entity contract needed to stamp `ActionCompletedAt` on a notification row. */
export interface ActionCompletableNotificationRow {
    Set(fieldName: string, value: unknown): void;
    Save(): Promise<boolean>;
    readonly LatestResult?: { readonly CompleteMessage?: string } | null;
}

/** Injectable runtime dependencies allowing deterministic DB-free unit testing. */
export interface MoreCheeseNotificationDependencies {
    readonly ensureEngineConfigured?: (contextUser: UserInfo) => Promise<void>;
    readonly sendNotification?: (
        params: UnifiedInboxNotificationParams,
        contextUser: UserInfo
    ) => Promise<NotificationResult>;
    readonly runView?: <T>(
        params: RunViewParams,
        contextUser: UserInfo
    ) => Promise<RunViewResult<T>>;
    readonly now?: () => Date;
}

interface SimpleIdRow {
    readonly ID: string;
}

interface SimplePersonRow {
    readonly ID: string;
    readonly Email: string | null;
}

const MS_PER_DAY = 86_400_000;
const MISSING_ACTION_COMPLETED_COLUMN_RE =
    /(?:invalid column name[^a-z0-9_]*actioncompletedat|column[^a-z0-9_]*actioncompletedat[^a-z0-9_]*does not exist)/i;

/** Parses a `Date` or ISO date string into UTC midnight milliseconds, or `null` when invalid. */
function parseUtcDayStartMs(value: Date | string | null | undefined): number | null {
    if (value == null) {
        return null;
    }
    if (typeof value === 'string') {
        const trimmed = value.trim();
        const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
        if (dateOnlyMatch) {
            const year = Number(dateOnlyMatch[1]);
            const month = Number(dateOnlyMatch[2]) - 1;
            const day = Number(dateOnlyMatch[3]);
            return Date.UTC(year, month, day);
        }
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) {
            return null;
        }
        return Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
    }
    if (Number.isNaN(value.getTime())) {
        return null;
    }
    return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
}

/** Formats UTC midnight milliseconds as `YYYY-MM-DD`. */
function formatUtcIsoDate(utcDayStartMs: number): string {
    return new Date(utcDayStartMs).toISOString().slice(0, 10);
}

/** Returns true when a `RunView` error indicates a pre-Edge-10 schema without `ActionCompletedAt`. */
function isMissingActionCompletedColumnError(errorMessage: string | null | undefined): boolean {
    return typeof errorMessage === 'string' && MISSING_ACTION_COMPLETED_COLUMN_RE.test(errorMessage);
}

/** Deduplicates non-empty user IDs case-insensitively while preserving order. */
function dedupeUserIds(userIds: ReadonlyArray<string | null | undefined>): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of userIds) {
        if (raw == null) {
            continue;
        }
        const trimmed = raw.trim();
        if (trimmed.length === 0) {
            continue;
        }
        const normalized = NormalizeUUID(trimmed);
        if (!seen.has(normalized)) {
            seen.add(normalized);
            result.push(trimmed);
        }
    }
    return result;
}

/**
 * Evaluates whether a `MoreCheese: Member Certifications` record is `Awarded` and expiring
 * within `[0, windowDays]` UTC calendar days from `referenceDate`.
 */
export function IsCertificationExpiringWithinWindow(
    certification: Pick<MemberCertificationNotificationRecord, 'Status' | 'ExpiresOn'>,
    referenceDate: Date = new Date(),
    windowDays: number = CERTIFICATION_EXPIRY_WINDOW_DAYS
): CertificationExpiryWindowEvaluation {
    if (certification.Status !== 'Awarded' || certification.ExpiresOn == null) {
        return { IsExpiring: false, DaysRemaining: null, ExpiresDateIso: null };
    }
    const expiresDayMs = parseUtcDayStartMs(certification.ExpiresOn);
    const referenceDayMs = parseUtcDayStartMs(referenceDate);
    if (expiresDayMs == null || referenceDayMs == null) {
        return { IsExpiring: false, DaysRemaining: null, ExpiresDateIso: null };
    }
    const daysRemaining = Math.round((expiresDayMs - referenceDayMs) / MS_PER_DAY);
    const isExpiring = daysRemaining >= 0 && daysRemaining <= windowDays;
    return {
        IsExpiring: isExpiring,
        DaysRemaining: daysRemaining,
        ExpiresDateIso: formatUtcIsoDate(expiresDayMs),
    };
}

/**
 * Determines whether saving a `MoreCheese: Member Certifications` record resolves any open
 * `More Cheese: Certification Expiring` action-required notifications (either renewed with an
 * extended expiration outside the alert window, re-awarded from `Expired`/`InProgress`, or
 * closed via `Withdrawn`).
 */
export function IsCertificationRenewalTransition(
    input: CertificationRenewalTransitionInput
): boolean {
    const referenceDate = input.ReferenceDate ?? new Date();
    const windowDays = input.WindowDays ?? CERTIFICATION_EXPIRY_WINDOW_DAYS;

    if (input.CurrentStatus === 'Withdrawn' && input.PreviousStatus !== 'Withdrawn') {
        return true;
    }

    if (input.CurrentStatus !== 'Awarded') {
        return false;
    }

    const currentExpiryMs = parseUtcDayStartMs(input.CurrentExpiresOn);
    const previousExpiryMs = parseUtcDayStartMs(input.PreviousExpiresOn);
    const referenceDayMs = parseUtcDayStartMs(referenceDate);
    const outsideWindow =
        currentExpiryMs == null ||
        (referenceDayMs != null && Math.round((currentExpiryMs - referenceDayMs) / MS_PER_DAY) > windowDays);

    if (
        input.PreviousStatus != null &&
        input.PreviousStatus !== 'Awarded' &&
        outsideWindow
    ) {
        return true;
    }

    if (
        currentExpiryMs != null &&
        previousExpiryMs != null &&
        currentExpiryMs > previousExpiryMs &&
        outsideWindow
    ) {
        return true;
    }

    return false;
}

/**
 * Determines whether saving a `MoreCheese: Competition Entries` record finalized award judging
 * (`Result` set to a medal outcome `'Gold' | 'Silver' | 'Bronze'` either on a new finalized row
 * or transitioning from `'None'`).
 */
export function IsCompetitionEntryJudgedTransition(
    input: CompetitionEntryJudgedTransitionInput
): boolean {
    if (input.CurrentResult === 'None') {
        return false;
    }
    if (input.WasNew) {
        return true;
    }
    return input.PreviousResult !== input.CurrentResult;
}

/** Formats a competition entry `Result` value into a reader-friendly award label. */
export function FormatCompetitionAwardLabel(result: CompetitionEntryResult): string {
    switch (result) {
        case 'Gold':
            return 'Gold Medal';
        case 'Silver':
            return 'Silver Medal';
        case 'Bronze':
            return 'Bronze Medal';
        case 'None':
            return 'Judging Finalized';
    }
}

/**
 * Server-side Unified Inbox notification coordinator for More Cheese.
 *
 * Uses `BaseSingleton` for the process-global production instance (`MoreCheeseNotificationService.Instance`)
 * and exposes `CreateWithDependencies(...)` for isolated unit tests.
 */
export class MoreCheeseNotificationService extends BaseSingleton<MoreCheeseNotificationService> {
    private readonly deps: MoreCheeseNotificationDependencies;
    private engineConfigured = false;

    public constructor(deps: MoreCheeseNotificationDependencies = {}) {
        super();
        this.deps = deps;
    }

    /** Returns the process-global singleton instance. */
    public static get Instance(): MoreCheeseNotificationService {
        return MoreCheeseNotificationService.getInstance<MoreCheeseNotificationService>();
    }

    /** Creates an isolated service instance backed by caller-provided dependencies (for unit tests). */
    public static CreateWithDependencies(
        deps: MoreCheeseNotificationDependencies
    ): MoreCheeseNotificationService {
        return new MoreCheeseNotificationService(deps);
    }

    /**
     * Scans all `Awarded` `MoreCheese: Member Certifications` expiring within the rolling
     * 30-day window and dispatches deduplicated `More Cheese: Certification Expiring`
     * notifications to each linked member user and the membership coordinator(s).
     */
    public async CheckExpiringCertifications(
        contextUser: UserInfo,
        options: CheckExpiringCertificationsOptions = {}
    ): Promise<ExpiringCertificationsCheckSummary> {
        const referenceDate = options.ReferenceDate ?? this.currentDate();
        const windowDays = options.WindowDays ?? CERTIFICATION_EXPIRY_WINDOW_DAYS;
        const refStartMs = parseUtcDayStartMs(referenceDate) ?? Date.now();
        const windowStartIso = formatUtcIsoDate(refStartMs);
        const windowEndIso = formatUtcIsoDate(refStartMs + windowDays * MS_PER_DAY);

        const viewResult = await this.executeRunView<MemberCertificationNotificationRecord>(
            {
                EntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.MEMBER_CERTIFICATIONS,
                ExtraFilter:
                    `Status='Awarded' AND ExpiresOn IS NOT NULL ` +
                    `AND ExpiresOn >= '${EscapeSQLString(windowStartIso)}' ` +
                    `AND ExpiresOn <= '${EscapeSQLString(windowEndIso)}'`,
                Fields: [
                    'ID',
                    'MemberCertKey',
                    'PersonID',
                    'CertificationID',
                    'Status',
                    'ExpiresOn',
                    'Person',
                    'Certification',
                ],
                OrderBy: 'ExpiresOn ASC',
                MaxRows: options.MaxRows ?? 500,
                ResultType: 'simple',
            },
            contextUser
        );

        if (!viewResult.Success) {
            const errorMessage =
                viewResult.ErrorMessage || 'Failed to query expiring member certifications';
            LogError(`MoreCheeseNotificationService.CheckExpiringCertifications: ${errorMessage}`);
            return {
                CheckedCount: 0,
                ExpiringCount: 0,
                SentCount: 0,
                SkippedDuplicateCount: 0,
                SkippedNoRecipientCount: 0,
                RecipientUserIds: [],
                NotificationIds: [],
                Errors: [errorMessage],
            };
        }

        const rows = viewResult.Results ?? [];
        const expiringRows = rows.filter(
            (row) => IsCertificationExpiringWithinWindow(row, referenceDate, windowDays).IsExpiring
        );

        if (expiringRows.length === 0) {
            return {
                CheckedCount: rows.length,
                ExpiringCount: 0,
                SentCount: 0,
                SkippedDuplicateCount: 0,
                SkippedNoRecipientCount: 0,
                RecipientUserIds: [],
                NotificationIds: [],
                Errors: [],
            };
        }

        const coordinatorIds = await this.resolveMembershipCoordinatorUserIds(
            contextUser,
            options.CoordinatorUserIdsOverride
        );
        const personUserCache = new Map<string, string | null>();
        const uniquePersonIds = dedupeUserIds(expiringRows.map((row) => row.PersonID));
        for (const personId of uniquePersonIds) {
            const linkedUserId = await this.resolveLinkedUserIdForPerson(personId, contextUser);
            personUserCache.set(NormalizeUUID(personId), linkedUserId);
        }

        let sentCount = 0;
        let skippedDuplicateCount = 0;
        let skippedNoRecipientCount = 0;
        const recipientUserIds: string[] = [];
        const notificationIds: string[] = [];
        const errors: string[] = [];

        for (const cert of expiringRows) {
            const memberUserId = personUserCache.get(NormalizeUUID(cert.PersonID)) ?? null;
            const summary = await this.NotifyCertificationExpiring(cert, contextUser, {
                ReferenceDate: referenceDate,
                WindowDays: windowDays,
                MemberUserIdOverride: memberUserId,
                CoordinatorUserIdsOverride: coordinatorIds,
                SourceApplicationId: options.SourceApplicationId,
            });
            sentCount += summary.SentCount;
            skippedDuplicateCount += summary.SkippedDuplicateCount;
            skippedNoRecipientCount += summary.SkippedNoRecipientCount;
            recipientUserIds.push(...summary.RecipientUserIds);
            notificationIds.push(...summary.NotificationIds);
            errors.push(...summary.Errors);
        }

        return {
            CheckedCount: rows.length,
            ExpiringCount: expiringRows.length,
            SentCount: sentCount,
            SkippedDuplicateCount: skippedDuplicateCount,
            SkippedNoRecipientCount: skippedNoRecipientCount,
            RecipientUserIds: dedupeUserIds(recipientUserIds),
            NotificationIds: notificationIds,
            Errors: errors,
        };
    }

    /**
     * Dispatches `More Cheese: Certification Expiring` (`priority: 'Normal'`, `needsAction: true`)
     * to the certification holder's linked MJ user and the membership coordinator(s) when the
     * certification is expiring within the configured window.
     */
    public async NotifyCertificationExpiring(
        certification: MemberCertificationNotificationRecord,
        contextUser: UserInfo,
        options: NotifyCertificationExpiringOptions = {}
    ): Promise<NotificationDispatchSummary> {
        const referenceDate = options.ReferenceDate ?? this.currentDate();
        const windowDays = options.WindowDays ?? CERTIFICATION_EXPIRY_WINDOW_DAYS;
        const evaluation = IsCertificationExpiringWithinWindow(
            certification,
            referenceDate,
            windowDays
        );

        if (!evaluation.IsExpiring || evaluation.DaysRemaining == null || evaluation.ExpiresDateIso == null) {
            return {
                SentCount: 0,
                SkippedDuplicateCount: 0,
                SkippedNoRecipientCount: 0,
                RecipientUserIds: [],
                NotificationIds: [],
                Errors: [],
            };
        }

        const memberUserId =
            options.MemberUserIdOverride !== undefined
                ? options.MemberUserIdOverride
                : await this.resolveLinkedUserIdForPerson(certification.PersonID, contextUser);

        const coordinatorUserIds = await this.resolveMembershipCoordinatorUserIds(
            contextUser,
            options.CoordinatorUserIdsOverride
        );

        const recipients = dedupeUserIds([memberUserId, ...coordinatorUserIds]);
        if (recipients.length === 0) {
            return {
                SentCount: 0,
                SkippedDuplicateCount: 0,
                SkippedNoRecipientCount: 1,
                RecipientUserIds: [],
                NotificationIds: [],
                Errors: [],
            };
        }

        await this.ensureEngineConfigured(contextUser);

        const memberName = certification.Person?.trim() || 'ICF Member';
        const certName = certification.Certification?.trim() || 'ICF Certification';
        const daysText =
            evaluation.DaysRemaining === 0
                ? 'today'
                : evaluation.DaysRemaining === 1
                    ? 'in 1 day'
                    : `in ${evaluation.DaysRemaining} days`;
        const normalizedMemberId = memberUserId ? NormalizeUUID(memberUserId) : null;

        let sentCount = 0;
        let skippedDuplicateCount = 0;
        const deliveredRecipients: string[] = [];
        const notificationIds: string[] = [];
        const errors: string[] = [];

        for (const recipientUserId of recipients) {
            if (!options.SkipDeduplication) {
                const alreadyOpen = await this.hasOpenNotification(
                    recipientUserId,
                    certification.ID,
                    MORE_CHEESE_NOTIFICATION_TYPE_IDS.CERTIFICATION_EXPIRING,
                    contextUser
                );
                if (alreadyOpen) {
                    skippedDuplicateCount += 1;
                    continue;
                }
            }

            const isMemberRecipient =
                normalizedMemberId != null && NormalizeUUID(recipientUserId) === normalizedMemberId;
            const recipientRole = isMemberRecipient ? 'Member' : 'Coordinator';
            const title = isMemberRecipient
                ? `Certification Expiring: ${certName}`
                : `Member Certification Expiring: ${memberName} — ${certName}`;
            const message = isMemberRecipient
                ? `Your ${certName} certification expires ${daysText} (${evaluation.ExpiresDateIso}). Please submit your renewal to keep your ICF credential active.`
                : `${memberName}'s ${certName} certification expires ${daysText} (${evaluation.ExpiresDateIso}). Follow up to ensure timely renewal.`;

            const params: UnifiedInboxNotificationParams = {
                userId: recipientUserId,
                typeNameOrId: MORE_CHEESE_NOTIFICATION_TYPES.CERTIFICATION_EXPIRING,
                title,
                message,
                priority: 'Normal',
                needsAction: true,
                resourceEntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.MEMBER_CERTIFICATIONS,
                resourceRecordId: certification.ID,
                sourceApplicationId: options.SourceApplicationId,
                resourceConfiguration: {
                    Entity: MORE_CHEESE_NOTIFICATION_ENTITIES.MEMBER_CERTIFICATIONS,
                    RecordID: certification.ID,
                    PersonID: certification.PersonID,
                    CertificationID: certification.CertificationID,
                    MemberCertKey: certification.MemberCertKey ?? null,
                    ExpiresOn: evaluation.ExpiresDateIso,
                    DaysRemaining: evaluation.DaysRemaining,
                    RecipientRole: recipientRole,
                },
                templateData: {
                    memberName,
                    certificationName: certName,
                    memberCertKey: certification.MemberCertKey ?? '',
                    expiresOn: evaluation.ExpiresDateIso,
                    daysRemaining: evaluation.DaysRemaining,
                    recipientRole,
                },
            };

            const result = await this.dispatchNotification(params, contextUser);
            if (result.success) {
                sentCount += 1;
                deliveredRecipients.push(recipientUserId);
                if (result.inAppNotificationId) {
                    notificationIds.push(result.inAppNotificationId);
                }
            } else {
                const detail = (result.errors ?? []).join('; ') || 'NotificationEngine delivery failed';
                errors.push(`Recipient ${recipientUserId}: ${detail}`);
                LogError(
                    `MoreCheeseNotificationService.NotifyCertificationExpiring(${certification.ID}, ${recipientUserId}): ${detail}`
                );
            }
        }

        return {
            SentCount: sentCount,
            SkippedDuplicateCount: skippedDuplicateCount,
            SkippedNoRecipientCount: 0,
            RecipientUserIds: deliveredRecipients,
            NotificationIds: notificationIds,
            Errors: errors,
        };
    }

    /**
     * Stamps `ActionCompletedAt` on all open `More Cheese: Certification Expiring` notifications
     * linked to `certificationId` once the certification has been renewed or closed.
     */
    public async StampCertificationRenewed(
        certificationId: string,
        contextUser: UserInfo,
        completedAt?: Date
    ): Promise<StampActionCompletedResult> {
        return this.StampNotificationsActionCompleted(certificationId, contextUser, {
            NotificationTypeId: MORE_CHEESE_NOTIFICATION_TYPE_IDS.CERTIFICATION_EXPIRING,
            CompletedAt: completedAt,
        });
    }

    /**
     * Dispatches `More Cheese: Competition Entry Judged` (`priority: 'Low'`, `needsAction: false`)
     * to the entrant member's linked MJ user when competition judging/scoring is finalized.
     */
    public async NotifyCompetitionEntryJudged(
        entry: CompetitionEntryNotificationRecord,
        contextUser: UserInfo,
        options: NotifyCompetitionEntryJudgedOptions = {}
    ): Promise<NotificationDispatchSummary> {
        const recipientUserId =
            options.RecipientUserIdOverride !== undefined
                ? options.RecipientUserIdOverride
                : await this.resolveLinkedUserIdForPerson(entry.PersonID, contextUser);

        if (!recipientUserId || recipientUserId.trim().length === 0) {
            return {
                SentCount: 0,
                SkippedDuplicateCount: 0,
                SkippedNoRecipientCount: 1,
                RecipientUserIds: [],
                NotificationIds: [],
                Errors: [],
            };
        }

        if (!options.SkipDeduplication) {
            const alreadyNotified = await this.hasExistingNotification(
                recipientUserId,
                entry.ID,
                MORE_CHEESE_NOTIFICATION_TYPE_IDS.COMPETITION_ENTRY_JUDGED,
                contextUser
            );
            if (alreadyNotified) {
                return {
                    SentCount: 0,
                    SkippedDuplicateCount: 1,
                    SkippedNoRecipientCount: 0,
                    RecipientUserIds: [],
                    NotificationIds: [],
                    Errors: [],
                };
            }
        }

        await this.ensureEngineConfigured(contextUser);

        const awardLabel = FormatCompetitionAwardLabel(entry.Result);
        const entrantName = entry.Person?.trim() || 'ICF Entrant';
        const title = `Competition Entry Judged: ${entry.ProductName} (${awardLabel})`;
        const message =
            entry.Result === 'None'
                ? `Judging has been finalized for your ${entry.EntryYear} ${entry.Category} entry "${entry.ProductName}". View the entry record for full competition details.`
                : `Congratulations, ${entrantName}! Your ${entry.EntryYear} ${entry.Category} entry "${entry.ProductName}" was awarded ${awardLabel}.`;

        const params: UnifiedInboxNotificationParams = {
            userId: recipientUserId,
            typeNameOrId: MORE_CHEESE_NOTIFICATION_TYPES.COMPETITION_ENTRY_JUDGED,
            title,
            message,
            priority: 'Low',
            needsAction: false,
            resourceEntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.COMPETITION_ENTRIES,
            resourceRecordId: entry.ID,
            sourceApplicationId: options.SourceApplicationId,
            resourceConfiguration: {
                Entity: MORE_CHEESE_NOTIFICATION_ENTITIES.COMPETITION_ENTRIES,
                RecordID: entry.ID,
                PersonID: entry.PersonID,
                OrganizationID: entry.OrganizationID ?? null,
                EntryKey: entry.EntryKey ?? null,
                EntryYear: entry.EntryYear,
                Category: entry.Category,
                ProductName: entry.ProductName,
                Result: entry.Result,
                AwardLabel: awardLabel,
            },
            templateData: {
                entrantName,
                productName: entry.ProductName,
                category: entry.Category,
                entryYear: entry.EntryYear,
                result: entry.Result,
                awardLabel,
                entryKey: entry.EntryKey ?? '',
            },
        };

        const result = await this.dispatchNotification(params, contextUser);
        if (!result.success) {
            const detail = (result.errors ?? []).join('; ') || 'NotificationEngine delivery failed';
            LogError(
                `MoreCheeseNotificationService.NotifyCompetitionEntryJudged(${entry.ID}, ${recipientUserId}): ${detail}`
            );
            return {
                SentCount: 0,
                SkippedDuplicateCount: 0,
                SkippedNoRecipientCount: 0,
                RecipientUserIds: [],
                NotificationIds: [],
                Errors: [`Recipient ${recipientUserId}: ${detail}`],
            };
        }

        return {
            SentCount: 1,
            SkippedDuplicateCount: 0,
            SkippedNoRecipientCount: 0,
            RecipientUserIds: [recipientUserId],
            NotificationIds: result.inAppNotificationId ? [result.inAppNotificationId] : [],
            Errors: [],
        };
    }

    /**
     * Stamps `ActionCompletedAt` on open `MJ: User Notifications` rows matching `recordId`
     * (and optional `NotificationTypeId` / `UserId`). Fails gracefully on errors or pre-Edge-10
     * schemas so primary domain transactions never roll back.
     */
    public async StampNotificationsActionCompleted(
        recordId: string,
        contextUser: UserInfo,
        options: StampActionCompletedOptions = {}
    ): Promise<StampActionCompletedResult> {
        const trimmedRecordId = recordId.trim();
        if (trimmedRecordId.length === 0) {
            return {
                MatchedCount: 0,
                StampedCount: 0,
                FailedCount: 0,
                SkippedPreEdge10: false,
                Errors: [],
            };
        }

        const clauses = [
            `ResourceRecordID='${EscapeSQLString(trimmedRecordId)}'`,
            'ActionCompletedAt IS NULL',
        ];
        if (options.NotificationTypeId && options.NotificationTypeId.trim().length > 0) {
            clauses.push(
                `NotificationTypeID='${EscapeSQLString(options.NotificationTypeId.trim())}'`
            );
        }
        if (options.UserId && options.UserId.trim().length > 0) {
            clauses.push(`UserID='${EscapeSQLString(options.UserId.trim())}'`);
        }

        try {
            const viewResult = await this.executeRunView<ActionCompletableNotificationRow>(
                {
                    EntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.USER_NOTIFICATIONS,
                    ExtraFilter: clauses.join(' AND '),
                    ResultType: 'entity_object',
                },
                contextUser
            );

            if (!viewResult.Success) {
                if (isMissingActionCompletedColumnError(viewResult.ErrorMessage)) {
                    LogStatus(
                        `MoreCheeseNotificationService: skipping ActionCompletedAt stamp for ${trimmedRecordId} on pre-Edge-10 schema.`
                    );
                    return {
                        MatchedCount: 0,
                        StampedCount: 0,
                        FailedCount: 0,
                        SkippedPreEdge10: true,
                        Errors: [],
                    };
                }
                const message =
                    viewResult.ErrorMessage || 'Failed to query open MJ: User Notifications rows';
                LogError(
                    `MoreCheeseNotificationService.StampNotificationsActionCompleted(${trimmedRecordId}): ${message}`
                );
                return {
                    MatchedCount: 0,
                    StampedCount: 0,
                    FailedCount: 0,
                    SkippedPreEdge10: false,
                    Errors: [message],
                };
            }

            const rows = viewResult.Results ?? [];
            const now = options.CompletedAt ?? this.currentDate();
            let stampedCount = 0;
            let failedCount = 0;
            const errors: string[] = [];

            for (const row of rows) {
                try {
                    row.Set('ActionCompletedAt', now);
                    const saved = await row.Save();
                    if (saved) {
                        stampedCount += 1;
                    } else {
                        failedCount += 1;
                        const detail =
                            row.LatestResult?.CompleteMessage || 'Save() returned false';
                        errors.push(detail);
                        LogError(
                            `MoreCheeseNotificationService.StampNotificationsActionCompleted(${trimmedRecordId}): ${detail}`
                        );
                    }
                } catch (err) {
                    failedCount += 1;
                    const detail = err instanceof Error ? err.message : String(err);
                    errors.push(detail);
                    LogError(
                        `MoreCheeseNotificationService.StampNotificationsActionCompleted(${trimmedRecordId}): ${detail}`
                    );
                }
            }

            return {
                MatchedCount: rows.length,
                StampedCount: stampedCount,
                FailedCount: failedCount,
                SkippedPreEdge10: false,
                Errors: errors,
            };
        } catch (err) {
            const detail = err instanceof Error ? err.message : String(err);
            LogError(
                `MoreCheeseNotificationService.StampNotificationsActionCompleted(${trimmedRecordId}): ${detail}`
            );
            return {
                MatchedCount: 0,
                StampedCount: 0,
                FailedCount: 0,
                SkippedPreEdge10: false,
                Errors: [detail],
            };
        }
    }

    /**
     * Resolves an active `MJ: Users.ID` linked to an `MJ_BizApps_Common: People.ID`, checking
     * `LinkedEntityRecordID` first and falling back to an active user with matching email.
     */
    public async ResolveLinkedUserIdForPerson(
        personId: string,
        contextUser: UserInfo
    ): Promise<string | null> {
        return this.resolveLinkedUserIdForPerson(personId, contextUser);
    }

    private currentDate(): Date {
        return this.deps.now ? this.deps.now() : new Date();
    }

    private async ensureEngineConfigured(contextUser: UserInfo): Promise<void> {
        if (this.deps.ensureEngineConfigured) {
            await this.deps.ensureEngineConfigured(contextUser);
            return;
        }
        if (!this.engineConfigured) {
            await NotificationEngine.Instance.Config(false, contextUser);
            this.engineConfigured = true;
        }
    }

    private async dispatchNotification(
        params: UnifiedInboxNotificationParams,
        contextUser: UserInfo
    ): Promise<NotificationResult> {
        if (this.deps.sendNotification) {
            return this.deps.sendNotification(params, contextUser);
        }
        return NotificationEngine.Instance.SendNotification(
            params as SendNotificationParams,
            contextUser
        );
    }

    private async executeRunView<T>(
        params: RunViewParams,
        contextUser: UserInfo
    ): Promise<RunViewResult<T>> {
        if (this.deps.runView) {
            return this.deps.runView<T>(params, contextUser);
        }
        const rv = new RunView();
        return rv.RunView<T>(params, contextUser);
    }

    private async resolveLinkedUserIdForPerson(
        personId: string,
        contextUser: UserInfo
    ): Promise<string | null> {
        const trimmedPersonId = personId.trim();
        if (trimmedPersonId.length === 0) {
            return null;
        }

        const directLink = await this.executeRunView<SimpleIdRow>(
            {
                EntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.USERS,
                ExtraFilter: `IsActive=1 AND LinkedEntityRecordID='${EscapeSQLString(trimmedPersonId)}'`,
                Fields: ['ID'],
                MaxRows: 1,
                ResultType: 'simple',
            },
            contextUser
        );
        if (directLink.Success && directLink.Results && directLink.Results.length > 0) {
            return directLink.Results[0].ID;
        }

        const personResult = await this.executeRunView<SimplePersonRow>(
            {
                EntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.PEOPLE,
                ExtraFilter: `ID='${EscapeSQLString(trimmedPersonId)}'`,
                Fields: ['ID', 'Email'],
                MaxRows: 1,
                ResultType: 'simple',
            },
            contextUser
        );
        const email = personResult.Success ? personResult.Results?.[0]?.Email?.trim() : null;
        if (!email) {
            return null;
        }

        const emailUser = await this.executeRunView<SimpleIdRow>(
            {
                EntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.USERS,
                ExtraFilter: `IsActive=1 AND Email='${EscapeSQLString(email)}'`,
                Fields: ['ID'],
                MaxRows: 1,
                ResultType: 'simple',
            },
            contextUser
        );
        if (emailUser.Success && emailUser.Results && emailUser.Results.length > 0) {
            return emailUser.Results[0].ID;
        }

        return null;
    }

    private async resolveMembershipCoordinatorUserIds(
        contextUser: UserInfo,
        overrideIds?: ReadonlyArray<string>
    ): Promise<string[]> {
        if (overrideIds !== undefined) {
            return dedupeUserIds(overrideIds);
        }

        const queryResult = await this.executeRunView<SimpleIdRow>(
            {
                EntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.USERS,
                ExtraFilter:
                    `IsActive=1 AND (Title LIKE '%Membership%' OR Title LIKE '%Certification Coordinator%')`,
                Fields: ['ID'],
                OrderBy: 'Name ASC',
                MaxRows: 25,
                ResultType: 'simple',
            },
            contextUser
        );

        if (queryResult.Success && queryResult.Results && queryResult.Results.length > 0) {
            return dedupeUserIds(queryResult.Results.map((row) => row.ID));
        }

        return [];
    }

    private async hasOpenNotification(
        userId: string,
        resourceRecordId: string,
        notificationTypeId: string,
        contextUser: UserInfo
    ): Promise<boolean> {
        const baseFilter =
            `UserID='${EscapeSQLString(userId)}' ` +
            `AND ResourceRecordID='${EscapeSQLString(resourceRecordId)}' ` +
            `AND NotificationTypeID='${EscapeSQLString(notificationTypeId)}'`;

        const result = await this.executeRunView<SimpleIdRow>(
            {
                EntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.USER_NOTIFICATIONS,
                ExtraFilter: `${baseFilter} AND ActionCompletedAt IS NULL`,
                Fields: ['ID'],
                MaxRows: 1,
                ResultType: 'simple',
            },
            contextUser
        );

        if (result.Success) {
            return (result.Results?.length ?? 0) > 0;
        }

        if (isMissingActionCompletedColumnError(result.ErrorMessage)) {
            const fallback = await this.executeRunView<SimpleIdRow>(
                {
                    EntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.USER_NOTIFICATIONS,
                    ExtraFilter: `${baseFilter} AND Unread=1`,
                    Fields: ['ID'],
                    MaxRows: 1,
                    ResultType: 'simple',
                },
                contextUser
            );
            return fallback.Success && (fallback.Results?.length ?? 0) > 0;
        }

        return false;
    }

    private async hasExistingNotification(
        userId: string,
        resourceRecordId: string,
        notificationTypeId: string,
        contextUser: UserInfo
    ): Promise<boolean> {
        const result = await this.executeRunView<SimpleIdRow>(
            {
                EntityName: MORE_CHEESE_NOTIFICATION_ENTITIES.USER_NOTIFICATIONS,
                ExtraFilter:
                    `UserID='${EscapeSQLString(userId)}' ` +
                    `AND ResourceRecordID='${EscapeSQLString(resourceRecordId)}' ` +
                    `AND NotificationTypeID='${EscapeSQLString(notificationTypeId)}'`,
                Fields: ['ID'],
                MaxRows: 1,
                ResultType: 'simple',
            },
            contextUser
        );
        return result.Success && (result.Results?.length ?? 0) > 0;
    }
}
