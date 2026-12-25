import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

/** Environment variable allowing runtime override of the More Cheese inbox fixture directory. */
export const MORE_CHEESE_INBOX_FIXTURE_DIR_ENV = 'MORE_CHEESE_INBOX_FIXTURE_DIR';

/** Canonical presenter account email for the More Cheese (ICF) demo environment. */
export const MORE_CHEESE_PRESENTER_EMAIL = 'demo.user@morecheese.org';

/** Canonical presenter MJ User ID matching `config/users/.7fe3b684.json`. */
export const MORE_CHEESE_PRESENTER_USER_ID = '7FE3B684-1136-4881-983E-F87D22E9A0EC';

/** Canonical shared Member Inbox address for ICF Member Services. */
export const MORE_CHEESE_SHARED_MEMBER_INBOX_EMAIL = 'members@morecheese.org';

/** Canonical MJ Channel Type ID for `LocalJsonMultiSource`. */
export const LOCAL_JSON_MULTI_SOURCE_CHANNEL_TYPE_ID = '875090E4-1967-4288-8771-2B341C1E7A20';

/** Canonical MJ Channel Type ID for native `MJCollaboration`. */
export const MJ_COLLABORATION_CHANNEL_TYPE_ID = '93979ACB-FC63-4752-B0D1-AD6F7D168D34';

/** Virtual source kinds supported by MJ's `LocalJsonMultiSource` inbox provider. */
export type MoreCheeseInboxVirtualSource = 'Email' | 'Calendar' | 'Slack' | 'Teams';

/** Collaboration Space descriptor wired into Unified Inbox via `MJCollaboration` (NoCache). */
export interface MoreCheeseCollaborationSpaceRef {
    readonly Key: string;
    readonly SpaceID: string;
    readonly Name: string;
    readonly SpaceType: 'working-group' | 'community';
    readonly Description: string;
    readonly OwnerEmail: string;
    readonly CommitteeRecordID: string | null;
    readonly ChatFixturePath: string;
    readonly InboxCategory: string;
}

/** Declarative `MJ: Inbox Accounts` seed record for the More Cheese Unified Inbox demo. */
export interface MoreCheeseInboxAccountSeed {
    readonly ID: string;
    readonly ChannelTypeID: string;
    readonly ChannelTypeName: 'LocalJsonMultiSource' | 'MJCollaboration';
    readonly DriverClass: 'LocalJsonMultiSource' | 'MJCollaboration';
    readonly AccountScope: 'Personal' | 'Org Shared' | 'Native Virtual';
    readonly OwnerUserID: string | null;
    readonly DisplayLabel: string;
    readonly AddressOrHandle: string;
    readonly FixtureFile: string | null;
    readonly SyncPolicyJSON: string;
    readonly IsActive: boolean;
}

/** Deterministic zero-AI `MJ: Inbox Rules` condition shape matching `@memberjunction/inbox-server`. */
export interface MoreCheeseInboxRuleConditions {
    readonly SenderDomain?: string;
    readonly SenderAddressContains?: string;
    readonly SubjectContains?: string;
    readonly ChannelKind?: string;
    readonly IsExternalAudience?: boolean;
    readonly Direction?: 'Inbound' | 'Outbound';
}

/** Deterministic zero-AI `MJ: Inbox Rules` action shape matching `@memberjunction/inbox-server`. */
export interface MoreCheeseInboxRuleActions {
    readonly CategoryName?: string;
    readonly Priority?: 'Urgent' | 'High' | 'Normal' | 'Low';
    readonly AddTags?: ReadonlyArray<string>;
    readonly Archive?: boolean;
    readonly MarkRead?: boolean;
    readonly MarkNeedsReply?: boolean;
    readonly SnoozeMinutes?: number;
    readonly Collapse?: boolean;
}

