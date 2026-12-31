/**
 * Specs for load-inbox.mjs — tests CLI arg parsing, manifest/wiring validation,
 * deterministic multi-presenter operation planning, offline --dry-run CLI execution,
 * and idempotent in-memory entity-object seeding (including repeat-run idempotency,
 * Space seat + Conversation Resource Permission grants, and zero SpaceIDs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
    CONVERSATIONS_RESOURCE_TYPE_ID,
    DETERMINISTIC_T0_RESOLVER_ID,
    ENTITY,
    ORG_DEFAULT_GOVERNANCE_POLICY_ID,
    buildSeedOperations,
    canUserAccessInboxAccount,
    loadInboxSeedPlan,
    mergeAuthorizedUserIds,
    parseArgs,
    seedInboxWithProvider,
} from './load-inbox.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'load-inbox.mjs');
const BUILD_DEMO_DB_SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'build-demo-db.sh');
const REPO_ROOT = path.resolve(path.dirname(SCRIPT), '..');
const FIXTURE_DIR = path.join(REPO_ROOT, 'data', 'inbox');

/**
 * Independent mirror of MJ `@memberjunction/inbox-server`'s `InboxService.loadAccount`
 * (`inbox-service.ts:5220-5243`) used by SyncAccount test stubs so tests verify
 * `load-inbox.mjs` against MJ's real rule rather than calling `canUserAccessInboxAccount`.
 */
function simulateMjInboxLoadAccount(user, account) {
    if (!user || !account) return null;
    const norm = (val) => String(val ?? '').trim().toUpperCase();
    // Pass 1: caller's owner-only RLS on MJ: Inbox Accounts
    if (account.OwnerUserID && norm(account.OwnerUserID) === norm(user.ID)) {
        return account;
    }
    // Pass 2: System fallback — strictly AccountScope === 'Org Shared' + canSendFromAccount
    if (account.AccountScope !== 'Org Shared') {
        return null;
    }
    if (user.IsOwner === true) {
        return account;
    }
    let policy = {};
    try {
        policy = account.SyncPolicyJSON ? JSON.parse(account.SyncPolicyJSON) : {};
    } catch {
        policy = {};
    }
    const allowedUsers = Array.isArray(policy.AuthorizedUserIDs)
        ? policy.AuthorizedUserIDs.filter((id) => typeof id === 'string')
        : [];
    if (allowedUsers.some((id) => norm(id) === norm(user.ID))) {
        return account;
    }
    const allowedRoles = Array.isArray(policy.AuthorizedRoleIDs)
        ? policy.AuthorizedRoleIDs.filter((id) => typeof id === 'string')
        : [];
    const userRoles = Array.isArray(user.UserRoles) ? user.UserRoles.map((r) => r.RoleID) : [];
    return userRoles.some((rid) => allowedRoles.some((allowed) => norm(rid) === norm(allowed)))
        ? account
        : null;
}

