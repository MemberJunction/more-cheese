/**
 * End-to-end validation & verification suite for the More Cheese Multi-Source Unified Inbox
 * Demo Dataset, native bizapps-collaboration Spaces wiring, deterministic Inbox Rules,
 * @mj-biz-apps/more-cheese-server packaging & helpers, idempotent DB seeder (`load-inbox.mjs`),
 * 5-source presenter visibility, and the unified Loom Inbox JSON Appender.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateInboxDemoDataset } from '../scripts/validate-inbox-demo.mjs';
import { generateInboxTickBundle, runLoomInboxTicks } from '../scripts/loom-append-inbox.mjs';
import {
    CONVERSATIONS_RESOURCE_TYPE_ID,
    DETERMINISTIC_T0_RESOLVER_ID,
    ENTITY,
    ORG_DEFAULT_GOVERNANCE_POLICY_ID,
    canUserAccessInboxAccount,
    loadInboxSeedPlan,
    seedInboxWithProvider,
} from '../scripts/load-inbox.mjs';

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, '..');
const INBOX_DIR = path.join(REPO_ROOT, 'data', 'inbox');

function loadAllGeneratedRows(subdir) {
    const dir = path.join(REPO_ROOT, 'generated', subdir);
    const rows = [];
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json') && x !== '.mj-sync.json').sort()) {
        const parsed = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        if (Array.isArray(parsed)) rows.push(...parsed);
    }
    return rows;
}

test('1. Full multi-source JSON schema, temporal coverage (>=4 months), and canonical referential consistency', () => {
    const result = validateInboxDemoDataset(REPO_ROOT);
    assert.equal(result.ok, true, `Validation errors:\n${result.errors.join('\n')}`);
    assert.ok(result.summary.spanDays >= 120, `Expected >=120 days coverage, got ${result.summary.spanDays}`);
    assert.ok(result.summary.demoCounts.Email >= 15);
    assert.ok(result.summary.demoCounts.Calendar >= 10);
    assert.ok(result.summary.demoCounts.SlackMessages >= 25);
    assert.ok(result.summary.demoCounts.TeamsMessages >= 8);
    assert.equal(result.summary.collaborationSpaces, 5);
    assert.equal(result.summary.inboxCategories, 4);
    assert.equal(result.summary.inboxRules, 4);
    assert.equal(result.summary.resolverTargets, 12);
});

test('2. Executive demo storylines: external audience, PDF attachment, click-to-redact, busy-chat collapse, calendar conflict', () => {
    const demo = JSON.parse(fs.readFileSync(path.join(INBOX_DIR, 'demo.user@morecheese.org.json'), 'utf8'));

    // Henri Dubois & Fromagerie Saint-Clair / Saint-Rémille thread with quoted history + valid AV-clean PDF attachment
    const henriThread = demo.Messages.filter((m) => m.ThreadID === 'thread-saint-clair-pavilion');
    assert.ok(henriThread.length >= 3, 'Henri Dubois sponsorship thread should have multi-message history');
    const latestHenri = henriThread[henriThread.length - 1];
    assert.equal(latestHenri.From, 'henri.dubois.000107@lakemail.example');
    assert.match(latestHenri.Body, /ORDER-44821/);
    assert.match(latestHenri.Body, /Renewal #R-904/);
    assert.match(latestHenri.Body, /Fromagerie Saint-Clair/);
    assert.match(latestHenri.Body, /Fromagerie Saint-Rémille/);
    assert.match(latestHenri.Body, /BNP Paribas/i);
    assert.match(latestHenri.Body, /^> On /m, 'Expected quoted thread history');
    assert.equal(latestHenri.Attachments?.length, 1);
    const pdfBytes = Buffer.from(latestHenri.Attachments[0].ContentBase64, 'base64');
    assert.equal(pdfBytes.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.equal(pdfBytes.byteLength, latestHenri.Attachments[0].SizeBytes);

    // Confidential executive thread triggers Pre-Flight Scan Blocking (SSN_PATTERN) + Warning (PRIVILEGED_NOTICE)
    const confidentialMsgs = demo.Messages.filter((m) => m.ThreadID === 'thread-exec-confidential-comp');
    assert.ok(confidentialMsgs.length >= 2);
    assert.ok(confidentialMsgs.every((m) => m.From.endsWith('@morecheese.example')), 'Confidential thread must be internal');
    assert.match(confidentialMsgs[0].Body, /\bstrictly confidential\b/i);
    assert.match(confidentialMsgs[0].Body, /\bdo not distribute\b/i);
    assert.match(confidentialMsgs[0].Body, /\b\d{3}-\d{2}-\d{4}\b/);

    // Busy-chat collapse channel: #world-cheese-cup-2026 with >= 14 messages
    const wccChannel = demo.SlackChannels.find((c) => c.Name === 'world-cheese-cup-2026');
    assert.ok(wccChannel && wccChannel.IsBusy === true);
    const wccMsgs = demo.SlackMessages.filter((m) => m.ChannelID === wccChannel.ID);
    assert.ok(wccMsgs.length >= 14, `Expected >= 14 messages in #world-cheese-cup-2026, got ${wccMsgs.length}`);

    // All 6 ICF staff DMs exist
    const staff = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'spaces', 'staff.json'), 'utf8')).staff;
    for (const member of staff) {
        const dm = demo.SlackChannels.find(
            (c) => c.Kind === 'DM' && c.Participants.some((p) => p.Email.toLowerCase() === member.email.toLowerCase()),
        );
        assert.ok(dm, `Missing Slack DM channel for staff member ${member.email}`);
    }

    // Intentional overlapping calendar conflict
    const saintClairEvt = demo.Events.find((e) => e.ID === 'evt-saint-clair-review');
    const boardFinanceEvt = demo.Events.find((e) => e.ID === 'evt-board-finance-conflict');
    assert.ok(saintClairEvt && boardFinanceEvt);
    assert.deepEqual(saintClairEvt.ConflictsWithEventIDs, ['evt-board-finance-conflict']);
    assert.deepEqual(boardFinanceEvt.ConflictsWithEventIDs, ['evt-saint-clair-review']);
    assert.equal(saintClairEvt.StartTime, boardFinanceEvt.StartTime);

    // Canonical sponsor contacts replace invented addresses
    const senderEmails = new Set(demo.Messages.map((m) => m.From.toLowerCase()));
    assert.ok(senderEmails.has('l.brenner@alpinevat.example'));
    assert.ok(senderEmails.has('c.delacroix@normandieculture.example'));
    assert.ok(senderEmails.has('m.vandenberg@glacierchain.example'));
});

test('3. Every T0 EntityResolverTarget matches real generated entity metadata (EntityName, DisplayField, CodeField)', async () => {
    const serverDistPath = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'unified-inbox-demo.js');
    assert.ok(fs.existsSync(serverDistPath), 'Run npm run build:packages before running this test');
    const inboxDemoMod = await import(pathToFileURL(serverDistPath).href);
    const manifest = JSON.parse(fs.readFileSync(path.join(INBOX_DIR, 'manifest.json'), 'utf8'));

    // TS constant and manifest.json must stay strictly in lockstep
    assert.deepEqual(inboxDemoMod.MORE_CHEESE_ENTITY_RESOLVER_TARGETS, manifest.entityResolverTargets);

    // Build authoritative EntityName -> Set<field> map from generated/*/.mj-sync.json + MoreCheese generated TS + BizApps Common d.ts
    const entityFields = new Map([
        ['MJ: Users', new Set(['ID', 'Name', 'FirstName', 'LastName', 'Email'])],
        ['MJ_BizApps_Collaboration: Spaces', new Set(['ID', 'Name', 'Description'])],
    ]);

    for (const dir of fs.readdirSync(path.join(REPO_ROOT, 'generated'), { withFileTypes: true })) {
        if (!dir.isDirectory()) continue;
        const fullDir = path.join(REPO_ROOT, 'generated', dir.name);
        const syncPath = path.join(fullDir, '.mj-sync.json');
        if (!fs.existsSync(syncPath)) continue;
        const entityName = JSON.parse(fs.readFileSync(syncPath, 'utf8')).entity;
        if (!entityName) continue;
        const fields = entityFields.get(entityName) ?? new Set(['ID']);
        const jsonFiles = fs.readdirSync(fullDir).filter((f) => f.endsWith('.json') && f !== '.mj-sync.json').sort();
        if (jsonFiles.length > 0) {
            const sample = JSON.parse(fs.readFileSync(path.join(fullDir, jsonFiles[0]), 'utf8'));
            for (const row of sample.slice(0, 10)) {
                for (const k of Object.keys(row.fields ?? {})) fields.add(k);
            }
        }
        entityFields.set(entityName, fields);
    }

    // Confirm People.DisplayName directly in @mj-biz-apps/common-entities generated declarations when installed
    const commonDtsPath = path.join(
        REPO_ROOT,
        'node_modules',
        '@mj-biz-apps',
        'common-entities',
        'dist',
        'generated',
        'entities',
        '__mj_BizAppsCommon.d.ts',
    );
    if (fs.existsSync(commonDtsPath)) {
        const dts = fs.readFileSync(commonDtsPath, 'utf8');
        assert.match(dts, /get DisplayName\(\): string \| null;/, 'People entity must expose DisplayName');
        assert.doesNotMatch(dts, /get FullName\(\):/, 'People entity does not have FullName');
    }
    entityFields.get('MJ_BizApps_Common: People')?.add('DisplayName');

    // Confirm MoreCheese generated entity classes match Courses & Member Profiles
    const learningTs = fs.readFileSync(
        path.join(REPO_ROOT, 'packages', 'Entities', 'src', 'generated', 'entities', 'morecheese_learning.ts'),
        'utf8',
    );
    assert.match(learningTs, /@RegisterClass\(BaseEntity,\s*'MoreCheese: Courses'\)/);
    assert.match(learningTs, /get CourseKey\(\)/);
    assert.match(learningTs, /get Name\(\)/);

    const membersTs = fs.readFileSync(
        path.join(REPO_ROOT, 'packages', 'Entities', 'src', 'generated', 'entities', 'morecheese_members.ts'),
        'utf8',
    );
    assert.match(membersTs, /@RegisterClass\(BaseEntity,\s*'MoreCheese: Member Profiles'\)/);
    assert.match(membersTs, /get MemberNumber\(\)/);

    for (const target of inboxDemoMod.MORE_CHEESE_ENTITY_RESOLVER_TARGETS) {
        const fields = entityFields.get(target.EntityName);
        assert.ok(fields, `Unknown entity in MORE_CHEESE_ENTITY_RESOLVER_TARGETS: '${target.EntityName}'`);
        assert.ok(
            fields.has(target.DisplayField),
            `Entity '${target.EntityName}' does not have DisplayField '${target.DisplayField}'`,
        );
        if (target.CodeField) {
            assert.ok(
                fields.has(target.CodeField),
                `Entity '${target.EntityName}' does not have CodeField '${target.CodeField}'`,
            );
        }
    }

    // Verify canonical headline order, renewal, and event/meeting records resolve via configured T0 targets
    const orderNumbers = new Set(loadAllGeneratedRows('orders').map((r) => r.fields?.OrderNumber));
    assert.ok(orderNumbers.has('ORDER-44821'), 'generated/orders must contain ORDER-44821');
    assert.ok(orderNumbers.has('R-904'), 'generated/orders must contain R-904');

    const wccMeetings = loadAllGeneratedRows('meetings').filter((r) => r.fields?.Name === 'World Cheese Cup 2026');
    assert.equal(wccMeetings.length, 1, 'generated/meetings must contain exactly one canonical World Cheese Cup 2026 record');

    // Verify GetMoreCheeseDemoInboxSeedConfig() grants Org Shared AuthorizedUserIDs to the presenter
    const defaultSeedCfg = inboxDemoMod.GetMoreCheeseDemoInboxSeedConfig();
    const sharedSeedAcc = defaultSeedCfg.ConnectedAccounts.find((a) => a.AccountScope === 'Org Shared');
    assert.ok(sharedSeedAcc, 'Seed config must declare Org Shared account');
    const sharedPolicy = JSON.parse(sharedSeedAcc.SyncPolicyJSON);
    assert.ok(
        Array.isArray(sharedPolicy.AuthorizedUserIDs) &&
            sharedPolicy.AuthorizedUserIDs.includes(inboxDemoMod.MORE_CHEESE_PRESENTER_USER_ID),
        'GetMoreCheeseDemoInboxSeedConfig() Org Shared SyncPolicyJSON must authorize presenter in AuthorizedUserIDs',
    );
    const customSeedCfg = inboxDemoMod.GetMoreCheeseDemoInboxSeedConfig({
        PresenterEmail: 'exec@morecheese.org',
        PresenterUserID: 'AAAAAAAA-BBBB-5CCC-8DDD-EEEEEEEEEEEE',
        AuthorizedSharedUserIDs: [inboxDemoMod.MORE_CHEESE_PRESENTER_USER_ID],
    });
    const customSharedPolicy = JSON.parse(
        customSeedCfg.ConnectedAccounts.find((a) => a.AccountScope === 'Org Shared').SyncPolicyJSON,
    );
    assert.deepEqual(customSharedPolicy.AuthorizedUserIDs, [
        'AAAAAAAA-BBBB-5CCC-8DDD-EEEEEEEEEEEE',
        inboxDemoMod.MORE_CHEESE_PRESENTER_USER_ID,
    ]);
});