/** Declarative `MJ: Inbox Rules` seed record tailored to ICF operations. */
export interface MoreCheeseInboxRuleSeed {
    readonly ID: string;
    readonly Name: string;
    readonly Scope: 'User' | 'Org Default' | 'Org Lock';
    readonly Priority: number;
    readonly Conditions: MoreCheeseInboxRuleConditions;
    readonly Actions: MoreCheeseInboxRuleActions;
    readonly ConditionsJSON: string;
    readonly ActionsJSON: string;
    readonly IsActive: boolean;
}

/** Declarative T0 deterministic entity resolver target matching `DeterministicT0Resolver`. */
export interface MoreCheeseEntityResolverTarget {
    readonly EntityName: string;
    readonly DisplayField: string;
    readonly CodeField?: string;
}

/** Declarative `bizapps-collaboration` Space grant ensuring presenter visibility with zero body duplication. */
export interface MoreCheeseCollaborationSpaceGrantSeed {
    readonly SpaceID: string;
    readonly SpaceKey: string;
    readonly SpaceName: string;
    readonly PresenterEmail: string;
    readonly PresenterUserID: string;
    readonly RoleCode: 'admin' | 'member';
    readonly CachePolicy: 'NoCache';
}

/** Complete declarative Unified Inbox seed configuration for a More Cheese demo presenter. */
export interface MoreCheeseDemoInboxSeedConfig {
    readonly FixtureDir: string;
    readonly PresenterEmail: string;
    readonly PresenterUserID: string;
    readonly InternalDomains: ReadonlyArray<string>;
    readonly ConnectedAccounts: ReadonlyArray<MoreCheeseInboxAccountSeed>;
    readonly CollaborationSpaces: ReadonlyArray<MoreCheeseCollaborationSpaceRef>;
    readonly CollaborationSpaceGrants: ReadonlyArray<MoreCheeseCollaborationSpaceGrantSeed>;
    readonly InboxRules: ReadonlyArray<MoreCheeseInboxRuleSeed>;
    readonly EntityResolverTargets: ReadonlyArray<MoreCheeseEntityResolverTarget>;
}

/** Options to customize presenter identity or fixture directory in {@link GetMoreCheeseDemoInboxSeedConfig}. */
export interface MoreCheeseDemoInboxSeedOptions {
    readonly PresenterEmail?: string;
    readonly PresenterUserID?: string;
    readonly FixtureDir?: string;
    readonly PersistWrites?: boolean;
}

/**
 * Canonical `bizapps-collaboration` Spaces from `data/spaces/spaces.plan.json` wired
 * natively into Unified Inbox via `MJCollaboration` (`CachePolicy: 'NoCache'`, zero body duplication).
 */