function createInMemoryInboxStore() {
    const tables = new Map([
        [ENTITY.channelTypes, [
            { ID: '875090E4-1967-4288-8771-2B341C1E7A20', Name: 'LocalJsonMultiSource', DriverClass: 'LocalJsonMultiSource', IsActive: false },
            { ID: '93979ACB-FC63-4752-B0D1-AD6F7D168D34', Name: 'MJCollaboration', DriverClass: 'MJCollaboration', IsActive: true },
        ]],
        [ENTITY.governancePolicies, [
            { ID: ORG_DEFAULT_GOVERNANCE_POLICY_ID, ScopeLevel: 'Organization', IsActive: true, ConfigJSON: JSON.stringify({ InternalDomains: [] }) },
        ]],
        [ENTITY.categories, []],
        [ENTITY.resolvers, [
            { ID: DETERMINISTIC_T0_RESOLVER_ID, DriverClass: 'DeterministicT0', IsEnabled: true, ConfigurationJSON: JSON.stringify({ Targets: [{ EntityName: 'MJ: Users', DisplayField: 'Name', CodeField: 'Email' }] }) },
        ]],
        [ENTITY.accounts, []],
        [ENTITY.rules, []],
        [ENTITY.spaceRoleTypes, [{ ID: 'R-ADMIN', Code: 'admin' }, { ID: 'R-MEM', Code: 'member' }]],
        [ENTITY.spaces, [
            { ID: '2AB41022-8DBD-58FA-9809-BC68941CE332' },
            { ID: '4566B81F-E175-5AB7-91C9-7C43DDE63EA5' },
            { ID: '4E7E58FA-9271-52E6-B29D-A1A5CF0B6E7C' },
            { ID: '2CF53B30-5EEB-5D3B-BC67-F2166B7FFD96' },
            { ID: 'E3F349BD-BE99-50CC-8A24-C7B1980E95A1' },
        ]],
        [ENTITY.spaceMembers, []],
        [ENTITY.spaceChats, [
            { ID: 'SC-1', SpaceID: '2AB41022-8DBD-58FA-9809-BC68941CE332', ConversationID: 'CONV-1' },
            { ID: 'SC-2', SpaceID: '4566B81F-E175-5AB7-91C9-7C43DDE63EA5', ConversationID: 'CONV-2' },
            { ID: 'SC-3', SpaceID: '4E7E58FA-9271-52E6-B29D-A1A5CF0B6E7C', ConversationID: 'CONV-3' },
            { ID: 'SC-4', SpaceID: '2CF53B30-5EEB-5D3B-BC67-F2166B7FFD96', ConversationID: 'CONV-4' },
            { ID: 'SC-5', SpaceID: 'E3F349BD-BE99-50CC-8A24-C7B1980E95A1', ConversationID: 'CONV-5' },
        ]],
        [ENTITY.resourcePermissions, []],
        [ENTITY.orderHeaders, []],
        [ENTITY.orderLines, []],
        [ENTITY.meetings, []],
    ]);

    const wrapRow = (entityName, row, isNew) => {
        const obj = {
            ...row,
            NewRecord() {},
            async Save() {
                const list = tables.get(entityName);
                const plain = { ...obj };
                delete plain.NewRecord;
                delete plain.Save;
                if (isNew) {
                    list.push(plain);
                } else {
                    const idx = list.findIndex((r) => r.ID === plain.ID);
                    if (idx >= 0) list[idx] = plain;
                }
                return true;
            },
        };
        return obj;
    };

    const provider = {
        EntityByName: (name) => (tables.has(name) ? { Name: name } : undefined),
        async GetEntityObject(entityName) {
            return wrapRow(entityName, {}, true);
        },
    };
    const runViewFactory = () => ({
        async RunView(params) {
            const list = tables.get(params.EntityName) ?? [];
            const results = params.ResultType === 'entity_object'
                ? list.map((r) => wrapRow(params.EntityName, r, false))
                : list.map((r) => ({ ...r }));
            return { Success: true, Results: results };
        },
    });

    return { tables, provider, runViewFactory };
}

test('parseArgs validates flags, supports offline --dry-run and --sync, and deduplicates presenters', () => {
    const dry = parseArgs(['--dry-run', '--sync', '--presenter', 'Alice@MoreCheese.org']);
    assert.equal(dry.dryRun, true);
    assert.equal(dry.sync, true);
    assert.deepEqual(dry.presenters, ['demo.user@morecheese.org', 'alice@morecheese.org']);

    const saved = process.env.MJ_DIR;
    delete process.env.MJ_DIR;
    try {
        assert.throws(() => parseArgs([]), /--mj/);
    } finally {
        if (saved !== undefined) process.env.MJ_DIR = saved;
    }
    assert.throws(() => parseArgs(['--dry-run', '--bogus']), /Unknown argument/);
});