test('4. Unified Appender Parity: CLI and compiled TS Server helper produce deep-equal bundles & survive committed chunks', async () => {
    const appenderDistPath = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'loom-inbox-appender.js');
    const inboxDemoDistPath = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'unified-inbox-demo.js');
    assert.ok(fs.existsSync(appenderDistPath), 'Run npm run build:packages before running this test');
    const appenderMod = await import(pathToFileURL(appenderDistPath).href);
    const inboxDemoMod = await import(pathToFileURL(inboxDemoDistPath).href);

    // Assert deep equality between CLI (`scripts/loom-append-inbox.mjs`) and TS helper across ticks 1..6 AND cycles
    for (const mailbox of ['demo.user@morecheese.org', 'members@morecheese.org']) {
        for (let tick = 1; tick <= 6; tick++) {
            const cliBundle = generateInboxTickBundle({ mailbox, tickNumber: tick });
            const tsBundle = appenderMod.GenerateMoreCheeseLoomInboxTickBundle({
                Mailbox: mailbox,
                TickNumber: tick,
                RepoRoot: REPO_ROOT,
            });
            assert.deepEqual(tsBundle, cliBundle, `Divergence between CLI and TS helper on ${mailbox} tick ${tick}`);

            // Also verify standalone fallback (no RepoRoot / generated/) produces deep-equal bundle!
            const standaloneBundle = appenderMod.GenerateMoreCheeseLoomInboxTickBundle({
                Mailbox: mailbox,
                TickNumber: tick,
            });
            assert.deepEqual(
                standaloneBundle,
                cliBundle,
                `Standalone fallback diverged from canonical repo catalog on ${mailbox} tick ${tick}`,
            );
        }

        for (const cycle of ['2026-12', '2027-01']) {
            const cliCycle = generateInboxTickBundle({ mailbox, cycle });
            const tsCycle = appenderMod.GenerateMoreCheeseLoomInboxTickBundle({
                Mailbox: mailbox,
                Cycle: cycle,
                RepoRoot: REPO_ROOT,
            });
            assert.deepEqual(tsCycle, cliCycle, `Cycle bundle divergence on ${mailbox} cycle ${cycle}`);
            assert.equal(tsCycle.Cycle, cycle);
        }
    }

    // Multi-tick + cycle chunk append & merge test (copy ONLY the 4 static baseline files so
    // committed monthly .chunks/ in data/inbox/ can never turn CI red!)
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'more-cheese-loom-verify-'));
    try {
        for (const fileName of inboxDemoMod.MORE_CHEESE_INBOX_FIXTURE_FILES) {
            fs.copyFileSync(path.join(INBOX_DIR, fileName), path.join(tmpDir, fileName));
        }
        const demoBasePath = path.join(tmpDir, 'demo.user@morecheese.org.json');
        const baseBefore = fs.readFileSync(demoBasePath, 'utf8');
        const baseState = JSON.parse(baseBefore);

        // Consecutive default calls without TickNumber must auto-advance (tick 1 -> tick 2)
        const tick1 = appenderMod.AppendMoreCheeseLoomInboxTick({
            FixtureDir: tmpDir,
            Mailbox: 'demo.user@morecheese.org',
            Format: 'chunk',
        });
        const tick2 = appenderMod.AppendMoreCheeseLoomInboxTick({
            FixtureDir: tmpDir,
            Mailbox: 'demo.user@morecheese.org',
            Format: 'chunk',
        });
        const tick2Repeat = appenderMod.AppendMoreCheeseLoomInboxTick({
            FixtureDir: tmpDir,
            Mailbox: 'demo.user@morecheese.org',
            TickNumber: 2,
            Format: 'chunk',
        });

        assert.equal(tick1.TickNumber, 1);
        assert.equal(tick1.Written, true);
        assert.equal(tick2.TickNumber, 2);
        assert.equal(tick2.Written, true);
        assert.equal(tick2Repeat.Written, false);
        assert.equal(tick2Repeat.SkippedDuplicate, true);
        assert.equal(fs.readFileSync(demoBasePath, 'utf8'), baseBefore, 'Base fixture must remain untouched');

        // Monthly cycle append AFTER default ticks must NOT collide or be skipped
        const cycleDec = appenderMod.AppendMoreCheeseLoomInboxTick({
            FixtureDir: tmpDir,
            Mailbox: 'demo.user@morecheese.org',
            Cycle: '2026-12',
            Format: 'chunk',
        });
        assert.equal(cycleDec.Written, true);
        assert.equal(cycleDec.Cycle, '2026-12');
        assert.match(cycleDec.FilePath, /loom-cycle-2026-12\.json$/);
        assert.match(cycleDec.Bundle.GeneratedAt, /^2026-12-31T/);

        // Replaying the same cycle is strictly idempotent
        const cycleDecRepeat = appenderMod.AppendMoreCheeseLoomInboxTick({
            FixtureDir: tmpDir,
            Mailbox: 'demo.user@morecheese.org',
            Cycle: '2026-12',
            Format: 'chunk',
        });
        assert.equal(cycleDecRepeat.Written, false);
        assert.equal(cycleDecRepeat.SkippedDuplicate, true);

        // Tick 3 via CLI auto-advance (no startTick) picks tick 3 (unaffected by loom-cycle-2026-12.json)
        const cliResults = runLoomInboxTicks({
            fixtureDir: tmpDir,
            mailboxes: ['demo.user@morecheese.org'],
            ticks: 1,
            format: 'chunk',
            repoRoot: REPO_ROOT,
        });
        assert.equal(cliResults[0].tickNumber, 3);
        assert.equal(cliResults[0].written, true);
        assert.equal(cliResults[0].bundle.Messages[0].From, 'marcus.chen.000102@quillpost.example');
        assert.equal(cliResults[0].bundle.Messages[0].Body.includes('R-904'), false, 'Marcus Chen must not cite Saint-Clair R-904');

        // Verify merged chunk IDs (3 ticks + 1 cycle = 4 chunk files) have zero collisions with base fixture
        const chunksDir = path.join(tmpDir, 'demo.user@morecheese.org.chunks');
        const chunkFiles = fs.readdirSync(chunksDir).filter((f) => f.endsWith('.json')).sort();
        assert.equal(chunkFiles.length, 4);

        const allMsgIds = new Set(baseState.Messages.map((m) => m.ID));
        const allEvtIds = new Set(baseState.Events.map((e) => e.ID));
        const allSlackIds = new Set(baseState.SlackMessages.map((m) => m.ID));
        const allTeamsIds = new Set(baseState.TeamsMessages.map((m) => m.ID));

        for (const cf of chunkFiles) {
            const chunk = JSON.parse(fs.readFileSync(path.join(chunksDir, cf), 'utf8'));
            for (const m of chunk.Messages) {
                assert.equal(allMsgIds.has(m.ID), false, `Duplicate email ID ${m.ID}`);
                allMsgIds.add(m.ID);
            }
            for (const e of chunk.Events) {
                assert.equal(allEvtIds.has(e.ID), false, `Duplicate event ID ${e.ID}`);
                allEvtIds.add(e.ID);
            }
            for (const s of chunk.SlackMessages) {
                assert.equal(allSlackIds.has(s.ID), false, `Duplicate slack ID ${s.ID}`);
                allSlackIds.add(s.ID);
            }
            for (const t of chunk.TeamsMessages) {
                assert.equal(allTeamsIds.has(t.ID), false, `Duplicate teams ID ${t.ID}`);
                allTeamsIds.add(t.ID);
            }
        }

        assert.equal(allMsgIds.size, baseState.Messages.length + 4);
        assert.equal(allEvtIds.size, baseState.Events.length + 4);
        assert.equal(allSlackIds.size, baseState.SlackMessages.length + 4);
        assert.equal(allTeamsIds.size, baseState.TeamsMessages.length + 4);
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // Verify validator and auto-advance stay green when a monthly cycle chunk is ALREADY committed in data/inbox/
    const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'more-cheese-committed-chunk-'));
    try {
        fs.mkdirSync(path.join(tmpRepo, 'data', 'inbox'), { recursive: true });
        for (const fileName of inboxDemoMod.MORE_CHEESE_INBOX_FIXTURE_FILES) {
            fs.copyFileSync(path.join(INBOX_DIR, fileName), path.join(tmpRepo, 'data', 'inbox', fileName));
        }
        fs.symlinkSync(path.join(REPO_ROOT, 'data', 'spaces'), path.join(tmpRepo, 'data', 'spaces'));
        fs.symlinkSync(path.join(REPO_ROOT, 'data', 'ruleset'), path.join(tmpRepo, 'data', 'ruleset'));
        fs.symlinkSync(path.join(REPO_ROOT, 'generated'), path.join(tmpRepo, 'generated'));
        for (const dir of ['metadata', 'vault', 'data/plans']) {
            fs.symlinkSync(path.join(REPO_ROOT, dir), path.join(tmpRepo, dir));
        }
        fs.symlinkSync(path.join(REPO_ROOT, 'config'), path.join(tmpRepo, 'config'));

        const cycleOut = runLoomInboxTicks({
            fixtureDir: path.join(tmpRepo, 'data', 'inbox'),
            cycle: '2026-12',
            ticks: 1,
            format: 'chunk',
            repoRoot: REPO_ROOT,
        });
        assert.equal(cycleOut.every((r) => r.written), true);

        const validated = validateInboxDemoDataset(tmpRepo);
        assert.equal(validated.ok, true, `Validation failed with committed cycle chunk:\n${validated.errors.join('\n')}`);
        assert.equal(validated.summary.appendedBundles.demo, 1);
        assert.equal(validated.summary.appendedBundles.members, 1);
    } finally {
        fs.rmSync(tmpRepo, { recursive: true, force: true });
    }
});