export const MORE_CHEESE_COLLABORATION_SPACES: ReadonlyArray<MoreCheeseCollaborationSpaceRef> = Object.freeze([
    Object.freeze({
        Key: 'committee-awards-and-competition',
        SpaceID: '2AB41022-8DBD-58FA-9809-BC68941CE332',
        Name: 'Awards & Competition Committee',
        SpaceType: 'working-group',
        Description: 'Judging protocol, category definitions, and stewardship of the annual cheese competition.',
        OwnerEmail: 'bianca.fonseca.100019@verhoevendaughtersfine.example',
        CommitteeRecordID: 'C5D0AC4D-19AF-56E6-9C8B-283A40EC238E',
        ChatFixturePath: 'data/spaces/chats/committee-awards-and-competition.json',
        InboxCategory: 'Committees & Governance',
    }),
    Object.freeze({
        Key: 'committee-food-safety',
        SpaceID: '4566B81F-E175-5AB7-91C9-7C43DDE63EA5',
        Name: 'Food Safety Committee',
        SpaceType: 'working-group',
        Description: 'FSMA compliance guidance, recall readiness, and the quarterly food-safety webinar series.',
        OwnerEmail: 'gwen.whitfield.000108@quillpost.example',
        CommitteeRecordID: '5F2F642E-9FC8-5AA7-9A44-D755498BCD39',
        ChatFixturePath: 'data/spaces/chats/committee-food-safety.json',
        InboxCategory: 'Committees & Governance',
    }),
    Object.freeze({
        Key: 'committee-education',
        SpaceID: '4E7E58FA-9271-52E6-B29D-A1A5CF0B6E7C',
        Name: 'Education Committee',
        SpaceType: 'working-group',
        Description: 'Course catalog, certification pathways, and the conference workshop program.',
        OwnerEmail: 'ashley.ackerley.100143@quillpost.example',
        CommitteeRecordID: '9C14CE8E-C575-5AD2-B63D-8E21D37C87B7',
        ChatFixturePath: 'data/spaces/chats/committee-education.json',
        InboxCategory: 'Academy & Education',
    }),
    Object.freeze({
        Key: 'chapter-france',
        SpaceID: '2CF53B30-5EEB-5D3B-BC67-F2166B7FFD96',
        Name: 'France Chapter',
        SpaceType: 'community',
        Description: 'The ICF chapter for members in France: local meet-ups, tastings, chapter news and member chat.',
        OwnerEmail: 'henri.dubois.000107@lakemail.example',
        CommitteeRecordID: null,
        ChatFixturePath: 'data/spaces/chats/chapter-france.json',
        InboxCategory: 'Regional Chapters',
    }),
    Object.freeze({
        Key: 'chapter-new-england',
        SpaceID: 'E3F349BD-BE99-50CC-8A24-C7B1980E95A1',
        Name: 'New England Chapter',
        SpaceType: 'community',
        Description: 'The ICF chapter for members in New England: local meet-ups, tastings, chapter news and member chat.',
        OwnerEmail: 'emily.colton.100558@fernholtdairy.example',
        CommitteeRecordID: null,
        ChatFixturePath: 'data/spaces/chats/chapter-new-england.json',
        InboxCategory: 'Regional Chapters',
    }),
]);

/**
 * Deterministic zero-AI `MJ: Inbox Rules` tailored to the International Cheese Federation demo.
 */
export const MORE_CHEESE_DEFAULT_INBOX_RULES: ReadonlyArray<MoreCheeseInboxRuleSeed> = Object.freeze([
    buildInboxRuleSeed({
        ID: 'B2E90510-7C1A-4D3F-9E22-000000000001',
        Name: 'Fromagerie Saint-Clair Platinum Sponsor Priority',
        Scope: 'Org Default',
        Priority: 10,
        Conditions: {
            SubjectContains: 'Saint-Clair',
            IsExternalAudience: true,
        },
        Actions: {
            CategoryName: 'Key Sponsors',
            Priority: 'Urgent',
            AddTags: ['platinum-sponsor', 'wcc-2026'],
            MarkNeedsReply: true,
        },
    }),
    buildInboxRuleSeed({
        ID: 'B2E90510-7C1A-4D3F-9E22-000000000002',
        Name: 'Member Inbox CEU & Renewal Escalation',
        Scope: 'Org Default',
        Priority: 20,
        Conditions: {
            SubjectContains: 'CEU',
            Direction: 'Inbound',
        },
        Actions: {
            CategoryName: 'Member Services',
            Priority: 'High',
            AddTags: ['member-inbox', 'ceu-credits'],
            MarkNeedsReply: true,
        },
    }),
    buildInboxRuleSeed({
        ID: 'B2E90510-7C1A-4D3F-9E22-000000000003',
        Name: 'Busy Space Collapse — World Cheese Cup 2026',
        Scope: 'User',
        Priority: 30,
        Conditions: {
            ChannelKind: 'Slack',
            SubjectContains: 'world-cheese-cup-2026',
        },
        Actions: {
            CategoryName: 'Events & Competition',
            Priority: 'Normal',
            AddTags: ['busy-channel', 'wcc-2026'],
            Collapse: true,
        },
    }),
    buildInboxRuleSeed({
        ID: 'B2E90510-7C1A-4D3F-9E22-000000000004',
        Name: 'Bulk Newsletter Auto-Archive',
        Scope: 'Org Default',
        Priority: 40,
        Conditions: {
            SubjectContains: 'Newsletter',
            Direction: 'Inbound',
        },
        Actions: {
            CategoryName: 'Newsletters',
            Priority: 'Low',
            AddTags: ['bulk-newsletter'],
            Archive: true,
            MarkRead: true,
        },
    }),
]);

