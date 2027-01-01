import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BaseEntity } from '@memberjunction/core';
import { MJGlobal } from '@memberjunction/global';
import {
    CERTIFICATION_EXPIRY_WINDOW_DAYS,
    FormatCompetitionAwardLabel,
    ICF_MEMBERSHIP_COORDINATOR_USER_IDS,
    IsCertificationExpiringWithinWindow,
    IsCertificationRenewalTransition,
    IsCompetitionEntryJudgedTransition,
    MORE_CHEESE_NOTIFICATION_ENTITIES,
    MORE_CHEESE_NOTIFICATION_TYPE_IDS,
    MORE_CHEESE_NOTIFICATION_TYPES,
    MoreCheeseNotificationService,
} from '../packages/Server/dist/more-cheese-notifications.js';
import {
    MoreCheeseCompetitionEntryServerEntity,
    MoreCheeseMemberCertificationServerEntity,
} from '../packages/Server/dist/more-cheese-notification-entities.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

const CONTEXT_USER = /** @type {any} */ ({
    ID: '7FE3B684-1136-4881-983E-F87D22E9A0EC',
    Name: 'Demo User',
    Email: 'demo.user@morecheese.org',
});

function createNotificationSuccess(id) {
    return {
        success: true,
        inAppNotificationId: id,
        emailSent: false,
        smsSent: false,
        deliveryChannels: { inApp: true, email: false, sms: false },
    };
}

function createFakeActionRow(id, saveResult = true, errorMessage = '') {
    const stamped = {};
    return {
        id,
        stamped,
        saveCalled: 0,
        Set(fieldName, value) {
            stamped[fieldName] = value;
        },
        async Save() {
            this.saveCalled += 1;
            return saveResult;
        },
        LatestResult: saveResult ? null : { CompleteMessage: errorMessage || 'Save failed' },
    };
}

test('1. Metadata files declare both showcase notification types, directoryOrder, and zero MC-1..MC-6 duplicates', () => {
    const rootSync = JSON.parse(
        fs.readFileSync(path.join(REPO_ROOT, 'metadata', '.mj-sync.json'), 'utf8')
    );
    assert.ok(
        Array.isArray(rootSync.directoryOrder) && rootSync.directoryOrder.includes('notification-types'),
        'metadata/.mj-sync.json directoryOrder must include "notification-types"'
    );

    const dirSync = JSON.parse(
        fs.readFileSync(
            path.join(REPO_ROOT, 'metadata', 'notification-types', '.mj-sync.json'),
            'utf8'
        )
    );
    assert.equal(dirSync.entity, 'MJ: User Notification Types');
    assert.equal(dirSync.filePattern, '**/.*.json');

    const records = JSON.parse(
        fs.readFileSync(
            path.join(
                REPO_ROOT,
                'metadata',
                'notification-types',
                '.more-cheese-notification-types.json'
            ),
            'utf8'
        )
    );
    assert.equal(records.length, 2, 'More Cheese must ship exactly 2 showcase notification types (no MC-1..MC-6 duplicates)');

    const byName = new Map(records.map((r) => [r.fields.Name, r]));

    const cert = byName.get(MORE_CHEESE_NOTIFICATION_TYPES.CERTIFICATION_EXPIRING);
    assert.ok(cert, 'Missing More Cheese: Certification Expiring record');
    assert.equal(cert.primaryKey.ID, MORE_CHEESE_NOTIFICATION_TYPE_IDS.CERTIFICATION_EXPIRING);
    assert.equal(cert.fields.DefaultPriority, 'Normal');
    assert.equal(cert.fields.Priority, 10);
    assert.equal(cert.fields.DefaultNeedsAction, true);
    assert.equal(cert.fields.DefaultInApp, true);
    assert.equal(cert.fields.DefaultEmail, true);
    assert.equal(cert.fields.DefaultSMS, false);
    assert.equal(cert.fields.AllowUserPreference, true);
    assert.equal(cert.fields.Icon, 'fa-certificate');
    assert.equal(cert.fields.Color, '#D97706');
    assert.equal(cert.fields.WrapInBrandKit, true);
    assert.equal(cert.fields.CardDriverClass ?? null, null);

    const comp = byName.get(MORE_CHEESE_NOTIFICATION_TYPES.COMPETITION_ENTRY_JUDGED);
    assert.ok(comp, 'Missing More Cheese: Competition Entry Judged record');
    assert.equal(comp.primaryKey.ID, MORE_CHEESE_NOTIFICATION_TYPE_IDS.COMPETITION_ENTRY_JUDGED);
    assert.equal(comp.fields.DefaultPriority, 'Low');
    assert.equal(comp.fields.Priority, 20);
    assert.equal(comp.fields.DefaultNeedsAction, false);
    assert.equal(comp.fields.DefaultInApp, true);
    assert.equal(comp.fields.DefaultEmail, false);
    assert.equal(comp.fields.DefaultSMS, false);
    assert.equal(comp.fields.AllowUserPreference, true);
    assert.equal(comp.fields.Icon, 'fa-trophy');
    assert.equal(comp.fields.Color, '#2E7D32');
    assert.equal(comp.fields.WrapInBrandKit, true);
    assert.equal(comp.fields.CardDriverClass ?? null, null);
});