test('5. Packaged npm tarball ships inbox-fixtures/, resolves outside repo, stages writable dir, and refuses node_modules writes', async () => {
    const serverPkgDir = path.join(REPO_ROOT, 'packages', 'Server');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'more-cheese-server-tarball-'));
    const prevEnvDir = process.env.MORE_CHEESE_INBOX_FIXTURE_DIR;
    const prevMockDir = process.env.MJ_MOCK_COMM_DIR;

    try {
        delete process.env.MORE_CHEESE_INBOX_FIXTURE_DIR;
        delete process.env.MJ_MOCK_COMM_DIR;

        const packStdout = execFileSync('npm', ['pack', '--pack-destination', tmpRoot], {
            cwd: serverPkgDir,
            encoding: 'utf8',
        }).trim();
        const tgzName = packStdout.split('\n').pop().trim();
        const tgzPath = path.join(tmpRoot, tgzName);
        assert.ok(fs.existsSync(tgzPath), `Expected packed tarball at ${tgzPath}`);

        // Extract outside repo into a simulated node_modules/@mj-biz-apps/more-cheese-server path
        const installedPkgDir = path.join(tmpRoot, 'host-app', 'node_modules', '@mj-biz-apps', 'more-cheese-server');
        fs.mkdirSync(installedPkgDir, { recursive: true });
        execFileSync('tar', ['-xzf', tgzPath, '--strip-components=1', '-C', installedPkgDir]);

        // Verify all required fixtures + shared core module are packed in the tarball
        for (const rel of [
            'inbox-fixtures/manifest.json',
            'inbox-fixtures/semantic-mentions.plan.json',
            'inbox-fixtures/collaboration-wiring.json',
            'inbox-fixtures/demo.user@morecheese.org.json',
            'inbox-fixtures/members@morecheese.org.json',
            'dist/loom-inbox-core.mjs',
            'dist/unified-inbox-demo.js',
            'dist/loom-inbox-appender.js',
        ]) {
            assert.ok(fs.existsSync(path.join(installedPkgDir, rel)), `Tarball missing required packaged file '${rel}'`);
        }

        // Import directly from extracted node_modules copy (zero dependency on git checkout!)
        const pkgDemoMod = await import(pathToFileURL(path.join(installedPkgDir, 'dist', 'unified-inbox-demo.js')).href);
        const pkgAppenderMod = await import(
            pathToFileURL(path.join(installedPkgDir, 'dist', 'loom-inbox-appender.js')).href
        );

        const resolvedFixtures = pkgDemoMod.GetMoreCheeseInboxFixtureDir();
        assert.equal(
            fs.realpathSync(resolvedFixtures),
            fs.realpathSync(path.join(installedPkgDir, 'inbox-fixtures')),
            'Published package must resolve its own packaged inbox-fixtures/',
        );

        // Appending directly into read-only node_modules must fail loudly
        assert.throws(
            () => pkgAppenderMod.AppendMoreCheeseLoomInboxTick({ Mailbox: 'demo.user@morecheese.org', TickNumber: 1 }),
            /Refusing to append Loom inbox chunks inside node_modules/,
        );

        // Stage a writable directory and append cleanly without touching packaged fixtures
        const writableDir = path.join(tmpRoot, 'writable-inbox');
        pkgDemoMod.PrepareWritableMoreCheeseInboxDir(writableDir);
        assert.ok(fs.existsSync(path.join(writableDir, 'demo.user@morecheese.org.json')));

        assert.equal(fs.readFileSync(path.join(writableDir, 'semantic-mentions.plan.json'), 'utf8'),
            fs.readFileSync(path.join(INBOX_DIR, 'semantic-mentions.plan.json'), 'utf8'));

        const appendRes = pkgAppenderMod.AppendMoreCheeseLoomInboxTick({
            OutputDir: writableDir,
            Mailbox: 'demo.user@morecheese.org',
            Format: 'chunk',
        });
        assert.equal(appendRes.Written, true);
        assert.equal(appendRes.TickNumber, 1);
        assert.equal(
            fs.existsSync(path.join(installedPkgDir, 'inbox-fixtures', 'demo.user@morecheese.org.chunks')),
            false,
            'Packaged inbox-fixtures inside node_modules must stay untouched',
        );

        // Deleting packaged inbox-fixtures outside any repo must throw cleanly (never return a dead path!)
        fs.rmSync(path.join(installedPkgDir, 'inbox-fixtures'), { recursive: true, force: true });
        assert.throws(() => pkgDemoMod.GetMoreCheeseInboxFixtureDir(), /More Cheese Unified Inbox fixture directory not found/);
    } finally {
        if (prevEnvDir !== undefined) process.env.MORE_CHEESE_INBOX_FIXTURE_DIR = prevEnvDir;
        else delete process.env.MORE_CHEESE_INBOX_FIXTURE_DIR;
        if (prevMockDir !== undefined) process.env.MJ_MOCK_COMM_DIR = prevMockDir;
        else delete process.env.MJ_MOCK_COMM_DIR;
        fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
});

