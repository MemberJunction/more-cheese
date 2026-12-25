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
    loadInboxSeedPlan,
    parseArgs,
    seedInboxWithProvider,
} from './load-inbox.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'load-inbox.mjs');
const REPO_ROOT = path.resolve(path.dirname(SCRIPT), '..');
const FIXTURE_DIR = path.join(REPO_ROOT, 'data', 'inbox');

test('parseArgs validates flags, supports offline --dry-run, and deduplicates presenters', () => {
    const dry = parseArgs(['--dry-run', '--presenter', 'Alice@MoreCheese.org']);
    assert.equal(dry.dryRun, true);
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

test('loadInboxSeedPlan & buildSeedOperations validate committed fixtures and reject dead SpaceIDs', () => {
    const plan = loadInboxSeedPlan(FIXTURE_DIR);
    const ops = buildSeedOperations(plan, ['demo.user@morecheese.org', 'exec@morecheese.org']);

    assert.equal(ops.categories.length, 4);
    assert.equal(ops.resolverTargets.length, 11);
    // 1 Org Shared + 2 presenters * (Personal + Native Virtual) = 5 accounts
    assert.equal(ops.accounts.length, 5);
    // 3 Org Default + 2 presenters * 1 User rule = 5 rules
    assert.equal(ops.rules.length, 5);
    // 2 presenters * 5 spaces = 10 space grants
    assert.equal(ops.spaceGrants.length, 10);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'load-inbox-bad-'));
    try {
        fs.cpSync(FIXTURE_DIR, tmp, { recursive: true });
        const mf = JSON.parse(fs.readFileSync(path.join(tmp, 'manifest.json'), 'utf8'));
        mf.accounts.find((a) => a.driverClass === 'MJCollaboration').syncPolicy.SpaceIDs = ['x'];
        fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify(mf), 'utf8');
        assert.throws(() => loadInboxSeedPlan(tmp), /SpaceIDs/);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('seedInboxWithProvider seeds all entities idempotently on an in-memory provider', async () => {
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

    const systemUser = { ID: 'SYS-1', Email: 'system@morecheese.org' };
    const usersByEmail = new Map([
        ['demo.user@morecheese.org', { ID: '7FE3B684-1136-4881-983E-F87D22E9A0EC', Email: 'demo.user@morecheese.org' }],
    ]);

    const plan = loadInboxSeedPlan(FIXTURE_DIR);
    const first = await seedInboxWithProvider({ provider, runViewFactory, systemUser, usersByEmail, plan });
    assert.equal(first.counts.channelTypesActivated, 1);
    assert.equal(first.counts.governancePoliciesUpdated, 1);
    assert.equal(first.counts.categoriesCreated, 4);
    assert.equal(first.counts.resolversUpdated, 1);
    assert.equal(first.counts.accountsCreated, 3);
    assert.equal(first.counts.rulesCreated, 4);
    assert.equal(first.counts.spaceSeatsCreated, 5);
    assert.equal(first.counts.conversationPermissionsCreated, 5);
    assert.equal(first.counts.headlineOrdersEnsured, 2);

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
        rulesCreated: 0,
        spaceSeatsCreated: 0,
        conversationPermissionsCreated: 0,
        headlineOrdersEnsured: 0,
    });
});

test('CLI offline --dry-run succeeds with exit code 0', () => {
    const cli = spawnSync(process.execPath, [SCRIPT, '--dry-run'], { encoding: 'utf8' });
    assert.equal(cli.status, 0, cli.stderr);
    assert.match(cli.stdout, /\[DRY-RUN\] load-inbox plan validated/);
});