test('2. 30-day certification expiry window check handles exact boundaries and non-Awarded statuses', () => {
    const refDate = new Date('2026-06-01T12:00:00Z');
    assert.equal(CERTIFICATION_EXPIRY_WINDOW_DAYS, 30);

    // Expired yesterday -> false
    assert.deepEqual(
        IsCertificationExpiringWithinWindow({ Status: 'Awarded', ExpiresOn: '2026-05-31' }, refDate),
        { IsExpiring: false, DaysRemaining: -1, ExpiresDateIso: '2026-05-31' }
    );

    // Expiring today (day 0) -> true
    assert.deepEqual(
        IsCertificationExpiringWithinWindow({ Status: 'Awarded', ExpiresOn: '2026-06-01' }, refDate),
        { IsExpiring: true, DaysRemaining: 0, ExpiresDateIso: '2026-06-01' }
    );

    // Expiring in 15 days -> true
    assert.deepEqual(
        IsCertificationExpiringWithinWindow({ Status: 'Awarded', ExpiresOn: '2026-06-16' }, refDate),
        { IsExpiring: true, DaysRemaining: 15, ExpiresDateIso: '2026-06-16' }
    );

    // Expiring on day 30 boundary -> true
    assert.deepEqual(
        IsCertificationExpiringWithinWindow({ Status: 'Awarded', ExpiresOn: '2026-07-01' }, refDate),
        { IsExpiring: true, DaysRemaining: 30, ExpiresDateIso: '2026-07-01' }
    );

    // Expiring on day 31 -> false
    assert.deepEqual(
        IsCertificationExpiringWithinWindow({ Status: 'Awarded', ExpiresOn: '2026-07-02' }, refDate),
        { IsExpiring: false, DaysRemaining: 31, ExpiresDateIso: '2026-07-02' }
    );

    // Null ExpiresOn or non-Awarded statuses -> false
    for (const status of ['Expired', 'InProgress', 'Withdrawn']) {
        assert.equal(
            IsCertificationExpiringWithinWindow({ Status: status, ExpiresOn: '2026-06-15' }, refDate)
                .IsExpiring,
            false
        );
    }
    assert.equal(
        IsCertificationExpiringWithinWindow({ Status: 'Awarded', ExpiresOn: null }, refDate).IsExpiring,
        false
    );
});