test('6. End-to-end 5-source integration check: MJ access rules, Org Shared grants, re-run merge, and --sync', async () => {
    const plan = loadInboxSeedPlan(INBOX_DIR);
    const presenterEmail = 'demo.user@morecheese.org';
    const presenterId = '7FE3B684-1136-4881-983E-F87D22E9A0EC';
    const secondPresenterEmail = 'exec.presenter@morecheese.org';
    const secondPresenterId = '99999999-2222-5222-8222-000000000002';
    const ungrantedUser = {
        ID: '88888888-3333-5333-8333-000000000003',
        Email: 'ungranted@morecheese.org',
        IsOwner: false,
        UserRoles: [],
    };
    const systemUser = { ID: 'ECAFCCEC-6A37-EF11-86D4-000D3A4E707E', Email: 'system@morecheese.org', IsOwner: true, UserRoles: [] };

    // demo.user has Type='User' in config/users/.7fe3b684.json -> IsOwner is false!
    const demoUser = { ID: presenterId, Email: presenterEmail, IsOwner: false, UserRoles: [] };
    const secondUser = { ID: secondPresenterId, Email: secondPresenterEmail, IsOwner: false, UserRoles: [] };

    const usersByEmail = new Map([
        [presenterEmail, demoUser],
        [secondPresenterEmail, secondUser],
        ['bianca.fonseca.100019@verhoevendaughtersfine.example', { ID: '11111111-1111-5111-8111-000000000001', Email: 'bianca.fonseca.100019@verhoevendaughtersfine.example', IsOwner: false, UserRoles: [] }],
        ['gwen.whitfield.000108@quillpost.example', { ID: '11111111-1111-5111-8111-000000000002', Email: 'gwen.whitfield.000108@quillpost.example', IsOwner: false, UserRoles: [] }],
        ['ashley.ackerley.100143@quillpost.example', { ID: '11111111-1111-5111-8111-000000000003', Email: 'ashley.ackerley.100143@quillpost.example', IsOwner: false, UserRoles: [] }],
        ['henri.dubois.000107@lakemail.example', { ID: '11111111-1111-5111-8111-000000000004', Email: 'henri.dubois.000107@lakemail.example', IsOwner: false, UserRoles: [] }],
        ['emily.colton.100558@fernholtdairy.example', { ID: '11111111-1111-5111-8111-000000000005', Email: 'emily.colton.100558@fernholtdairy.example', IsOwner: false, UserRoles: [] }],
    ]);

    // Build realistic Space Conversations directly from data/spaces/chats/*.json
    const conversations = [];
    const spaceChats = [];
    for (const sp of plan.wiring.spaces) {
        const chatFixture = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, sp.chatFixturePath), 'utf8'));
        const owner = usersByEmail.get(sp.ownerEmail.toLowerCase());
        const convId = `CONV-${sp.spaceId}`;
        conversations.push({
            ID: convId,
            Name: `${sp.name} — ${chatFixture.chatTitle ?? 'Space Chat'}`,
            UserID: owner.ID,
            SpaceID: sp.spaceId,
            MessageCount: Array.isArray(chatFixture.messages) ? chatFixture.messages.length : 1,
        });
        spaceChats.push({
            ID: `SC-${sp.spaceId}`,
            SpaceID: sp.spaceId,
            ConversationID: convId,
        });
    }

    // In-memory store replicating a freshly provisioned MJ + BizApps demo database BEFORE load-inbox runs
    const tables = new Map([
        [ENTITY.channelTypes, [
            { ID: '875090E4-1967-4288-8771-2B341C1E7A20', DriverClass: 'LocalJsonMultiSource', IsActive: false },
            { ID: '93979ACB-FC63-4752-B0D1-AD6F7D168D34', DriverClass: 'MJCollaboration', IsActive: true },
        ]],
        [ENTITY.governancePolicies, [
            { ID: ORG_DEFAULT_GOVERNANCE_POLICY_ID, ScopeLevel: 'Organization', IsActive: true, ConfigJSON: JSON.stringify({ InternalDomains: [] }) },
        ]],
        [ENTITY.categories, []],
        [ENTITY.resolvers, [
            { ID: DETERMINISTIC_T0_RESOLVER_ID, DriverClass: 'DeterministicT0', IsEnabled: true, ConfigurationJSON: JSON.stringify({ RequireLiveReadAccess: true, DefaultConfidence: 0.9, Targets: [{ EntityName: 'MJ: Users', DisplayField: 'Name', CodeField: 'Email' }] }) },
        ]],
        [ENTITY.accounts, []],
        [ENTITY.rules, []],
        [ENTITY.spaces, plan.wiring.spaces.map((s) => ({ ID: s.spaceId, Name: s.name }))],
        [ENTITY.spaceRoleTypes, [{ ID: 'ROLE-ADMIN', Code: 'admin' }, { ID: 'ROLE-MEMBER', Code: 'member' }]],
        [ENTITY.spaceMembers, []],
        [ENTITY.spaceChats, spaceChats],
        [ENTITY.resourcePermissions, []],
        [ENTITY.orderHeaders, []],
        [ENTITY.orderLines, []],
        [ENTITY.meetings, []],
    ]);

    const wrapEntity = (entityName, row) => ({
        ...row,
        NewRecord() {},
        async Save() {
            const list = tables.get(entityName);
            const idx = this.ID ? list.findIndex((r) => r.ID === this.ID) : -1;
            const plain = Object.fromEntries(Object.entries(this).filter(([, v]) => typeof v !== 'function'));
            if (!plain.ID) plain.ID = `GEN-${entityName}-${list.length + 1}`;
            if (idx >= 0) list[idx] = plain;
            else list.push(plain);
            return true;
        },
    });

    const provider = {
        EntityByName: (name) => (tables.has(name) ? { Name: name } : undefined),
        async GetEntityObject(name) {
            return wrapEntity(name, {});
        },
    };
    const runViewFactory = () => ({
        async RunView({ EntityName, ResultType }) {
            const rows = tables.get(EntityName) ?? [];
            return {
                Success: true,
                Results: ResultType === 'entity_object' ? rows.map((r) => wrapEntity(EntityName, r)) : rows.map((r) => ({ ...r })),
            };
        },
    });

    const prevMockDir = process.env.MJ_MOCK_COMM_DIR;
    try {
        // First run seeds everything for demo.user@morecheese.org (non-owner)
        const first = await seedInboxWithProvider({
            provider,
            runViewFactory,
            systemUser,
            usersByEmail,
            plan,
            presenters: [presenterEmail],
        });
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

        // Second run with the same presenter is strictly idempotent (zero duplicate writes)
        const second = await seedInboxWithProvider({
            provider,
            runViewFactory,
            systemUser,
            usersByEmail,
            plan,
            presenters: [presenterEmail],
        });
        assert.equal(Object.values(second.counts).reduce((a, b) => a + b, 0), 0);

        // Verify active channel types & MJ_MOCK_COMM_DIR
        assert.equal(process.env.MJ_MOCK_COMM_DIR, path.resolve(INBOX_DIR));
        const activeDrivers = new Set(tables.get(ENTITY.channelTypes).filter((c) => c.IsActive).map((c) => c.DriverClass));
        assert.ok(activeDrivers.has('LocalJsonMultiSource'));
        assert.ok(activeDrivers.has('MJCollaboration'));

        // Apply MJ's REAL InboxService visibility rule (OwnerUserID, IsOwner, AuthorizedUserIDs, AuthorizedRoleIDs)
        const seededAccounts = tables.get(ENTITY.accounts);
        const visibleForDemo = seededAccounts.filter((a) => canUserAccessInboxAccount(demoUser, a));
        assert.equal(visibleForDemo.length, 3, 'Non-owner demo.user must see Personal, Org Shared (via AuthorizedUserIDs), and Native Virtual');
        assert.ok(
            visibleForDemo.some((a) => a.AccountScope === 'Org Shared' && a.AddressOrHandle === 'members@morecheese.org'),
            'Non-owner demo.user must have explicit AuthorizedUserIDs access to Org Shared members@morecheese.org',
        );

        // Negative case: an ungranted non-owner user MUST NOT see Org Shared or demo.user accounts
        const visibleForUngranted = seededAccounts.filter((a) => canUserAccessInboxAccount(ungrantedUser, a));
        assert.equal(visibleForUngranted.length, 0, 'Ungranted non-owner user must not see any seeded accounts');

        // Re-run with a second --presenter: must merge the new presenter ID into existing Org Shared AuthorizedUserIDs!
        const withSecond = await seedInboxWithProvider({
            provider,
            runViewFactory,
            systemUser,
            usersByEmail,
            plan,
            presenters: [presenterEmail, secondPresenterEmail],
        });
        assert.equal(withSecond.counts.accountsUpdated, 1, 'Re-run with second presenter must update Org Shared SyncPolicyJSON');
        assert.equal(withSecond.counts.accountsCreated, 2, 'Second presenter gets Personal + Native Virtual accounts');

        const updatedAccounts = tables.get(ENTITY.accounts);
        const sharedRow = updatedAccounts.find((a) => a.AccountScope === 'Org Shared');
        const sharedAuthIds = JSON.parse(sharedRow.SyncPolicyJSON).AuthorizedUserIDs;
        assert.ok(sharedAuthIds.includes(presenterId), 'demo.user grant must be preserved on re-run');
        assert.ok(sharedAuthIds.includes(secondPresenterId), 'second presenter grant must be merged on re-run');
        assert.equal(updatedAccounts.filter((a) => canUserAccessInboxAccount(demoUser, a)).length, 3);
        assert.equal(updatedAccounts.filter((a) => canUserAccessInboxAccount(secondUser, a)).length, 3);
        assert.equal(updatedAccounts.filter((a) => canUserAccessInboxAccount(ungrantedUser, a)).length, 0);

        // Exercise --sync path: SyncAccount stub independently mirrors MJ InboxService.loadAccount
        // (owner-only RLS first, then System fallback strictly for AccountScope === 'Org Shared').
        const simulateMjLoadAccount = (user, account) => {
            if (!user || !account) return null;
            const norm = (val) => String(val ?? '').trim().toUpperCase();
            if (account.OwnerUserID && norm(account.OwnerUserID) === norm(user.ID)) {
                return account;
            }
            if (account.AccountScope !== 'Org Shared') {
                return null;
            }
            if (user.IsOwner === true) {
                return account;
            }
            const policy = account.SyncPolicyJSON ? JSON.parse(account.SyncPolicyJSON) : {};
            const allowedUsers = Array.isArray(policy.AuthorizedUserIDs) ? policy.AuthorizedUserIDs : [];
            if (allowedUsers.some((id) => norm(id) === norm(user.ID))) {
                return account;
            }
            const allowedRoles = Array.isArray(policy.AuthorizedRoleIDs) ? policy.AuthorizedRoleIDs : [];
            const userRoles = Array.isArray(user.UserRoles) ? user.UserRoles.map((r) => r.RoleID) : [];
            return userRoles.some((rid) => allowedRoles.some((allowed) => norm(rid) === norm(allowed)))
                ? account
                : null;
        };

        const syncCalls = [];
        const synced = await seedInboxWithProvider({
            provider,
            runViewFactory,
            systemUser,
            usersByEmail,
            plan,
            presenters: [presenterEmail, secondPresenterEmail],
            sync: true,
            inboxServiceFactory: () => ({
                async SyncAccount(_prov, user, accountId) {
                    const candidate = updatedAccounts.find((a) => a.ID === accountId);
                    const acc = simulateMjLoadAccount(user, candidate);
                    if (!acc) {
                        return { Success: false, SyncedThreads: 0, SyncedMessages: 0, ErrorMessage: 'Inbox account not found.' };
                    }
                    syncCalls.push({ userEmail: user.Email, accountId: acc.ID, scope: acc.AccountScope });
                    return { Success: true, SyncedThreads: 4, SyncedMessages: 9 };
                },
            }),
        });
        assert.equal(synced.counts.accountsSynced, 6, '2 presenters x 3 accessible accounts = 6 SyncAccount calls');
        assert.equal(synced.counts.syncedThreads, 24);
        assert.equal(synced.counts.syncedMessages, 54);
        assert.equal(syncCalls.filter((c) => c.userEmail === presenterEmail).length, 3);
        assert.equal(syncCalls.filter((c) => c.userEmail === secondPresenterEmail).length, 3);

        // Verify Owner second presenter (e.g. m.ashdown@morecheese.example with Type='Owner') also syncs cleanly
        // without selecting demo.user's Personal or Native Virtual accounts under MJ loadAccount's rule
        const ownerPresenterEmail = 'm.ashdown@morecheese.example';
        const ownerPresenter = {
            ID: '77777777-4444-5444-8444-000000000004',
            Email: ownerPresenterEmail,
            IsOwner: true,
            UserRoles: [],
        };
        const ownerUsersByEmail = new Map([...usersByEmail, [ownerPresenterEmail, ownerPresenter]]);
        const ownerTables = new Map([
            [ENTITY.channelTypes, [
                { ID: '875090E4-1967-4288-8771-2B341C1E7A20', DriverClass: 'LocalJsonMultiSource', IsActive: false },
                { ID: '93979ACB-FC63-4752-B0D1-AD6F7D168D34', DriverClass: 'MJCollaboration', IsActive: true },
            ]],
            [ENTITY.governancePolicies, [
                { ID: ORG_DEFAULT_GOVERNANCE_POLICY_ID, ScopeLevel: 'Organization', IsActive: true, ConfigJSON: JSON.stringify({ InternalDomains: [] }) },
            ]],
            [ENTITY.categories, []],
            [ENTITY.resolvers, [
                { ID: DETERMINISTIC_T0_RESOLVER_ID, DriverClass: 'DeterministicT0', IsEnabled: true, ConfigurationJSON: JSON.stringify({ RequireLiveReadAccess: true, DefaultConfidence: 0.9, Targets: [{ EntityName: 'MJ: Users', DisplayField: 'Name', CodeField: 'Email' }] }) },
            ]],
            [ENTITY.accounts, []],
            [ENTITY.rules, []],
            [ENTITY.spaces, plan.wiring.spaces.map((s) => ({ ID: s.spaceId, Name: s.name }))],
            [ENTITY.spaceRoleTypes, [{ ID: 'ROLE-ADMIN', Code: 'admin' }, { ID: 'ROLE-MEMBER', Code: 'member' }]],
            [ENTITY.spaceMembers, []],
            [ENTITY.spaceChats, spaceChats],
            [ENTITY.resourcePermissions, []],
            [ENTITY.orderHeaders, []],
            [ENTITY.orderLines, []],
            [ENTITY.meetings, []],
        ]);
        const wrapOwnerEntity = (entityName, row) => ({
            ...row,
            NewRecord() {},
            async Save() {
                const list = ownerTables.get(entityName);
                const idx = this.ID ? list.findIndex((r) => r.ID === this.ID) : -1;
                const plain = Object.fromEntries(Object.entries(this).filter(([, v]) => typeof v !== 'function'));
                if (!plain.ID) plain.ID = `GEN-${entityName}-${list.length + 1}`;
                if (idx >= 0) list[idx] = plain;
                else list.push(plain);
                return true;
            },
        });
        const ownerProvider = {
            EntityByName: (name) => (ownerTables.has(name) ? { Name: name } : undefined),
            async GetEntityObject(name) {
                return wrapOwnerEntity(name, {});
            },
        };
        const ownerRunViewFactory = () => ({
            async RunView({ EntityName, ResultType }) {
                const rows = ownerTables.get(EntityName) ?? [];
                return {
                    Success: true,
                    Results: ResultType === 'entity_object' ? rows.map((r) => wrapOwnerEntity(EntityName, r)) : rows.map((r) => ({ ...r })),
                };
            },
        });
        const ownerSyncCalls = [];
        const ownerSynced = await seedInboxWithProvider({
            provider: ownerProvider,
            runViewFactory: ownerRunViewFactory,
            systemUser,
            usersByEmail: ownerUsersByEmail,
            plan,
            presenters: [presenterEmail, ownerPresenterEmail],
            sync: true,
            inboxServiceFactory: () => ({
                async SyncAccount(_prov, user, accountId) {
                    const candidate = ownerTables.get(ENTITY.accounts).find((a) => a.ID === accountId);
                    const acc = simulateMjLoadAccount(user, candidate);
                    if (!acc) {
                        return { Success: false, SyncedThreads: 0, SyncedMessages: 0, ErrorMessage: 'Inbox account not found.' };
                    }
                    ownerSyncCalls.push({ userEmail: user.Email, accountId: acc.ID, scope: acc.AccountScope, ownerUserId: acc.OwnerUserID });
                    return { Success: true, SyncedThreads: 4, SyncedMessages: 9 };
                },
            }),
        });
        assert.equal(ownerSynced.counts.accountsSynced, 6, 'demo.user + Owner presenter must complete 6 successful syncs');
        assert.equal(ownerSyncCalls.filter((c) => c.userEmail === ownerPresenterEmail).length, 3);
        const demoNativeVirtual = ownerTables
            .get(ENTITY.accounts)
            .find((a) => a.AccountScope === 'Native Virtual' && a.OwnerUserID === presenterId);
        assert.ok(demoNativeVirtual);
        assert.equal(
            canUserAccessInboxAccount(ownerPresenter, demoNativeVirtual),
            false,
            'Owner presenter must not access demo.user Native Virtual account',
        );

        // --sync must fail loudly on Success=false
        await assert.rejects(
            () =>
                seedInboxWithProvider({
                    provider,
                    runViewFactory,
                    systemUser,
                    usersByEmail,
                    plan,
                    presenters: [presenterEmail],
                    sync: true,
                    inboxServiceFactory: () => ({
                        async SyncAccount() {
                            return { Success: false, SyncedThreads: 0, SyncedMessages: 0, ErrorMessage: 'simulated sync boom' };
                        },
                    }),
                }),
            /simulated sync boom/,
        );

        // Verify scripts/build-demo-db.sh passes --sync to load-inbox.mjs
        const buildScript = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'build-demo-db.sh'), 'utf8');
        assert.match(buildScript, /load-inbox\.mjs[^\n]*--sync/);

        // Simulate demo.user's 5-source discovery across accessible accounts
        const visibleSources = new Set();
        const loadedEmails = [];
        for (const acc of updatedAccounts.filter((a) => canUserAccessInboxAccount(demoUser, a))) {
            const policy = JSON.parse(acc.SyncPolicyJSON);
            if (acc.ChannelTypeID === '875090E4-1967-4288-8771-2B341C1E7A20') {
                const filePath = path.join(process.env.MJ_MOCK_COMM_DIR, policy.FixtureFile);
                const state = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                if (state.Messages.length > 0) visibleSources.add('Email');
                if (state.Events.length > 0) visibleSources.add('Calendar');
                if (state.SlackMessages.length > 0) visibleSources.add('Slack');
                if (state.TeamsMessages.length > 0) visibleSources.add('Teams');
                loadedEmails.push(...state.Messages);
            } else if (acc.ChannelTypeID === '93979ACB-FC63-4752-B0D1-AD6F7D168D34') {
                assert.equal('SpaceIDs' in policy, false, 'MJCollaboration SyncPolicyJSON must not carry dead SpaceIDs');
                // Exact MJCollaborationInboxProvider visibility query: owned OR Approved MJ: Resource Permissions
                const perms = tables.get(ENTITY.resourcePermissions);
                const visibleConvs = conversations.filter(
                    (c) =>
                        c.UserID === presenterId ||
                        perms.some(
                            (p) =>
                                p.ResourceTypeID === CONVERSATIONS_RESOURCE_TYPE_ID &&
                                p.ResourceRecordID === c.ID &&
                                p.UserID === presenterId &&
                                p.Status === 'Approved',
                        ),
                );
                assert.equal(visibleConvs.length, 5, 'Seeded presenter must see all 5 canonical Collaboration Spaces');
                visibleSources.add('Collaboration');
            }
        }

        assert.deepEqual(
            [...visibleSources].sort(),
            ['Calendar', 'Collaboration', 'Email', 'Slack', 'Teams'],
            'Seeded presenter must see all 5 Unified Inbox sources',
        );

        // Verify every seeded rule's CategoryName resolves in seeded MJ: Inbox Categories
        const seededCats = new Map(tables.get(ENTITY.categories).map((c) => [c.Name.toLowerCase(), c]));
        for (const rule of tables.get(ENTITY.rules)) {
            const actions = JSON.parse(rule.ActionsJSON);
            if (actions.CategoryName) {
                assert.ok(
                    seededCats.has(actions.CategoryName.toLowerCase()),
                    `Rule '${rule.Name}' CategoryName '${actions.CategoryName}' missing from seeded MJ: Inbox Categories`,
                );
            }
        }

        // Verify seeded DeterministicT0 resolver ConfigurationJSON targets resolve headline records
        // (ORDER-44821, R-904, AND World Cheese Cup 2026!)
        const t0Cfg = JSON.parse(tables.get(ENTITY.resolvers)[0].ConfigurationJSON);
        const orderTarget = t0Cfg.Targets.find((t) => t.EntityName === 'MJ_BizApps_Orders: Order Headers');
        assert.ok(orderTarget && orderTarget.CodeField === 'OrderNumber');
        const seededOrderNums = new Set(tables.get(ENTITY.orderHeaders).map((o) => o[orderTarget.CodeField]));
        assert.ok(seededOrderNums.has('ORDER-44821'));
        assert.ok(seededOrderNums.has('R-904'));
        assert.ok(loadedEmails.some((m) => m.Body.includes('ORDER-44821') && m.Body.includes('R-904')));

        const meetingTarget = t0Cfg.Targets.find((t) => t.EntityName === 'MJ_BizApps_Tasks: Meetings');
        assert.ok(meetingTarget && meetingTarget.DisplayField === 'Name');
        const seededMeetingNames = new Set(tables.get(ENTITY.meetings).map((m) => m[meetingTarget.DisplayField]));
        assert.ok(seededMeetingNames.has('World Cheese Cup 2026'));
        assert.ok(loadedEmails.some((m) => m.Body.includes('World Cheese Cup 2026')));
    } finally {
        if (prevMockDir !== undefined) process.env.MJ_MOCK_COMM_DIR = prevMockDir;
        else delete process.env.MJ_MOCK_COMM_DIR;
    }
});