/**
 * Canonical T0 deterministic entity resolver targets for ICF auto-linking and hovercards.
 */
export const MORE_CHEESE_ENTITY_RESOLVER_TARGETS: ReadonlyArray<MoreCheeseEntityResolverTarget> = Object.freeze([
    Object.freeze({ EntityName: 'MJ_BizApps_Common: People', DisplayField: 'FullName', CodeField: 'Email' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Common: Organizations', DisplayField: 'Name' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Orders: Orders', DisplayField: 'OrderNumber', CodeField: 'OrderNumber' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Sales: Deals', DisplayField: 'Name', CodeField: 'DealNumber' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Contracts: Contracts', DisplayField: 'ContractNumber', CodeField: 'ContractNumber' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Collaboration: Spaces', DisplayField: 'Name' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Common: Courses', DisplayField: 'Name' }),
]);

/**
 * Resolve the absolute filesystem directory containing More Cheese's multi-source JSON
 * Unified Inbox fixtures (`data/inbox`).
 *
 * Resolution order:
 * 1. Explicit `overrideDir` argument when provided.
 * 2. `MORE_CHEESE_INBOX_FIXTURE_DIR` environment variable when set.
 * 3. Repository-relative `data/inbox` walking upward from this module's location.
 */
export function GetMoreCheeseInboxFixtureDir(overrideDir?: string): string {
    if (overrideDir != null && overrideDir.trim().length > 0) {
        return path.resolve(overrideDir.trim());
    }
    const envDir = process.env[MORE_CHEESE_INBOX_FIXTURE_DIR_ENV]?.trim();
    if (envDir != null && envDir.length > 0) {
        return path.resolve(envDir);
    }

    const repoRoot = resolveMoreCheeseRepoRoot(currentDir);
    return path.join(repoRoot, 'data', 'inbox');
}

/**
 * Build the declarative Connected Account, native `MJCollaboration` Space grant,
 * deterministic Inbox Rule, and T0 Entity Resolver configuration for a More Cheese demo presenter.
 */