test('3. NotifyCertificationExpiring notifies linked member + coordinator with Normal/NeedsAction and deduplicates', async () => {
    const memberPersonId = '0056BB80-F9A7-5348-9EF7-C3FDD323C8C9';
    const memberUserId = 'E78B56DC-19FB-53C7-A13C-596A74304AA6';
    const coordinatorUserId = ICF_MEMBERSHIP_COORDINATOR_USER_IDS[0];
    const certId = '69943A8A-AA52-5948-A68D-68B869DF1284';

    const sentCalls = [];
    const existingOpenNotifications = new Set();

    const service = MoreCheeseNotificationService.CreateWithDependencies({
        ensureEngineConfigured: async () => {},
        now: () => new Date('2026-06-01T08:00:00Z'),
        runView: async (params) => {
            if (params.EntityName === MORE_CHEESE_NOTIFICATION_ENTITIES.USERS) {
                if (params.ExtraFilter?.includes('LinkedEntityRecordID')) {
                    // Simulate no LinkedEntityRecordID so email fallback is exercised
                    return { Success: true, Results: [] };
                }
                if (params.ExtraFilter?.includes("Email='elena.rodriguez@lakemail.example'")) {
                    return { Success: true, Results: [{ ID: memberUserId }] };
                }
                if (params.ExtraFilter?.includes("Title LIKE '%Membership%'")) {
                    return { Success: true, Results: [{ ID: coordinatorUserId }] };
                }
                return { Success: true, Results: [] };
            }
            if (params.EntityName === MORE_CHEESE_NOTIFICATION_ENTITIES.PEOPLE) {
                return {
                    Success: true,
                    Results: [{ ID: memberPersonId, Email: 'elena.rodriguez@lakemail.example' }],
                };
            }
            if (params.EntityName === MORE_CHEESE_NOTIFICATION_ENTITIES.USER_NOTIFICATIONS) {
                const match = /UserID='([^']+)'/.exec(params.ExtraFilter ?? '');
                const key = `${match?.[1] ?? ''}|${certId}`;
                return {
                    Success: true,
                    Results: existingOpenNotifications.has(key) ? [{ ID: 'OPEN-1' }] : [],
                };
            }
            return { Success: true, Results: [] };
        },
        sendNotification: async (params) => {
            sentCalls.push(params);
            existingOpenNotifications.add(`${params.userId}|${params.resourceRecordId}`);
            return createNotificationSuccess(`NOTIF-${sentCalls.length}`);
        },
    });

    const certRecord = {
        ID: certId,
        MemberCertKey: 'ICF-101750:CERT-FOUNDATION',
        PersonID: memberPersonId,
        CertificationID: '740CA1E4-6E0E-5BC2-9B92-2A2B69A788CF',
        Status: 'Awarded',
        ExpiresOn: '2026-06-20',
        Person: 'Elena Rodriguez',
        Certification: 'ICF Certified Cheese Professional (CCP)',
    };

    const first = await service.NotifyCertificationExpiring(certRecord, CONTEXT_USER);
    assert.equal(first.SentCount, 2);
    assert.equal(first.SkippedDuplicateCount, 0);
    assert.deepEqual(first.RecipientUserIds, [memberUserId, coordinatorUserId]);
    assert.deepEqual(first.NotificationIds, ['NOTIF-1', 'NOTIF-2']);

    assert.equal(sentCalls[0].typeNameOrId, MORE_CHEESE_NOTIFICATION_TYPES.CERTIFICATION_EXPIRING);
    assert.equal(sentCalls[0].priority, 'Normal');
    assert.equal(sentCalls[0].needsAction, true);
    assert.equal(sentCalls[0].resourceEntityName, MORE_CHEESE_NOTIFICATION_ENTITIES.MEMBER_CERTIFICATIONS);
    assert.equal(sentCalls[0].resourceRecordId, certId);
    assert.match(sentCalls[0].message, /19 days/);
    assert.equal(sentCalls[1].userId, coordinatorUserId);
    assert.match(sentCalls[1].title, /Elena Rodriguez/);

    // Re-running while notifications are still open (ActionCompletedAt IS NULL) skips both via dedup
    const second = await service.NotifyCertificationExpiring(certRecord, CONTEXT_USER);
    assert.equal(second.SentCount, 0);
    assert.equal(second.SkippedDuplicateCount, 2);
    assert.equal(sentCalls.length, 2);

    // When member is ALSO the coordinator, only a single notification is dispatched
    const samePersonSent = [];
    const dedupRecipientService = MoreCheeseNotificationService.CreateWithDependencies({
        ensureEngineConfigured: async () => {},
        now: () => new Date('2026-06-01T08:00:00Z'),
        runView: async () => ({ Success: true, Results: [] }),
        sendNotification: async (params) => {
            samePersonSent.push(params);
            return createNotificationSuccess('NOTIF-SELF');
        },
    });
    const sameRecipientResult = await dedupRecipientService.NotifyCertificationExpiring(
        certRecord,
        CONTEXT_USER,
        {
            MemberUserIdOverride: coordinatorUserId,
            CoordinatorUserIdsOverride: [coordinatorUserId.toLowerCase()],
        }
    );
    assert.equal(sameRecipientResult.SentCount, 1);
    assert.equal(samePersonSent.length, 1);
});