test('7. Zero edits to historical SQL migrations in git working tree', () => {
    let hasOriginNext = false;
    try {
        execFileSync('git', ['rev-parse', '--verify', 'origin/next'], { cwd: REPO_ROOT, stdio: 'ignore' });
        hasOriginNext = true;
    } catch {
        hasOriginNext = false;
    }

    if (hasOriginNext) {
        const diffOut = execFileSync('git', ['diff', '--name-only', 'origin/next', '--', 'migrations/'], {
            cwd: REPO_ROOT,
            encoding: 'utf8',
        }).trim();
        assert.equal(diffOut, '', `Historical migrations must not be modified; found: ${diffOut}`);
    } else {
        const statusOut = execFileSync('git', ['status', '--porcelain', '--', 'migrations/'], {
            cwd: REPO_ROOT,
            encoding: 'utf8',
        }).trim();
        assert.equal(statusOut, '', `Historical migrations must not be modified; found: ${statusOut}`);
    }
});

test('semantic scenarios resolve 13 verbatim spans and preserve an earlier agreement and later dismissal probe', () => {
    const { manifest } = loadInboxSeedPlan(INBOX_DIR);
    const read = (file) => JSON.parse(fs.readFileSync(path.join(INBOX_DIR, file), 'utf8'));
    const plan = read(manifest.semanticMentionsFile);
    const mailbox = read(plan.mailbox + '.json');
    const messages = new Map([...mailbox.Messages, ...mailbox.TeamsMessages].map((msg) => [msg.ID, msg]));
    const { A, B, C, D } = plan.scenarios;
    assert.deepEqual([A, B, C, D].map((s) => s.anchors.length), [7, 2, 2, 2]);
    assert.deepEqual(new Set(A.anchors.map((a) => a.visualCategory)),
        new Set(['EntityRecord', 'DocumentOrPolicy', 'SimilarOrCommitment']));
    for (const scenario of [A, B, C, D]) {
        const message = messages.get(scenario.messageId);
        let previousEnd = 0;
        for (const span of scenario.anchors) {
            assert.ok(plan.targets[span.target]);
            assert.ok(span.start >= previousEnd);
            assert.equal(message.Body.slice(span.start, span.end), span.text);
            previousEnd = span.end;
        }
    }
    const source = messages.get(plan.targets.commitment.messageId);
    assert.equal(source.ChatID, B.threadId);
    assert.ok(source.Body.includes(B.anchors[1].text));
    assert.ok(source.CreatedAt < messages.get(B.messageId).CreatedAt);
    const later = messages.get(C.afterDismissal.messageId);
    assert.equal(later.ThreadID, C.threadId);
    assert.ok(later.Body.includes(C.afterDismissal.suppressedText));
    assert.ok(!later.Body.includes(C.anchors[1].text));
    assert.equal(C.afterDismissal.target, C.anchors[1].target);
});