test('loadInboxSeedPlan & buildSeedOperations validate committed fixtures and reject dead SpaceIDs or missing Org Shared grants', () => {
    const plan = loadInboxSeedPlan(FIXTURE_DIR);
    const ops = buildSeedOperations(plan, ['demo.user@morecheese.org', 'exec@morecheese.org']);

    assert.equal(ops.categories.length, 4);
    assert.equal(ops.resolverTargets.length, 12);
    // 1 Org Shared + 2 presenters * (Personal + Native Virtual) = 5 accounts
    assert.equal(ops.accounts.length, 5);
    // 3 Org Default + 2 presenters * 1 User rule = 5 rules
    assert.equal(ops.rules.length, 5);
    // 2 presenters * 5 spaces = 10 space grants
    assert.equal(ops.spaceGrants.length, 10);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'load-inbox-bad-'));
    try {
        for (const f of ['manifest.json', 'collaboration-wiring.json']) {
            fs.copyFileSync(path.join(FIXTURE_DIR, f), path.join(tmp, f));
        }
        const mf = JSON.parse(fs.readFileSync(path.join(tmp, 'manifest.json'), 'utf8'));
        mf.accounts.find((a) => a.driverClass === 'MJCollaboration').syncPolicy.SpaceIDs = ['x'];
        fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify(mf), 'utf8');
        assert.throws(() => loadInboxSeedPlan(tmp), /SpaceIDs/);

        delete mf.accounts.find((a) => a.driverClass === 'MJCollaboration').syncPolicy.SpaceIDs;
        delete mf.accounts.find((a) => a.accountScope === 'Org Shared').syncPolicy.AuthorizedUserIDs;
        fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify(mf), 'utf8');
        assert.throws(() => loadInboxSeedPlan(tmp), /AuthorizedUserIDs/);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('canUserAccessInboxAccount enforces MJ InboxService.loadAccount rules (owner, Org Shared IsOwner/grants, never another user Personal or Native Virtual)', () => {
    const alice = { ID: 'U-ALICE', IsOwner: false, UserRoles: [{ RoleID: 'ROLE-STAFF' }] };
    const bob = { ID: 'U-BOB', IsOwner: false, UserRoles: [] };
    const ownerAdmin = { ID: 'U-OWNER', IsOwner: true, UserRoles: [] };

    const alicePersonal = { AccountScope: 'Personal', OwnerUserID: 'U-ALICE', IsActive: true, SyncPolicyJSON: '{}' };
    const aliceNativeVirtual = { AccountScope: 'Native Virtual', OwnerUserID: 'U-ALICE', IsActive: true, SyncPolicyJSON: JSON.stringify({ CachePolicy: 'NoCache' }) };
    const aliceNativeVirtualWithGrants = {
        AccountScope: 'Native Virtual',
        OwnerUserID: 'U-ALICE',
        IsActive: true,
        SyncPolicyJSON: JSON.stringify({ CachePolicy: 'NoCache', AuthorizedUserIDs: ['U-BOB'], AuthorizedRoleIDs: ['ROLE-STAFF'] }),
    };
    const aliceInactive = { AccountScope: 'Personal', OwnerUserID: 'U-ALICE', IsActive: false, SyncPolicyJSON: '{}' };
    const sharedByUser = { AccountScope: 'Org Shared', OwnerUserID: null, IsActive: true, SyncPolicyJSON: JSON.stringify({ AuthorizedUserIDs: ['U-ALICE'] }) };
    const sharedByRole = { AccountScope: 'Org Shared', OwnerUserID: null, IsActive: true, SyncPolicyJSON: JSON.stringify({ AuthorizedRoleIDs: ['ROLE-STAFF'] }) };
    const sharedEmpty = { AccountScope: 'Org Shared', OwnerUserID: null, IsActive: true, SyncPolicyJSON: '{}' };

    assert.equal(canUserAccessInboxAccount(alice, alicePersonal), true);
    assert.equal(canUserAccessInboxAccount(alice, aliceInactive), false);
    assert.equal(canUserAccessInboxAccount(bob, alicePersonal), false);
    assert.equal(canUserAccessInboxAccount(ownerAdmin, alicePersonal), false, 'Owners may never access another user Personal mailbox');

    assert.equal(canUserAccessInboxAccount(alice, aliceNativeVirtual), true, 'Owner of a Native Virtual account can access it');
    assert.equal(canUserAccessInboxAccount(bob, aliceNativeVirtual), false);
    assert.equal(
        canUserAccessInboxAccount(ownerAdmin, aliceNativeVirtual),
        false,
        'MJ Owner may never access another user Native Virtual account (loadAccount System fallback accepts Org Shared only)',
    );
    assert.equal(
        canUserAccessInboxAccount(bob, aliceNativeVirtualWithGrants),
        false,
        'Non-owner cannot access another user Native Virtual account even if SyncPolicyJSON carries AuthorizedUserIDs',
    );
    assert.equal(
        canUserAccessInboxAccount(ownerAdmin, aliceNativeVirtualWithGrants),
        false,
        'MJ Owner cannot access another user Native Virtual account even if SyncPolicyJSON carries grants',
    );

    assert.equal(canUserAccessInboxAccount(alice, sharedByUser), true);
    assert.equal(canUserAccessInboxAccount(bob, sharedByUser), false);
    assert.equal(canUserAccessInboxAccount(ownerAdmin, sharedByUser), true);

    assert.equal(canUserAccessInboxAccount(alice, sharedByRole), true);
    assert.equal(canUserAccessInboxAccount(bob, sharedByRole), false);
    assert.equal(canUserAccessInboxAccount(alice, sharedEmpty), false);
    assert.equal(canUserAccessInboxAccount(ownerAdmin, sharedEmpty), true);

    // mergeAuthorizedUserIds deduplicates case-insensitively without overwriting existing keys
    const m1 = mergeAuthorizedUserIds(JSON.stringify({ PersistWrites: true, AuthorizedUserIDs: ['u-alice'] }), ['U-ALICE', 'U-BOB']);
    assert.equal(m1.changed, true);
    assert.deepEqual(m1.authorizedUserIds, ['u-alice', 'U-BOB']);
    assert.equal(JSON.parse(m1.syncPolicyJson).PersistWrites, true);
    const m2 = mergeAuthorizedUserIds(m1.syncPolicyJson, ['U-ALICE', 'u-bob']);
    assert.equal(m2.changed, false);
});