test('4. CheckExpiringCertifications scans the 30-day window and skips outside-window or already-notified rows', async () => {
    const sent = [];
    const service = MoreCheeseNotificationService.CreateWithDependencies({
        ensureEngineConfigured: async () => {},
        now: () => new Date('2026-06-01T09:00:00Z'),
        runView: async (params) => {
            if (params.EntityName === MORE_CHEESE_NOTIFICATION_ENTITIES.MEMBER_CERTIFICATIONS) {
                assert.match(params.ExtraFilter ?? '', /Status='Awarded'/);
                assert.match(params.ExtraFilter ?? '', /2026-06-01/);
                assert.match(params.ExtraFilter ?? '', /2026-07-01/);
                return {
                    Success: true,
                    Results: [
                        {
                            ID: 'CERT-IN-WINDOW',
                            MemberCertKey: 'ICF-1001:CCP',
                            PersonID: 'PERSON-1',
                            CertificationID: 'CATALOG-1',
                            Status: 'Awarded',
                            ExpiresOn: '2026-06-15',
                            Person: 'Clara Moreau',
                            Certification: 'CCP',
                        },
                        {
                            ID: 'CERT-OUT-OF-WINDOW',
                            MemberCertKey: 'ICF-1002:CCP',
                            PersonID: 'PERSON-2',
                            CertificationID: 'CATALOG-1',
                            Status: 'Awarded',
                            ExpiresOn: '2026-07-10',
                            Person: 'Lukas Brenner',
                            Certification: 'CCP',
                        },
                    ],
                };
            }
            if (params.EntityName === MORE_CHEESE_NOTIFICATION_ENTITIES.USERS) {
                if (params.ExtraFilter?.includes("LinkedEntityRecordID='PERSON-1'")) {
                    return { Success: true, Results: [{ ID: 'USER-CLARA' }] };
                }
                if (params.ExtraFilter?.includes("Title LIKE '%Membership%'")) {
                    return { Success: true, Results: [{ ID: 'USER-COORD' }] };
                }
                return { Success: true, Results: [] };
            }
            if (params.EntityName === MORE_CHEESE_NOTIFICATION_ENTITIES.USER_NOTIFICATIONS) {
                return { Success: true, Results: [] };
            }
            return { Success: true, Results: [] };
        },
        sendNotification: async (params) => {
            sent.push(params);
            return createNotificationSuccess(`N-${sent.length}`);
        },
    });

    const summary = await service.CheckExpiringCertifications(CONTEXT_USER);
    assert.equal(summary.CheckedCount, 2);
    assert.equal(summary.ExpiringCount, 1);
    assert.equal(summary.SentCount, 2);
    assert.deepEqual(summary.RecipientUserIds, ['USER-CLARA', 'USER-COORD']);
});