export function GetMoreCheeseDemoInboxSeedConfig(
    options?: MoreCheeseDemoInboxSeedOptions,
): MoreCheeseDemoInboxSeedConfig {
    const presenterEmail = (options?.PresenterEmail?.trim() || MORE_CHEESE_PRESENTER_EMAIL).toLowerCase();
    const presenterUserId = options?.PresenterUserID?.trim() || MORE_CHEESE_PRESENTER_USER_ID;
    const fixtureDir = GetMoreCheeseInboxFixtureDir(options?.FixtureDir);
    const persistWrites = options?.PersistWrites !== false;
    const allSources: ReadonlyArray<MoreCheeseInboxVirtualSource> = ['Email', 'Calendar', 'Slack', 'Teams'];

    const connectedAccounts: MoreCheeseInboxAccountSeed[] = [
        {
            ID: 'A1F80410-9B2D-4C6E-8F11-000000000001',
            ChannelTypeID: LOCAL_JSON_MULTI_SOURCE_CHANNEL_TYPE_ID,
            ChannelTypeName: 'LocalJsonMultiSource',
            DriverClass: 'LocalJsonMultiSource',
            AccountScope: 'Personal',
            OwnerUserID: presenterUserId,
            DisplayLabel: 'ICF Executive Inbox (Email, Calendar, Slack, Teams)',
            AddressOrHandle: presenterEmail,
            FixtureFile: 'demo.user@morecheese.org.json',
            SyncPolicyJSON: JSON.stringify({
                PersistWrites: persistWrites,
                FixtureFile: 'demo.user@morecheese.org.json',
                Sources: allSources,
            }),
            IsActive: true,
        },
        {
            ID: 'A1F80410-9B2D-4C6E-8F11-000000000002',
            ChannelTypeID: LOCAL_JSON_MULTI_SOURCE_CHANNEL_TYPE_ID,
            ChannelTypeName: 'LocalJsonMultiSource',
            DriverClass: 'LocalJsonMultiSource',
            AccountScope: 'Org Shared',
            OwnerUserID: null,
            DisplayLabel: 'ICF Member Services Shared Inbox (members@morecheese.org)',
            AddressOrHandle: MORE_CHEESE_SHARED_MEMBER_INBOX_EMAIL,
            FixtureFile: 'members@morecheese.org.json',
            SyncPolicyJSON: JSON.stringify({
                PersistWrites: persistWrites,
                FixtureFile: 'members@morecheese.org.json',
                Sources: allSources,
            }),
            IsActive: true,
        },
        {
            ID: 'A1F80410-9B2D-4C6E-8F11-000000000003',
            ChannelTypeID: MJ_COLLABORATION_CHANNEL_TYPE_ID,
            ChannelTypeName: 'MJCollaboration',
            DriverClass: 'MJCollaboration',
            AccountScope: 'Native Virtual',
            OwnerUserID: presenterUserId,
            DisplayLabel: 'ICF Collaboration Spaces',
            AddressOrHandle: presenterEmail,
            FixtureFile: null,
            SyncPolicyJSON: JSON.stringify({
                CachePolicy: 'NoCache',
                SpaceIDs: MORE_CHEESE_COLLABORATION_SPACES.map((space) => space.SpaceID),
            }),
            IsActive: true,
        },
    ];

    const collaborationSpaceGrants: MoreCheeseCollaborationSpaceGrantSeed[] = MORE_CHEESE_COLLABORATION_SPACES.map(
        (space) => ({
            SpaceID: space.SpaceID,
            SpaceKey: space.Key,
            SpaceName: space.Name,
            PresenterEmail: presenterEmail,
            PresenterUserID: presenterUserId,
            RoleCode: 'admin',
            CachePolicy: 'NoCache',
        }),
    );

    return {
        FixtureDir: fixtureDir,
        PresenterEmail: presenterEmail,
        PresenterUserID: presenterUserId,
        InternalDomains: ['morecheese.org', 'morecheese.example'],
        ConnectedAccounts: connectedAccounts,
        CollaborationSpaces: MORE_CHEESE_COLLABORATION_SPACES,
        CollaborationSpaceGrants: collaborationSpaceGrants,
        InboxRules: MORE_CHEESE_DEFAULT_INBOX_RULES,
        EntityResolverTargets: MORE_CHEESE_ENTITY_RESOLVER_TARGETS,
    };
}

function buildInboxRuleSeed(params: {
    ID: string;
    Name: string;
    Scope: 'User' | 'Org Default' | 'Org Lock';
    Priority: number;
    Conditions: MoreCheeseInboxRuleConditions;
    Actions: MoreCheeseInboxRuleActions;
}): MoreCheeseInboxRuleSeed {
    return Object.freeze({
        ID: params.ID,
        Name: params.Name,
        Scope: params.Scope,
        Priority: params.Priority,
        Conditions: Object.freeze(params.Conditions),
        Actions: Object.freeze(params.Actions),
        ConditionsJSON: JSON.stringify(params.Conditions),
        ActionsJSON: JSON.stringify(params.Actions),
        IsActive: true,
    });
}

function resolveMoreCheeseRepoRoot(startDir: string): string {
    let cursor = path.resolve(startDir);
    for (let depth = 0; depth < 6; depth++) {
        if (fs.existsSync(path.join(cursor, 'data', 'inbox', 'manifest.json'))) {
            return cursor;
        }
        if (fs.existsSync(path.join(cursor, 'mj-app.json'))) {
            return cursor;
        }
        const parent = path.dirname(cursor);
        if (parent === cursor) {
            break;
        }
        cursor = parent;
    }
    return path.resolve(startDir, '..', '..', '..');
}