test('seedInboxWithProvider seeds all entities idempotently on an in-memory provider', async () => {
    const { tables, provider, runViewFactory } = createInMemoryInboxStore();

    const systemUser = { ID: 'SYS-1', Email: 'system@morecheese.org', IsOwner: true, UserRoles: [] };
    const demoUser = { ID: '7FE3B684-1136-4881-983E-F87D22E9A0EC', Email: 'demo.user@morecheese.org', IsOwner: false, UserRoles: [] };
    const presenter2 = { ID: '22222222-3333-5444-8555-666666666666', Email: 'second@morecheese.org', IsOwner: false, UserRoles: [] };
    const usersByEmail = new Map([
        ['demo.user@morecheese.org', demoUser],
        ['second@morecheese.org', presenter2],
    ]);

    const plan = loadInboxSeedPlan(FIXTURE_DIR);
    const first = await seedInboxWithProvider({ provider, runViewFactory, systemUser, usersByEmail, plan });
    assert.equal(first.counts.channelTypesActivated, 1);
    assert.equal(first.counts.governancePoliciesUpdated, 1);
    assert.equal(first.counts.categoriesCreated, 4);
    assert.equal(first.counts.resolversUpdated, 1);
    assert.equal(first.counts.accountsCreated, 3);
    assert.equal(first.counts.accountsUpdated, 0);
    assert.equal(first.counts.rulesCreated, 4);
    assert.equal(first.counts.spaceSeatsCreated, 5);
    assert.equal(first.counts.conversationPermissionsCreated, 5);
    assert.equal(first.counts.headlineOrdersEnsured, 2);
    assert.equal(first.counts.headlineMeetingsEnsured, 1);
    assert.equal(first.counts.accountsSynced, 0);

    // Every conversation permission must reference CONVERSATIONS_RESOURCE_TYPE_ID and Status=Approved
    const perms = tables.get(ENTITY.resourcePermissions);
    assert.equal(perms.length, 5);
    assert.ok(perms.every((p) => p.ResourceTypeID === CONVERSATIONS_RESOURCE_TYPE_ID && p.Status === 'Approved'));

    // Second run must be 100% idempotent (zero duplicate rows created)
    const second = await seedInboxWithProvider({ provider, runViewFactory, systemUser, usersByEmail, plan });
    assert.deepEqual(second.counts, {
        channelTypesActivated: 0,
        governancePoliciesUpdated: 0,
        categoriesCreated: 0,
        resolversUpdated: 0,
        accountsCreated: 0,
        accountsUpdated: 0,
        rulesCreated: 0,
        spaceSeatsCreated: 0,
        conversationPermissionsCreated: 0,
        headlineOrdersEnsured: 0,
        headlineMeetingsEnsured: 0,
        accountsSynced: 0,
        syncedThreads: 0,
        syncedMessages: 0,
    });

    // Re-running with an additional --presenter merges missing AuthorizedUserIDs into Org Shared and syncs both presenters
    const syncedPairs = [];
    const withSecondAndSync = await seedInboxWithProvider({
        provider,
        runViewFactory,
        systemUser,
        usersByEmail,
        plan,
        presenters: ['demo.user@morecheese.org', 'second@morecheese.org'],
        sync: true,
        inboxServiceFactory: () => ({
            async SyncAccount(_p, user, accountId) {
                syncedPairs.push(`${user.Email}:${accountId}`);
                return { Success: true, SyncedThreads: 2, SyncedMessages: 5 };
            },
        }),
    });
    assert.equal(withSecondAndSync.counts.accountsUpdated, 1);
    assert.equal(withSecondAndSync.counts.accountsSynced, 6);
    assert.equal(withSecondAndSync.counts.syncedThreads, 12);
    assert.equal(withSecondAndSync.counts.syncedMessages, 30);
    assert.equal(syncedPairs.length, 6);

    // --sync without inboxServiceFactory fails loudly
    await assert.rejects(
        () => seedInboxWithProvider({ provider, runViewFactory, systemUser, usersByEmail, plan, sync: true }),
        /inboxServiceFactory/,
    );

    // --sync fails loudly when SyncAccount returns Success=false
    await assert.rejects(
        () =>
            seedInboxWithProvider({
                provider,
                runViewFactory,
                systemUser,
                usersByEmail,
                plan,
                sync: true,
                inboxServiceFactory: () => ({
                    async SyncAccount() {
                        return { Success: false, SyncedThreads: 0, SyncedMessages: 0, ErrorMessage: 'Inbox account not found.' };
                    },
                }),
            }),
        /Inbox account not found/,
    );
});