test('5. Certification renewal stamps ActionCompletedAt and handles pre-Edge-10 schemas gracefully', async () => {
    const refDate = new Date('2026-06-01T00:00:00Z');
    assert.equal(
        IsCertificationRenewalTransition({
            PreviousStatus: 'Awarded',
            PreviousExpiresOn: '2026-06-15',
            CurrentStatus: 'Awarded',
            CurrentExpiresOn: '2029-06-15',
            ReferenceDate: refDate,
        }),
        true
    );
    assert.equal(
        IsCertificationRenewalTransition({
            PreviousStatus: 'Expired',
            PreviousExpiresOn: '2026-05-01',
            CurrentStatus: 'Awarded',
            CurrentExpiresOn: '2029-05-01',
            ReferenceDate: refDate,
        }),
        true
    );
    assert.equal(
        IsCertificationRenewalTransition({
            PreviousStatus: 'Awarded',
            PreviousExpiresOn: '2026-06-15',
            CurrentStatus: 'Withdrawn',
            CurrentExpiresOn: '2026-06-15',
            ReferenceDate: refDate,
        }),
        true
    );
    // Moving expiry from day 10 to day 20 is still within the 30-day window -> NOT renewed
    assert.equal(
        IsCertificationRenewalTransition({
            PreviousStatus: 'Awarded',
            PreviousExpiresOn: '2026-06-11',
            CurrentStatus: 'Awarded',
            CurrentExpiresOn: '2026-06-21',
            ReferenceDate: refDate,
        }),
        false
    );

    const rowMember = createFakeActionRow('NOTIF-MEMBER', true);
    const rowCoord = createFakeActionRow('NOTIF-COORD', true);
    const completedAt = new Date('2026-06-10T15:30:00Z');
    let capturedFilter = '';

    const service = MoreCheeseNotificationService.CreateWithDependencies({
        runView: async (params) => {
            assert.equal(params.EntityName, MORE_CHEESE_NOTIFICATION_ENTITIES.USER_NOTIFICATIONS);
            assert.equal(params.ResultType, 'entity_object');
            capturedFilter = params.ExtraFilter ?? '';
            return { Success: true, Results: [rowMember, rowCoord] };
        },
    });

    const certId = "CERT-'QUOTED'-01";
    const stamped = await service.StampCertificationRenewed(certId, CONTEXT_USER, completedAt);
    assert.equal(stamped.MatchedCount, 2);
    assert.equal(stamped.StampedCount, 2);
    assert.equal(stamped.FailedCount, 0);
    assert.equal(stamped.SkippedPreEdge10, false);
    assert.match(capturedFilter, /ResourceRecordID='CERT-''QUOTED''-01'/);
    assert.match(capturedFilter, /ActionCompletedAt IS NULL/);
    assert.match(
        capturedFilter,
        new RegExp(`NotificationTypeID='${MORE_CHEESE_NOTIFICATION_TYPE_IDS.CERTIFICATION_EXPIRING}'`)
    );
    assert.equal(rowMember.stamped.ActionCompletedAt, completedAt);
    assert.equal(rowCoord.stamped.ActionCompletedAt, completedAt);
    assert.equal(rowMember.saveCalled, 1);
    assert.equal(rowCoord.saveCalled, 1);

    // Pre-Edge-10 schema (missing ActionCompletedAt column) fails gracefully without errors
    const preEdge10Service = MoreCheeseNotificationService.CreateWithDependencies({
        runView: async () => ({
            Success: false,
            Results: [],
            ErrorMessage: "Invalid column name 'ActionCompletedAt'.",
        }),
    });
    const preResult = await preEdge10Service.StampCertificationRenewed('CERT-123', CONTEXT_USER);
    assert.equal(preResult.SkippedPreEdge10, true);
    assert.equal(preResult.StampedCount, 0);
    assert.deepEqual(preResult.Errors, []);
});

