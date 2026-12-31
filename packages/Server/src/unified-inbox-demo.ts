import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

/** Environment variable allowing runtime override of the More Cheese inbox fixture directory. */
export const MORE_CHEESE_INBOX_FIXTURE_DIR_ENV = 'MORE_CHEESE_INBOX_FIXTURE_DIR';

/** MemberJunction environment variable read by `LocalJsonMultiSourceInboxProvider`. */
export const MJ_MOCK_COMM_DIR_ENV = 'MJ_MOCK_COMM_DIR';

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

/** Canonical MJ `DeterministicT0` entity resolver row ID. */
export const DETERMINISTIC_T0_RESOLVER_ID = 'CDAC2EB0-2902-42BA-9E94-3D1D16977232';

/** Canonical MJ `Organization Default Policy` governance row ID. */
export const ORG_DEFAULT_GOVERNANCE_POLICY_ID = 'F869AF02-5AFB-4DA7-8BB2-CFBF878C6A58';

/** Canonical `MJ: Resource Types.ID` for `MJ: Conversations` (used by `MJCollaborationInboxProvider`). */
export const CONVERSATIONS_RESOURCE_TYPE_ID = '81D4BC3D-9FEB-EF11-B01A-286B35C04427';

/** Static baseline fixture filenames packaged with `@mj-biz-apps/more-cheese-server`. */
export const MORE_CHEESE_INBOX_FIXTURE_FILES: ReadonlyArray<string> = Object.freeze([
    'manifest.json',
    'semantic-mentions.plan.json',
    'collaboration-wiring.json',
    'demo.user@morecheese.org.json',
    'members@morecheese.org.json',
]);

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

/** Declarative `MJ: Inbox Categories` seed record (org-level, `OwnerUserID: null`). */
export interface MoreCheeseInboxCategorySeed {
    readonly ID: string;
    readonly Name: string;
    readonly Description: string;
    readonly Icon: string;
    readonly ColorToken: string;
    readonly SortOrder: number;
    readonly OwnerUserID: null;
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
    readonly OwnerUserID: string | null;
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
    readonly InboxCategories: ReadonlyArray<MoreCheeseInboxCategorySeed>;
    readonly InboxRules: ReadonlyArray<MoreCheeseInboxRuleSeed>;
    readonly EntityResolverTargets: ReadonlyArray<MoreCheeseEntityResolverTarget>;
}

/** Options to customize presenter identity or fixture directory in {@link GetMoreCheeseDemoInboxSeedConfig}. */
export interface MoreCheeseDemoInboxSeedOptions {
    readonly PresenterEmail?: string;
    readonly PresenterUserID?: string;
    readonly FixtureDir?: string;
    readonly PersistWrites?: boolean;
    /** Additional MJ User IDs granted access to the `Org Shared` Member Inbox (`members@morecheese.org`). */
    readonly AuthorizedSharedUserIDs?: ReadonlyArray<string>;
    /** Optional MJ Role IDs granted access to the `Org Shared` Member Inbox (`members@morecheese.org`). */
    readonly AuthorizedSharedRoleIDs?: ReadonlyArray<string>;
}

/**
 * Canonical `bizapps-collaboration` Spaces from `data/spaces/spaces.plan.json` wired
 * natively into Unified Inbox via `MJCollaboration` (`CachePolicy: 'NoCache'`, zero body duplication).
 *
 * Visibility is governed strictly by conversation ownership and approved `MJ: Resource Permissions`
 * rows created by `scripts/load-inbox.mjs` for each Space's conversations (not `SyncPolicyJSON.SpaceIDs`).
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
        InboxCategory: 'Events & Competition',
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
        InboxCategory: 'Member Services',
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
        InboxCategory: 'Member Services',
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
        InboxCategory: 'Key Sponsors',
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
        InboxCategory: 'Member Services',
    }),
]);

/**
 * Org-level `MJ: Inbox Categories` seeded by `scripts/load-inbox.mjs` so
 * `InboxService.FindCategoryByName()` resolves every category referenced by
 * {@link MORE_CHEESE_DEFAULT_INBOX_RULES}.
 */