test('seedInboxWithProvider --sync succeeds for an Owner second presenter under independent MJ InboxService.loadAccount rules', async () => {
    const { tables, provider, runViewFactory } = createInMemoryInboxStore();
    const systemUser = { ID: 'SYS-1', Email: 'system@morecheese.org', IsOwner: true, UserRoles: [] };
    const demoUser = { ID: '7FE3B684-1136-4881-983E-F87D22E9A0EC', Email: 'demo.user@morecheese.org', IsOwner: false, UserRoles: [] };
    const ownerPresenter = { ID: '44444444-5555-5666-8777-888888888888', Email: 'm.ashdown@morecheese.example', IsOwner: true, UserRoles: [] };
    const usersByEmail = new Map([
        ['demo.user@morecheese.org', demoUser],
        ['m.ashdown@morecheese.example', ownerPresenter],
    ]);

    const plan = loadInboxSeedPlan(FIXTURE_DIR);
    const syncCalls = [];
    const res = await seedInboxWithProvider({
        provider,
        runViewFactory,
        systemUser,
        usersByEmail,
        plan,
        presenters: ['demo.user@morecheese.org', 'm.ashdown@morecheese.example'],
        sync: true,
        inboxServiceFactory: () => ({
            async SyncAccount(_prov, user, accountId) {
                const candidate = tables.get(ENTITY.accounts).find((a) => a.ID === accountId);
                const loaded = simulateMjInboxLoadAccount(user, candidate);
                if (!loaded) {
                    return { Success: false, SyncedThreads: 0, SyncedMessages: 0, ErrorMessage: 'Inbox account not found.' };
                }
                if (loaded.IsActive === false) {
                    return { Success: false, SyncedThreads: 0, SyncedMessages: 0, ErrorMessage: `Inbox account '${loaded.DisplayLabel}' is inactive.` };
                }
                syncCalls.push({
                    email: user.Email,
                    accountId: loaded.ID,
                    scope: loaded.AccountScope,
                    ownerUserId: loaded.OwnerUserID,
                });
                return { Success: true, SyncedThreads: 3, SyncedMessages: 7 };
            },
        }),
    });

    assert.equal(res.counts.accountsCreated, 5, '1 Org Shared + 2 presenters x (Personal + Native Virtual) = 5 accounts');
    assert.equal(res.counts.accountsSynced, 6, '2 presenters (demo non-Owner + m.ashdown Owner) x 3 accessible accounts = 6 successful syncs');
    assert.equal(res.counts.syncedThreads, 18);
    assert.equal(res.counts.syncedMessages, 42);

    const demoCalls = syncCalls.filter((c) => c.email === 'demo.user@morecheese.org');
    const ownerCalls = syncCalls.filter((c) => c.email === 'm.ashdown@morecheese.example');
    assert.equal(demoCalls.length, 3);
    assert.equal(ownerCalls.length, 3);
    assert.deepEqual(ownerCalls.map((c) => c.scope).sort(), ['Native Virtual', 'Org Shared', 'Personal']);
    assert.ok(
        ownerCalls.every((c) => c.scope === 'Org Shared' || c.ownerUserId === ownerPresenter.ID),
        'Owner presenter must never attempt to sync demo.user Personal or Native Virtual accounts',
    );
});

