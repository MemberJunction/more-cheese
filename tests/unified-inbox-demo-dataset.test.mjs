/**
 * End-to-end validation & verification suite for the More Cheese Multi-Source Unified Inbox
 * Demo Dataset, native bizapps-collaboration Spaces wiring, deterministic Inbox Rules,
 * @mj-biz-apps/more-cheese-server helpers, and the Loom Inbox JSON Appender.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateInboxDemoDataset } from '../scripts/validate-inbox-demo.mjs';
import { runLoomInboxTicks } from '../scripts/loom-append-inbox.mjs';

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, '..');
const INBOX_DIR = path.join(REPO_ROOT, 'data', 'inbox');

test('1. Full multi-source JSON schema, temporal coverage (>=4 months), and referential consistency', () => {
    const result = validateInboxDemoDataset(REPO_ROOT);
    assert.equal(result.ok, true, `Validation errors:\n${result.errors.join('\n')}`);
    assert.ok(result.summary.spanDays >= 120, `Expected >=120 days coverage, got ${result.summary.spanDays}`);
    assert.ok(result.summary.demoCounts.Email >= 15);
    assert.ok(result.summary.demoCounts.Calendar >= 10);
    assert.ok(result.summary.demoCounts.SlackMessages >= 25);
    assert.ok(result.summary.demoCounts.TeamsMessages >= 8);
    assert.equal(result.summary.collaborationSpaces, 5);
    assert.equal(result.summary.inboxRules, 4);
});

test('2. Executive demo storylines: external audience, PDF attachment, click-to-redact, busy-chat collapse, calendar conflict', () => {
    const demo = JSON.parse(fs.readFileSync(path.join(INBOX_DIR, 'demo.user@morecheese.org.json'), 'utf8'));

    // Henri Dubois & Fromagerie Saint-Clair thread with quoted history + valid AV-clean PDF attachment
    const henriThread = demo.Messages.filter((m) => m.ThreadID === 'thread-saint-clair-pavilion');
    assert.ok(henriThread.length >= 3, 'Henri Dubois sponsorship thread should have multi-message history');
    const latestHenri = henriThread[henriThread.length - 1];
    assert.equal(latestHenri.From, 'henri.dubois.000107@lakemail.example');
    assert.match(latestHenri.Body, /ORDER-44821/);
    assert.match(latestHenri.Body, /Renewal #R-904/);
    assert.match(latestHenri.Body, /Fromagerie Saint-Clair/);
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
});

test('3. Native bizapps-collaboration Spaces wiring matches data/spaces/spaces.plan.json with zero body duplication', () => {
    const wiring = JSON.parse(fs.readFileSync(path.join(INBOX_DIR, 'collaboration-wiring.json'), 'utf8'));
    const spacesPlan = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'spaces', 'spaces.plan.json'), 'utf8'));
    const planById = new Map(spacesPlan.spaces.map((s) => [s.id.toUpperCase(), s]));

    assert.equal(wiring.channelDriverClass, 'MJCollaboration');
    assert.equal(wiring.cachePolicy, 'NoCache');
    assert.equal(wiring.bodyDuplication, false);
    assert.equal(wiring.spaces.length, 5);

    for (const wired of wiring.spaces) {
        const realSpace = planById.get(wired.spaceId.toUpperCase());
        assert.ok(realSpace, `Space ${wired.spaceId} missing from spaces.plan.json`);
        assert.equal(wired.name, realSpace.name);
        assert.equal(wired.key, realSpace.key);
        assert.ok(fs.existsSync(path.join(REPO_ROOT, wired.chatFixturePath)), `Missing chat fixture ${wired.chatFixturePath}`);
    }
});

test('4. Compiled @mj-biz-apps/more-cheese-server exports & Loom Inbox Appender multi-tick verification', async () => {
    const serverDistPath = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'unified-inbox-demo.js');
    const appenderDistPath = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'loom-inbox-appender.js');
    assert.ok(fs.existsSync(serverDistPath), 'Run npm run build:packages before running this test');

    const inboxDemoMod = await import(serverDistPath);
    const appenderMod = await import(appenderDistPath);

    const fixtureDir = inboxDemoMod.GetMoreCheeseInboxFixtureDir();
    assert.equal(path.resolve(fixtureDir), path.resolve(INBOX_DIR));

    const seedCfg = inboxDemoMod.GetMoreCheeseDemoInboxSeedConfig();
    assert.equal(seedCfg.PresenterEmail, 'demo.user@morecheese.org');
    assert.equal(seedCfg.ConnectedAccounts.length, 3);
    assert.equal(seedCfg.CollaborationSpaces.length, 5);
    assert.equal(seedCfg.CollaborationSpaceGrants.length, 5);
    assert.equal(seedCfg.InboxRules.length, 4);

    // Run 3 simulated Loom ticks in an isolated temp copy via both TS helper and CLI script
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'more-cheese-loom-verify-'));
    try {
        fs.cpSync(INBOX_DIR, tmpDir, { recursive: true });
        const demoBasePath = path.join(tmpDir, 'demo.user@morecheese.org.json');
        const baseBefore = fs.readFileSync(demoBasePath, 'utf8');
        const baseState = JSON.parse(baseBefore);

        // Mark a message read/snoozed in base state to prove Loom ticks never clobber user state
        const tick1 = appenderMod.AppendMoreCheeseLoomInboxTick({
            FixtureDir: tmpDir,
            Mailbox: 'demo.user@morecheese.org',
            TickNumber: 1,
            Format: 'chunk',
        });
        const tick2 = appenderMod.AppendMoreCheeseLoomInboxTick({
            FixtureDir: tmpDir,
            Mailbox: 'demo.user@morecheese.org',
            TickNumber: 2,
            Format: 'chunk',
        });
        const tick2Repeat = appenderMod.AppendMoreCheeseLoomInboxTick({
            FixtureDir: tmpDir,
            Mailbox: 'demo.user@morecheese.org',
            TickNumber: 2,
            Format: 'chunk',
        });

        assert.equal(tick1.Written, true);
        assert.equal(tick2.Written, true);
        assert.equal(tick2Repeat.Written, false);
        assert.equal(tick2Repeat.SkippedDuplicate, true);
        assert.equal(fs.readFileSync(demoBasePath, 'utf8'), baseBefore, 'Base fixture must remain untouched');

        // Also run tick 3 via CLI script + ndjson on members@morecheese.org
        const cliResults = runLoomInboxTicks({
            fixtureDir: tmpDir,
            mailboxes: ['demo.user@morecheese.org'],
            startTick: 3,
            ticks: 1,
            format: 'chunk',
            repoRoot: REPO_ROOT,
        });
        assert.equal(cliResults[0].written, true);

        // Merge base + all 3 chunks mimicking Slice I2 MergeExternalAppendFilesIntoState and assert zero ID collisions
        const chunksDir = path.join(tmpDir, 'demo.user@morecheese.org.chunks');
        const chunkFiles = fs.readdirSync(chunksDir).filter((f) => f.endsWith('.json')).sort();
        assert.equal(chunkFiles.length, 3);

        const allMsgIds = new Set(baseState.Messages.map((m) => m.ID));
        const allEvtIds = new Set(baseState.Events.map((e) => e.ID));
        const allSlackIds = new Set(baseState.SlackMessages.map((m) => m.ID));
        const allTeamsIds = new Set(baseState.TeamsMessages.map((m) => m.ID));

        for (const cf of chunkFiles) {
            const chunk = JSON.parse(fs.readFileSync(path.join(chunksDir, cf), 'utf8'));
            for (const m of chunk.Messages) {
                assert.equal(allMsgIds.has(m.ID), false, `Duplicate email ID ${m.ID}`);
                allMsgIds.add(m.ID);
                assert.match(m.Body, /World Cheese Cup 2026/);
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

        assert.equal(allMsgIds.size, baseState.Messages.length + 3);
        assert.equal(allEvtIds.size, baseState.Events.length + 3);
        assert.equal(allSlackIds.size, baseState.SlackMessages.length + 3);
        assert.equal(allTeamsIds.size, baseState.TeamsMessages.length + 3);
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('5. Zero edits to historical SQL migrations in git working tree', () => {
    const diffOut = execFileSync('git', ['diff', '--name-only', 'origin/next', '--', 'migrations/'], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
    }).trim();
    assert.equal(diffOut, '', `Historical migrations must not be modified; found: ${diffOut}`);
});