test('6. Competition Entry Judged dispatches Low-priority non-action notification and deduplicates', async () => {
    assert.equal(
        IsCompetitionEntryJudgedTransition({
            WasNew: false,
            PreviousResult: 'None',
            CurrentResult: 'Gold',
        }),
        true
    );
    assert.equal(
        IsCompetitionEntryJudgedTransition({
            WasNew: true,
            PreviousResult: null,
            CurrentResult: 'Silver',
        }),
        true
    );
    assert.equal(
        IsCompetitionEntryJudgedTransition({
            WasNew: false,
            PreviousResult: 'Gold',
            CurrentResult: 'Gold',
        }),
        false
    );
    assert.equal(
        IsCompetitionEntryJudgedTransition({
            WasNew: false,
            PreviousResult: 'None',
            CurrentResult: 'None',
        }),
        false
    );
    assert.equal(FormatCompetitionAwardLabel('Gold'), 'Gold Medal');
    assert.equal(FormatCompetitionAwardLabel('Bronze'), 'Bronze Medal');
    assert.equal(FormatCompetitionAwardLabel('None'), 'Judging Finalized');

    const sent = [];
    const notifiedKeys = new Set();
    const entrantPersonId = '77DA4FA9-8A69-5051-82D2-D4B49335EC6B';
    const entrantUserId = '194384F6-3CE1-5C0A-8527-BBD0127F4336';
    const entryId = '9B43D997-20E0-56EC-86E5-4A1D109A36E7';

    const service = MoreCheeseNotificationService.CreateWithDependencies({
        ensureEngineConfigured: async () => {},
        runView: async (params) => {
            if (params.EntityName === MORE_CHEESE_NOTIFICATION_ENTITIES.USERS) {
                return { Success: true, Results: [{ ID: entrantUserId }] };
            }
            if (params.EntityName === MORE_CHEESE_NOTIFICATION_ENTITIES.USER_NOTIFICATIONS) {
                return {
                    Success: true,
                    Results: notifiedKeys.has(`${entrantUserId}|${entryId}`) ? [{ ID: 'EXIST' }] : [],
                };
            }
            return { Success: true, Results: [] };
        },
        sendNotification: async (params) => {
            sent.push(params);
            notifiedKeys.add(`${params.userId}|${params.resourceRecordId}`);
            return createNotificationSuccess('NOTIF-COMP-1');
        },
    });

    const entry = {
        ID: entryId,
        EntryKey: 'ICF-000104:2026:0',
        PersonID: entrantPersonId,
        OrganizationID: '7D78AEF6-E55C-5198-AAB6-048A9B767595',
        EntryYear: 2026,
        Category: 'Soft-Ripened',
        ProductName: 'Old Dovetarn',
        Result: 'Gold',
        Person: 'Aiko Gyasi',
    };

    const first = await service.NotifyCompetitionEntryJudged(entry, CONTEXT_USER);
    assert.equal(first.SentCount, 1);
    assert.equal(first.SkippedDuplicateCount, 0);
    assert.deepEqual(first.RecipientUserIds, [entrantUserId]);
    assert.deepEqual(first.NotificationIds, ['NOTIF-COMP-1']);

    assert.equal(sent[0].typeNameOrId, MORE_CHEESE_NOTIFICATION_TYPES.COMPETITION_ENTRY_JUDGED);
    assert.equal(sent[0].priority, 'Low');
    assert.equal(sent[0].needsAction, false);
    assert.equal(sent[0].resourceEntityName, MORE_CHEESE_NOTIFICATION_ENTITIES.COMPETITION_ENTRIES);
    assert.equal(sent[0].resourceRecordId, entryId);
    assert.match(sent[0].title, /Old Dovetarn/);
    assert.match(sent[0].title, /Gold Medal/);

    // Duplicate send for same entry + entrant is skipped
    const duplicate = await service.NotifyCompetitionEntryJudged(entry, CONTEXT_USER);
    assert.equal(duplicate.SentCount, 0);
    assert.equal(duplicate.SkippedDuplicateCount, 1);

    // Entrant with no linked MJ user is skipped cleanly with zero errors
    const noUserService = MoreCheeseNotificationService.CreateWithDependencies({
        runView: async () => ({ Success: true, Results: [] }),
        sendNotification: async () => {
            throw new Error('Should not be called when no user is linked');
        },
    });
    const noUser = await noUserService.NotifyCompetitionEntryJudged(entry, CONTEXT_USER);
    assert.equal(noUser.SentCount, 0);
    assert.equal(noUser.SkippedNoRecipientCount, 1);
    assert.deepEqual(noUser.Errors, []);
});