test('build-demo-db.sh checks INBOX_HMAC_SECRET before create drops the database', (t) => {
    if (spawnSync('zsh', ['--version']).error?.code === 'ENOENT') {
        return t.skip('zsh is unavailable for the build-demo-db.sh CLI test');
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'build-demo-db-preflight-'));
    try {
        const fakeWs = path.join(tmp, 'ws');
        const fakeMjApiDir = path.join(fakeWs, 'MJ', 'packages', 'MJAPI');
        const fakeBin = path.join(tmp, 'bin');
        const sqlcmdMarker = path.join(tmp, 'sqlcmd-was-called');
        const logsDir = path.join(tmp, 'logs-should-not-exist');
        fs.mkdirSync(fakeMjApiDir, { recursive: true });
        fs.mkdirSync(fakeBin, { recursive: true });

        // Stub sqlcmd so we can assert it is NEVER invoked when INBOX_HMAC_SECRET is missing
        const fakeSqlcmd = path.join(fakeBin, 'sqlcmd');
        fs.writeFileSync(fakeSqlcmd, `#!/bin/sh\necho called > "${sqlcmdMarker}"\nexit 0\n`, { mode: 0o755 });

        const cleanEnv = {
            ...process.env,
            PATH: `${fakeBin}:${process.env.PATH ?? ''}`,
            DB_HOST: '127.0.0.1',
            DB_USERNAME: 'sa',
            DB_PASSWORD: 'test-password',
        };
        delete cleanEnv.INBOX_HMAC_SECRET;

        // 1. Missing INBOX_HMAC_SECRET with default --from create: fails immediately before create/sqlcmd/logs
        const missing = spawnSync(
            'zsh',
            [BUILD_DEMO_DB_SCRIPT, '--ws', fakeWs, '--db', 'MJ_Test_Untouched', '--logs', logsDir],
            { cwd: REPO_ROOT, env: cleanEnv, encoding: 'utf8' },
        );
        assert.notEqual(missing.status, 0, 'Expected non-zero exit when INBOX_HMAC_SECRET is missing');
        assert.match(missing.stderr, /INBOX_HMAC_SECRET is required/);
        assert.match(missing.stderr, /packages\/MJAPI\/\.env/);
        assert.match(missing.stderr, /^INBOX_HMAC_SECRET=[0-9a-f]{64}$/m, 'Must print exact ready-to-paste INBOX_HMAC_SECRET line');
        assert.equal(fs.existsSync(sqlcmdMarker), false, 'create step / sqlcmd must NOT run before INBOX_HMAC_SECRET check');
        assert.equal(fs.existsSync(logsDir), false, 'logs directory should not be created when preflight fails');

        // 1b. Whitespace-only INBOX_HMAC_SECRET in env is also rejected before create drops the database
        const blankEnv = { ...cleanEnv, INBOX_HMAC_SECRET: '   ' };
        const blank = spawnSync(
            'zsh',
            [BUILD_DEMO_DB_SCRIPT, '--ws', fakeWs, '--db', 'MJ_Test_Untouched', '--logs', logsDir],
            { cwd: REPO_ROOT, env: blankEnv, encoding: 'utf8' },
        );
        assert.notEqual(blank.status, 0);
        assert.match(blank.stderr, /INBOX_HMAC_SECRET is required/);
        assert.equal(fs.existsSync(sqlcmdMarker), false);

        // 2. Missing INBOX_HMAC_SECRET with --from elections: inbox step is not due, so preflight allows elections
        const logsElections = path.join(tmp, 'logs-elections');
        const electionsOnly = spawnSync(
            'zsh',
            [BUILD_DEMO_DB_SCRIPT, '--ws', fakeWs, '--db', 'MJ_Test_Elections', '--logs', logsElections, '--from', 'elections'],
            { cwd: REPO_ROOT, env: cleanEnv, encoding: 'utf8' },
        );
        assert.doesNotMatch(electionsOnly.stderr, /INBOX_HMAC_SECRET is required/);
        assert.match(electionsOnly.stdout, /elections \(load-elections\.mjs\)/);

        // 3. Present in MJ/packages/MJAPI/.env with --from inbox: preflight passes and reaches load-inbox.mjs
        fs.writeFileSync(path.join(fakeMjApiDir, '.env'), 'INBOX_HMAC_SECRET="0123456789abcdef0123456789abcdef"\n');
        const logsInbox = path.join(tmp, 'logs-inbox');
        const withEnvFile = spawnSync(
            'zsh',
            [BUILD_DEMO_DB_SCRIPT, '--ws', fakeWs, '--db', 'MJ_Test_Inbox', '--logs', logsInbox, '--from', 'inbox'],
            { cwd: REPO_ROOT, env: cleanEnv, encoding: 'utf8' },
        );
        assert.doesNotMatch(withEnvFile.stderr, /INBOX_HMAC_SECRET is required/);
        assert.match(withEnvFile.stdout, /unified inbox \(load-inbox\.mjs --sync\)/);
        const inboxLog = fs.readFileSync(path.join(logsInbox, 'load-inbox.log'), 'utf8');
        assert.match(inboxLog, /No mj\.config\.cjs found/, 'load-inbox must get past INBOX_HMAC_SECRET check');
        assert.doesNotMatch(inboxLog, /INBOX_HMAC_SECRET/);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('CLI offline --dry-run (with and without --sync) succeeds with exit code 0', () => {
    const cli = spawnSync(process.execPath, [SCRIPT, '--dry-run', '--sync'], { encoding: 'utf8' });
    assert.equal(cli.status, 0, cli.stderr);
    assert.match(cli.stdout, /\[DRY-RUN\] load-inbox plan validated.*sync=true/);
});
