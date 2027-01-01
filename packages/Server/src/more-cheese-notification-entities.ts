/**
 * @fileoverview Server-side entity subclasses wiring Unified Inbox notification triggers and
 * `ActionCompletedAt` auto-completion hooks for `MoreCheese: Member Certifications` and
 * `MoreCheese: Competition Entries`.
 *
 * Registered at higher priority (by import order after `@mj-biz-apps/more-cheese-entities`)
 * via `@RegisterClass(BaseEntity, ...)` when `@mj-biz-apps/more-cheese-server` loads in MJAPI.
 *
 * @module @mj-biz-apps/more-cheese-server
 */

import { BaseEntity, type EntitySaveOptions, LogError, type UserInfo } from '@memberjunction/core';
import { RegisterClass } from '@memberjunction/global';
import {
    morecheeseeventsCompetitionEntryEntity,
    morecheeselearningMemberCertificationEntity,
} from '@mj-biz-apps/more-cheese-entities';
import {
    type CompetitionEntryResult,
    IsCertificationExpiringWithinWindow,
    IsCertificationRenewalTransition,
    IsCompetitionEntryJudgedTransition,
    type MemberCertificationStatus,
    MORE_CHEESE_NOTIFICATION_ENTITIES,
    MoreCheeseNotificationService,
} from './more-cheese-notifications.js';

function readOldStatus(entity: BaseEntity): MemberCertificationStatus | null {
    const oldVal: unknown = entity.GetFieldByName('Status')?.OldValue;
    if (
        oldVal === 'Awarded' ||
        oldVal === 'Expired' ||
        oldVal === 'InProgress' ||
        oldVal === 'Withdrawn'
    ) {
        return oldVal;
    }
    return null;
}

function readOldDate(entity: BaseEntity, fieldName: string): Date | string | null {
    const oldVal: unknown = entity.GetFieldByName(fieldName)?.OldValue;
    if (oldVal instanceof Date || typeof oldVal === 'string') {
        return oldVal;
    }
    return null;
}

function readOldCompetitionResult(entity: BaseEntity): CompetitionEntryResult | null {
    const oldVal: unknown = entity.GetFieldByName('Result')?.OldValue;
    if (
        oldVal === 'Gold' ||
        oldVal === 'Silver' ||
        oldVal === 'Bronze' ||
        oldVal === 'None'
    ) {
        return oldVal;
    }
    return null;
}

function resolveNotificationContextUser(entity: BaseEntity): UserInfo | null {
    const current = entity.ContextCurrentUser;
    return current ?? null;
}

/**
 * Server-side subclass for `MoreCheese: Member Certifications`.
 *
 * - On renewal/closure: stamps `ActionCompletedAt` on open `More Cheese: Certification Expiring`
 *   notifications for this certification record.
 * - On save into the 30-day expiry window: dispatches deduplicated `More Cheese: Certification Expiring`
 *   notifications to the member and membership coordinator(s).
 *
 * Notification side effects always fail gracefully so domain saves never roll back.
 */
@RegisterClass(BaseEntity, MORE_CHEESE_NOTIFICATION_ENTITIES.MEMBER_CERTIFICATIONS)
export class MoreCheeseMemberCertificationServerEntity extends morecheeselearningMemberCertificationEntity {
    /** Optional service override for unit tests; defaults to `MoreCheeseNotificationService.Instance`. */
    protected getNotificationService(): MoreCheeseNotificationService {
        return MoreCheeseNotificationService.Instance;
    }

    public override async Save(options?: EntitySaveOptions): Promise<boolean> {
        const previousStatus = this.IsSaved ? readOldStatus(this) : null;
        const previousExpiresOn = this.IsSaved ? readOldDate(this, 'ExpiresOn') : null;

        const saved = await super.Save(options);
        if (!saved) {
            return false;
        }

        const contextUser = resolveNotificationContextUser(this);
        if (!contextUser) {
            return true;
        }

        try {
            const service = this.getNotificationService();
            const renewed = IsCertificationRenewalTransition({
                PreviousStatus: previousStatus,
                PreviousExpiresOn: previousExpiresOn,
                CurrentStatus: this.Status,
                CurrentExpiresOn: this.ExpiresOn,
            });

            if (renewed) {
                await service.StampCertificationRenewed(this.ID, contextUser);
            } else if (
                IsCertificationExpiringWithinWindow({
                    Status: this.Status,
                    ExpiresOn: this.ExpiresOn,
                }).IsExpiring
            ) {
                await service.NotifyCertificationExpiring(
                    {
                        ID: this.ID,
                        MemberCertKey: this.MemberCertKey,
                        PersonID: this.PersonID,
                        CertificationID: this.CertificationID,
                        Status: this.Status,
                        ExpiresOn: this.ExpiresOn,
                        Person: this.Person,
                        Certification: this.Certification,
                    },
                    contextUser
                );
            }
        } catch (err) {
            const detail = err instanceof Error ? err.message : String(err);
            LogError(
                `MoreCheeseMemberCertificationServerEntity.Save notification hook failed for ${this.ID}: ${detail}`
            );
        }

        return true;
    }
}

/**
 * Server-side subclass for `MoreCheese: Competition Entries`.
 *
 * When a competition entry's award/scoring result is finalized (`Gold`, `Silver`, or `Bronze`),
 * dispatches a low-priority informational `More Cheese: Competition Entry Judged` notification
 * to the entrant member's linked MJ user.
 *
 * Notification side effects always fail gracefully so domain saves never roll back.
 */
@RegisterClass(BaseEntity, MORE_CHEESE_NOTIFICATION_ENTITIES.COMPETITION_ENTRIES)
export class MoreCheeseCompetitionEntryServerEntity extends morecheeseeventsCompetitionEntryEntity {
    /** Optional service override for unit tests; defaults to `MoreCheeseNotificationService.Instance`. */
    protected getNotificationService(): MoreCheeseNotificationService {
        return MoreCheeseNotificationService.Instance;
    }

    public override async Save(options?: EntitySaveOptions): Promise<boolean> {
        const wasNew = !this.IsSaved;
        const previousResult = wasNew ? null : readOldCompetitionResult(this);

        const saved = await super.Save(options);
        if (!saved) {
            return false;
        }

        const contextUser = resolveNotificationContextUser(this);
        if (!contextUser) {
            return true;
        }

        try {
            if (
                IsCompetitionEntryJudgedTransition({
                    WasNew: wasNew,
                    PreviousResult: previousResult,
                    CurrentResult: this.Result,
                })
            ) {
                const service = this.getNotificationService();
                await service.NotifyCompetitionEntryJudged(
                    {
                        ID: this.ID,
                        EntryKey: this.EntryKey,
                        PersonID: this.PersonID,
                        OrganizationID: this.OrganizationID,
                        EntryYear: this.EntryYear,
                        Category: this.Category,
                        ProductName: this.ProductName,
                        Result: this.Result,
                        Person: this.Person,
                        Organization: this.Organization,
                    },
                    contextUser
                );
            }
        } catch (err) {
            const detail = err instanceof Error ? err.message : String(err);
            LogError(
                `MoreCheeseCompetitionEntryServerEntity.Save notification hook failed for ${this.ID}: ${detail}`
            );
        }

        return true;
    }
}