export const MORE_CHEESE_DEFAULT_INBOX_CATEGORIES: ReadonlyArray<MoreCheeseInboxCategorySeed> = Object.freeze([
    Object.freeze({
        ID: 'C3D80510-7C1A-4D3F-9E22-000000000001',
        Name: 'Key Sponsors',
        Description: 'Platinum and corporate sponsorship negotiations, pavilion amendments, and sponsor billing.',
        Icon: 'fa-solid fa-award',
        ColorToken: '--mj-status-warning',
        SortOrder: 100,
        OwnerUserID: null,
    }),
    Object.freeze({
        ID: 'C3D80510-7C1A-4D3F-9E22-000000000002',
        Name: 'Member Services',
        Description: 'Member renewals, CEU credit transfers, portal deduplication, and Academy scholarship requests.',
        Icon: 'fa-solid fa-id-badge',
        ColorToken: '--mj-brand-primary',
        SortOrder: 110,
        OwnerUserID: null,
    }),
    Object.freeze({
        ID: 'C3D80510-7C1A-4D3F-9E22-000000000003',
        Name: 'Events & Competition',
        Description: 'World Cheese Cup 2026 operations, judging rubrics, Madison venue logistics, and busy event channels.',
        Icon: 'fa-solid fa-trophy',
        ColorToken: '--mj-status-info',
        SortOrder: 120,
        OwnerUserID: null,
    }),
    Object.freeze({
        ID: 'C3D80510-7C1A-4D3F-9E22-000000000004',
        Name: 'Newsletters',
        Description: 'Recurring trade newsletters, market digests, and automated bulk announcements.',
        Icon: 'fa-solid fa-newspaper',
        ColorToken: '--mj-text-muted',
        SortOrder: 130,
        OwnerUserID: null,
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
        OwnerUserID: null,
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
        OwnerUserID: null,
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
        OwnerUserID: MORE_CHEESE_PRESENTER_USER_ID,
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
        OwnerUserID: null,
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
 * Every EntityName, DisplayField, and CodeField matches the exact generated MJ / BizApps /
 * MoreCheese entity metadata.
 *
 * - `MJ_BizApps_Orders: Order Headers` resolves `ORDER-44821`, `R-904` (Renewal `#R-904`),
 *   `ORD-R-ICF-000102`, `ORD-D-ICF-000107-P8`, and all conference/certification orders.
 * - `MoreCheese: Member Profiles` resolves member codes (`ICF-000101` .. `ICF-000108`).
 * - `MJ_BizApps_Common: People` uses `DisplayName` (the real view column on `vwPeople`) + `Email`.
 */
export const MORE_CHEESE_ENTITY_RESOLVER_TARGETS: ReadonlyArray<MoreCheeseEntityResolverTarget> = Object.freeze([
    Object.freeze({ EntityName: 'MJ: Users', DisplayField: 'Name', CodeField: 'Email' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Common: People', DisplayField: 'DisplayName', CodeField: 'Email' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Common: Organizations', DisplayField: 'Name' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Sales: Sales Accounts', DisplayField: 'Name' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Orders: Order Headers', DisplayField: 'OrderNumber', CodeField: 'OrderNumber' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Sales: Deals', DisplayField: 'Name', CodeField: 'DealNumber' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Contracts: Contracts', DisplayField: 'ContractNumber', CodeField: 'ContractNumber' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Collaboration: Spaces', DisplayField: 'Name' }),
    Object.freeze({ EntityName: 'Committees: Committees', DisplayField: 'Name' }),
    Object.freeze({ EntityName: 'MJ_BizApps_Tasks: Meetings', DisplayField: 'Name' }),
    Object.freeze({ EntityName: 'MoreCheese: Courses', DisplayField: 'Name', CodeField: 'CourseKey' }),
    Object.freeze({ EntityName: 'MoreCheese: Member Profiles', DisplayField: 'MemberNumber', CodeField: 'MemberNumber' }),
]);

/**
 * Resolve the absolute filesystem directory containing More Cheese's multi-source JSON
 * Unified Inbox fixtures (`manifest.json`, `semantic-mentions.plan.json`, `demo.user@morecheese.org.json`,
 * `members@morecheese.org.json`, `collaboration-wiring.json`).
 *
 * Resolution order:
 * 1. Explicit `overrideDir` argument when provided.
 * 2. `MORE_CHEESE_INBOX_FIXTURE_DIR` environment variable when set.
 * 3. Packaged copy shipped inside `@mj-biz-apps/more-cheese-server/inbox-fixtures/`
 *    (so npm-installed Open Apps work without a git checkout).
 * 4. Repository checkout `data/inbox/` walking upward from this module's location.
 *
 * Throws an actionable Error if no valid fixture directory exists.
 */
export function GetMoreCheeseInboxFixtureDir(overrideDir?: string): string {
    if (overrideDir != null && overrideDir.trim().length > 0) {
        return path.resolve(overrideDir.trim());
    }
    const envDir = process.env[MORE_CHEESE_INBOX_FIXTURE_DIR_ENV]?.trim();
    if (envDir != null && envDir.length > 0) {
        return path.resolve(envDir);
    }

    const packagedDir = path.resolve(currentDir, '..', 'inbox-fixtures');
    if (hasValidInboxManifest(packagedDir)) {
        return packagedDir;
    }

    const repoInboxDir = findRepoInboxDir(currentDir);
    if (repoInboxDir != null) {
        return repoInboxDir;
    }

    throw new Error(
        'More Cheese Unified Inbox fixture directory not found. Checked packaged ' +
        `'${packagedDir}' and ancestor 'data/inbox/' directories. ` +
        `Rebuild @mj-biz-apps/more-cheese-server or set ${MORE_CHEESE_INBOX_FIXTURE_DIR_ENV}.`,
    );
}

/**
 * Stage a writable directory populated with More Cheese's baseline inbox fixtures
 * without overwriting any existing mailbox files or appended `.chunks/` state.
 * Ideal for npm-installed hosts where `node_modules/@mj-biz-apps/more-cheese-server/inbox-fixtures`
 * is read-only and Loom ticks need a writable location for chunk appends.
 */
export function PrepareWritableMoreCheeseInboxDir(targetDir: string, sourceDir?: string): string {
    const src = GetMoreCheeseInboxFixtureDir(sourceDir);
    const dst = path.resolve(targetDir);
    fs.mkdirSync(dst, { recursive: true });
    for (const fileName of MORE_CHEESE_INBOX_FIXTURE_FILES) {
        const srcPath = path.join(src, fileName);
        const dstPath = path.join(dst, fileName);
        if (fs.existsSync(srcPath) && !fs.existsSync(dstPath)) {
            fs.copyFileSync(srcPath, dstPath);
        }
    }
    return dst;
}

/**
 * Build the declarative Connected Account, native `MJCollaboration` Space grant,
 * org Inbox Categories, deterministic Inbox Rules, and T0 Entity Resolver configuration
 * for a More Cheese demo presenter.
 */
export function GetMoreCheeseDemoInboxSeedConfig(
    options?: MoreCheeseDemoInboxSeedOptions,
): MoreCheeseDemoInboxSeedConfig {
    const presenterEmail = (options?.PresenterEmail?.trim() || MORE_CHEESE_PRESENTER_EMAIL).toLowerCase();
    const presenterUserId = options?.PresenterUserID?.trim() || MORE_CHEESE_PRESENTER_USER_ID;
    const fixtureDir = GetMoreCheeseInboxFixtureDir(options?.FixtureDir);
    const persistWrites = options?.PersistWrites !== false;
    const allSources: ReadonlyArray<MoreCheeseInboxVirtualSource> = ['Email', 'Calendar', 'Slack', 'Teams'];
    const authorizedSharedUserIds = deduplicateUuids([
        presenterUserId,
        ...(options?.AuthorizedSharedUserIDs ?? []),
    ]);
    const authorizedSharedRoleIds = deduplicateUuids(options?.AuthorizedSharedRoleIDs ?? []);

    const sharedSyncPolicy: {
        PersistWrites: boolean;
        FixtureFile: string;
        Sources: ReadonlyArray<MoreCheeseInboxVirtualSource>;
        AuthorizedUserIDs: ReadonlyArray<string>;
        AuthorizedRoleIDs?: ReadonlyArray<string>;
    } = {
        PersistWrites: persistWrites,
        FixtureFile: 'members@morecheese.org.json',
        Sources: allSources,
        AuthorizedUserIDs: authorizedSharedUserIds,
    };
    if (authorizedSharedRoleIds.length > 0) {
        sharedSyncPolicy.AuthorizedRoleIDs = authorizedSharedRoleIds;
    }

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
            SyncPolicyJSON: JSON.stringify(sharedSyncPolicy),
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
            // MJCollaborationInboxProvider selects conversations strictly via ownership and
            // approved MJ: Resource Permissions (never SyncPolicyJSON.SpaceIDs).
            SyncPolicyJSON: JSON.stringify({
                CachePolicy: 'NoCache',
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

    const inboxRules: MoreCheeseInboxRuleSeed[] = MORE_CHEESE_DEFAULT_INBOX_RULES.map((rule) =>
        rule.Scope === 'User'
            ? Object.freeze({ ...rule, OwnerUserID: presenterUserId })
            : rule,
    );

    return {
        FixtureDir: fixtureDir,
        PresenterEmail: presenterEmail,
        PresenterUserID: presenterUserId,
        InternalDomains: ['morecheese.org', 'morecheese.example'],
        ConnectedAccounts: connectedAccounts,
        CollaborationSpaces: MORE_CHEESE_COLLABORATION_SPACES,
        CollaborationSpaceGrants: collaborationSpaceGrants,
        InboxCategories: MORE_CHEESE_DEFAULT_INBOX_CATEGORIES,
        InboxRules: inboxRules,
        EntityResolverTargets: MORE_CHEESE_ENTITY_RESOLVER_TARGETS,
    };
}

function buildInboxRuleSeed(params: {
    ID: string;
    Name: string;
    Scope: 'User' | 'Org Default' | 'Org Lock';
    OwnerUserID: string | null;
    Priority: number;
    Conditions: MoreCheeseInboxRuleConditions;
    Actions: MoreCheeseInboxRuleActions;
}): MoreCheeseInboxRuleSeed {
    return Object.freeze({
        ID: params.ID,
        Name: params.Name,
        Scope: params.Scope,
        OwnerUserID: params.OwnerUserID,
        Priority: params.Priority,
        Conditions: Object.freeze(params.Conditions),
        Actions: Object.freeze(params.Actions),
        ConditionsJSON: JSON.stringify(params.Conditions),
        ActionsJSON: JSON.stringify(params.Actions),
        IsActive: true,
    });
}

function deduplicateUuids(ids: ReadonlyArray<string>): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of ids) {
        const trimmed = raw.trim();
        if (!trimmed) continue;
        const key = trimmed.toUpperCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(trimmed);
    }
    return out;
}

function hasValidInboxManifest(dirPath: string): boolean {
    return fs.existsSync(path.join(dirPath, 'manifest.json'));
}

function findRepoInboxDir(startDir: string): string | null {
    let cursor = path.resolve(startDir);
    for (let depth = 0; depth < 6; depth++) {
        const candidate = path.join(cursor, 'data', 'inbox');
        if (hasValidInboxManifest(candidate)) {
            return candidate;
        }
        const parent = path.dirname(cursor);
        if (parent === cursor) {
            break;
        }
        cursor = parent;
    }
    return null;
}