test('7. Server entity subclasses register on BaseEntity, are exported from dist/index.js, and fail gracefully on notification errors', async () => {
    const distIndexJs = fs.readFileSync(
        path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'index.js'),
        'utf8'
    );
    const distIndexDts = fs.readFileSync(
        path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'index.d.ts'),
        'utf8'
    );
    assert.match(distIndexJs, /import '\.\/more-cheese-notification-entities\.js';/);
    assert.match(distIndexJs, /export \* from '\.\/more-cheese-notifications\.js';/);
    assert.match(distIndexJs, /export \* from '\.\/more-cheese-notification-entities\.js';/);
    assert.match(distIndexDts, /export \* from '\.\/more-cheese-notifications\.js';/);
    assert.match(distIndexDts, /export \* from '\.\/more-cheese-notification-entities\.js';/);

    const certReg = MJGlobal.Instance.ClassFactory.GetRegistration(
        BaseEntity,
        MORE_CHEESE_NOTIFICATION_ENTITIES.MEMBER_CERTIFICATIONS
    );
    assert.ok(certReg, 'Member Certifications server subclass must be registered');
    assert.equal(certReg.SubClass, MoreCheeseMemberCertificationServerEntity);

    const compReg = MJGlobal.Instance.ClassFactory.GetRegistration(
        BaseEntity,
        MORE_CHEESE_NOTIFICATION_ENTITIES.COMPETITION_ENTRIES
    );
    assert.ok(compReg, 'Competition Entries server subclass must be registered');
    assert.equal(compReg.SubClass, MoreCheeseCompetitionEntryServerEntity);

    // Verify renewal Save() calls StampCertificationRenewed and domain Save() still succeeds if stamping throws
    const stampedIds = [];
    const failingStampService = MoreCheeseNotificationService.CreateWithDependencies({});
    failingStampService.StampCertificationRenewed = async (id) => {
        stampedIds.push(id);
        throw new Error('Simulated transient notification failure');
    };

    const origBaseSave = BaseEntity.prototype.Save;
    try {
        BaseEntity.prototype.Save = async () => true;

        // 7a. MemberCertification renewal Save() calls StampCertificationRenewed and fails gracefully
        const certInstance = Object.create(MoreCheeseMemberCertificationServerEntity.prototype);
        certInstance.getNotificationService = () => failingStampService;
        Object.defineProperty(certInstance, 'IsSaved', { get: () => true });
        Object.defineProperty(certInstance, 'ContextCurrentUser', { get: () => CONTEXT_USER });
        Object.defineProperty(certInstance, 'ID', { get: () => 'CERT-RENEW-99' });
        Object.defineProperty(certInstance, 'Status', { get: () => 'Awarded' });
        Object.defineProperty(certInstance, 'ExpiresOn', { get: () => new Date('2029-12-31T00:00:00Z') });
        certInstance.GetFieldByName = (name) =>
            name === 'Status'
                ? /** @type {any} */ ({ OldValue: 'Awarded' })
                : name === 'ExpiresOn'
                    ? /** @type {any} */ ({ OldValue: '2026-06-10' })
                    : null;

        const certSaveOk = await certInstance.Save();
        assert.equal(certSaveOk, true, 'Domain save must succeed even when notification hook throws');
        assert.deepEqual(stampedIds, ['CERT-RENEW-99']);

        // 7b. MemberCertification saved within 30-day window triggers NotifyCertificationExpiring
        const expiringTriggered = [];
        const expiringService = MoreCheeseNotificationService.CreateWithDependencies({});
        expiringService.NotifyCertificationExpiring = async (record) => {
            expiringTriggered.push(record);
            return {
                SentCount: 1,
                SkippedDuplicateCount: 0,
                SkippedNoRecipientCount: 0,
                RecipientUserIds: ['USER-1'],
                NotificationIds: ['N-EXP-1'],
                Errors: [],
            };
        };
        const soonDate = new Date(Date.now() + 10 * 86_400_000);
        const expiringCertInstance = Object.create(MoreCheeseMemberCertificationServerEntity.prototype);
        expiringCertInstance.getNotificationService = () => expiringService;
        Object.defineProperty(expiringCertInstance, 'IsSaved', { get: () => false });
        Object.defineProperty(expiringCertInstance, 'ContextCurrentUser', { get: () => CONTEXT_USER });
        Object.defineProperty(expiringCertInstance, 'ID', { get: () => 'CERT-EXP-10' });
        Object.defineProperty(expiringCertInstance, 'MemberCertKey', { get: () => 'ICF-99:CCP' });
        Object.defineProperty(expiringCertInstance, 'PersonID', { get: () => 'PERSON-99' });
        Object.defineProperty(expiringCertInstance, 'CertificationID', { get: () => 'CATALOG-99' });
        Object.defineProperty(expiringCertInstance, 'Status', { get: () => 'Awarded' });
        Object.defineProperty(expiringCertInstance, 'ExpiresOn', { get: () => soonDate });
        Object.defineProperty(expiringCertInstance, 'Person', { get: () => 'Clara Moreau' });
        Object.defineProperty(expiringCertInstance, 'Certification', { get: () => 'CCP' });
        expiringCertInstance.GetFieldByName = () => null;

        const expiringSaveOk = await expiringCertInstance.Save();
        assert.equal(expiringSaveOk, true);
        assert.equal(expiringTriggered.length, 1);
        assert.equal(expiringTriggered[0].ID, 'CERT-EXP-10');

        // 7c. CompetitionEntry Save() calls NotifyCompetitionEntryJudged on medal transition
        const judgedEntries = [];
        const compService = MoreCheeseNotificationService.CreateWithDependencies({});
        compService.NotifyCompetitionEntryJudged = async (record) => {
            judgedEntries.push(record);
            return {
                SentCount: 1,
                SkippedDuplicateCount: 0,
                SkippedNoRecipientCount: 0,
                RecipientUserIds: ['USER-1'],
                NotificationIds: ['N-1'],
                Errors: [],
            };
        };

        const compInstance = Object.create(MoreCheeseCompetitionEntryServerEntity.prototype);
        compInstance.getNotificationService = () => compService;
        Object.defineProperty(compInstance, 'IsSaved', { get: () => true });
        Object.defineProperty(compInstance, 'ContextCurrentUser', { get: () => CONTEXT_USER });
        Object.defineProperty(compInstance, 'ID', { get: () => 'ENTRY-88' });
        Object.defineProperty(compInstance, 'EntryKey', { get: () => 'ICF-2026-88' });
        Object.defineProperty(compInstance, 'PersonID', { get: () => 'PERSON-88' });
        Object.defineProperty(compInstance, 'OrganizationID', { get: () => null });
        Object.defineProperty(compInstance, 'EntryYear', { get: () => 2026 });
        Object.defineProperty(compInstance, 'Category', { get: () => 'Alpine Styles' });
        Object.defineProperty(compInstance, 'ProductName', { get: () => 'Glacier Reserve' });
        Object.defineProperty(compInstance, 'Result', { get: () => 'Silver' });
        Object.defineProperty(compInstance, 'Person', { get: () => 'Henri Dubois' });
        Object.defineProperty(compInstance, 'Organization', { get: () => null });
        compInstance.GetFieldByName = (name) =>
            name === 'Result' ? /** @type {any} */ ({ OldValue: 'None' }) : null;

        const compSaveOk = await compInstance.Save();
        assert.equal(compSaveOk, true);
        assert.equal(judgedEntries.length, 1);
        assert.equal(judgedEntries[0].ID, 'ENTRY-88');
        assert.equal(judgedEntries[0].Result, 'Silver');
    } finally {
        BaseEntity.prototype.Save = origBaseSave;
    }
});

test('8. Production source code contains zero direct writes to MJ: User Notifications', () => {
    const packagesDir = path.join(REPO_ROOT, 'packages');
    const tsFiles = [];
    const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name === 'node_modules' || entry.name === 'dist') continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full);
            } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts') && !entry.name.endsWith('.test.ts')) {
                tsFiles.push(full);
            }
        }
    };
    walk(packagesDir);

    const directWriteRe = /(?:GetEntityObject|NewEntity)\s*(?:<[^>]*>)?\s*\(\s*['"]MJ:\s*User Notifications['"]/;
    const violations = [];
    for (const file of tsFiles) {
        const text = fs.readFileSync(file, 'utf8');
        if (directWriteRe.test(text)) {
            violations.push(path.relative(REPO_ROOT, file));
        }
    }
    assert.deepEqual(
        violations,
        [],
        `Direct writes to MJ: User Notifications are forbidden: ${violations.join(', ')}`
    );
});
